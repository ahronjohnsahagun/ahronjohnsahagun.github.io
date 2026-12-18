// Tasks, calendar, conflicts, free time, time blocking, reminders, briefing, weekly plan, analytics, focus.
// Pure data logic over SQLite; used by both the REST routes and the assistant's tools, so what RY says it did is what is stored.
import { db, uid, now, getSettings } from "../db.js";
import { parseWhen, fmt, fmtTime, fmtDay, startOfDay, endOfDay, addDays, partsInTz, zonedToUtc, occurrences, nextOccurrence, validRecurrence, localIso } from "./time.js";

const tzOf = (userId) => getSettings(userId).timezone || "UTC";
export class PError extends Error { constructor(msg, extra = {}) { super(msg); this.extra = extra; this.status = extra.status || 400; } }

// ---- tasks ---------------------------------------------------------------------------------
const taskOut = (t, tz) => t && ({
  id: t.id, title: t.title, notes: t.notes, status: t.status, priority: t.priority, dueAt: t.due_at, dueLocal: t.due_at ? localIso(t.due_at, tz) : null,
  category: t.category, parentId: t.parent_id, recurrence: t.recurrence ? JSON.parse(t.recurrence) : null, estimateMin: t.estimate_min,
  completedAt: t.completed_at, createdAt: t.created_at, overdue: !!(t.due_at && t.status !== "done" && t.due_at < now()),
});
export function createTask(userId, a) {
  const tz = tzOf(userId), title = String(a.title || "").trim().slice(0, 300);
  if (!title) throw new PError("A task needs a title.");
  const due = a.due ? parseWhen(a.due, tz) : a.dueAt ?? null;
  if (a.due && due == null) throw new PError(`I couldn't understand the due date "${a.due}". Use a format like 2026-12-18 17:00.`);
  const parent = a.parentId ? db.prepare("SELECT id FROM tasks WHERE id=? AND user_id=?").get(a.parentId, userId) : null;
  if (a.parentId && !parent) throw new PError("Parent task not found.", { status: 404 });
  const id = uid(), t = now();
  db.prepare("INSERT INTO tasks (id,user_id,title,notes,status,priority,due_at,category,parent_id,recurrence,estimate_min,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(id, userId, title, String(a.notes || "").slice(0, 5000), "todo", clampPri(a.priority), due, String(a.category || "").slice(0, 60), parent?.id || null, a.recurrence ? JSON.stringify(validRecurrence(a.recurrence)) : null, a.estimateMin ? Math.max(1, Math.min(1440, Math.trunc(a.estimateMin))) : null, t, t);
  return getTask(userId, id);
}
const clampPri = (p) => Math.min(4, Math.max(1, Math.trunc(Number(p) || 2)));
export function getTask(userId, id) { const t = db.prepare("SELECT * FROM tasks WHERE id=? AND user_id=?").get(id, userId); if (!t) throw new PError("Task not found.", { status: 404 }); return taskOut(t, tzOf(userId)); }
export function listTasks(userId, f = {}) {
  const where = ["user_id=?"], args = [userId];
  if (f.status && f.status !== "all") { if (f.status === "open") where.push("status != 'done'"); else { where.push("status=?"); args.push(f.status); } }
  if (f.category) { where.push("category=?"); args.push(f.category); }
  if (f.parentId !== undefined) { where.push(f.parentId ? "parent_id=?" : "parent_id IS NULL"); if (f.parentId) args.push(f.parentId); }
  if (f.dueBefore) { where.push("due_at IS NOT NULL AND due_at < ?"); args.push(f.dueBefore); }
  if (f.overdue) { where.push("status != 'done' AND due_at IS NOT NULL AND due_at < ?"); args.push(now()); }
  if (f.q) { where.push("(title LIKE ? OR notes LIKE ?)"); args.push(`%${f.q}%`, `%${f.q}%`); }
  const tz = tzOf(userId);
  return db.prepare(`SELECT * FROM tasks WHERE ${where.join(" AND ")} ORDER BY status='done', priority, COALESCE(due_at, 9e15) LIMIT ?`).all(...args, f.limit || 500).map((t) => taskOut(t, tz));
}
export function updateTask(userId, id, a) {
  const cur = db.prepare("SELECT * FROM tasks WHERE id=? AND user_id=?").get(id, userId);
  if (!cur) throw new PError("Task not found.", { status: 404 });
  const tz = tzOf(userId), sets = [], vals = [];
  const set = (c, v) => { sets.push(`${c}=?`); vals.push(v); };
  if (a.title !== undefined) { const t = String(a.title).trim().slice(0, 300); if (!t) throw new PError("A task needs a title."); set("title", t); }
  if (a.notes !== undefined) set("notes", String(a.notes).slice(0, 5000));
  if (a.priority !== undefined) set("priority", clampPri(a.priority));
  if (a.category !== undefined) set("category", String(a.category).slice(0, 60));
  if (a.estimateMin !== undefined) set("estimate_min", a.estimateMin ? Math.max(1, Math.min(1440, Math.trunc(a.estimateMin))) : null);
  if (a.due !== undefined || a.dueAt !== undefined) { const d = a.due === null || a.dueAt === null || a.due === "" ? null : a.due !== undefined ? parseWhen(a.due, tz) : a.dueAt; if (a.due && d == null) throw new PError(`I couldn't understand the due date "${a.due}".`); set("due_at", d); }
  if (a.recurrence !== undefined) set("recurrence", a.recurrence ? JSON.stringify(validRecurrence(a.recurrence)) : null);
  let spawned = null;
  if (a.status !== undefined) {
    if (!["todo", "doing", "done"].includes(a.status)) throw new PError("Status must be todo, doing or done.");
    set("status", a.status); set("completed_at", a.status === "done" ? now() : null);
    // Completing a recurring task schedules the next occurrence.
    if (a.status === "done" && cur.status !== "done" && cur.recurrence && cur.due_at) {
      const next = nextOccurrence(cur.due_at, JSON.parse(cur.recurrence), tz, cur.due_at);
      if (next) spawned = createTask(userId, { title: cur.title, notes: cur.notes, priority: cur.priority, category: cur.category, dueAt: next, recurrence: JSON.parse(cur.recurrence), estimateMin: cur.estimate_min });
    }
  }
  if (!sets.length) throw new PError("Nothing to change.");
  db.prepare(`UPDATE tasks SET ${sets.join(",")}, updated_at=? WHERE id=? AND user_id=?`).run(...vals, now(), id, userId);
  return { task: getTask(userId, id), next: spawned };
}
export function deleteTask(userId, id) { const r = db.prepare("DELETE FROM tasks WHERE id=? AND user_id=?").run(id, userId); if (!r.changes) throw new PError("Task not found.", { status: 404 }); return true; }

// ---- events --------------------------------------------------------------------------------
const evOut = (e, tz) => ({
  id: e.id, title: e.title, notes: e.notes, location: e.location, startAt: e.start_at, endAt: e.end_at, startLocal: localIso(e.start_at, tz), endLocal: localIso(e.end_at, tz),
  allDay: !!e.all_day, recurrence: e.recurrence ? JSON.parse(e.recurrence) : null, kind: e.kind, source: e.source, cancelled: !!e.cancelled,
});
// Expand a series into concrete instances within [from,to). Instances carry `instanceStart` for per-occurrence reasoning.
export function eventsBetween(userId, from, to, { includeCancelled = false, excludeId = null } = {}) {
  const tz = tzOf(userId), out = [];
  const rows = db.prepare(`SELECT * FROM events WHERE user_id=? ${includeCancelled ? "" : "AND cancelled=0"} AND (recurrence IS NOT NULL OR (start_at < ? AND end_at > ?)) ${excludeId ? "AND id != ?" : ""}`).all(...[userId, to, from, ...(excludeId ? [excludeId] : [])]);
  for (const e of rows) {
    const dur = e.end_at - e.start_at, rec = e.recurrence ? JSON.parse(e.recurrence) : null;
    if (!rec) { out.push({ ...evOut(e, tz) }); continue; }
    for (const s of occurrences(e.start_at, rec, tz, from - dur, to)) out.push({ ...evOut(e, tz), startAt: s, endAt: s + dur, startLocal: localIso(s, tz), endLocal: localIso(s + dur, tz), occurrence: true });
  }
  return out.sort((a, b) => a.startAt - b.startAt);
}

// Problems a proposed time would cause. Never silently resolves anything: callers decide.
export function analyzeSlot(userId, { startAt, endAt, excludeId = null, allDay = false }) {
  const s = getSettings(userId), tz = s.timezone, issues = [];
  const near = eventsBetween(userId, startAt - 6 * 3600_000, endAt + 6 * 3600_000, { excludeId });
  const gap = (s.minGapMinutes ?? 10) * 60_000;
  for (const e of near) {
    if (e.allDay) continue;
    if (e.startAt < endAt && e.endAt > startAt) issues.push({ type: "overlap", with: { id: e.id, title: e.title, start: e.startLocal, end: e.endLocal }, message: `Overlaps with "${e.title}" (${fmtTime(e.startAt, tz)}–${fmtTime(e.endAt, tz)}).` });
    else if (!allDay && ((e.endAt <= startAt && startAt - e.endAt < gap) || (e.startAt >= endAt && e.startAt - endAt < gap))) issues.push({ type: "tight", with: { id: e.id, title: e.title }, message: `Only ${Math.round(Math.max(0, e.endAt <= startAt ? startAt - e.endAt : e.startAt - endAt) / 60000)} min from "${e.title}" (you prefer at least ${s.minGapMinutes}).` });
  }
  const ds = startOfDay(startAt, tz), de = endOfDay(startAt, tz);
  const dayEvents = eventsBetween(userId, ds, de, { excludeId }).filter((e) => !e.allDay);
  const mins = (dayEvents.reduce((a, e) => a + (e.endAt - e.startAt), 0) + (endAt - startAt)) / 60000;
  const [wh, wm] = s.workHours.start.split(":").map(Number), [eh, em] = s.workHours.end.split(":").map(Number);
  const workMin = (eh * 60 + em) - (wh * 60 + wm);
  if (!allDay && mins > Math.max(360, workMin * 0.8)) issues.push({ type: "overloaded", message: `That day would have ${(mins / 60).toFixed(1)} hours of scheduled time (your working day is ${(workMin / 60).toFixed(1)} h).` });
  const dow = partsInTz(startAt, tz).dow;
  if (!allDay && (!s.workHours.days.includes(dow))) issues.push({ type: "off_day", message: "That's outside your usual working days." });
  const dl = db.prepare("SELECT title, due_at FROM tasks WHERE user_id=? AND status!='done' AND due_at IS NOT NULL AND due_at BETWEEN ? AND ? ORDER BY due_at LIMIT 5").all(userId, ds, de + 86400_000);
  if (dl.length && mins > 300) issues.push({ type: "deadline", message: `Deadlines close by: ${dl.map((t) => `"${t.title}" (${fmt(t.due_at, tz)})`).join(", ")}.` });
  return issues;
}

export function createEvent(userId, a, { force = false } = {}) {
  const tz = tzOf(userId), title = String(a.title || "").trim().slice(0, 300);
  if (!title) throw new PError("An event needs a title.");
  const start = parseWhen(a.start ?? a.startAt, tz);
  if (start == null) throw new PError(`I couldn't understand the start time "${a.start ?? a.startAt}".`);
  let end = a.end || a.endAt ? parseWhen(a.end ?? a.endAt, tz) : start + (Number(a.durationMin) || 60) * 60_000;
  if (end == null) throw new PError(`I couldn't understand the end time "${a.end}".`);
  if (end <= start) throw new PError("The end must be after the start.");
  const allDay = !!a.allDay;
  const issues = analyzeSlot(userId, { startAt: start, endAt: end, allDay });
  const blocking = issues.filter((i) => i.type === "overlap");
  if (blocking.length && !force) throw new PError("That time conflicts with an existing event. Nothing was changed.", { conflicts: issues, alternatives: suggestSlots(userId, { durationMin: Math.round((end - start) / 60000), from: start, days: 5 }), status: 409 });
  const id = uid(), t = now();
  db.prepare("INSERT INTO events (id,user_id,title,notes,location,start_at,end_at,all_day,tz,recurrence,kind,source,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,'local',?,?)")
    .run(id, userId, title, String(a.notes || "").slice(0, 5000), String(a.location || "").slice(0, 300), start, end, allDay ? 1 : 0, tz, a.recurrence ? JSON.stringify(validRecurrence(a.recurrence)) : null, a.kind === "block" ? "block" : "event", t, t);
  return { event: evOut(db.prepare("SELECT * FROM events WHERE id=?").get(id), tz), warnings: issues };
}
export function getEvent(userId, id) { const e = db.prepare("SELECT * FROM events WHERE id=? AND user_id=?").get(id, userId); if (!e) throw new PError("Event not found.", { status: 404 }); return evOut(e, tzOf(userId)); }
export function updateEvent(userId, id, a, { force = false } = {}) {
  const cur = db.prepare("SELECT * FROM events WHERE id=? AND user_id=?").get(id, userId);
  if (!cur) throw new PError("Event not found.", { status: 404 });
  const tz = tzOf(userId);
  let start = cur.start_at, end = cur.end_at;
  if (a.start !== undefined || a.startAt !== undefined) { start = parseWhen(a.start ?? a.startAt, tz); if (start == null) throw new PError("I couldn't understand the new start time."); if (a.end === undefined && a.endAt === undefined) end = start + (cur.end_at - cur.start_at); }
  if (a.end !== undefined || a.endAt !== undefined) { end = parseWhen(a.end ?? a.endAt, tz); if (end == null) throw new PError("I couldn't understand the new end time."); }
  if (a.durationMin) end = start + a.durationMin * 60_000;
  if (end <= start) throw new PError("The end must be after the start.");
  if (start !== cur.start_at || end !== cur.end_at) {
    const issues = analyzeSlot(userId, { startAt: start, endAt: end, excludeId: id, allDay: !!cur.all_day });
    if (issues.some((i) => i.type === "overlap") && !force) throw new PError("That new time conflicts with another event. Nothing was changed.", { conflicts: issues, alternatives: suggestSlots(userId, { durationMin: Math.round((end - start) / 60000), from: start, days: 5, excludeId: id }), status: 409 });
  }
  db.prepare("UPDATE events SET title=?, notes=?, location=?, start_at=?, end_at=?, recurrence=?, updated_at=? WHERE id=? AND user_id=?").run(
    a.title !== undefined ? String(a.title).trim().slice(0, 300) || cur.title : cur.title, a.notes !== undefined ? String(a.notes).slice(0, 5000) : cur.notes, a.location !== undefined ? String(a.location).slice(0, 300) : cur.location,
    start, end, a.recurrence !== undefined ? (a.recurrence ? JSON.stringify(validRecurrence(a.recurrence)) : null) : cur.recurrence, now(), id, userId);
  return getEvent(userId, id);
}
export function cancelEvent(userId, id, { remove = false } = {}) {
  const r = remove ? db.prepare("DELETE FROM events WHERE id=? AND user_id=?").run(id, userId) : db.prepare("UPDATE events SET cancelled=1, updated_at=? WHERE id=? AND user_id=?").run(now(), id, userId);
  if (!r.changes) throw new PError("Event not found.", { status: 404 }); return true;
}

// ---- free time & suggestions --------------------------------------------------------------------
// Free slots inside the user's working hours/days, minus events and a buffer. Not "every empty slot".
export function freeSlots(userId, from, to, { minMin = 30, excludeId = null } = {}) {
  const s = getSettings(userId), tz = s.timezone, buf = (s.minGapMinutes ?? 10) * 60_000, out = [];
  const [wh, wm] = s.workHours.start.split(":").map(Number), [eh, em] = s.workHours.end.split(":").map(Number);
  const busy = eventsBetween(userId, from - 86400_000, to + 86400_000, { excludeId }).filter((e) => !e.allDay).map((e) => [e.startAt - buf, e.endAt + buf]).sort((a, b) => a[0] - b[0]);
  for (let d = startOfDay(from, tz); d < to; d = addDays(d, 1, tz)) {
    const p = partsInTz(d, tz);
    if (!s.workHours.days.includes(p.dow)) continue;
    let cur = Math.max(zonedToUtc(p.y, p.m, p.d, wh, wm, tz), from);
    const dayEnd = Math.min(zonedToUtc(p.y, p.m, p.d, eh, em, tz), to);
    for (const [bs, be] of busy) {
      if (be <= cur || bs >= dayEnd) continue;
      if (bs - cur >= minMin * 60_000) out.push({ start: cur, end: bs });
      cur = Math.max(cur, be);
    }
    if (dayEnd - cur >= minMin * 60_000) out.push({ start: cur, end: dayEnd });
  }
  return out.map((o) => ({ ...o, startLocal: localIso(o.start, tz), endLocal: localIso(o.end, tz), minutes: Math.round((o.end - o.start) / 60000) }));
}
export function suggestSlots(userId, { durationMin = 60, from = now(), days = 7, excludeId = null, limit = 5 }) {
  const tz = tzOf(userId), res = [];
  for (const f of freeSlots(userId, Math.max(from, now()), from + days * 86400_000, { minMin: durationMin, excludeId })) {
    res.push({ start: f.start, end: f.start + durationMin * 60_000, startLocal: localIso(f.start, tz), label: `${fmt(f.start, tz)} – ${fmtTime(f.start + durationMin * 60_000, tz)}` });
    if (res.length >= limit) break;
  }
  return res;
}

// Proposed time blocks for open tasks (NOT saved). The user approves, then createEvent(kind:'block') stores them.
export function proposeTimeBlocks(userId, { from = now(), days = 5, blockMin = 50, taskIds = null } = {}) {
  const s = getSettings(userId), tz = s.timezone;
  let tasks = listTasks(userId, { status: "open" }).filter((t) => !t.parentId || true);
  if (taskIds?.length) tasks = tasks.filter((t) => taskIds.includes(t.id));
  tasks.sort((a, b) => (a.priority - b.priority) || ((a.dueAt ?? 9e15) - (b.dueAt ?? 9e15)));
  const slots = freeSlots(userId, from, from + days * 86400_000, { minMin: 25 }).map((x) => ({ ...x }));
  const plan = [], unplaced = [], brk = (s.breakMinutes ?? 10) * 60_000;
  for (const t of tasks) {
    let need = (t.estimateMin || 60) * 60_000, placed = false; const parts = [];
    for (const sl of slots) {
      if (t.dueAt && sl.start >= t.dueAt) break;
      while (need > 0 && sl.end - sl.start >= 25 * 60_000) {
        const len = Math.min(need, blockMin * 60_000, sl.end - sl.start, t.dueAt ? Math.max(0, t.dueAt - sl.start) : Infinity);
        if (len < 20 * 60_000 && need > len) break;
        if (len <= 0) break;
        parts.push({ taskId: t.id, title: t.title, start: sl.start, end: sl.start + len, startLocal: localIso(sl.start, tz), endLocal: localIso(sl.start + len, tz) });
        sl.start += len + brk; need -= len;
      }
      if (need <= 0) { placed = true; break; }
    }
    if (placed) plan.push(...parts); else { plan.push(...parts); unplaced.push({ taskId: t.id, title: t.title, reason: t.dueAt ? "Not enough free time before its deadline." : "Not enough free working time in this window." }); }
  }
  return { blocks: plan.sort((a, b) => a.start - b.start), unplaced, note: "These are proposals. Nothing is added to your calendar until you approve." };
}

// ---- reminders -----------------------------------------------------------------------------------------
const remOut = (r, tz) => ({ id: r.id, title: r.title, notes: r.notes, remindAt: r.remind_at, remindLocal: localIso(r.remind_at, tz), recurrence: r.recurrence ? JSON.parse(r.recurrence) : null, status: r.status, taskId: r.task_id, eventId: r.event_id, firedCount: r.fired_count, lastFiredAt: r.last_fired_at });
export function createReminder(userId, a) {
  const tz = tzOf(userId), title = String(a.title || "").trim().slice(0, 300);
  if (!title) throw new PError("A reminder needs a title.");
  let at = a.at !== undefined ? parseWhen(a.at, tz) : a.remindAt ?? null;
  if (a.eventId && a.minutesBefore != null && at == null) { const e = getEvent(userId, a.eventId); at = e.startAt - Number(a.minutesBefore) * 60_000; }
  if (at == null) throw new PError(`I couldn't understand the reminder time "${a.at}". Use a format like 2026-12-18 19:00.`);
  if (at < now() - 60_000 && !a.recurrence) throw new PError("That time has already passed.");
  const id = uid();
  db.prepare("INSERT INTO reminders (id,user_id,title,notes,remind_at,recurrence,task_id,event_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(id, userId, title, String(a.notes || "").slice(0, 2000), at, a.recurrence ? JSON.stringify(validRecurrence(a.recurrence)) : null, a.taskId || null, a.eventId || null, now());
  // Read it back from the database: the caller reports what is actually stored (and scheduled — the scheduler polls this table).
  return remOut(db.prepare("SELECT * FROM reminders WHERE id=?").get(id), tz);
}
export function listReminders(userId, { status = "pending", limit = 200 } = {}) {
  const tz = tzOf(userId);
  return db.prepare(`SELECT * FROM reminders WHERE user_id=? ${status === "all" ? "" : "AND status=?"} ORDER BY remind_at LIMIT ?`).all(...[userId, ...(status === "all" ? [] : [status]), limit]).map((r) => remOut(r, tz));
}
export function cancelReminder(userId, id) { const r = db.prepare("UPDATE reminders SET status='cancelled' WHERE id=? AND user_id=? AND status IN ('pending','fired')").run(id, userId); if (!r.changes) throw new PError("Reminder not found.", { status: 404 }); return true; }
export function snoozeReminder(userId, id, minutes = 10) {
  const r = db.prepare("UPDATE reminders SET status='pending', remind_at=? WHERE id=? AND user_id=?").run(now() + Math.max(1, Math.min(10080, minutes)) * 60_000, id, userId);
  if (!r.changes) throw new PError("Reminder not found.", { status: 404 }); return remOut(db.prepare("SELECT * FROM reminders WHERE id=?").get(id), tzOf(userId));
}
export function dismissReminder(userId, id) { const r = db.prepare("UPDATE reminders SET status='dismissed' WHERE id=? AND user_id=?").run(id, userId); if (!r.changes) throw new PError("Reminder not found.", { status: 404 }); return true; }

// ---- briefing / weekly plan ------------------------------------------------------------------------------------
export function dailyBriefing(userId, atMs = now()) {
  const s = getSettings(userId), tz = s.timezone, ds = startOfDay(atMs, tz), de = endOfDay(atMs, tz);
  const events = eventsBetween(userId, ds, de);
  const open = listTasks(userId, { status: "open" });
  const dueToday = open.filter((t) => t.dueAt && t.dueAt >= ds && t.dueAt < de);
  const overdue = open.filter((t) => t.overdue);
  const upcoming = open.filter((t) => t.dueAt && t.dueAt >= de && t.dueAt < de + 3 * 86400_000);
  const reminders = listReminders(userId).filter((r) => r.remindAt >= ds && r.remindAt < de);
  const conflicts = [];
  const timed = events.filter((e) => !e.allDay);
  for (let i = 0; i < timed.length; i++) for (let j = i + 1; j < timed.length; j++) if (timed[j].startAt < timed[i].endAt) conflicts.push(`"${timed[i].title}" overlaps "${timed[j].title}"`);
  const free = freeSlots(userId, Math.max(ds, atMs), de, { minMin: 30 });
  const prio = [...overdue, ...dueToday, ...open.filter((t) => t.priority <= 2 && !dueToday.includes(t) && !overdue.includes(t))].slice(0, 5);
  const busyMin = timed.reduce((a, e) => a + (e.endAt - e.startAt), 0) / 60000;
  return { date: fmtDay(atMs, tz), timezone: tz, events, dueToday, overdue, upcoming, reminders, conflicts, freeBlocks: free.slice(0, 6), suggestedPriorities: prio, loadHours: +(busyMin / 60).toFixed(1), generatedAt: atMs };
}
export function weeklyPlan(userId, atMs = now()) {
  const s = getSettings(userId), tz = s.timezone, start = startOfDay(atMs, tz), end = addDays(start, 7, tz);
  const events = eventsBetween(userId, start, end);
  const days = [];
  for (let d = start; d < end; d = addDays(d, 1, tz)) {
    const de = addDays(d, 1, tz), evs = events.filter((e) => e.startAt >= d && e.startAt < de && !e.allDay);
    days.push({ day: fmtDay(d, tz), start: d, events: evs.length, hours: +(evs.reduce((a, e) => a + (e.endAt - e.startAt), 0) / 3600_000).toFixed(1), deadlines: listTasks(userId, { status: "open" }).filter((t) => t.dueAt >= d && t.dueAt < de).map((t) => t.title), free: freeSlots(userId, d, de, { minMin: 45 }).length });
  }
  const open = listTasks(userId, { status: "open" });
  return { range: `${fmt(start, tz, { hour: undefined, minute: undefined })} – ${fmt(end - 1, tz, { hour: undefined, minute: undefined })}`, days, busiest: [...days].sort((a, b) => b.hours - a.hours)[0], unfinished: open.filter((t) => !t.dueAt || t.dueAt < start).slice(0, 15), deadlines: open.filter((t) => t.dueAt >= start && t.dueAt < end), proposal: proposeTimeBlocks(userId, { from: Math.max(start, atMs), days: 7 }) };
}

// ---- analytics (real data only; no invented "scores") ------------------------------------------------------------
export function analytics(userId, atMs = now()) {
  const tz = tzOf(userId), all = db.prepare("SELECT * FROM tasks WHERE user_id=?").all(userId);
  const open = all.filter((t) => t.status !== "done"), done = all.filter((t) => t.status === "done");
  const weekStart = addDays(startOfDay(atMs, tz), -partsInTz(atMs, tz).dow, tz);
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const ws = addDays(weekStart, -7 * i, tz), we = addDays(ws, 7, tz);
    weeks.push({ weekStart: ws, label: fmt(ws, tz, { weekday: undefined, hour: undefined, minute: undefined }), completed: done.filter((t) => t.completed_at >= ws && t.completed_at < we).length, created: all.filter((t) => t.created_at >= ws && t.created_at < we).length });
  }
  const next7 = eventsBetween(userId, atMs, atMs + 7 * 86400_000).filter((e) => !e.allDay);
  const focus = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(actual_sec),0) s FROM focus_sessions WHERE user_id=? AND kind='focus' AND status='completed' AND started_at>=?").get(userId, weekStart);
  return {
    totals: { completed: done.length, pending: open.length, overdue: open.filter((t) => t.due_at && t.due_at < atMs).length, dueIn7Days: open.filter((t) => t.due_at && t.due_at >= atMs && t.due_at < atMs + 7 * 86400_000).length },
    completionRate: all.length ? +(done.length / all.length).toFixed(3) : null,
    weekly: weeks, priorityDistribution: [1, 2, 3, 4].map((p) => ({ priority: p, open: open.filter((t) => t.priority === p).length })),
    categories: Object.entries(open.reduce((m, t) => ((m[t.category || "Uncategorized"] = (m[t.category || "Uncategorized"] || 0) + 1), m), {})).map(([name, count]) => ({ name, count })),
    workload: { eventHoursNext7Days: +(next7.reduce((a, e) => a + (e.endAt - e.startAt), 0) / 3600_000).toFixed(1), estimatedTaskHoursOpen: +(open.reduce((a, t) => a + (t.estimate_min || 0), 0) / 60).toFixed(1), tasksWithoutEstimate: open.filter((t) => !t.estimate_min).length },
    focusThisWeek: { sessions: focus.n, minutes: Math.round(focus.s / 60) }, basedOn: `${all.length} task${all.length === 1 ? "" : "s"} you've created`,
  };
}

