// Server-side conversation authorization. Every route that touches conversation content goes through here,
// so a locked conversation is protected against direct API access, not just hidden in the UI.
import { db, now } from "./db.js";

export class HttpError extends Error { constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; } }

export function lockConfig(userId) {
  let c = db.prepare("SELECT * FROM lock_config WHERE user_id = ?").get(userId);
  if (!c) { db.prepare("INSERT INTO lock_config (user_id, updated_at) VALUES (?, ?)").run(userId, now()); c = db.prepare("SELECT * FROM lock_config WHERE user_id = ?").get(userId); }
  return c;
}

export function hasGrant(req, conversationId) {
  if (!req.session) return false;
  const g = db.prepare("SELECT * FROM unlock_grants WHERE token_hash = ? AND conversation_id = ? AND user_id = ?").get(req.session.token_hash, conversationId, req.user.id);
  if (!g) return false;
  if (g.expires_at < now()) { db.prepare("DELETE FROM unlock_grants WHERE token_hash = ? AND conversation_id = ?").run(g.token_hash, conversationId); return false; }
  return true;
}

// Sliding inactivity window: each authorized access extends the grant by the user's auto-lock setting.
export function touchGrant(req, conversationId) {
  const cfg = lockConfig(req.user.id);
  db.prepare("UPDATE unlock_grants SET expires_at = ?, last_used = ? WHERE token_hash = ? AND conversation_id = ?").run(now() + cfg.auto_lock_min * 60_000, now(), req.session.token_hash, conversationId);
}

export function addGrant(req, conversationId) {
  const cfg = lockConfig(req.user.id);
  db.prepare("INSERT INTO unlock_grants (token_hash, conversation_id, user_id, expires_at, last_used) VALUES (?,?,?,?,?) ON CONFLICT(token_hash, conversation_id) DO UPDATE SET expires_at = excluded.expires_at, last_used = excluded.last_used")
    .run(req.session.token_hash, conversationId, req.user.id, now() + cfg.auto_lock_min * 60_000, now());
}

// Returns the conversation row if (and only if) the signed-in user owns it AND it is not locked (or is unlocked for this session).
// Unknown ids and other people's ids are indistinguishable (404) so existence isn't leaked.
export function getConversation(req, id, { allowLocked = false } = {}) {
  const c = typeof id === "string" ? db.prepare("SELECT * FROM conversations WHERE id = ? AND user_id = ?").get(id, req.user.id) : null;
  if (!c) throw new HttpError(404, "Conversation not found.");
  if (c.locked && !allowLocked) {
    if (!hasGrant(req, c.id)) throw new HttpError(423, "This conversation is locked. Verify to open it.", { locked: true, conversationId: c.id });
    touchGrant(req, c.id);
  }
  return c;
}

export function isReadable(req, c) { return !c.locked || hasGrant(req, c.id); }

export function sweepGrants() { db.prepare("DELETE FROM unlock_grants WHERE expires_at < ? OR token_hash NOT IN (SELECT token_hash FROM sessions)").run(now()); }

// Express wrapper: turns thrown HttpErrors into JSON responses.
export const wrap = (fn) => async (req, res, next) => {
  try { await fn(req, res, next); }
  catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
    next(e);
  }
};
