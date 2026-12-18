// Settings: Profile, Preferences, Memory, Privacy & security, Notifications, Sharing, Data & storage, Connections.
import { h, icon, mount, toast, modal, confirmDialog, bytes, fmtDate, relTime, setTz, copyText } from "./util.js";
import { get, post, put, patch, del, state, errMsg } from "./api.js";
import { applyTheme, signOut } from "./app.js";
import { profileEditor } from "./profile.js";
import { renderShareManager } from "./share.js";
import { lockStatus, pinDialog, recoverDialog, addPasskey, removePasskey, saveAutoLock } from "./locks.js";
import { bus } from "./bus.js";

const SECTIONS = [["profile", "Profile"], ["preferences", "Preferences"], ["memory", "Memory"], ["privacy", "Privacy & security"], ["notifications", "Notifications"], ["sharing", "Sharing"], ["data", "Data & storage"], ["connections", "Connections"]];
const save = async (patch, msg = "Saved") => { state.settings = (await put("/settings", patch)).settings; setTz(state.settings.timezone); applyTheme(state.settings.theme); toast(msg); return state.settings; };
const row = (label, desc, control) => h("div", { class: "setting" }, h("div", null, h("div", { style: { fontWeight: 500 } }, label), desc && h("div", { class: "d" }, desc)), control);
const sw = (checked, onchange, label) => h("label", { class: "switch" }, h("input", { type: "checkbox", checked, "aria-label": label, onchange: (e) => onchange(e.target.checked) }), h("i"));
const sel = (opts, val, onchange, label) => h("select", { class: "input", style: { width: "auto", minWidth: "150px" }, "aria-label": label, onchange: (e) => onchange(e.target.value) }, opts.map(([v, l]) => h("option", { value: v, selected: v === val }, l)));

