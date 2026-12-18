// API client: CSRF header, JSON errors, SSE for chat. The session cookie is httpOnly, so JS never sees it.
export const state = { user: null, csrf: "", settings: null, profile: null, caps: null, lockStatus: null };
export class ApiError extends Error { constructor(status, message, data) { super(message); this.status = status; this.data = data || {}; } }
const listeners = new Set();
export const onAuthLost = (fn) => listeners.add(fn);

export async function api(method, path, body, { raw, signal, headers } = {}) {
  const h = { ...(headers || {}) };
  if (state.csrf && method !== "GET") h["x-csrf-token"] = state.csrf;
  if (body !== undefined && !raw) { h["content-type"] = "application/json"; body = JSON.stringify(body); }
  let r;
  try { r = await fetch("/api" + path, { method, headers: h, body, signal, credentials: "same-origin" }); }
  catch (e) { if (e.name === "AbortError") throw e; throw new ApiError(0, "Can't reach the server. Check your connection and try again."); }
  const ct = r.headers.get("content-type") || "";
  const data = ct.includes("json") ? await r.json().catch(() => ({})) : null;
  if (!r.ok) {
    if (r.status === 401 && state.user && !path.startsWith("/auth/")) { listeners.forEach((f) => f()); }
    throw new ApiError(r.status, data?.error || `Request failed (${r.status})`, data);
  }
  return data ?? r;
}
export const get = (p, o) => api("GET", p, undefined, o); export const post = (p, b, o) => api("POST", p, b ?? {}, o);
export const put = (p, b, o) => api("PUT", p, b ?? {}, o); export const patch = (p, b, o) => api("PATCH", p, b ?? {}, o); export const del = (p, b, o) => api("DELETE", p, b ?? {}, o);

// POST /api/chat → Server-Sent Events. Calls handlers[event](data) as they arrive.
export async function streamChat(body, handlers, signal) {
  const r = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-csrf-token": state.csrf }, body: JSON.stringify(body), signal, credentials: "same-origin" });
  if (!(r.headers.get("content-type") || "").includes("event-stream")) { const d = await r.json().catch(() => ({})); throw new ApiError(r.status, d.error || "Couldn't send that message.", d); }
  const reader = r.body.getReader(), dec = new TextDecoder(); let buf = "";
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i; while ((i = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, i); buf = buf.slice(i + 2);
      const ev = /^event: (.*)$/m.exec(block)?.[1], d = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).replace(/^ /, "")).join("\n");
      if (ev && d) { try { handlers[ev]?.(JSON.parse(d)); } catch (e) { console.error("SSE handler", ev, e); } }
    }
  }
}
export const errMsg = (e) => (e instanceof ApiError ? e.message : e?.message || "Something went wrong.");
