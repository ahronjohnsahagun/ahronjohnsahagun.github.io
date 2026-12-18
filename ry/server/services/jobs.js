// Background job runner (in-process, SQLite-backed so queued work survives restarts).
// Handles file processing (text extraction, chunk indexing, archive inspection, transcription).
import fs from "node:fs";
import path from "node:path";
import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import { db, uid, now } from "../db.js";
import { config } from "../config.js";
import { blobFile } from "./storage.js";
import { extractFile } from "./extract.js";
import { transcribeFile, speechAvailable } from "./media.js";

const __dir = path.dirname(fileURLToPath(import.meta.url));
const running = new Map();          // fileId -> { cancel() }
const secrets = new Map();          // jobId -> archive password. Memory only: never written to the database or logs.
let active = 0, timer = null;

export function enqueueFile(userId, fileId, extra = null) {
  // One live job per file: retried requests don't process twice.
  const dup = db.prepare("SELECT id FROM jobs WHERE kind='file' AND ref_id=? AND status IN ('queued','running')").get(fileId);
  if (dup) return dup.id;
  const id = uid();
  const { password, ...persistable } = extra || {};
  if (password) secrets.set(id, password);
  db.prepare("INSERT INTO jobs (id, user_id, kind, ref_id, extra, created_at, updated_at) VALUES (?,?, 'file', ?, ?, ?, ?)").run(id, userId, fileId, Object.keys(persistable).length ? JSON.stringify(persistable) : null, now(), now());
  db.prepare("UPDATE files SET status='queued', note=NULL WHERE id=?").run(fileId);
  kick();
  return id;
}

export function kick() { setImmediate(pump); }
export function startJobs() {
  // Anything left 'running' by a crash goes back in the queue.
  db.prepare("UPDATE jobs SET status='queued' WHERE status='running'").run();
  timer = setInterval(pump, 3000); timer.unref?.();
  pump();
}
export function stopJobs() { if (timer) clearInterval(timer); for (const r of running.values()) r.cancel?.(); }
export function cancelFileJob(fileId) { running.get(fileId)?.cancel?.(); db.prepare("UPDATE jobs SET status='failed', error='cancelled' WHERE ref_id=? AND status IN ('queued','running')").run(fileId); }

function pump() {
  while (active < config.limits.jobConcurrency) {
    const j = db.prepare("SELECT * FROM jobs WHERE status='queued' ORDER BY created_at LIMIT 1").get();
    if (!j) return;
    db.prepare("UPDATE jobs SET status='running', attempts=attempts+1, updated_at=? WHERE id=?").run(now(), j.id);
    active++;
    runJob(j).catch(() => {}).finally(() => { active--; pump(); });
  }
}

async function runJob(job) {
  const file = db.prepare("SELECT * FROM files WHERE id=?").get(job.ref_id);
  if (!file) { db.prepare("UPDATE jobs SET status='done' WHERE id=?").run(job.id); return; }
  db.prepare("UPDATE files SET status='processing', note=NULL WHERE id=?").run(file.id);
  try {
    const extra = job.extra ? JSON.parse(job.extra) : {};
    extra.password = secrets.get(job.id);
    secrets.delete(job.id);
    await processFile(file, extra);
    db.prepare("UPDATE jobs SET status='done', updated_at=? WHERE id=?").run(now(), job.id);
  } catch (e) {
    const transient = e?.transient && job.attempts < 3;
    db.prepare("UPDATE jobs SET status=?, error=?, updated_at=? WHERE id=?").run(transient ? "queued" : "failed", String(e?.message || e).slice(0, 300), now(), job.id);
    if (!transient) db.prepare("UPDATE files SET status='failed', note=? WHERE id=?").run(`Processing failed: ${String(e?.message || "unknown error").slice(0, 200)}. You can retry.`, file.id);
    else await new Promise((r) => setTimeout(r, 1000 * job.attempts));
  }
}

function storeChunks(file, chunks, pathInArchive = "", startOrd = 0) {
  const ins = db.prepare("INSERT INTO file_chunks (file_id, user_id, path, ord, locator, text) VALUES (?,?,?,?,?,?)");
  db.transaction(() => chunks.forEach((c, i) => ins.run(file.id, file.user_id, pathInArchive, startOrd + i, c.locator || "", c.text)))();
}

async function processFile(file, extra) {
  db.prepare("DELETE FROM file_chunks WHERE file_id=?").run(file.id);
  db.prepare("DELETE FROM archive_entries WHERE file_id=?").run(file.id);
  const blob = blobFile(file.sha256);
  if (file.kind === "archive") return processArchive(file, blob, extra.password);
  if (file.kind === "audio" || file.kind === "video") return processMedia(file, blob);
  const r = await extractFile(blob, file.name, file.kind, { cap: config.limits.indexMaxBytesPerFile });
  if (r.unsupported) { db.prepare("UPDATE files SET status='unsupported', note=?, coverage=0 WHERE id=?").run(r.note, file.id); return; }
  if (r.chunks?.length) storeChunks(file, r.chunks);
  let meta = r.meta || {};
  if (file.kind === "image") {
    const sharp = (await import("sharp")).default;
    try { const m = await sharp(blob, { limitInputPixels: 268_000_000 }).metadata(); meta = { width: m.width, height: m.height, format: m.format }; } catch { throw Object.assign(new Error("This image couldn't be decoded."), { transient: false }); }
  }
  db.prepare("UPDATE files SET status='ready', note=?, coverage=?, chunk_count=?, meta=? WHERE id=?")
    .run(r.note || null, r.visual ? 1 : r.coverage ?? 1, r.chunks?.length || 0, JSON.stringify(meta), file.id);
}

