// Runs in a SEPARATE child process with a scrubbed environment (no API keys, no DB). It inspects hostile archives:
// validates every path, enforces size/count/ratio limits, extracts into a throw-away directory, strips symlinks and
// special files, reads text from supported members, streams results to the parent, then deletes everything.
// It never executes anything it extracts.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { extractMember } from "./extract.js";
import { detectKind, fileExt } from "./kinds.js";

const require = createRequire(import.meta.url);
const send = (m) => process.send?.(m);

const SKIP_DIRS = new Set(["node_modules", ".git", ".svn", ".hg", "__pycache__", ".venv", "venv", ".idea", ".vscode", "dist", "build", "target", "bin", "obj", ".gradle", "vendor", ".next", ".cache", "coverage"]);
const TEXT_NAMES = new Set(["dockerfile", "makefile", "readme", "license", "changelog", "procfile", "gemfile", "rakefile", ".gitignore", ".env.example", "cmakelists.txt", "pom.xml", "build.gradle"]);
const MEMBER_CAP = 8 * 1024 * 1024;     // a single member larger than this is indexed partially (and flagged)

class Reject extends Error { constructor(msg, code = "rejected") { super(msg); this.code = code; } }

function badPath(p) {
  const n = p.replace(/\\/g, "/");
  if (!n || n.includes("\0")) return "empty or NUL path";
  if (n.startsWith("/") || /^[a-zA-Z]:/.test(n)) return "absolute path";
  const segs = n.split("/").filter((s) => s !== "");
  if (segs.includes("..")) return "path traversal (..)";
  return null;
}
const norm = (p) => p.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");

let sevenZip;
function find7za() {
  if (sevenZip) return sevenZip;
  const bin = require("7zip-bin").path7za;
  try { fs.accessSync(bin, fs.constants.X_OK); return (sevenZip = bin); } catch {}
  try { fs.chmodSync(bin, 0o755); return (sevenZip = bin); } catch {}
  // Read-only install (some containers): run a private copy from the scratch directory instead.
  const copy = path.join(process.env.TMPDIR || "/tmp", `ry-7za-${process.pid}`);
  fs.copyFileSync(bin, copy); fs.chmodSync(copy, 0o755);
  return (sevenZip = copy);
}

function run7za(args, { timeoutMs, onTick, stdin } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(find7za(), args, { stdio: ["ignore", "pipe", "pipe"], env: { PATH: process.env.PATH, LANG: "C.UTF-8" } });
    let out = "", err = "", done = false;
    const kill = (why) => { if (!done) { done = true; p.kill("SIGKILL"); reject(new Reject(why, "limit")); } };
    const timer = setTimeout(() => kill("Processing took too long and was stopped."), timeoutMs);
    const tick = onTick ? setInterval(() => { const why = onTick(); if (why) kill(why); }, 400) : null;
    p.stdout.on("data", (d) => { if (out.length < 64 * 1024 * 1024) out += d; });
    p.stderr.on("data", (d) => { if (err.length < 1024 * 1024) err += d; });
    p.on("close", (code) => { clearTimeout(timer); if (tick) clearInterval(tick); if (!done) { done = true; resolve({ code, out, err }); } });
    p.on("error", (e) => { clearTimeout(timer); if (tick) clearInterval(tick); if (!done) { done = true; reject(e); } });
  });
}

function parseSlt(text) {
  // 7z `l -slt`: a header block (with "Type ="), a ---------- line, then one block per member.
  const [head, body = ""] = text.split(/\n-{10}\n/);
  const type = (head.match(/^Type = (.+)$/m) || [])[1]?.trim() || "";
  const rows = body.split(/\n\n+/).map((blk) => {
    const o = {}; for (const line of blk.split("\n")) { const i = line.indexOf(" = "); const j = line.endsWith(" =") ? line.length - 2 : -1; if (i > 0) o[line.slice(0, i)] = line.slice(i + 3).replace(/\r$/, ""); else if (j > 0) o[line.slice(0, j)] = ""; } return o;
  }).filter((o) => Object.keys(o).length);
  return { type, rows };
}

