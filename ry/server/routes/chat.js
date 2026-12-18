// Chat over Server-Sent Events, stop, regenerate/continue, and approval of consequential actions.
import { Router } from "express";
import { db, now, getSettings } from "../db.js";
import { config, llmModel } from "../config.js";
import { llmStatus } from "../providers/llm.js";
import { requireAuth } from "../auth.js";
import { getConversation, wrap, HttpError, hasGrant } from "../access.js";
import { runChat, running, runPendingAction } from "../ai/chat.js";
import { limiters, clampStr, isId } from "../security.js";

export const chatRouter = Router();
chatRouter.use(requireAuth);

chatRouter.get("/status", (req, res) => {
  const s = llmStatus(), settings = getSettings(req.user.id);
  res.json({ ...s, selected: settings.model && s.models.includes(settings.model) ? settings.model : s.model, contextTokens: config.llm.contextTokens, maxOutputTokens: config.llm.maxOutputTokens,
    limitsNote: "Conversations and messages aren't capped by RY, but the AI provider's context window, rate limits and quota still apply." });
});

chatRouter.post("/", limiters.chat(), wrap(async (req, res) => {
  const b = req.body || {};
  const text = typeof b.text === "string" ? b.text : "";
  if (!b.regenerate && !b.continue && !text.trim() && !(Array.isArray(b.fileIds) && b.fileIds.length)) throw new HttpError(400, "Write a message or attach a file first.");
  const conv = getConversation(req, b.conversationId);               // ownership + lock enforced server-side
  if (running.has(conv.id)) throw new HttpError(409, "RY is already replying in this conversation.");

  res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
  const send = (event, data) => { if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
  const ac = new AbortController();
  running.set(conv.id, ac);
  const ping = setInterval(() => { if (!res.writableEnded) res.write(": ping\n\n"); }, 15000);
  res.on("close", () => { if (!res.writableEnded) ac.abort(); });      // browser went away or pressed Stop

  try {
    await runChat({ user: req.user, session: req.session, conv, text, fileIds: Array.isArray(b.fileIds) ? b.fileIds.filter(isId) : [], mode: b.mode === "agent" ? "agent" : "chat",
      regenerate: !!b.regenerate, continueLast: !!b.continue, model: clampStr(b.model, 100) || undefined, signal: ac.signal, send });
  } catch (e) { console.error("[chat route]", e); send("error", { message: "Something went wrong. Please try again." }); }
  finally { clearInterval(ping); running.delete(conv.id); res.end(); }
}));

chatRouter.post("/stop", wrap((req, res) => {
  const conv = getConversation(req, req.body?.conversationId, { allowLocked: true });
  const ac = running.get(conv.id); if (ac) ac.abort();
  res.json({ stopped: !!ac });
}));

// ---- approvals ---------------------------------------------------------------------------------
export const actionsRouter = Router();
actionsRouter.use(requireAuth);

const load = (req) => {
  const a = isId(req.params.id) ? db.prepare("SELECT * FROM pending_actions WHERE id=? AND user_id=?").get(req.params.id, req.user.id) : null;
  if (!a) throw new HttpError(404, "That request isn't available.");
  if (a.status !== "pending") throw new HttpError(409, `This was already ${a.status}.`);
  if (a.conversation_id) getConversation(req, a.conversation_id);   // locked conversations need verification first
  return a;
};
actionsRouter.post("/:id/confirm", wrap(async (req, res) => {
  const a = load(req);
  if (a.created_at < now() - 24 * 3600_000) { db.prepare("UPDATE pending_actions SET status='rejected', resolved_at=? WHERE id=?").run(now(), a.id); throw new HttpError(410, "This request expired. Ask RY again."); }
  const r = await runPendingAction(req.user, req.session, a);
  res.json({ ok: r.ok, summary: r.summary });
}));
actionsRouter.post("/:id/reject", wrap((req, res) => {
  const a = load(req);
  db.prepare("UPDATE pending_actions SET status='rejected', resolved_at=? WHERE id=?").run(now(), a.id);
  res.json({ ok: true });
}));
