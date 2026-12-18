// Builds public/vendor from devDependencies so the app has NO runtime CDN dependency (and no build step for deployers).
// Re-run with `npm run vendor` after changing frontend library versions. Output is committed.
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const out = path.join(root, "public", "vendor");
const nm = (...p) => path.join(root, "node_modules", ...p);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "fonts"), { recursive: true });
fs.mkdirSync(path.join(out, "katex", "fonts"), { recursive: true });

// 1) Markdown + sanitizer + code highlighting + math (one small ES module)
fs.writeFileSync(path.join(root, ".vendor-entry.js"), `
import { marked } from "marked";
import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";
import katex from "katex";
export { marked, DOMPurify, hljs, katex };
`);
await build({ entryPoints: [path.join(root, ".vendor-entry.js")], bundle: true, minify: true, format: "esm", outfile: path.join(out, "render.js"), target: "es2022", legalComments: "none", nodePaths: [path.join(root, "node_modules")] });
fs.rmSync(path.join(root, ".vendor-entry.js"));

// 2) WebAuthn browser helper
await build({ stdin: { contents: `export * from "@simplewebauthn/browser";`, resolveDir: root }, bundle: true, minify: true, format: "esm", outfile: path.join(out, "webauthn.js"), target: "es2022", legalComments: "none" });

// 3) Lazily loaded heavy libraries
fs.copyFileSync(nm("chart.js", "dist", "chart.umd.js"), path.join(out, "chart.umd.js"));
fs.copyFileSync(nm("mermaid", "dist", "mermaid.min.js"), path.join(out, "mermaid.min.js"));

// 4) KaTeX css + woff2 only
let css = fs.readFileSync(nm("katex", "dist", "katex.min.css"), "utf8");
css = css.replace(/,\s*url\([^)]*\.woff\)\s*format\("woff"\)/g, "").replace(/,\s*url\([^)]*\.ttf\)\s*format\("truetype"\)/g, "");
fs.writeFileSync(path.join(out, "katex", "katex.min.css"), css);
for (const f of fs.readdirSync(nm("katex", "dist", "fonts"))) if (f.endsWith(".woff2")) fs.copyFileSync(nm("katex", "dist", "fonts", f), path.join(out, "katex", "fonts", f));

// 5) UI fonts (latin + latin-ext for Inter so Taglish/Spanish diacritics render in the brand font)
const fonts = [
  [nm("@fontsource-variable", "inter", "files", "inter-latin-wght-normal.woff2"), "inter-latin.woff2"],
  [nm("@fontsource-variable", "inter", "files", "inter-latin-ext-wght-normal.woff2"), "inter-latin-ext.woff2"],
  [nm("@fontsource-variable", "space-grotesk", "files", "space-grotesk-latin-wght-normal.woff2"), "space-grotesk-latin.woff2"],
  [nm("@fontsource", "ibm-plex-mono", "files", "ibm-plex-mono-latin-400-normal.woff2"), "plex-mono-400.woff2"],
  [nm("@fontsource", "ibm-plex-mono", "files", "ibm-plex-mono-latin-500-normal.woff2"), "plex-mono-500.woff2"],
];
for (const [src, name] of fonts) fs.copyFileSync(src, path.join(out, "fonts", name));
console.log("vendor built:", fs.readdirSync(out));
