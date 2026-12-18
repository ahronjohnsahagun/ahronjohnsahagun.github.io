// Data analysis: every number is computed on the server from the file you pick; nothing here is estimated.
import { h, mount, toast, bytes } from "./util.js";
import { get, post, errMsg } from "./api.js";
import { renderChart } from "./md.js";

const OPS = [["describe", "Summary of every column"], ["head", "First rows"], ["missing", "Missing values"], ["value_counts", "Count values in a column"], ["groupby", "Group and aggregate"], ["correlation", "Correlations between numeric columns"], ["histogram", "Distribution of a numeric column"]];

export async function render(container, params, ctx) {
  ctx.setTitle("Data Analysis");
  const { files } = await get("/files?limit=200");
  const usable = files.filter((f) => f.status === "ready" && (f.kind === "spreadsheet" || /\.(csv|tsv|xlsx)$/i.test(f.name)));
  const out = h("div", { "aria-live": "polite" });
  if (!usable.length) return mount(container, h("div", { class: "page" }, h("div", { class: "page-head" }, h("h1", null, "Data Analysis")), h("div", { class: "empty" }, h("h3", null, "No spreadsheets yet"), h("p", null, "Upload a CSV, TSV or XLSX file first."), h("a", { class: "btn primary", href: "#/files" }, "Go to Files"))));
  let cols = [], sheet = "";
  const file = h("select", { class: "input", id: "da-file" }, usable.map((f) => h("option", { value: f.id }, `${f.name} (${bytes(f.size)})`)));
  const op = h("select", { class: "input", id: "da-op" }, OPS.map(([v, l]) => h("option", { value: v }, l)));
  const colSel = (id) => h("select", { class: "input", id }, h("option", { value: "" }, "Choose a column…"));
  const col = colSel("da-col"), by = colSel("da-by"), agg = h("select", { class: "input", id: "da-agg" }, ["count", "sum", "mean", "median", "min", "max"].map((a) => h("option", { value: a }, a)));
  const sheetIn = h("input", { class: "input", id: "da-sheet", placeholder: "First sheet", "aria-label": "Sheet name (XLSX only)" });
  const f = { col: h("div", { class: "field" }, h("label", { for: "da-col" }, "Column"), col), by: h("div", { class: "field" }, h("label", { for: "da-by" }, "Group by"), by), agg: h("div", { class: "field" }, h("label", { for: "da-agg" }, "Aggregate"), agg) };
  const show = () => { const o = op.value; f.col.classList.toggle("hidden", !["value_counts", "histogram", "groupby"].includes(o)); f.by.classList.toggle("hidden", o !== "groupby"); f.agg.classList.toggle("hidden", o !== "groupby"); };
  op.onchange = show;
  const call = async (o, args) => { const r = await post("/data/analyze", { fileId: file.value, op: o, sheet: sheetIn.value || undefined, args }); return r.result; };
  const fillCols = (info) => { cols = info.map((c) => c.name); for (const s of [col, by]) mount(s, h("option", { value: "" }, "Choose a column…"), cols.map((c) => h("option", { value: c }, c))); };
  const load = async () => { try { fillCols((await call("describe", {})).columnsInfo); } catch (e) { cols = []; mount(out, h("div", { class: "notice bad" }, errMsg(e))); } };
  file.onchange = () => { mount(out); load(); }; sheetIn.onchange = load;

  const table = (head, rows) => h("div", { class: "prose", style: { overflow: "auto", maxHeight: "460px" } }, h("table", null, h("thead", null, h("tr", null, head.map((c) => h("th", { scope: "col" }, c)))), h("tbody", null, rows.map((r) => h("tr", null, r.map((c) => h("td", null, c == null ? "" : String(c))))))));
  const present = (r) => {
    const parts = [];
    if (r.note) parts.push(h("div", { class: "notice" }, r.note));
    parts.push(h("p", { class: "hint" }, `Calculated from ${r.rowsAnalyzed.toLocaleString()} rows × ${r.columns} columns.`));
    if (r.columnsInfo) parts.push(table(["Column", "Type", "Filled", "Missing", "Unique", "Min", "Median", "Mean", "Max", "Most common"], r.columnsInfo.map((c) => [c.name, c.type, c.count, c.missing, c.unique, c.min ?? "", c.median ?? "", c.mean ?? "", c.max ?? "", (c.top || []).map((t) => `${t.value} (${t.count})`).join(", ")])));
    if (r.rows) parts.push(table(r.columnsList, r.rows));
    if (r.missing) parts.push(r.missing.length ? table(["Column", "Missing"], r.missing.map((m) => [m.column, m.missing])) : h("p", null, "No missing values."));
    if (r.counts) parts.push(h("p", null, `${r.distinct.toLocaleString()} distinct values.`), table(["Value", "Count"], r.counts.map((c) => [c.value, c.count])));
    if (r.groups) parts.push(table([r.by, `${r.agg}${r.column ? " of " + r.column : ""}`, "Rows"], r.groups.map((g) => [g.group, g.value, g.n])));
    if (r.pairs) parts.push(table(["A", "B", "r"], r.pairs.map((p) => [p.a, p.b, p.r])));
    if (r.chart) { const box = h("div", { class: "chart-box" }); parts.push(box); queueMicrotask(() => renderChart(r.chart, box)); }
    return parts;
  };
  const run = h("button", { class: "btn primary", type: "submit" }, "Analyze");
  const form = h("form", { class: "card", style: { marginBottom: "18px" }, onsubmit: async (e) => {
    e.preventDefault(); const o = op.value, args = {};
    if (["value_counts", "histogram", "groupby"].includes(o)) { if (!col.value && o !== "groupby") return toast("Choose a column.", { error: true }); args.column = col.value; }
    if (o === "groupby") { if (!by.value) return toast("Choose a column to group by.", { error: true }); args.by = by.value; args.agg = agg.value; if (agg.value !== "count" && !col.value) return toast("Choose the column to aggregate.", { error: true }); }
    run.disabled = true; mount(out, h("div", { class: "spinner" }));
    try { mount(out, present(await call(o, args))); } catch (er) { mount(out, h("div", { class: "notice bad", role: "alert" }, errMsg(er))); } finally { run.disabled = false; }
  } }, h("div", { class: "field" }, h("label", { for: "da-file" }, "File"), file), h("div", { class: "grid cols-2" }, h("div", { class: "field" }, h("label", { for: "da-op" }, "What do you want to know?"), op), h("div", { class: "field" }, h("label", { for: "da-sheet" }, "Sheet (XLSX only)"), sheetIn)), f.col, f.by, f.agg, run);
  mount(container, h("div", { class: "page" }, h("div", { class: "page-head" }, h("div", null, h("h1", null, "Data Analysis"), h("p", { class: "muted" }, "Statistics are computed by code on the server, never guessed. Large files are limited to the first rows — RY says so when that happens."))), form, out));
  show(); load();
}
