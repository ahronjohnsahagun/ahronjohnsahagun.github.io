import test from "node:test";
import assert from "node:assert/strict";
import { bootEnv } from "./helpers.js";
bootEnv();
const { db, uid, now, saveSettings } = await import("../server/db.js");
const T = await import("../server/services/time.js");
const P = await import("../server/services/productivity.js");
const N = await import("../server/services/notify.js");

const mkUser = (tz = "Asia/Manila") => { const id = uid(); db.prepare("INSERT INTO users (id,email,name,password_hash,created_at) VALUES (?,?,?,?,?)").run(id, id + "@t.co", "T", "x", now()); saveSettings(id, { timezone: tz }); return id; };
const iso = (ms) => new Date(ms).toISOString();

test("timezone conversion: fixed and DST zones", () => {
  assert.equal(iso(T.parseWhen("2026-12-18 19:00", "Asia/Manila")), "2026-12-18T11:00:00.000Z");
  assert.equal(iso(T.parseWhen("2026-07-01 09:00", "America/New_York")), "2026-07-01T13:00:00.000Z");
  assert.equal(iso(T.parseWhen("2026-12-01 09:00", "America/New_York")), "2026-12-01T14:00:00.000Z");
  assert.equal(iso(T.parseWhen("2026-12-18T19:00:00+08:00", "UTC")), "2026-12-18T11:00:00.000Z");
  assert.equal(T.parseWhen("next friday-ish", "UTC"), null);
});
test("weekly recurrence keeps 9:00 wall-clock across the US DST change", () => {
  const start = T.parseWhen("2026-03-02 09:00", "America/New_York");
  const occ = [...T.occurrences(start, { freq: "weekly", interval: 1 }, "America/New_York", start, start + 20 * 86400_000)].map(iso);
  assert.deepEqual(occ, ["2026-03-02T14:00:00.000Z", "2026-03-09T13:00:00.000Z", "2026-03-16T13:00:00.000Z"]);
});
test("monthly on the 31st clamps to month end; weekly byday; count and until", () => {
  const s = T.parseWhen("2026-01-31 10:00", "UTC");
  const m = [...T.occurrences(s, { freq: "monthly", interval: 1, count: 4 }, "UTC", s, s + 400 * 86400_000)].map((x) => iso(x).slice(0, 10));
  assert.deepEqual(m, ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  const mon = T.parseWhen("2026-12-14 08:00", "UTC"); // Monday
  const w = [...T.occurrences(mon, { freq: "weekly", interval: 1, byday: [1, 3, 5] }, "UTC", mon, mon + 8 * 86400_000)].map((x) => iso(x).slice(0, 10));
  assert.deepEqual(w, ["2026-12-14", "2026-12-16", "2026-12-18", "2026-12-21"]);
});

test("events: overlap is refused (nothing stored), alternatives offered, force allowed, tight gaps warned", () => {
  const u = mkUser(); const day = "2099-03-10";   // far future, a Tuesday
  P.createEvent(u, { title: "Standup", start: `${day} 10:00`, end: `${day} 10:30` });
  assert.throws(() => P.createEvent(u, { title: "Clash", start: `${day} 10:15`, durationMin: 30 }), (e) => e.status === 409 && e.extra.conflicts.some((c) => c.type === "overlap") && e.extra.alternatives.length > 0);
  assert.equal(db.prepare("SELECT COUNT(*) c FROM events WHERE user_id=?").get(u).c, 1, "conflicting event was NOT silently stored");
  const tight = P.createEvent(u, { title: "Right after", start: `${day} 10:35`, durationMin: 30 });
  assert.ok(tight.warnings.some((w) => w.type === "tight"));
  P.createEvent(u, { title: "Forced", start: `${day} 10:10`, durationMin: 10 }, { force: true });
  assert.equal(db.prepare("SELECT COUNT(*) c FROM events WHERE user_id=?").get(u).c, 3);
});
test("moving an event is also conflict-checked and never overwrites", () => {
  const u = mkUser(); const day = "2099-03-11";
  const a = P.createEvent(u, { title: "A", start: `${day} 09:00`, durationMin: 60 }).event;
  P.createEvent(u, { title: "B", start: `${day} 14:00`, durationMin: 60 });
  assert.throws(() => P.updateEvent(u, a.id, { start: `${day} 14:30` }), (e) => e.status === 409);
  assert.equal(P.getEvent(u, a.id).startLocal, `${day}T09:00`);
  assert.equal(P.updateEvent(u, a.id, { start: `${day} 16:00` }).startLocal, `${day}T16:00`);
});
test("free slots respect working hours, weekends and buffers", () => {
  const u = mkUser("UTC"); saveSettings(u, { workHours: { start: "09:00", end: "17:00", days: [1, 2, 3, 4, 5] }, minGapMinutes: 15 });
  P.createEvent(u, { title: "Mtg", start: "2099-03-12 12:00", durationMin: 60 });   // Thursday
  const from = T.parseWhen("2099-03-12 00:00", "UTC");
  const f = P.freeSlots(u, from, from + 86400_000, { minMin: 30 });
  assert.deepEqual(f.map((s) => [s.startLocal.slice(11), s.endLocal.slice(11)]), [["09:00", "11:45"], ["13:15", "17:00"]]);
  assert.deepEqual(P.freeSlots(u, T.parseWhen("2099-03-14 00:00", "UTC"), T.parseWhen("2099-03-15 00:00", "UTC")), [], "Saturday has no working slots");
});
test("recurring events expand into the calendar window", () => {
  const u = mkUser("UTC");
  P.createEvent(u, { title: "Gym", start: "2099-03-02 07:00", durationMin: 45, recurrence: { freq: "weekly", byday: [1, 3] } });
  const evs = P.eventsBetween(u, T.parseWhen("2099-03-02 00:00", "UTC"), T.parseWhen("2099-03-10 00:00", "UTC"));
  assert.deepEqual(evs.map((e) => e.startLocal.slice(0, 10)), ["2099-03-02", "2099-03-04", "2099-03-09"]);
});

test("reminders: stored, fired once by the scheduler, recorded as a notification; recurring ones reschedule; double ticks don't double-fire", async () => {
  const u = mkUser("UTC");
  const r = P.createReminder(u, { title: "Study", at: iso(now() + 60_000) });
  assert.equal(db.prepare("SELECT status FROM reminders WHERE id=?").get(r.id).status, "pending");
  await N.tick(now() + 30_000);
  assert.equal(db.prepare("SELECT status FROM reminders WHERE id=?").get(r.id).status, "pending", "not early");
  await Promise.all([N.tick(now() + 61_000), N.tick(now() + 61_000)]);
  assert.equal(db.prepare("SELECT status, fired_count FROM reminders WHERE id=?").get(r.id).fired_count, 1);
  assert.equal(db.prepare("SELECT COUNT(*) c FROM notifications WHERE user_id=? AND kind='reminder'").get(u).c, 1);
  const rec = P.createReminder(u, { title: "Daily", at: iso(now() + 5000), recurrence: { freq: "daily" } });
  await N.tick(now() + 6000);
  const row = db.prepare("SELECT * FROM reminders WHERE id=?").get(rec.id);
  assert.equal(row.status, "pending"); assert.ok(row.remind_at > now() + 80000_000 - 1000, "rescheduled ~24h later");
  assert.throws(() => P.createReminder(u, { title: "Past", at: "2001-01-01 10:00" }), /already passed/);
  assert.throws(() => P.createReminder(u, { title: "Bad", at: "someday" }), /couldn't understand/);
});
test("snooze/dismiss/cancel", () => {
  const u = mkUser(); const r = P.createReminder(u, { title: "x", at: iso(now() + 3600_000) });
  assert.ok(P.snoozeReminder(u, r.id, 30).remindAt > now() + 29 * 60_000);
  P.dismissReminder(u, r.id); assert.equal(P.listReminders(u).length, 0);
});

test("tasks: CRUD, subtasks, overdue, recurring completion spawns the next", () => {
  const u = mkUser("UTC");
  const t = P.createTask(u, { title: "Report", due: "2020-01-01 10:00", priority: 1, estimateMin: 90 });
  assert.ok(t.overdue);
  const sub = P.createTask(u, { title: "Outline", parentId: t.id });
  assert.equal(sub.parentId, t.id);
  const rec = P.createTask(u, { title: "Weekly review", due: "2099-03-02 09:00", recurrence: { freq: "weekly" } });
  const { next } = P.updateTask(u, rec.id, { status: "done" });
  assert.equal(next.dueLocal, "2099-03-09T09:00");
  assert.equal(P.listTasks(u, { overdue: true }).length, 1);
  assert.throws(() => P.createTask(u, { title: "" }), /needs a title/);
  assert.throws(() => P.getTask(mkUser(), t.id), /not found/, "other users can't see it");
});
test("analytics uses real data only", () => {
  const u = mkUser("UTC");
  assert.equal(P.analytics(u).completionRate, null, "no tasks => no fabricated score");
  const a = P.createTask(u, { title: "a" }), b = P.createTask(u, { title: "b", priority: 1 });
  P.updateTask(u, a.id, { status: "done" });
  const an = P.analytics(u);
  assert.equal(an.totals.completed, 1); assert.equal(an.totals.pending, 1); assert.equal(an.completionRate, 0.5);
  assert.equal(an.weekly.at(-1).completed, 1);
});
test("briefing includes today's events, due tasks, conflicts and free blocks", () => {
  const u = mkUser("UTC"); const at = T.parseWhen("2099-03-12 08:00", "UTC");
  P.createEvent(u, { title: "One", start: "2099-03-12 10:00", durationMin: 60 });
  P.createEvent(u, { title: "Two", start: "2099-03-12 10:30", durationMin: 60 }, { force: true });
  P.createTask(u, { title: "Due today", due: "2099-03-12 17:00" });
  const b = P.dailyBriefing(u, at);
  assert.equal(b.events.length, 2); assert.equal(b.dueToday.length, 1); assert.ok(b.conflicts[0].includes("One") && b.freeBlocks.length > 0);
});
test("time-block proposals are proposals: nothing is saved", () => {
  const u = mkUser("UTC"); P.createTask(u, { title: "Essay", estimateMin: 120, priority: 1, due: "2099-03-20 17:00" });
  const before = db.prepare("SELECT COUNT(*) c FROM events WHERE user_id=?").get(u).c;
  const plan = P.proposeTimeBlocks(u, { from: T.parseWhen("2099-03-16 00:00", "UTC"), days: 4 });
  assert.ok(plan.blocks.length >= 2 && plan.unplaced.length === 0);
  assert.equal(db.prepare("SELECT COUNT(*) c FROM events WHERE user_id=?").get(u).c, before);
});
test("focus sessions track real elapsed time", () => {
  const u = mkUser(); const s = P.startFocus(u, { minutes: 25 });
  const e = P.endFocus(u, s.id); assert.equal(e.status, "completed"); assert.ok(e.actual_sec <= 2);
  assert.equal(P.focusHistory(u).length, 1);
});
test.after(() => setTimeout(() => process.exit(0), 50));
