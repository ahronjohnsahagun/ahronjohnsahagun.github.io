// Conversation privacy locks. Unlock proof is a server-side grant bound to the session — the browser can't forge it.
// Methods: PIN (scrypt-hashed, 4-6 digits), account password, or WebAuthn passkey (fingerprint / Face ID / device PIN where supported).
import { Router } from "express";
import {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { db, now, audit } from "../db.js";
import { config } from "../config.js";
import { requireAuth } from "../auth.js";
import { getConversation, lockConfig, addGrant, wrap, HttpError } from "../access.js";
import { hashPassword, verifyPassword, randomToken, asInt, passwordProblem, totpVerify, limiters } from "../security.js";

export const locksRouter = Router();
locksRouter.use(requireAuth);

const PIN_RE = /^\d{4,6}$/;
const LOCKOUT_STEPS = [[5, 5 * 60_000], [8, 30 * 60_000], [12, 6 * 3600_000]];   // after N failures, lock verification for T ms

function throttled(cfg) {
  if (cfg.pin_locked_until && cfg.pin_locked_until > now()) {
    const mins = Math.ceil((cfg.pin_locked_until - now()) / 60_000);
    throw new HttpError(429, `Too many incorrect attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`, { retryAfterMs: cfg.pin_locked_until - now() });
  }
}
function recordFailure(userId, ip) {
  const cfg = lockConfig(userId), n = cfg.pin_fail + 1;
  const step = [...LOCKOUT_STEPS].reverse().find(([k]) => n >= k);
  db.prepare("UPDATE lock_config SET pin_fail=?, pin_locked_until=? WHERE user_id=?").run(n, step ? now() + step[1] : null, userId);
  audit(userId, "unlock_failed", `attempts=${n}`, ip);          // never logs the PIN or password
}
const recordSuccess = (userId) => db.prepare("UPDATE lock_config SET pin_fail=0, pin_locked_until=NULL WHERE user_id=?").run(userId);

function rp(req) {
  const origin = config.publicUrl ? new URL(config.publicUrl).origin : `${req.protocol}://${req.get("host")}`;
  return { rpID: new URL(origin).hostname, origin, rpName: "RY" };
}
const credList = (userId) => db.prepare("SELECT id, label, created_at, transports FROM webauthn_credentials WHERE user_id=?").all(userId);

locksRouter.get("/status", (req, res) => {
  const cfg = lockConfig(req.user.id);
  res.json({
    hasPin: !!cfg.pin_hash, autoLockMin: cfg.auto_lock_min,
    lockedUntil: cfg.pin_locked_until && cfg.pin_locked_until > now() ? cfg.pin_locked_until : null,
    passkeys: credList(req.user.id).map((c) => ({ id: c.id, label: c.label, createdAt: c.created_at })),
    methods: ["password", ...(cfg.pin_hash ? ["pin"] : []), ...(credList(req.user.id).length ? ["webauthn"] : [])],
    twoFactor: !!req.user.totp_enabled,
  });
});

locksRouter.put("/settings", (req, res) => {
  const m = asInt(req.body?.autoLockMin, 10, 1, 24 * 60);
  lockConfig(req.user.id);
  db.prepare("UPDATE lock_config SET auto_lock_min=?, updated_at=? WHERE user_id=?").run(m, now(), req.user.id);
  res.json({ autoLockMin: m });
});

// Create or change the PIN. Changing requires the current PIN or the account password.
locksRouter.post("/pin", wrap((req, res) => {
  const { pin, current, password } = req.body || {};
  if (!PIN_RE.test(String(pin || ""))) throw new HttpError(400, "A PIN must be 4 to 6 digits.");
  const cfg = lockConfig(req.user.id); throttled(cfg);
  if (cfg.pin_hash) {
    const ok = (current && verifyPassword(String(current), cfg.pin_hash)) || (password && verifyPassword(String(password), req.user.password_hash));
    if (!ok) { recordFailure(req.user.id, req.ip); throw new HttpError(401, "Enter your current PIN or account password to change it."); }
  } else if (!password || !verifyPassword(String(password), req.user.password_hash)) {
    recordFailure(req.user.id, req.ip); throw new HttpError(401, "Confirm your account password to set a PIN.");
  }
  recordSuccess(req.user.id);
  db.prepare("UPDATE lock_config SET pin_hash=?, updated_at=? WHERE user_id=?").run(hashPassword(String(pin)), now(), req.user.id);
  audit(req.user.id, "pin_set", "", req.ip);
  res.json({ ok: true });
}));

// Recovery: prove account identity (password, plus authenticator code if 2FA is on) and choose a new PIN.
// Conversation contents are never exposed by recovery; conversations stay locked.
locksRouter.post("/pin/recover", wrap((req, res) => {
  const { password, code, newPin } = req.body || {};
  const cfg = lockConfig(req.user.id); throttled(cfg);
  if (!PIN_RE.test(String(newPin || ""))) throw new HttpError(400, "A PIN must be 4 to 6 digits.");
  const ok = verifyPassword(String(password || ""), req.user.password_hash) && (!req.user.totp_enabled || totpVerify(req.user.totp_secret, code));
  if (!ok) { recordFailure(req.user.id, req.ip); throw new HttpError(401, req.user.totp_enabled ? "Password or authenticator code is incorrect." : "Password is incorrect."); }
  recordSuccess(req.user.id);
  db.prepare("UPDATE lock_config SET pin_hash=?, updated_at=? WHERE user_id=?").run(hashPassword(String(newPin)), now(), req.user.id);
  db.prepare("DELETE FROM unlock_grants WHERE user_id=?").run(req.user.id);   // re-verify everywhere
  audit(req.user.id, "pin_recovered", "", req.ip);
  res.json({ ok: true });
}));

locksRouter.delete("/pin", wrap((req, res) => {
  const cfg = lockConfig(req.user.id);
  if (!verifyPassword(String(req.body?.password || ""), req.user.password_hash)) { recordFailure(req.user.id, req.ip); throw new HttpError(401, "Password is incorrect."); }
  db.prepare("UPDATE lock_config SET pin_hash=NULL WHERE user_id=?").run(req.user.id);
  res.json({ ok: true });
}));

// ---- lock / unlock ------------------------------------------------------------------
locksRouter.post("/conversations/:id/lock", wrap((req, res) => {
  const c = getConversation(req, req.params.id, { allowLocked: true });
  db.prepare("UPDATE conversations SET locked=1 WHERE id=?").run(c.id);
  db.prepare("DELETE FROM unlock_grants WHERE conversation_id=?").run(c.id);   // locking takes effect immediately everywhere
  audit(req.user.id, "conversation_locked", c.id, req.ip);
  res.json({ ok: true, locked: true });
}));

async function verifyMethod(req, method, body) {
  const cfg = lockConfig(req.user.id);
  if (method === "pin") {
    if (!cfg.pin_hash) throw new HttpError(400, "No PIN has been set.");
    return PIN_RE.test(String(body.pin || "")) && verifyPassword(String(body.pin), cfg.pin_hash);
  }
  if (method === "password") return verifyPassword(String(body.password || ""), req.user.password_hash);
  return false;
}

// permanent:true removes the lock itself; otherwise it just opens the conversation for this session (until inactivity timeout).
locksRouter.post("/conversations/:id/unlock", limiters.auth(), wrap(async (req, res) => {
  const c = getConversation(req, req.params.id, { allowLocked: true });
  if (!c.locked) return res.json({ ok: true, locked: false });
  const cfg = lockConfig(req.user.id); throttled(cfg);
  const method = String(req.body?.method || "");
  if (!(await verifyMethod(req, method, req.body || {}))) { recordFailure(req.user.id, req.ip); throw new HttpError(401, method === "pin" ? "Incorrect PIN." : "Incorrect password."); }
  recordSuccess(req.user.id);
  if (req.body?.permanent) { db.prepare("UPDATE conversations SET locked=0 WHERE id=?").run(c.id); db.prepare("DELETE FROM unlock_grants WHERE conversation_id=?").run(c.id); audit(req.user.id, "conversation_unlocked", c.id, req.ip); return res.json({ ok: true, locked: false }); }
  addGrant(req, c.id);
  res.json({ ok: true, locked: true, unlocked: true, autoLockMin: cfg.auto_lock_min });
}));

// Explicitly re-lock for this session right now (without changing the persistent lock).
locksRouter.post("/conversations/:id/relock", wrap((req, res) => {
  const c = getConversation(req, req.params.id, { allowLocked: true });
  db.prepare("DELETE FROM unlock_grants WHERE conversation_id=? AND token_hash=?").run(c.id, req.session.token_hash);
  res.json({ ok: true });
}));

// ---- WebAuthn (passkeys) --------------------------------------------------------------
const saveChallenge = (userId, purpose, challenge, conversationId = null) =>
  db.prepare("INSERT INTO webauthn_challenges (user_id, purpose, challenge, conversation_id, expires_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id, purpose) DO UPDATE SET challenge=excluded.challenge, conversation_id=excluded.conversation_id, expires_at=excluded.expires_at")
    .run(userId, purpose, challenge, conversationId, now() + 5 * 60_000);
function takeChallenge(userId, purpose) {
  const c = db.prepare("SELECT * FROM webauthn_challenges WHERE user_id=? AND purpose=?").get(userId, purpose);
  db.prepare("DELETE FROM webauthn_challenges WHERE user_id=? AND purpose=?").run(userId, purpose);   // single use
  if (!c || c.expires_at < now()) throw new HttpError(400, "That verification expired. Try again.");
  return c;
}

locksRouter.post("/webauthn/register/options", wrap(async (req, res) => {
  const { rpID, rpName } = rp(req);
  const opts = await generateRegistrationOptions({
    rpName, rpID, userName: req.user.email, userDisplayName: req.user.name, userID: new TextEncoder().encode(req.user.id),
    attestationType: "none",
    excludeCredentials: credList(req.user.id).map((c) => ({ id: c.id })),
    authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
  });
  saveChallenge(req.user.id, "register", opts.challenge);
  res.json(opts);
}));
locksRouter.post("/webauthn/register/verify", wrap(async (req, res) => {
  const { origin, rpID } = rp(req), ch = takeChallenge(req.user.id, "register");
  let v;
  try { v = await verifyRegistrationResponse({ response: req.body.response, expectedChallenge: ch.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }); }
  catch { throw new HttpError(400, "Couldn't verify that device."); }
  if (!v.verified) throw new HttpError(400, "Couldn't verify that device.");
  const { credential } = v.registrationInfo;
  db.prepare("INSERT INTO webauthn_credentials (id, user_id, public_key, counter, transports, label, created_at) VALUES (?,?,?,?,?,?,?)")
    .run(credential.id, req.user.id, Buffer.from(credential.publicKey), credential.counter, JSON.stringify(credential.transports || []), String(req.body.label || "This device").slice(0, 60), now());
  audit(req.user.id, "passkey_added", "", req.ip);
  res.json({ ok: true, passkeys: credList(req.user.id) });
}));
locksRouter.delete("/webauthn/:id", wrap((req, res) => {
  const r = db.prepare("DELETE FROM webauthn_credentials WHERE id=? AND user_id=?").run(req.params.id, req.user.id);
  r.changes ? res.json({ ok: true }) : res.status(404).json({ error: "Passkey not found." });
}));

locksRouter.post("/conversations/:id/webauthn/options", wrap(async (req, res) => {
  const c = getConversation(req, req.params.id, { allowLocked: true });
  throttled(lockConfig(req.user.id));
  const creds = credList(req.user.id);
  if (!creds.length) throw new HttpError(400, "No passkey is registered. Use your PIN or password instead.");
  const { rpID } = rp(req);
  const opts = await generateAuthenticationOptions({ rpID, userVerification: "required", allowCredentials: creds.map((x) => ({ id: x.id, transports: JSON.parse(x.transports || "[]") })) });
  saveChallenge(req.user.id, "auth", opts.challenge, c.id);
  res.json(opts);
}));
locksRouter.post("/conversations/:id/webauthn/verify", limiters.auth(), wrap(async (req, res) => {
  const c = getConversation(req, req.params.id, { allowLocked: true });
  const cfg = lockConfig(req.user.id); throttled(cfg);
  const ch = takeChallenge(req.user.id, "auth");
  if (ch.conversation_id !== c.id) throw new HttpError(400, "Verification mismatch.");
  const cred = db.prepare("SELECT * FROM webauthn_credentials WHERE id=? AND user_id=?").get(req.body?.response?.id, req.user.id);
  if (!cred) { recordFailure(req.user.id, req.ip); throw new HttpError(401, "Unknown passkey."); }
  const { origin, rpID } = rp(req);
  let v;
  try {
    v = await verifyAuthenticationResponse({
      response: req.body.response, expectedChallenge: ch.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
      credential: { id: cred.id, publicKey: new Uint8Array(cred.public_key), counter: cred.counter, transports: JSON.parse(cred.transports || "[]") },
    });
  } catch { recordFailure(req.user.id, req.ip); throw new HttpError(401, "Biometric verification failed."); }
  if (!v.verified) { recordFailure(req.user.id, req.ip); throw new HttpError(401, "Biometric verification failed."); }
  db.prepare("UPDATE webauthn_credentials SET counter=? WHERE id=?").run(v.authenticationInfo.newCounter, cred.id);
  recordSuccess(req.user.id);
  if (req.body?.permanent) { db.prepare("UPDATE conversations SET locked=0 WHERE id=?").run(c.id); db.prepare("DELETE FROM unlock_grants WHERE conversation_id=?").run(c.id); return res.json({ ok: true, locked: false }); }
  addGrant(req, c.id);
  res.json({ ok: true, locked: true, unlocked: true, autoLockMin: cfg.auto_lock_min });
}));