// Archive inspection runs in an isolated child process with no secrets in its environment.
function processArchive(file, blob, password) {
  return new Promise((resolve, reject) => {
    const outDir = path.join(config.tmpDir, `x-${file.id}-${uid().slice(0, 8)}`);
    const child = fork(path.join(__dir, "archive-worker.js"), [], {
      env: { PATH: process.env.PATH, NODE_ENV: "production" }, execArgv: ["--max-old-space-size=768"], stdio: ["ignore", "ignore", "ignore", "ipc"],
    });
    let ord = 0, finished = false, entriesSeen = 0, removedSpecial = 0;
    const L = { ...config.limits.archive };
    const clean = () => { fs.rmSync(outDir, { recursive: true, force: true }); try { for (const d of fs.readdirSync(config.tmpDir)) if (d.startsWith(path.basename(outDir) + "-layer")) fs.rmSync(path.join(config.tmpDir, d), { recursive: true, force: true }); } catch {} running.delete(file.id); };
    running.set(file.id, { cancel: () => { finished = true; child.kill("SIGKILL"); clean(); } });
    const kill = setTimeout(() => { if (!finished) { child.kill("SIGKILL"); fail("Processing took too long and was stopped.", "limit"); } }, L.timeoutMs + 30_000);
    const insEntry = db.prepare("INSERT OR REPLACE INTO archive_entries (file_id, path, size, is_dir, ext, analyzable, note) VALUES (?,?,?,?,?,?,?)");
    function fail(message, code) {
      if (finished) return; finished = true; clearTimeout(kill); clean();
      if (code === "password") db.prepare("UPDATE files SET status='needs_password', note=? WHERE id=?").run(message, file.id);
      else if (["unsafe", "limit", "bomb", "invalid"].includes(code)) db.prepare("UPDATE files SET status='unsupported', note=?, coverage=0 WHERE id=?").run(message, file.id);
      else db.prepare("UPDATE files SET status='failed', note=? WHERE id=?").run(message + " You can retry.", file.id);
      resolve();
    }
    child.on("message", (m) => {
      if (finished) return;
      if (m.type === "entries") { db.transaction(() => m.entries.forEach((e) => insEntry.run(file.id, e.path, e.size, e.isDir, e.ext, e.analyzable, e.note || null)))(); entriesSeen = m.entries.length; removedSpecial = m.removedSpecial; }
      else if (m.type === "chunks") { storeChunks(file, m.chunks, m.path, ord); ord += m.chunks.length; }
      else if (m.type === "done") {
        finished = true; clearTimeout(kill); clean();
        const s = m.stats, cov = s.wantBytes ? s.readBytes / s.wantBytes : 1;
        const bits = [`${s.fileCount.toLocaleString()} file${s.fileCount === 1 ? "" : "s"} listed; ${s.filesRead.toLocaleString()} of ${s.filesWanted.toLocaleString()} readable file${s.filesWanted === 1 ? "" : "s"} indexed.`];
        if (m.problems.length) bits.push(`${m.problems.length} not fully read (e.g. ${m.problems.slice(0, 3).map((p) => p.path).join(", ")}).`);
        if (removedSpecial) bits.push(`${removedSpecial} link/special entr${removedSpecial === 1 ? "y was" : "ies were"} ignored for safety.`);
        db.prepare("UPDATE files SET status='ready', note=?, coverage=?, chunk_count=?, meta=? WHERE id=?").run(bits.join(" "), cov, ord, JSON.stringify({ ...s, problems: m.problems.slice(0, 50) }), file.id);
        resolve();
      } else if (m.type === "error") fail(m.message, m.code);
    });
    child.on("exit", (code, sig) => { if (!finished) fail(sig ? "Processing was stopped (it needed too much memory or time)." : "This archive couldn't be processed.", "failed"); });
    child.on("error", () => fail("This archive couldn't be processed.", "failed"));
    child.send({ file: blob, name: file.name, password: password || "", outDir, limits: L });
  });
}

async function processMedia(file, blob) {
  if (!speechAvailable()) {
    db.prepare("UPDATE files SET status='ready', note=?, coverage=0 WHERE id=?").run(`Stored, but RY can't read ${file.kind} content because no speech-to-text service is configured on this server. Nothing from this file was analyzed.`, file.id);
    return;
  }
  const r = await transcribeFile(blob, file);
  if (r.chunks.length) storeChunks(file, r.chunks);
  db.prepare("UPDATE files SET status='ready', note=?, coverage=?, chunk_count=?, meta=? WHERE id=?").run(r.note || null, r.coverage, r.chunks.length, JSON.stringify(r.meta || {}), file.id);
}
