// Memory, settings, global search (command palette), integrations/capabilities, data export and usage.
import { Router } from "express";
import { db, uid, now, audit, getSettings, saveSettings, DEFAULT_SETTINGS } from "../db.js";
import { config, llmConfigured, imageConfigured, speechConfigured, searchConfigured, pushConfigured, smtpConfigured, googleConfigured } from "../config.js";
import { requireAuth } from "../auth.js";
import { wrap, HttpError, isReadable } from "../access.js";
import { clampStr, asInt, isId, encrypt, decrypt, randomToken, sha256 } from "../security.js";
import { validTz } from "../services/time.js";
import { storageUsage } from "../services/storage.js";
import { haveFfmpeg } from "../services/media.js";

export const dataRouter = Router();
dataRouter.use(requireAuth);
const U = (req) => req.user.id;

// ---------------- memory (user-approved only) ----------------
const memView = (m) => ({ id: m.id, content: m.content, category: m.category, status: m.status, createdAt: m.created_at, updatedAt: m.updated_at });
dataRouter.get("/memories", (req, res) => {
  res.json({ enabled: getSettings(U(req)).memoryEnabled, memories: db.prepare("SELECT * FROM memories WHERE user_id=? ORDER BY status='pending' DESC, updated_at DESC LIMIT 500").all(U(req)).map(memView) });
});
dataRouter.post("/memories", wrap((req, res) => {
  const content = clampStr(req.body?.content, 400).trim();
  if (!content) throw new HttpError(400, "Write what RY should remember.");
  const id = uid(), t = now();
  db.prepare("INSERT INTO memories (id,user_id,content,category,status,created_at,updated_at) VALUES (?,?,?,?, 'approved', ?,?)").run(id, U(req), content, clampStr(req.body?.category, 40) || "general", t, t);
  res.status(201).json({ memory: memView(db.prepare("SELECT * FROM memories WHERE id=?").get(id)) });
}));
const ownMem = (req) => { const m = isId(req.params.id) && db.prepare("SELECT * FROM memories WHERE id=? AND user_id=?").get(req.params.id, U(req)); if (!m) throw new HttpError(404, "Memory not found."); return m; };
dataRouter.post("/memories/:id/approve", wrap((req, res) => { const m = ownMem(req); db.prepare("UPDATE memories SET status='approved', updated_at=? WHERE id=?").run(now(), m.id); res.json({ ok: true }); }));
dataRouter.patch("/memories/:id", wrap((req, res) => {
  const m = ownMem(req), content = clampStr(req.body?.content, 400).trim();
  if (!content) throw new HttpError(400, "Memory text can't be empty.");
  db.prepare("UPDATE memories SET content=?, updated_at=? WHERE id=?").run(content, now(), m.id); res.json({ ok: true });
}));
dataRouter.delete("/memories/:id", wrap((req, res) => { const m = ownMem(req); db.prepare("DELETE FROM memories WHERE id=?").run(m.id); res.json({ ok: true }); }));
dataRouter.delete("/memories", wrap((req, res) => {
  if (req.body?.confirm !== true) throw new HttpError(400, "Clearing all memories needs confirmation.");
  res.json({ deleted: db.prepare("DELETE FROM memories WHERE user_id=?").run(U(req)).changes });
}));

