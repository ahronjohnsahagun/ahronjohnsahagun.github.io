// Dataset analysis. All numbers are computed in code (never estimated by the model); results are labelled as calculated
// so RY can keep "what the data says" separate from "what I think it means".
import fs from "node:fs";
import { fileExt } from "./kinds.js";

const MAX_ROWS = 500_000;

export function parseCsv(text, delim = ",") {
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.length > 1 || row[0] !== "") rows.push(row); row = []; if (rows.length > MAX_ROWS) break; }
    else cur += c;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

export async function loadTable(blobPath, name, sheet) {
  const ext = fileExt(name);
  let rows, truncated = false, sheets = null;
  if (ext === "xlsx") {
    const ExcelJS = (await import("exceljs")).default, wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(blobPath);
    sheets = wb.worksheets.map((w) => w.name);
    const ws = (sheet && wb.getWorksheet(sheet)) || wb.worksheets[0];
    if (!ws) throw new Error("This workbook has no sheets.");
    rows = []; ws.eachRow({ includeEmpty: false }, (r) => { if (rows.length >= MAX_ROWS) { truncated = true; return; } rows.push(r.values.slice(1).map((v) => (v == null ? "" : typeof v === "object" ? (v.result ?? v.text ?? (v.richText ? v.richText.map((x) => x.text).join("") : "")) : v))); });
  } else if (ext === "csv" || ext === "tsv" || ext === "txt") {
    const text = fs.readFileSync(blobPath, "utf8").replace(/^\uFEFF/, "");
    const first = text.slice(0, 2000), delim = ext === "tsv" || (first.split("\t").length > first.split(",").length) ? "\t" : first.split(";").length > first.split(",").length ? ";" : ",";
    rows = parseCsv(text, delim); if (rows.length > MAX_ROWS) { rows.length = MAX_ROWS; truncated = true; }
  } else throw new Error(`Data analysis supports CSV, TSV and XLSX files (this is .${ext}).`);
  if (!rows.length) throw new Error("This file has no rows.");
  const headers = rows[0].map((h, i) => String(h ?? "").trim() || `column_${i + 1}`);
  const seen = {}; const cols = headers.map((h) => { seen[h] = (seen[h] || 0) + 1; return seen[h] > 1 ? `${h}_${seen[h]}` : h; });
  const data = rows.slice(1).map((r) => cols.map((_, i) => r[i] ?? ""));
  return { columns: cols, rows: data, truncated, sheets };
}

const isMissing = (v) => v === "" || v == null || (typeof v === "string" && /^(na|n\/a|nan|null|none|-)$/i.test(v.trim()));
const num = (v) => { if (typeof v === "number") return Number.isFinite(v) ? v : null; if (isMissing(v)) return null; const s = String(v).replace(/[,\s$€£₱%]/g, ""); return /^-?\d*\.?\d+(e[+-]?\d+)?$/i.test(s) ? Number(s) : null; };
const quantile = (sorted, p) => { if (!sorted.length) return null; const i = (sorted.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo); };
const round = (x, d = 4) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);

function colInfo(t, ci) {
  const vals = t.rows.map((r) => r[ci]), present = vals.filter((v) => !isMissing(v)), nums = present.map(num).filter((n) => n != null);
  const numeric = present.length > 0 && nums.length / present.length >= 0.9;
  const info = { name: t.columns[ci], type: numeric ? "number" : "text", count: present.length, missing: vals.length - present.length, unique: new Set(present.map(String)).size };
  if (numeric) {
    const s = [...nums].sort((a, b) => a - b), mean = nums.reduce((a, b) => a + b, 0) / nums.length;
    const sd = nums.length > 1 ? Math.sqrt(nums.reduce((a, b) => a + (b - mean) ** 2, 0) / (nums.length - 1)) : 0;
    Object.assign(info, { min: round(s[0]), q1: round(quantile(s, 0.25)), median: round(quantile(s, 0.5)), q3: round(quantile(s, 0.75)), max: round(s[s.length - 1]), mean: round(mean), std: round(sd), sum: round(nums.reduce((a, b) => a + b, 0)) });
  } else {
    const m = new Map(); for (const v of present) m.set(String(v), (m.get(String(v)) || 0) + 1);
    info.top = [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([value, count]) => ({ value, count }));
  }
  return info;
}
const colIndex = (t, name) => { const i = t.columns.findIndex((c) => c.toLowerCase() === String(name || "").toLowerCase()); if (i < 0) throw new Error(`There's no column called "${name}". Columns: ${t.columns.join(", ")}`); return i; };

