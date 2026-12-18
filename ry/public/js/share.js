// Share dialog (with exact preview) and share-link management.
import { h, icon, modal, toast, mount, copyText, fmtDate, confirmDialog, localInputValue } from "./util.js";
import { get, post, patch, del, errMsg } from "./api.js";
import { renderMd } from "./md.js";

export async function openShare(c, after) {
  let msgs, files = [];
  try { msgs = (await get(`/conversations/${c.id}/messages?limit=200`)).messages.filter((m) => (m.role === "user" || m.role === "assistant") && m.content); files = (await get(`/files?conversationId=${c.id}&limit=100`)).files; }
  catch (e) { return toast(errMsg(e), { error: true }); }
  if (!msgs.length) return toast("There's nothing to share yet — send a message first.");
  const st = { scope: "all", picked: new Set(msgs.map((m) => m.id)), access: "anyone", emails: "", expiry: "7d", withFiles: false, pickedFiles: new Set() };
  const body = h("div"), err = h("div", { class: "error-text", role: "alert" });
  const expiryMs = () => ({ never: null, "1d": 864e5, "7d": 7 * 864e5, "30d": 30 * 864e5 }[st.expiry] ?? null);
  const payload = () => ({ conversationId: c.id, scope: st.scope, messageIds: [...st.picked], access: st.access, allowedEmails: st.emails.split(/[\s,;]+/).filter(Boolean), expiresAt: expiryMs() ? Date.now() + expiryMs() : undefined, includeFiles: st.withFiles, fileIds: [...st.pickedFiles] });
  let dlg;
  const draw = () => mount(body,
    h("p", { class: "muted small" }, "Create a read-only link to a copy of this conversation. Your name, email, profile, memory, hidden instructions and other conversations are never included."),
    h("div", { class: "field" }, h("span", { class: "label" }, "What to share"), h("div", { class: "seg", role: "group" }, [["all", "Whole conversation"], ["selected", "Selected messages"]].map(([v, l]) => h("button", { type: "button", "aria-pressed": st.scope === v, onclick: () => { st.scope = v; draw(); } }, l)))),
    st.scope === "selected" && h("div", { style: { maxHeight: "200px", overflow: "auto", border: "1px solid var(--border)", borderRadius: "12px", padding: "8px 12px", marginBottom: "14px" } }, msgs.map((m) => h("label", { class: "check", style: { padding: "4px 0" } }, h("input", { type: "checkbox", checked: st.picked.has(m.id), onchange: (e) => { e.target.checked ? st.picked.add(m.id) : st.picked.delete(m.id); } }), h("span", null, h("b", null, m.role === "user" ? "You: " : "RY: "), m.content.slice(0, 110) + (m.content.length > 110 ? "…" : ""))))),
    h("div", { class: "field" }, h("span", { class: "label" }, "Who can open it"), h("div", { class: "seg", role: "group" }, [["anyone", "Anyone with the link"], ["restricted", "Only specific people"]].map(([v, l]) => h("button", { type: "button", "aria-pressed": st.access === v, onclick: () => { st.access = v; draw(); } }, l)))),
    st.access === "restricted" && h("div", { class: "field" }, h("label", { for: "sh-emails" }, "Email addresses (they must sign in to RY with that email)"), h("textarea", { class: "input", id: "sh-emails", rows: 2, placeholder: "name@example.com, other@example.com", oninput: (e) => (st.emails = e.target.value) }, st.emails)),
    h("div", { class: "field" }, h("label", { for: "sh-exp" }, "Link expires"), h("select", { class: "input", id: "sh-exp", onchange: (e) => (st.expiry = e.target.value) }, [["1d", "In 1 day"], ["7d", "In 7 days"], ["30d", "In 30 days"], ["never", "Never (until I revoke it)"]].map(([v, l]) => h("option", { value: v, selected: st.expiry === v }, l)))),
    files.length > 0 && h("div", { class: "field" }, h("label", { class: "check" }, h("input", { type: "checkbox", checked: st.withFiles, onchange: (e) => { st.withFiles = e.target.checked; if (st.withFiles && !st.pickedFiles.size) files.forEach((f) => st.pickedFiles.add(f.id)); draw(); } }), h("span", null, "Include attached files ", h("span", { class: "hint" }, "(off by default — files are only shared if you choose them)"))),
      st.withFiles && files.map((f) => h("label", { class: "check", style: { paddingLeft: "28px" } }, h("input", { type: "checkbox", checked: st.pickedFiles.has(f.id), onchange: (e) => { e.target.checked ? st.pickedFiles.add(f.id) : st.pickedFiles.delete(f.id); } }), h("span", null, f.name)))),
    err);
  draw();
  dlg = modal({ title: "Share conversation", body, wide: false, actions: [{ label: "Cancel" }, { label: "Preview & create link…", primary: true, keepOpen: true, onClick: async () => {
    err.textContent = "";
    try { const pv = await post("/shares/preview", payload()); dlg.close(); previewDialog(c, pv, payload(), after); } catch (e) { err.textContent = errMsg(e); } } }] });
}

