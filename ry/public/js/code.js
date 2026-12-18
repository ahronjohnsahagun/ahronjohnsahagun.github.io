// Code Studio. JavaScript and Python run in a sandboxed iframe (opaque origin, worker, time limit) in YOUR browser — this server never executes code.
// Other languages run only if the administrator connected a remote sandbox (CODE_RUNNER_URL).
import { h, icon, mount, toast, confirmDialog, relTime } from "./util.js";
import { get, post, put, del, errMsg } from "./api.js";

const LOCAL = [["javascript", "JavaScript (browser sandbox)"], ["python", "Python (Pyodide, in your browser)"], ["html", "HTML / CSS preview (scripts not run)"]];
const REMOTE = ["python", "javascript", "typescript", "java", "c", "cpp", "csharp", "go", "rust", "ruby", "php", "bash", "kotlin", "swift"];
const STARTER = { javascript: "// JavaScript runs in a sandbox. console.log prints below.\nconst nums = [1, 2, 3, 4];\nconsole.log(nums.map((n) => n * n));\n", python: "# Python runs in your browser via Pyodide.\nprint(sum(i * i for i in range(1, 5)))\n", html: "<h1 style=\"color:#D977A6\">Hello from RY</h1>\n<p>Edit me, then press Run.</p>\n" };