// ---------------- settings (validated allowlist) ----------------
const ENUM = { tone: ["balanced", "warm", "concise", "formal", "playful"], responseLength: ["adaptive", "short", "detailed"], quality: ["high", "fast"], theme: ["light", "dark", "system"] };
const hhmm = (v) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const bool = (v) => typeof v === "boolean";
function cleanSettings(b) {
  const out = {};
  const put = (path, v) => { let o = out; const ks = path.split("."); for (const k of ks.slice(0, -1)) o = o[k] ??= {}; o[ks.at(-1)] = v; };
  const g = (path) => path.split(".").reduce((o, k) => o?.[k], b);
  const bad = (m) => { throw new HttpError(400, m); };
  for (const [k, vals] of Object.entries(ENUM)) if (g(k) !== undefined) vals.includes(g(k)) ? put(k, g(k)) : bad(`${k} must be one of ${vals.join(", ")}.`);
  if (g("language") !== undefined) /^(auto|[a-z]{2,3}(-[A-Za-z]{2,4})?)$/.test(g("language")) ? put("language", g("language")) : bad("Unknown language code.");
  if (g("timezone") !== undefined) validTz(g("timezone")) ? put("timezone", g("timezone")) : bad("Unknown timezone.");
  for (const k of ["breakMinutes", "minGapMinutes"]) if (g(k) !== undefined) put(k, asInt(g(k), 10, 0, 240));
  for (const k of ["memoryEnabled", "confirmConsequential"]) if (g(k) !== undefined) bool(g(k)) ? put(k, g(k)) : bad(`${k} must be true or false.`);
  if (g("workHours.start") !== undefined) hhmm(g("workHours.start")) ? put("workHours.start", g("workHours.start")) : bad("Work start must be HH:MM.");
  if (g("workHours.end") !== undefined) hhmm(g("workHours.end")) ? put("workHours.end", g("workHours.end")) : bad("Work end must be HH:MM.");
  if (g("workHours.days") !== undefined) { const d = g("workHours.days"); Array.isArray(d) && d.every((n) => Number.isInteger(n) && n >= 0 && n <= 6) ? put("workHours.days", [...new Set(d)].sort()) : bad("Work days must be numbers 0–6."); }
  for (const k of ["inApp", "push", "email", "morningBriefing", "followUps"]) if (g(`notifications.${k}`) !== undefined) bool(g(`notifications.${k}`)) ? put(`notifications.${k}`, g(`notifications.${k}`)) : bad(`notifications.${k} must be true or false.`);
  if (g("notifications.briefingTime") !== undefined) hhmm(g("notifications.briefingTime")) ? put("notifications.briefingTime", g("notifications.briefingTime")) : bad("Briefing time must be HH:MM.");
  if (g("notifications.maxPerHour") !== undefined) put("notifications.maxPerHour", asInt(g("notifications.maxPerHour"), 6, 1, 60));
  for (const [k, lo, hi] of [["focusMin", 1, 180], ["breakMin", 1, 60], ["longBreakMin", 1, 120], ["cycles", 1, 12]]) if (g(`focus.${k}`) !== undefined) put(`focus.${k}`, asInt(g(`focus.${k}`), DEFAULT_SETTINGS.focus[k], lo, hi));
  if (g("voice.rate") !== undefined) put("voice.rate", Math.min(2, Math.max(0.5, Number(g("voice.rate")) || 1)));
  for (const k of ["browserVoice", "serverVoice"]) if (g(`voice.${k}`) !== undefined) put(`voice.${k}`, clampStr(g(`voice.${k}`), 120));
  if (g("voice.autoSpeak") !== undefined) put("voice.autoSpeak", g("voice.autoSpeak") === true);
  if (g("model") !== undefined) put("model", clampStr(g("model"), 100));
  return out;
}
dataRouter.get("/settings", (req, res) => res.json({ settings: getSettings(U(req)) }));
dataRouter.put("/settings", wrap((req, res) => res.json({ settings: saveSettings(U(req), cleanSettings(req.body || {})) })));

