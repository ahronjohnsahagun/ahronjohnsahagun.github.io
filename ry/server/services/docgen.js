// Document generation (PDF, DOCX, PPTX, XLSX, CSV, TXT, MD) from Markdown-ish content.
// Every file is re-opened and inspected before it is reported as created — "success" means it was validated.
import fs from "node:fs";
import path from "node:path";
import { config } from "../config.js";
import { db, uid, now } from "../db.js";
import { unzipSync } from "fflate";

// ---- tiny markdown -> blocks ---------------------------------------------------------------------
export function parseBlocks(md) {
  const lines = String(md || "").replace(/\r/g, "").split("\n"), out = [];
  let i = 0;
  const inline = (s) => s;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    let m;
    if (/^```/.test(l)) { const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; out.push({ type: "code", text: buf.join("\n") }); continue; }
    if ((m = l.match(/^(#{1,6})\s+(.*)$/))) { out.push({ type: "heading", level: m[1].length, text: inline(m[2].trim()) }); i++; continue; }
    if (/^\s*---+\s*$/.test(l)) { out.push({ type: "rule" }); i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(l) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] || "")) {
      const cells = (s) => s.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const headers = cells(l); i += 2; const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(cells(lines[i++]));
      out.push({ type: "table", headers, rows }); continue;
    }
    if (/^\s*[-*•]\s+/.test(l)) { const items = []; while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*•]\s+/, "")); out.push({ type: "bullets", items }); continue; }
    if (/^\s*\d+[.)]\s+/.test(l)) { const items = []; while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, "")); out.push({ type: "numbered", items }); continue; }
    const para = []; while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|\s*[-*•]\s|\s*\d+[.)]\s|\s*\|)/.test(lines[i])) para.push(lines[i++]);
    out.push({ type: "paragraph", text: para.join(" ") });
  }
  return out;
}
const plain = (s) => String(s).replace(/\*\*(.+?)\*\*/g, "$1").replace(/(?<!\*)\*(?!\*)(.+?)\*/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

// ---- builders ----------------------------------------------------------------------------------------
async function buildPdf(file, title, blocks) {
  const PDFDocument = (await import("pdfkit")).default;
  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 64, info: { Title: title, Producer: "RY" } }), out = fs.createWriteStream(file);
    doc.pipe(out); out.on("finish", resolve); out.on("error", reject); doc.on("error", reject);
    doc.font("Helvetica-Bold").fontSize(24).fillColor("#27212A").text(plain(title)); doc.moveDown(0.8);
    for (const b of blocks) {
      if (b.type === "heading") { doc.moveDown(0.6).font("Helvetica-Bold").fontSize([0, 20, 16, 14, 12, 12, 12][b.level]).fillColor("#D977A6").text(plain(b.text)).moveDown(0.3); }
      else if (b.type === "paragraph") doc.font("Helvetica").fontSize(11).fillColor("#27212A").text(plain(b.text), { lineGap: 3 }).moveDown(0.5);
      else if (b.type === "bullets" || b.type === "numbered") { doc.font("Helvetica").fontSize(11).fillColor("#27212A"); b.items.forEach((it, k) => doc.text(`${b.type === "numbered" ? k + 1 + "." : "•"}  ${plain(it)}`, { indent: 12, lineGap: 2 })); doc.moveDown(0.5); }
      else if (b.type === "code") doc.font("Courier").fontSize(9).fillColor("#27212A").text(b.text, { lineGap: 1 }).moveDown(0.5);
      else if (b.type === "rule") doc.moveTo(doc.x, doc.y).lineTo(doc.page.width - 64, doc.y).strokeColor("#F0E3EA").stroke().moveDown(0.5);
      else if (b.type === "table") {
        const cols = b.headers.length, w = (doc.page.width - 128) / cols; doc.font("Helvetica-Bold").fontSize(10);
        const row = (cells, bold) => { const y = doc.y; let h = 0; cells.forEach((c, k) => { doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(10).fillColor("#27212A").text(plain(c ?? ""), 64 + k * w, y, { width: w - 6 }); h = Math.max(h, doc.y - y); }); doc.y = y + h + 4; if (bold) doc.moveTo(64, doc.y).lineTo(64 + cols * w, doc.y).strokeColor("#E9A8C5").stroke(); doc.moveDown(0.15); if (doc.y > doc.page.height - 90) doc.addPage(); };
        row(b.headers, true); b.rows.forEach((r) => row(r, false)); doc.x = 64; doc.moveDown(0.5);
      }
    }
    doc.end();
  });
}
async function buildDocx(file, title, blocks) {
  const D = await import("docx");
  const kids = [new D.Paragraph({ text: plain(title), heading: D.HeadingLevel.TITLE })];
  const H = [null, D.HeadingLevel.HEADING_1, D.HeadingLevel.HEADING_2, D.HeadingLevel.HEADING_3, D.HeadingLevel.HEADING_4, D.HeadingLevel.HEADING_5, D.HeadingLevel.HEADING_6];
  const runs = (t) => { const parts = []; String(t).split(/(\*\*[^*]+\*\*)/).forEach((p) => { if (/^\*\*[^*]+\*\*$/.test(p)) parts.push(new D.TextRun({ text: p.slice(2, -2), bold: true })); else if (p) parts.push(new D.TextRun(plain(p))); }); return parts; };
  for (const b of blocks) {
    if (b.type === "heading") kids.push(new D.Paragraph({ text: plain(b.text), heading: H[b.level] }));
    else if (b.type === "paragraph") kids.push(new D.Paragraph({ children: runs(b.text), spacing: { after: 120 } }));
    else if (b.type === "bullets") b.items.forEach((it) => kids.push(new D.Paragraph({ children: runs(it), bullet: { level: 0 } })));
    else if (b.type === "numbered") b.items.forEach((it, k) => kids.push(new D.Paragraph({ children: [new D.TextRun(`${k + 1}. `), ...runs(it)], indent: { left: 360 } })));
    else if (b.type === "code") kids.push(new D.Paragraph({ children: [new D.TextRun({ text: b.text, font: "Courier New", size: 18 })] }));
    else if (b.type === "table") kids.push(new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, rows: [b.headers, ...b.rows].map((r, ri) => new D.TableRow({ children: b.headers.map((_, ci) => new D.TableCell({ children: [new D.Paragraph({ children: [new D.TextRun({ text: plain(r[ci] ?? ""), bold: ri === 0 })] })] })) })) }));
  }
  fs.writeFileSync(file, await D.Packer.toBuffer(new D.Document({ title: plain(title), creator: "RY", sections: [{ children: kids }] })));
}
async function buildPptx(file, title, blocks) {
  const Pptx = (await import("pptxgenjs")).default, p = new Pptx();
  p.title = plain(title); p.layout = "LAYOUT_WIDE";
  const accent = "D977A6", ink = "27212A";
  const t = p.addSlide(); t.background = { color: "FFF9FC" }; t.addText(plain(title), { x: 0.8, y: 2.4, w: 11.7, h: 1.4, fontSize: 40, bold: true, color: ink, fontFace: "Calibri" }); t.addShape(p.ShapeType.rect, { x: 0.8, y: 3.9, w: 1.4, h: 0.08, fill: { color: accent } });
  // New slide at each heading (levels 1-2); other blocks fill the current slide.
  let slides = [], cur = null;
  for (const b of blocks) { if (b.type === "heading" && b.level <= 2) { cur = { title: b.text, items: [], tables: [], notes: [] }; slides.push(cur); } else { if (!cur) { cur = { title: title, items: [], tables: [], notes: [] }; slides.push(cur); } if (b.type === "bullets" || b.type === "numbered") cur.items.push(...b.items); else if (b.type === "paragraph") cur.items.push(b.text); else if (b.type === "table") cur.tables.push(b); else if (b.type === "code") cur.items.push(b.text); } }
  for (const s of slides) {
    const sl = p.addSlide(); sl.background = { color: "FFFFFF" };
    sl.addText(plain(s.title), { x: 0.6, y: 0.35, w: 12, h: 0.9, fontSize: 30, bold: true, color: ink });
    sl.addShape(p.ShapeType.rect, { x: 0.6, y: 1.25, w: 1.0, h: 0.06, fill: { color: accent } });
    if (s.items.length) sl.addText(s.items.slice(0, 10).map((x) => ({ text: plain(x), options: { bullet: true, breakLine: true } })), { x: 0.7, y: 1.6, w: s.tables.length ? 5.8 : 11.8, h: 5, fontSize: 20, color: ink, valign: "top", paraSpaceAfter: 8 });
    if (s.tables[0]) { const tb = s.tables[0]; sl.addTable([tb.headers.map((h) => ({ text: plain(h), options: { bold: true, fill: { color: "FCE7F0" } } })), ...tb.rows.slice(0, 12).map((r) => tb.headers.map((_, i) => ({ text: plain(r[i] ?? "") })))], { x: s.items.length ? 6.8 : 0.7, y: 1.7, w: s.items.length ? 5.8 : 11.8, fontSize: 14, border: { type: "solid", color: "F0E3EA", pt: 1 } }); }
  }
  await p.writeFile({ fileName: file });
}
async function buildXlsx(file, title, blocks) {
  const ExcelJS = (await import("exceljs")).default, wb = new ExcelJS.Workbook(); wb.creator = "RY";
  let n = 0, heading = title;
  const used = new Set();
  for (const b of blocks) {
    if (b.type === "heading") heading = plain(b.text);
    else if (b.type === "table") {
      let name = heading.replace(/[\\/*?:[\]]/g, " ").slice(0, 28) || `Sheet${++n}`; while (used.has(name.toLowerCase())) name = `${name.slice(0, 24)}_${++n}`; used.add(name.toLowerCase());
      const ws = wb.addWorksheet(name); ws.addRow(b.headers.map(plain)).font = { bold: true }; ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFCE7F0" } };
      for (const r of b.rows) ws.addRow(b.headers.map((_, i) => { const v = plain(r[i] ?? ""); const x = Number(v.replace(/,/g, "")); return v !== "" && Number.isFinite(x) && /^-?[\d,]*\.?\d+$/.test(v) ? x : v; }));
      ws.columns.forEach((c, i) => { c.width = Math.min(50, Math.max(10, ...[b.headers[i], ...b.rows.map((r) => r[i])].map((v) => String(v ?? "").length + 2))); }); ws.views = [{ state: "frozen", ySplit: 1 }];
    }
  }
  if (!wb.worksheets.length) throw new Error("An Excel file needs at least one table in the content.");
  await wb.xlsx.writeFile(file);
}
function buildCsv(file, blocks) {
  const t = blocks.find((b) => b.type === "table"); if (!t) throw new Error("A CSV file needs a table in the content.");
  const esc = (v) => { const s = plain(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  fs.writeFileSync(file, "\uFEFF" + [t.headers, ...t.rows].map((r) => t.headers.map((_, i) => esc(r[i])).join(",")).join("\r\n") + "\r\n");
}

// ---- validation: reopen what we wrote ---------------------------------------------------------------------
async function validate(format, file, title) {
  const size = fs.statSync(file).size; if (!size) throw new Error("The file came out empty.");
  const v = { bytes: size };
  if (format === "pdf") { const { extractText, getDocumentProxy } = await import("unpdf"); const { text, totalPages } = await extractText(await getDocumentProxy(new Uint8Array(fs.readFileSync(file))), { mergePages: true }); v.pages = totalPages; v.textChars = text.length; if (!text.includes(plain(title).slice(0, 12))) throw new Error("PDF opened but its title text is missing."); }
  else if (format === "docx") { const m = (await import("mammoth")).default; const r = await m.extractRawText({ path: file }); v.textChars = r.value.length; if (!r.value.includes(plain(title).slice(0, 12))) throw new Error("DOCX opened but its title text is missing."); }
  else if (format === "pptx") { const z = unzipSync(new Uint8Array(fs.readFileSync(file)), { filter: (e) => /^ppt\/slides\/slide\d+\.xml$/.test(e.name) }); v.slides = Object.keys(z).length; if (!v.slides) throw new Error("PPTX has no slides."); }
  else if (format === "xlsx") { const E = (await import("exceljs")).default, wb = new E.Workbook(); await wb.xlsx.readFile(file); v.sheets = wb.worksheets.map((w) => ({ name: w.name, rows: w.rowCount })); if (!v.sheets.length || !v.sheets[0].rows) throw new Error("XLSX has no data rows."); }
  else v.textChars = fs.readFileSync(file, "utf8").length;
  return v;
}

export const FORMATS = ["pdf", "docx", "pptx", "xlsx", "csv", "txt", "md"];
export async function createDocument(userId, { title, format, content }) {
  format = String(format || "").toLowerCase();
  if (!FORMATS.includes(format)) throw new Error(`Format must be one of ${FORMATS.join(", ")}.`);
  title = String(title || "Untitled").trim().slice(0, 120) || "Untitled";
  const blocks = parseBlocks(content);
  if (!blocks.length) throw new Error("There's no content to put in the document.");
  const dir = path.join(config.docDir, userId); fs.mkdirSync(dir, { recursive: true });
  const id = uid(), file = path.join(dir, `${id}.${format}`);
  try {
    if (format === "pdf") await buildPdf(file, title, blocks);
    else if (format === "docx") await buildDocx(file, title, blocks);
    else if (format === "pptx") await buildPptx(file, title, blocks);
    else if (format === "xlsx") await buildXlsx(file, title, blocks);
    else if (format === "csv") buildCsv(file, blocks);
    else fs.writeFileSync(file, format === "md" ? `# ${title}\n\n${content}\n` : `${title}\n\n${plain(content)}\n`);
    const validation = await validate(format, file, title);
    db.prepare("INSERT INTO documents (id,user_id,title,format,path,size,validation,created_at) VALUES (?,?,?,?,?,?,?,?)").run(id, userId, title, format, file, fs.statSync(file).size, JSON.stringify(validation), now());
    return { id, title, format, size: fs.statSync(file).size, validation, url: `/api/documents/${id}/file` };
  } catch (e) { fs.rmSync(file, { force: true }); throw new Error(`The ${format.toUpperCase()} couldn't be created: ${e.message}`); }
}
