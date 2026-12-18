// Authentication: cookie sessions (httpOnly), CSRF header, lockout, optional TOTP 2FA, roles.
import { Router } from "express";
import { db, uid, now, audit, getSettings } from "./db.js";
import { config } from "./config.js";
import { hashPassword, verifyPassword, passwordProblem, randomToken, sha256, safeEqual, isEmail, clampStr, totpSecret, totpVerify, limiters, asInt } from "./security.js";

const COOKIE = config.isProd ? "__Host-ry_session" : "ry_session";

function parseCookies(h = "") {
  const out = {};
  for (const part of h.split(";")) { const i = part.indexOf("="); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
  return out;
}
function setCookie(res, value, maxAgeSec) {
  const flags = [`${COOKIE}=${encodeURIComponent(value)}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${maxAgeSec}`];
  if (config.isProd) flags.push("Secure");
  res.append("Set-Cookie", flags.join("; "));
}

export function publicUser(u) {
  return { id: u.id, email: u.email, name: u.name, role: u.role, totpEnabled: !!u.totp_enabled, birthYear: u.birth_year || null };
}

function createSession(req, res, userId, pending2fa = false) {
  const token = randomToken(32);
  const csrf = randomToken(24);
  const ttl = pending2fa ? 10 * 60_000 : config.sessionDays * 86400_000;
  db.prepare("INSERT INTO sessions (token_hash, user_id, csrf, ip, ua, created_at, expires_at, pending_2fa) VALUES (?,?,?,?,?,?,?,?)")
    .run(sha256(token), userId, csrf, req.ip || "", clampStr(req.get("user-agent"), 200), now(), now() + ttl, pending2fa ? 1 : 0);
  setCookie(res, token, Math.floor(ttl / 1000));
  return csrf;
}

// Middleware: attaches req.user / req.session when a valid cookie is present.
export function loadSession(req, _res, next) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) {
    const row = db.prepare("SELECT s.*, u.id AS uid FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.disabled = 0").get(sha256(token), now());
    if (row) {
      req.session = row;
      if (!row.pending_2fa) req.user = db.prepare("SELECT * FROM users WHERE id = ?").get(row.user_id);
    }
  }
  next();
}

// CSRF: state-changing requests must carry the per-session token in a custom header.
export function csrfGuard(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (req.path.startsWith("/auth/login") || req.path.startsWith("/auth/register")) {
    // No session yet. Cross-site abuse is blocked by SameSite=Lax + JSON content-type requirement below.
    if (!/^application\/json/i.test(req.get("content-type") || "")) return res.status(415).json({ error: "JSON required" });
    return next();
  }
  const sent = req.get("x-csrf-token");
  if (!req.session || !sent || !safeEqual(sent, req.session.csrf)) return res.status(403).json({ error: "Security check failed. Refresh the page and try again." });
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Please sign in." });
  next();
}
export const requireRole = (role) => (req, res, next) => (req.user?.role === role ? next() : res.status(403).json({ error: "Not allowed." }));

export function ageBracket(user) {
  if (!user?.birth_year) return "unknown";
  const age = new Date().getFullYear() - user.birth_year;
  return age < 13 ? "child" : age < 18 ? "teen" : "adult";
}

export const authRouter = Router();

authRouter.get("/config", (_req, res) => res.json({ registration: config.allowRegistration }));

authRouter.post("/register", limiters.auth(), (req, res) => {
  if (!config.allowRegistration) return res.status(403).json({ error: "Registration is closed." });
  const email = clampStr(req.body?.email, 254).trim().toLowerCase();
  const name = clampStr(req.body?.name, 80).trim() || email.split("@")[0];
  const password = req.body?.password;
  if (!isEmail(email)) return res.status(400).json({ error: "Enter a valid email address." });
  const problem = passwordProblem(password);
  if (problem) return res.status(400).json({ error: problem });
  const birthYear = req.body?.birthYear ? asInt(req.body.birthYear, null, 1900, new Date().getFullYear()) : null;
  if (birthYear && new Date().getFullYear() - birthYear < 13) return res.status(400).json({ error: "RY is for people aged 13 and over." });
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) return res.status(409).json({ error: "An account with that email already exists." });
  const id = uid();
  // The first account, or any email listed in ADMIN_EMAILS, becomes admin.
  const first = db.prepare("SELECT COUNT(*) c FROM users").get().c === 0;
  const role = first || config.adminEmails.includes(email) ? "admin" : "user";
  db.prepare("INSERT INTO users (id, email, name, password_hash, role, birth_year, created_at) VALUES (?,?,?,?,?,?,?)").run(id, email, name, hashPassword(password), role, birthYear, now());
  audit(id, "register", email, req.ip);
  const csrf = createSession(req, res, id);
  res.status(201).json({ user: publicUser(db.prepare("SELECT * FROM users WHERE id=?").get(id)), csrf });
});

authRouter.post("/login", limiters.auth(), (req, res) => {
  const email = clampStr(req.body?.email, 254).trim().toLowerCase();
  const u = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  const fail = () => res.status(401).json({ error: "Email or password is incorrect." });
  if (!u || u.disabled) { hashPassword("timing-pad"); return fail(); }
  if (u.locked_until && u.locked_until > now()) return res.status(429).json({ error: "Account temporarily locked after repeated failures. Try again later." });
  if (!verifyPassword(String(req.body?.password || ""), u.password_hash)) {
    const n = u.failed_logins + 1;
    db.prepare("UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?").run(n, n >= 8 ? now() + 15 * 60_000 : null, u.id);
    audit(u.id, "login_failed", "", req.ip);
    return fail();
  }
  db.prepare("UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?").run(u.id);
  if (u.totp_enabled) {
    const csrf = createSession(req, res, u.id, true);
    return res.json({ needs2fa: true, csrf });
  }
  audit(u.id, "login", "", req.ip);
  const csrf = createSession(req, res, u.id);
  res.json({ user: publicUser(u), csrf });
});