// ---------------- global search / command palette backend ----------------
const likeEsc = (q) => "%" + q.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
dataRouter.get("/search", wrap((req, res) => {
  const q = clampStr(req.query.q, 120).trim(), u = U(req), lim = asInt(req.query.limit, 6, 1, 20);
  if (q.length < 2) return res.json({ q, results: {} });
  const like = likeEsc(q), out = {};
  const fts = q.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean).slice(0, 8).map((t) => `"${t}"*`).join(" ");
  // conversations: title hits always; content hits only for readable (unlocked) conversations
  const conv = new Map();
  for (const c of db.prepare("SELECT * FROM conversations WHERE user_id=? AND title LIKE ? ESCAPE '\\' ORDER BY last_message_at DESC LIMIT ?").all(u, like, lim)) conv.set(c.id, { id: c.id, title: c.title, locked: !!c.locked, archived: !!c.archived, snippet: null });
  if (fts) for (const h of db.prepare("SELECT conversation_id id, snippet(messages_fts, 0, '«', '»', ' … ', 18) snip FROM messages_fts WHERE messages_fts MATCH ? AND user_id=? ORDER BY rank LIMIT 60").all(fts, u)) {
    const c = db.prepare("SELECT * FROM conversations WHERE id=? AND user_id=?").get(h.id, u);
    if (!c || (c.locked && !isReadable(req, c))) continue;
    if (!conv.has(c.id) && conv.size < lim * 2) conv.set(c.id, { id: c.id, title: c.title, locked: !!c.locked, archived: !!c.archived, snippet: h.snip });
    else if (conv.has(c.id) && !conv.get(c.id).snippet) conv.get(c.id).snippet = h.snip;
  }
  out.conversations = [...conv.values()].slice(0, lim * 2);
  out.tasks = db.prepare("SELECT id,title,status,due_at FROM tasks WHERE user_id=? AND (title LIKE ? ESCAPE '\\' OR notes LIKE ? ESCAPE '\\') ORDER BY updated_at DESC LIMIT ?").all(u, like, like, lim).map((t) => ({ id: t.id, title: t.title, status: t.status, dueAt: t.due_at }));
  out.events = db.prepare("SELECT id,title,start_at FROM events WHERE user_id=? AND cancelled=0 AND (title LIKE ? ESCAPE '\\' OR notes LIKE ? ESCAPE '\\' OR location LIKE ? ESCAPE '\\') ORDER BY start_at DESC LIMIT ?").all(u, like, like, like, lim).map((e) => ({ id: e.id, title: e.title, startAt: e.start_at }));
  out.notes = db.prepare("SELECT id,title,substr(body,1,120) body FROM notes WHERE user_id=? AND (title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\') ORDER BY updated_at DESC LIMIT ?").all(u, like, like, lim);
  out.memories = db.prepare("SELECT id,content FROM memories WHERE user_id=? AND content LIKE ? ESCAPE '\\' LIMIT ?").all(u, like, lim);
  const lockedConvs = new Set(db.prepare("SELECT id FROM conversations WHERE user_id=? AND locked=1").all(u).filter((c) => !isReadable(req, c)).map((c) => c.id));
  out.files = db.prepare("SELECT id,name,kind,status,conversation_id FROM files WHERE user_id=? AND name LIKE ? ESCAPE '\\' ORDER BY created_at DESC LIMIT ?").all(u, like, lim * 2).filter((f) => !lockedConvs.has(f.conversation_id)).slice(0, lim).map((f) => ({ id: f.id, name: f.name, kind: f.kind, status: f.status }));
  out.fileContent = fts ? db.prepare("SELECT c.file_id id, f.name, c.locator, f.conversation_id cid, snippet(chunks_fts, 0, '«', '»', ' … ', 18) snip FROM chunks_fts JOIN file_chunks c ON c.id=chunks_fts.rowid JOIN files f ON f.id=c.file_id WHERE chunks_fts MATCH ? AND c.user_id=? ORDER BY rank LIMIT ?").all(fts, u, lim * 3).filter((h) => !lockedConvs.has(h.cid)).slice(0, lim).map((h) => ({ id: h.id, name: h.name, locator: h.locator, snippet: h.snip })) : [];
  out.documents = db.prepare("SELECT id,title,format FROM documents WHERE user_id=? AND title LIKE ? ESCAPE '\\' LIMIT ?").all(u, like, lim);
  out.images = db.prepare("SELECT id,prompt FROM images WHERE user_id=? AND status='done' AND prompt LIKE ? ESCAPE '\\' LIMIT ?").all(u, like, lim).map((i) => ({ id: i.id, prompt: i.prompt.slice(0, 120) }));
  out.projects = db.prepare("SELECT id,title,kind FROM projects WHERE user_id=? AND title LIKE ? ESCAPE '\\' LIMIT ?").all(u, like, lim);
  res.json({ q, results: out, note: lockedConvs.size ? "Locked conversations only match by title until unlocked." : undefined });
}));

