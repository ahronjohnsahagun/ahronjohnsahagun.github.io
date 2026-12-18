// Public viewer for a shared conversation. Read-only; shows only what the owner chose to share.
import { h, mount, bytes, fmtDate } from "./util.js";
import { loadMd, renderMd, enhance } from "./md.js";

const root = document.getElementById("root");
const token = decodeURIComponent(location.pathname.split("/").filter(Boolean)[1] || "");
const shell = (...kids) => h("main", { style: { maxWidth: "760px", margin: "0 auto", padding: "24px 20px 80px" } },
  h("header", { class: "row", style: { gap: "10px", marginBottom: "22px" } }, h("img", { src: "/img/ry.jpg", alt: "", width: 36, height: 36, style: { borderRadius: "50%" } }), h("strong", { style: { fontFamily: "var(--font-display)" } }, "RY"), h("span", { class: "muted small" }, "Shared conversation")), ...kids,
  h("footer", { class: "hint", style: { marginTop: "30px", textAlign: "center" } }, "This is a read-only copy shared by its owner. RY is an AI and can make mistakes."));
const notice = (title, text, extra) => mount(root, shell(h("div", { class: "empty" }, h("h3", null, title), h("p", null, text), extra)));

try {
  const r = await fetch(`/api/shared/${encodeURIComponent(token)}`, { credentials: "same-origin", headers: { accept: "application/json" } });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) notice("Sign in to view this", j.error || "This conversation was shared with specific people.", h("a", { class: "btn primary", href: "/" }, "Sign in to RY"));
  else if (r.status === 403) notice("You don't have access", j.error || "This conversation wasn't shared with your account.", h("a", { class: "btn", href: "/" }, "Go to RY"));
  else if (r.status === 423) notice("Temporarily unavailable", j.error || "The owner has locked this conversation.");
  else if (!r.ok) notice("Link not available", j.error || "This link isn't available. It may have been revoked or expired.");
  else {
    await loadMd().catch(() => {});
    document.title = `${j.title || "Shared conversation"} — RY`;
    const msgs = j.messages.map((m) => {
      const body = h("div", { class: "prose" }); body.innerHTML = renderMd(m.content, { final: true });   // sanitized by DOMPurify inside renderMd
      enhance(body);
      return m.role === "user" ? h("div", { class: "msg user", style: { margin: "14px 0" } }, h("div", { class: "bubble" }, body)) : h("div", { class: "msg", style: { margin: "14px 0", display: "flex", gap: "12px" } }, h("img", { src: "/img/ry.jpg", alt: "RY", width: 32, height: 32, style: { borderRadius: "50%", flex: "none" } }), h("div", { class: "grow", style: { minWidth: 0 } }, body));
    });
    mount(root, shell(h("h1", { style: { fontSize: "1.5rem", marginBottom: "4px" } }, j.title || "Untitled conversation"), h("p", { class: "muted small" }, `Shared ${fmtDate(j.sharedAt, { dateStyle: "medium" })}${j.expiresAt ? ` · link expires ${fmtDate(j.expiresAt, { dateStyle: "medium" })}` : ""}`),
      msgs.length ? msgs : h("div", { class: "empty" }, h("p", null, "No messages were shared.")),
      j.files?.length > 0 && h("section", { style: { marginTop: "24px" } }, h("h2", { style: { fontSize: "1.05rem", marginBottom: "8px" } }, "Shared files"), j.files.map((f) => h("div", { class: "list-row" }, h("div", { class: "grow" }, f.name, h("span", { class: "muted small" }, ` · ${bytes(f.size)}`)), h("a", { class: "btn sm", href: `/api/shared/${encodeURIComponent(token)}/files/${f.id}`, download: "" }, "Download"))))));
  }
} catch { notice("Couldn't load this page", "Check your connection and try again.", h("button", { class: "btn", onclick: () => location.reload() }, "Retry")); }
