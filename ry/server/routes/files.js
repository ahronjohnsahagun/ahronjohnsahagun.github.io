// Uploads (resumable, chunked), file library, previews, archive tree/search, retry, passwords, storage usage.
import { Router } from "express";
import express from "express";
import fs from "node:fs";
import { db, now } from "../db.js";
import { requireAuth } from "../auth.js";
import { wrap, HttpError, hasGrant } from "../access.js";
import { asInt, isId, clampStr, limiters } from "../security.js";
import * as S from "../services/storage.js";
import { enqueueFile, cancelFileJob } from "../services/jobs.js";

export const filesRouter = Router();
filesRouter.use(requireAuth);

const view = (f) => ({
  id: f.id, name: f.name, size: f.size, kind: f.kind, mime: f.mime, status: f.status, note: f.note, coverage: f.coverage,
  chunks: f.chunk_count, conversationId: f.conversation_id, createdAt: f.created_at, meta: f.meta ? JSON.parse(f.meta) : null,
  // Plain-language processing state for the UI: Queued / Processing / Completed / Failed (+ the special cases).
  state: { queued: "Queued", processing: "Processing", ready: "Completed", failed: "Failed", needs_password: "Needs password", unsupported: "Can't be read" }[f.status] || f.status,
});
const fail = (e) => { if (e instanceof S.UploadError) throw new HttpError(e.status, e.message, e.extra || {}); throw e; };

// Everything the UI needs to show limits *before* anyone picks a file.
filesRouter.get("/limits", (req, res) => res.json({ ...S.limitsView(), usage: S.storageUsage(req.user.id) }));
filesRouter.get("/storage", (req, res) => res.json(S.storageUsage(req.user.id)));

// ---- resumable upload protocol -----------------------------------------------------------
//  POST /uploads {name,size,mime,conversationId}      -> {id, chunkBytes}
//  PUT  /uploads/:id?offset=N  (raw chunk body)        -> {received}   409 {received} if offset is stale (client resumes from there)
//  GET  /uploads/:id                                    -> {received,size}
//  POST /uploads/:id/complete                           -> {file}      (idempotent)
//  DELETE /uploads/:id                                  -> cancel
filesRouter.post("/uploads", limiters.upload(), wrap((req, res) => {
  const b = req.body || {};
  let conv = null;
  if (b.conversationId) { conv = db.prepare("SELECT id, locked FROM conversations WHERE id=? AND user_id=?").get(b.conversationId, req.user.id); if (!conv) throw new HttpError(404, "Conversation not found."); }
  try { res.status(201).json(S.initUpload(req.user.id, { name: clampStr(b.name, 300), size: Number(b.size), mime: b.mime, conversationId: conv?.id })); } catch (e) { fail(e); }
}));
filesRouter.get("/uploads/:id", wrap((req, res) => { try { const s = S.getSession(req.user.id, req.params.id); res.json({ received: s.received, size: s.size, complete: !!s.file_id, fileId: s.file_id }); } catch (e) { fail(e); } }));
filesRouter.put("/uploads/:id", wrap(async (req, res) => {
  const len = parseInt(req.get("content-length") || "0", 10) || 0;
  try { res.json(await S.appendChunk(req.user.id, req.params.id, asInt(req.query.offset, -1), req, len)); } catch (e) { fail(e); }
}));
filesRouter.post("/uploads/:id/complete", wrap(async (req, res) => {
  try {
    const { file, duplicateOf } = await S.completeUpload(req.user.id, req.params.id);
    if (file.status === "queued") enqueueFile(req.user.id, file.id);
    res.status(201).json({ file: view(db.prepare("SELECT * FROM files WHERE id=?").get(file.id)), duplicateOf: duplicateOf || null });
  } catch (e) { fail(e); }
}));
filesRouter.delete("/uploads/:id", (req, res) => res.json({ ok: S.cancelUpload(req.user.id, req.params.id) }));

