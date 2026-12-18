// Sidebar: New Chat, Search, Pinned (drag-reorder), Folders, Recent, Archived, tools, and Profile & Settings.
import { h, mount, icon, modal, confirmDialog, showMenu, toast, debounce, initials, liveAnnounce, $ } from "./util.js";
import { get, post, patch, put, del, state, errMsg, ApiError } from "./api.js";
import { bus } from "./bus.js";
import { signOut, applyTheme } from "./app.js";

let el, opts, data = null, activeId = null;
const open = new Set(JSON.parse(localStorage.getItem("ry-open-folders") || "[]"));
let archivedOpen = false, archived = null, folderCache = {}, recentExtra = [], recentMore = false;
const saveOpen = () => { try { localStorage.setItem("ry-open-folders", JSON.stringify([...open])); } catch {} };

export async function initSidebar(node, o) {
  el = node; opts = o;
  bus.on("conversations:changed", () => refreshSidebar());
  bus.on("route", (hash) => { const m = /^#\/c\/([0-9a-f-]{36})/i.exec(hash); activeId = m ? m[1] : null; paintActive(); paintTools(hash); });
  bus.on("profile:changed", () => drawBottom());
  const m = /^#\/c\/([0-9a-f-]{36})/i.exec(location.hash); activeId = m ? m[1] : null;
  await refreshSidebar();
}
const paintActive = () => el?.querySelectorAll(".sb-item[data-id]").forEach((n) => n.classList.toggle("active", n.dataset.id === activeId));
const paintTools = (hash) => el?.querySelectorAll(".sb-nav a").forEach((a) => a.classList.toggle("active", hash.startsWith(a.getAttribute("href"))));

export async function refreshSidebar() {
  try { data = await get("/conversations/sidebar"); folderCache = {}; recentExtra = []; recentMore = data.recentHasMore; if (archivedOpen) archived = (await get("/conversations?section=archived&limit=100")).conversations; }
  catch (e) { if (!data) return mount(el, h("div", { class: "notice bad", style: { margin: "16px" } }, "Couldn't load conversations. ", h("button", { class: "btn sm", onclick: refreshSidebar }, "Retry"))); toast(errMsg(e), { error: true }); }
  draw();
}

function draw() {
  const scroll = el.querySelector(".sb-scroll")?.scrollTop || 0;
  const nav = [["#/images", "image", "Image Studio"], ["#/productivity", "calendar", "Planner"], ["#/code", "code", "Code Studio"], ["#/board", "board", "Whiteboard"], ["#/docs", "doc", "Documents"], ["#/data", "chart", "Data Analysis"], ["#/files", "file", "Files"]];
  mount(el,
    h("div", { class: "sb-top" },
      h("a", { class: "brand", href: "#/", onclick: () => opts.closeNav() }, h("img", { src: "/img/ry.jpg", alt: "" }), "RY"),
      h("a", { class: "btn primary", href: "#/new", onclick: () => opts.closeNav(), style: { justifyContent: "flex-start" } }, icon("plus"), "New chat"),
      h("button", { class: "btn", style: { justifyContent: "flex-start", color: "var(--text-2)" }, onclick: async () => (await import("./palette.js")).openPalette() }, icon("search"), "Search", h("span", { class: "grow" }), h("kbd", { class: "tiny mono" }, /Mac/.test(navigator.platform) ? "⌘K" : "Ctrl K"))),
    h("div", { class: "sb-scroll" },
      data.pinned.length > 0 && h("section", { class: "sb-section", "aria-label": "Pinned" }, h("div", { class: "sb-head" }, h("span", null, "Pinned")), pinnedList()),
      h("section", { class: "sb-section", "aria-label": "Folders" }, h("div", { class: "sb-head" }, h("span", null, "Folders"), h("button", { class: "btn ghost icon sm", "aria-label": "New folder", onclick: () => folderDialog() }, icon("plus"))), data.folders.length ? data.folders.map(folderRow) : h("div", { class: "tiny muted", style: { padding: "2px 10px" } }, "Group conversations into folders.")),
      h("section", { class: "sb-section", "aria-label": "Recent" }, h("div", { class: "sb-head" }, h("span", null, "Recent")),
        data.recent.length + recentExtra.length ? [...data.recent, ...recentExtra].map((c) => convRow(c)) : h("div", { class: "tiny muted", style: { padding: "2px 10px" } }, "No conversations yet."),
        recentMore && h("button", { class: "btn ghost sm", style: { margin: "6px 6px 0" }, onclick: loadMoreRecent }, "Show more")),
      data.archivedCount > 0 && h("section", { class: "sb-section", "aria-label": "Archived" }, h("div", { class: "sb-head" }, h("button", { "aria-expanded": archivedOpen, onclick: toggleArchived }, icon(archivedOpen ? "down" : "chevron"), `Archived (${data.archivedCount})`)), archivedOpen && (archived ? archived.map((c) => convRow(c, { archived: true })) : h("div", { class: "spinner", style: { margin: "8px 12px" } }))),
      h("nav", { class: "sb-section sb-nav", "aria-label": "Tools" }, h("div", { class: "sb-head" }, h("span", null, "Tools")), nav.map(([href, ic, label]) => h("a", { class: "sb-item" + (location.hash.startsWith(href) ? " active" : ""), href, onclick: () => opts.closeNav() }, icon(ic), h("span", { class: "t" }, label))))),
    h("div", { class: "sb-bottom", id: "sb-bottom" }));
  drawBottom(); paintActive();
  el.querySelector(".sb-scroll").scrollTop = scroll;
}

function drawBottom() {
  const b = $("#sb-bottom"); if (!b) return;
  const name = state.profile?.preferredName;
  const btn = h("button", { class: "me", "aria-haspopup": "menu", "aria-expanded": "false", onclick: () => showMenu(btn, [
    { label: "Profile & Settings", icon: "settings", onClick: () => (location.hash = "#/settings") },
    { label: "Theme: " + ({ light: "Light", dark: "Dark", system: "System" }[state.settings?.theme] || "Light") + " — change", icon: state.settings?.theme === "dark" ? "moon" : "sun", onClick: cycleTheme },
    { label: "Manage share links", icon: "share", onClick: () => (location.hash = "#/settings/sharing") }, { hr: true },
    { label: "Sign out", icon: "x", onClick: signOut }]) },
    userAvatar(36), h("div", { class: "grow" }, h("div", { style: { fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, name || "Profile & Settings"), h("div", { class: "tiny muted" }, name ? "Profile & Settings" : "Add your name")));
  mount(b, btn);
}
async function cycleTheme() { const next = { light: "dark", dark: "system", system: "light" }[state.settings?.theme || "light"]; applyTheme(next); try { state.settings = (await put("/settings", { theme: next })).settings; } catch {} drawBottom(); toast("Theme: " + next); }
export function userAvatar(size = 36) {
  const p = state.profile;
  if (p?.avatar) return h("img", { class: "avatar", src: `/api/profile/avatar/${size > 64 ? 128 : 64}?v=${p.avatar.version}`, alt: "", width: size, height: size, style: { width: size + "px", height: size + "px" } });
  return h("span", { class: "avatar", "aria-hidden": "true", style: { width: size + "px", height: size + "px", fontSize: size * .38 + "px" } }, p?.preferredName ? initials(p.preferredName) : icon("user"));
}

// ---------- rows ----------
function convRow(c, { section = "recent", archived: isArch = false, pinnedIndex = -1 } = {}) {
  const dots = h("button", { class: "btn ghost icon sm dots", "aria-label": `Options for ${c.title}`, "aria-haspopup": "menu", "aria-expanded": "false", onclick: (e) => { e.preventDefault(); e.stopPropagation(); openConvMenu(dots, c, { pinnedIndex }); } }, icon("dots"));
  const row = h("div", { class: "sb-item", "data-id": c.id, draggable: section === "pinned" ? "true" : null, oncontextmenu: (e) => { e.preventDefault(); openConvMenu(dots, c, { pinnedIndex }); } },
    h("a", { class: "t", href: `#/c/${c.id}`, onclick: () => opts.closeNav(), title: c.title, style: { textDecoration: "none", color: "inherit" } }, c.title),
    c.locked && h("span", { title: "Locked", class: "muted" }, icon("lock")), c.shared && h("span", { title: "Has an active share link", class: "muted" }, icon("link")), dots);
  if (section === "pinned") wireDrag(row, c);
  return row;
}
function pinnedList() { return h("div", { id: "pinned-list" }, data.pinned.map((c, i) => convRow(c, { section: "pinned", pinnedIndex: i }))); }
let dragId = null;
function wireDrag(row, c) {
  row.addEventListener("dragstart", (e) => { dragId = c.id; row.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.id); });
  row.addEventListener("dragend", () => { dragId = null; row.classList.remove("dragging"); el.querySelectorAll(".drop-before,.drop-after").forEach((n) => n.classList.remove("drop-before", "drop-after")); });
  row.addEventListener("dragover", (e) => { if (!dragId || dragId === c.id) return; e.preventDefault(); const r = row.getBoundingClientRect(), before = e.clientY < r.top + r.height / 2; row.classList.toggle("drop-before", before); row.classList.toggle("drop-after", !before); });
  row.addEventListener("dragleave", () => row.classList.remove("drop-before", "drop-after"));
  row.addEventListener("drop", async (e) => {
    e.preventDefault(); if (!dragId || dragId === c.id) return;
    const before = row.classList.contains("drop-before"), ids = data.pinned.map((p) => p.id).filter((i) => i !== dragId), at = ids.indexOf(c.id) + (before ? 0 : 1);
    ids.splice(at, 0, dragId); await savePinOrder(ids);
  });
}
async function savePinOrder(ids) { try { await put("/conversations/pins/order", { ids }); liveAnnounce("Pinned order saved"); await refreshSidebar(); } catch (e) { toast(errMsg(e), { error: true }); } }

function folderRow(f) {
  const isOpen = open.has(f.id), dots = h("button", { class: "btn ghost icon sm dots", "aria-label": `Options for folder ${f.name}`, "aria-haspopup": "menu", "aria-expanded": "false", onclick: (e) => { e.stopPropagation(); showMenu(dots, [{ label: "Rename folder", icon: "edit", onClick: () => folderDialog(f) }, { label: "Delete folder", icon: "trash", danger: true, onClick: () => deleteFolder(f) }]); } }, icon("dots"));
  const wrap = h("div", { class: "folder" });
  const head = h("div", { class: "sb-item", role: "button", tabindex: 0, "aria-expanded": isOpen, onclick: () => toggleFolder(f.id), onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleFolder(f.id); } } }, icon(isOpen ? "down" : "chevron"), icon("folder"), h("span", { class: "t" }, f.name), h("span", { class: "tiny muted" }, String(f.count)), dots);
  wrap.append(head);
  if (isOpen) {
    const list = h("div", { style: { paddingLeft: "14px" } });
    if (folderCache[f.id]) list.append(...(folderCache[f.id].length ? folderCache[f.id].map((c) => convRow(c)) : [h("div", { class: "tiny muted", style: { padding: "4px 10px" } }, "Empty")]));
    else { list.append(h("div", { class: "spinner", style: { margin: "6px 12px" } })); get(`/conversations?section=folder&folderId=${f.id}&limit=100`).then((r) => { folderCache[f.id] = r.conversations; draw(); }).catch(() => {}); }
    wrap.append(list);
  }
  return wrap;
}
function toggleFolder(id) { open.has(id) ? open.delete(id) : open.add(id); saveOpen(); draw(); }
async function toggleArchived() { archivedOpen = !archivedOpen; if (archivedOpen && !archived) { draw(); archived = (await get("/conversations?section=archived&limit=100")).conversations; } draw(); }
async function loadMoreRecent() {
  const last = [...data.recent, ...recentExtra].at(-1); if (!last) return;
  const r = await get(`/conversations?section=recent&limit=40&before=${last.updatedAt}`); recentExtra.push(...r.conversations); recentMore = r.hasMore; draw();
}

// ---------- folder dialogs ----------
export function folderDialog(f, after) {
  const input = h("input", { class: "input", value: f?.name || "", maxlength: 80, placeholder: "e.g. Work, School, Travel", "aria-label": "Folder name" }), err = h("div", { class: "error-text", role: "alert" });
  const m = modal({ title: f ? "Rename folder" : "New folder", body: [h("div", { class: "field" }, input), err], actions: [{ label: "Cancel" }, { label: f ? "Save" : "Create", primary: true, keepOpen: true, onClick: async (close) => {
    try { const r = f ? await patch(`/folders/${f.id}`, { name: input.value }) : await post("/folders", { name: input.value }); close(); await refreshSidebar(); after?.(r.folder); } catch (e) { err.textContent = errMsg(e); input.focus(); } } }] });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") m.foot.querySelector(".primary").click(); }); input.focus(); input.select();
}
async function deleteFolder(f) {
  if (!(await confirmDialog({ title: `Delete folder “${f.name}”?`, message: "The folder is removed. Its conversations are kept and move back to Recent.", confirmLabel: "Delete folder", danger: true }))) return;
  try { await del(`/folders/${f.id}`); open.delete(f.id); await refreshSidebar(); toast("Folder deleted. Conversations were kept."); } catch (e) { toast(errMsg(e), { error: true }); }
}

// ---------- conversation menu (also used by the chat header) ----------
export function openConvMenu(anchor, c, { pinnedIndex = -1, onChange } = {}) {
  const changed = async () => { await refreshSidebar(); onChange?.(); };
  const items = [{ label: "Rename", icon: "edit", onClick: () => renameDialog(c, changed) }];
  if (!c.archived) items.push({ label: c.pinned ? "Unpin" : "Pin", icon: "pin", onClick: () => act(() => patch(`/conversations/${c.id}`, { pinned: !c.pinned }), changed, c.pinned ? "Unpinned" : "Pinned") });
  if (c.pinned && !c.archived && pinnedIndex >= 0 && data?.pinned.length > 1) {
    if (pinnedIndex > 0) items.push({ label: "Move up in Pinned", icon: "chevron", onClick: () => { const ids = data.pinned.map((p) => p.id); [ids[pinnedIndex - 1], ids[pinnedIndex]] = [ids[pinnedIndex], ids[pinnedIndex - 1]]; savePinOrder(ids); } });
    if (pinnedIndex < data.pinned.length - 1) items.push({ label: "Move down in Pinned", icon: "down", onClick: () => { const ids = data.pinned.map((p) => p.id); [ids[pinnedIndex + 1], ids[pinnedIndex]] = [ids[pinnedIndex], ids[pinnedIndex + 1]]; savePinOrder(ids); } });
  }
  items.push({ label: "Move to folder…", icon: "folder", onClick: () => moveDialog(c, changed) });
  items.push(c.locked ? { label: "Unlock…", icon: "unlock", onClick: async () => { const { unlockDialog } = await import("./locks.js"); if (await unlockDialog(c, { permanent: true })) changed(); } }
    : { label: "Lock", icon: "lock", onClick: async () => { const { lockConversation } = await import("./locks.js"); await lockConversation(c); changed(); } });
  if (!c.locked) items.push({ label: "Share…", icon: "share", onClick: async () => (await import("./share.js")).openShare(c, changed) });
  items.push({ label: c.archived ? "Restore from archive" : "Archive", icon: "archive", onClick: () => act(() => patch(`/conversations/${c.id}`, { archived: !c.archived }), changed, c.archived ? "Restored" : "Archived") });
  items.push({ hr: true }, { label: "Delete…", icon: "trash", danger: true, onClick: () => deleteConversation(c, changed) });
  return showMenu(anchor, items, { align: "right" });
}
async function act(fn, after, msg) { try { await fn(); if (msg) toast(msg); await after?.(); } catch (e) { toast(errMsg(e), { error: true }); } }
function renameDialog(c, after) {
  const input = h("input", { class: "input", value: c.title, maxlength: 200, "aria-label": "Conversation title" }), err = h("div", { class: "error-text", role: "alert" });
  const m = modal({ title: "Rename conversation", body: [h("div", { class: "field" }, input), err], actions: [{ label: "Cancel" }, { label: "Save", primary: true, keepOpen: true, onClick: async (close) => { try { await patch(`/conversations/${c.id}`, { title: input.value }); close(); await after?.(); bus.emit("conversation:renamed", { id: c.id, title: input.value.trim() }); } catch (e) { err.textContent = errMsg(e); } } }] });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") m.foot.querySelector(".primary").click(); }); input.focus(); input.select();
}
async function moveDialog(c, after) {
  const { folders } = await get("/folders"); let dlg;
  const choose = async (folderId) => { try { await patch(`/conversations/${c.id}`, { folderId }); dlg.close(); if (folderId) open.add(folderId); saveOpen(); toast(folderId ? "Moved to folder" : "Removed from folder"); await after?.(); } catch (e) { toast(errMsg(e), { error: true }); } };
  dlg = modal({ title: "Move to folder", body: h("div", { class: "col", style: { gap: "6px" } },
    folders.map((f) => h("button", { class: "btn", style: { justifyContent: "flex-start" }, onclick: () => choose(f.id) }, icon("folder"), f.name, c.folderId === f.id && h("span", { class: "chip", style: { marginLeft: "auto" } }, "current"))),
    h("button", { class: "btn", style: { justifyContent: "flex-start" }, onclick: () => { dlg.close(); folderDialog(null, (nf) => nf && patch(`/conversations/${c.id}`, { folderId: nf.id }).then(() => { open.add(nf.id); after?.(); })); } }, icon("plus"), "New folder…"),
    c.folderId && h("button", { class: "btn ghost", onclick: () => choose(null) }, "Remove from folder")), actions: [{ label: "Close" }] });
}
export async function deleteConversation(c, after) {
  if (!(await confirmDialog({ title: "Delete this conversation?", message: `“${c.title}” and its messages and uploaded files will be permanently deleted. This can't be undone.`, confirmLabel: "Delete permanently", danger: true }))) return;
  try { await del(`/conversations/${c.id}`, { confirm: true }); toast("Conversation deleted"); if (activeId === c.id) location.hash = "#/"; await after?.(); }
  catch (e) { if (e instanceof ApiError && e.status === 423) { const { unlockDialog } = await import("./locks.js"); if (await unlockDialog(c)) return deleteConversation(c, after); } else toast(errMsg(e), { error: true }); }
}
