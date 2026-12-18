// Whiteboard: an editable diagram canvas (drag, rename, connect, undo/redo, keyboard control, export) plus Mermaid text <-> board conversion.
import { h, icon, mount, toast, modal, confirmDialog, debounce, relTime } from "./util.js";
import { get, post, put, del, errMsg } from "./api.js";
import { renderMermaid } from "./md.js";

const NS = "http://www.w3.org/2000/svg", S = (tag, a = {}, ...k) => { const e = document.createElementNS(NS, tag); for (const [n, v] of Object.entries(a)) e.setAttribute(n, v); e.append(...k.filter(Boolean)); return e; };
const uid = () => Math.random().toString(36).slice(2, 9);
const W = 150, H = 56;
const SAMPLE = "flowchart TD\n  A[Start] --> B{Decision}\n  B -->|Yes| C[Do it]\n  B -->|No| D[Skip]\n  C --> E((End))\n  D --> E";

// ---- Mermaid flowchart <-> board (the common subset: A[text], A(text), A{text}, A((text)), A-->B, A-->|label|B) ----
export function parseMermaid(src) {
  const nodes = new Map(), edges = [];
  const shapeOf = (open) => ({ "[": "rect", "(": "round", "{": "diamond", "((": "ellipse" }[open] || "rect");
  const node = (tok) => {
    const m = tok.trim().match(/^([A-Za-z0-9_]+)\s*(?:(\(\(|\[|\(|\{)\s*"?([^\]\)\}"]*)"?\s*(?:\)\)|\]|\)|\}))?$/);
    if (!m) return null; const [, id, open, text] = m;
    if (!nodes.has(id)) nodes.set(id, { id, text: text || id, shape: shapeOf(open), x: 0, y: 0 }); else if (text) Object.assign(nodes.get(id), { text, shape: shapeOf(open) });
    return id;
  };
  for (const raw of src.split("\n").map((l) => l.trim()).filter((l) => l && !/^(flowchart|graph|%%)/i.test(l))) {
    const parts = raw.split(/\s*-->\s*(?:\|([^|]*)\|\s*)?/); // [n0, label1, n1, label2, n2…]
    let prev = node(parts[0]); if (!prev) continue;
    for (let i = 1; i < parts.length; i += 2) { const to = node(parts[i + 1] || ""); if (!to) break; edges.push({ id: uid(), from: prev, to, label: (parts[i] || "").trim() }); prev = to; }
  }
  // Simple layered layout: depth = longest path from a root (cycle-safe).
  const list = [...nodes.values()], depth = new Map(list.map((n) => [n.id, 0]));
  for (let pass = 0; pass < list.length; pass++) for (const e of edges) if (depth.get(e.to) < depth.get(e.from) + 1 && depth.get(e.from) < list.length) depth.set(e.to, depth.get(e.from) + 1);
  const rows = {}; for (const n of list) (rows[depth.get(n.id)] ||= []).push(n);
  for (const [d, ns] of Object.entries(rows)) ns.forEach((n, i) => { n.x = 60 + i * (W + 60) - ((ns.length - 1) * (W + 60)) / 2 + 300; n.y = 40 + d * (H + 60); });
  return { nodes: list, edges };
}
export function toMermaid(d) {
  const wrap = { rect: ["[", "]"], round: ["(", ")"], diamond: ["{", "}"], ellipse: ["((", "))"] }, id = new Map(d.nodes.map((n, i) => [n.id, "N" + (i + 1)]));
  const clean = (t) => String(t).replace(/["\[\]\(\)\{\}|]/g, "'").replace(/\n/g, " ");
  return ["flowchart TD", ...d.nodes.map((n) => `  ${id.get(n.id)}${wrap[n.shape][0]}"${clean(n.text)}"${wrap[n.shape][1]}`), ...d.edges.filter((e) => id.has(e.from) && id.has(e.to)).map((e) => `  ${id.get(e.from)} -->${e.label ? `|${clean(e.label)}|` : ""} ${id.get(e.to)}`)].join("\n");
}

export async function render(container, { id }, ctx) {
  ctx.setTitle("Whiteboard");
  const list0 = (await get("/projects?kind=whiteboard")).projects;
  let proj = id ? await get(`/projects/${id}`).catch(() => null) : null;
  let d = proj?.data?.board || { nodes: [], edges: [] }, mermaidSrc = proj?.data?.mermaid ?? SAMPLE;
  let sel = null, selEdge = null, connect = null, dirty = false, undo = [], redo = [], view = { x: 0, y: 0, w: 900, h: 560 }, mode = "board";
  const title = h("input", { class: "input", "aria-label": "Board title", value: proj?.title || "Untitled board", maxlength: 120, style: { maxWidth: "240px" }, oninput: () => touch(false) });
  const svg = S("svg", { role: "application", "aria-label": "Diagram canvas. Select a shape and use arrow keys to move it, Enter to rename, Delete to remove." });
  svg.append(S("defs", {}, S("marker", { id: "arrow", viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" }, S("path", { d: "M0 0L10 5L0 10z", fill: "currentColor" }))));
  const gEdges = S("g"), gNodes = S("g"); svg.append(gEdges, gNodes);
  const board = h("div", { class: "board" }, svg), status = h("div", { class: "hint", "aria-live": "polite", style: { minHeight: "1.4em" } });
  const snap = () => JSON.stringify(d);
  function touch(history = true) { dirty = true; if (history) { undo.push(prevSnap); if (undo.length > 60) undo.shift(); redo = []; } prevSnap = snap(); autosave(); syncBtns(); }
  let prevSnap = snap();
  const autosave = debounce(async () => { if (proj && dirty) await save(true); }, 1500);
  const setView = () => svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
  const pt = (e) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
  const byId = (i) => d.nodes.find((n) => n.id === i);
  const shapeEl = (n) => n.shape === "ellipse" ? S("ellipse", { cx: n.w / 2 || W / 2, cy: H / 2, rx: W / 2, ry: H / 2 }) : n.shape === "diamond" ? S("polygon", { points: `${W / 2},0 ${W},${H / 2} ${W / 2},${H} 0,${H / 2}` }) : S("rect", { width: W, height: H, rx: n.shape === "round" ? H / 2 : 10 });
  const lines = (t) => { const w = String(t).split(/\s+/), out = []; let cur = ""; for (const x of w) { if ((cur + " " + x).trim().length > 18) { if (cur) out.push(cur); cur = x; } else cur = (cur + " " + x).trim(); } if (cur) out.push(cur); return out.slice(0, 3); };
  function draw() {
    gEdges.replaceChildren(); gNodes.replaceChildren();
    for (const e of d.edges) {
      const a = byId(e.from), b = byId(e.to); if (!a || !b) continue;
      const x1 = a.x + W / 2, y1 = a.y + H / 2, x2 = b.x + W / 2, y2 = b.y + H / 2, dx = x2 - x1, dy = y2 - y1, k = Math.min(Math.abs((W / 2) / (dx || 1e-6)), Math.abs((H / 2 + 4) / (dy || 1e-6))), k2 = Math.min(Math.abs((W / 2 + 6) / (dx || 1e-6)), Math.abs((H / 2 + 6) / (dy || 1e-6)));
      const g = S("g", { style: "color:var(--text-2);cursor:pointer" }, S("line", { class: "edge", x1: x1 + dx * k, y1: y1 + dy * k, x2: x2 - dx * k2, y2: y2 - dy * k2, ...(selEdge === e.id ? { style: "stroke:var(--accent);stroke-width:3" } : {}) }), S("line", { x1, y1, x2, y2, stroke: "transparent", "stroke-width": 14 }));
      if (e.label) g.append(S("text", { x: (x1 + x2) / 2, y: (y1 + y2) / 2 - 6, "text-anchor": "middle", style: "font-size:12px;fill:var(--text-2);paint-order:stroke;stroke:var(--surface);stroke-width:4px" }, e.label));
      g.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); selEdge = e.id; sel = null; draw(); }); g.addEventListener("dblclick", () => editText(e, "Edge label"));
      gEdges.append(g);
    }
    for (const n of d.nodes) {
      const g = S("g", { class: "node" + (sel === n.id ? " sel" : "") + (connect === n.id ? " sel" : ""), transform: `translate(${n.x},${n.y})`, tabindex: 0, role: "button", "aria-label": `${n.text}, ${n.shape}`, style: "cursor:grab" }, shapeEl(n));
      const ls = lines(n.text); ls.forEach((l, i) => g.append(S("text", { x: W / 2, y: H / 2 + 5 + (i - (ls.length - 1) / 2) * 16, "text-anchor": "middle" }, l)));
      g.addEventListener("pointerdown", (ev) => nodeDown(ev, n)); g.addEventListener("dblclick", () => editText(n, "Shape text")); g.addEventListener("focus", () => { if (sel !== n.id) { sel = n.id; selEdge = null; } });
      g.addEventListener("keydown", (ev) => nodeKey(ev, n)); gNodes.append(g);
    }
    if (!d.nodes.length) gNodes.append(S("text", { x: view.x + view.w / 2, y: view.y + view.h / 2, "text-anchor": "middle", style: "fill:var(--text-2);font-size:15px" }, "Empty board — add a shape, or convert Mermaid text from the other tab."));
  }
  function nodeDown(ev, n) {
    ev.stopPropagation();
    if (connect && connect !== n.id) { if (!d.edges.some((e) => e.from === connect && e.to === n.id)) { d.edges.push({ id: uid(), from: connect, to: n.id, label: "" }); touch(); } connect = null; status.textContent = "Connected."; sel = n.id; return draw(); }
    if (connect === n.id) { connect = null; status.textContent = ""; return draw(); }
    sel = n.id; selEdge = null; draw();
    const start = pt(ev), ox = n.x, oy = n.y; let moved = false; const el = [...gNodes.children].find((c) => c.classList.contains("sel"));
    const mv = (e) => { const p = pt(e); n.x = Math.round((ox + p.x - start.x) / 10) * 10; n.y = Math.round((oy + p.y - start.y) / 10) * 10; moved = true; draw(); };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); if (moved) touch(); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up);
  }
  function nodeKey(ev, n) {
    const step = ev.shiftKey ? 40 : 10, mvk = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key];
    if (mvk) { ev.preventDefault(); n.x += mvk[0]; n.y += mvk[1]; touch(); draw(); focusNode(n.id); }
    else if (ev.key === "Enter") { ev.preventDefault(); editText(n, "Shape text"); }
    else if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); removeSel(); }
    else if (ev.key.toLowerCase() === "c") { connect = n.id; status.textContent = "Now choose the shape to connect to (Tab to it, press C again to finish)."; draw(); focusNode(n.id); }
  }
  const focusNode = (i) => { const idx = d.nodes.findIndex((n) => n.id === i); gNodes.children[idx]?.focus(); };
  function editText(item, label) {
    const t = h("textarea", { class: "input", rows: 2, maxlength: 200, "aria-label": label }, item.text ?? item.label ?? "");
    modal({ title: label, body: t, actions: [{ label: "Cancel" }, { label: "Save", primary: true, onClick: () => { if ("text" in item) item.text = t.value.trim() || item.text; else item.label = t.value.trim(); touch(); draw(); } }] }); setTimeout(() => { t.focus(); t.select(); }, 60);
  }
  function removeSel() { if (sel) { d.nodes = d.nodes.filter((n) => n.id !== sel); d.edges = d.edges.filter((e) => e.from !== sel && e.to !== sel); sel = null; } else if (selEdge) { d.edges = d.edges.filter((e) => e.id !== selEdge); selEdge = null; } else return; touch(); draw(); }
  function addNode(shape) { const c = { x: view.x + view.w / 2 - W / 2, y: view.y + view.h / 2 - H / 2 }; let x = Math.round(c.x / 10) * 10, y = Math.round(c.y / 10) * 10; while (d.nodes.some((n) => n.x === x && n.y === y)) { x += 20; y += 20; } const n = { id: uid(), x, y, shape, text: "New shape" }; d.nodes.push(n); sel = n.id; touch(); draw(); focusNode(n.id); }
  // pan / zoom
  svg.addEventListener("pointerdown", (ev) => { sel = null; selEdge = null; connect = null; draw(); const s = { x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y }, k = view.w / svg.getBoundingClientRect().width; const mv = (e) => { view.x = s.vx - (e.clientX - s.x) * k; view.y = s.vy - (e.clientY - s.y) * k; setView(); }; const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); }; addEventListener("pointermove", mv); addEventListener("pointerup", up); });
  const zoom = (f) => { const cx = view.x + view.w / 2, cy = view.y + view.h / 2; view.w *= f; view.h *= f; view.x = cx - view.w / 2; view.y = cy - view.h / 2; setView(); };
  svg.addEventListener("wheel", (e) => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
  const fit = () => { if (!d.nodes.length) { view = { x: 0, y: 0, w: board.clientWidth || 900, h: board.clientHeight || 560 }; return setView(); } const xs = d.nodes.map((n) => n.x), ys = d.nodes.map((n) => n.y), x0 = Math.min(...xs) - 40, y0 = Math.min(...ys) - 40, x1 = Math.max(...xs) + W + 40, y1 = Math.max(...ys) + H + 40, r = board.clientWidth / (board.clientHeight || 1) || 1.5; let w = x1 - x0, hh = y1 - y0; if (w / hh < r) w = hh * r; else hh = w / r; view = { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - hh / 2, w, h: hh }; setView(); };

  const restore = (s) => { d = JSON.parse(s); sel = selEdge = connect = null; prevSnap = s; dirty = true; draw(); syncBtns(); autosave(); };
  const undoB = h("button", { class: "btn sm", onclick: () => { if (!undo.length) return; redo.push(snap()); restore(undo.pop()); } }, icon("undo"), "Undo"), redoB = h("button", { class: "btn sm", onclick: () => { if (!redo.length) return; undo.push(snap()); restore(redo.pop()); } }, "Redo");
  const syncBtns = () => { undoB.disabled = !undo.length; redoB.disabled = !redo.length; };
  async function save(quiet) {
    const data = { board: d, mermaid: mermaidSrc };
    try { if (proj) await put(`/projects/${proj.id}`, { title: title.value, data }); else { const r = await post("/projects", { kind: "whiteboard", title: title.value, data }); proj = { id: r.id }; history.replaceState(null, "", `#/board/${r.id}`); drawList(); } dirty = false; if (!quiet) toast("Saved"); else status.textContent = "Saved automatically."; }
    catch (e) { toast(errMsg(e), { error: true }); }
  }
  const dl = (name, blob) => { const a = h("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const exportSvg = () => { const c = svg.cloneNode(true), xs = d.nodes.map((n) => n.x), ys = d.nodes.map((n) => n.y), pad = 30, x0 = Math.min(0, ...xs) - pad, y0 = Math.min(0, ...ys) - pad; const bb = { x: Math.min(...xs, 0) - pad, y: Math.min(...ys, 0) - pad, w: Math.max(...xs, 0) + W + pad - (Math.min(...xs, 0) - pad), h: Math.max(...ys, 0) + H + pad - (Math.min(...ys, 0) - pad) }; if (!d.nodes.length) return toast("The board is empty.", { error: true }); c.setAttribute("viewBox", `${bb.x} ${bb.y} ${bb.w} ${bb.h}`); c.setAttribute("width", bb.w); c.setAttribute("height", bb.h); c.setAttribute("xmlns", NS); const st = document.createElementNS(NS, "style"); st.textContent = ".node rect,.node ellipse,.node polygon{fill:#FCE7F0;stroke:#D977A6;stroke-width:1.6}.node text{font:14px Inter,Arial,sans-serif;fill:#27212A}.edge{stroke:#827783;stroke-width:1.8;fill:none;marker-end:url(#arrow)}g{color:#827783}text{font-family:Inter,Arial,sans-serif}"; c.prepend(st); const bg = document.createElementNS(NS, "rect"); for (const [k, v] of Object.entries({ x: bb.x, y: bb.y, width: bb.w, height: bb.h, fill: "#fff" })) bg.setAttribute(k, v); c.insertBefore(bg, c.children[1]); return { markup: new XMLSerializer().serializeToString(c), w: bb.w, h: bb.h }; };
  const savePng = () => { const x = exportSvg(); if (!x) return; const img = new Image(); img.onload = () => { const cv = document.createElement("canvas"); cv.width = x.w * 2; cv.height = x.h * 2; const g = cv.getContext("2d"); g.scale(2, 2); g.drawImage(img, 0, 0, x.w, x.h); cv.toBlob((b) => dl(`${title.value || "board"}.png`, b)); }; img.onerror = () => toast("Couldn't render the PNG. Try SVG.", { error: true }); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(x.markup); };
  const toolbar = h("div", { class: "row wrap", style: { marginBottom: "10px" } },
    h("button", { class: "btn sm", onclick: () => addNode("rect") }, icon("plus"), "Box"), h("button", { class: "btn sm", onclick: () => addNode("round") }, "Pill"), h("button", { class: "btn sm", onclick: () => addNode("diamond") }, "Decision"), h("button", { class: "btn sm", onclick: () => addNode("ellipse") }, "Oval"),
    h("button", { class: "btn sm", onclick: () => { if (!sel) return toast("Select a shape first, then press Connect.", { error: true }); connect = sel; status.textContent = "Click the shape to connect to."; draw(); } }, icon("link"), "Connect"),
    h("button", { class: "btn sm", onclick: () => { if (sel) editText(byId(sel), "Shape text"); else toast("Select a shape first.", { error: true }); } }, icon("edit"), "Rename"),
    h("button", { class: "btn sm danger", onclick: removeSel }, icon("trash"), "Delete selected"), undoB, redoB,
    h("button", { class: "btn sm icon", "aria-label": "Zoom in", onclick: () => zoom(0.8) }, "+"), h("button", { class: "btn sm icon", "aria-label": "Zoom out", onclick: () => zoom(1.25) }, "−"), h("button", { class: "btn sm", onclick: fit }, "Fit"));
  // Mermaid tab
  const ta = h("textarea", { class: "input editor", rows: 14, "aria-label": "Mermaid diagram text", spellcheck: false, oninput: debounce(() => { mermaidSrc = ta.value; dirty = true; renderMermaid(ta.value, prev); autosave(); }, 400) }, mermaidSrc), prev = h("div", { class: "diagram" });
  const mermaidPane = h("div", { class: "hidden" }, h("div", { class: "split" }, h("div", null, ta, h("div", { class: "row wrap", style: { marginTop: "8px" } },
    h("button", { class: "btn primary", onclick: () => { const r = parseMermaid(ta.value); if (!r.nodes.length) return toast("Couldn't find any flowchart shapes. This converter reads simple flowcharts (A[Text] --> B{Question}).", { error: true }); undo.push(snap()); d = r; touch(false); setMode("board"); fit(); toast(`Converted ${r.nodes.length} shapes and ${r.edges.length} links. Other diagram types aren't convertible.`); } }, "Convert to editable board"),
    h("button", { class: "btn", onclick: () => { ta.value = mermaidSrc = toMermaid(d); renderMermaid(ta.value, prev); dirty = true; } }, "Fill from board"))), prev));
  const setMode = (m) => { mode = m; board.classList.toggle("hidden", m !== "board"); toolbar.classList.toggle("hidden", m !== "board"); mermaidPane.classList.toggle("hidden", m !== "mermaid"); seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.m === m)); if (m === "mermaid") renderMermaid(ta.value, prev); else { draw(); fit(); } };
  const seg = h("div", { class: "seg", role: "group", "aria-label": "Editor mode" }, [["board", "Board"], ["mermaid", "Mermaid text"]].map(([m, l]) => h("button", { type: "button", "data-m": m, "aria-pressed": m === mode, onclick: () => setMode(m) }, l)));
  const listEl = h("div", { class: "row wrap", style: { gap: "6px" } });
  const drawList = async () => { const ps = (await get("/projects?kind=whiteboard")).projects; mount(listEl, ps.length ? ps.map((p) => h("a", { class: "chip " + (p.id === proj?.id ? "" : "plain"), href: `#/board/${p.id}`, title: `Updated ${relTime(p.updatedAt)}` }, p.title)) : h("span", { class: "muted small" }, "No saved boards yet.")); };
  const onBefore = (e) => { if (dirty && !proj) { e.preventDefault(); e.returnValue = ""; } }; addEventListener("beforeunload", onBefore);
  mount(container, h("div", { class: "page" }, h("div", { class: "page-head" }, h("div", null, h("h1", null, "Whiteboard"), h("p", { class: "muted" }, "Sketch flows and diagrams. Everything is editable; ask RY in chat to draw one, then bring it here."))),
    h("div", { class: "row wrap", style: { marginBottom: "10px" } }, title, seg, h("button", { class: "btn", onclick: () => save(false) }, "Save"), h("a", { class: "btn", href: "#/board" }, icon("plus"), "New"), h("button", { class: "btn", onclick: () => { const x = exportSvg(); x && dl(`${title.value || "board"}.svg`, new Blob([x.markup], { type: "image/svg+xml" })); } }, icon("download"), "SVG"), h("button", { class: "btn", onclick: savePng }, icon("download"), "PNG"),
      proj && h("button", { class: "btn danger", onclick: async () => { if (await confirmDialog({ title: "Delete this board?", message: `“${title.value}” will be permanently deleted.`, confirmLabel: "Delete", danger: true })) { try { await del(`/projects/${proj.id}`, { confirm: true }); dirty = false; location.hash = "#/board"; } catch (e) { toast(errMsg(e), { error: true }); } } } }, "Delete")),
    toolbar, board, mermaidPane, status, h("p", { class: "hint" }, "Drag shapes · double-click to rename · keyboard: Tab to a shape, arrows move, Enter renames, C connects, Delete removes."), h("div", { style: { marginTop: "18px" } }, h("h3", { style: { marginBottom: "8px" } }, "Saved boards"), listEl)));
  draw(); syncBtns(); drawList(); requestAnimationFrame(fit);
  return () => { removeEventListener("beforeunload", onBefore); if (proj && dirty) save(true); };
}
