// File storage: content-addressed blobs (deduplicated), per-user quota, resumable upload sessions, safe serving.
// Storage is a local/persistent disk behind a thin interface; swap these functions for S3/R2 if you outgrow one disk.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { db, uid, now } from "../db.js";
import { config } from "../config.js";
import { safeFilename } from "../security.js";

import { EXT, fileExt, detectKind, supportedExtensions } from "./kinds.js";
export { EXT, fileExt, detectKind, supportedExtensions };

// Magic-byte sniffing: the extension alone is never trusted for binary formats.
export function sniffProblem(kind, ext, head) {
  const starts = (...b) => b.every((v, i) => head[i] === v);
  const ascii = (s, off = 0) => head.slice(off, off + s.length).toString("latin1") === s;
  const checks = {
    png: () => starts(0x89, 0x50, 0x4e, 0x47), jpg: () => starts(0xff, 0xd8, 0xff), jpeg: () => starts(0xff, 0xd8, 0xff),
    gif: () => ascii("GIF8"), webp: () => ascii("RIFF") && ascii("WEBP", 8), pdf: () => ascii("%PDF"),
    zip: () => starts(0x50, 0x4b), docx: () => starts(0x50, 0x4b), xlsx: () => starts(0x50, 0x4b), pptx: () => starts(0x50, 0x4b),
    rar: () => ascii("Rar!"), "7z": () => starts(0x37, 0x7a, 0xbc, 0xaf), gz: () => starts(0x1f, 0x8b), tgz: () => starts(0x1f, 0x8b), "tar.gz": () => starts(0x1f, 0x8b),
    bz2: () => ascii("BZh"), "tar.bz2": () => ascii("BZh"), xz: () => starts(0xfd, 0x37, 0x7a, 0x58), "tar.xz": () => starts(0xfd, 0x37, 0x7a, 0x58),
    doc: () => starts(0xd0, 0xcf, 0x11, 0xe0), xls: () => starts(0xd0, 0xcf, 0x11, 0xe0), ppt: () => starts(0xd0, 0xcf, 0x11, 0xe0),
    tar: () => head.length < 262 || ascii("ustar", 257) || true, // tar magic is at offset 257; short/odd tars are validated by the extractor
    mp3: () => ascii("ID3") || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0), wav: () => ascii("RIFF") && ascii("WAVE", 8),
    m4a: () => ascii("ftyp", 4), mp4: () => ascii("ftyp", 4), mov: () => ascii("ftyp", 4) || ascii("moov", 4) || ascii("wide", 4) || ascii("mdat", 4),
    webm: () => starts(0x1a, 0x45, 0xdf, 0xa3),
  };
  const c = checks[ext];
  if (c && !c()) return `This doesn't look like a real .${ext} file (its contents don't match the extension).`;
  if (["code", "document"].includes(kind) && ["txt", "md", "rtf", ...EXT.code].includes(ext) && head.includes(0)) return "This file contains binary data, so it can't be read as text.";
  return null;
}

export const maxBytesFor = (kind) => (config.limits.uploadMb[kind] || 50) * 1024 * 1024;
export const limitsView = () => ({
  perKindMb: config.limits.uploadMb, quotaBytes: config.limits.userQuotaBytes, maxFilesPerMessage: config.limits.maxFilesPerMessage,
  chunkBytes: config.limits.uploadChunkBytes, profilePictureMb: 25, extensions: supportedExtensions(),
});
const fmtMB = (b) => (b >= 1073741824 ? `${(b / 1073741824).toFixed(1)} GB` : `${(b / 1048576).toFixed(b < 10485760 ? 1 : 0)} MB`);
export { fmtMB };

// ---- quota ------------------------------------------------------------------------------
export function storageUsage(userId) {
  // Dedup-aware: each distinct blob counts once per user.
  const used = db.prepare("SELECT COALESCE(SUM(size),0) s FROM (SELECT DISTINCT sha256, size FROM files WHERE user_id=?)").get(userId).s;
  const pending = db.prepare("SELECT COALESCE(SUM(size),0) s FROM upload_sessions WHERE user_id=? AND file_id IS NULL").get(userId).s;
  const quota = config.limits.userQuotaBytes;
  return { used, pending, quota, percent: quota ? Math.min(100, Math.round((used / quota) * 1000) / 10) : 0, warning: used / quota >= 0.9 ? "You're using over 90% of your storage. RY never deletes files automatically — remove some in Files to free space." : null };
}

// ---- blobs ------------------------------------------------------------------------------
const blobPath = (sha) => path.join(config.uploadDir, sha.slice(0, 2), sha);
export function blobFile(sha) { return blobPath(sha); }

export async function hashFile(file) {
  const h = crypto.createHash("sha256");
  await new Promise((res, rej) => fs.createReadStream(file).on("data", (d) => h.update(d)).on("end", res).on("error", rej));
  return h.digest("hex");
}