function dirStats(root) {
  let bytes = 0, files = 0;
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else { files++; try { bytes += fs.lstatSync(f).size; } catch {} } } };
  try { walk(root); } catch {}
  return { bytes, files };
}

function validate(entries, archiveBytes, L) {
  let total = 0, count = 0;
  const safe = [];
  for (const e of entries) {
    const bad = badPath(e.path);
    if (bad) throw new Reject(`This archive contains an unsafe path ("${String(e.path).slice(0, 80)}": ${bad}), so it was rejected.`, "unsafe");
    if (e.path.replace(/\\/g, "/").split("/").length > L.maxPathDepth) throw new Reject("This archive nests folders unreasonably deep, so it was rejected.", "unsafe");
    if (e.link) continue;            // symlinks/hardlinks are never created
    if (!e.dir) { total += e.size; count++; }
    safe.push(e);
  }
  if (count > L.maxFiles) throw new Reject(`This archive has ${count.toLocaleString()} files; the limit is ${L.maxFiles.toLocaleString()}.`, "limit");
  if (total > L.maxExtractedBytes) throw new Reject(`This archive expands to ${(total / 1048576).toFixed(0)} MB; the limit is ${(L.maxExtractedBytes / 1048576).toFixed(0)} MB.`, "limit");
  if (total > 64 * 1048576 && archiveBytes > 0 && total / archiveBytes > L.maxRatio) throw new Reject(`This archive expands ${Math.round(total / archiveBytes)}× — that looks like a decompression bomb, so it was rejected.`, "bomb");
  return { safe, total, count };
}

// ---- 7-Zip family (zip, 7z, tar, gz, bz2, xz) ----
async function list7z(file, password) {
  const args = ["l", "-slt", "-y", "-bd", ...(password ? [`-p${password}`] : ["-p"]), file];
  const { code, out, err } = await run7za(args, { timeoutMs: 60_000 });
  const all = (out + err);
  if (/Wrong password|Cannot open encrypted archive|Enter password/i.test(all) && !password) throw new Reject("This archive is password-protected.", "password");
  if (/Wrong password/i.test(all)) throw new Reject("That password isn't correct.", "password");
  if (code !== 0 && code !== 1 && !out.includes("----------")) throw new Reject("This doesn't look like a valid, readable archive.", "invalid");
  const { type, rows } = parseSlt(out);
  const entries = rows.map((r) => {
    const attrs = r.Attributes || "";
    return {
      path: norm(r.Path || ""), size: parseInt(r.Size || "0", 10) || 0,
      dir: r.Folder === "+" || attrs.startsWith("D"),
      link: !!(r["Symbolic Link"] || r["Hard Link"]) || /^l/.test(attrs) || /(^|\s)l[rwx-]{9}/.test(attrs) || attrs.includes("_ lrw"),
      encrypted: r.Encrypted === "+",
    };
  });
  return { type: type.toLowerCase(), entries };
}

async function extract7z(file, outDir, password, L) {
  fs.mkdirSync(outDir, { recursive: true });
  const args = ["x", "-y", "-bd", `-o${outDir}`, ...(password ? [`-p${password}`] : ["-p"]), file];
  const { code, err } = await run7za(args, { timeoutMs: L.timeoutMs, onTick: () => { const s = dirStats(outDir); if (s.bytes > L.maxExtractedBytes) return "The archive expanded past the size limit while extracting and was stopped."; if (s.files > L.maxFiles * 2) return "The archive contains too many files and was stopped."; return null; } });
  if (/Wrong password/i.test(err)) throw new Reject("That password isn't correct.", "password");
  if (code > 1) throw new Reject("The archive is damaged or could not be extracted.", "invalid");
}

