// Timezone-correct date helpers (no dependencies). All stored times are UTC milliseconds;
// recurrence and "wall clock" rules (9am every Monday) are evaluated in the user's IANA timezone so DST is handled.
const dtfCache = new Map();
function dtf(tz) {
  if (!dtfCache.has(tz)) dtfCache.set(tz, new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short" }));
  return dtfCache.get(tz);
}
export const validTz = (tz) => { try { dtf(tz); return true; } catch { return false; } };
const DOW = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function partsInTz(ms, tz) {
  const o = {}; for (const p of dtf(tz).formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour, mi: +o.minute, s: +o.second, dow: DOW[o.weekday] };
}
// Local wall-clock -> UTC ms (iterates once to settle across DST transitions).
export function zonedToUtc(y, m, d, h = 0, mi = 0, tz) {
  let guess = Date.UTC(y, m - 1, d, h, mi);
  for (let i = 0; i < 2; i++) {
    const p = partsInTz(guess, tz);
    const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi);
    guess += Date.UTC(y, m - 1, d, h, mi) - asUtc;
  }
  return guess;
}
export const startOfDay = (ms, tz) => { const p = partsInTz(ms, tz); return zonedToUtc(p.y, p.m, p.d, 0, 0, tz); };
export const addDays = (ms, n, tz) => { const p = partsInTz(ms, tz); const t = new Date(Date.UTC(p.y, p.m - 1, p.d + n)); return zonedToUtc(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), p.h, p.mi, tz); };
export const endOfDay = (ms, tz) => addDays(startOfDay(ms, tz), 1, tz);

// Accepts ISO with offset/Z, or local "YYYY-MM-DD[T ]HH:mm" interpreted in `tz`. Returns ms or null.
export function parseWhen(input, tz) {
  if (typeof input === "number" && Number.isFinite(input)) return input;
  const s = String(input ?? "").trim();
  if (!s) return null;
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(s)) { const t = Date.parse(s); return Number.isFinite(t) ? t : null; }
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2})(?::\d{2})?)?$/);
  if (!m) return null;
  return zonedToUtc(+m[1], +m[2], +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0, tz);
}
export function fmt(ms, tz, opts = {}) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", ...opts }).format(new Date(ms));
}
export const fmtDay = (ms, tz) => fmt(ms, tz, { hour: undefined, minute: undefined, year: "numeric", weekday: "long" });
export const fmtTime = (ms, tz) => fmt(ms, tz, { weekday: undefined, month: undefined, day: undefined });
export function localIso(ms, tz) { const p = partsInTz(ms, tz); const z = (n) => String(n).padStart(2, "0"); return `${p.y}-${z(p.m)}-${z(p.d)}T${z(p.h)}:${z(p.mi)}`; }

// ---- recurrence ---------------------------------------------------------------------------
// rec: { freq: 'daily'|'weekly'|'monthly'|'yearly', interval?: n, byday?: [0..6] (weekly), until?: ms, count?: n }
export function validRecurrence(rec) {
  if (!rec || typeof rec !== "object") return null;
  const freq = ["daily", "weekly", "monthly", "yearly"].includes(rec.freq) ? rec.freq : null;
  if (!freq) return null;
  const out = { freq, interval: Math.min(365, Math.max(1, Math.trunc(Number(rec.interval) || 1))) };
  if (freq === "weekly" && Array.isArray(rec.byday)) out.byday = [...new Set(rec.byday.map(Number).filter((n) => n >= 0 && n <= 6))].sort();
  if (rec.until) out.until = Number(rec.until);
  if (rec.count) out.count = Math.min(5000, Math.max(1, Math.trunc(Number(rec.count))));
  return out;
}

// Yield occurrence start times (UTC ms) of a series that began at `startMs`, within [from, to).
export function* occurrences(startMs, rec, tz, from, to) {
  if (!rec) { if (startMs >= from && startMs < to) yield startMs; return; }
  const base = partsInTz(startMs, tz);
  let n = 0, guard = 0;
  const emit = (ms) => ms;
  const stepDays = rec.freq === "daily" ? rec.interval : 7 * rec.interval;
  if (rec.freq === "daily" || rec.freq === "weekly") {
    const days = rec.freq === "weekly" ? (rec.byday?.length ? rec.byday : [base.dow]) : [null];
    const weekStart0 = addDays(startOfDay(startMs, tz), -base.dow, tz);       // Sunday of the first week
    for (let k = 0; guard++ < 20000; k++) {
      for (const dow of days) {
        const dayOff = rec.freq === "weekly" ? k * stepDays + dow : k * stepDays;
        const dayStart = addDays(rec.freq === "weekly" ? weekStart0 : startOfDay(startMs, tz), dayOff, tz);
        const p = partsInTz(dayStart, tz);
        const ms = zonedToUtc(p.y, p.m, p.d, base.h, base.mi, tz);
        if (ms < startMs) continue;
        if ((rec.until && ms > rec.until) || ms >= to) return;
        if (rec.count && ++n > rec.count) return;
        if (ms >= from) yield emit(ms);
      }
    }
    return;
  }
  for (let k = 0; guard++ < 5000; k++) {
    const total = rec.freq === "monthly" ? base.m - 1 + k * rec.interval : 0;
    const y = rec.freq === "monthly" ? base.y + Math.floor(total / 12) : base.y + k * rec.interval;
    const m = rec.freq === "monthly" ? (total % 12) + 1 : base.m;
    const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const ms = zonedToUtc(y, m, Math.min(base.d, dim), base.h, base.mi, tz);   // 31st -> last day of shorter months
    if ((rec.until && ms > rec.until) || ms >= to) return;
    if (rec.count && ++n > rec.count) return;
    if (ms >= from) yield ms;
  }
}
export const nextOccurrence = (startMs, rec, tz, after) => { for (const t of occurrences(startMs, rec, tz, after + 1, after + 4000 * 86400_000)) return t; return null; };
