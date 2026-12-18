// Command palette + global search across conversations, tasks, events, notes, memory, files (incl. contents), documents, images, projects.
import { h, icon, mount, modal, debounce, relTime, fmtDate } from "./util.js";
import { get, state, errMsg } from "./api.js";
import { signOut, applyTheme } from "./app.js";
import { folderDialog } from "./sidebar.js";

let current;
const snip = (s) => { const f = document.createDocumentFragment(); String(s || "").split(/(«[^»]*»)/).forEach((p) => f.append(p.startsWith("«") ? h("mark", null, p.slice(1, -1)) : p)); return f; };
const COMMANDS = [
  ["New chat", "plus", () => (location.hash = "#/new"), "n"], ["Create an image", "image", () => (location.hash = "#/images")], ["Open planner (tasks & calendar)", "calendar", () => (location.hash = "#/productivity")],
  ["Add a task", "tasks", () => (location.hash = "#/productivity/tasks?new=1")], ["Start a focus session", "clock", () => (location.hash = "#/productivity/focus")], ["Code Studio", "code", () => (location.hash = "#/code")], ["Whiteboard", "board", () => (location.hash = "#/board")],
  ["Documents", "doc", () => (location.hash = "#/docs")], ["Data analysis", "chart", () => (location.hash = "#/data")], ["Files", "file", () => (location.hash = "#/files")], ["New folder", "folder", () => folderDialog()],
  ["Settings & profile", "settings", () => (location.hash = "#/settings")], ["Manage share links", "share", () => (location.hash = "#/settings/sharing")], ["Privacy & locks", "lock", () => (location.hash = "#/settings/privacy")],
  ["Switch theme", "sun", () => applyTheme({ light: "dark", dark: "system", system: "light" }[state.settings?.theme || "light"])], ["Sign out", "x", signOut],
];
export function openPalette() {
  if (current) return;
  const input = h("input", { class: "input", role: "combobox", "aria-expanded": "true", "aria-controls": "pal-list", "aria-autocomplete": "list", placeholder: "Search everything, or type a command…", "aria-label": "Search", autocomplete: "off", spellcheck: false });
  const list = h("div", { class: "palette-list", id: "pal-list", role: "listbox", "aria-label": "Results" }), status = h("div", { class: "tiny muted", role: "status", style: { padding: "0 24px 10px" } });
  let items = [], sel = 0;
  const m = modal({ title: "", dismissable: true, onClose: () => (current = null), body: [h("div", { style: { margin: "-8px 0 8px" } }, input), list, status] });
  current = m; m.el.classList.add("palette"); m.el.querySelector(".modal-head").style.display = "none"; m.body.style.padding = "16px 12px 6px";
  const go = (it) => { m.close(); it.run(); };
  const paint = (groups) => {
    items = []; list.replaceChildren();
    for (const [title, rows] of groups) { if (!rows.length) continue; list.append(h("div", { class: "pal-group" }, title)); for (const r of rows) { const i = items.length; items.push(r); list.append(h("button", { class: "pal-item", role: "option", id: "pal-" + i, "aria-selected": i === sel, onmousemove: () => { sel = i; mark(); }, onclick: () => go(r) }, icon(r.icon), h("div", { class: "grow", style: { minWidth: 0 } }, h("div", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, r.label), r.sub && h("div", { class: "tiny muted snip", style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, r.sub)), r.tag && h("span", { class: "k" }, r.tag))); } }
    if (!items.length) list.append(h("div", { class: "empty", style: { padding: "24px" } }, "No matches"));
    sel = Math.min(sel, items.length - 1); mark();
  };
  const mark = () => { list.querySelectorAll(".pal-item").forEach((b, i) => { b.setAttribute("aria-selected", i === sel); if (i === sel) { b.scrollIntoView({ block: "nearest" }); input.setAttribute("aria-activedescendant", b.id); } }); };
  const cmds = (q) => COMMANDS.filter(([l]) => l.toLowerCase().includes(q.toLowerCase())).map(([label, ic, run]) => ({ label, icon: ic, run, tag: "Command" }));
  const search = debounce(async () => {
    const q = input.value.trim(); sel = 0;
    if (q.length < 2) return paint([["Commands", cmds(q)]]);
    status.textContent = "Searching…";
    try {
      const { results: r, note } = await get(`/search?q=${encodeURIComponent(q)}&limit=5`); if (input.value.trim() !== q) return; status.textContent = note || "";
      paint([["Commands", cmds(q).slice(0, 4)],
        ["Conversations", (r.conversations || []).map((c) => ({ label: c.title, sub: c.locked ? "Locked — unlock to read" : c.snippet && snip(c.snippet), icon: c.locked ? "lock" : "pin", tag: c.archived ? "Archived" : "", run: () => (location.hash = `#/c/${c.id}`) }))],
        ["Tasks", (r.tasks || []).map((t) => ({ label: t.title, sub: t.status === "done" ? "Done" : t.dueAt ? "Due " + fmtDate(t.dueAt) : "", icon: "tasks", run: () => (location.hash = "#/productivity/tasks") }))],
        ["Events", (r.events || []).map((e) => ({ label: e.title, sub: fmtDate(e.startAt), icon: "calendar", run: () => (location.hash = "#/productivity/calendar") }))],
        ["Notes", (r.notes || []).map((n) => ({ label: n.title || "Untitled note", sub: n.body, icon: "doc", run: () => (location.hash = "#/productivity/notes") }))],
        ["Memory", (r.memories || []).map((x) => ({ label: x.content, icon: "sparkle", run: () => (location.hash = "#/settings/memory") }))],
        ["Files", (r.files || []).map((f) => ({ label: f.name, sub: f.kind, icon: "file", run: () => (location.hash = "#/files") }))],
        ["Inside files", (r.fileContent || []).map((f) => ({ label: f.name, sub: snip(f.snippet), tag: f.locator, icon: "file", run: () => (location.hash = "#/files") }))],
        ["Documents", (r.documents || []).map((d) => ({ label: d.title, tag: d.format, icon: "doc", run: () => (location.hash = "#/docs") }))],
        ["Images", (r.images || []).map((i) => ({ label: i.prompt, icon: "image", run: () => (location.hash = "#/images") }))],
        ["Projects", (r.projects || []).map((p) => ({ label: p.title, tag: p.kind, icon: p.kind === "whiteboard" ? "board" : "code", run: () => (location.hash = p.kind === "whiteboard" ? `#/board/${p.id}` : `#/code/${p.id}`) }))]]);
    } catch (e) { status.textContent = errMsg(e); }
  }, 180);
  input.addEventListener("input", search);
  input.addEventListener("keydown", (e) => { if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); mark(); } else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, sel - 1); mark(); } else if (e.key === "Enter" && items[sel]) { e.preventDefault(); go(items[sel]); } });
  paint([["Commands", cmds("")]]); input.focus();
}
