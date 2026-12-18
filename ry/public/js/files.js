// Files library: upload (limits shown first), processing state, retry, archive contents, storage use, confirmed delete.
import { h, icon, mount, toast, modal, confirmDialog, bytes, relTime, debounce } from "./util.js";
import { get, post, del, errMsg } from "./api.js";
import { Uploader, attachChip, loadLimits, limitsSummary } from "./uploads.js";

const KINDS = [["", "All"], ["image", "Images"], ["document", "Documents"], ["code", "Code"], ["audio", "Audio"], ["video", "Video"], ["archive", "Archives"]];
const TONE = { ready: "ok", failed: "bad", unsupported: "bad", needs_password: "warn", queued: "plain", processing: "warn" };

export async function render(container, params, ctx) {
  ctx.setTitle("Files");
  const lim = await loadLimits(true);
  let kind = "", q = "", files = [], usage = lim.usage, hasMore = false, timer;
  const list = h("div", { "aria-live": "polite" }), meter = h("div", { class: "card", style: { marginBottom: "16px" } }), up = h("div", { class: "attach-list" });
  const uploader = new Uploader({ getConversationId: async () => null, onChange: (items) => { mount(up, items.map((i) => attachChip(uploader, i))); if (items.some((i) => i.state === "ready") && !uploader.busy) load(); } });

  const drawMeter = () => mount(meter, h("div", { class: "row", style: { justifyContent: "space-between" } }, h("strong", null, "Storage"), h("span", { class: "muted small" }, `${bytes(usage.used)} of ${bytes(usage.quota)} (${usage.percent}%)`)),
    h("div", { class: "progress", role: "progressbar", "aria-valuenow": Math.round(usage.percent), "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": "Storage used", style: { margin: "8px 0" } }, h("i", { style: { width: usage.percent + "%" } })),
    usage.warning && h("div", { class: "notice" }, icon("alert"), usage.warning),
    h("p", { class: "hint" }, "Identical files are stored once. RY never deletes your files automatically."));

  const row = (f) => h("div", { class: "list-row", style: { flexWrap: "wrap" } },
    f.kind === "image" ? h("img", { src: `/api/files/${f.id}/content?thumb=96`, alt: "", width: 44, height: 44, loading: "lazy", style: { borderRadius: "8px", objectFit: "cover" } }) : h("span", { class: "avatar", "aria-hidden": "true" }, icon(f.kind === "archive" ? "archive2" : "doc")),
    h("div", { class: "grow", style: { minWidth: "180px" } }, h("div", { style: { fontWeight: 500, wordBreak: "break-word" } }, f.name),
      h("div", { class: "tiny muted" }, `${bytes(f.size)} · ${f.kind} · ${relTime(f.createdAt)}`, f.coverage != null && f.coverage < 0.999 ? ` · ${Math.round(f.coverage * 100)}% of it was read` : ""),
      f.note && h("div", { class: "tiny muted", title: f.note }, f.note.slice(0, 160))),
    h("span", { class: "chip " + (TONE[f.status] || "plain") }, f.state),
    f.status === "needs_password" && h("form", { class: "row", style: { gap: "6px" }, onsubmit: async (e) => { e.preventDefault(); try { await post(`/files/${f.id}/password`, { password: e.target.pw.value }); toast("Trying that password…"); setTimeout(load, 800); } catch (er) { toast(errMsg(er), { error: true }); } } }, h("input", { class: "input", name: "pw", type: "password", placeholder: "Archive password", "aria-label": `Password for ${f.name}`, style: { width: "170px", minHeight: "34px" } }), h("button", { class: "btn sm primary", type: "submit" }, "Open")),
    ["failed", "unsupported"].includes(f.status) && h("button", { class: "btn sm", onclick: async () => { try { await post(`/files/${f.id}/retry`); toast("Retrying…"); load(); } catch (e) { toast(errMsg(e), { error: true }); } } }, "Retry"),
    ["queued", "processing"].includes(f.status) && h("button", { class: "btn sm", onclick: async () => { await post(`/files/${f.id}/cancel`); load(); } }, "Cancel"),
    f.kind === "archive" && f.status === "ready" && h("button", { class: "btn sm", onclick: () => tree(f) }, "Contents"),
    h("a", { class: "btn sm icon", href: `/api/files/${f.id}/content?download=1`, "aria-label": `Download ${f.name}` }, icon("download")),
    h("button", { class: "btn sm icon danger", "aria-label": `Delete ${f.name}`, onclick: async () => { if (!(await confirmDialog({ title: "Delete this file?", message: `“${f.name}” will be permanently deleted. Conversations that used it keep their messages, but RY can no longer read the file.`, confirmLabel: "Delete", danger: true }))) return; try { const r = await del(`/files/${f.id}`, { confirm: true }); usage = r.usage || usage; drawMeter(); files = files.filter((x) => x.id !== f.id); draw(); toast("File deleted"); } catch (e) { toast(errMsg(e), { error: true }); } } }, icon("trash")));

  const draw = () => mount(list, files.length ? files.map(row) : h("div", { class: "empty" }, h("h3", null, q || kind ? "No matching files" : "No files yet"), h("p", null, q || kind ? "Try a different search or filter." : "Upload something above, or attach files in a chat.")),
    hasMore && h("button", { class: "btn", style: { marginTop: "12px" }, onclick: more }, "Load more"));
  async function load() {
    clearTimeout(timer);
    try { const r = await get(`/files?limit=50${kind ? `&kind=${kind}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`); files = r.files; hasMore = r.hasMore; usage = r.usage; drawMeter(); draw(); if (files.some((f) => ["queued", "processing"].includes(f.status))) timer = setTimeout(load, 2500); }
    catch (e) { mount(list, h("div", { class: "notice bad" }, errMsg(e))); }
  }
  async function more() { const r = await get(`/files?limit=50&before=${files[files.length - 1].createdAt}${kind ? `&kind=${kind}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`); files = [...files, ...r.files]; hasMore = r.hasMore; draw(); }
  async function tree(f) {
    const body = h("div", null, h("div", { class: "spinner" })); const m = modal({ title: f.name, body, wide: true, actions: [{ label: "Close" }] });
    const inp = h("input", { class: "input", type: "search", placeholder: "Filter paths", "aria-label": "Filter archive contents" });
    const out = h("div", { style: { maxHeight: "50vh", overflow: "auto", marginTop: "10px", fontFamily: "var(--mono)", fontSize: ".82rem" } });
    const go = async () => { try { const r = await get(`/files/${f.id}/tree?q=${encodeURIComponent(inp.value)}`); mount(out, r.entries.length ? r.entries.slice(0, 1000).map((e) => h("div", { class: "row", style: { gap: "8px", padding: "2px 0" } }, h("span", { class: "grow", style: { wordBreak: "break-all" } }, (e.dir ? "📁 " : "") + e.path), !e.dir && h("span", { class: "muted" }, bytes(e.size)), !e.dir && !e.readable && h("span", { class: "chip plain", title: e.note || "" }, "not read"))) : h("p", { class: "muted" }, "Nothing matches."), r.entries.length > 1000 && h("p", { class: "hint" }, `Showing 1,000 of ${r.entries.length}. Use the filter to narrow down.`)); } catch (e) { mount(out, h("div", { class: "notice bad" }, errMsg(e))); } };
    inp.addEventListener("input", debounce(go, 250)); mount(body, inp, out); go();
  }

  const input = h("input", { type: "file", multiple: true, class: "sr-only", id: "file-pick", onchange: async (e) => { await uploader.add(e.target.files); e.target.value = ""; } });
  const drop = h("label", { class: "card", for: "file-pick", style: { display: "block", textAlign: "center", borderStyle: "dashed", cursor: "pointer", padding: "26px" }, ondragover: (e) => { e.preventDefault(); drop.style.background = "var(--primary-soft)"; }, ondragleave: () => (drop.style.background = ""), ondrop: async (e) => { e.preventDefault(); drop.style.background = ""; await uploader.add(e.dataTransfer.files); } },
    icon("upload"), h("div", { style: { fontWeight: 500, marginTop: "6px" } }, "Drop files here or click to choose"), h("div", { class: "hint", style: { marginTop: "6px" } }, limitsSummary()));
  const search = h("input", { class: "input", type: "search", placeholder: "Search by file name", "aria-label": "Search files", style: { maxWidth: "280px" }, oninput: debounce((e) => { q = e.target.value.trim(); load(); }, 250) });
  const seg = h("div", { class: "seg", role: "group", "aria-label": "Filter by type" }, KINDS.map(([k, l]) => h("button", { type: "button", "aria-pressed": k === kind, onclick: (e) => { kind = k; seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === e.currentTarget)); load(); } }, l)));
  mount(container, h("div", { class: "page" }, h("div", { class: "page-head" }, h("div", null, h("h1", null, "Files"), h("p", { class: "muted" }, "Everything you've uploaded. Files in locked conversations appear after you unlock them."))),
    meter, drop, input, up, h("div", { class: "row wrap", style: { margin: "18px 0 12px", justifyContent: "space-between" } }, seg, search), list));
  drawMeter(); load();
  return () => { clearTimeout(timer); uploader.clear(); };
}
