// Onboarding (name only is asked; everything skippable and never repeated), profile editor, picture cropper.
import { h, icon, modal, mount, toast, confirmDialog, bytes } from "./util.js";
import { get, put, del, api, state, errMsg } from "./api.js";
import { bus } from "./bus.js";
import { userAvatar } from "./sidebar.js";

const GENDERS = [["", "Not set"], ["male", "Male"], ["female", "Female"], ["non-binary", "Non-binary"], ["self-describe", "Self-describe"], ["prefer-not", "Prefer not to say"]];
export const AVATAR_MAX = 25 * 1024 * 1024;
const changed = async () => { state.profile = (await get("/profile")).profile; bus.emit("profile:changed"); };

export function onboarding() {
  const name = h("input", { class: "input", id: "ob-name", maxlength: 60, autocomplete: "nickname", placeholder: "Your name or nickname" }), err = h("div", { class: "error-text", role: "alert" });
  let gender = "", gtext = "";
  const gt = h("input", { class: "input hidden", maxlength: 60, placeholder: "How do you describe yourself?", "aria-label": "Describe your gender", oninput: (e) => (gtext = e.target.value) });
  const more = h("details", { style: { marginTop: "6px" } }, h("summary", { class: "muted small", style: { cursor: "pointer" } }, "Optional: picture and gender"),
    h("div", { class: "col", style: { marginTop: "12px" } }, h("div", { class: "row" }, userAvatar(48), h("button", { class: "btn sm", type: "button", onclick: () => pictureFlow(() => changed()) }, icon("image"), "Add a picture")),
      h("div", { class: "field" }, h("label", { for: "ob-g" }, "Gender (RY never assumes it)"), h("select", { class: "input", id: "ob-g", onchange: (e) => { gender = e.target.value; gt.classList.toggle("hidden", gender !== "self-describe"); } }, GENDERS.map(([v, l]) => h("option", { value: v }, l)))), gt));
  const finish = async (payload, close) => { try { await put("/profile", { ...payload, onboardingDone: true }); await changed(); close(); if (payload.preferredName) toast(`Nice to meet you, ${payload.preferredName}!`); const { route } = await import("./app.js"); route(); } catch (e) { err.textContent = errMsg(e); } };
  const m = modal({ title: "Welcome to RY", dismissable: false, body: [h("div", { class: "center", style: { marginBottom: "14px" } }, h("img", { src: "/img/ry.jpg", alt: "RY", width: 80, height: 80, class: "avatar", style: { width: "80px", height: "80px" } })),
    h("p", { class: "muted center" }, "I'm RY, your AI assistant. I'm an AI — not a person."), h("div", { class: "field" }, h("label", { for: "ob-name" }, "What would you like RY to call you?"), name), more, err],
    actions: [{ label: "Skip for now", keepOpen: true, onClick: (close) => finish({}, close) }, { label: "Continue", primary: true, keepOpen: true, onClick: (close) => finish({ preferredName: name.value, ...(gender ? { gender, ...(gender === "self-describe" ? { genderText: gtext } : {}) } : {}) }, close) }] });
  name.addEventListener("keydown", (e) => { if (e.key === "Enter") m.foot.querySelector(".primary").click(); }); name.focus();
}

export function profileEditor() {
  const p = state.profile, box = h("div");
  const draw = () => {
    const pr = state.profile; let gender = pr.gender || "", gtext = pr.genderText || "";
    const name = h("input", { class: "input", id: "pf-name", value: pr.preferredName || "", maxlength: 60, placeholder: "What should RY call you?" }), gt = h("input", { class: "input", maxlength: 60, "aria-label": "Describe your gender", value: gtext, placeholder: "How do you describe yourself?", oninput: (e) => (gtext = e.target.value) }), err = h("div", { class: "error-text", role: "alert" });
    const gsel = h("select", { class: "input", id: "pf-g", onchange: (e) => { gender = e.target.value; gt.classList.toggle("hidden", gender !== "self-describe"); } }, GENDERS.map(([v, l]) => h("option", { value: v, selected: v === gender }, l))); gt.classList.toggle("hidden", gender !== "self-describe");
    mount(box,
      h("div", { class: "row", style: { gap: "18px", alignItems: "center", marginBottom: "18px" } }, userAvatar(88),
        h("div", { class: "col", style: { gap: "8px" } }, h("div", { class: "row wrap" }, h("button", { class: "btn sm", onclick: () => pictureFlow(async () => { await changed(); draw(); }) }, icon("image"), pr.avatar ? "Change picture" : "Add picture"), pr.avatar && h("button", { class: "btn sm", onclick: () => adjust(async () => { await changed(); draw(); }) }, "Adjust crop"),
          pr.avatar && h("button", { class: "btn sm danger", onclick: async () => { if (await confirmDialog({ title: "Remove picture?", message: "Your picture will be deleted. RY's own avatar is not affected.", confirmLabel: "Remove", danger: true })) { await del("/profile/avatar"); await changed(); draw(); } } }, "Remove")),
          h("span", { class: "hint" }, "Optional. JPG, PNG or WEBP, any size up to 25 MB. This is your picture — RY keeps its own avatar."))),
      h("div", { class: "field" }, h("label", { for: "pf-name" }, "What would you like RY to call you?"), name, h("span", { class: "hint" }, `Separate from your account name${state.user?.email ? ` (${state.user.email})` : ""}.`)),
      h("div", { class: "field" }, h("label", { for: "pf-g" }, "Gender (optional)"), gsel, gt, h("span", { class: "hint" }, "Never assumed. Used only to address you appropriately if you want that.")), err,
      h("div", { class: "row" }, h("button", { class: "btn primary", onclick: async (e) => { e.currentTarget.disabled = true; try { await put("/profile", { preferredName: name.value, gender, ...(gender === "self-describe" ? { genderText: gtext } : {}) }); await changed(); toast("Profile saved"); draw(); } catch (e2) { err.textContent = errMsg(e2); e.currentTarget.disabled = false; } } }, "Save"),
        h("button", { class: "btn danger", onclick: async () => { if (await confirmDialog({ title: "Delete profile details?", message: "Your preferred name, gender and picture will be removed. Conversations are kept.", confirmLabel: "Delete", danger: true })) { await del("/profile"); await changed(); draw(); toast("Profile details deleted"); } } }, "Delete profile details")));
  };
  draw(); return box;
}