// ---------------- capabilities (what really works on this server) ----------------
dataRouter.get("/capabilities", (req, res) => {
  res.json({
    ai: { configured: llmConfigured(), provider: config.llm.provider || null }, images: { configured: imageConfigured(), provider: config.image.provider || null },
    speech: { server: speechConfigured(), browser: "depends on your browser" }, webSearch: { configured: searchConfigured(), provider: config.search.provider || null },
    codeRunner: { remote: !!config.codeRunner.url, browserJs: true, browserPython: "Pyodide (loaded in your browser on demand)" },
    push: { configured: pushConfigured() }, email: { configured: smtpConfigured() }, googleCalendar: { configured: googleConfigured() },
    media: { ffmpeg: haveFfmpeg() }, limits: { uploadMb: config.limits.uploadMb, quotaMb: config.limits.userQuotaBytes / 1048576, maxFilesPerMessage: config.limits.maxFilesPerMessage },
  });
});

// ---------------- Google Calendar (read-only pull; only available when the operator configured OAuth credentials) ----------------
export const integrationsRouter = Router();
integrationsRouter.use(requireAuth);
const GOOGLE_SCOPE = "https://www.googleapis.com/auth/calendar.readonly";
const redirectUri = (req) => `${(config.publicUrl || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "")}/api/integrations/google/callback`;
const oauthStates = new Map();   // state hash -> { userId, exp }
const gRow = (u) => db.prepare("SELECT * FROM integrations WHERE user_id=? AND provider='google'").get(u);

