// Personal profile: preferred name, optional avatar (25 MB), optional gender, onboarding state.
// The preferred name is the ONLY name RY uses to address the user — it never falls back to the account name.
import { Router } from "express";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import { db, now } from "../db.js";
import { config } from "../config.js";
import { requireAuth } from "../auth.js";
import { clampStr, limiters } from "../security.js";

export const AVATAR_MAX_BYTES = 25 * 1024 * 1024;       // applies to profile pictures only
export const AVATAR_SIZES = [64, 128, 256, 512];
const MAX_PIXELS = 100_000_000;                          // 100 MP decode guard against decompression bombs
const GENDERS = ["male", "female", "non-binary", "self-describe", "prefer-not-to-say"];
const avatarDir = (uid) => path.join(config.dataDir, "avatars", uid);

export function sanitizeName(raw) {
  // Used both for display and inside the model prompt, so strip control chars and angle brackets.
  return String(raw ?? "").replace(/[\u0000-\u001f\u007f<>`]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
}

export function getProfile(userId) {
  let p = db.prepare("SELECT * FROM profiles WHERE user_id = ?").get(userId);
  if (!p) {
    db.prepare("INSERT INTO profiles (user_id, created_at, updated_at) VALUES (?,?,?)").run(userId, now(), now());
    p = db.prepare("SELECT * FROM profiles WHERE user_id = ?").get(userId);
  }
  return p;
}
export function profileView(userId) {
  const p = getProfile(userId);
  return {
    preferredName: p.preferred_name || "",
    gender: p.gender || "",
    genderText: p.gender === "self-describe" ? p.gender_text || "" : "",
    onboardingDone: !!p.onboarding_done,
    avatar: p.avatar_sha ? { version: p.avatar_ver, crop: p.avatar_crop ? JSON.parse(p.avatar_crop) : null, meta: p.avatar_meta ? JSON.parse(p.avatar_meta) : null } : null,
    updatedAt: p.updated_at,
  };
}

// Writes the optimized square versions into a fresh temp dir, then swaps it in atomically,
// so a failure can never destroy the existing picture.
async function renderAvatars(userId, originalPath, crop) {
  const dir = avatarDir(userId);
  const tmp = path.join(dir, `.tmp-${crypto.randomBytes(4).toString("hex")}`);
  fs.mkdirSync(tmp, { recursive: true });
  try {
    const oriented = await sharp(originalPath, { limitInputPixels: MAX_PIXELS }).rotate().toBuffer({ resolveWithObject: true });
    const W = oriented.info.width, H = oriented.info.height;
    let c = crop && [crop.x, crop.y, crop.w, crop.h].every((n) => Number.isFinite(n)) ? crop : null;
    let region;
    if (c) {
      const w = Math.max(1, Math.min(W, Math.round(c.w * W))), h = Math.max(1, Math.min(H, Math.round(c.h * H)));
      region = { left: Math.max(0, Math.min(W - w, Math.round(c.x * W))), top: Math.max(0, Math.min(H - h, Math.round(c.y * H))), width: w, height: h };
    } else { const s = Math.min(W, H); region = { left: Math.floor((W - s) / 2), top: Math.floor((H - s) / 2), width: s, height: s }; }
    const cropped = await sharp(oriented.data).extract(region).toBuffer();   // never stretches: region is re-fit with cover
    for (const size of AVATAR_SIZES) {
      await sharp(cropped).resize(size, size, { fit: "cover", withoutEnlargement: false }).webp({ quality: 86 }).toFile(path.join(tmp, `${size}.webp`));
    }
    for (const size of AVATAR_SIZES) fs.renameSync(path.join(tmp, `${size}.webp`), path.join(dir, `${size}.webp`));
    return { width: W, height: H };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

export const profileRouter = Router();
profileRouter.use(requireAuth);

profileRouter.get("/", (req, res) => res.json({ profile: profileView(req.user.id), accountName: req.user.name, email: req.user.email, limits: { avatarMaxBytes: AVATAR_MAX_BYTES } }));

profileRouter.put("/", (req, res) => {
  const b = req.body || {}, p = getProfile(req.user.id);
  let name = p.preferred_name, gender = p.gender, gtext = p.gender_text, done = p.onboarding_done;
  if ("preferredName" in b) {
    name = sanitizeName(b.preferredName) || null;
    if (b.preferredName && !name) return res.status(400).json({ error: "That name contains only unsupported characters." });
  }
  if ("gender" in b) {
    if (b.gender === "" || b.gender === null) { gender = null; gtext = null; }
    else if (!GENDERS.includes(b.gender)) return res.status(400).json({ error: "Unknown gender option." });
    else { gender = b.gender; if (gender !== "self-describe") gtext = null; }
  }
  if ("genderText" in b && gender === "self-describe") gtext = sanitizeName(b.genderText) || null;
  if ("onboardingDone" in b) done = b.onboardingDone ? 1 : 0;
  db.prepare("UPDATE profiles SET preferred_name=?, gender=?, gender_text=?, onboarding_done=?, updated_at=? WHERE user_id=?").run(name, gender, gtext, done, now(), req.user.id);
  res.json({ profile: profileView(req.user.id) });
});

// Delete everything personal that RY stores in the profile (name, gender, picture). Conversations are untouched.
profileRouter.delete("/", (req, res) => {
  fs.rmSync(avatarDir(req.user.id), { recursive: true, force: true });
  db.prepare("UPDATE profiles SET preferred_name=NULL, gender=NULL, gender_text=NULL, avatar_sha=NULL, avatar_crop=NULL, avatar_meta=NULL, avatar_ver=avatar_ver+1, updated_at=? WHERE user_id=?").run(now(), req.user.id);
  res.json({ profile: profileView(req.user.id) });
});

// ---- avatar --------------------------------------------------------------------
// Raw binary body (Content-Type: image/*) so the browser can report real upload progress with XHR.
profileRouter.post("/avatar", limiters.upload(), express.raw({ type: () => true, limit: AVATAR_MAX_BYTES + 1024 }), async (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || !buf.length) return res.status(400).json({ error: "No image received." });
  if (buf.length > AVATAR_MAX_BYTES) return res.status(413).json({ error: `Profile pictures can be up to 25 MB. This one is ${(buf.length / 1048576).toFixed(1)} MB.` });
  let meta;
  try { meta = await sharp(buf, { limitInputPixels: MAX_PIXELS }).metadata(); }
  catch (e) { return res.status(400).json({ error: /pixel/i.test(e.message) ? "That image has too many pixels to process safely (limit 100 megapixels)." : "That file isn't a valid image." }); }
  if (!["jpeg", "png", "webp"].includes(meta.format)) return res.status(400).json({ error: "Use a JPG, PNG or WEBP image." });  // real decoded format, not extension
  if (!meta.width || !meta.height || meta.width < 16 || meta.height < 16) return res.status(400).json({ error: "That image is too small (minimum 16×16 pixels)." });

  let crop = null;
  try { if (req.query.crop) { const [x, y, w, h] = String(req.query.crop).split(",").map(Number); crop = { x, y, w, h }; } } catch {}
  const dir = avatarDir(req.user.id);
  fs.mkdirSync(dir, { recursive: true });
  const ext = { jpeg: "jpg", png: "png", webp: "webp" }[meta.format];
  const newOrig = path.join(dir, `original-${crypto.randomBytes(4).toString("hex")}.${ext}`);
  fs.writeFileSync(newOrig, buf, { mode: 0o600 });
  try {
    const dims = await renderAvatars(req.user.id, newOrig, crop);
    const prev = db.prepare("SELECT avatar_ver FROM profiles WHERE user_id=?").get(req.user.id);
    for (const f of fs.readdirSync(dir)) if (f.startsWith("original-") && path.join(dir, f) !== newOrig) fs.rmSync(path.join(dir, f), { force: true });
    fs.renameSync(newOrig, path.join(dir, `original.${ext}`));
    getProfile(req.user.id);
    db.prepare("UPDATE profiles SET avatar_sha=?, avatar_ver=?, avatar_crop=?, avatar_meta=?, updated_at=? WHERE user_id=?")
      .run(crypto.createHash("sha256").update(buf).digest("hex"), (prev?.avatar_ver || 0) + 1, crop ? JSON.stringify(crop) : null, JSON.stringify({ ...dims, bytes: buf.length, format: meta.format }), now(), req.user.id);
    res.json({ profile: profileView(req.user.id) });
  } catch (e) {
    fs.rmSync(newOrig, { force: true });   // existing picture is untouched
    res.status(422).json({ error: "We couldn't process that image. Your current picture was kept." });
  }
});

function originalPath(userId) {
  const dir = avatarDir(userId);
  if (!fs.existsSync(dir)) return null;
  const f = fs.readdirSync(dir).find((n) => /^original\.(jpg|png|webp)$/.test(n));
  return f ? path.join(dir, f) : null;
}

// Re-crop from the preserved original (zoom/position changes) without re-uploading.
profileRouter.put("/avatar/crop", async (req, res) => {
  const { x, y, w, h } = req.body || {};
  if (![x, y, w, h].every((n) => typeof n === "number" && Number.isFinite(n)) || w <= 0 || h <= 0 || x < 0 || y < 0 || x + w > 1.0001 || y + h > 1.0001) return res.status(400).json({ error: "Invalid crop area." });
  const orig = originalPath(req.user.id);
  if (!orig) return res.status(404).json({ error: "No picture to adjust." });
  try {
    await renderAvatars(req.user.id, orig, { x, y, w, h });
    db.prepare("UPDATE profiles SET avatar_crop=?, avatar_ver=avatar_ver+1, updated_at=? WHERE user_id=?").run(JSON.stringify({ x, y, w, h }), now(), req.user.id);
    res.json({ profile: profileView(req.user.id) });
  } catch { res.status(422).json({ error: "Couldn't apply that crop. Your current picture was kept." }); }
});

profileRouter.delete("/avatar", (req, res) => {
  fs.rmSync(avatarDir(req.user.id), { recursive: true, force: true });
  db.prepare("UPDATE profiles SET avatar_sha=NULL, avatar_crop=NULL, avatar_meta=NULL, avatar_ver=avatar_ver+1, updated_at=? WHERE user_id=?").run(now(), req.user.id);
  res.json({ profile: profileView(req.user.id) });
});

// Only ever serves the signed-in user's own picture.
profileRouter.get("/avatar/original", (req, res) => {
  const p = originalPath(req.user.id);
  if (!p) return res.status(404).end();
  res.set("Cache-Control", "private, no-store").sendFile(p);
});
profileRouter.get("/avatar/:size", (req, res) => {
  const size = Number(req.params.size);
  if (!AVATAR_SIZES.includes(size)) return res.status(400).end();
  const prof = db.prepare("SELECT avatar_sha, avatar_ver FROM profiles WHERE user_id=?").get(req.user.id);
  const f = path.join(avatarDir(req.user.id), `${size}.webp`);
  if (!prof?.avatar_sha || !fs.existsSync(f)) return res.status(404).end();
  res.set({ "Cache-Control": "private, max-age=31536000, immutable", "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" }).sendFile(f);
});

export function purgeAvatar(userId) { fs.rmSync(avatarDir(userId), { recursive: true, force: true }); }
