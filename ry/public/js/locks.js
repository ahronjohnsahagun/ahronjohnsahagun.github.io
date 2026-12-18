// Conversation privacy lock UI. All enforcement is on the server; this only collects credentials.
import { h, icon, modal, toast, mount } from "./util.js";
import { get, post, put, del, errMsg, ApiError, state } from "./api.js";

export const lockStatus = async () => (state.lockStatus = await get("/locks/status"));
const webauthnOK = () => !!(window.PublicKeyCredential && navigator.credentials);

export async function lockConversation(c) {
  try { const r = await post(`/locks/conversations/${c.id}/lock`); const st = await lockStatus();
    toast(st.hasPin ? "Conversation locked." : "Locked. You'll unlock it with your account password — set a PIN in Settings → Privacy for quicker access."); return r; }
  catch (e) { toast(errMsg(e), { error: true }); }
}

// Resolves true if the conversation is now open for this session (or unlocked for good with permanent:true).
export async function unlockDialog(c, { permanent = false } = {}) {
  const st = await lockStatus().catch(() => ({ methods: ["password"], hasPin: false, passkeys: [] }));
  const methods = st.methods.filter((m) => m !== "webauthn" || webauthnOK());
  let method = methods.includes("pin") ? "pin" : methods.includes("webauthn") ? "webauthn" : "password";
  return new Promise((resolve) => {
    let done = false; const fin = (v) => { if (!done) { done = true; resolve(v); } };
    const err = h("div", { class: "error-text", role: "alert", "aria-live": "assertive" }), body = h("div");
    const perm = h("input", { type: "checkbox", id: "perm" });
    const m = modal({ title: permanent ? "Remove lock" : "Unlock conversation", body, onClose: () => fin(false) });
    const submit = async (payload) => {
      err.textContent = "";
      try { const r = await post(`/locks/conversations/${c.id}/unlock`, { ...payload, permanent: permanent || perm.checked }); fin(true); m.close(); toast(r.locked === false ? "Lock removed." : "Unlocked until you leave or go idle."); }
      catch (e) { err.textContent = errMsg(e); }
    };
    const passkey = async () => {
      err.textContent = "";
      try {
        const { startAuthentication } = await import("/vendor/webauthn.js");
        const opts = await post(`/locks/conversations/${c.id}/webauthn/options`);
        const response = await startAuthentication({ optionsJSON: opts });
        await post(`/locks/conversations/${c.id}/webauthn/verify`, { response, permanent: permanent || perm.checked });
        fin(true); m.close(); toast("Unlocked.");
      } catch (e) { err.textContent = e instanceof ApiError ? e.message : "Biometric check was cancelled or isn't available. Use your PIN or password instead."; }
    };
    const draw = () => {
      const pin = h("input", { class: "input pin-input", type: "password", inputmode: "numeric", autocomplete: "off", maxlength: 6, id: "pin-in" });
      const pw = h("input", { class: "input", type: "password", autocomplete: "current-password", id: "pw-in" });
      const form = h("form", { onsubmit: (e) => { e.preventDefault(); submit(method === "pin" ? { method, pin: pin.value } : { method, password: pw.value }); } },
        method === "pin" && h("div", { class: "field" }, h("label", { for: "pin-in" }, "Enter your 4–6 digit PIN"), pin),
        method === "password" && h("div", { class: "field" }, h("label", { for: "pw-in" }, "Enter your account password"), pw),
        method === "webauthn" && h("div", { class: "center", style: { padding: "12px 0" } }, h("p", { class: "muted" }, "Use your fingerprint, face or device screen lock."), h("button", { class: "btn primary", type: "button", onclick: passkey }, icon("fingerprint"), "Verify with this device")),
        !permanent && h("label", { class: "check", style: { marginTop: "6px" } }, perm, h("span", null, "Remove the lock from this conversation permanently")),
        err, method !== "webauthn" && h("div", { class: "row", style: { justifyContent: "flex-end", marginTop: "14px" } }, h("button", { class: "btn", type: "button", onclick: () => { m.close(); } }, "Cancel"), h("button", { class: "btn primary", type: "submit" }, "Unlock")));
      mount(body, methods.length > 1 && h("div", { class: "seg", role: "group", "aria-label": "Unlock method", style: { marginBottom: "14px" } }, methods.map((x) => h("button", { type: "button", "aria-pressed": x === method, onclick: () => { method = x; draw(); } }, { pin: "PIN", password: "Password", webauthn: "Biometrics" }[x]))), form,
        method !== "password" && h("p", { class: "small", style: { marginTop: "12px" } }, h("a", { href: "#", onclick: (e) => { e.preventDefault(); recoverDialog(); } }, "Forgot your PIN?")));
      (method === "pin" ? pin : method === "password" ? pw : body.querySelector("button.primary"))?.focus();
    };
    draw();
  });
}

