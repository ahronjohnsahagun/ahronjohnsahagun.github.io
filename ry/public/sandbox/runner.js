// Runs inside an iframe sandboxed WITHOUT allow-same-origin (opaque origin: no cookies, no storage, no access to the parent's DOM or API).
// User code runs in a Web Worker created here, so a runaway loop can be terminated without freezing the page.
"use strict";
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
const WORKER_SRC = `
const out = (stream, text) => postMessage({ type: "out", stream, text: String(text) });
const show = (v) => { if (typeof v === "string") return v; try { return typeof v === "function" ? String(v) : JSON.stringify(v, (k, x) => (typeof x === "bigint" ? x + "n" : x), 2) ?? String(v); } catch { return String(v); } };
let py;
self.onmessage = async (e) => {
  const { lang, code } = e.data;
  try {
    if (lang === "javascript") {
      for (const k of ["log", "info", "debug"]) console[k] = (...a) => out("out", a.map(show).join(" ") + "\\n");
      console.warn = (...a) => out("err", a.map(show).join(" ") + "\\n"); console.error = console.warn;
      const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
      const r = await new AsyncFunction(code)();
      if (r !== undefined) out("result", "=> " + show(r) + "\\n");
    } else if (lang === "python") {
      if (!py) { out("info", "Loading Python (Pyodide) — the first run downloads about 10 MB from cdn.jsdelivr.net…\\n"); importScripts("${PYODIDE}pyodide.js"); py = await loadPyodide({ indexURL: "${PYODIDE}", stdout: (s) => out("out", s + "\\n"), stderr: (s) => out("err", s + "\\n") }); }
      await py.loadPackagesFromImports(code);
      const r = await py.runPythonAsync(code);
      if (r !== undefined && r !== null) out("result", "=> " + String(r) + "\\n");
    } else throw new Error("Unsupported language: " + lang);
  } catch (err) { out("err", String((err && (err.stack || err.message)) || err) + "\\n"); }
  postMessage({ type: "done" });
};`;
let worker = null, timer = null;
const send = (m) => parent.postMessage(m, "*");
function stop(reason) { if (worker) { worker.terminate(); worker = null; } clearTimeout(timer); if (reason) { send({ type: "out", stream: "err", text: reason + "\n" }); send({ type: "done", stopped: true }); } }
addEventListener("message", (e) => {
  if (e.source !== parent) return;
  const m = e.data || {};
  if (m.type === "stop") return stop("Stopped.");
  if (m.type === "html") { stop(); document.getElementById("out").innerHTML = String(m.code).slice(0, 500000); return send({ type: "done" }); }   // scripts in this markup are blocked by the page's CSP; styles apply
  if (m.type === "run") {
    stop(); document.getElementById("out").textContent = "";
    worker = new Worker(URL.createObjectURL(new Blob([WORKER_SRC], { type: "text/javascript" })));
    worker.onmessage = (ev) => { if (ev.data.type === "done") { stop(); send({ type: "done" }); } else send(ev.data); };
    worker.onerror = (ev) => { send({ type: "out", stream: "err", text: (ev.message || "Error") + "\n" }); stop(); send({ type: "done" }); };
    worker.postMessage({ lang: m.lang, code: String(m.code).slice(0, 200000) });
    timer = setTimeout(() => stop(`Stopped: it ran longer than ${(m.timeoutMs || 15000) / 1000} seconds.`), m.timeoutMs || (m.lang === "python" ? 60000 : 15000));
  }
});
send({ type: "ready" });
