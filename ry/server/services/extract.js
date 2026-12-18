// Turn uploaded files into locator-tagged text chunks (page / sheet / slide / lines).
// Every extractor returns { chunks:[{locator,text}], coverage (0..1), note }, so RY can say exactly how much of a file was read.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, spawnSync } from "node:child_process";
import { unzipSync, strFromU8 } from "fflate";
import { fileExt } from "./kinds.js";

const CHUNK_CHARS = 3500;      // ~1k tokens
const CHUNK_OVERLAP = 200;

export const isBinary = (buf) => buf.subarray(0, 4096).includes(0);

// Split plain text on line boundaries into ~CHUNK_CHARS pieces, recording line ranges.
export function chunkLines(text, labelPrefix = "lines") {
  const lines = text.split(/\r?\n/), out = [];
  let buf = [], len = 0, start = 1;
  for (let i = 0; i < lines.length; i++) {
    let ln = lines[i];
    while (ln.length > CHUNK_CHARS) { // pathological single-line files (minified JS, JSON)
      if (buf.length) { out.push({ locator: `${labelPrefix} ${start}-${i}`, text: buf.join("\n") }); buf = []; len = 0; }
      out.push({ locator: `${labelPrefix} ${i + 1} (part)`, text: ln.slice(0, CHUNK_CHARS) });
      ln = ln.slice(CHUNK_CHARS - CHUNK_OVERLAP);
    }
    buf.push(ln); len += ln.length + 1;
    if (len >= CHUNK_CHARS) { out.push({ locator: `${labelPrefix} ${start}-${i + 1}`, text: buf.join("\n") }); buf = []; len = 0; start = i + 2; }
  }
  if (buf.length && buf.join("").trim()) out.push({ locator: `${labelPrefix} ${start}-${lines.length}`, text: buf.join("\n") });
  return out;
}
export function chunkParagraphs(text, locator) {
  if (text.length <= CHUNK_CHARS) return text.trim() ? [{ locator, text }] : [];
  const out = []; let i = 0, part = 1;
  while (i < text.length) {
    let end = Math.min(text.length, i + CHUNK_CHARS);
    if (end < text.length) { const br = text.lastIndexOf("\n", end); if (br > i + CHUNK_CHARS / 2) end = br; }
    out.push({ locator: `${locator} (part ${part++})`, text: text.slice(i, end) });
    i = end === text.length ? end : Math.max(end - CHUNK_OVERLAP, i + 1);
  }
  return out;
}

async function readText(file, maxBytes) {
  const stat = fs.statSync(file);
  const fd = fs.openSync(file, "r"), len = Math.min(stat.size, maxBytes), buf = Buffer.alloc(len);
  fs.readSync(fd, buf, 0, len, 0); fs.closeSync(fd);
  return { text: buf.toString("utf8"), coverage: stat.size ? len / stat.size : 1, truncated: stat.size > maxBytes, binary: isBinary(buf) };
}

// ---- OOXML helpers (bounded unzip: refuse bombs before inflating) ----
function safeUnzip(file, filter, { maxEntryBytes = 100 * 1024 * 1024, maxTotal = 400 * 1024 * 1024 } = {}) {
  let total = 0;
  const data = fs.readFileSync(file);
  return unzipSync(new Uint8Array(data), { filter: (e) => { if (!filter(e.name)) return false; if (e.originalSize > maxEntryBytes) throw new Error("A part of this document is unreasonably large."); total += e.originalSize; if (total > maxTotal) throw new Error("This document expands to an unreasonable size."); return true; } });
}
const xmlText = (xml) => xml.replace(/<\/a:p>|<\/w:p>/g, "\n").replace(/<a:br\/>|<w:br\/>/g, "\n").replace(/<w:tab\/>/g, "\t").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

async function pdf(file) {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const doc = await getDocumentProxy(new Uint8Array(fs.readFileSync(file)));
  const { text, totalPages } = await extractText(doc, { mergePages: false });
  const chunks = []; let withText = 0;
  text.forEach((t, i) => { const s = String(t).replace(/[ \t]+\n/g, "\n").trim(); if (s) { withText++; chunks.push(...chunkParagraphs(s, `page ${i + 1}`)); } });
  const note = withText === 0 ? "This PDF has no selectable text (it looks scanned). OCR isn't available on this server, so its contents weren't read."
    : withText < totalPages ? `${totalPages - withText} of ${totalPages} pages have no selectable text (likely scanned images) and weren't read.` : "";
  return { chunks, coverage: totalPages ? withText / totalPages : 0, note, meta: { pages: totalPages } };
}