function previewDialog(c, pv, payload, after) {
  const box = h("div", { class: "card", style: { maxHeight: "280px", overflow: "auto", background: "var(--bg)" } }, pv.messages.map((m) => h("div", { style: { marginBottom: "10px" } }, h("div", { class: "tiny muted" }, m.role === "user" ? "Visitor sees: question" : "Visitor sees: answer"), h("div", { class: "prose", html: renderMd(m.content) }))));
  modal({ title: "Preview what will be shared", wide: true, body: [h("div", { class: "notice info" }, icon("info"), h("div", null, h("b", null, "Audience: "), pv.audience, pv.expiresAt ? ` Expires ${fmtDate(pv.expiresAt)}.` : " No expiry.")), h("div", { style: { height: "10px" } }), box,
    h("p", { class: "small muted", style: { marginTop: "12px" } }, "Not included: ", pv.excluded.join(" · "), pv.filesIncluded ? ` · ${pv.filesIncluded} file(s) you chose are included.` : "")],
    actions: [{ label: "Back", onClick: () => openShare(c, after) }, { label: "Create link", primary: true, keepOpen: true, onClick: async (close) => {
      try { const r = await post("/shares", { ...payload, confirm: true }); close(); linkDialog(r.share); after?.(); } catch (e) { toast(errMsg(e), { error: true }); } } }] });
}
export function linkDialog(s) {
  const input = h("input", { class: "input mono", readonly: true, value: s.url, "aria-label": "Share link", onfocus: (e) => e.target.select() });
  modal({ title: "Your share link", body: [h("p", { class: "muted small" }, s.access === "anyone" ? "Anyone with this link can read the shared copy. Revoke it any time in Settings → Sharing." : `Only ${s.allowedEmails.join(", ")} can open it, after signing in.`), h("div", { class: "row" }, input, h("button", { class: "btn primary", onclick: async () => { toast((await copyText(s.url)) ? "Link copied" : "Press Ctrl/Cmd+C to copy", {}); } }, icon("copy"), "Copy"))], actions: [{ label: "Done", primary: true }] });
  input.select();
}