integrationsRouter.get("/", (req, res) => {
  const g = gRow(U(req));
  res.json({ integrations: [
    { id: "ics", name: "Calendar file (.ics)", available: true, connected: false, description: "Import or export events with any calendar app that supports .ics files." },
    ...(googleConfigured() ? [{ id: "google", name: "Google Calendar", available: true, connected: !!g, description: "Read-only: imports your Google events into RY's calendar so conflicts are detected. RY never edits your Google calendar.", lastSync: g ? JSON.parse(g.meta || "{}").lastSync || null : null }] : []),
  ], unavailable: googleConfigured() ? [] : [{ id: "google", name: "Google Calendar", reason: "The server administrator hasn't configured Google OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET)." }] });
});
integrationsRouter.post("/google/start", wrap((req, res) => {
  if (!googleConfigured()) throw new HttpError(503, "Google Calendar isn't configured on this server.");
  const state = randomToken(24); oauthStates.set(sha256(state), { userId: U(req), exp: now() + 10 * 60_000 });
  const p = new URLSearchParams({ client_id: config.google.clientId, redirect_uri: redirectUri(req), response_type: "code", scope: GOOGLE_SCOPE, access_type: "offline", prompt: "consent", state });
  res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${p}` });
}));
integrationsRouter.get("/google/callback", wrap(async (req, res) => {
  const st = oauthStates.get(sha256(String(req.query.state || "")));
  oauthStates.delete(sha256(String(req.query.state || "")));
  for (const [k, v] of oauthStates) if (v.exp < now()) oauthStates.delete(k);
  if (!st || st.exp < now() || st.userId !== U(req)) return res.redirect("/#/settings?google=failed");
  if (req.query.error || !req.query.code) return res.redirect("/#/settings?google=denied");
  try {
    const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(15000),
      body: new URLSearchParams({ code: String(req.query.code), client_id: config.google.clientId, client_secret: config.google.clientSecret, redirect_uri: redirectUri(req), grant_type: "authorization_code" }) });
    if (!r.ok) return res.redirect("/#/settings?google=failed");
    const j = await r.json();
    const tokens = { access: j.access_token, refresh: j.refresh_token, expiresAt: now() + (j.expires_in || 3600) * 1000 };
    if (!tokens.refresh && gRow(U(req))) tokens.refresh = JSON.parse(decrypt(gRow(U(req)).tokens_enc)).refresh;
    db.prepare("INSERT INTO integrations (id,user_id,provider,tokens_enc,scope,meta,created_at) VALUES (?,?,'google',?,?,?,?) ON CONFLICT(user_id,provider) DO UPDATE SET tokens_enc=excluded.tokens_enc, scope=excluded.scope").run(uid(), U(req), encrypt(JSON.stringify(tokens)), GOOGLE_SCOPE, "{}", now());
    audit(U(req), "integration.google.connect", "", req.ip);
    res.redirect("/#/settings?google=connected");
  } catch { res.redirect("/#/settings?google=failed"); }
}));
async function googleToken(userId) {
  const row = gRow(userId); if (!row) throw new HttpError(400, "Google Calendar isn't connected.");
  const t = JSON.parse(decrypt(row.tokens_enc));
  if (t.expiresAt > now() + 60_000) return t.access;
  if (!t.refresh) throw new HttpError(401, "Google access expired. Please reconnect.");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(15000),
    body: new URLSearchParams({ client_id: config.google.clientId, client_secret: config.google.clientSecret, refresh_token: t.refresh, grant_type: "refresh_token" }) });
  if (!r.ok) { if (r.status === 400 || r.status === 401) db.prepare("DELETE FROM integrations WHERE user_id=? AND provider='google'").run(userId); throw new HttpError(401, "Google access was revoked or expired. Please reconnect."); }
  const j = await r.json();
  db.prepare("UPDATE integrations SET tokens_enc=? WHERE user_id=? AND provider='google'").run(encrypt(JSON.stringify({ ...t, access: j.access_token, expiresAt: now() + (j.expires_in || 3600) * 1000 })), userId);
  return j.access_token;
}
integrationsRouter.post("/google/sync", wrap(async (req, res) => {
  const tz = getSettings(U(req)).timezone, token = await googleToken(U(req));
  const min = new Date(now() - 30 * 86400_000).toISOString(), max = new Date(now() + 180 * 86400_000).toISOString();
  let pageToken = "", imported = 0, updated = 0, removed = 0, pages = 0;
  const upsert = db.prepare("INSERT INTO events (id,user_id,title,notes,location,start_at,end_at,all_day,tz,recurrence,kind,source,external_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,NULL,'event','google',?,?,?) ON CONFLICT(user_id,source,external_id) WHERE external_id IS NOT NULL DO UPDATE SET title=excluded.title, notes=excluded.notes, location=excluded.location, start_at=excluded.start_at, end_at=excluded.end_at, all_day=excluded.all_day, cancelled=0, updated_at=excluded.updated_at");
  do {
    const p = new URLSearchParams({ singleEvents: "true", orderBy: "startTime", timeMin: min, timeMax: max, maxResults: "250", ...(pageToken ? { pageToken } : {}), showDeleted: "true" });
    const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${p}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new HttpError(502, `Google Calendar returned an error (${r.status}).`);
    const j = await r.json();
    for (const e of j.items || []) {
      if (e.status === "cancelled") { removed += db.prepare("DELETE FROM events WHERE user_id=? AND source='google' AND external_id=?").run(U(req), e.id).changes; continue; }
      const allDay = !!e.start?.date, s = Date.parse(e.start?.dateTime || e.start?.date + "T00:00:00Z"), en = Date.parse(e.end?.dateTime || e.end?.date + "T00:00:00Z");
      if (!Number.isFinite(s) || !Number.isFinite(en)) continue;
      const existed = db.prepare("SELECT 1 FROM events WHERE user_id=? AND source='google' AND external_id=?").get(U(req), e.id);
      upsert.run(uid(), U(req), clampStr(e.summary, 300) || "(no title)", clampStr(e.description, 5000), clampStr(e.location, 300), s, Math.max(en, s + 60000), allDay ? 1 : 0, tz, e.id, now(), now());
      existed ? updated++ : imported++;
    }
    pageToken = j.nextPageToken || ""; pages++;
  } while (pageToken && pages < 20);
  const meta = { lastSync: now() };
  db.prepare("UPDATE integrations SET meta=? WHERE user_id=? AND provider='google'").run(JSON.stringify(meta), U(req));
  res.json({ imported, updated, removed, partial: !!pageToken, note: "Google events are copied into RY (read-only). Changes made in RY are never sent to Google." });
}));
integrationsRouter.delete("/google", wrap(async (req, res) => {
  if (req.body?.confirm !== true) throw new HttpError(400, "Disconnecting needs confirmation.");
  const row = gRow(U(req));
  if (row) { try { const t = JSON.parse(decrypt(row.tokens_enc)); await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: t.refresh || t.access }), signal: AbortSignal.timeout(8000) }); } catch {} }
  db.prepare("DELETE FROM integrations WHERE user_id=? AND provider='google'").run(U(req));
  let removed = 0;
  if (req.body?.removeEvents === true) removed = db.prepare("DELETE FROM events WHERE user_id=? AND source='google'").run(U(req)).changes;
  res.json({ ok: true, removedEvents: removed });
}));

// ---------------- export & usage ----------------
dataRouter.get("/export", wrap((req, res) => {
  const u = U(req);
  const convs = db.prepare("SELECT * FROM conversations WHERE user_id=?").all(u);
  const readable = convs.filter((c) => !c.locked || isReadable(req, c)), withheld = convs.length - readable.length;
  const data = {
    exportedAt: new Date().toISOString(), account: { email: req.user.email, name: req.user.name }, profile: db.prepare("SELECT preferred_name, gender, gender_text FROM profiles WHERE user_id=?").get(u) || null,
    settings: getSettings(u),
    conversations: readable.map((c) => ({ id: c.id, title: c.title, createdAt: c.created_at, archived: !!c.archived, pinned: !!c.pinned, messages: db.prepare("SELECT role, content, created_at FROM messages WHERE conversation_id=? AND role IN ('user','assistant') ORDER BY seq").all(c.id) })),
    withheldLockedConversations: withheld,
    tasks: db.prepare("SELECT title, notes, status, priority, due_at, category, created_at FROM tasks WHERE user_id=?").all(u),
    events: db.prepare("SELECT title, notes, location, start_at, end_at, recurrence FROM events WHERE user_id=? AND cancelled=0").all(u),
    reminders: db.prepare("SELECT title, remind_at, status FROM reminders WHERE user_id=?").all(u),
    notes: db.prepare("SELECT title, body, created_at FROM notes WHERE user_id=?").all(u),
    memories: db.prepare("SELECT content, category, status FROM memories WHERE user_id=?").all(u),
    note: withheld ? `${withheld} locked conversation(s) were not included. Unlock them and export again to include them. Uploaded files are not included in this export.` : "Uploaded files are not included in this export.",
  };
  audit(u, "data.export", "", req.ip);
  res.set({ "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="ry-export.json"', "Cache-Control": "no-store" }).send(JSON.stringify(data, null, 2));
}));
dataRouter.get("/usage", (req, res) => {
  const u = U(req), since = now() - 30 * 86400_000;
  const t = db.prepare("SELECT COALESCE(SUM(tokens_in),0) tin, COALESCE(SUM(tokens_out),0) tout, COUNT(*) calls FROM usage WHERE user_id=? AND created_at>?").get(u, since);
  res.json({ storage: storageUsage(u), last30Days: { modelCalls: t.calls, inputTokens: t.tin, outputTokens: t.tout },
    counts: { conversations: db.prepare("SELECT COUNT(*) c FROM conversations WHERE user_id=?").get(u).c, messages: db.prepare("SELECT COUNT(*) c FROM messages WHERE user_id=?").get(u).c } });
});
