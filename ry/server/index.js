// RY server bootstrap. `createApp()` is exported so tests can run the real app on an ephemeral port.
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import helmet from "helmet";
import { config } from "./config.js";
import { db } from "./db.js";
import { loadSession, csrfGuard, authRouter, accountRouter, sweepSessions } from "./auth.js";
import { limiters } from "./security.js";
import { sweepGrants, HttpError } from "./access.js";
import { profileRouter } from "./routes/profile.js";
import { conversationsRouter, foldersRouter } from "./routes/conversations.js";
import { locksRouter } from "./routes/locks.js";
import { sharesRouter, publicShareRouter } from "./routes/shares.js";
import { filesRouter } from "./routes/files.js";
import { chatRouter, actionsRouter } from "./routes/chat.js";
import { productivityRouter, notificationsRouter } from "./routes/productivity.js";
import { studioRouter } from "./routes/studio.js";
import { dataRouter, integrationsRouter } from "./routes/account-data.js";
import { purgeUserFiles, sweepUploads } from "./services/storage.js";
import { startJobs, stopJobs } from "./services/jobs.js";
import { startScheduler, stopScheduler } from "./services/notify.js";
import { llmStatus } from "./providers/llm.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(here, "..", "public");

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  if (config.trustProxy) app.set("trust proxy", 1);
  app.locals.purgeUserFiles = purgeUserFiles;

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'", "data:"],
        imgSrc: ["'self'", "data:", "blob:"],
        mediaSrc: ["'self'", "blob:"],
        connectSrc: ["'self'"],
        workerSrc: ["'self'", "blob:"],
        frameSrc: ["'self'"],            // only our own sandbox runner page (which sandboxes itself, see below)
        objectSrc: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"], frameAncestors: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false, referrerPolicy: { policy: "same-origin" },
  }));

  app.get("/healthz", (_req, res) => { try { db.prepare("SELECT 1").get(); res.json({ ok: true }); } catch { res.status(500).json({ ok: false }); } });

  // The Code Studio runs user-written JavaScript/Python inside this page: an iframe sandboxed WITHOUT allow-same-origin
  // (opaque origin: no cookies, no access to the app's API), with a CSP that forbids all network access except the
  // Pyodide CDN. It never touches the server's process.
  app.get("/sandbox/runner.html", (_req, res) => {
    res.set({
      "Content-Security-Policy": `sandbox allow-scripts; default-src 'none'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval' https://cdn.jsdelivr.net; connect-src https://cdn.jsdelivr.net https://pypi.org https://files.pythonhosted.org; style-src 'unsafe-inline'; worker-src blob:; frame-ancestors 'self'`,
      "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff",
    });
    res.sendFile(path.join(PUBLIC, "sandbox", "runner.html"), (e) => { if (e && !res.headersSent) res.status(404).end(); });
  });
  // The sandboxed iframe has an opaque origin, so its own script must be marked loadable cross-origin (it contains no secrets).
  app.get("/sandbox/runner.js", (_req, res) => {
    res.set({ "Cross-Origin-Resource-Policy": "cross-origin", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "Content-Type": "text/javascript; charset=utf-8" });
    res.sendFile(path.join(PUBLIC, "sandbox", "runner.js"), (e) => { if (e && !res.headersSent) res.status(404).end(); });
  });

  // ---- API ----
  const api = express.Router();
  api.use(express.json({ limit: config.limits.maxJsonBytes }));
  api.use(loadSession);
  api.use(limiters.api());
  api.use(csrfGuard);
  api.get("/health/ai", (req, res) => res.json(req.user ? llmStatus() : { configured: llmStatus().configured }));
  api.use("/auth", authRouter);
  api.use("/account", accountRouter);
  api.use("/profile", profileRouter);
  api.use("/conversations", conversationsRouter);
  api.use("/folders", foldersRouter);
  api.use("/locks", locksRouter);
  api.use("/shares", sharesRouter);
  api.use("/shared", publicShareRouter);
  api.use("/files", filesRouter);
  api.use("/chat", chatRouter);
  api.use("/actions", actionsRouter);
  api.use("/", productivityRouter);          // /tasks /events /reminders /focus /briefing ...
  api.use("/notifications", notificationsRouter);
  api.use("/", studioRouter);                // /images /documents /projects /notes /voice /code /data
  api.use("/integrations", integrationsRouter);
  api.use("/", dataRouter);                  // /memories /settings /search /capabilities /export /usage
  api.use((_req, res) => res.status(404).json({ error: "Not found." }));
  app.use("/api", api);

  // ---- shared conversation page (public, token in path) ----
  app.get("/s/:token", (_req, res) => {
    res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" });
    res.sendFile(path.join(PUBLIC, "shared.html"), (e) => { if (e && !res.headersSent) res.status(404).end(); });
  });

  // ---- static frontend ----
  if (fs.existsSync(PUBLIC)) {
    app.use(express.static(PUBLIC, { index: "index.html", maxAge: config.isProd ? "1h" : 0, setHeaders: (res, p) => { if (/\.html$/.test(p)) res.set("Cache-Control", "no-cache"); } }));
    app.get(/^\/(?!api\/).*/, (req, res, next) => (req.accepts("html") ? res.sendFile(path.join(PUBLIC, "index.html")) : next()));
  }

  // ---- errors: never leak internals ----
  app.use((err, req, res, _next) => {
    if (res.headersSent) return res.end();
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...err.extra });
    if (err?.type === "entity.too.large") return res.status(413).json({ error: "That request is too large." });
    if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) return res.status(400).json({ error: "The request body wasn't valid JSON." });
    if (err?.status && err.status >= 400 && err.status < 500 && err.message) return res.status(err.status).json({ error: err.message, ...(err.extra || {}) });
    console.error("[error]", req.method, req.path, err?.stack || err);
    res.status(500).json({ error: "Something went wrong on our side. Please try again." });
  });
  return app;
}

export function startMaintenance() {
  startJobs(); startScheduler();
  const t = setInterval(() => { try { sweepSessions(); sweepGrants(); sweepUploads(); } catch (e) { console.error("[sweep]", e.message); } }, 10 * 60_000);
  t.unref?.();
  return () => { clearInterval(t); stopJobs(); stopScheduler(); };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = createApp();
  const stop = startMaintenance();
  const server = app.listen(config.port, () => {
    const s = llmStatus();
    console.log(`RY listening on :${config.port} (${config.isProd ? "production" : "development"})`);
    console.log(`  AI model: ${s.configured ? `${s.provider}/${s.model}` : "NOT CONFIGURED — chat will show a setup message"}`);
  });
  server.requestTimeout = 0; server.headersTimeout = 65_000;   // long uploads and SSE streams
  const bye = () => { stop(); server.close(() => { db.close(); process.exit(0); }); setTimeout(() => process.exit(0), 5000).unref(); };
  process.on("SIGTERM", bye); process.on("SIGINT", bye);
}
