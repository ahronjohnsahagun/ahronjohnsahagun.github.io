// Tiny DOM helpers, icons, toasts, modal dialogs and popover menus. No framework, no innerHTML with untrusted data.
const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', pin: '<path d="M12 17v5"/><path d="M9 3h6l-1 6 3 3v2H7v-2l3-3-1-6z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>', trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', dots: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>', clip: '<path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="1.8"/><path d="m21 15-5-5L5 21"/>', mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/>',
  volume: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>', check: '<path d="m5 12 5 5 9-10"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', calendar: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4M16 2v4M3 10h18"/>',
  tasks: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12 3 3 5-6"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', code: '<path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 5l-4 14"/>',
  board: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/><path d="M10 6.5h4a3 3 0 0 1 3 3V14"/>', doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>', refresh: '<path d="M3 12a9 9 0 0 1 15.5-6.3L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.3L3 16M3 21v-5h5"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>', bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21a2 2 0 0 0 4 0"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10z"/>', menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', upload: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>', file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>', play: '<path d="m7 4 13 8-13 8z"/>', flag: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  archive2: '<path d="M3 7h18v13H3zM3 7l2-4h14l2 4M10 12h4"/>', alert: '<path d="M12 3 2 20h20zM12 10v5M12 18v.5"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3"/>',
  fingerprint: '<path d="M12 11v3a6 6 0 0 1-1 3M8 14a4 4 0 0 1 8 0c0 3 0 5-2 7M5 12a7 7 0 0 1 14 0v1M3 16c.5-1.5 1-3 1-5"/>', link: '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  move: '<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>', pencil: '<path d="m4 20 4-1 11-11-3-3L5 16z"/>', undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', zoom: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/>',
};
export const icon = (name, cls = "") => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", `ico ${cls}`); s.setAttribute("aria-hidden", "true"); s.innerHTML = ICONS[name] || ""; return s; };   // static strings only

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k === "html") el.innerHTML = v;   // only ever called with DOMPurify-sanitized markup (md.js) or static strings
    else if (k in el && !["list", "form", "type"].includes(k) && typeof v !== "object") { try { el[k] = v; } catch { el.setAttribute(k, v); } }
    else el.setAttribute(k, v === true ? "" : v);
  }
  add(el, kids); return el;
}
function add(el, kids) { for (const k of kids.flat(Infinity)) { if (k == null || k === false) continue; el.append(k.nodeType ? k : document.createTextNode(String(k))); } }
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
export const mount = (el, ...kids) => { clear(el); add(el, kids); return el; };
export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const bytes = (n) => (n >= 1073741824 ? (n / 1073741824).toFixed(2) + " GB" : n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + " MB" : n >= 1024 ? Math.round(n / 1024) + " KB" : n + " B");
export const initials = (s) => (String(s || "?").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2) || "?").toUpperCase();
export function copyText(text) { return navigator.clipboard?.writeText(text).then(() => true).catch(() => fallbackCopy(text)) ?? Promise.resolve(fallbackCopy(text)); }
function fallbackCopy(text) { const t = h("textarea", { value: text, style: { position: "fixed", opacity: 0 } }); document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand("copy"); } catch {} t.remove(); return ok; }

// ---- dates in the user's timezone ----
let TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
export const setTz = (tz) => { TZ = tz || TZ; }; export const getTz = () => TZ;
export const fmtDate = (ms, o = { dateStyle: "medium", timeStyle: "short" }) => new Intl.DateTimeFormat(undefined, { timeZone: TZ, ...o }).format(new Date(ms));
export function relTime(ms) { const d = Date.now() - ms, m = 60000, hr = 60 * m, day = 24 * hr; if (d < m) return "just now"; if (d < hr) return Math.floor(d / m) + "m ago"; if (d < day) return Math.floor(d / hr) + "h ago"; if (d < 7 * day) return Math.floor(d / day) + "d ago"; return fmtDate(ms, { dateStyle: "medium" }); }
export function localInputValue(ms) { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; }
export const localDateKey = (ms) => localInputValue(ms).slice(0, 10);

// ---- toasts ----
let toastBox;
export function toast(msg, { error = false, action, ms = 4200 } = {}) {
  if (!toastBox) { toastBox = h("div", { class: "toasts", role: "status", "aria-live": "polite" }); document.body.append(toastBox); }
  const t = h("div", { class: "toast" + (error ? " err" : "") }, h("span", null, msg), action && h("button", { onclick: () => { action.onClick(); t.remove(); } }, action.label));
  toastBox.append(t); setTimeout(() => t.remove(), error ? Math.max(ms, 6000) : ms); return t;
}

