// App shell: boot, auth, layout, hash router.
import { h, $, mount, icon, toast, setTz, showMenu } from "./util.js";
import { api, get, post, state, onAuthLost, errMsg, ApiError } from "./api.js";
import { loadMd } from "./md.js";
import { bus } from "./bus.js";

const root = document.getElementById("root");
export const ctx = { setTitle() {}, setActions() {}, navigate: (p) => { location.hash = p; } };

export function applyTheme(t) {
  const v = ["light", "dark", "system"].includes(t) ? t : "light";
  document.documentElement.dataset.theme = v; try { localStorage.setItem("ry-theme", v); } catch {}
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", v === "dark" ? "#1B161D" : "#FFF9FC");
}
export async function loadSettings() { const s = (await get("/settings")).settings; state.settings = s; setTz(s.timezone); applyTheme(s.theme); return s; }
export async function loadProfile() { state.profile = (await get("/profile")).profile; return state.profile; }
export const displayName = () => state.profile?.preferredName || "";

// ---------------- auth ----------------
function authView(msg) {
  let mode = "login", step = "creds", cfg = { registration: true };
  const card = h("div", { class: "auth-card" });
  const draw = () => {
    const err = h("div", { class: "error-text", role: "alert", id: "auth-err" });
    const email = h("input", { class: "input", type: "email", autocomplete: "email", required: true, id: "a-email" }), pw = h("input", { class: "input", type: "password", id: "a-pw", autocomplete: mode === "login" ? "current-password" : "new-password", required: true, minlength: mode === "register" ? 10 : 1 });
    const year = h("input", { class: "input", type: "number", id: "a-year", min: 1900, max: new Date().getFullYear(), placeholder: "Optional" });
    const code = h("input", { class: "input pin-input", inputmode: "numeric", autocomplete: "one-time-code", maxlength: 8, id: "a-code" });
    const btn = h("button", { class: "btn primary", type: "submit", style: { width: "100%" } }, step === "2fa" ? "Verify" : mode === "login" ? "Sign in" : "Create account");
    const form = h("form", { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); err.textContent = ""; btn.disabled = true;
      try {
        if (step === "2fa") { const r = await post("/auth/login/2fa", { code: code.value.trim() }); state.csrf = r.csrf; return boot(); }
        const r = await post(mode === "login" ? "/auth/login" : "/auth/register", { email: email.value.trim(), password: pw.value, ...(mode === "register" && year.value ? { birthYear: Number(year.value) } : {}) });
        state.csrf = r.csrf;
        if (r.needs2fa) { step = "2fa"; return draw(); }
        boot();
      } catch (e2) { err.textContent = errMsg(e2); btn.disabled = false; (e2 instanceof ApiError && e2.status === 429 ? btn : (step === "2fa" ? code : pw)).focus?.(); }
    } },
      step === "2fa" ? [h("p", { class: "muted" }, "Enter the 6-digit code from your authenticator app."), h("div", { class: "field" }, h("label", { for: "a-code" }, "Authentication code"), code)]
        : [h("div", { class: "field" }, h("label", { for: "a-email" }, "Email"), email), h("div", { class: "field" }, h("label", { for: "a-pw" }, "Password"), pw, mode === "register" && h("span", { class: "hint" }, "At least 10 characters. A passphrase works well.")),
          mode === "register" && h("div", { class: "field" }, h("label", { for: "a-year" }, "Year of birth"), year, h("span", { class: "hint" }, "Optional. Helps RY keep things age-appropriate. RY is for ages 13+.")) ],
      err, h("div", { style: { height: "10px" } }), btn);
    mount(card, h("div", { class: "hero" }, h("img", { src: "/img/ry.jpg", alt: "RY" }), h("div", null, h("h1", null, step === "2fa" ? "Two-step verification" : mode === "login" ? "Welcome back" : "Meet RY"), h("p", { class: "muted", style: { margin: "6px 0 0" } }, "Your AI personal assistant — for chat, planning, files, images and code."))),
      msg && h("div", { class: "notice info", role: "status" }, msg), form,
      step === "creds" && h("p", { class: "center small muted", style: { marginTop: "18px" } }, mode === "login" ? (cfg.registration ? ["New here? ", h("a", { href: "#", onclick: (e) => { e.preventDefault(); mode = "register"; draw(); } }, "Create an account")] : "Registration is closed on this server.") : ["Already have an account? ", h("a", { href: "#", onclick: (e) => { e.preventDefault(); mode = "login"; draw(); } }, "Sign in")]),
      h("p", { class: "center tiny muted", style: { marginTop: "14px" } }, "RY is an AI assistant — not a person. It can make mistakes, so check important information."));
    (step === "2fa" ? code : email).focus();
  };
  mount(root, h("main", { class: "auth", id: "view" }, card));
  get("/auth/config").then((c) => { cfg = c; draw(); }).catch(draw);
}