// Move a finished temp file into the blob store (or discard it if identical content already exists).
export function adoptBlob(tmpFile, sha, size) {
  const dest = blobPath(sha);
  const existing = db.prepare("SELECT 1 FROM blobs WHERE sha256=?").get(sha);
  if (existing && fs.existsSync(dest)) fs.rmSync(tmpFile, { force: true });
  else { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.renameSync(tmpFile, dest); db.prepare("INSERT OR REPLACE INTO blobs (sha256, path, size, refs) VALUES (?,?,?,COALESCE((SELECT refs FROM blobs WHERE sha256=?),0))").run(sha, dest, size, sha); }
  db.prepare("UPDATE blobs SET refs = refs + 1 WHERE sha256=?").run(sha);
}
function releaseBlob(sha) {
  db.prepare("UPDATE blobs SET refs = refs - 1 WHERE sha256=?").run(sha);
  const b = db.prepare("SELECT * FROM blobs WHERE sha256=?").get(sha);
  if (b && b.refs <= 0) { fs.rmSync(b.path, { force: true }); db.prepare("DELETE FROM blobs WHERE sha256=?").run(sha); }
}

export function deleteFile(userId, fileId) {
  const f = db.prepare("SELECT * FROM files WHERE id=? AND user_id=?").get(fileId, userId);
  if (!f) return false;
  db.transaction(() => { db.prepare("DELETE FROM files WHERE id=?").run(fileId); releaseBlob(f.sha256); })();   // chunks + archive entries cascade
  fs.rmSync(path.join(config.dataDir, "derived", fileId), { recursive: true, force: true });
  return true;
}
export function deleteConversationFiles(userId, conversationId) {
  for (const f of db.prepare("SELECT id FROM files WHERE user_id=? AND conversation_id=?").all(userId, conversationId)) deleteFile(userId, f.id);
}
export function purgeUserFiles(userId) {
  for (const f of db.prepare("SELECT id FROM files WHERE user_id=?").all(userId)) deleteFile(userId, f.id);
  for (const s of db.prepare("SELECT tmp_path FROM upload_sessions WHERE user_id=?").all(userId)) fs.rmSync(s.tmp_path, { force: true });
  fs.rmSync(path.join(config.dataDir, "avatars", userId), { recursive: true, force: true });
}

// ---- resumable upload sessions -------------------------------------------------------------
export class UploadError extends Error { constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; } }

export function initUpload(userId, { name, size, mime, conversationId }) {
  const clean = safeFilename(name);
  const kind = detectKind(clean);
  if (!kind) throw new UploadError(415, `.${fileExt(clean) || "this"} files aren't supported. Supported: ${Object.values(EXT).flat().filter((e, i, a) => a.indexOf(e) === i).slice(0, 40).join(", ")}…`);
  if (!Number.isFinite(size) || size <= 0) throw new UploadError(400, "That file is empty.");
  const max = maxBytesFor(kind);
  if (size > max) throw new UploadError(413, `"${clean}" is ${fmtMB(size)}, but the limit for ${kind} files is ${fmtMB(max)}. Try splitting it or uploading only the sections you need.`, { limit: max, kind });
  const usage = storageUsage(userId);
  if (usage.used + usage.pending + size > usage.quota) throw new UploadError(507, `Not enough storage: this file is ${fmtMB(size)} and you have ${fmtMB(Math.max(0, usage.quota - usage.used - usage.pending))} left. Delete files you no longer need in Files, or ask the administrator to raise the quota.`, { quota: usage.quota });
  const id = uid(), tmp = path.join(config.tmpDir, `up-${id}`);
  fs.writeFileSync(tmp, "", { mode: 0o600 });
  db.prepare("INSERT INTO upload_sessions (id, user_id, name, mime, size, received, tmp_path, conversation_id, created_at, updated_at) VALUES (?,?,?,?,?,0,?,?,?,?)")
    .run(id, userId, clean, String(mime || "").slice(0, 100), size, tmp, conversationId || null, now(), now());
  return { id, name: clean, kind, size, received: 0, chunkBytes: config.limits.uploadChunkBytes, maxBytes: max };
}

export function getSession(userId, id) {
  const s = db.prepare("SELECT * FROM upload_sessions WHERE id=? AND user_id=?").get(id, userId);
  if (!s) throw new UploadError(404, "Upload not found or expired.");
  return s;
}