// ---- management list (Settings → Sharing) ----
export async function renderShareManager(container) {
  const load = async () => {
    let r; try { r = await get("/shares"); } catch (e) { return mount(container, h("div", { class: "notice bad" }, errMsg(e))); }
    const live = r.shares.filter((s) => s.active), old = r.shares.filter((s) => !s.active);
    const row = (s) => h("div", { class: "list-row", style: { flexWrap: "wrap" } },
      h("div", { class: "grow" }, h("div", { style: { fontWeight: 600 } }, s.title || "Untitled"), h("div", { class: "tiny muted" }, `${s.scope === "all" ? "Whole conversation" : `${s.messageCount} selected messages`} · ${s.access === "anyone" ? "Anyone with link" : "Restricted: " + s.allowedEmails.join(", ")} · ${s.expiresAt ? (s.active ? "expires " : "expired ") + fmtDate(s.expiresAt) : "no expiry"} · ${s.views} view${s.views === 1 ? "" : "s"}`), s.locked && h("span", { class: "chip warn" }, icon("lock"), "Conversation locked — link is paused")),
      s.active && [h("button", { class: "btn sm", onclick: async () => toast((await copyText(s.url)) ? "Link copied" : "Copy failed") }, icon("copy"), "Copy"), h("button", { class: "btn sm", onclick: () => editShare(s, load) }, "Edit"), h("button", { class: "btn sm danger", onclick: async () => { if (await confirmDialog({ title: "Revoke this link?", message: "People with the link will immediately lose access.", confirmLabel: "Revoke", danger: true })) { await del(`/shares/${s.id}`); toast("Link revoked"); load(); } } }, "Revoke")],
      !s.active && h("span", { class: "chip plain" }, s.revoked ? "Revoked" : "Expired"));
    mount(container, h("div", { class: "row", style: { justifyContent: "space-between", marginBottom: "12px" } }, h("p", { class: "muted small", style: { margin: 0 } }, "Links you've created. Revoking takes effect immediately."), live.length > 0 && h("button", { class: "btn sm danger", onclick: async () => { if (await confirmDialog({ title: "Revoke all share links?", message: `${live.length} active link(s) will stop working immediately.`, confirmLabel: "Revoke all", danger: true })) { const x = await post("/shares/revoke-all"); toast(`${x.revoked} link(s) revoked`); load(); } } }, "Revoke all")),
      live.length ? live.map(row) : h("div", { class: "empty" }, h("h3", null, "No active share links"), h("p", null, "Use ⋯ → Share on any conversation to create one.")), old.length > 0 && [h("h3", { style: { margin: "22px 0 8px" } }, "Past links"), old.slice(0, 20).map(row)]);
  };
  await load();
}
function editShare(s, after) {
  let access = s.access, emails = s.allowedEmails.join(", "), exp = s.expiresAt ? "keep" : "never"; const err = h("div", { class: "error-text", role: "alert" }), body = h("div");
  const draw = () => mount(body, h("div", { class: "seg", style: { marginBottom: "12px" } }, [["anyone", "Anyone with link"], ["restricted", "Specific people"]].map(([v, l]) => h("button", { type: "button", "aria-pressed": access === v, onclick: () => { access = v; draw(); } }, l))), access === "restricted" && h("div", { class: "field" }, h("label", { for: "ed-em" }, "Allowed emails"), h("textarea", { class: "input", id: "ed-em", rows: 2, oninput: (e) => (emails = e.target.value) }, emails)),
    h("div", { class: "field" }, h("label", { for: "ed-exp" }, "Expiry"), h("select", { class: "input", id: "ed-exp", onchange: (e) => (exp = e.target.value) }, [s.expiresAt && ["keep", "Keep: " + fmtDate(s.expiresAt)], ["1d", "In 1 day"], ["7d", "In 7 days"], ["30d", "In 30 days"], ["never", "Never"]].filter(Boolean).map(([v, l]) => h("option", { value: v, selected: v === exp }, l)))), err);
  draw();
  modal({ title: "Edit share link", body, actions: [{ label: "Cancel" }, { label: "Save", primary: true, keepOpen: true, onClick: async (close) => {
    const b = { access, ...(access === "restricted" ? { allowedEmails: emails.split(/[\s,;]+/).filter(Boolean) } : {}) }; if (exp !== "keep") b.expiresAt = exp === "never" ? null : Date.now() + { "1d": 864e5, "7d": 7 * 864e5, "30d": 30 * 864e5 }[exp];
    try { await patch(`/shares/${s.id}`, b); close(); toast("Saved"); after(); } catch (e) { err.textContent = errMsg(e); } } }] });
}
