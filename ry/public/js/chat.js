// Chat view: streaming conversation, composer with attachments, agent mode, confirmations, artifacts.
import { h, icon, mount, toast, showMenu, bytes, fmtDate, modal, confirmDialog, copyText, debounce, liveAnnounce, $ } from "./util.js";
import { get, post, patch, del, state, streamChat, errMsg, ApiError } from "./api.js";
import { renderMd, enhance, renderChart, renderMermaid, loadMd } from "./md.js";
import { Uploader, attachChip, loadLimits, limitsSummary } from "./uploads.js";
import { lockScreen } from "./locks.js";
import { openConvMenu, userAvatar } from "./sidebar.js";
import { bus } from "./bus.js";

const RYAV = () => h("img", { class: "avatar", src: "/img/ry.jpg", alt: "RY", width: 34, height: 34 });
const coarse = matchMedia("(pointer: coarse)").matches;
const fileCache = new Map();
const fileInfo = (id) => { if (!fileCache.has(id)) fileCache.set(id, get(`/files/${id}`).then((r) => r.file).catch(() => null)); return fileCache.get(id); };

export async function render(container, { id }, ctx) {
  await loadMd();
  let conv = null, messages = [], hasMore = false, streaming = false, ctl = null, mode = "chat", stick = true, lastContextNote = "", locked = false, disposed = false;
  const uploader = new Uploader({ getConversationId: ensureConversation, onChange: drawAttach });
  const list = h("div", { class: "msgs-inner", "aria-live": "off" }), scroller = h("div", { class: "messages", role: "log", "aria-label": "Conversation", tabindex: 0 }, list);
  const jump = h("button", { class: "btn sm jump hidden", onclick: () => { stick = true; toBottom(true); } }, icon("down"), "Latest");
  const attachBox = h("div", { class: "attach-list hidden" });
  const ta = h("textarea", { rows: 1, placeholder: "Message RY…", "aria-label": "Message RY", maxlength: 4_000_000, oninput: () => { fit(); sendBtn.disabled = !canSend(); count(); }, onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey && !coarse && !e.isComposing) { e.preventDefault(); submit(); } } });
  const countEl = h("div", { class: "tiny muted hidden", style: { padding: "0 8px" }, role: "status" });
  const fileInput = h("input", { type: "file", multiple: true, class: "hidden", onchange: (e) => { uploader.add(e.target.files); e.target.value = ""; } });
  const sendBtn = h("button", { class: "btn primary icon", "aria-label": "Send message", disabled: true, onclick: () => (streaming ? stop() : submit()) }, icon("send"));
  const modeBtn = h("button", { class: "btn sm ghost", "aria-pressed": "false", title: "Agent mode lets RY take multi-step actions (like scheduling) — it still asks before anything consequential.", onclick: () => { mode = mode === "chat" ? "agent" : "chat"; modeBtn.setAttribute("aria-pressed", mode === "agent"); modeBtn.classList.toggle("primary", mode === "agent"); toast(mode === "agent" ? "Agent mode on — RY can take multi-step actions and will ask before consequential ones." : "Agent mode off"); } }, icon("sparkle"), "Agent");
  const plus = h("button", { class: "btn ghost icon", "aria-label": "Attach files", "aria-haspopup": "menu", "aria-expanded": "false", onclick: async () => { await loadLimits().catch(() => {}); showMenu(plus, [{ heading: "Attach" }, { label: "Upload files…", icon: "upload", onClick: () => fileInput.click() }, { label: "Create an image…", icon: "image", onClick: () => (location.hash = "#/images") }, { hr: true }, { heading: "Limits" }, { label: "Images, documents, sheets, slides, code, audio, video, archives", icon: "info", disabled: true }]); } }, icon("plus"));
  const micBtn = h("button", { class: "btn ghost icon", "aria-label": "Dictate with your voice", "aria-pressed": "false", onclick: async () => { const v = await import("./voice.js"); v.toggleDictation(ta, micBtn, () => { fit(); sendBtn.disabled = !canSend(); }); } }, icon("mic"));
  const note = h("div", { class: "limits-note", role: "status" });
  const composer = h("div", { class: "composer" }, attachBox, ta, countEl, h("div", { class: "composer-tools" }, plus, fileInput, modeBtn, h("div", { class: "grow" }), micBtn, sendBtn));
  const wrap = h("div", { class: "chat" }, scroller, jump, h("div", { class: "composer-wrap" }, composer, note));
  mount(container, wrap);
  setNote();

  function setNote(extra = "") { note.textContent = `RY is an AI and can make mistakes. ${extra || lastContextNote}`.trim(); }
  const fit = () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, innerHeight * 0.38) + "px"; };
  const canSend = () => !streaming ? (ta.value.trim().length > 0 || uploader.fileIds.length > 0) && !uploader.items.some((i) => ["uploading"].includes(i.state)) : true;
  function count() { const n = ta.value.length; countEl.classList.toggle("hidden", n < 20000); if (n >= 20000) countEl.textContent = `${n.toLocaleString()} characters — very long messages are read in sections; nothing is cut.`; }
  function drawAttach(items) { attachBox.classList.toggle("hidden", !items.length); mount(attachBox, items.map((i) => attachChip(uploader, i))); sendBtn.disabled = !canSend(); }
  const toBottom = (smooth) => { scroller.scrollTo({ top: scroller.scrollHeight, behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" }); };
  scroller.addEventListener("scroll", () => { stick = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80; jump.classList.toggle("hidden", stick); });
  const follow = () => { if (stick) toBottom(false); };

  // --- drag & drop / paste ---
  const over = (on) => (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) { e.preventDefault(); composer.classList.toggle("dragover", on); } };
  for (const t of [wrap]) { t.addEventListener("dragover", over(true)); t.addEventListener("dragleave", (e) => { if (!wrap.contains(e.relatedTarget)) composer.classList.remove("dragover"); }); t.addEventListener("drop", (e) => { if (e.dataTransfer?.files?.length) { e.preventDefault(); composer.classList.remove("dragover"); uploader.add(e.dataTransfer.files); } }); }
  ta.addEventListener("paste", (e) => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); uploader.add(fs.map((f, i) => (f.name && f.name !== "image.png" ? f : new File([f], `pasted-${Date.now()}-${i}.${(f.type.split("/")[1] || "bin").replace("jpeg", "jpg")}`, { type: f.type })))); } });

  // --- conversation lifecycle ---
  async function ensureConversation() { if (conv) return conv.id; const r = await post("/conversations", {}); conv = r.conversation; adoptId(conv.id); bus.emit("conversations:changed"); return conv.id; }
  function adoptId(cid) { if (disposed) return; history.replaceState(null, "", `#/c/${cid}`); bus.emit("route", location.hash); ctx.setTitle(conv?.title || "New chat"); headerActions(); }
  function headerActions() {
    if (!conv) return ctx.setActions();
    const dots = h("button", { class: "btn ghost icon", "aria-label": "Conversation options", "aria-haspopup": "menu", "aria-expanded": "false", onclick: () => openConvMenu(dots, conv, { onChange: reloadMeta, pinnedIndex: -1 }) }, icon("dots"));
    ctx.setActions(conv.locked && h("span", { class: "chip warn" }, icon("lock"), "Locked"), h("button", { class: "btn ghost sm", onclick: async () => (await import("./share.js")).openShare(conv, reloadMeta), disabled: conv.locked || messages.length === 0 }, icon("share"), h("span", { class: "hide-sm" }, "Share")), dots);
  }
  async function reloadMeta() { if (!conv) return; try { const r = await get(`/conversations/${conv.id}?limit=1`); conv = r.conversation; ctx.setTitle(conv.title); headerActions(); } catch (e) { if (e instanceof ApiError && e.status === 423) showLocked(); else if (e instanceof ApiError && e.status === 404) location.hash = "#/"; } }
  const offRename = bus.on("conversation:renamed", ({ id: rid, title }) => { if (conv?.id === rid) { conv.title = title; ctx.setTitle(title); } });

  function showLocked(c = conv) { locked = true; mount(container, lockScreen(c, () => render(container, { id }, ctx))); ctx.setTitle(c?.title || "Locked conversation"); ctx.setActions(); }
  async function load() {
    if (!id) return welcome();
    try { const r = await get(`/conversations/${id}?limit=60`); conv = r.conversation; messages = r.messages; hasMore = r.hasMore; }
    catch (e) { if (e instanceof ApiError && e.status === 423) { conv = e.data.conversation; return showLocked(conv); } if (e instanceof ApiError && e.status === 404) { mount(container, h("div", { class: "empty" }, h("h3", null, "Conversation not found"), h("p", null, "It may have been deleted."), h("a", { class: "btn primary", href: "#/" }, "Start a new chat"))); return "stop"; } toast(errMsg(e), { error: true }); return; }
    ctx.setTitle(conv.title); headerActions(); drawAll(); toBottom(false);
  }
  function welcome() {
    ctx.setTitle("New chat"); ctx.setActions();
    const name = state.profile?.preferredName;
    const sugg = [["Plan my day", "Look at my tasks and calendar and help me plan today.", null], ["Explain something", "Explain how compound interest works, with a small example.", null], ["Work with a file", null, "file"], ["Create an image", null, "img"]];
    mount(list, h("div", { class: "welcome" }, h("img", { src: "/img/ry.jpg", alt: "RY" }), h("h1", null, name ? `Hello, ${name}! I'm RY. How can I help you today?` : "Hello! I'm RY. How can I help you today?"),
      h("div", { class: "suggestions" }, sugg.map(([t, p, k]) => h("button", { class: "suggestion", onclick: () => { if (k === "file") fileInput.click(); else if (k === "img") location.hash = "#/images"; else { ta.value = p; fit(); sendBtn.disabled = false; ta.focus(); } } }, h("b", null, t), h("span", null, p || (k === "file" ? "Upload a PDF, spreadsheet, code or archive" : "Describe it — I'll generate it")))))));
    ta.focus();
  }
  function drawAll() {
    mount(list, hasMore && h("button", { class: "btn sm", style: { alignSelf: "center" }, id: "older", onclick: loadOlder }, "Load earlier messages"), messages.map((m, i) => msgEl(m, i === messages.length - 1)));
    enhance(list); if (!messages.length) welcome();
  }
  async function loadOlder() {
    const first = messages[0]; if (!first) return; const prevH = scroller.scrollHeight;
    try { const r = await get(`/conversations/${conv.id}/messages?before=${first.seq}&limit=60`); messages = [...r.messages, ...messages]; hasMore = r.hasMore; drawAll(); scroller.scrollTop = scroller.scrollHeight - prevH; } catch (e) { toast(errMsg(e), { error: true }); }
  }

  // --- message elements ---
  function actionBtn(label, ic, fn) { return h("button", { class: "btn ghost icon sm", "aria-label": label, title: label, onclick: fn }, icon(ic)); }
  function msgEl(m, isLast) {
    const el = h("article", { class: "msg " + m.role, "data-id": m.id, "aria-label": m.role === "user" ? "You" : "RY" });
    if (m.role === "user") {
      const body = h("div", { class: "body" }, m.content && h("div", { style: { whiteSpace: "pre-wrap", overflowWrap: "anywhere" } }, m.content), m.attachments?.length > 0 && h("div", { class: "attach-list", style: { padding: "8px 0 0" } }, m.attachments.map((fid) => stored(fid))));
      el.append(userAvatarSmall(), h("div", { class: "col", style: { gap: "2px", alignItems: "flex-end", minWidth: 0 } }, body, h("div", { class: "bubble-actions" }, actionBtn("Copy message", "copy", () => copyText(m.content).then(() => toast("Copied"))))));
    } else {
      const prose = h("div", { class: "prose", html: renderMd(m.content || "", { final: true }) });
      const extras = h("div", { class: "extras" });
      el.append(RYAV(), h("div", { class: "body grow" }, m.tools?.length > 0 && h("div", { class: "toolbar-chips" }, m.tools.filter((t) => !t.pending).map(toolChip)), prose, extras, m.error && h("div", { class: "notice bad" }, icon("alert"), m.error), m.incomplete && incompleteNote(m, "output_limit"), actions(m, isLast)));
      for (const c of m.confirm || []) extras.append(confirmCard(c));
      for (const a of m.artifacts || []) extras.append(artifactEl(a, true));
    }
    return el;
  }
  const userAvatarSmall = () => { const a = userAvatar(34); a.style.marginTop = "2px"; return a; };
  function stored(fid) { const chip = h("div", { class: "attach", style: { background: "rgba(255,255,255,.6)" } }, icon("file"), h("div", { class: "nm" }, "File…")); fileInfo(fid).then((f) => { mount(chip, icon(f?.kind === "archive" ? "archive" : "file"), h("div", { class: "grow" }, h("div", { class: "nm", title: f?.name }, f?.name || "File removed"), f && h("div", { class: "st" }, `${bytes(f.size)}${f.coverage != null && f.coverage < 0.999 ? ` · ${Math.round(f.coverage * 100)}% read` : ""}`))); }); return chip; }
  const toolChip = (t) => h("span", { class: "tool-chip " + (t.ok === false ? "bad" : "ok"), title: t.summary || t.name }, icon(t.ok === false ? "alert" : "check"), (t.summary || t.name).slice(0, 90));
  function actions(m, isLast) {
    const a = h("div", { class: "bubble-actions" }, actionBtn("Copy answer", "copy", () => copyText(m.content).then(() => toast("Copied"))), actionBtn("Read aloud", "volume", async (e) => (await import("./voice.js")).speak(m.content, e.currentTarget)));
    if (isLast) a.append(actionBtn("Regenerate answer", "refresh", () => regenerate()));
    return a;
  }
  function incompleteNote(m, reason) {
    return h("div", { class: "notice" }, icon("alert"), h("div", { class: "grow" }, reason === "stopped" ? "Stopped. This answer is incomplete." : "This answer hit the model's output limit and was cut off."), h("button", { class: "btn sm", onclick: (e) => { e.currentTarget.closest(".notice").remove(); continueLast(); } }, "Continue"));
  }
  function confirmCard(c) {
    const card = h("div", { class: "confirm-card", role: "group", "aria-label": "Approval needed" }), s = { status: c.status || "pending" };
    const draw = () => {
      card.classList.toggle("done", s.status !== "pending");
      mount(card, h("div", { class: "row", style: { alignItems: "flex-start" } }, icon(s.status === "pending" ? "flag" : s.status === "executed" || s.status === "confirmed" ? "check" : "x"), h("div", { class: "grow" }, h("b", null, s.status === "pending" ? "RY needs your approval" : s.status === "rejected" ? "Declined" : s.status === "expired" ? "Expired" : "Approved"), h("div", null, c.summary))),
        s.status === "pending" && h("div", { class: "row", style: { justifyContent: "flex-end", marginTop: "10px" } }, h("button", { class: "btn sm", onclick: () => decide("reject") }, "Decline"), h("button", { class: "btn sm primary", onclick: () => decide("confirm") }, "Confirm")));
    };
    async function decide(kind) {
      try { const r = await post(`/actions/${c.id}/${kind}`); s.status = kind === "reject" ? "rejected" : "executed"; draw(); if (kind === "confirm") { toast(r.summary || "Done"); await refreshMessages(); } } catch (e) { toast(errMsg(e), { error: true }); if (e instanceof ApiError && (e.status === 409 || e.status === 410)) { s.status = "expired"; draw(); } if (e instanceof ApiError && e.status === 423) showLocked(); }
    }
    draw(); return card;
  }
  async function refreshMessages() { if (!conv || disposed) return; try { const r = await get(`/conversations/${conv.id}?limit=60`); messages = r.messages; hasMore = r.hasMore; drawAll(); toBottom(false); } catch {} }
  function artifactEl(a, stored) {
    if (a.type === "chart") { const box = h("div", { class: "chart-box" }); renderChart(a, box); return box; }
    if (a.type === "diagram") { const box = h("div", { class: "diagram" }); renderMermaid(a.mermaid, box); return h("div", null, box, h("a", { class: "btn sm", href: `#/board/${a.id}` }, icon("board"), "Open in Whiteboard to edit")); }
    if (a.type === "document") return h("div", { class: "list-row" }, icon("doc"), h("div", { class: "grow" }, h("b", null, a.title), h("div", { class: "tiny muted" }, `${a.format.toUpperCase()} · ${bytes(a.size)} · validated`)), h("a", { class: "btn sm primary", href: a.url, download: "" }, icon("download"), "Download"));
    if (a.type === "image") return h("figure", { style: { margin: "8px 0" } }, h("img", { src: a.url, alt: a.prompt || "Generated image", style: { maxWidth: "min(100%, 480px)", borderRadius: "16px", display: "block" } }), h("div", { class: "row", style: { marginTop: "6px" } }, h("a", { class: "btn sm", href: a.url + "?download=1" }, icon("download"), "Download"), h("a", { class: "btn sm", href: "#/images" }, "Image Studio")));
    if (a.type === "memory_proposal") return memoryCard(a);
    return h("span");
  }
  function memoryCard(a) {
    const card = h("div", { class: "confirm-card" }), set = (t, body) => mount(card, h("div", { class: "row", style: { alignItems: "flex-start" } }, icon("sparkle"), h("div", { class: "grow" }, h("b", null, t), body)));
    const ask = () => set("Remember this?", [h("div", null, a.content), h("div", { class: "row", style: { justifyContent: "flex-end", marginTop: "10px" } }, h("button", { class: "btn sm", onclick: async () => { try { await del(`/memories/${a.id}`); set("Not saved", h("div", { class: "muted" }, "RY won't remember that.")); } catch { set("Not saved", ""); } } }, "Don't save"), h("button", { class: "btn sm primary", onclick: async () => { try { await post(`/memories/${a.id}/approve`); set("Saved to memory", h("div", null, a.content, h("div", { class: "tiny muted" }, "Manage in Settings → Memory."))); } catch (e) { toast(errMsg(e), { error: true }); } } }, "Save"))]);
    get("/memories").then((r) => { const m = r.memories.find((x) => x.id === a.id); if (!m) set("Not saved", ""); else if (m.status === "approved") set("Saved to memory", h("div", null, a.content)); else ask(); }).catch(ask);
    set("Memory suggestion", h("div", { class: "muted" }, "Checking…")); return card;
  }

  // --- sending ---
  async function submit(opts = {}) {
    if (streaming) return;
    const text = opts.text ?? ta.value.trim(), fileIds = opts.regenerate || opts.continue ? [] : uploader.fileIds;
    if (!opts.regenerate && !opts.continue && !text && !fileIds.length) return;
    if (uploader.busy && !opts.regenerate && !opts.continue) { if (uploader.items.some((i) => i.state === "uploading")) return toast("Wait for uploads to finish, or cancel them."); }
    try { if (!conv) await ensureConversation(); } catch (e) { return toast(errMsg(e), { error: true }); }
    const stillProcessing = uploader.items.filter((i) => ["queued", "processing"].includes(i.state));
    if (!opts.regenerate && !opts.continue) {
      const um = { id: "tmp-" + Date.now(), role: "user", content: text, attachments: fileIds };
      messages.push(um); if (messages.length === 1) mount(list); list.append(msgEl(um)); ta.value = ""; fit(); count(); uploader.clear(); stick = true; toBottom(false);
    }
    await runStream({ conversationId: conv.id, text, fileIds, mode, ...opts }, stillProcessing.length ? `Still reading ${stillProcessing.length} file(s) — RY will wait a moment for them.` : "");
  }
  let curAssistant = null;
  async function runStream(body, initialStatus = "", { append = false } = {}) {
    streaming = true; ctl = new AbortController(); sendBtn.replaceChildren(icon("stop")); sendBtn.setAttribute("aria-label", "Stop generating"); sendBtn.disabled = false; ta.disabled = false;
    let aEl, prose, extras, chips, statusEl, acc = "", renderPending = false, aborted = false, errored = null, incomplete = null;
    if (append && curAssistant) ({ aEl, prose, extras, chips } = curAssistant), acc = curAssistant.acc || "";
    else {
      chips = h("div", { class: "toolbar-chips" }); prose = h("div", { class: "prose" }); extras = h("div", { class: "extras" }); statusEl = h("div", { class: "muted small", role: "status" });
      aEl = h("article", { class: "msg assistant", "aria-label": "RY" }, RYAV(), h("div", { class: "body grow" }, chips, prose, extras, statusEl, h("div", { class: "typing", "aria-label": "RY is typing" }, h("i"), h("i"), h("i"))));
      list.append(aEl);
    }
    const typing = aEl.querySelector(".typing") || h("div"); const body0 = aEl.querySelector(".body");
    if (initialStatus) { statusEl = statusEl || h("div", { class: "muted small", role: "status" }); statusEl.textContent = initialStatus; body0.append(statusEl); }
    const paint = () => { renderPending = false; prose.innerHTML = renderMd(acc, { final: false }); enhance(prose); follow(); };
    const chipById = new Map();
    follow();
    try {
      await streamChat(body, {
        meta: (d) => { if (d.conversationId && !conv && !disposed) { conv = { id: d.conversationId }; adoptId(conv.id); } },
        status: (d) => { if (statusEl) statusEl.textContent = d.text; },
        notice: (d) => extras.append(h("div", { class: "notice info" }, icon("info"), d.text)),
        context: (d) => { lastContextNote = `Context ${Math.min(100, Math.round(d.usedTokens / d.budgetTokens * 100))}% full${d.summarized ? " · earlier messages summarized" : ""}.`; setNote(); },
        delta: (d) => { if (statusEl) statusEl.textContent = ""; acc += d.text; if (!renderPending) { renderPending = true; requestAnimationFrame(paint); } },
        tool: (d) => { let c = chipById.get(d.id); const label = d.status === "running" ? `Working: ${d.name.replace(/_/g, " ")}…` : d.summary || d.name; const nc = h("span", { class: "tool-chip " + (d.status === "error" ? "bad" : d.status === "done" ? "ok" : ""), title: label }, d.status === "running" ? h("span", { class: "spinner", style: { width: "12px", height: "12px", borderWidth: "2px" } }) : icon(d.status === "error" ? "alert" : "check"), label.slice(0, 90)); if (c) c.replaceWith(nc); else chips.append(nc); chipById.set(d.id, nc); },
        confirm: (d) => extras.append(confirmCard({ ...d, status: "pending" })),
        artifact: (d) => extras.append(artifactEl(d)),
        agent: (d) => { if (statusEl && d.status === "running") statusEl.textContent = "Agent mode: working through your request…"; },
        title: (d) => { if (conv && !disposed) { conv.title = d.title; ctx.setTitle(d.title); } bus.emit("conversations:changed"); },
        incomplete: (d) => (incomplete = d), error: (d) => (errored = d),
        done: () => {},
      }, ctl.signal);
    } catch (e) {
      if (e.name === "AbortError") aborted = true;
      else if (e instanceof ApiError && e.status === 423) { streaming = false; aEl.remove(); return showLocked(); }
      else errored = { message: errMsg(e) };
    }
    streaming = false; typing.remove(); statusEl?.remove(); sendBtn.replaceChildren(icon("send")); sendBtn.setAttribute("aria-label", "Send message"); sendBtn.disabled = !canSend(); ctl = null;
    prose.innerHTML = renderMd(acc, { final: true }); enhance(prose);
    if (errored) { const msg = errored.message || "Something went wrong."; extras.append(h("div", { class: "notice bad", role: "alert" }, icon("alert"), h("div", { class: "grow" }, msg, acc ? " The partial answer above was kept." : ""), errored.kind !== "config" && h("button", { class: "btn sm", onclick: () => { aEl.remove(); regenerateOrResend(body); } }, "Try again"))); }
    if (aborted && !incomplete) incomplete = { reason: "stopped" };
    if (incomplete) extras.append(incompleteNote(null, incomplete.reason === "stopped" ? "stopped" : "output_limit"));
    curAssistant = { aEl, prose, extras, chips, acc };
    liveAnnounce("RY finished replying");
    await refreshMessages();          // swap temp ids for stored messages (adds action buttons, real ids)
    bus.emit("conversations:changed"); ta.focus();
  }
  function regenerateOrResend(body) { if (body.regenerate || body.continue) runStream(body); else runStream({ ...body, regenerate: true }); }
  async function stop() { ctl?.abort(); try { if (conv) await post("/chat/stop", { conversationId: conv.id }); } catch {} }
  function regenerate() { if (streaming) return; const last = list.querySelector(".msg.assistant:last-of-type"); last?.remove(); curAssistant = null; runStream({ conversationId: conv.id, regenerate: true, mode }); }
  function continueLast() { if (streaming) return; curAssistant = null; runStream({ conversationId: conv.id, continue: true, mode }); }

  // model selector (only when the server offers more than one)
  get("/chat/status").then((s) => { if (disposed) return; if (!s.configured) { list.prepend(h("div", { class: "notice bad", style: { marginTop: "12px" } }, icon("alert"), h("div", null, h("b", null, "The AI model isn't connected on this server yet."), " The administrator needs to set the provider and API key (see README). You can still use the planner, files and other tools."))); }
    if (s.models?.length > 1) { const sel = h("select", { class: "input", "aria-label": "Model", style: { width: "auto", minHeight: "34px", padding: "4px 10px", fontSize: ".85rem" }, onchange: (e) => (selectedModel = e.target.value) }, s.models.map((m) => h("option", { value: m, selected: m === s.selected }, m))); let selectedModel = s.selected; composer.querySelector(".composer-tools .grow").before(sel); } }).catch(() => {});
  loadLimits().then(() => { note.title = limitsSummary(); }).catch(() => {});

  const res = await load();
  if (res === "stop") return () => offRename();
  if (locked) return () => offRename();
  if (!id) setTimeout(() => ta.focus(), 50);
  // Keep the sidebar title in sync and release resources when leaving.
  return () => { disposed = true; offRename(); uploader.items.forEach((i) => clearTimeout(i.poll)); /* an in-flight reply keeps streaming server-side and is saved even if you navigate away */ };
}
