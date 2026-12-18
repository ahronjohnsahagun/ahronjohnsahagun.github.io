// Resumable chunked uploader with per-file progress, cancel, retry and background-processing status.
// Limits come from the server and are shown BEFORE anything is picked. Nothing is dropped silently.
import { h, icon, bytes, toast } from "./util.js";
import { get, post, del, state, errMsg, ApiError } from "./api.js";

let limits;
export const loadLimits = async (force) => (limits = !force && limits ? limits : await get("/files/limits"));
const extOf = (n) => { n = n.toLowerCase(); for (const c of ["tar.gz", "tar.bz2", "tar.xz"]) if (n.endsWith("." + c)) return c; const i = n.lastIndexOf("."); return i > 0 ? n.slice(i + 1) : ""; };
export const kindOf = (name) => { const e = extOf(name); for (const [k, l] of Object.entries(limits?.extensions || {})) if (l.includes(e)) return k; return null; };
export function limitsSummary() {
  if (!limits) return "";
  const m = limits.perKindMb, mb = (v) => (v >= 1024 ? v / 1024 + " GB" : v + " MB");
  return `Max per file: images ${mb(m.image)}, documents/spreadsheets/slides ${mb(m.document)}, code ${mb(m.code)}, audio ${mb(m.audio)}, video & archives ${mb(m.video)} · up to ${limits.maxFilesPerMessage} files per message · ${bytes(limits.quotaBytes)} storage`;
}

export class Uploader {
  constructor({ getConversationId, onChange }) { this.items = []; this.getConversationId = getConversationId; this.onChange = onChange; }
  emit() { this.onChange?.(this.items); }
  get busy() { return this.items.some((i) => ["uploading", "queued", "processing"].includes(i.state)); }
  get fileIds() { return this.items.filter((i) => i.fileId && !["failed", "unsupported", "canceled"].includes(i.state)).map((i) => i.fileId); }
  clear() { this.items.forEach((i) => i.poll && clearTimeout(i.poll)); this.items = []; this.emit(); }

  async add(fileList) {
    await loadLimits();
    const files = [...fileList]; let added = 0;
    for (const f of files) {
      if (this.items.length >= limits.maxFilesPerMessage) { toast(`You can attach up to ${limits.maxFilesPerMessage} files per message. “${f.name}” wasn't added.`, { error: true }); break; }
      const kind = kindOf(f.name), item = { id: crypto.randomUUID(), file: f, name: f.name || "pasted-file", size: f.size, kind, state: "queued", progress: 0, note: "", fileId: null, uploadId: null, ctl: null };
      if (!kind) { Object.assign(item, { state: "failed", error: `“${f.name}” isn't a supported file type.`, final: true }); }
      else if (f.size === 0) Object.assign(item, { state: "failed", error: "This file is empty.", final: true });
      else if (f.size > limits.perKindMb[kind] * 1048576) Object.assign(item, { state: "failed", error: `Too large: ${bytes(f.size)} (limit for ${kind} files is ${limits.perKindMb[kind] >= 1024 ? limits.perKindMb[kind] / 1024 + " GB" : limits.perKindMb[kind] + " MB"}).`, final: true });
      this.items.push(item); added++; this.emit();
      if (!item.final) this.run(item);
    }
    return added;
  }
  async run(item) {
    item.error = ""; item.state = "uploading"; item.ctl = new AbortController(); this.emit();
    try {
      if (!item.uploadId) { const conversationId = await this.getConversationId?.(); const r = await post("/files/uploads", { name: item.name, size: item.size, mime: item.file.type || undefined, conversationId }); item.uploadId = r.id; item.chunk = r.chunkBytes || limits.chunkBytes; item.received = r.received || 0; }
      else item.received = (await get(`/files/uploads/${item.uploadId}`)).received;
      let fails = 0;
      while (item.received < item.size) {
        const end = Math.min(item.size, item.received + (item.chunk || limits.chunkBytes));
        try { const r = await this.putChunk(item, item.file.slice(item.received, end), item.received); item.received = r.received; fails = 0; }
        catch (e) {
          if (e.name === "AbortError" || item.state === "canceled") throw e;
          if (e instanceof ApiError && e.status === 409 && e.data?.received != null) { item.received = e.data.received; continue; }   // server tells us where to resume
          if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) throw e;
          if (++fails > 4) throw new ApiError(0, "The connection kept dropping. Tap Retry to resume where it stopped.");
          await new Promise((r) => setTimeout(r, 800 * fails)); try { item.received = (await get(`/files/uploads/${item.uploadId}`)).received; } catch {}
        }
        item.progress = item.received / item.size; this.emit();
      }
      const done = await post(`/files/uploads/${item.uploadId}/complete`);
      item.fileId = done.file.id; item.progress = 1; this.applyStatus(item, done.file); this.emit(); this.watch(item);
    } catch (e) {
      if (item.state === "canceled") return;
      item.state = "failed"; item.error = e.name === "AbortError" ? "Cancelled." : errMsg(e); item.retryable = !(e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429 && e.status !== 408); if (e instanceof ApiError && e.status === 413) item.retryable = false; this.emit();
    }
  }
  putChunk(item, blob, offset) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest(); x.open("PUT", `/api/files/uploads/${item.uploadId}?offset=${offset}`); x.setRequestHeader("content-type", "application/octet-stream"); x.setRequestHeader("x-csrf-token", state.csrf); x.responseType = "json";
      x.upload.onprogress = (e) => { item.progress = (offset + e.loaded) / item.size; this.emit(); };
      x.onload = () => (x.status >= 200 && x.status < 300 ? resolve(x.response) : reject(new ApiError(x.status, x.response?.error || `Upload failed (${x.status})`, x.response)));
      x.onerror = () => reject(new ApiError(0, "Network error")); x.onabort = () => reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      item.ctl.signal.addEventListener("abort", () => x.abort(), { once: true }); x.send(blob);
    });
  }
  applyStatus(item, f) {
    item.status = f.status; item.note = f.note || ""; item.coverage = f.coverage; item.stateLabel = f.state;
    item.state = f.status === "ready" ? "ready" : f.status === "failed" ? "failed" : f.status === "unsupported" ? "unsupported" : f.status === "needs_password" ? "needs_password" : f.status === "queued" ? "queued" : "processing";
    if (item.state === "failed") { item.error = f.note || "Processing failed."; item.retryable = true; }
  }
  watch(item, delay = 1200) {
    if (!["queued", "processing"].includes(item.state)) return;
    item.poll = setTimeout(async () => {
      try { this.applyStatus(item, await get(`/files/${item.fileId}/status`)); this.emit(); } catch (e) { if (e instanceof ApiError && e.status === 404) { item.state = "failed"; item.error = "This file was removed."; this.emit(); return; } }
      this.watch(item, Math.min(delay * 1.3, 5000));
    }, delay);
  }
  async cancel(item) {
    item.state = "canceled"; item.ctl?.abort(); clearTimeout(item.poll);
    try { if (item.fileId) await post(`/files/${item.fileId}/cancel`); else if (item.uploadId) await del(`/files/uploads/${item.uploadId}`); } catch {}
    this.items = this.items.filter((i) => i !== item); this.emit();
  }
  async retry(item) { if (item.fileId) { try { const r = await post(`/files/${item.fileId}/retry`); this.applyStatus(item, r.file); this.emit(); this.watch(item); } catch (e) { toast(errMsg(e), { error: true }); } } else this.run(item); }
  async remove(item) { clearTimeout(item.poll); if (item.fileId && !["ready"].includes(item.state)) { try { await post(`/files/${item.fileId}/cancel`); } catch {} } else if (item.uploadId && !item.fileId) { try { await del(`/files/uploads/${item.uploadId}`); } catch {} } this.items = this.items.filter((i) => i !== item); this.emit(); }
  async sendPassword(item, password) { try { const r = await post(`/files/${item.fileId}/password`, { password }); this.applyStatus(item, r.file); this.emit(); this.watch(item); } catch (e) { toast(errMsg(e), { error: true }); } }
}

