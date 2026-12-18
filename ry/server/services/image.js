// Image generation/editing providers. Only options the configured provider truly supports are advertised.
// A job is "done" only after the provider returned image bytes AND they decode; otherwise it is recorded as failed.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { config, imageConfigured } from "../config.js";
import { db, uid, now } from "../db.js";

const OPENAI_BASE = () => (config.image.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
const STAB_BASE = "https://api.stability.ai/v2beta/stable-image";

export function capabilities() {
  if (!imageConfigured()) return { configured: false, message: "Image generation isn't set up on this server. An administrator must set IMAGE_PROVIDER (openai or stability) and a key." };
  const p = config.image.provider;
  if (p === "openai") return {
    configured: true, provider: "openai", model: config.image.model || "gpt-image-1",
    aspectRatios: [{ id: "1:1", label: "Square 1:1", size: "1024x1024" }, { id: "3:2", label: "Landscape 3:2", size: "1536x1024" }, { id: "2:3", label: "Portrait 2:3", size: "1024x1536" }],
    qualities: ["low", "medium", "high"], defaultQuality: "high", maxVariations: 4, referenceImages: true, maxReferences: 4,
    operations: ["generate", "edit", "variation"], styles: ["photorealistic", "cinematic", "professional photography", "digital art", "illustration", "3D render", "anime", "architectural visualization", "product photography", "concept art", "educational illustration", "logo concept", "UI design reference"],
    note: "Sizes are those this provider supports. Other ratios (16:9, 9:16, 4:3) aren't available with this provider.",
  };
  if (p === "stability") return {
    configured: true, provider: "stability", model: config.image.model || "ultra",
    aspectRatios: ["1:1", "16:9", "9:16", "3:2", "2:3", "5:4", "4:5", "21:9", "9:21"].map((r) => ({ id: r, label: r })),
    qualities: ["fast", "high"], defaultQuality: "high", maxVariations: 4, referenceImages: true, maxReferences: 1,
    operations: ["generate", "variation", "style_transfer", "remove_background", "erase", "outpaint", "search_replace", "upscale"],
    styles: ["photorealistic", "cinematic", "professional photography", "digital art", "illustration", "3D render", "anime", "architectural visualization", "product photography", "concept art", "educational illustration", "logo concept", "UI design reference"],
    note: "4:3 isn't offered by this provider.",
  };
  return { configured: false, message: `Unknown IMAGE_PROVIDER "${p}".` };
}

const STYLE_HINT = { photorealistic: "photorealistic, natural lighting, high detail", cinematic: "cinematic still, dramatic lighting, film grain, shallow depth of field", "professional photography": "professional photograph, sharp focus, studio-quality lighting", "digital art": "polished digital artwork", illustration: "clean illustration", "3D render": "high-quality 3D render, physically based materials", anime: "anime-style artwork", "architectural visualization": "architectural visualization, realistic materials and lighting", "product photography": "product photography on a clean background, soft studio light", "concept art": "concept art, painterly, rich atmosphere", "educational illustration": "clear educational illustration, labeled-friendly layout", "logo concept": "minimal vector-style logo concept on a plain background", "UI design reference": "clean UI design reference, modern interface" };

async function httpErr(res) {
  let msg = ""; try { const j = await res.json(); msg = j.error?.message || j.errors?.join("; ") || j.message || ""; } catch {}
  if (res.status === 401 || res.status === 403) return "The image provider rejected the server's key.";
  if (res.status === 429) return "The image provider's rate limit or quota has been reached.";
  if (/safety|policy|moderation|content/i.test(msg) || res.status === 422 && /content/i.test(msg)) return "The image provider declined this prompt for safety reasons. Try rephrasing it.";
  return `The image provider returned an error (${res.status}). ${msg}`.trim();
}
const toBlob = (buf, mime = "image/png") => new Blob([buf], { type: mime });

async function openaiCall({ op, prompt, size, quality, n, inputs, signal }) {
  const key = config.image.apiKey || config.image.openaiKey, model = config.image.model || "gpt-image-1";
  const headers = { authorization: `Bearer ${key}` };
  let res;
  if (!inputs.length) res = await fetch(`${OPENAI_BASE()}/images/generations`, { method: "POST", signal, headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ model, prompt, size, quality, n, output_format: "png" }) });
  else {
    const fd = new FormData(); fd.set("model", model); fd.set("prompt", prompt); fd.set("size", size); fd.set("quality", quality); fd.set("n", String(n));
    inputs.forEach((b, i) => fd.append("image[]", toBlob(b.buf, b.mime), `input-${i}.png`));
    res = await fetch(`${OPENAI_BASE()}/images/edits`, { method: "POST", signal, headers, body: fd });
  }
  if (!res.ok) throw new Error(await httpErr(res));
  const j = await res.json();
  const out = (j.data || []).map((d) => d.b64_json && Buffer.from(d.b64_json, "base64")).filter(Boolean);
  if (!out.length) throw new Error("The provider returned no image.");
  return out;
}

