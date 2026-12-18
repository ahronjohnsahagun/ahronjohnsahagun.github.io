// Secure conversation sharing. Tokens are random (256-bit), stored only as SHA-256 hashes for lookup
// (plus an encrypted copy so the owner can re-copy the link). Nothing is shared without an explicit request,
// and the public view exposes ONLY message text the owner selected — no profile, ids, models, tools or system prompts.
import { Router } from "express";
import { db, uid, now, audit } from "../db.js";
import { config } from "../config.js";
import { requireAuth } from "../auth.js";
import { getConversation, wrap, HttpError } from "../access.js";
import { randomToken, sha256, encrypt, decrypt, clampStr, isId, isEmail, limiters } from "../security.js";

export const sharesRouter = Router();
export const publicShareRouter = Router();
sharesRouter.use(requireAuth);

const baseUrl = (req) => (config.publicUrl || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
const linkFor = (req, s) => `${baseUrl(req)}/s/${decrypt(s.token_enc)}`;
const active = (s) => !s.revoked && (!s.expires_at || s.expires_at > now());

function shareView(req, s) {
  const c = db.prepare("SELECT title, locked FROM conversations WHERE id=?").get(s.conversation_id);
  return {
    id: s.id, conversationId: s.conversation_id, title: c?.title || "", locked: !!c?.locked, url: linkFor(req, s), scope: s.scope,
    messageCount: s.scope === "selected" ? JSON.parse(s.message_ids || "[]").length : null,
    includeFiles: !!s.include_files, access: s.access, allowedEmails: JSON.parse(s.allowed_emails || "[]"),
    expiresAt: s.expires_at, revoked: !!s.revoked, active: active(s), views: s.views, createdAt: s.created_at,
  };
}

// What a viewer would see. Used for the owner's preview AND for the public page, so they can't diverge.
function sanitizedMessages(conversationId, scope, messageIds) {
  let msgs = db.prepare("SELECT id, role, content, created_at FROM messages WHERE conversation_id=? AND role IN ('user','assistant') AND content != '' ORDER BY seq").all(conversationId);
  if (scope === "selected") { const keep = new Set(messageIds); msgs = msgs.filter((m) => keep.has(m.id)); }
  return msgs.map((m) => ({ role: m.role, content: m.content, createdAt: m.created_at }));
}

function parseOptions(req, c) {
  const b = req.body || {};
  const scope = b.scope === "selected" ? "selected" : "all";
  let messageIds = [];
  if (scope === "selected") {
    const own = new Set(db.prepare("SELECT id FROM messages WHERE conversation_id=?").all(c.id).map((r) => r.id));
    messageIds = (Array.isArray(b.messageIds) ? b.messageIds : []).filter((i) => own.has(i));
    if (!messageIds.length) throw new HttpError(400, "Select at least one message to share.");
  }
  const access = b.access === "restricted" ? "restricted" : "anyone";
  let emails = [];
  if (access === "restricted") {
    emails = [...new Set((Array.isArray(b.allowedEmails) ? b.allowedEmails : []).map((e) => String(e).trim().toLowerCase()).filter(isEmail))];
    if (!emails.length) throw new HttpError(400, "Add at least one email address that may view this link.");
  }
  let expiresAt = null;
  if (b.expiresAt) { expiresAt = Number(b.expiresAt); if (!Number.isFinite(expiresAt) || expiresAt <= now()) throw new HttpError(400, "Expiry must be in the future."); }
  const includeFiles = !!b.includeFiles;
  const fileIds = includeFiles ? (Array.isArray(b.fileIds) ? b.fileIds.filter(isId) : []).filter((f) => db.prepare("SELECT 1 FROM files WHERE id=? AND user_id=?").get(f, req.user.id)) : [];
  return { scope, messageIds, access, emails, expiresAt, includeFiles: includeFiles && fileIds.length ? 1 : 0, fileIds };
}

// Preview exactly what would be shared, plus a plain-language statement of who can open it.
sharesRouter.post("/preview", wrap((req, res) => {
  const c = getConversation(req, req.body?.conversationId);
  if (c.locked) throw new HttpError(409, "Remove the lock before sharing this conversation.");
  const o = parseOptions(req, c);
  res.json({
    title: c.title, messages: sanitizedMessages(c.id, o.scope, o.messageIds), filesIncluded: o.fileIds.length,
    audience: o.access === "anyone" ? "Anyone who has the link can read this — no sign-in needed." : `Only signed-in RY users with these emails: ${o.emails.join(", ")}.`,
    excluded: ["Your name, email and profile", "Attachments and images (unless you selected them)", "Hidden instructions and internal metadata", "Memory and other conversations"],
    expiresAt: o.expiresAt,
  });
}));

sharesRouter.post("/", wrap((req, res) => {
  if (req.body?.confirm !== true) throw new HttpError(400, "Sharing must be confirmed.");
  const c = getConversation(req, req.body?.conversationId);
  if (c.locked) throw new HttpError(409, "Remove the lock before sharing this conversation.");
  const o = parseOptions(req, c), token = randomToken(32), id = uid();
  db.prepare(`INSERT INTO shares (id, user_id, conversation_id, token_hash, token_enc, scope, message_ids, include_files, file_ids, access, allowed_emails, expires_at, created_at)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, req.user.id, c.id, sha256(token), encrypt(token), o.scope, JSON.stringify(o.messageIds), o.includeFiles, JSON.stringify(o.fileIds), o.access, JSON.stringify(o.emails), o.expiresAt, now());
  audit(req.user.id, "share_created", `${c.id} ${o.access}`, req.ip);
  res.status(201).json({ share: shareView(req, db.prepare("SELECT * FROM shares WHERE id=?").get(id)) });
}));

sharesRouter.get("/", (req, res) => {
  const rows = db.prepare("SELECT * FROM shares WHERE user_id=? ORDER BY created_at DESC").all(req.user.id);
  res.json({ shares: rows.map((s) => shareView(req, s)) });
});

sharesRouter.patch("/:id", wrap((req, res) => {
  const s = db.prepare("SELECT * FROM shares WHERE id=? AND user_id=?").get(req.params.id, req.user.id);
  if (!s || s.revoked) throw new HttpError(404, "Share link not found.");
  const b = req.body || {}, sets = [], vals = [];
  if ("access" in b) {
    const access = b.access === "restricted" ? "restricted" : "anyone";
    const emails = access === "restricted" ? [...new Set((b.allowedEmails || JSON.parse(s.allowed_emails || "[]")).map((e) => String(e).trim().toLowerCase()).filter(isEmail))] : [];
    if (access === "restricted" && !emails.length) throw new HttpError(400, "Add at least one email address.");
    sets.push("access=?", "allowed_emails=?"); vals.push(access, JSON.stringify(emails));
  } else if ("allowedEmails" in b && s.access === "restricted") {
    const emails = [...new Set(b.allowedEmails.map((e) => String(e).trim().toLowerCase()).filter(isEmail))];
    if (!emails.length) throw new HttpError(400, "Add at least one email address.");
    sets.push("allowed_emails=?"); vals.push(JSON.stringify(emails));
  }
  if ("expiresAt" in b) {
    if (b.expiresAt === null) { sets.push("expires_at=NULL"); }
    else { const t = Number(b.expiresAt); if (!Number.isFinite(t) || t <= now()) throw new HttpError(400, "Expiry must be in the future."); sets.push("expires_at=?"); vals.push(t); }
  }
  if (!sets.length) throw new HttpError(400, "Nothing to change.");
  db.prepare(`UPDATE shares SET ${sets.join(", ")} WHERE id=?`).run(...vals, s.id);
  res.json({ share: shareView(req, db.prepare("SELECT * FROM shares WHERE id=?").get(s.id)) });
}));

// Revocation is immediate: the public route checks `revoked` on every request.
sharesRouter.delete("/:id", wrap((req, res) => {
  const r = db.prepare("UPDATE shares SET revoked=1 WHERE id=? AND user_id=?").run(req.params.id, req.user.id);
  if (!r.changes) throw new HttpError(404, "Share link not found.");
  audit(req.user.id, "share_revoked", req.params.id, req.ip);
  res.json({ ok: true });
}));
sharesRouter.post("/revoke-all", (req, res) => {
  const r = db.prepare("UPDATE shares SET revoked=1 WHERE user_id=? AND revoked=0").run(req.user.id);
  audit(req.user.id, "share_revoked_all", String(r.changes), req.ip);
  res.json({ revoked: r.changes });
});

// ---- public (no account needed for 'anyone' links) ---------------------------------------
publicShareRouter.use((_req, res, next) => { res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" }); next(); });
publicShareRouter.use(limiters.api());

publicShareRouter.get("/:token", (req, res) => {
  const token = clampStr(req.params.token, 100);
  const s = db.prepare("SELECT * FROM shares WHERE token_hash=?").get(sha256(token));
  // Deliberately identical response for unknown, revoked and expired links.
  const gone = () => res.status(404).json({ error: "This link isn't available. It may have been revoked or expired." });
  if (!s || !active(s)) return gone();
  const c = db.prepare("SELECT id, title, locked FROM conversations WHERE id=?").get(s.conversation_id);
  if (!c) return gone();
  // A share never bypasses a conversation lock: while locked, the link shows nothing.
  if (c.locked) return res.status(423).json({ error: "The owner has locked this conversation, so it can't be viewed right now." });
  if (s.access === "restricted") {
    if (!req.user) return res.status(401).json({ error: "Sign in to RY to view this conversation.", needsLogin: true });
    if (!JSON.parse(s.allowed_emails || "[]").includes(req.user.email.toLowerCase())) return res.status(403).json({ error: "This conversation wasn't shared with your account." });
  }
  db.prepare("UPDATE shares SET views = views + 1 WHERE id=?").run(s.id);
  const files = s.include_files ? db.prepare(`SELECT id, name, size FROM files WHERE id IN (${JSON.parse(s.file_ids || "[]").map(() => "?").join(",") || "NULL"})`).all(...JSON.parse(s.file_ids || "[]")) : [];
  res.json({ title: c.title, messages: sanitizedMessages(c.id, s.scope, JSON.parse(s.message_ids || "[]")), files, expiresAt: s.expires_at, sharedAt: s.created_at });
});

// Selected files only (never anything else the owner has uploaded).
publicShareRouter.get("/:token/files/:fileId", wrap(async (req, res) => {
  const s = db.prepare("SELECT * FROM shares WHERE token_hash=?").get(sha256(clampStr(req.params.token, 100)));
  if (!s || !active(s) || !s.include_files || !JSON.parse(s.file_ids || "[]").includes(req.params.fileId)) throw new HttpError(404, "Not available.");
  if (db.prepare("SELECT locked FROM conversations WHERE id=?").get(s.conversation_id)?.locked) throw new HttpError(423, "Locked.");
  if (s.access === "restricted" && (!req.user || !JSON.parse(s.allowed_emails || "[]").includes(req.user.email.toLowerCase()))) throw new HttpError(403, "Not allowed.");
  const { sendStoredFile } = await import("../services/storage.js");
  if (!sendStoredFile(res, s.user_id, req.params.fileId, { download: true })) throw new HttpError(404, "Not available.");
}));
