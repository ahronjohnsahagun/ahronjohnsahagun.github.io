// Markdown → sanitized HTML, with highlighted code, KaTeX math, Mermaid diagrams and Chart.js charts.
// Everything is self-hosted under /vendor. Model output and shared content are untrusted: DOMPurify runs on every render.
import { h, copyText, toast } from "./util.js";

let lib, ready;
export function loadMd() {
  return (ready ||= import("/vendor/render.js").then((m) => { lib = m; setup(); }).catch((e) => { console.error("renderer failed to load", e); }));
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let FINAL = true;

function setup() {
  const { marked, DOMPurify, hljs } = lib;
  const renderer = new marked.Renderer();
  renderer.code = ({ text, lang }) => {
    const l = (lang || "").trim().split(/\s+/)[0].toLowerCase();
    if (FINAL && l === "mermaid") return `<div class="diagram" data-mermaid="${esc(encodeURIComponent(text))}"><span class="muted small">Rendering diagram…</span></div>`;
    if (FINAL && l === "chart") return `<div class="chart-box" data-chart="${esc(encodeURIComponent(text))}"><span class="muted small">Rendering chart…</span></div>`;
    let html; try { html = l && hljs.getLanguage(l) ? hljs.highlight(text, { language: l, ignoreIllegals: true }).value : esc(text); } catch { html = esc(text); }
    return `<div class="code-head"><span>${esc(l || "text")}</span></div><pre><code class="hljs">${html}</code></pre>`;
  };
  renderer.link = ({ href, title, tokens }) => `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ""} target="_blank" rel="noopener noreferrer nofollow">${marked.Parser.parseInline(tokens)}</a>`;
  marked.setOptions({ gfm: true, breaks: true, renderer });
  DOMPurify.addHook("afterSanitizeAttributes", (n) => { if (n.tagName === "A") { n.setAttribute("target", "_blank"); n.setAttribute("rel", "noopener noreferrer nofollow"); } });
}

// Pull math out before markdown sees it (so _ and * inside formulas survive), then put rendered KaTeX back.
function extractMath(src) {
  const slots = [];
  const parts = src.split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g);   // leave code alone
  const out = parts.map((p, i) => {
    if (i % 2) return p;
    const put = (tex, display) => { slots.push({ tex, display }); return `@@MATH${slots.length - 1}@@`; };
    return p
      .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => put(t, true)).replace(/\\\[([\s\S]+?)\\\]/g, (_, t) => put(t, true)).replace(/\\\(([\s\S]+?)\\\)/g, (_, t) => put(t, false))
      .replace(/(?<![\\$\w])\$(?!\s)([^\n$]{1,300}?)(?<!\s)\$(?![\d$])/g, (_, t) => put(t, false));   // $x^2$ but not "$5 and $6"
  });
  return { text: out.join(""), slots };
}

export function renderMd(src, { final = true } = {}) {
  if (!lib) return `<p>${esc(src).replace(/\n/g, "<br>")}</p>`;
  FINAL = final;
  const { marked, DOMPurify, katex } = lib;
  const { text, slots } = extractMath(String(src || ""));
  let html = DOMPurify.sanitize(marked.parse(text), { USE_PROFILES: { html: true }, ADD_ATTR: ["data-mermaid", "data-chart", "target"], FORBID_TAGS: ["style", "form", "input", "button", "textarea", "select"] });
  if (slots.length) html = html.replace(/@@MATH(\d+)@@/g, (_, i) => {
    const s = slots[+i]; if (!s) return "";
    try { return katex.renderToString(s.tex, { displayMode: s.display, throwOnError: false, trust: false, strict: "ignore", output: "htmlAndMathml", maxExpand: 500 }); } catch { return `<code>${esc(s.tex)}</code>`; }
  });
  return html;
}
export const sanitizeText = (s) => esc(s);