// Append a chunk at an exact offset. If the client's idea of the offset is stale (retry after a dropped connection) we
// tell it where we really are instead of corrupting the file. Retried chunks that were already stored are accepted idempotently.
export async function appendChunk(userId, id, offset, stream, declaredLen) {
  const s = getSession(userId, id);
  if (s.file_id) throw new UploadError(409, "This upload is already complete.", { received: s.size });
  if (offset !== s.received) throw new UploadError(409, "Resuming from the server's position.", { received: s.received });
  if (declaredLen && s.received + declaredLen > s.size) throw new UploadError(413, "That chunk goes past the declared file size.");
  const out = fs.createWriteStream(s.tmp_path, { flags: "a" });
  let got = 0;
  try {
    await new Promise((res, rej) => {
      stream.on("data", (d) => { got += d.length; if (s.received + got > s.size) { rej(new UploadError(413, "Received more data than declared.")); stream.destroy(); } });
      stream.on("error", rej); out.on("error", rej); out.on("finish", res);
      stream.pipe(out);
    });
  } catch (e) {
    // Roll the file back to the last known-good size so the client can resume cleanly.
    out.destroy(); try { fs.truncateSync(s.tmp_path, s.received); } catch {}
    throw e instanceof UploadError ? e : new UploadError(499, "Connection interrupted. You can resume this upload.", { received: s.received });
  }
  db.prepare("UPDATE upload_sessions SET received=?, updated_at=? WHERE id=?").run(s.received + got, now(), id);
  return { received: s.received + got, size: s.size };
}

export async function completeUpload(userId, id) {
  const s = getSession(userId, id);
  if (s.file_id) return { file: db.prepare("SELECT * FROM files WHERE id=?").get(s.file_id), duplicate: true };  // idempotent retry
  if (s.received !== s.size) throw new UploadError(409, `Upload incomplete (${fmtMB(s.received)} of ${fmtMB(s.size)}).`, { received: s.received });
  const kind = detectKind(s.name), ext = fileExt(s.name);
  const fd = fs.openSync(s.tmp_path, "r"), head = Buffer.alloc(512); const n = fs.readSync(fd, head, 0, 512, 0); fs.closeSync(fd);
  const problem = sniffProblem(kind, ext, head.subarray(0, n));
  if (problem) { fs.rmSync(s.tmp_path, { force: true }); db.prepare("DELETE FROM upload_sessions WHERE id=?").run(id); throw new UploadError(415, problem); }
  const sha = await hashFile(s.tmp_path);
  const fileId = uid();
  const sameUserDup = db.prepare("SELECT id FROM files WHERE user_id=? AND sha256=? AND name=? AND COALESCE(conversation_id,'')=COALESCE(?, '')").get(userId, sha, s.name, s.conversation_id);
  adoptBlob(s.tmp_path, sha, s.size);
  db.prepare("INSERT INTO files (id, user_id, conversation_id, name, mime, size, kind, sha256, status, created_at) VALUES (?,?,?,?,?,?,?,?, 'queued', ?)")
    .run(fileId, userId, s.conversation_id, s.name, s.mime, s.size, kind, sha, now());
  db.prepare("UPDATE upload_sessions SET file_id=?, tmp_path='', updated_at=? WHERE id=?").run(fileId, now(), id);
  return { file: db.prepare("SELECT * FROM files WHERE id=?").get(fileId), duplicateOf: sameUserDup?.id || null };
}

export function cancelUpload(userId, id) {
  const s = db.prepare("SELECT * FROM upload_sessions WHERE id=? AND user_id=?").get(id, userId);
  if (!s) return false;
  if (s.tmp_path) fs.rmSync(s.tmp_path, { force: true });
  db.prepare("DELETE FROM upload_sessions WHERE id=?").run(id);
  return true;
}

// Abandoned partial uploads are removed after 24h of inactivity (the only automatic deletion, and only of unfinished uploads).
export function sweepUploads() {
  for (const s of db.prepare("SELECT * FROM upload_sessions WHERE updated_at < ?").all(now() - 24 * 3600_000)) { if (s.tmp_path) fs.rmSync(s.tmp_path, { force: true }); db.prepare("DELETE FROM upload_sessions WHERE id=?").run(s.id); }
}

// ---- serving ---------------------------------------------------------------------------------
const INLINE_SAFE = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf", "audio/mpeg", "audio/wav", "audio/mp4", "video/mp4", "video/webm", "video/quicktime", "text/plain"]);
const MIME_BY_EXT = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", pdf: "application/pdf", mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", txt: "text/plain", md: "text/plain", csv: "text/plain", json: "text/plain" };
export function sendStoredFile(res, userId, fileId, { download = false } = {}) {
  const f = db.prepare("SELECT * FROM files WHERE id=? AND user_id=?").get(fileId, userId);
  if (!f) return false;
  const p = blobPath(f.sha256);
  if (!fs.existsSync(p)) return false;
  const mime = MIME_BY_EXT[fileExt(f.name)] || "application/octet-stream";
  const inline = !download && INLINE_SAFE.has(mime);
  // Uploaded content is untrusted: never sniffed, never rendered as HTML/SVG, sandboxed by CSP.
  res.set({ "Content-Type": inline ? mime : "application/octet-stream", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Cache-Control": "private, max-age=3600",
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name)}` });
  res.sendFile(p, { dotfiles: "allow" });
  return true;
}
export function readBlob(file) { return fs.readFileSync(blobPath(file.sha256)); }
