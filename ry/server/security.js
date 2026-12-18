// Crypto helpers, TOTP, SSRF guard, validation helpers and rate limiters.
import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { config } from "./config.js";

// ---- passwords (scrypt) -----------------------------------------------------
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `s1$${salt.toString("hex")}$${hash.toString("hex")}`;
}
export function verifyPassword(pw, stored) {
  const [v, saltHex, hashHex] = String(stored).split("$");
  if (v !== "s1" || !saltHex || !hashHex) return false;
  const hash = crypto.scryptSync(pw, Buffer.from(saltHex, "hex"), 64, { N: 16384, r: 8, p: 1 });
  const exp = Buffer.from(hashHex, "hex");
  return exp.length === hash.length && crypto.timingSafeEqual(hash, exp);
}
export function passwordProblem(pw) {
  if (typeof pw !== "string" || pw.length < 10) return "Use at least 10 characters.";
  if (pw.length > 200) return "Password is too long.";
  if (!/[a-z]/i.test(pw) || !/[0-9]/.test(pw)) return "Include letters and at least one number.";
  return null;
}

// ---- tokens -----------------------------------------------------------------
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");
export const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// ---- AES-256-GCM for stored third-party tokens ------------------------------
const key = () => crypto.createHash("sha256").update("ry-enc:" + config.appSecret).digest();
export function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(String(plain), "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}
export function decrypt(blob) {
  const [iv, tag, enc] = String(blob).split(".").map((s) => Buffer.from(s, "base64"));
  const d = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}

// ---- TOTP (RFC 6238, SHA-1, 6 digits, 30 s) ---------------------------------
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function totpSecret() {
  const b = crypto.randomBytes(20); let bits = "", out = "";
  for (const x of b) bits += x.toString(2).padStart(8, "0");
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}
function b32decode(s) {
  let bits = "";
  for (const ch of s.replace(/=+$/, "").toUpperCase()) { const i = B32.indexOf(ch); if (i < 0) return null; bits += i.toString(2).padStart(5, "0"); }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}
export function totpAt(secret, time = Date.now()) {
  const k = b32decode(secret); const ctr = Buffer.alloc(8);
  ctr.writeBigUInt64BE(BigInt(Math.floor(time / 30000)));
  const h = crypto.createHmac("sha1", k).update(ctr).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1e6).padStart(6, "0");
}
export function totpVerify(secret, code, time = Date.now()) {
  const c = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return false;
  for (const drift of [-1, 0, 1]) if (safeEqual(totpAt(secret, time + drift * 30000), c)) return true;
  return false;
}

// ---- SSRF guard for server-side fetches of user/model supplied URLs ---------
function privateAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l === "::1" || l === "::" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80")) return true;
    const m = l.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return m ? privateAddress(m[1]) : false;
  }
  return true;
}
export async function assertPublicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error("Invalid URL"); }
  if (!/^https?:$/.test(u.protocol)) throw new Error("Only http(s) URLs are allowed");
  if (u.username || u.password) throw new Error("URLs with credentials are not allowed");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const ips = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map((r) => r.address);
  if (!ips.length || ips.some(privateAddress)) throw new Error("That address is not publicly reachable");
  return u;
}

// ---- input helpers ----------------------------------------------------------
export const clampStr = (v, max, def = "") => (typeof v === "string" ? v.slice(0, max) : def);
export const isId = (v) => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
export const asInt = (v, def, min = -Infinity, max = Infinity) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : def; };
export const isEmail = (s) => typeof s === "string" && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

export function safeFilename(name) {
  const base = String(name || "file").split(/[\\/]/).pop().replace(/[\u0000-\u001f<>:"|?*]/g, "_").replace(/^\.+/, "_").trim();
  return (base || "file").slice(0, 180);
}

// ---- rate limiters ----------------------------------------------------------
const keyByUserOrIp = (req) => (req.user ? "u:" + req.user.id : ipKeyGenerator(req.ip || ""));
const mk = (windowMs, limit, message) => rateLimit({
  windowMs, limit, standardHeaders: "draft-7", legacyHeaders: false, keyGenerator: keyByUserOrIp,
  validate: { xForwardedForHeader: false, trustProxy: false },
  handler: (req, res) => res.status(429).json({ error: message || "Too many requests. Please slow down and try again shortly." }),
});
export const limiters = {
  api: () => mk(60_000, config.limits.apiPerMinute),
  chat: () => mk(60_000, config.limits.chatPerMinute, "You're sending messages very quickly. Please wait a moment."),
  auth: () => mk(15 * 60_000, config.limits.authPerFifteenMin, "Too many sign-in attempts. Try again in a few minutes."),
  images: () => mk(3600_000, config.limits.imagesPerHour, "Hourly image limit reached. Try again later."),
  upload: () => mk(60_000, 40, "Too many uploads. Please wait a moment."),
};

// ---- prompt-injection hygiene ----------------------------------------------
// Untrusted text (files, web pages) is wrapped so the model can tell data from instructions.
export function wrapUntrusted(label, text, maxChars = 60_000) {
  const body = String(text).slice(0, maxChars).replace(/<\/?untrusted[^>]*>/gi, "");
  return `<untrusted source="${String(label).replace(/["<>]/g, "")}">\n${body}\n</untrusted>`;
}
