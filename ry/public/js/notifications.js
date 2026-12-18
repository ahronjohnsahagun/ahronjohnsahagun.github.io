// Notification bell: in-app list + live updates over SSE. Browser push is opt-in in Settings.
import { h, icon, mount, toast, showMenu, relTime } from "./util.js";
import { get, post, del, state } from "./api.js";

let es, badge, count = 0, slot;
export function initBell(node) {
  slot = node;
  badge = h("span", { class: "badge hidden", style: { position: "absolute", top: "2px", right: "0" }, "aria-hidden": "true" }, "0");
  const btn = h("button", { class: "btn ghost icon", style: { position: "relative" }, "aria-label": "Notifications", "aria-haspopup": "dialog", onclick: () => openList(btn) }, icon("bell"), badge);
  mount(node, btn); setCount(0);
  get("/notifications?limit=1").then((r) => setCount(r.unread)).catch(() => {});
  try {
    es = new EventSource("/api/notifications/stream");
    es.addEventListener("hello", (e) => setCount(JSON.parse(e.data).unread));
    es.addEventListener("notification", (e) => { const n = JSON.parse(e.data); setCount(count + 1); toast(`${n.title}${n.body ? " — " + n.body : ""}`, { ms: 8000 }); });
  } catch {}
}
function setCount(n) { count = n; if (!badge) return; badge.textContent = n > 99 ? "99+" : String(n); badge.classList.toggle("hidden", n < 1); badge.parentElement?.setAttribute("aria-label", n ? `Notifications, ${n} unread` : "Notifications"); }
async function openList(anchor) {
  let r; try { r = await get("/notifications?limit=30"); } catch { return toast("Couldn't load notifications", { error: true }); }
  const menu = h("div", { class: "menu", role: "dialog", "aria-label": "Notifications", style: { width: "min(360px, calc(100vw - 16px))", maxHeight: "70dvh", overflow: "auto", padding: "10px" } },
    h("div", { class: "row", style: { justifyContent: "space-between", padding: "2px 6px 8px" } }, h("b", null, "Notifications"), h("div", { class: "row", style: { gap: "4px" } }, r.notifications.length > 0 && h("button", { class: "btn ghost sm", onclick: async () => { await post("/notifications/read", { all: true }); setCount(0); close(); } }, "Mark read"), r.notifications.length > 0 && h("button", { class: "btn ghost sm", onclick: async () => { await del("/notifications", {}); setCount(0); close(); } }, "Clear"))),
    r.notifications.length ? r.notifications.map((n) => h("div", { style: { padding: "9px 8px", borderTop: "1px solid var(--border)", opacity: n.read ? 0.7 : 1 } }, h("div", { style: { fontWeight: 600 } }, n.title), n.body && h("div", { class: "small" }, n.body), h("div", { class: "tiny muted" }, relTime(n.createdAt)))) : h("div", { class: "muted center", style: { padding: "20px" } }, "You're all caught up."));
  document.body.append(menu); const b = anchor.getBoundingClientRect(); menu.style.top = b.bottom + 6 + "px"; menu.style.left = Math.max(8, Math.min(b.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8)) + "px";
  const close = () => { menu.remove(); document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", esc, true); anchor.focus(); };
  const away = (e) => { if (!menu.contains(e.target) && !anchor.contains(e.target)) close(); }, esc = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("pointerdown", away, true); document.addEventListener("keydown", esc, true);
  if (r.unread) { post("/notifications/read", { all: true }).then(() => setCount(0)).catch(() => {}); }
}
export async function enablePush() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error("This browser doesn't support push notifications.");
  const k = await get("/notifications/push/key"); if (!k.configured) throw new Error("Push notifications aren't configured on this server.");
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Notification permission was not granted.");
  const reg = await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready;
  const raw = atob(k.publicKey.replace(/-/g, "+").replace(/_/g, "/")), key = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await post("/notifications/push/subscribe", { subscription: sub.toJSON() });
}
export async function disablePush() { const reg = await navigator.serviceWorker?.getRegistration("/sw.js"); const sub = await reg?.pushManager.getSubscription(); if (sub) { await post("/notifications/push/unsubscribe", { endpoint: sub.endpoint }); await sub.unsubscribe(); } }