async function stabilityCall({ op, prompt, aspect, quality, n, inputs, extra = {}, signal }) {
  const key = config.image.stabilityKey || config.image.apiKey;
  const mk = async (endpoint, fields, files = {}) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) if (v != null && v !== "") fd.set(k, String(v));
    for (const [k, b] of Object.entries(files)) fd.set(k, toBlob(b.buf, b.mime), `${k}.png`);
    const res = await fetch(`${STAB_BASE}/${endpoint}`, { method: "POST", signal, headers: { authorization: `Bearer ${key}`, accept: "image/*" }, body: fd });
    if (!res.ok) throw new Error(await httpErr(res));
    return Buffer.from(await res.arrayBuffer());
  };
  const img = inputs[0];
  const ep = quality === "fast" ? "generate/core" : `generate/${config.image.model && config.image.model !== "ultra" ? config.image.model : "ultra"}`;
  const results = [];
  const runs = ["generate", "variation", "style_transfer"].includes(op) ? n : 1;
  for (let i = 0; i < runs; i++) {
    if (op === "generate") results.push(await mk(ep, { prompt, aspect_ratio: aspect, output_format: "png" }));
    else if (op === "variation" || op === "style_transfer") { if (!img) throw new Error("This needs an input image."); results.push(await mk(quality === "fast" ? "generate/sd3" : "generate/ultra", { prompt, mode: "image-to-image", strength: extra.strength ?? (op === "variation" ? 0.6 : 0.8), output_format: "png" }, { image: img })); }
    else if (op === "remove_background") results.push(await mk("edit/remove-background", { output_format: "png" }, { image: img }));
    else if (op === "erase") results.push(await mk("edit/erase", { output_format: "png" }, { image: img, ...(inputs[1] ? { mask: inputs[1] } : {}) }));
    else if (op === "outpaint") results.push(await mk("edit/outpaint", { prompt, left: extra.left || 0, right: extra.right || 0, up: extra.up || 0, down: extra.down || 0, output_format: "png" }, { image: img }));
    else if (op === "search_replace") results.push(await mk("edit/search-and-replace", { prompt, search_prompt: extra.search, output_format: "png" }, { image: img }));
    else if (op === "upscale") results.push(await mk(quality === "fast" ? "upscale/fast" : "upscale/conservative", { prompt: prompt || "high quality, detailed", output_format: "png" }, { image: img }));
    else throw new Error(`"${op}" isn't supported by this provider.`);
  }
  return results;
}

// Creates image rows (pending), calls the provider, verifies the bytes decode, then marks each done/failed.
export async function runImageJob(userId, { op = "generate", prompt = "", style, aspect = "1:1", quality, n = 1, inputs = [], parentId = null, extra = {}, signal }) {
  const cap = capabilities();
  if (!cap.configured) throw new Error(cap.message);
  if (!cap.operations.includes(op)) throw new Error(`"${op}" isn't available with the ${cap.provider} image provider. Available: ${cap.operations.join(", ")}.`);
  const ar = cap.aspectRatios.find((a) => a.id === aspect);
  if (["generate", "variation", "style_transfer"].includes(op) && !ar) throw new Error(`The ${cap.provider} provider doesn't offer ${aspect}. Available: ${cap.aspectRatios.map((a) => a.id).join(", ")}.`);
  const q = cap.qualities.includes(quality) ? quality : cap.defaultQuality;
  n = Math.min(cap.maxVariations, Math.max(1, Math.trunc(n) || 1));
  const full = style && STYLE_HINT[style] ? `${prompt}\n\nStyle: ${STYLE_HINT[style]}.` : prompt;
  const ids = Array.from({ length: n }, () => uid());
  const ins = db.prepare("INSERT INTO images (id,user_id,prompt,params,provider,model,op,parent_id,status,created_at) VALUES (?,?,?,?,?,?,?,?, 'pending', ?)");
  for (const id of ids) ins.run(id, userId, prompt, JSON.stringify({ style, aspect, quality: q, n }), cap.provider, cap.model, op, parentId, now());
  try {
    const bufs = cap.provider === "openai"
      ? await openaiCall({ op, prompt: full, size: ar?.size || "1024x1024", quality: q, n, inputs, signal })
      : await stabilityCall({ op, prompt: full, aspect, quality: q, n, inputs, extra, signal });
    const dir = path.join(config.imageDir, userId); fs.mkdirSync(dir, { recursive: true });
    const done = [];
    for (let i = 0; i < ids.length; i++) {
      const buf = bufs[i];
      if (!buf) { db.prepare("UPDATE images SET status='failed', error=? WHERE id=?").run("The provider returned fewer images than requested.", ids[i]); continue; }
      try {
        const meta = await sharp(buf).metadata();                                   // verify it's a real image before claiming success
        const file = path.join(dir, `${ids[i]}.png`); fs.writeFileSync(file, buf, { mode: 0o600 });
        db.prepare("UPDATE images SET status='done', path=?, mime='image/png', params=? WHERE id=?").run(file, JSON.stringify({ style, aspect, quality: q, n, width: meta.width, height: meta.height, bytes: buf.length }), ids[i]);
        done.push(ids[i]);
      } catch { db.prepare("UPDATE images SET status='failed', error=? WHERE id=?").run("The provider's response wasn't a valid image.", ids[i]); }
    }
    if (!done.length) throw new Error("No valid image came back from the provider.");
    return done.map((id) => imageRow(id));
  } catch (e) {
    db.prepare("UPDATE images SET status='failed', error=? WHERE id IN (" + ids.map(() => "?").join(",") + ") AND status='pending'").run(e.name === "AbortError" ? "Cancelled." : String(e.message).slice(0, 300), ...ids);
    throw e;
  }
}
export const imageRow = (id) => { const r = db.prepare("SELECT * FROM images WHERE id=?").get(id); return r && { id: r.id, prompt: r.prompt, op: r.op, status: r.status, error: r.error, params: r.params ? JSON.parse(r.params) : {}, provider: r.provider, model: r.model, parentId: r.parent_id, createdAt: r.created_at, url: r.status === "done" ? `/api/images/${r.id}/file` : null }; };
export async function loadInput(buf) { const m = await sharp(buf, { limitInputPixels: 100_000_000 }).metadata(); const png = await sharp(buf).rotate().resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true }).png().toBuffer(); return { buf: png, mime: "image/png", w: m.width, h: m.height }; }