// ---- library -------------------------------------------------------------------------------
filesRouter.get("/", wrap((req, res) => {
  const q = clampStr(req.query.q, 100).trim(), kind = clampStr(req.query.kind, 20), limit = asInt(req.query.limit, 50, 1, 200), before = asInt(req.query.before, Number.MAX_SAFE_INTEGER);
  const where = ["user_id = ?", "created_at < ?"], args = [req.user.id, before];
  if (q) { where.push("name LIKE ? ESCAPE '\\'"); args.push(`%${q.replace(/[%_\\]/g, "\\$&")}%`); }
  if (kind) { where.push("kind = ?"); args.push(kind); }
  if (isId(req.query.conversationId)) {
    const cv = db.prepare("SELECT id, locked FROM conversations WHERE id=? AND user_id=?").get(req.query.conversationId, req.user.id);
    if (!cv) throw new HttpError(404, "Conversation not found.");
    if (cv.locked && !hasGrant(req, cv.id)) throw new HttpError(423, "That conversation is locked.", { locked: true });
    where.push("conversation_id = ?"); args.push(cv.id);
  }
  // Files that live in a locked conversation are hidden from the library until that conversation is unlocked.
  where.push("(conversation_id IS NULL OR conversation_id NOT IN (SELECT id FROM conversations WHERE user_id = ? AND locked = 1" + [...lockedGrants(req)].map(() => " AND id != ?").join("") + "))");
  args.push(req.user.id, ...lockedGrants(req));
  const rows = db.prepare(`SELECT * FROM files WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT ?`).all(...args, limit + 1);
  res.json({ files: rows.slice(0, limit).map(view), hasMore: rows.length > limit, usage: S.storageUsage(req.user.id) });
}));
const lockedGrants = (req) => db.prepare("SELECT id FROM conversations WHERE user_id=? AND locked=1").all(req.user.id).map((c) => c.id).filter((id) => hasGrant(req, id));

// Files tied to a locked conversation obey that conversation's lock.
function ownFile(req, id) {
  const f = isId(id) ? db.prepare("SELECT * FROM files WHERE id=? AND user_id=?").get(id, req.user.id) : null;
  if (!f) throw new HttpError(404, "File not found.");
  if (f.conversation_id) {
    const c = db.prepare("SELECT locked FROM conversations WHERE id=?").get(f.conversation_id);
    if (c?.locked && !hasGrant(req, f.conversation_id)) throw new HttpError(423, "This file belongs to a locked conversation.", { locked: true });
  }
  return f;
}
export { ownFile };

filesRouter.get("/:id", wrap((req, res) => res.json({ file: view(ownFile(req, req.params.id)) })));
filesRouter.get("/:id/status", wrap((req, res) => { const f = ownFile(req, req.params.id); res.json({ id: f.id, status: f.status, state: view(f).state, note: f.note, coverage: f.coverage }); }));

