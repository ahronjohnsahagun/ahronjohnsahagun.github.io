// Image Studio, documents, data analysis, projects (code / whiteboard / analysis), code runner proxy, notes and voice.
// Nothing here pretends: when a provider isn't configured the endpoint says so, and results are only returned after
// the bytes/files have been produced and checked by the underlying service.
import fs from "node:fs";
import express, { Router } from "express";
import sharp from "sharp";
import { db, uid, now, getSettings } from "../db.js";
import { config, imageConfigured, speechConfigured } from "../config.js";
import { requireAuth } from "../auth.js";
import { wrap, HttpError, hasGrant } from "../access.js";
import { isId, asInt, clampStr, limiters, assertPublicUrl } from "../security.js";
import { capabilities as imageCaps, runImageJob, imageRow, loadInput } from "../services/image.js";
import { createDocument, FORMATS } from "../services/docgen.js";
import { loadTable, analyze } from "../services/dataset.js";
import { blobFile } from "../services/storage.js";
import { transcribeBuffer } from "../services/media.js";
import { moderate, screenInput } from "../ai/guardian.js";

export const studioRouter = Router();
studioRouter.use(requireAuth);
const U = (req) => req.user.id;
const need = (id, what = "Not found.") => { if (!isId(id)) throw new HttpError(404, what); return id; };

// A file that belongs to a locked conversation is only usable once this session has unlocked it.
function ownFileOr404(req, id) {
  const f = db.prepare("SELECT * FROM files WHERE id=? AND user_id=?").get(need(id, "File not found."), U(req));
  if (!f) throw new HttpError(404, "File not found.");
  if (f.conversation_id) {
    const c = db.prepare("SELECT locked FROM conversations WHERE id=?").get(f.conversation_id);
    if (c?.locked && !hasGrant(req, f.conversation_id)) throw new HttpError(423, "That file belongs to a locked conversation.", { locked: true });
  }
  return f;
}