authRouter.post("/login/2fa", limiters.auth(), (req, res) => {
  if (!req.session?.pending_2fa) return res.status(400).json({ error: "No sign-in in progress." });
  if (!safeEqual(req.get("x-csrf-token") || "", req.session.csrf)) return res.status(403).json({ error: "Security check failed." });
  const u = db.prepare("SELECT * FROM users WHERE id = ?").get(req.session.user_id);
  if (!u || !totpVerify(u.totp_secret, req.body?.code)) { audit(u?.id, "2fa_failed", "", req.ip); return res.status(401).json({ error: "That code isn't right." }); }
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(req.session.token_hash);
  const csrf = createSession(req, res, u.id);
  audit(u.id, "login_2fa", "", req.ip);
  res.json({ user: publicUser(u), csrf });
});

authRouter.post("/logout", (req, res) => {
  if (req.session) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(req.session.token_hash);
  setCookie(res, "", 0);
  res.json({ ok: true });
});

authRouter.get("/me", (req, res) => {
  if (!req.user) return res.json({ user: null, registration: config.allowRegistration });
  res.json({ user: publicUser(req.user), csrf: req.session.csrf, settings: getSettings(req.user.id) });
});

// ---- account security (signed-in) ------------------------------------------
export const accountRouter = Router();
accountRouter.use(requireAuth);

accountRouter.post("/password", (req, res) => {
  const { current, next } = req.body || {};
  if (!verifyPassword(String(current || ""), req.user.password_hash)) return res.status(400).json({ error: "Current password is incorrect." });
  const p = passwordProblem(next); if (p) return res.status(400).json({ error: p });
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(next), req.user.id);
  db.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?").run(req.user.id, req.session.token_hash); // sign out other devices
  audit(req.user.id, "password_change", "", req.ip);
  res.json({ ok: true });
});
accountRouter.patch("/profile", (req, res) => {
  const name = clampStr(req.body?.name, 80).trim();
  const by = req.body?.birthYear === null ? null : asInt(req.body?.birthYear, req.user.birth_year, 1900, new Date().getFullYear());
  db.prepare("UPDATE users SET name = COALESCE(NULLIF(?, ''), name), birth_year = ? WHERE id = ?").run(name, by, req.user.id);
  res.json({ user: publicUser(db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id)) });
});
accountRouter.post("/2fa/setup", (req, res) => {
  const secret = totpSecret();
  db.prepare("UPDATE users SET totp_secret = ?, totp_enabled = 0 WHERE id = ?").run(secret, req.user.id);
  const uri = `otpauth://totp/RY:${encodeURIComponent(req.user.email)}?secret=${secret}&issuer=RY`;
  res.json({ secret, uri });
});
accountRouter.post("/2fa/enable", (req, res) => {
  const u = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  if (!u.totp_secret || !totpVerify(u.totp_secret, req.body?.code)) return res.status(400).json({ error: "That code isn't right." });
  db.prepare("UPDATE users SET totp_enabled = 1 WHERE id = ?").run(u.id);
  audit(u.id, "2fa_enabled", "", req.ip);
  res.json({ ok: true });
});
accountRouter.post("/2fa/disable", (req, res) => {
  if (!verifyPassword(String(req.body?.password || ""), req.user.password_hash)) return res.status(400).json({ error: "Password is incorrect." });
  db.prepare("UPDATE users SET totp_enabled = 0, totp_secret = NULL WHERE id = ?").run(req.user.id);
  audit(req.user.id, "2fa_disabled", "", req.ip);
  res.json({ ok: true });
});
accountRouter.get("/sessions", (req, res) => {
  const rows = db.prepare("SELECT token_hash, ip, ua, created_at, expires_at FROM sessions WHERE user_id = ? AND pending_2fa = 0 ORDER BY created_at DESC").all(req.user.id);
  res.json({ sessions: rows.map((r) => ({ id: r.token_hash.slice(0, 16), current: r.token_hash === req.session.token_hash, ip: r.ip, ua: r.ua, createdAt: r.created_at, expiresAt: r.expires_at })) });
});
accountRouter.post("/sessions/revoke-others", (req, res) => {
  db.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?").run(req.user.id, req.session.token_hash);
  res.json({ ok: true });
});
accountRouter.delete("/", (req, res) => {
  if (!verifyPassword(String(req.body?.password || ""), req.user.password_hash)) return res.status(400).json({ error: "Password is incorrect." });
  // File blobs are removed by the data route's purge helper; rows cascade from users.
  req.app.locals.purgeUserFiles?.(req.user.id);
  db.prepare("DELETE FROM messages_fts WHERE user_id = ?").run(req.user.id);
  db.prepare("DELETE FROM users WHERE id = ?").run(req.user.id);
  setCookie(res, "", 0);
  audit(null, "account_deleted", req.user.email, req.ip);
  res.json({ ok: true });
});

// Periodic cleanup of expired sessions.
export function sweepSessions() { db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now()); }
