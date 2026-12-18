// REST for tasks, calendar, reminders, focus, briefing/analytics and notifications.
// Business rules live in services/productivity.js (shared with the assistant's tools), so UI and chat behave identically.
import { Router } from "express";
import { db, uid, now, getSettings } from "../db.js";
import { config, pushConfigured } from "../config.js";
import { requireAuth } from "../auth.js";
import { wrap, HttpError } from "../access.js";
import { isId, asInt, clampStr } from "../security.js";
import * as P from "../services/productivity.js";
import { subscribeStream, unreadCount } from "../services/notify.js";
import { icsExport, icsImport } from "../services/ics.js";

export const productivityRouter = Router();
productivityRouter.use(requireAuth);
const uidOf = (req) => req.user.id;
const idParam = (req) => { if (!isId(req.params.id)) throw new HttpError(404, "Not found."); return req.params.id; };

// ---- tasks ----
productivityRouter.get("/tasks", wrap((req, res) => {
  const q = req.query;
  res.json({ tasks: P.listTasks(uidOf(req), { status: clampStr(q.status, 10) || "all", category: clampStr(q.category, 60) || undefined, q: clampStr(q.q, 100) || undefined, overdue: q.overdue === "1", limit: asInt(q.limit, 500, 1, 1000) }) });
}));
productivityRouter.post("/tasks", wrap((req, res) => res.status(201).json({ task: P.createTask(uidOf(req), req.body || {}) })));
productivityRouter.get("/tasks/:id", wrap((req, res) => res.json({ task: P.getTask(uidOf(req), idParam(req)) })));
productivityRouter.patch("/tasks/:id", wrap((req, res) => res.json(wrapResult("task", P.updateTask(uidOf(req), idParam(req), req.body || {})))));
productivityRouter.delete("/tasks/:id", wrap((req, res) => {
  if (req.body?.confirm !== true) throw new HttpError(400, "Deleting a task needs confirmation.");
  P.deleteTask(uidOf(req), idParam(req)); res.json({ ok: true });
}));
const wrapResult = (k, v) => (v && v.task ? v : { [k]: v });

// ---- events ----
productivityRouter.get("/events", wrap((req, res) => {
  const from = asInt(req.query.from, now() - 7 * 86400_000), to = asInt(req.query.to, from + 42 * 86400_000);
  if (to - from > 400 * 86400_000) throw new HttpError(400, "Choose a range of at most 400 days.");
  res.json({ events: P.eventsBetween(uidOf(req), from, to) });
}));
productivityRouter.post("/events/check", wrap((req, res) => {
  const b = req.body || {}, s = asInt(b.startAt, NaN), e = asInt(b.endAt, NaN);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) throw new HttpError(400, "Give a valid start and end.");
  res.json({ issues: P.analyzeSlot(uidOf(req), { startAt: s, endAt: e, excludeId: isId(b.excludeId) ? b.excludeId : null, allDay: !!b.allDay }) });
}));
productivityRouter.post("/events", wrap((req, res) => res.status(201).json(P.createEvent(uidOf(req), req.body || {}, { force: req.body?.force === true }))));
productivityRouter.patch("/events/:id", wrap((req, res) => res.json({ event: P.updateEvent(uidOf(req), idParam(req), req.body || {}, { force: req.body?.force === true }) })));
productivityRouter.delete("/events/:id", wrap((req, res) => {
  if (req.body?.confirm !== true) throw new HttpError(400, "Cancelling an event needs confirmation.");
  P.cancelEvent(uidOf(req), idParam(req), { remove: req.body.remove === true }); res.json({ ok: true });
}));
productivityRouter.get("/free-time", wrap((req, res) => {
  const from = asInt(req.query.from, now()), days = asInt(req.query.days, 7, 1, 30), dur = asInt(req.query.minutes, 60, 5, 600);
  res.json({ slots: P.suggestSlots(uidOf(req), { durationMin: dur, from, days, limit: asInt(req.query.limit, 8, 1, 30) }), free: P.freeSlots(uidOf(req), from, from + days * 86400_000, { minMin: dur }) });
}));
productivityRouter.post("/time-blocks/propose", wrap((req, res) => {
  const b = req.body || {};
  res.json(P.proposeTimeBlocks(uidOf(req), { from: asInt(b.from, now()), days: asInt(b.days, 5, 1, 14), blockMin: asInt(b.blockMin, 50, 15, 240), taskIds: Array.isArray(b.taskIds) ? b.taskIds.filter(isId) : null }));
}));
// The user approves proposals explicitly; each block goes through normal conflict detection.
productivityRouter.post("/time-blocks/accept", wrap((req, res) => {
  const blocks = Array.isArray(req.body?.blocks) ? req.body.blocks.slice(0, 50) : [];
  if (!blocks.length) throw new HttpError(400, "No blocks selected.");
  const created = [], failed = [];
  for (const b of blocks) {
    try { created.push(P.createEvent(uidOf(req), { title: b.title, startAt: asInt(b.start, NaN), endAt: asInt(b.end, NaN), kind: "block", notes: b.taskId ? `Task: ${b.taskId}` : "" }).event); }
    catch (e) { failed.push({ title: b.title, error: e.message }); }
  }
  res.json({ created, failed });
}));