const LABEL = { queued: "Queued", uploading: "Uploading", processing: "Processing", ready: "Completed", failed: "Failed", needs_password: "Needs password", unsupported: "Can't be read" };
export function attachChip(u, item) {
  const th = item.kind === "image" && item.file ? h("img", { class: "th", alt: "", src: URL.createObjectURL(item.file), onload: (e) => URL.revokeObjectURL(e.target.src) }) : h("span", { class: "avatar", style: { width: "38px", height: "38px", borderRadius: "10px" } }, icon(item.kind === "archive" ? "archive" : "file"));
  const pw = item.state === "needs_password" && h("form", { class: "row", style: { marginTop: "6px", gap: "6px" }, onsubmit: (e) => { e.preventDefault(); u.sendPassword(item, e.target.pw.value); } }, h("input", { class: "input", name: "pw", type: "password", placeholder: "Archive password", "aria-label": `Password for ${item.name}`, style: { minHeight: "30px", padding: "4px 10px" }, autocomplete: "off" }), h("button", { class: "btn sm primary", type: "submit" }, "Open"));
  const status = item.state === "uploading" ? `Uploading ${Math.round(item.progress * 100)}% · ${bytes(item.size)}` : item.state === "ready" ? `${bytes(item.size)} · Completed${item.coverage != null && item.coverage < 0.999 ? ` · ${Math.round(item.coverage * 100)}% read` : ""}` : item.error || (item.state === "unsupported" ? item.note || "Can't be read" : `${LABEL[item.state] || item.state}${item.state === "processing" || item.state === "queued" ? "…" : ""}`);
  return h("div", { class: "attach" + (["failed", "unsupported"].includes(item.state) ? " fail" : ""), role: "group", "aria-label": `${item.name}: ${LABEL[item.state]}` },
    th, h("div", { class: "grow" }, h("div", { class: "nm", title: item.name }, item.name), h("div", { class: "st", title: item.note || status }, status),
      item.state === "uploading" && h("div", { class: "progress", role: "progressbar", "aria-valuenow": Math.round(item.progress * 100), "aria-valuemin": 0, "aria-valuemax": 100 }, h("i", { style: { width: item.progress * 100 + "%" } })), pw,
      item.state === "ready" && item.note && h("div", { class: "tiny muted", title: item.note }, item.note.slice(0, 80))),
    (item.state === "failed" && item.retryable !== false && !item.final) && h("button", { class: "btn ghost icon sm", "aria-label": `Retry ${item.name}`, onclick: () => u.retry(item) }, icon("refresh")),
    ["uploading", "queued", "processing"].includes(item.state) ? h("button", { class: "btn ghost icon sm", "aria-label": `Cancel ${item.name}`, onclick: () => u.cancel(item) }, icon("x")) : h("button", { class: "btn ghost icon sm", "aria-label": `Remove ${item.name}`, onclick: () => u.remove(item) }, icon("x")));
}