// ---------------- images ----------------
studioRouter.get("/images/capabilities", (req, res) => res.json(imageCaps()));
studioRouter.get("/images", wrap((req, res) => {
  const rows = db.prepare("SELECT id FROM images WHERE user_id=? ORDER BY created_at DESC LIMIT ? OFFSET ?").all(U(req), asInt(req.query.limit, 40, 1, 100), asInt(req.query.offset, 0, 0));
  res.json({ images: rows.map((r) => imageRow(r.id)) });
}));
studioRouter.post("/images", limiters.images(), wrap(async (req, res) => {
  const b = req.body || {};
  const cap = imageCaps();
  if (!cap.configured) throw new HttpError(503, cap.message);
  const op = clampStr(b.op, 30) || "generate", prompt = clampStr(b.prompt, 4000).trim();
  if (["generate", "variation", "style_transfer", "edit", "search_replace", "outpaint"].includes(op) && !prompt) throw new HttpError(400, "Describe the image you want.");
  if (prompt) {
    if (!screenInput(prompt).allowed) throw new HttpError(422, "That request can't be fulfilled.");
    const m = await moderate(prompt, { strict: true });
    if (m.flagged) throw new HttpError(422, "That prompt was declined by the safety filter. Try a different description.");
  }
  const inputs = [];
  let parentId = null;
  for (const fid of (Array.isArray(b.fileIds) ? b.fileIds : []).slice(0, 4)) {
    const f = ownFileOr404(req, fid);
    if (f.kind !== "image") throw new HttpError(400, `"${f.name}" isn't an image.`);
    try { inputs.push(await loadInput(fs.readFileSync(blobFile(f.sha256)))); } catch { throw new HttpError(400, `"${f.name}" couldn't be read as an image.`); }
  }
  if (b.sourceImageId) {
    const src = db.prepare("SELECT * FROM images WHERE id=? AND user_id=? AND status='done'").get(need(b.sourceImageId, "Image not found."), U(req));
    if (!src) throw new HttpError(404, "Image not found.");
    parentId = src.id; inputs.unshift(await loadInput(fs.readFileSync(src.path)));
  }
  const controller = new AbortController(); res.on("close", () => { if (!res.writableEnded) controller.abort(); });
  try {
    const images = await runImageJob(U(req), { op, prompt, style: clampStr(b.style, 60) || undefined, aspect: clampStr(b.aspect, 10) || "1:1", quality: clampStr(b.quality, 12) || undefined, n: asInt(b.n, 1, 1, 4), inputs, parentId, extra: b.extra && typeof b.extra === "object" ? b.extra : {}, signal: controller.signal });
    res.status(201).json({ images });
  } catch (e) { res.status(e.name === "AbortError" ? 499 : 502).json({ error: e.message }); }
}));
studioRouter.get("/images/:id/file", wrap((req, res) => {
  const r = db.prepare("SELECT * FROM images WHERE id=? AND user_id=? AND status='done'").get(need(req.params.id), U(req));
  if (!r || !r.path || !fs.existsSync(r.path)) throw new HttpError(404, "Image not found.");
  res.set({ "Content-Type": "image/png", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600", "Content-Disposition": `${req.query.download === "1" ? "attachment" : "inline"}; filename="ry-image-${r.id.slice(0, 8)}.png"` });
  res.sendFile(r.path, { dotfiles: "allow" });
}));
studioRouter.delete("/images/:id", wrap((req, res) => {
  const r = db.prepare("SELECT * FROM images WHERE id=? AND user_id=?").get(need(req.params.id), U(req));
  if (!r) throw new HttpError(404, "Image not found.");
  if (req.body?.confirm !== true) throw new HttpError(400, "Deleting an image needs confirmation.");
  if (r.path) fs.rmSync(r.path, { force: true });
  db.prepare("DELETE FROM images WHERE id=?").run(r.id); res.json({ ok: true });
}));

// ---------------- documents ----------------
studioRouter.get("/documents", (req, res) => {
  const rows = db.prepare("SELECT id,title,format,size,validation,created_at FROM documents WHERE user_id=? ORDER BY created_at DESC LIMIT 200").all(U(req));
  res.json({ formats: FORMATS, documents: rows.map((d) => ({ id: d.id, title: d.title, format: d.format, size: d.size, validation: JSON.parse(d.validation || "{}"), createdAt: d.created_at, url: `/api/documents/${d.id}/file` })) });
});
studioRouter.post("/documents", wrap(async (req, res) => {
  const b = req.body || {};
  if (String(b.content || "").length > 500_000) throw new HttpError(413, "That's too long for one document (500,000 characters).");
  try { res.status(201).json({ document: await createDocument(U(req), { title: b.title, format: b.format, content: b.content }) }); }
  catch (e) { throw new HttpError(400, e.message); }
}));
const DOC_MIME = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", csv: "text/csv; charset=utf-8", txt: "text/plain; charset=utf-8", md: "text/markdown; charset=utf-8" };
studioRouter.get("/documents/:id/file", wrap((req, res) => {
  const d = db.prepare("SELECT * FROM documents WHERE id=? AND user_id=?").get(need(req.params.id), U(req));
  if (!d || !fs.existsSync(d.path)) throw new HttpError(404, "Document not found.");
  const safe = d.title.replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 80) || "document";
  res.set({ "Content-Type": DOC_MIME[d.format] || "application/octet-stream", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${safe}.${d.format}`)}` });
  res.sendFile(d.path, { dotfiles: "allow" });
}));
studioRouter.delete("/documents/:id", wrap((req, res) => {
  const d = db.prepare("SELECT * FROM documents WHERE id=? AND user_id=?").get(need(req.params.id), U(req));
  if (!d) throw new HttpError(404, "Document not found.");
  if (req.body?.confirm !== true) throw new HttpError(400, "Deleting a document needs confirmation.");
  fs.rmSync(d.path, { force: true }); db.prepare("DELETE FROM documents WHERE id=?").run(d.id); res.json({ ok: true });
}));

// ---------------- data analysis ----------------
studioRouter.post("/data/analyze", wrap(async (req, res) => {
  const b = req.body || {}, f = ownFileOr404(req, b.fileId);
  if (!["spreadsheet", "document", "code"].includes(f.kind) && !/\.(csv|tsv|xlsx)$/i.test(f.name)) throw new HttpError(400, "Pick a CSV, TSV or XLSX file.");
  let table;
  try { table = await loadTable(blobFile(f.sha256), f.name, clampStr(b.sheet, 100) || undefined); } catch (e) { throw new HttpError(400, e.message); }
  const op = clampStr(b.op, 30) || "describe";
  try { res.json({ file: { id: f.id, name: f.name }, result: analyze(table, op, b.args && typeof b.args === "object" ? b.args : {}) }); }
  catch (e) { throw new HttpError(400, e.message); }
}));

// ---------------- projects (code / whiteboard / analysis) ----------------
const KINDS = ["code", "whiteboard", "analysis"];
const MAX_PROJECT = 2_000_000;
studioRouter.get("/projects", (req, res) => {
  const kind = KINDS.includes(req.query.kind) ? req.query.kind : null;
  const rows = db.prepare(`SELECT id, kind, title, updated_at, created_at, length(data) size FROM projects WHERE user_id=? ${kind ? "AND kind=?" : ""} ORDER BY updated_at DESC LIMIT 200`).all(...(kind ? [U(req), kind] : [U(req)]));
  res.json({ projects: rows.map((p) => ({ id: p.id, kind: p.kind, title: p.title, size: p.size, createdAt: p.created_at, updatedAt: p.updated_at })) });
});
studioRouter.post("/projects", wrap((req, res) => {
  const b = req.body || {}, data = JSON.stringify(b.data ?? {});
  if (!KINDS.includes(b.kind)) throw new HttpError(400, "kind must be code, whiteboard or analysis.");
  if (data.length > MAX_PROJECT) throw new HttpError(413, "That project is too large to save (2 MB).");
  const id = uid(), t = now();
  db.prepare("INSERT INTO projects (id,user_id,kind,title,data,created_at,updated_at) VALUES (?,?,?,?,?,?,?)").run(id, U(req), b.kind, clampStr(b.title, 120).trim() || "Untitled", data, t, t);
  res.status(201).json({ id });
}));
studioRouter.get("/projects/:id", wrap((req, res) => {
  const p = db.prepare("SELECT * FROM projects WHERE id=? AND user_id=?").get(need(req.params.id), U(req));
  if (!p) throw new HttpError(404, "Project not found.");
  res.json({ id: p.id, kind: p.kind, title: p.title, data: JSON.parse(p.data), updatedAt: p.updated_at });
}));
studioRouter.put("/projects/:id", wrap((req, res) => {
  const p = db.prepare("SELECT * FROM projects WHERE id=? AND user_id=?").get(need(req.params.id), U(req));
  if (!p) throw new HttpError(404, "Project not found.");
  const b = req.body || {}, data = b.data !== undefined ? JSON.stringify(b.data) : p.data;
  if (data.length > MAX_PROJECT) throw new HttpError(413, "That project is too large to save (2 MB).");
  db.prepare("UPDATE projects SET title=?, data=?, updated_at=? WHERE id=?").run(b.title !== undefined ? clampStr(b.title, 120).trim() || p.title : p.title, data, now(), p.id);
  res.json({ ok: true, updatedAt: now() });
}));
studioRouter.delete("/projects/:id", wrap((req, res) => {
  if (req.body?.confirm !== true) throw new HttpError(400, "Deleting a project needs confirmation.");
  const r = db.prepare("DELETE FROM projects WHERE id=? AND user_id=?").run(need(req.params.id), U(req));
  if (!r.changes) throw new HttpError(404, "Project not found."); res.json({ ok: true });
}));

// ---------------- code runner (optional, remote sandbox only; this server never executes user code) ----------------
const runnerOn = () => !!config.codeRunner.url;
studioRouter.get("/code/status", (req, res) => res.json({
  serverRunner: runnerOn(),
  note: runnerOn() ? "Code runs in the configured remote sandbox." : "No remote sandbox is configured. JavaScript runs in an isolated browser sandbox and Python via Pyodide in your browser; other languages can't be run.",
}));
studioRouter.post("/code/run", limiters.chat(), wrap(async (req, res) => {
  if (!runnerOn()) throw new HttpError(503, "No code execution service is configured on this server.");
  const b = req.body || {}, code = clampStr(b.code, 100_000), lang = clampStr(b.language, 30).toLowerCase();
  if (!code.trim() || !/^[a-z0-9+#.-]{1,30}$/.test(lang)) throw new HttpError(400, "Provide a language and some code.");
  const url = config.codeRunner.url.replace(/\/$/, "") + "/api/v2/execute";
  const ctl = AbortSignal.timeout(20_000);
  let r;
  try {
    r = await fetch(url, { method: "POST", signal: ctl, headers: { "content-type": "application/json", ...(config.codeRunner.apiKey ? { authorization: config.codeRunner.apiKey } : {}) },
      body: JSON.stringify({ language: lang, version: "*", files: [{ content: code }], stdin: clampStr(b.stdin, 10_000), run_timeout: 10_000, compile_timeout: 10_000 }) });
  } catch { throw new HttpError(502, "The code execution service didn't respond."); }
  if (!r.ok) throw new HttpError(502, `The code execution service returned an error (${r.status}).`);
  const j = await r.json();
  res.json({ language: j.language, version: j.version, compile: j.compile && { output: String(j.compile.output || "").slice(0, 20000), code: j.compile.code }, run: { stdout: String(j.run?.stdout || "").slice(0, 50000), stderr: String(j.run?.stderr || "").slice(0, 20000), code: j.run?.code, signal: j.run?.signal } });
}));

// ---------------- notes ----------------
studioRouter.get("/notes", (req, res) => res.json({ notes: db.prepare("SELECT id,title,body,created_at,updated_at FROM notes WHERE user_id=? ORDER BY updated_at DESC LIMIT 500").all(U(req)).map((n) => ({ id: n.id, title: n.title, body: n.body, createdAt: n.created_at, updatedAt: n.updated_at })) }));
studioRouter.post("/notes", wrap((req, res) => {
  const id = uid(), t = now();
  db.prepare("INSERT INTO notes (id,user_id,title,body,created_at,updated_at) VALUES (?,?,?,?,?,?)").run(id, U(req), clampStr(req.body?.title, 200), clampStr(req.body?.body, 100_000), t, t);
  res.status(201).json({ id });
}));
studioRouter.patch("/notes/:id", wrap((req, res) => {
  const n = db.prepare("SELECT * FROM notes WHERE id=? AND user_id=?").get(need(req.params.id), U(req));
  if (!n) throw new HttpError(404, "Note not found.");
  db.prepare("UPDATE notes SET title=?, body=?, updated_at=? WHERE id=?").run(req.body?.title !== undefined ? clampStr(req.body.title, 200) : n.title, req.body?.body !== undefined ? clampStr(req.body.body, 100_000) : n.body, now(), n.id);
  res.json({ ok: true });
}));
studioRouter.delete("/notes/:id", wrap((req, res) => {
  if (req.body?.confirm !== true) throw new HttpError(400, "Deleting a note needs confirmation.");
  const r = db.prepare("DELETE FROM notes WHERE id=? AND user_id=?").run(need(req.params.id), U(req));
  if (!r.changes) throw new HttpError(404, "Note not found."); res.json({ ok: true });
}));

// ---------------- voice (server STT/TTS only when a real speech service is configured; browser speech otherwise) ----------------
const speechBase = () => (config.speech.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
studioRouter.get("/voice/status", (req, res) => res.json({
  serverStt: speechConfigured(), serverTts: speechConfigured(), voices: speechConfigured() ? config.speech.ttsVoices : [],
  note: speechConfigured() ? "Server speech service is configured." : "No speech service is configured on the server. Your browser's built-in speech recognition and voices are used where available (quality and language support vary by browser).",
}));
studioRouter.post("/voice/transcribe", limiters.upload(), express.raw({ type: () => true, limit: 25 * 1024 * 1024 }), wrap(async (req, res) => {
  if (!speechConfigured()) throw new HttpError(503, "Server speech recognition isn't configured.");
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, "No audio received.");
  const ct = String(req.headers["content-type"] || "");
  if (!/^(audio|video)\//.test(ct)) throw new HttpError(415, "Send audio data.");
  const ext = /webm/.test(ct) ? "webm" : /ogg/.test(ct) ? "ogg" : /mp4|m4a|aac/.test(ct) ? "m4a" : /wav/.test(ct) ? "wav" : /mpeg|mp3/.test(ct) ? "mp3" : "webm";
  try { res.json({ text: (await transcribeBuffer(req.body, `speech.${ext}`, { language: getSettings(U(req)).language })).trim() }); }
  catch (e) { throw new HttpError(e.transient ? 503 : 502, e.message || "Speech recognition failed."); }
}));
studioRouter.post("/voice/speak", limiters.chat(), wrap(async (req, res) => {
  if (!speechConfigured()) throw new HttpError(503, "Server text-to-speech isn't configured.");
  const text = clampStr(req.body?.text, 4000).trim();
  if (!text) throw new HttpError(400, "Nothing to read.");
  const voice = config.speech.ttsVoices.includes(req.body?.voice) ? req.body.voice : config.speech.ttsVoices[0];
  let r;
  try { r = await fetch(`${speechBase()}/audio/speech`, { method: "POST", signal: AbortSignal.timeout(60_000), headers: { "content-type": "application/json", authorization: `Bearer ${config.speech.apiKey}` }, body: JSON.stringify({ model: config.speech.ttsModel, voice, input: text, response_format: "mp3" }) }); }
  catch { throw new HttpError(502, "The speech service didn't respond."); }
  if (!r.ok) throw new HttpError(502, r.status === 401 ? "Speech service rejected the server's key." : `Speech service error (${r.status}).`);
  const buf = Buffer.from(await r.arrayBuffer());
  res.set({ "Content-Type": "audio/mpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }).send(buf);
}));