// ---- post-render enhancement (diagrams, charts, copy buttons) ----
let mermaidP, chartP;
const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Couldn't load " + src)); document.head.append(s); });
const dark = () => { const t = document.documentElement.dataset.theme; return t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches); };
export async function mermaidLib() {
  await (mermaidP ||= loadScript("/vendor/mermaid.min.js"));
  window.mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "base", fontFamily: "Inter, system-ui, sans-serif",
    themeVariables: dark() ? { primaryColor: "#3A2631", primaryTextColor: "#F6EEF3", primaryBorderColor: "#E58DB5", lineColor: "#B5A8B6", secondaryColor: "#2E2632", tertiaryColor: "#241E27", background: "#241E27" }
      : { primaryColor: "#FCE7F0", primaryTextColor: "#27212A", primaryBorderColor: "#D977A6", lineColor: "#827783", secondaryColor: "#FFF1F6", tertiaryColor: "#FFFFFF", background: "#FFFFFF" } });
  return window.mermaid;
}
let mid = 0;
export async function renderMermaid(source, target) {
  try { const m = await mermaidLib(); const { svg } = await m.render("mmd" + ++mid, source); target.innerHTML = svg; target.setAttribute("role", "img"); target.setAttribute("aria-label", "Diagram"); return true; }   // svg produced by mermaid with securityLevel strict
  catch (e) { target.replaceChildren(h("div", { class: "notice bad" }, "This diagram has a syntax error and couldn't be drawn."), h("pre", null, h("code", null, source))); return false; }
}
const CHART_TYPES = new Set(["bar", "line", "pie", "doughnut", "radar", "polarArea", "scatter"]);
const PALETTE = ["#D977A6", "#E9A8C5", "#8F6BB3", "#5BA8A0", "#E6A65D", "#6C8EBF", "#B5D6A7", "#C4786E"];
export async function renderChart(spec, target) {
  try {
    await (chartP ||= loadScript("/vendor/chart.umd.js"));
    if (!spec || !CHART_TYPES.has(spec.type || spec.chartType)) throw new Error("bad type");
    const type = spec.type || spec.chartType, labels = (spec.labels || spec.data?.labels || []).slice(0, 500), sets = (spec.datasets || spec.data?.datasets || []).slice(0, 12);
    const multi = ["pie", "doughnut", "polarArea"].includes(type);
    const datasets = sets.map((d, i) => ({ label: String(d.label ?? `Series ${i + 1}`), data: (d.data || []).slice(0, 500), backgroundColor: multi ? (d.data || []).map((_, j) => PALETTE[j % PALETTE.length]) : PALETTE[i % PALETTE.length] + (type === "line" || type === "radar" ? "55" : ""), borderColor: PALETTE[i % PALETTE.length], borderWidth: type === "line" || type === "radar" ? 2 : 0, tension: .3, fill: type === "radar" }));
    const canvas = h("canvas", { role: "img", "aria-label": spec.title ? `Chart: ${spec.title}` : "Chart" });
    target.replaceChildren(canvas);
    const color = dark() ? "#B5A8B6" : "#827783";
    new window.Chart(canvas, { type, data: { labels, datasets }, options: { responsive: true, maintainAspectRatio: true, plugins: { title: { display: !!spec.title, text: spec.title, color }, legend: { labels: { color } } }, scales: multi || type === "radar" ? {} : { x: { ticks: { color }, grid: { color: "#f0e3ea55" } }, y: { ticks: { color }, grid: { color: "#f0e3ea55" } } } } });
    const t = h("table", { class: "sr-only" }, h("caption", null, spec.title || "Chart data"), h("tr", null, h("th", null, ""), labels.map((l) => h("th", null, String(l)))), datasets.map((d) => h("tr", null, h("th", null, d.label), d.data.map((v) => h("td", null, String(v))))));
    target.append(t);
  } catch { target.replaceChildren(h("div", { class: "notice bad" }, "This chart's data couldn't be displayed.")); }
}
export function enhance(root) {
  for (const hd of root.querySelectorAll(".code-head:not([data-btn])")) { hd.dataset.btn = "1"; hd.append(h("button", { type: "button", "data-copy": "1", "aria-label": "Copy code" }, "Copy")); }
  for (const el of root.querySelectorAll("[data-mermaid]:not([data-done])")) { el.dataset.done = "1"; renderMermaid(decodeURIComponent(el.dataset.mermaid), el); }
  for (const el of root.querySelectorAll("[data-chart]:not([data-done])")) { el.dataset.done = "1"; let spec; try { spec = JSON.parse(decodeURIComponent(el.dataset.chart)); } catch {} spec ? renderChart(spec, el) : el.replaceChildren(h("div", { class: "notice bad" }, "This chart's data wasn't valid.")); }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-copy]"); if (!b) return;
  const code = b.closest(".code-head")?.nextElementSibling?.innerText || "";
  copyText(code).then(() => { b.textContent = "Copied"; setTimeout(() => (b.textContent = "Copy"), 1400); }, () => toast("Couldn't copy", { error: true }));
});