export function analyze(t, op, a = {}) {
  const meta = { rowsAnalyzed: t.rows.length, columns: t.columns.length, truncated: t.truncated, note: t.truncated ? `Only the first ${MAX_ROWS.toLocaleString()} rows were loaded.` : undefined, calculated: true };
  switch (op) {
    case "describe": return { ...meta, columnsInfo: t.columns.map((_, i) => colInfo(t, i)) };
    case "missing": return { ...meta, missing: t.columns.map((c, i) => ({ column: c, missing: t.rows.filter((r) => isMissing(r[i])).length })).filter((x) => x.missing), totalMissingCells: t.rows.reduce((n, r) => n + r.filter(isMissing).length, 0) };
    case "head": return { ...meta, columnsList: t.columns, rows: t.rows.slice(0, Math.min(50, a.n || 10)) };
    case "value_counts": {
      const i = colIndex(t, a.column), m = new Map(); for (const r of t.rows) if (!isMissing(r[i])) m.set(String(r[i]), (m.get(String(r[i])) || 0) + 1);
      const top = [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, a.top || 15);
      return { ...meta, column: t.columns[i], distinct: m.size, counts: top.map(([value, count]) => ({ value, count })), chart: { type: "bar", title: `${t.columns[i]} — counts`, labels: top.map((x) => x[0]), datasets: [{ label: "count", data: top.map((x) => x[1]) }] } };
    }
    case "groupby": {
      const bi = colIndex(t, a.by), agg = a.agg || "count", vi = agg === "count" && !a.column ? null : colIndex(t, a.column), g = new Map();
      for (const r of t.rows) { if (isMissing(r[bi])) continue; const k = String(r[bi]); const v = vi == null ? 1 : num(r[vi]); if (v == null && agg !== "count") continue; (g.get(k) || g.set(k, []).get(k)).push(v); }
      const f = { count: (v) => v.length, sum: (v) => v.reduce((x, y) => x + y, 0), mean: (v) => v.reduce((x, y) => x + y, 0) / v.length, min: (v) => Math.min(...v), max: (v) => Math.max(...v), median: (v) => quantile([...v].sort((x, y) => x - y), 0.5) }[agg];
      if (!f) throw new Error("agg must be count, sum, mean, min, max or median.");
      const out = [...g.entries()].map(([k, v]) => ({ group: k, value: round(f(v)), n: v.length })).sort((x, y) => y.value - x.value).slice(0, a.top || 30);
      return { ...meta, by: t.columns[bi], agg, column: vi == null ? null : t.columns[vi], groups: out, chart: { type: "bar", title: `${agg} of ${vi == null ? "rows" : t.columns[vi]} by ${t.columns[bi]}`, labels: out.map((x) => x.group), datasets: [{ label: agg, data: out.map((x) => x.value) }] } };
    }
    case "correlation": {
      const idx = t.columns.map((_, i) => i).filter((i) => colInfo(t, i).type === "number");
      if (idx.length < 2) throw new Error("Correlation needs at least two numeric columns.");
      const cols = idx.slice(0, 15).map((i) => t.rows.map((r) => num(r[i])));
      const pr = (x, y) => { let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0; for (let k = 0; k < x.length; k++) { if (x[k] == null || y[k] == null) continue; n++; sx += x[k]; sy += y[k]; sxx += x[k] ** 2; syy += y[k] ** 2; sxy += x[k] * y[k]; } const d = Math.sqrt((n * sxx - sx ** 2) * (n * syy - sy ** 2)); return n > 2 && d ? (n * sxy - sx * sy) / d : null; };
      const names = idx.slice(0, 15).map((i) => t.columns[i]), pairs = [];
      for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) pairs.push({ a: names[i], b: names[j], r: round(pr(cols[i], cols[j])) });
      return { ...meta, pairs: pairs.filter((p) => p.r != null).sort((x, y) => Math.abs(y.r) - Math.abs(x.r)).slice(0, 25), note: "Pearson correlation shows linear association, not causation." };
    }
    case "histogram": {
      const i = colIndex(t, a.column), nums = t.rows.map((r) => num(r[i])).filter((n) => n != null);
      if (!nums.length) throw new Error(`"${t.columns[i]}" has no numeric values.`);
      const bins = Math.min(30, Math.max(3, a.bins || 10)), lo = Math.min(...nums), hi = Math.max(...nums), w = (hi - lo) / bins || 1, counts = Array(bins).fill(0);
      for (const n of nums) counts[Math.min(bins - 1, Math.floor((n - lo) / w))]++;
      const labels = counts.map((_, k) => `${round(lo + k * w, 2)}–${round(lo + (k + 1) * w, 2)}`);
      return { ...meta, column: t.columns[i], chart: { type: "bar", title: `Distribution of ${t.columns[i]}`, labels, datasets: [{ label: "count", data: counts }] } };
    }
    default: throw new Error("Unknown operation. Use describe, missing, head, value_counts, groupby, correlation or histogram.");
  }
}