// ---- modal (native <dialog>: focus trap, Esc, inert background) ----
export function modal({ title, body, actions = [], wide = false, onClose, dismissable = true, labelledBy } = {}) {
  const dlg = h("dialog", { class: "modal" + (wide ? " wide" : ""), "aria-labelledby": labelledBy || "dlg-title" });
  const close = (v) => { if (dlg.open) dlg.close(); dlg.remove(); onClose?.(v); };
  const foot = actions.length ? h("div", { class: "modal-foot" }, actions.map((a) => h("button", { class: "btn " + (a.primary ? "primary " : "") + (a.danger ? "danger " + (a.primary ? "solid" : "") : ""), type: "button", disabled: a.disabled, onclick: async (e) => { const b = e.currentTarget; if (a.keepOpen) { b.disabled = true; try { await a.onClick?.(close, b); } finally { b.disabled = false; } } else { a.onClick?.(close); close(a.value); } } }, a.label))) : null;
  dlg.append(h("div", { class: "modal-head" }, h("h2", { id: "dlg-title" }, title || ""), dismissable && h("button", { class: "btn ghost icon sm", "aria-label": "Close", type: "button", onclick: () => close() }, icon("x"))), h("div", { class: "modal-body" }, body), foot);
  dlg.addEventListener("cancel", (e) => { if (!dismissable) e.preventDefault(); else { e.preventDefault(); close(); } });
  dlg.addEventListener("click", (e) => { if (dismissable && e.target === dlg) close(); });
  document.body.append(dlg); dlg.showModal();
  return { el: dlg, close, body: dlg.querySelector(".modal-body"), foot };
}
export const confirmDialog = ({ title, message, confirmLabel = "Confirm", danger = false, extra }) => new Promise((res) => {
  let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
  modal({ title, body: [h("p", null, message), extra], actions: [{ label: "Cancel", onClick: () => fin(false) }, { label: confirmLabel, primary: true, danger, onClick: () => fin(true) }], onClose: () => fin(false) });
});

// ---- popover menu ----
let openMenu;
export function showMenu(anchor, items, { align = "left" } = {}) {
  closeMenu();
  const m = h("div", { class: "menu", role: "menu" });
  const close = () => { m.remove(); openMenu = null; anchor.setAttribute?.("aria-expanded", "false"); document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", key, true); anchor.focus?.(); };
  const away = (e) => { if (!m.contains(e.target) && !anchor.contains(e.target)) close(); };
  const key = (e) => { const bs = [...m.querySelectorAll("button:not([disabled])")], i = bs.indexOf(document.activeElement); if (e.key === "Escape") { e.preventDefault(); close(); } else if (e.key === "ArrowDown") { e.preventDefault(); bs[(i + 1) % bs.length]?.focus(); } else if (e.key === "ArrowUp") { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length]?.focus(); } else if (e.key === "Tab") close(); };
  for (const it of items) {
    if (!it) continue;
    if (it.hr) m.append(h("hr")); else if (it.heading) m.append(h("div", { class: "sub" }, it.heading));
    else m.append(h("button", { role: "menuitem", class: it.danger ? "danger" : "", disabled: it.disabled, onclick: () => { close(); it.onClick?.(); } }, it.icon && icon(it.icon), h("span", null, it.label)));
  }
  document.body.append(m);
  const r = anchor.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
  let x = align === "right" ? r.right - mw : r.left, y = r.bottom + 6;
  if (y + mh > innerHeight - 8) y = Math.max(8, r.top - mh - 6);
  m.style.left = Math.max(8, Math.min(x, innerWidth - mw - 8)) + "px"; m.style.top = y + "px";
  anchor.setAttribute?.("aria-expanded", "true");
  document.addEventListener("pointerdown", away, true); document.addEventListener("keydown", key, true);
  openMenu = close; m.querySelector("button:not([disabled])")?.focus();
  return close;
}
export const closeMenu = () => openMenu?.();
export function liveAnnounce(msg) { let r = document.getElementById("live"); if (!r) { r = h("div", { id: "live", class: "sr-only", "aria-live": "polite" }); document.body.append(r); } r.textContent = ""; setTimeout(() => (r.textContent = msg), 30); }