// ---- reminders ----
productivityRouter.get("/reminders", wrap((req, res) => res.json({ reminders: P.listReminders(uidOf(req), { status: ["pending", "fired", "all"].includes(req.query.status) ? req.query.status : "pending" }) })));
productivityRouter.post("/reminders", wrap((req, res) => res.status(201).json({ reminder: P.createReminder(uidOf(req), req.body || {}) })));
productivityRouter.post("/reminders/:id/snooze", wrap((req, res) => res.json({ reminder: P.snoozeReminder(uidOf(req), idParam(req), asInt(req.body?.minutes, 10, 1, 10080)) })));
productivityRouter.post("/reminders/:id/dismiss", wrap((req, res) => { P.dismissReminder(uidOf(req), idParam(req)); res.json({ ok: true }); }));
productivityRouter.delete("/reminders/:id", wrap((req, res) => { P.cancelReminder(uidOf(req), idParam(req)); res.json({ ok: true }); }));

// ---- briefing / plan / analytics / focus ----
productivityRouter.get("/briefing", wrap((req, res) => res.json(P.dailyBriefing(uidOf(req)))));
productivityRouter.get("/weekly-plan", wrap((req, res) => res.json(P.weeklyPlan(uidOf(req)))));
productivityRouter.get("/analytics", wrap((req, res) => res.json(P.analytics(uidOf(req)))));
productivityRouter.get("/focus", wrap((req, res) => {
  const running = db.prepare("SELECT * FROM focus_sessions WHERE user_id=? AND status='running' ORDER BY started_at DESC LIMIT 1").get(uidOf(req));
  res.json({ running: running || null, history: P.focusHistory(uidOf(req), asInt(req.query.limit, 30, 1, 200)), settings: getSettings(uidOf(req)).focus, serverTime: now() });
}));
productivityRouter.post("/focus/start", wrap((req, res) => res.status(201).json({ session: P.startFocus(uidOf(req), { taskId: isId(req.body?.taskId) ? req.body.taskId : null, minutes: asInt(req.body?.minutes, 0, 0, 240) || undefined, kind: req.body?.kind }) })));
productivityRouter.post("/focus/:id/end", wrap((req, res) => res.json({ session: P.endFocus(uidOf(req), idParam(req), req.body?.status === "abandoned" ? "abandoned" : "completed") })));

// ---- calendar import/export (ICS) ----
productivityRouter.get("/calendar.ics", wrap((req, res) => {
  res.setHeader("Content-Type", "text/calendar; charset=utf-8"); res.setHeader("Content-Disposition", 'attachment; filename="ry-calendar.ics"');
  res.send(icsExport(uidOf(req)));
}));
productivityRouter.post("/calendar/import", wrap((req, res) => {
  const text = typeof req.body?.ics === "string" ? req.body.ics : "";
  if (!text || text.length > 5_000_000) throw new HttpError(400, "Provide the .ics file contents (max 5 MB).");
  res.json(icsImport(uidOf(req), text));
}));

// ---- notifications ----
export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);
notificationsRouter.get("/", wrap((req, res) => {
  const rows = db.prepare("SELECT id, kind, title, body, data, read, created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT ?").all(uidOf(req), asInt(req.query.limit, 50, 1, 200));
  res.json({ unread: unreadCount(uidOf(req)), notifications: rows.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, data: n.data ? JSON.parse(n.data) : null, read: !!n.read, createdAt: n.created_at })) });
}));
notificationsRouter.get("/stream", (req, res) => {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
  res.write(`event: hello\ndata: ${JSON.stringify({ unread: unreadCount(uidOf(req)) })}\n\n`);
  subscribeStream(uidOf(req), res);
  const ping = setInterval(() => res.write(": ping\n\n"), 20000); res.on("close", () => clearInterval(ping));
});
notificationsRouter.post("/read", wrap((req, res) => {
  if (req.body?.all === true) db.prepare("UPDATE notifications SET read=1 WHERE user_id=?").run(uidOf(req));
  else if (Array.isArray(req.body?.ids)) for (const id of req.body.ids.filter(isId).slice(0, 200)) db.prepare("UPDATE notifications SET read=1 WHERE id=? AND user_id=?").run(id, uidOf(req));
  res.json({ unread: unreadCount(uidOf(req)) });
}));
notificationsRouter.delete("/", wrap((req, res) => { db.prepare("DELETE FROM notifications WHERE user_id=?").run(uidOf(req)); res.json({ ok: true }); }));
notificationsRouter.get("/push/key", (req, res) => res.json({ configured: pushConfigured(), publicKey: pushConfigured() ? config.push.publicKey : null }));
notificationsRouter.post("/push/subscribe", wrap((req, res) => {
  if (!pushConfigured()) throw new HttpError(503, "Push notifications aren't configured on this server (VAPID keys missing).");
  const s = req.body?.subscription;
  if (!s || typeof s.endpoint !== "string" || !/^https:\/\//.test(s.endpoint) || s.endpoint.length > 1000 || !s.keys?.p256dh || !s.keys?.auth) throw new HttpError(400, "Invalid push subscription.");
  db.prepare("INSERT INTO push_subscriptions (id,user_id,endpoint,keys,created_at) VALUES (?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id, keys=excluded.keys").run(uid(), uidOf(req), s.endpoint, JSON.stringify({ p256dh: s.keys.p256dh, auth: s.keys.auth }), now());
  res.json({ ok: true });
}));
notificationsRouter.post("/push/unsubscribe", wrap((req, res) => { db.prepare("DELETE FROM push_subscriptions WHERE user_id=? AND endpoint=?").run(uidOf(req), clampStr(req.body?.endpoint, 1000)); res.json({ ok: true }); }));