// ---- RAR (WASM unrar; never executes anything) ----
async function inspectRar(file, outDir, password, L) {
  const { createExtractorFromFile } = await import("node-unrar-js");
  fs.mkdirSync(outDir, { recursive: true });
  let ex;
  try { ex = await createExtractorFromFile({ filepath: file, targetPath: outDir, password: password || undefined }); }
  catch (e) { if (/password/i.test(e.message)) throw new Reject(password ? "That password isn't correct." : "This archive is password-protected.", "password"); throw new Reject("This doesn't look like a valid RAR archive.", "invalid"); }
  let headers;
  try { headers = [...ex.getFileList().fileHeaders]; }
  catch (e) { throw new Reject(password ? "That password isn't correct." : "This archive is password-protected.", "password"); }
  if (!password && headers.some((h) => h.flags.encrypted)) throw new Reject("This archive is password-protected.", "password");
  const entries = headers.map((h) => ({ path: norm(h.name), size: h.unpSize || 0, dir: h.flags.directory, link: false, encrypted: h.flags.encrypted }));
  const v = validate(entries, fs.statSync(file).size, L);
  const allow = new Set(v.safe.filter((e) => !e.dir).map((e) => e.path));
  try { [...ex.extract({ files: (h) => allow.has(norm(h.name)) }).files]; }
  catch (e) { throw new Reject(/password/i.test(e.message) ? "That password isn't correct." : "The RAR archive is damaged or could not be extracted.", /password/i.test(e.message) ? "password" : "invalid"); }
  return v;
}

function sanitizeTree(root) {
  // Remove anything that isn't a plain file or directory (symlinks, devices, FIFOs), and anything resolving outside root.
  const realRoot = fs.realpathSync(root);
  let removed = 0; const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name), st = fs.lstatSync(f);
      if (st.isSymbolicLink() || (!st.isFile() && !st.isDirectory())) { fs.rmSync(f, { force: true }); removed++; continue; }
      if (st.isDirectory()) { walk(f); continue; }
      if (st.nlink > 1) { fs.rmSync(f, { force: true }); removed++; continue; }     // hard links to files elsewhere
      if (!fs.realpathSync(f).startsWith(realRoot + path.sep)) { fs.rmSync(f, { force: true }); removed++; continue; }
      files.push({ abs: f, rel: norm(path.relative(root, f)), size: st.size });
    }
  };
  walk(root);
  return { files, removed };
}

function analyzable(rel) {
  const segs = rel.split("/");
  if (segs.slice(0, -1).some((s) => SKIP_DIRS.has(s))) return { ok: false, note: "dependency/build/VCS folder (not indexed)" };
  const base = segs[segs.length - 1], ext = fileExt(base), kind = detectKind(base);
  if (kind && ["code", "document", "spreadsheet", "presentation"].includes(kind)) return { ok: true, kind };
  if (!ext && TEXT_NAMES.has(base.toLowerCase())) return { ok: true, kind: "code" };
  if (kind === "image") return { ok: false, note: "image (listed, not read as text)" };
  if (kind === "archive") return { ok: false, note: "nested archive (not opened)" };
  return { ok: false, note: kind ? `${kind} file (not read)` : "unknown type (not read)" };
}

function looksLikeTar(f) {
  try { const fd = fs.openSync(f, "r"), b = Buffer.alloc(512); const n = fs.readSync(fd, b, 0, 512, 0); fs.closeSync(fd); return n >= 262 && b.toString("latin1", 257, 262) === "ustar"; } catch { return false; }
}