async function docx(file) {
  const mammoth = (await import("mammoth")).default;
  const { value: html } = await mammoth.convertToHtml({ path: file });
  const text = html.replace(/<h([1-6])[^>]*>(.*?)<\/h\1>/gis, (_, l, t) => `\n${"#".repeat(+l)} ${t.replace(/<[^>]+>/g, "")}\n`)
    .replace(/<\/p>|<br\s*\/?>|<\/tr>|<\/li>/gi, "\n").replace(/<\/t[dh]>/gi, " | ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\n{3,}/g, "\n\n").trim();
  return { chunks: chunkParagraphs(text, "document"), coverage: 1, note: "" };
}

async function pptx(file) {
  const parts = safeUnzip(file, (n) => /^ppt\/(slides|notesSlides)\/[^/]+\.xml$/.test(n));
  const slides = Object.keys(parts).filter((n) => n.startsWith("ppt/slides/")).sort((a, b) => parseInt(a.match(/(\d+)\.xml/)[1]) - parseInt(b.match(/(\d+)\.xml/)[1]));
  const chunks = [];
  for (const n of slides) {
    const num = n.match(/(\d+)\.xml/)[1];
    let t = xmlText(strFromU8(parts[n])).trim();
    const notes = parts[`ppt/notesSlides/notesSlide${num}.xml`];
    if (notes) { const nt = xmlText(strFromU8(notes)).trim(); if (nt) t += `\n[Speaker notes] ${nt}`; }
    if (t) chunks.push(...chunkParagraphs(t, `slide ${num}`));
  }
  return { chunks, coverage: 1, note: "Text only — images, charts and animations in slides aren't read.", meta: { slides: slides.length } };
}

const MAX_SHEET_ROWS = 200_000;
async function xlsx(file) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const chunks = []; let totalRows = 0, readRows = 0;
  for (const ws of wb.worksheets) {
    const rows = [];
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      totalRows++;
      if (readRows >= MAX_SHEET_ROWS) return;
      readRows++;
      const vals = row.values.slice(1).map((v) => (v == null ? "" : typeof v === "object" ? (v.result ?? v.text ?? (v.richText ? v.richText.map((r) => r.text).join("") : "")) : v));
      rows.push(`${n}: ` + vals.join(" | "));
    });
    // Each listed line starts with its real sheet row number; use first/last as the locator.
    for (const c of chunkLines(rows.join("\n"), "x")) {
      const ls = c.text.split("\n"), first = parseInt(ls[0]), last = parseInt(ls[ls.length - 1]);
      chunks.push({ locator: `sheet "${ws.name}" rows ${first}-${Number.isFinite(last) ? last : first}`, text: c.text });
    }
  }
  return { chunks, coverage: totalRowsOrOne(readRows, totalRows), note: readRows < totalRows ? `Only the first ${readRows.toLocaleString()} of ${totalRows.toLocaleString()} rows were indexed for search. Use the data analysis tools for full-dataset calculations.` : "", meta: { sheets: wb.worksheets.map((w) => w.name) } };
}
const totalRowsOrOne = (r, t) => (t ? r / t : 1);

function rtf(text) {
  return text.replace(/\\par[d]?/g, "\n").replace(/\\'([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\u(-?\d+)\??/g, (_, n) => String.fromCharCode(n < 0 ? +n + 65536 : +n))
    .replace(/\{\\\*[^{}]*\}/g, "").replace(/\\[a-z]+-?\d* ?/gi, "").replace(/[{}]/g, "").replace(/\n{3,}/g, "\n\n").trim();
}

// Legacy binary Office formats via LibreOffice, only when installed. Runs with a timeout in a scratch dir.
let sofficeOk;
export function haveSoffice() {
  if (sofficeOk === undefined) { try { sofficeOk = spawnSync("soffice", ["--version"], { timeout: 8000 }).status === 0; } catch { sofficeOk = false; } }
  return sofficeOk;
}

async function viaSoffice(file, to) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ry-soffice-"));
  try {
    const input = path.join(dir, "input." + (to === "docx" ? "doc" : to === "xlsx" ? "xls" : "ppt"));
    fs.copyFileSync(file, input);
    await new Promise((res, rej) => {
      const p = spawn("soffice", [`-env:UserInstallation=file://${dir}/profile`, "--headless", "--convert-to", to, "--outdir", dir, input], { stdio: "ignore", env: { PATH: process.env.PATH, HOME: dir } });
      const t = setTimeout(() => { p.kill("SIGKILL"); rej(new Error("conversion timed out")); }, 90_000);
      p.on("exit", (c) => { clearTimeout(t); c === 0 ? res() : rej(new Error("conversion failed")); }); p.on("error", rej);
    });
    const out = path.join(dir, "input." + to);
    if (!fs.existsSync(out)) throw new Error("conversion produced no output");
    const r = await (to === "docx" ? docx(out) : to === "xlsx" ? xlsx(out) : pptx(out));
    return { ...r, note: (r.note ? r.note + " " : "") + "Converted from a legacy format for reading." };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// Main entry. `file` is the blob path, `name` the original filename.
export async function extractFile(file, name, kind, opts = {}) {
  const ext = fileExt(name);
  const cap = opts.cap || 64 * 1024 * 1024;
  if (kind === "image") return { chunks: [], coverage: 1, note: "", meta: {}, visual: true };
  if (ext === "pdf") return pdf(file);
  if (ext === "docx") return docx(file);
  if (ext === "pptx") return pptx(file);
  if (ext === "xlsx") return xlsx(file);
  if (ext === "doc" || ext === "xls" || ext === "ppt") {
    if (!haveSoffice()) return { unsupported: true, note: `Legacy .${ext} files need LibreOffice, which isn't installed on this server. Save it as .${ext}x and upload that.` };
    return viaSoffice(file, { doc: "docx", xls: "xlsx", ppt: "pptx" }[ext]);
  }
  if (ext === "rtf") { const r = await readText(file, cap); return { chunks: chunkParagraphs(rtf(r.text), "document"), coverage: r.coverage, note: r.truncated ? "Very large file: only the first part was indexed." : "" }; }
  // plain text, csv, code
  const r = await readText(file, cap);
  if (r.binary) return { unsupported: true, note: "This file looks binary, so it can't be read as text." };
  return { chunks: chunkLines(r.text), coverage: r.coverage, note: r.truncated ? `Large file: only the first ${Math.round(cap / 1048576)} MB (${Math.round(r.coverage * 100)}%) was indexed.` : "", meta: { lines: r.text.split("\n").length } };
}

// Text of a single archive member (already extracted to disk) — same rules, simplified.
export async function extractMember(file, name, kind, opts) {
  try { return await extractFile(file, name, kind, opts); } catch (e) { return { failed: true, note: `Couldn't read: ${String(e.message).slice(0, 120)}` }; }
}