// ---- picture flow: choose → validate → crop → upload (previous picture is kept if anything fails) ----
function pictureFlow(done) {
  const input = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", class: "hidden" });
  input.onchange = async () => {
    const f = input.files[0]; input.remove(); if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type) && !/\.(jpe?g|png|webp)$/i.test(f.name)) return toast("Please choose a JPG, PNG or WEBP image.", { error: true });
    if (f.size > AVATAR_MAX) return toast(`That image is ${bytes(f.size)}. Profile pictures can be up to 25 MB.`, { error: true });
    cropDialog(f, { upload: true, done });
  };
  document.body.append(input); input.click();
}
async function adjust(done) {
  try { const r = await fetch("/api/profile/avatar/original", { credentials: "same-origin" }); if (!r.ok) throw new Error(); cropDialog(await r.blob(), { upload: false, done, initial: state.profile.avatar?.crop }); } catch { toast("Couldn't load your picture.", { error: true }); }
}
function cropDialog(blob, { upload, done, initial }) {
  const url = URL.createObjectURL(blob), img = new Image(), V = 360, canvas = h("canvas", { width: V * 2, height: V * 2, "aria-label": "Picture crop preview" }), zoom = h("input", { type: "range", min: 1, max: 4, step: 0.01, value: 1, "aria-label": "Zoom", style: { width: "100%" } }), err = h("div", { class: "error-text", role: "alert" });
  let z = 1, cx = 0.5, cy = 0.5, W, H;
  const side = () => Math.min(W, H) / z;
  const clampC = () => { const hs = side() / 2; cx = Math.min(W - hs, Math.max(hs, cx * W)) / W; cy = Math.min(H - hs, Math.max(hs, cy * H)) / H; };
  const draw = () => { const g = canvas.getContext("2d"), s = side(); g.fillStyle = "#fff"; g.fillRect(0, 0, canvas.width, canvas.height); g.drawImage(img, cx * W - s / 2, cy * H - s / 2, s, s, 0, 0, canvas.width, canvas.height); };
  const box = h("div", { class: "crop", role: "img", "aria-label": "Drag to reposition the picture" }, canvas, h("div", { class: "mask" }));
  let drag = null;
  box.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY }; box.setPointerCapture(e.pointerId); box.style.cursor = "grabbing"; });
  box.addEventListener("pointermove", (e) => { if (!drag) return; const k = side() / box.clientWidth; cx -= ((e.clientX - drag.x) * k) / W; cy -= ((e.clientY - drag.y) * k) / H; drag = { x: e.clientX, y: e.clientY }; clampC(); draw(); });
  const up = () => { drag = null; box.style.cursor = "grab"; }; box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up);
  box.addEventListener("wheel", (e) => { e.preventDefault(); zoom.value = Math.min(4, Math.max(1, z - e.deltaY * 0.002)); zoom.dispatchEvent(new Event("input")); }, { passive: false });
  zoom.addEventListener("input", () => { z = +zoom.value; clampC(); draw(); });
  box.tabIndex = 0; box.addEventListener("keydown", (e) => { const k = side() * 0.03 / W; if (e.key === "ArrowLeft") cx -= k; else if (e.key === "ArrowRight") cx += k; else if (e.key === "ArrowUp") cy -= side() * 0.03 / H; else if (e.key === "ArrowDown") cy += side() * 0.03 / H; else return; e.preventDefault(); clampC(); draw(); });
  const m = modal({ title: upload ? "Crop your picture" : "Adjust crop", onClose: () => URL.revokeObjectURL(url), body: [h("div", { class: "muted small center", style: { marginBottom: "10px" } }, "Drag to reposition, zoom to fit. Your original is kept untouched."), box, h("div", { class: "field", style: { marginTop: "14px" } }, h("label", null, "Zoom"), zoom), err],
    actions: [{ label: "Cancel" }, { label: "Save picture", primary: true, keepOpen: true, onClick: async (close) => {
      const s = side(), c = { x: (cx * W - s / 2) / W, y: (cy * H - s / 2) / H, w: s / W, h: s / H }, q = [c.x, c.y, c.w, c.h].map((n) => Math.max(0, Math.min(1, n)).toFixed(5)).join(",");
      try {
        if (upload) await api("POST", `/profile/avatar?crop=${q}`, blob, { raw: true, headers: { "content-type": blob.type || "image/png" } });
        else await put("/profile/avatar/crop", { x: +q.split(",")[0], y: +q.split(",")[1], w: +q.split(",")[2], h: +q.split(",")[3] });
        close(); toast("Picture updated"); await done?.();
      } catch (e) { err.textContent = errMsg(e) + " Your current picture was kept."; }
    } }] });
  img.onload = () => { W = img.naturalWidth; H = img.naturalHeight; if (initial) { z = Math.max(1, Math.min(4, Math.min(W, H) / (initial.w * W))); zoom.value = z; cx = initial.x + initial.w / 2; cy = initial.y + initial.h / 2; } clampC(); draw(); };
  img.onerror = () => { err.textContent = "That file couldn't be read as an image."; }; img.src = url;
}