// Preview / download. `thumb=N` returns a resized image (cached by the browser) so lists don't pull full-size originals.
filesRouter.get("/:id/content", wrap(async (req, res) => {
  const f = ownFile(req, req.params.id);
  const w = asInt(req.query.thumb, 0, 0, 2000);
  if (w && f.kind === "image") {
    const sharp = (await import("sharp")).default;
    try { const buf = await sharp(S.blobFile(f.sha256), { limitInputPixels: 268_000_000 }).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer(); return res.set({ "Content-Type": "image/webp", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" }).send(buf); }
    catch { /* fall through to the original */ }
  }
  if (!S.sendStoredFile(res, req.user.id, f.id, { download: req.query.download === "1" })) throw new HttpError(404, "The stored file is missing.");
}));

filesRouter.delete("/:id", wrap((req, res) => {
  const f = ownFile(req, req.params.id);
  if (req.body?.confirm !== true) throw new HttpError(400, "Deletion must be confirmed.");
  cancelFileJob(f.id); S.deleteFile(req.user.id, f.id);
  res.json({ ok: true, usage: S.storageUsage(req.user.id) });
}));

filesRouter.post("/:id/retry", wrap((req, res) => {
  const f = ownFile(req, req.params.id);
  if (!["failed", "unsupported", "needs_password"].includes(f.status) && !(f.status === "ready" && req.body?.force)) throw new HttpError(409, "Nothing to retry.");
  enqueueFile(req.user.id, f.id);
  res.json({ file: view(db.prepare("SELECT * FROM files WHERE id=?").get(f.id)) });
}));
filesRouter.post("/:id/cancel", wrap((req, res) => { const f = ownFile(req, req.params.id); cancelFileJob(f.id); db.prepare("UPDATE files SET status='failed', note='Processing was cancelled. You can retry.' WHERE id=?").run(f.id); res.json({ ok: true }); }));

// Password for an encrypted archive. Held in memory for that one job only; never stored.
filesRouter.post("/:id/password", limiters.auth(), wrap((req, res) => {
  const f = ownFile(req, req.params.id);
  if (f.kind !== "archive") throw new HttpError(400, "Only archives take a password.");
  const pw = String(req.body?.password || "");
  if (!pw || pw.length > 256) throw new HttpError(400, "Enter the archive password.");
  enqueueFile(req.user.id, f.id, { password: pw });
  res.json({ file: view(db.prepare("SELECT * FROM files WHERE id=?").get(f.id)) });
}));

// ---- archives & search ------------------------------------------------------------------------
filesRouter.get("/:id/tree", wrap((req, res) => {
  const f = ownFile(req, req.params.id);
  if (f.kind !== "archive") throw new HttpError(400, "Not an archive.");
  const q = clampStr(req.query.q, 100).trim().toLowerCase();
  const rows = db.prepare("SELECT path, size, is_dir, ext, analyzable, note FROM archive_entries WHERE file_id=? ORDER BY path LIMIT 20000").all(f.id)
    .filter((r) => !q || r.path.toLowerCase().includes(q));
  res.json({ file: view(f), entries: rows.map((r) => ({ path: r.path, size: r.size, dir: !!r.is_dir, ext: r.ext, readable: !!r.analyzable, note: r.note })) });
}));

// Full-text search inside one file/archive (FTS5, ranked), returning locator-tagged snippets.
export function searchChunks(userId, { q, fileIds, pathLike, limit = 8 }) {
  const terms = String(q).replace(/[^\p{L}\p{N}\s_]/gu, " ").split(/\s+/).filter((t) => t.length > 1).slice(0, 12);
  if (!terms.length) return [];
  const fts = terms.map((t) => `"${t}"*`).join(" OR ");
  const ids = fileIds?.length ? ` AND c.file_id IN (${fileIds.map(() => "?").join(",")})` : "";
  const sql = `SELECT c.file_id, c.path, c.locator, c.ord, snippet(chunks_fts, 0, '«', '»', ' … ', 24) AS snip, c.text, f.name
    FROM chunks_fts JOIN file_chunks c ON c.id = chunks_fts.rowid JOIN files f ON f.id = c.file_id
    WHERE chunks_fts MATCH ? AND c.user_id = ?${ids}${pathLike ? " AND c.path LIKE ?" : ""} ORDER BY bm25(chunks_fts) LIMIT ?`;
  const args = [fts, userId, ...(fileIds || []), ...(pathLike ? [pathLike] : []), limit];
  return db.prepare(sql).all(...args);
}
filesRouter.get("/:id/search", wrap((req, res) => {
  const f = ownFile(req, req.params.id);
  const hits = searchChunks(req.user.id, { q: clampStr(req.query.q, 200), fileIds: [f.id], limit: asInt(req.query.limit, 10, 1, 30) });
  res.json({ hits: hits.map((h) => ({ path: h.path, locator: h.locator, snippet: h.snip })) });
}));

// Text of one member / the file itself, by chunk range (so big files are read in pieces, never whole).
export function readChunks(userId, fileId, { path = "", from = 0, count = 6 }) {
  return db.prepare("SELECT path, ord, locator, text FROM file_chunks WHERE file_id=? AND user_id=? AND path=? AND ord>=? ORDER BY ord LIMIT ?").all(fileId, userId, path, from, count);
}
filesRouter.get("/:id/read", wrap((req, res) => {
  const f = ownFile(req, req.params.id);
  const rows = readChunks(req.user.id, f.id, { path: clampStr(req.query.path, 500), from: asInt(req.query.from, 0, 0), count: asInt(req.query.count, 6, 1, 20) });
  res.json({ chunks: rows, fileCoverage: f.coverage });
}));