async function main(job) {
  const { file: blob, name, password, outDir, limits: L } = job;
  const archiveBytes = fs.statSync(blob).size;
  const ext = fileExt(name);
  // The blob store names files by hash. Give 7-Zip a correctly named view (symlink) so it can derive inner names (x.tar.xz -> x.tar).
  const stageDir = outDir + "-in"; fs.mkdirSync(stageDir, { recursive: true });
  const file = path.join(stageDir, path.basename(name).replace(/[^\w.\- ]/g, "_") || "archive");
  fs.symlinkSync(blob, file);
  let currentFile = file, depth = 0, validated;
  try {
    if (ext === "rar") { validated = await inspectRar(file, outDir, password, L); }
    else {
      // Single-stream compressors (gzip/bzip2/xz) are unwrapped layer by layer; a tar inside is opened as the next layer.
      const wrapDirs = [];
      while (true) {
        if (++depth > L.maxDepth) throw new Reject("This archive is wrapped in too many layers.", "limit");
        const { type, entries } = await list7z(currentFile, password);
        const stream = ["gzip", "bzip2", "xz"].includes(type);
        if (stream) entries.forEach((e) => { if (!e.path) e.path = "decompressed"; });     // unnamed single member
        const v = validate(entries, archiveBytes, L);
        if (!stream) { await extract7z(currentFile, outDir, password, L); validated = v; break; }
        const stage = outDir + `-layer${depth}`;
        await extract7z(currentFile, stage, password, L);
        wrapDirs.push(stage);
        const inner = fs.readdirSync(stage).map((n) => path.join(stage, n)).filter((f) => fs.lstatSync(f).isFile());
        if (inner.length === 1 && looksLikeTar(inner[0])) { currentFile = inner[0]; continue; }
        // Plain compressed file (not a tar): expose it as the archive's only member.
        fs.mkdirSync(outDir, { recursive: true });
        for (const f of inner) fs.renameSync(f, path.join(outDir, path.basename(f)));
        validated = v; break;
      }
      for (const d of wrapDirs) fs.rmSync(d, { recursive: true, force: true });
    }
    const { files, removed } = sanitizeTree(outDir);
    const dirsSeen = new Set();
    const entries = [];
    for (const f of files.sort((a, b) => a.rel.localeCompare(b.rel))) {
      const parts = f.rel.split("/");
      for (let i = 1; i < parts.length; i++) { const d = parts.slice(0, i).join("/"); if (!dirsSeen.has(d)) { dirsSeen.add(d); entries.push({ path: d, size: 0, isDir: 1, ext: "", analyzable: 0, note: SKIP_DIRS.has(parts[i - 1]) ? "skipped folder" : "" }); } }
      const a = analyzable(f.rel);
      entries.push({ path: f.rel, size: f.size, isDir: 0, ext: fileExt(f.rel), analyzable: a.ok ? 1 : 0, note: a.note || "", _abs: f.abs, _kind: a.kind });
    }
    // Strip internal fields before sending the tree.
    send({ type: "entries", entries: entries.map(({ _abs, _kind, ...e }) => e), removedSpecial: removed });

    // Index readable members, bounded by the per-archive text budget.
    let budget = L.archiveIndexMaxBytes, readBytes = 0, wantBytes = 0, filesRead = 0, filesWanted = 0; const problems = [];
    for (const e of entries.filter((x) => x.analyzable && !x.isDir)) {
      filesWanted++; wantBytes += e.size;
      if (budget <= 0) { problems.push({ path: e.path, note: "not indexed (archive text budget reached)" }); continue; }
      const r = await extractMember(e._abs, e.path, e._kind, { cap: Math.min(MEMBER_CAP, budget) });
      if (r.unsupported || r.failed) { problems.push({ path: e.path, note: r.note }); continue; }
      const used = Math.min(e.size, MEMBER_CAP); budget -= used; readBytes += used * (r.coverage ?? 1); filesRead++;
      if (r.coverage != null && r.coverage < 1) problems.push({ path: e.path, note: r.note || "partially indexed" });
      send({ type: "chunks", path: e.path, chunks: r.chunks });
    }
    send({ type: "done", stats: { archiveBytes, fileCount: files.length, filesWanted, filesRead, wantBytes, readBytes, removedSpecial: removed }, problems });
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
    fs.rmSync(outDir, { recursive: true, force: true });
    for (const d of fs.existsSync(path.dirname(outDir)) ? fs.readdirSync(path.dirname(outDir)) : []) if (d.startsWith(path.basename(outDir) + "-layer")) fs.rmSync(path.join(path.dirname(outDir), d), { recursive: true, force: true });
  }
}

process.on("message", async (job) => {
  try { await main(job); send({ type: "exit", ok: true }); }
  catch (e) { send({ type: "error", code: e.code || "failed", message: e instanceof Reject ? e.message : "This archive couldn't be processed." }); }
  process.exit(0);
});