export async function render(container, { section }, ctx) {
  const cur = SECTIONS.some(([k]) => k === section) ? section : "profile";
  ctx.setTitle("Settings");
  const body = h("div", { class: "card", style: { marginTop: "16px" } });
  mount(container, h("div", { class: "page narrow" }, h("div", { class: "page-head" }, h("h1", null, "Profile & Settings")),
    h("div", { class: "tabs", role: "tablist", "aria-label": "Settings sections" }, SECTIONS.map(([k, l]) => h("button", { class: "tab", role: "tab", "aria-selected": k === cur, onclick: () => { location.hash = `#/settings/${k}`; } }, l))), body));
  const S = state.settings;
  const sections = {
    profile: () => [h("h2", { style: { marginBottom: "14px" } }, "Profile"), profileEditor()],
    preferences: () => [h("h2", null, "Preferences"),
      row("Theme", "Light, dark, or follow your device.", sel([["light", "Light"], ["dark", "Dark"], ["system", "System"]], S.theme, (v) => save({ theme: v }), "Theme")),
      row("Language", "RY replies in the language you write in. Choose one to force it.", sel([["auto", "Match what I write"], ["en", "English"], ["fil", "Filipino / Taglish"], ["es", "Español"], ["fr", "Français"], ["de", "Deutsch"], ["ja", "日本語"], ["ko", "한국어"], ["zh", "中文"], ["pt", "Português"], ["hi", "हिन्दी"], ["ar", "العربية"]], S.language || "auto", (v) => save({ language: v }), "Language")),
      row("Tone", "How RY talks to you.", sel([["balanced", "Balanced"], ["warm", "Warm"], ["concise", "Concise"], ["formal", "Formal"], ["playful", "Playful"]], S.tone, (v) => save({ tone: v }), "Tone")),
      row("Answer length", null, sel([["adaptive", "Adaptive"], ["short", "Short"], ["detailed", "Detailed"]], S.responseLength, (v) => save({ responseLength: v }), "Answer length")),
      row("Timezone", "Used for reminders, calendar and daily briefings.", (() => { const tzs = Intl.supportedValuesOf ? Intl.supportedValuesOf("timeZone") : [S.timezone]; return sel(tzs.map((t) => [t, t]), S.timezone, (v) => save({ timezone: v }), "Timezone"); })()),
      row("Work hours", "Free-time suggestions and time blocks stay inside these.", h("div", { class: "row" }, h("input", { class: "input", type: "time", style: { width: "auto" }, value: S.workHours.start, "aria-label": "Work start", onchange: (e) => save({ workHours: { start: e.target.value } }) }), "–", h("input", { class: "input", type: "time", style: { width: "auto" }, value: S.workHours.end, "aria-label": "Work end", onchange: (e) => save({ workHours: { end: e.target.value } }) }))),
      row("Work days", null, h("div", { class: "row wrap", style: { gap: "6px" } }, ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => h("label", { class: "chip " + (S.workHours.days.includes(i) ? "" : "plain"), style: { cursor: "pointer" } }, h("input", { type: "checkbox", class: "sr-only", checked: S.workHours.days.includes(i), onchange: async (e) => { const days = new Set(state.settings.workHours.days); e.target.checked ? days.add(i) : days.delete(i); await save({ workHours: { days: [...days] } }); sections.preferences && render(container, { section: "preferences" }, ctx); } }), d)))),
      row("Minimum gap between events", "RY warns when events are closer than this.", h("div", { class: "row" }, h("input", { class: "input", type: "number", min: 0, max: 240, style: { width: "90px" }, value: S.minGapMinutes, "aria-label": "Minimum gap in minutes", onchange: (e) => save({ minGapMinutes: +e.target.value }) }), "min")),
      row("Confirm consequential actions", "RY asks before deleting or changing your tasks and events. Strongly recommended.", sw(S.confirmConsequential, (v) => save({ confirmConsequential: v }), "Confirm consequential actions")),
      row("Focus timer", "Pomodoro lengths in minutes.", h("div", { class: "row" }, [["focusMin", "Focus"], ["breakMin", "Break"], ["longBreakMin", "Long"]].map(([k, l]) => h("label", { class: "col", style: { gap: "2px" } }, h("span", { class: "tiny muted" }, l), h("input", { class: "input", type: "number", min: 1, max: 180, style: { width: "74px", minHeight: "34px" }, value: S.focus[k], onchange: (e) => save({ focus: { [k]: +e.target.value } }) }))))),
      row("Read answers aloud automatically", "Uses your browser's voices, or the server's if configured.", sw(!!S.voice?.autoSpeak, (v) => save({ voice: { autoSpeak: v } }), "Auto read aloud"))],
    memory: () => memorySection,
    privacy: () => privacySection,
    notifications: () => notifSection,
    sharing: () => [h("h2", { style: { marginBottom: "10px" } }, "Share links"), (() => { const c = h("div"); renderShareManager(c); return c; })()],
    data: () => dataSection,
    connections: () => connSection,
  };
  const memorySection = h("div"), privacySection = h("div"), notifSection = h("div"), dataSection = h("div"), connSection = h("div");
  mount(body, sections[cur]());
  ({ memory, privacy, notifications, data, connections }[cur] || (() => {}))();

  async function memory() {
    const r = await get("/memories"), pending = r.memories.filter((m) => m.status === "pending"), ok = r.memories.filter((m) => m.status === "approved");
    const input = h("input", { class: "input", maxlength: 400, placeholder: "e.g. I prefer replies in Taglish", "aria-label": "Add a memory" });
    mount(memorySection, h("h2", null, "Memory"), h("p", { class: "muted small" }, "RY only remembers what you approve. You can edit or delete anything here."),
      row("Use memory", "When off, RY ignores saved memories and won't propose new ones.", sw(r.enabled, (v) => save({ memoryEnabled: v }), "Use memory")),
      pending.length > 0 && h("div", { style: { margin: "14px 0" } }, h("h3", null, "Waiting for your approval"), pending.map((m) => h("div", { class: "list-row" }, h("div", { class: "grow" }, m.content), h("button", { class: "btn sm primary", onclick: async () => { await post(`/memories/${m.id}/approve`); memory(); } }, "Save"), h("button", { class: "btn sm", onclick: async () => { await del(`/memories/${m.id}`); memory(); } }, "Dismiss")))),
      h("form", { class: "row", style: { margin: "14px 0" }, onsubmit: async (e) => { e.preventDefault(); if (!input.value.trim()) return; try { await post("/memories", { content: input.value }); memory(); } catch (er) { toast(errMsg(er), { error: true }); } } }, input, h("button", { class: "btn primary", type: "submit" }, "Add")),
      ok.length ? ok.map((m) => h("div", { class: "list-row" }, h("div", { class: "grow" }, m.content), h("button", { class: "btn sm", onclick: () => { const t = h("input", { class: "input", value: m.content, maxlength: 400, "aria-label": "Memory text" }); modal({ title: "Edit memory", body: t, actions: [{ label: "Cancel" }, { label: "Save", primary: true, keepOpen: true, onClick: async (close) => { try { await patch(`/memories/${m.id}`, { content: t.value }); close(); memory(); } catch (e) { toast(errMsg(e), { error: true }); } } }] }); } }, "Edit"), h("button", { class: "btn sm danger", onclick: async () => { await del(`/memories/${m.id}`); memory(); } }, "Forget"))) : h("div", { class: "empty" }, h("h3", null, "Nothing saved yet"), h("p", null, "Ask RY to remember something, or add it above.")),
      ok.length > 0 && h("button", { class: "btn danger", style: { marginTop: "12px" }, onclick: async () => { if (await confirmDialog({ title: "Forget everything?", message: `All ${ok.length + pending.length} memories will be deleted.`, confirmLabel: "Delete all", danger: true })) { await del("/memories", { confirm: true }); memory(); } } }, "Delete all memories"));
  }

  async function privacy() {
    const [ls, sess] = await Promise.all([lockStatus(), get("/account/sessions").catch(() => ({ sessions: [] }))]);
    mount(privacySection, h("h2", null, "Privacy & security"),
      h("h3", { style: { marginTop: "14px" } }, "Conversation lock"), h("p", { class: "muted small" }, "Lock a conversation from its ⋯ menu. Locked conversations stay hidden — contents, files and search — until you verify."),
      row("PIN", ls.hasPin ? "A PIN is set." : "Optional 4–6 digit PIN for fast unlocking.", h("div", { class: "row" }, h("button", { class: "btn sm", onclick: () => pinDialog({ hasPin: ls.hasPin, after: privacy }) }, ls.hasPin ? "Change PIN" : "Set PIN"), ls.hasPin && h("button", { class: "btn sm", onclick: recoverDialog }, "Forgot PIN"), ls.hasPin && h("button", { class: "btn sm danger", onclick: () => { const pw = h("input", { class: "input", type: "password", autocomplete: "current-password", "aria-label": "Account password" }); modal({ title: "Remove PIN", body: [h("p", { class: "muted" }, "You'll unlock locked conversations with your account password instead."), pw], actions: [{ label: "Cancel" }, { label: "Remove PIN", danger: true, primary: true, keepOpen: true, onClick: async (close) => { try { await del("/locks/pin", { password: pw.value }); close(); privacy(); } catch (e) { toast(errMsg(e), { error: true }); } } }] }); } }, "Remove"))),
      row("Biometric unlock", window.PublicKeyCredential ? (ls.passkeys.length ? `${ls.passkeys.length} device(s) registered.` : "Use fingerprint, face or your device screen lock.") : "Not supported in this browser.", window.PublicKeyCredential && h("button", { class: "btn sm", onclick: () => addPasskey(privacy) }, icon("fingerprint"), "Add this device")),
      ls.passkeys.map((p) => row(p.label || "Device", `Added ${fmtDate(p.createdAt, { dateStyle: "medium" })}`, h("button", { class: "btn sm danger", onclick: () => removePasskey(p.id, privacy) }, "Remove"))),
      row("Auto-lock after inactivity", "Unlocked conversations lock again after this long without use.", sel([[5, "5 minutes"], [10, "10 minutes"], [30, "30 minutes"], [60, "1 hour"], [240, "4 hours"]], ls.autoLockMin, async (v) => { await saveAutoLock(+v); toast("Saved"); }, "Auto-lock")),
      h("h3", { style: { marginTop: "22px" } }, "Account security"),
      row("Password", null, h("button", { class: "btn sm", onclick: changePassword }, "Change password")),
      row("Two-step verification", state.user.totpEnabled ? "On — an authenticator app code is required at sign-in." : "Add an authenticator app for a second sign-in step.", state.user.totpEnabled ? h("button", { class: "btn sm danger", onclick: disable2fa }, "Turn off") : h("button", { class: "btn sm", onclick: setup2fa }, "Set up")),
      h("h3", { style: { marginTop: "22px" } }, "Signed-in devices"), sess.sessions.map((s) => h("div", { class: "list-row" }, h("div", { class: "grow" }, h("div", null, (s.ua || "Unknown device").slice(0, 70), s.current && h("span", { class: "chip", style: { marginLeft: "8px" } }, "This device")), h("div", { class: "tiny muted" }, `${s.ip || ""} · signed in ${relTime(s.createdAt)}`)))),
      sess.sessions.length > 1 && h("button", { class: "btn sm", style: { marginTop: "10px" }, onclick: async () => { await post("/account/sessions/revoke-others"); toast("Signed out other devices"); privacy(); } }, "Sign out other devices"));
  }
  function changePassword() {
    const a = h("input", { class: "input", type: "password", autocomplete: "current-password", id: "cp1" }), b = h("input", { class: "input", type: "password", autocomplete: "new-password", id: "cp2" }), err = h("div", { class: "error-text", role: "alert" });
    modal({ title: "Change password", body: [h("div", { class: "field" }, h("label", { for: "cp1" }, "Current password"), a), h("div", { class: "field" }, h("label", { for: "cp2" }, "New password (10+ characters)"), b), h("p", { class: "hint" }, "Other devices will be signed out."), err], actions: [{ label: "Cancel" }, { label: "Change", primary: true, keepOpen: true, onClick: async (close) => { try { await post("/account/password", { current: a.value, next: b.value }); close(); toast("Password changed"); } catch (e) { err.textContent = errMsg(e); } } }] });
  }
  async function setup2fa() {
    const r = await post("/account/2fa/setup"), code = h("input", { class: "input pin-input", inputmode: "numeric", maxlength: 8, autocomplete: "one-time-code", "aria-label": "6-digit code" }), err = h("div", { class: "error-text", role: "alert" });
    modal({ title: "Set up two-step verification", body: [h("p", null, "In your authenticator app (Google Authenticator, Authy, 1Password…) add a time-based account with this key:"), h("div", { class: "card mono", style: { wordBreak: "break-all", userSelect: "all", margin: "10px 0" } }, r.secret), h("button", { class: "btn sm", onclick: async () => toast((await copyText(r.uri)) ? "Setup link copied" : "Copy failed") }, "Copy otpauth link"), h("div", { class: "field", style: { marginTop: "14px" } }, h("label", null, "Enter the 6-digit code it shows"), code), err],
      actions: [{ label: "Cancel" }, { label: "Turn on", primary: true, keepOpen: true, onClick: async (close) => { try { await post("/account/2fa/enable", { code: code.value }); state.user.totpEnabled = true; close(); toast("Two-step verification is on"); privacy(); } catch (e) { err.textContent = errMsg(e); } } }] });
  }
  function disable2fa() { const pw = h("input", { class: "input", type: "password", autocomplete: "current-password", "aria-label": "Password" }); modal({ title: "Turn off two-step verification", body: [h("p", null, "Enter your password to confirm."), pw], actions: [{ label: "Cancel" }, { label: "Turn off", danger: true, primary: true, keepOpen: true, onClick: async (close) => { try { await post("/account/2fa/disable", { password: pw.value }); state.user.totpEnabled = false; close(); privacy(); } catch (e) { toast(errMsg(e), { error: true }); } } }] }); }

  async function notifications() {
    const n = state.settings.notifications, caps = state.caps || {};
    const push = h("div");
    mount(notifSection, h("h2", null, "Notifications"),
      row("In-app", "Bell and pop-ups while RY is open.", sw(n.inApp, (v) => save({ notifications: { inApp: v } }), "In-app notifications")),
      row("Browser push", caps.push?.configured ? "Get reminders even when RY isn't open." : "Not available: the server administrator hasn't configured push (VAPID keys).", caps.push?.configured ? sw(n.push, async (v) => { try { const m = await import("./notifications.js"); v ? await m.enablePush() : await m.disablePush(); await save({ notifications: { push: v } }); } catch (e) { toast(errMsg(e), { error: true }); notifications(); } }, "Browser push") : h("span", { class: "chip plain" }, "Unavailable")),
      row("Email", caps.email?.configured ? `Reminders sent to ${state.user.email}.` : "Not available: the server has no email service configured.", caps.email?.configured ? sw(n.email, (v) => save({ notifications: { email: v } }), "Email notifications") : h("span", { class: "chip plain" }, "Unavailable")),
      row("Morning briefing", "A short summary of your day.", h("div", { class: "row" }, sw(n.morningBriefing, (v) => save({ notifications: { morningBriefing: v } }), "Morning briefing"), h("input", { class: "input", type: "time", style: { width: "auto" }, value: n.briefingTime, "aria-label": "Briefing time", onchange: (e) => save({ notifications: { briefingTime: e.target.value } }) }))),
      row("Overdue follow-ups", "A gentle digest of overdue tasks.", sw(n.followUps, (v) => save({ notifications: { followUps: v } }), "Overdue follow-ups")),
      row("Limit per hour", "RY never sends more than this many in an hour.", h("input", { class: "input", type: "number", min: 1, max: 60, style: { width: "90px" }, value: n.maxPerHour, "aria-label": "Max per hour", onchange: (e) => save({ notifications: { maxPerHour: +e.target.value } }) })), push);
  }

  async function data() {
    const u = await get("/usage"), pct = u.storage.percent;
    mount(dataSection, h("h2", null, "Data & storage"),
      h("div", { class: "card", style: { background: "var(--bg)", margin: "12px 0" } }, h("div", { class: "row", style: { justifyContent: "space-between" } }, h("b", null, "Storage"), h("span", { class: "muted small" }, `${bytes(u.storage.used)} of ${bytes(u.storage.quota)}`)), h("div", { class: "progress", style: { margin: "8px 0" }, role: "progressbar", "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": "Storage used" }, h("i", { style: { width: pct + "%" } })), u.storage.warning && h("div", { class: "notice" }, icon("alert"), u.storage.warning), h("div", { class: "tiny muted" }, "Identical files are stored once. RY never deletes your files automatically.")),
      h("div", { class: "grid cols-3" }, [["Conversations", u.counts.conversations], ["Messages", u.counts.messages], ["AI calls (30 days)", u.last30Days.modelCalls]].map(([l, v]) => h("div", { class: "card stat" }, h("div", { class: "v" }, v.toLocaleString()), h("div", { class: "l" }, l)))),
      row("Export my data", "Conversations (not locked ones), tasks, events, reminders, notes, memories and settings as JSON.", h("a", { class: "btn sm", href: "/api/export", download: "" }, icon("download"), "Export")),
      row("Delete my account", "Permanently deletes your account, conversations, files and everything else.", h("button", { class: "btn sm danger", onclick: deleteAccount }, "Delete account")));
  }
  function deleteAccount() { const pw = h("input", { class: "input", type: "password", autocomplete: "current-password", "aria-label": "Password" }); modal({ title: "Delete your account?", body: [h("div", { class: "notice bad" }, icon("alert"), "This permanently deletes everything. It can't be undone."), h("div", { class: "field", style: { marginTop: "12px" } }, h("label", null, "Enter your password to confirm"), pw)], actions: [{ label: "Cancel" }, { label: "Delete everything", danger: true, primary: true, keepOpen: true, onClick: async (close) => { try { await del("/account", { password: pw.value }); close(); state.user = null; location.reload(); } catch (e) { toast(errMsg(e), { error: true }); } } }] }); }

  async function connections() {
    const [cap, ints] = await Promise.all([get("/capabilities"), get("/integrations")]);
    const yes = (b) => h("span", { class: "chip " + (b ? "ok" : "plain") }, b ? "Connected" : "Not configured");
    const items = [["AI model", cap.ai.configured, cap.ai.provider ? `Provider: ${cap.ai.provider}` : "Needs LLM_PROVIDER and an API key on the server."], ["Image generation", cap.images.configured, cap.images.configured ? `Provider: ${cap.images.provider}` : "Needs an image provider key on the server."], ["Voice (server speech)", cap.speech.server, cap.speech.server ? "Server speech-to-text and text-to-speech." : "Using your browser's built-in speech where available."], ["Live web search", cap.webSearch.configured, cap.webSearch.configured ? `Provider: ${cap.webSearch.provider}` : "Needs a search API key (Tavily or Brave)."], ["Remote code runner", cap.codeRunner.remote, "Without it, JavaScript and Python run safely in your browser only."], ["Push notifications", cap.push.configured, ""], ["Email", cap.email.configured, ""], ["Video/audio processing (ffmpeg)", cap.media.ffmpeg, cap.media.ffmpeg ? "" : "Audio/video files are stored but not analyzed."]];
    mount(connSection, h("h2", null, "Connections"), h("p", { class: "muted small" }, "Only things that are really set up on this server are shown as connected."),
      h("div", { class: "cap-grid", style: { margin: "12px 0 22px" } }, items.map(([n, ok, d]) => h("div", { class: "cap" }, icon(ok ? "check" : "x"), h("div", { class: "grow" }, h("b", null, n), d && h("div", { class: "tiny muted" }, d)), yes(ok)))),
      h("h3", null, "Calendar"), ints.integrations.map((i) => h("div", { class: "list-row" }, icon("calendar"), h("div", { class: "grow" }, h("b", null, i.name), h("div", { class: "tiny muted" }, i.description, i.lastSync ? ` Last sync ${relTime(i.lastSync)}.` : "")),
        i.id === "ics" ? [h("a", { class: "btn sm", href: "/api/calendar.ics", download: "" }, "Export .ics"), h("button", { class: "btn sm", onclick: importIcs }, "Import .ics")]
          : i.connected ? [h("button", { class: "btn sm", onclick: async (e) => { e.currentTarget.disabled = true; try { const r = await post("/integrations/google/sync"); toast(`Synced: ${r.imported} new, ${r.updated} updated, ${r.removed} removed`); connections(); } catch (er) { toast(errMsg(er), { error: true }); e.currentTarget.disabled = false; } } }, "Sync now"), h("button", { class: "btn sm danger", onclick: async () => { if (await confirmDialog({ title: "Disconnect Google Calendar?", message: "RY will stop syncing. Remove the imported Google events from RY too?", confirmLabel: "Disconnect and remove events", danger: true })) { await del("/integrations/google", { confirm: true, removeEvents: true }); connections(); } } }, "Disconnect")]
            : h("button", { class: "btn sm primary", onclick: async () => { const r = await post("/integrations/google/start"); location.href = r.url; } }, "Connect"))),
      ints.unavailable.map((u) => h("div", { class: "list-row", style: { opacity: 0.8 } }, icon("calendar"), h("div", { class: "grow" }, h("b", null, u.name), h("div", { class: "tiny muted" }, u.reason)), h("span", { class: "chip plain" }, "Unavailable"))));
  }
  function importIcs() {
    const inp = h("input", { type: "file", accept: ".ics,text/calendar", class: "hidden" }); document.body.append(inp);
    inp.onchange = async () => { const f = inp.files[0]; inp.remove(); if (!f) return; if (f.size > 5e6) return toast("That file is over 5 MB.", { error: true }); try { const r = await post("/calendar/import", { ics: await f.text() }); toast(`Imported ${r.imported}, updated ${r.updated}${r.skipped.length ? `, skipped ${r.skipped.length}` : ""}.`); } catch (e) { toast(errMsg(e), { error: true }); } };
    inp.click();
  }
}