export async function render(container, { id }, ctx) {
  ctx.setTitle("Code Studio");
  const [st, { projects }] = await Promise.all([get("/code/status"), get("/projects?kind=code")]);
  let proj = id ? await get(`/projects/${id}`).catch(() => null) : null, dirty = false, frame = null, running = false, remoteLang;
  const langs = [...LOCAL, ...(st.serverRunner ? REMOTE.map((l) => [`remote:${l}`, `${l} (remote sandbox)`]) : [])];
  const title = h("input", { class: "input", "aria-label": "Project title", value: proj?.title || "Untitled", maxlength: 120, style: { maxWidth: "240px" }, oninput: () => (dirty = true) });
  const lang = h("select", { class: "input", "aria-label": "Language", style: { width: "auto" }, onchange: () => { dirty = true; if (!editor.value.trim() || Object.values(STARTER).includes(editor.value)) editor.value = STARTER[lang.value] || ""; syncFrame(); } }, langs.map(([v, l]) => h("option", { value: v, selected: v === (proj?.data?.language || "javascript") }, l)));
  const editor = h("textarea", { class: "input editor", "aria-label": "Code editor", spellcheck: false, autocapitalize: "off", autocomplete: "off", rows: 18, maxlength: 200000, oninput: () => (dirty = true), onkeydown: (e) => {
    if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); const s = editor.selectionStart; editor.setRangeText("  ", s, editor.selectionEnd, "end"); dirty = true; }
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } } });
  editor.value = proj?.data?.code ?? STARTER.javascript;
  const consoleEl = h("div", { class: "console", role: "log", "aria-live": "polite", "aria-label": "Output", tabindex: 0 }, h("span", { class: "info" }, "Output appears here."));
  const preview = h("div", { class: "hidden" }), runBtn = h("button", { class: "btn primary", onclick: () => (running ? stopRun() : run()) }, icon("play"), "Run");
  const say = (stream, text) => { if (consoleEl.firstChild?.className === "info" && consoleEl.childNodes.length === 1 && consoleEl.textContent === "Output appears here.") consoleEl.textContent = ""; consoleEl.append(h("span", { class: stream === "err" ? "err" : stream === "info" ? "info" : "" }, text)); consoleEl.scrollTop = consoleEl.scrollHeight; };
  const setRunning = (v) => { running = v; runBtn.replaceChildren(icon(v ? "stop" : "play"), v ? "Stop" : "Run"); };

  // The iframe is sandboxed WITHOUT allow-same-origin, so it gets an opaque origin: no cookies, storage or access to this page.
  const onMsg = (e) => { if (!frame || e.source !== frame.contentWindow) return; const m = e.data || {}; if (m.type === "out") say(m.stream, m.text); if (m.type === "done") setRunning(false); };
  addEventListener("message", onMsg);
  const makeFrame = () => { frame?.remove(); frame = h("iframe", { sandbox: "allow-scripts", src: "/sandbox/runner.html", title: "Code output", referrerpolicy: "no-referrer", style: { width: "100%", height: "100%", border: 0, background: "#fff" } }); const ready = new Promise((r) => frame.addEventListener("load", r, { once: true })); preview.replaceChildren(frame); return ready; };
  const syncFrame = () => { const html = lang.value === "html"; preview.classList.toggle("hidden", !html); consoleEl.classList.toggle("hidden", html); };
  async function run() {
    const code = editor.value, l = lang.value; if (!code.trim()) return toast("Write some code first.", { error: true });
    consoleEl.textContent = ""; setRunning(true);
    if (l.startsWith("remote:")) {
      try { const r = await post("/code/run", { language: l.slice(7), code }); if (r.compile?.output) say("info", r.compile.output); say("out", r.run.stdout); if (r.run.stderr) say("err", r.run.stderr); say("info", `\n[exit code ${r.run.code ?? "?"}${r.run.signal ? ", " + r.run.signal : ""}]\n`); } catch (e) { say("err", errMsg(e) + "\n"); }
      return setRunning(false);
    }
    await makeFrame();
    if (l === "html") { preview.style.cssText = "height:420px;border:1px solid var(--border);border-radius:var(--r-md);overflow:hidden"; frame.contentWindow.postMessage({ type: "html", code }, "*"); return setRunning(false); }
    frame.contentWindow.postMessage({ type: "run", lang: l, code }, "*");
    const mine = frame; setTimeout(() => { if (running && frame === mine) { say("err", "The sandbox didn't respond and was closed.\n"); stopRun(); } }, l === "python" ? 90000 : 25000);
  }
  function stopRun() { frame?.remove(); frame = null; setRunning(false); say("err", "Stopped.\n"); }
  async function save() {
    const data = { language: lang.value, code: editor.value };
    try { if (proj) { await put(`/projects/${proj.id}`, { title: title.value, data }); } else { const r = await post("/projects", { kind: "code", title: title.value, data }); proj = { id: r.id }; history.replaceState(null, "", `#/code/${r.id}`); } dirty = false; toast("Saved"); drawList(); } catch (e) { toast(errMsg(e), { error: true }); }
  }
  const listEl = h("div", { class: "row wrap", style: { gap: "6px" } });
  let plist = projects;
  const drawList = async () => { plist = (await get("/projects?kind=code")).projects; mount(listEl, plist.length ? plist.map((p) => h("a", { class: "chip " + (p.id === proj?.id ? "" : "plain"), href: `#/code/${p.id}`, title: `Updated ${relTime(p.updatedAt)}` }, p.title)) : h("span", { class: "muted small" }, "No saved projects yet.")); };
  const onBefore = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } }; addEventListener("beforeunload", onBefore);
  mount(container, h("div", { class: "page" }, h("div", { class: "page-head" }, h("div", null, h("h1", null, "Code Studio"), h("p", { class: "muted" }, st.note))),
    h("div", { class: "row wrap", style: { marginBottom: "10px" } }, title, lang, runBtn, h("button", { class: "btn", onclick: save }, "Save"), h("a", { class: "btn", href: "#/code" }, icon("plus"), "New"), proj && h("button", { class: "btn danger", onclick: async () => { if (await confirmDialog({ title: "Delete this project?", message: `“${title.value}” will be permanently deleted.`, confirmLabel: "Delete", danger: true })) { try { await del(`/projects/${proj.id}`, { confirm: true }); dirty = false; location.hash = "#/code"; } catch (e) { toast(errMsg(e), { error: true }); } } } }, "Delete")),
    h("div", { class: "split" }, h("div", null, editor, h("p", { class: "hint" }, "Ctrl/⌘+Enter runs · Ctrl/⌘+S saves · Tab indents")), h("div", null, consoleEl, preview)),
    h("div", { style: { marginTop: "18px" } }, h("h3", { style: { marginBottom: "8px" } }, "Saved projects"), listEl)));
  syncFrame(); drawList();
  return () => { removeEventListener("message", onMsg); removeEventListener("beforeunload", onBefore); frame?.remove(); };
}
