// Notifications: in-app (stored + live SSE), Web Push (VAPID), optional email (SMTP). Plus the reminder scheduler.
// A reminder is only "set" once it is a row in `reminders`; this scheduler is what actually fires it.
import * as webpush from "web-push";
import nodemailer from "nodemailer";
import { db, uid, now, getSettings, saveSettings } from "../db.js";
import { config, pushConfigured, smtpConfigured } from "../config.js";
import { nextOccurrence, partsInTz, fmt, startOfDay, zonedToUtc } from "./time.js";
import { dailyBriefing, listTasks } from "./productivity.js";

if (pushConfigured()) webpush.setVapidDetails(config.push.subject, config.push.publicKey, config.push.privateKey);
const mailer = smtpConfigured() ? nodemailer.createTransport(config.smtp.url) : null;

const streams = new Map(); // userId -> Set<res>
export function subscribeStream(userId, res) {
  if (!streams.has(userId)) streams.set(userId, new Set());
  streams.get(userId).add(res);
  res.on("close", () => streams.get(userId)?.delete(res));
}
const emit = (userId, event, data) => { for (const res of streams.get(userId) || []) { try { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch {} } };

const recentCount = (userId) => db.prepare("SELECT COUNT(*) c FROM notifications WHERE user_id=? AND kind NOT IN ('reminder') AND created_at > ?").get(userId, now() - 3600_000).c;

// kind 'reminder' is always delivered; softer kinds (follow_up, briefing, deadline) respect the hourly cap.
export async function notify(userId, { kind, title, body = "", data = null, url = "/" }) {
  const s = getSettings(userId).notifications;
  if (kind !== "reminder" && recentCount(userId) >= (s.maxPerHour ?? 6)) return null;
  const id = uid(), delivered = [];
  if (s.inApp !== false) delivered.push("inApp");
  db.prepare("INSERT INTO notifications (id,user_id,kind,title,body,data,delivered,created_at) VALUES (?,?,?,?,?,?,?,?)").run(id, userId, kind, title.slice(0, 200), body.slice(0, 1000), data ? JSON.stringify(data) : null, "[]", now());
  emit(userId, "notification", { id, kind, title, body, data, createdAt: now() });
  if (s.push && pushConfigured()) {
    for (const sub of db.prepare("SELECT * FROM push_subscriptions WHERE user_id=?").all(userId)) {
      try { await webpush.sendNotification({ endpoint: sub.endpoint, keys: JSON.parse(sub.keys) }, JSON.stringify({ title, body, url, id }), { TTL: 3600 }); if (!delivered.includes("push")) delivered.push("push"); }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) db.prepare("DELETE FROM push_subscriptions WHERE id=?").run(sub.id); }
    }
  }
  if (s.email && mailer) {
    const u = db.prepare("SELECT email FROM users WHERE id=?").get(userId);
    try { await mailer.sendMail({ from: config.smtp.from, to: u.email, subject: `RY: ${title}`, text: `${title}\n\n${body}` }); delivered.push("email"); } catch {}
  }
  db.prepare("UPDATE notifications SET delivered=? WHERE id=?").run(JSON.stringify(delivered), id);
  return { id, delivered };
}

// ---- scheduler -------------------------------------------------------------------------------------------
let timer = null, busy = false;
export function startScheduler() {
  tick();
  timer = setInterval(tick, 15_000); timer.unref?.();
}
export function stopScheduler() { if (timer) clearInterval(timer); }

export async function tick(atMs = now()) {
  if (busy) return; busy = true;
  try { await fireReminders(atMs); await morningBriefings(atMs); await followUps(atMs); }
  catch (e) { console.error("[scheduler]", e.message); }
  finally { busy = false; }
}

async function fireReminders(atMs) {
  const due = db.prepare("SELECT * FROM reminders WHERE status='pending' AND remind_at <= ? ORDER BY remind_at LIMIT 100").all(atMs);
  for (const r of due) {
    // Claim atomically so two ticks (or two processes) can't fire the same reminder twice.
    const claimed = db.prepare("UPDATE reminders SET status='fired', fired_count=fired_count+1, last_fired_at=? WHERE id=? AND status='pending' AND remind_at=?").run(atMs, r.id, r.remind_at);
    if (!claimed.changes) continue;
    const late = atMs - r.remind_at;
    const tz = getSettings(r.user_id).timezone;
    await notify(r.user_id, { kind: "reminder", title: r.title, body: late > 10 * 60_000 ? `${r.notes ? r.notes + " — " : ""}(was due ${fmt(r.remind_at, tz)})` : r.notes, data: { reminderId: r.id, taskId: r.task_id, eventId: r.event_id } });
    if (r.recurrence) {
      const next = nextOccurrence(r.remind_at, JSON.parse(r.recurrence), tz, Math.max(atMs, r.remind_at));
      if (next) db.prepare("UPDATE reminders SET status='pending', remind_at=? WHERE id=?").run(next, r.id);
    }
  }
}

async function morningBriefings(atMs) {
  for (const u of db.prepare("SELECT id FROM users WHERE disabled=0").all()) {
    const s = getSettings(u.id);
    if (!s.notifications.morningBriefing) continue;
    const tz = s.timezone, p = partsInTz(atMs, tz), [h, m] = String(s.notifications.briefingTime || "07:30").split(":").map(Number);
    const target = zonedToUtc(p.y, p.m, p.d, h, m, tz), dayKey = `${p.y}-${p.m}-${p.d}`;
    if (atMs < target || atMs > target + 3 * 3600_000 || s._lastBriefing === dayKey) continue;
    saveSettings(u.id, { _lastBriefing: dayKey });
    const b = dailyBriefing(u.id, atMs);
    const lines = [`${b.events.length} event${b.events.length === 1 ? "" : "s"}, ${b.dueToday.length} due today${b.overdue.length ? `, ${b.overdue.length} overdue` : ""}.`];
    if (b.events[0]) lines.push(`First up: ${b.events[0].title} at ${fmt(b.events[0].startAt, tz, { weekday: undefined, month: undefined, day: undefined })}.`);
    if (b.conflicts.length) lines.push(`Heads-up: ${b.conflicts[0]}.`);
    await notify(u.id, { kind: "briefing", title: `Good morning — your day (${b.date})`, body: lines.join(" "), data: { briefing: true } });
  }
}

// At most one gentle digest per day about overdue tasks; users can turn it off (notifications.followUps = false).
async function followUps(atMs) {
  for (const u of db.prepare("SELECT id FROM users WHERE disabled=0").all()) {
    const s = getSettings(u.id);
    if (s.notifications.followUps === false) continue;
    const tz = s.timezone, p = partsInTz(atMs, tz), dayKey = `${p.y}-${p.m}-${p.d}`;
    if (p.h < 9 || p.h > 20 || s._lastFollowUp === dayKey) continue;
    const overdue = listTasks(u.id, { overdue: true, limit: 50 });
    if (!overdue.length) continue;
    saveSettings(u.id, { _lastFollowUp: dayKey });
    await notify(u.id, { kind: "follow_up", title: `${overdue.length} overdue task${overdue.length === 1 ? "" : "s"}`, body: overdue.slice(0, 3).map((t) => t.title).join(" · ") + (overdue.length > 3 ? " …" : ""), data: { followUp: true } });
  }
}

export const unreadCount = (userId) => db.prepare("SELECT COUNT(*) c FROM notifications WHERE user_id=? AND read=0").get(userId).c;
