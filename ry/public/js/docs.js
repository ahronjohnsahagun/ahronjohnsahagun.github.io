// Documents: create PDF / DOCX / PPTX / XLSX / CSV / TXT / MD from text. The server re-opens each file before reporting success.
import { h, icon, mount, toast, confirmDialog, bytes, relTime } from "./util.js";
import { get, post, del, errMsg } from "./api.js";

const HELP = { pdf: "Headings (#), paragraphs, lists and tables.", docx: "Headings (#), paragraphs, lists and tables.", pptx: "Each # or ## heading starts a new slide; bullets become slide text.", xlsx: "Each Markdown table becomes a sheet; other text goes on a notes sheet.", csv: "Uses the first Markdown table in your text.", txt: "Plain text.", md: "Saved as Markdown." };
const SAMPLE = "# Weekly plan\n\nA short intro paragraph.\n\n## Tasks\n- Write the report\n- Review drafts\n\n| Task | Owner | Due |\n|---|---|---|\n| Report | Mari | Fri |\n";

export async function render(container, params, ctx) {
  ctx.setTitle("Documents");
  let { documents, formats } = await get("/documents");
  const listEl = h("div"), msg = h("div", { "aria-live": "polite" });
  const title = h("input", { class: "input", id: "d-title", maxlength: 120, placeholder: "Untitled" });
  const fmt = h("select", { class: "input", id: "d-fmt" }, formats.map((f) => h("option", { value: f }, f.toUpperCase())));
  const hint = h("p", { class: "hint" }, HELP[formats[0]]);
  const body = h("textarea", { class: "input editor", id: "d-body", rows: 12, maxlength: 500000, spellcheck: true, placeholder: "Write or paste your content. Markdown is supported." });
  fmt.onchange = () => (hint.textContent = HELP[fmt.value] || "");
  const btn = h("button", { class: "btn primary", type: "submit" }, icon("doc"), "Create document");
  const draw = () => mount(listEl, documents.length ? documents.map((d) => h("div", { class: "list-row", style: { flexWrap: "wrap" } },
    h("span", { class: "chip" }, d.format.toUpperCase()),
    h("div", { class: "grow", style: { minWidth: "160px" } }, h("div", { style: { fontWeight: 500 } }, d.title), h("div", { class: "tiny muted" }, `${bytes(d.size)} · ${relTime(d.createdAt)} · checked: ${checked(d)}`)),
    h("a", { class: "btn sm", href: d.url, download: "" }, icon("download"), "Download"),
    h("button", { class: "btn sm icon danger", "aria-label": `Delete ${d.title}`, onclick: async () => { if (!(await confirmDialog({ title: "Delete this document?", message: `“${d.title}” will be permanently deleted.`, confirmLabel: "Delete", danger: true }))) return; try { await del(`/documents/${d.id}`, { confirm: true }); documents = documents.filter((x) => x.id !== d.id); draw(); } catch (e) { toast(errMsg(e), { error: true }); } } }, icon("trash")))) : h("div", { class: "empty" }, h("h3", null, "No documents yet"), h("p", null, "Create one above, or ask RY in chat to write one for you.")));
  const checked = (d) => { const v = d.validation || {}; return [v.pages && `${v.pages} page${v.pages > 1 ? "s" : ""}`, v.slides && `${v.slides} slide${v.slides > 1 ? "s" : ""}`, v.sheets && `${v.sheets.length} sheet${v.sheets.length > 1 ? "s" : ""}`, v.textChars && `${v.textChars.toLocaleString()} characters`].filter(Boolean).join(", ") || "reopened OK"; };
  const form = h("form", { class: "card", style: { marginBottom: "24px" }, onsubmit: async (e) => {
    e.preventDefault(); if (!body.value.trim()) return toast("Add some content first.", { error: true });
    btn.disabled = true; mount(msg, h("div", { class: "notice info", role: "status" }, h("span", { class: "spinner" }), "Creating and checking the file…"));
    try { const r = await post("/documents", { title: title.value, format: fmt.value, content: body.value }); documents = [{ ...r.document, createdAt: Date.now() }, ...documents]; draw(); toast("Document created and checked"); }
    catch (er) { toast(errMsg(er), { error: true }); } finally { btn.disabled = false; mount(msg); }
  } },
    h("div", { class: "grid cols-2" }, h("div", { class: "field" }, h("label", { for: "d-title" }, "Title"), title), h("div", { class: "field" }, h("label", { for: "d-fmt" }, "Format"), fmt)), hint,
    h("div", { class: "field", style: { marginTop: "10px" } }, h("label", { for: "d-body" }, "Content"), body),
    h("div", { class: "row" }, btn, h("button", { class: "btn ghost", type: "button", onclick: () => { if (!body.value || confirm("Replace the text with an example?")) body.value = SAMPLE; } }, "Insert example")), msg);
  mount(container, h("div", { class: "page" }, h("div", { class: "page-head" }, h("div", null, h("h1", null, "Documents"), h("p", { class: "muted" }, "Files are generated on the server and re-opened to verify them before they appear here."))), form, h("h2", { style: { marginBottom: "12px" } }, "Your documents"), listEl));
  draw();
}