// ---------------- shell ----------------
let cleanup = null, shell;
async function buildShell() {
  const { initSidebar } = await import("./sidebar.js");
  const title = h("h1", { id: "page-title" }, "RY"), actions = h("div", { class: "row", id: "page-actions" }), view = h("div", { class: "view", id: "view", tabindex: -1 });
  const app = h("div", { class: "app" }, h("aside", { class: "sidebar", id: "sidebar", "aria-label": "Conversations and tools" }), h("div", { class: "scrim", onclick: () => app.classList.remove("nav-open") }),
    h("main", { class: "main" }, h("header", { class: "topbar" }, h("button", { class: "btn ghost icon menu-btn", "aria-label": "Open menu", onclick: () => app.classList.add("nav-open") }, icon("menu")), title, h("div", { class: "grow" }), actions, h("div", { id: "bell-slot" })), view));
  mount(root, app);
  shell = { app, title, actions, view };
  ctx.setTitle = (t) => { title.textContent = t; document.title = t && t !== "RY" ? `${t} · RY` : "RY — your AI personal assistant"; };
  ctx.setActions = (...n) => mount(actions, ...n);
  await initSidebar($("#sidebar"), { closeNav: () => app.classList.remove("nav-open") });
  import("./notifications.js").then((m) => m.initBell($("#bell-slot"))).catch((e) => console.warn("notifications unavailable", e));
}

const ROUTES = [
  [/^#?\/?$|^#\/new$/, () => import("./chat.js"), () => ({ id: null })],
  [/^#\/c\/([0-9a-f-]{36})$/i, () => import("./chat.js"), (m) => ({ id: m[1] })],
  [/^#\/images/, () => import("./images.js"), () => ({})],
  [/^#\/productivity(?:\/(\w+))?/, () => import("./productivity.js"), (m) => ({ tab: m[1] })],
  [/^#\/code(?:\/([0-9a-f-]{36}))?/i, () => import("./code.js"), (m) => ({ id: m[1] })],
  [/^#\/board(?:\/([0-9a-f-]{36}))?/i, () => import("./board.js"), (m) => ({ id: m[1] })],
  [/^#\/docs/, () => import("./docs.js"), () => ({})],
  [/^#\/data/, () => import("./data.js"), () => ({})],
  [/^#\/files/, () => import("./files.js"), () => ({})],
  [/^#\/settings(?:\/(\w+))?/, () => import("./settings.js"), (m) => ({ section: m[1] })],
];
let navToken = 0;
export async function route() {
  if (!state.user || !shell) return;
  const tok = ++navToken, hash = location.hash || "#/";
  const hit = ROUTES.find(([re]) => re.test(hash.split("?")[0]));
  try { cleanup?.(); } catch (e) { console.error(e); } cleanup = null;
  shell.app.classList.remove("nav-open"); ctx.setActions();
  mount(shell.view, h("div", { class: "page" }, h("div", { class: "skeleton", style: { height: "28px", width: "40%" } })));
  if (!hit) { ctx.setTitle("Not found"); return mount(shell.view, h("div", { class: "empty" }, h("h3", null, "Page not found"), h("a", { class: "btn primary", href: "#/" }, "Back to chat"))); }
  try {
    const mod = await hit[1]();
    if (tok !== navToken) return;
    mount(shell.view);
    const c = await mod.render(shell.view, hit[2](hit[0].exec(hash.split("?")[0])), ctx);
    if (tok === navToken) cleanup = typeof c === "function" ? c : null; else c?.();
    bus.emit("route", hash);
  } catch (e) { console.error(e); if (tok === navToken) mount(shell.view, h("div", { class: "empty" }, h("h3", null, "Couldn't load this page"), h("p", null, errMsg(e)), h("button", { class: "btn", onclick: route }, "Try again"))); }
}
addEventListener("hashchange", route);

// ---------------- boot ----------------
export async function boot() {
  loadMd();
  let me;
  try { me = await get("/auth/me"); } catch (e) { return mount(root, h("div", { class: "auth" }, h("div", { class: "auth-card center" }, h("h2", null, "Can't reach RY"), h("p", { class: "muted" }, errMsg(e)), h("button", { class: "btn primary", onclick: () => location.reload() }, "Retry")))); }
  if (!me.user) { state.user = null; return authView(); }
  state.user = me.user; state.csrf = me.csrf; state.settings = me.settings; setTz(me.settings?.timezone); applyTheme(me.settings?.theme);
  await Promise.all([loadProfile(), get("/capabilities").then((c) => (state.caps = c)).catch(() => {})]);
  await buildShell();
  if (!window.__kbd) { window.__kbd = true; addEventListener("keydown", async (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && state.user) { e.preventDefault(); (await import("./palette.js")).openPalette(); } }); }
  await route();
  // First-time onboarding: only a name is asked, and everything can be skipped. Shown once.
  if (!state.profile.onboardingDone) { const { onboarding } = await import("./profile.js"); onboarding(); }
}
onAuthLost(() => { if (state.user) { state.user = null; authView("Your session ended. Please sign in again."); } });
export async function signOut() { try { await post("/auth/logout"); } catch {} state.user = null; state.csrf = ""; shell = null; location.hash = ""; authView(); }
boot();
