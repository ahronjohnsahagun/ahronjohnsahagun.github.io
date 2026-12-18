// Safe math evaluation: mathjs inside a short-lived worker thread with a hard timeout, so a pathological
// expression can't hang the server. Import/unit-creation are disabled; only expression evaluation is exposed.
import { Worker } from "node:worker_threads";

const WORKER_SRC = `
const { parentPort, workerData } = require("node:worker_threads");
(async () => {
  const { create, all } = await import("mathjs");
  const math = create(all);
  const run = math.evaluate;
  math.import({ import() { throw new Error("disabled"); }, createUnit() { throw new Error("disabled"); }, reviver() { throw new Error("disabled"); } }, { override: true });
  try {
    const scope = {};
    const parts = String(workerData.expr).split(/;|\\n/).map((s) => s.trim()).filter(Boolean);
    let res; for (const p of parts) res = run(p, scope);
    const fmtv = (v) => typeof v === "object" && v !== null && typeof v.toString === "function" ? v.toString() : v;
    let text = math.format(res, { precision: 14 });
    parentPort.postMessage({ ok: true, text, tex: (() => { try { return math.parse(parts[parts.length - 1]).toTex(); } catch { return null; } })() });
  } catch (e) { parentPort.postMessage({ ok: false, error: String(e.message).slice(0, 300) }); }
})();`;

export function calculate(expr, timeoutMs = 3000) {
  const s = String(expr || "");
  if (!s.trim()) return Promise.resolve({ ok: false, error: "Empty expression." });
  if (s.length > 1000) return Promise.resolve({ ok: false, error: "Expression too long." });
  return new Promise((resolve) => {
    const w = new Worker(WORKER_SRC, { eval: true, workerData: { expr: s }, resourceLimits: { maxOldGenerationSizeMb: 128 } });
    const t = setTimeout(() => { w.terminate(); resolve({ ok: false, error: "That calculation took too long and was stopped." }); }, timeoutMs);
    w.on("message", (m) => { clearTimeout(t); w.terminate(); resolve(m); });
    w.on("error", (e) => { clearTimeout(t); resolve({ ok: false, error: "Calculation failed: " + String(e.message).slice(0, 120) }); });
  });
}