// ---- focus sessions ---------------------------------------------------------------------------------------------------------
export function startFocus(userId, { taskId = null, minutes, kind = "focus" } = {}) {
  const f = getSettings(userId).focus, planned = Math.round((minutes || (kind === "focus" ? f.focusMin : kind === "break" ? f.breakMin : f.longBreakMin)) * 60);
  if (taskId && !db.prepare("SELECT 1 FROM tasks WHERE id=? AND user_id=?").get(taskId, userId)) throw new PError("Task not found.", { status: 404 });
  db.prepare("UPDATE focus_sessions SET status='abandoned', ended_at=?, actual_sec=MIN(planned_sec, CAST((? - started_at)/1000 AS INTEGER)) WHERE user_id=? AND status='running'").run(now(), now(), userId);
  const id = uid();
  db.prepare("INSERT INTO focus_sessions (id,user_id,task_id,kind,planned_sec,started_at) VALUES (?,?,?,?,?,?)").run(id, userId, taskId, kind === "focus" ? "focus" : kind === "break" ? "break" : "long_break", Math.max(60, Math.min(4 * 3600, planned)), now());
  return db.prepare("SELECT * FROM focus_sessions WHERE id=?").get(id);
}
export function endFocus(userId, id, status = "completed") {
  const s = db.prepare("SELECT * FROM focus_sessions WHERE id=? AND user_id=?").get(id, userId);
  if (!s) throw new PError("Session not found.", { status: 404 });
  if (s.status !== "running") return s;
  const actual = Math.min(s.planned_sec, Math.max(0, Math.floor((now() - s.started_at) / 1000)));
  db.prepare("UPDATE focus_sessions SET status=?, actual_sec=?, ended_at=? WHERE id=?").run(status === "completed" ? "completed" : "abandoned", actual, now(), id);
  return db.prepare("SELECT * FROM focus_sessions WHERE id=?").get(id);
}
export function focusHistory(userId, limit = 50) {
  return db.prepare("SELECT f.*, t.title AS task_title FROM focus_sessions f LEFT JOIN tasks t ON t.id=f.task_id WHERE f.user_id=? ORDER BY f.started_at DESC LIMIT ?").all(userId, limit);
}
export { taskOut, evOut, remOut };