// The screen shown in place of a locked conversation's contents.
export function lockScreen(c, onUnlocked) {
  return h("div", { class: "lock-screen" }, h("div", { class: "big" }, icon("lock")), h("h2", null, "This conversation is locked"), h("p", { class: "muted" }, "Its messages and files stay hidden until you verify it's you."),
    h("div", { class: "row", style: { justifyContent: "center", gap: "10px" } }, h("button", { class: "btn primary", onclick: async () => { if (await unlockDialog(c)) onUnlocked(); } }, icon("unlock"), "Unlock")));
}

export function pinDialog({ hasPin, after }) {
  const cur = h("input", { class: "input", type: "password", inputmode: "numeric", maxlength: 6, autocomplete: "off", id: "pin-cur" }), pin = h("input", { class: "input", type: "password", inputmode: "numeric", maxlength: 6, autocomplete: "new-password", id: "pin-new" }), pin2 = h("input", { class: "input", type: "password", inputmode: "numeric", maxlength: 6, autocomplete: "new-password", id: "pin-new2" }), pw = h("input", { class: "input", type: "password", autocomplete: "current-password", id: "pin-pw" }), err = h("div", { class: "error-text", role: "alert" });
  modal({ title: hasPin ? "Change PIN" : "Set a PIN", body: [h("p", { class: "muted small" }, "A 4–6 digit PIN unlocks your locked conversations quickly. It's stored only as a salted hash."),
    hasPin && h("div", { class: "field" }, h("label", { for: "pin-cur" }, "Current PIN (or leave empty and use your password)"), cur),
    h("div", { class: "field" }, h("label", { for: "pin-new" }, "New PIN"), pin), h("div", { class: "field" }, h("label", { for: "pin-new2" }, "Repeat new PIN"), pin2),
    h("div", { class: "field" }, h("label", { for: "pin-pw" }, "Account password"), pw, h("span", { class: "hint" }, "Needed to confirm it's you.")), err],
    actions: [{ label: "Cancel" }, { label: "Save PIN", primary: true, keepOpen: true, onClick: async (close) => {
      if (!/^\d{4,6}$/.test(pin.value)) return (err.textContent = "Use 4 to 6 digits."); if (pin.value !== pin2.value) return (err.textContent = "The PINs don't match.");
      try { await post("/locks/pin", { pin: pin.value, ...(cur.value ? { current: cur.value } : {}), ...(pw.value ? { password: pw.value } : {}) }); close(); toast("PIN saved."); after?.(); } catch (e) { err.textContent = errMsg(e); } } }] });
}
export function recoverDialog() {
  const pw = h("input", { class: "input", type: "password", autocomplete: "current-password", id: "rc-pw" }), pin = h("input", { class: "input", type: "password", inputmode: "numeric", maxlength: 6, autocomplete: "new-password", id: "rc-pin" }), code = h("input", { class: "input", inputmode: "numeric", autocomplete: "one-time-code", maxlength: 8, id: "rc-code" }), err = h("div", { class: "error-text", role: "alert" });
  modal({ title: "Reset your PIN", body: [h("p", { class: "muted small" }, "Confirm it's you with your account password to choose a new PIN. Your conversations stay locked — resetting never reveals their contents."),
    h("div", { class: "field" }, h("label", { for: "rc-pw" }, "Account password"), pw), state.user?.totpEnabled && h("div", { class: "field" }, h("label", { for: "rc-code" }, "Authenticator code"), code), h("div", { class: "field" }, h("label", { for: "rc-pin" }, "New PIN (4–6 digits)"), pin), err],
    actions: [{ label: "Cancel" }, { label: "Reset PIN", primary: true, keepOpen: true, onClick: async (close) => { try { await post("/locks/pin/recover", { password: pw.value, newPin: pin.value, ...(code.value ? { code: code.value } : {}) }); close(); toast("PIN reset. Your conversations are still locked."); } catch (e) { err.textContent = errMsg(e); } } }] });
}
export async function addPasskey(after) {
  if (!webauthnOK()) return toast("This browser doesn't support biometric sign-in.", { error: true });
  try {
    const { startRegistration } = await import("/vendor/webauthn.js");
    const opts = await post("/locks/webauthn/register/options");
    const response = await startRegistration({ optionsJSON: opts });
    await post("/locks/webauthn/register/verify", { response, label: /Mobi|Android|iPhone/.test(navigator.userAgent) ? "This phone" : "This computer" });
    toast("Biometric unlock added."); after?.();
  } catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't add biometrics (cancelled or unsupported).", { error: true }); }
}
export const removePasskey = async (id, after) => { try { await del(`/locks/webauthn/${encodeURIComponent(id)}`); toast("Removed."); after?.(); } catch (e) { toast(errMsg(e), { error: true }); } };
export const saveAutoLock = (autoLockMin) => put("/locks/settings", { autoLockMin });
