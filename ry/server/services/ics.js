// iCalendar (RFC 5545) export/import for the subset RY models: single and simple recurring events.
// Import never overwrites local events; re-importing the same file updates previously imported events by UID.
import { db, uid, now, getSettings } from "../db.js";
import { zonedToUtc, validTz, validRecurrence } from "./time.js";

const esc = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
const unesc = (s) => String(s ?? "").replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1");
const utc = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const fold = (line) => { const out = []; let l = line; while (Buffer.byteLength(l) > 74) { let cut = 74; while (Buffer.byteLength(l.slice(0, cut)) > 74) cut--; out.push(l.slice(0, cut)); l = " " + l.slice(cut); } out.push(l); return out.join("\r\n"); };
const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

export function icsExport(userId) {
  const rows = db.prepare("SELECT * FROM events WHERE user_id=? AND cancelled=0 ORDER BY start_at").all(userId);
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RY Assistant//EN", "CALSCALE:GREGORIAN"];
  for (const e of rows) {
    L.push("BEGIN:VEVENT", `UID:${e.external_id || e.id}@ry`, `DTSTAMP:${utc(now())}`);
    if (e.all_day) { L.push(`DTSTART;VALUE=DATE:${utc(e.start_at).slice(0, 8)}`, `DTEND;VALUE=DATE:${utc(e.end_at).slice(0, 8)}`); }
    else L.push(`DTSTART:${utc(e.start_at)}`, `DTEND:${utc(e.end_at)}`);
    L.push(`SUMMARY:${esc(e.title)}`);
    if (e.notes) L.push(`DESCRIPTION:${esc(e.notes)}`);
    if (e.location) L.push(`LOCATION:${esc(e.location)}`);
    if (e.recurrence) {
      const r = JSON.parse(e.recurrence), p = [`FREQ=${r.freq.toUpperCase()}`, `INTERVAL=${r.interval || 1}`];
      if (r.byday?.length) p.push(`BYDAY=${r.byday.map((d) => DAYS[d]).join(",")}`);
      if (r.count) p.push(`COUNT=${r.count}`); else if (r.until) p.push(`UNTIL=${utc(r.until)}`);
      L.push(`RRULE:${p.join(";")}`);
    }
    L.push("END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return L.map(fold).join("\r\n") + "\r\n";
}

function parseTime(val, params, tz) {
  if (/VALUE=DATE(?!-)/.test(params) || /^\d{8}$/.test(val)) { const m = /^(\d{4})(\d\d)(\d\d)$/.exec(val); return m ? { ms: zonedToUtc(+m[1], +m[2], +m[3], 0, 0, tz), allDay: true } : null; }
  const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)?(Z?)$/.exec(val); if (!m) return null;
  if (m[7]) return { ms: Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) };
  const tzid = /TZID=([^;:]+)/.exec(params)?.[1];
  return { ms: zonedToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], validTz(tzid) ? tzid : tz) };
}

export function icsImport(userId, text) {
  const tz = getSettings(userId).timezone;
  const lines = text.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").split(/\r?\n/);
  const res = { imported: 0, updated: 0, skipped: [], simplified: [] };
  let cur = null;
  const ins = db.prepare("INSERT INTO events (id,user_id,title,notes,location,start_at,end_at,all_day,tz,recurrence,kind,source,external_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,'event','ics',?,?,?)");
  const upd = db.prepare("UPDATE events SET title=?, notes=?, location=?, start_at=?, end_at=?, all_day=?, recurrence=?, updated_at=? WHERE user_id=? AND source='ics' AND external_id=?");
  for (const raw of lines) {
    if (raw === "BEGIN:VEVENT") { cur = {}; continue; }
    if (raw === "END:VEVENT" && cur) {
      const e = cur; cur = null;
      try {
        if (res.imported + res.updated >= 5000) { res.skipped.push({ title: e.SUMMARY, reason: "limit of 5000 events per import" }); continue; }
        const title = unesc(e.SUMMARY?.v || "(no title)").slice(0, 300), s = e.DTSTART && parseTime(e.DTSTART.v, e.DTSTART.p, tz);
        if (!s) { res.skipped.push({ title, reason: "unreadable start time" }); continue; }
        let end = e.DTEND ? parseTime(e.DTEND.v, e.DTEND.p, tz)?.ms : null;
        const dur = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(e.DURATION?.v || "");
        if (end == null && dur) end = s.ms + ((+dur[1] || 0) * 86400 + (+dur[2] || 0) * 3600 + (+dur[3] || 0) * 60) * 1000;
        if (end == null || end <= s.ms) end = s.ms + (s.allDay ? 86400_000 : 3600_000);
        let rec = null;
        if (e.RRULE) {
          const q = Object.fromEntries(e.RRULE.v.split(";").map((kv) => kv.split("=")));
          const freq = String(q.FREQ || "").toLowerCase();
          if (!["daily", "weekly", "monthly", "yearly"].includes(freq) || (q.BYSETPOS || q.BYMONTHDAY?.includes(",") || q.BYYEARDAY)) res.simplified.push({ title, note: "Complex repeat rule not supported; imported as a single event." });
          else {
            rec = validRecurrence({ freq, interval: +q.INTERVAL || 1, byday: q.BYDAY ? q.BYDAY.split(",").map((d) => DAYS.indexOf(d.slice(-2))).filter((n) => n >= 0) : undefined, count: q.COUNT ? +q.COUNT : undefined, until: q.UNTIL ? parseTime(q.UNTIL, "", tz)?.ms : undefined });
            if (q.BYDAY && freq !== "weekly") res.simplified.push({ title, note: "Day-of-week rule on a non-weekly repeat was simplified." });
          }
        }
        const ext = (e.UID?.v || `${title}|${s.ms}`).slice(0, 300), recJson = rec ? JSON.stringify(rec) : null;
        const r = upd.run(title, unesc(e.DESCRIPTION?.v || "").slice(0, 5000), unesc(e.LOCATION?.v || "").slice(0, 300), s.ms, end, s.allDay ? 1 : 0, recJson, now(), userId, ext);
        if (r.changes) res.updated++;
        else { ins.run(uid(), userId, title, unesc(e.DESCRIPTION?.v || "").slice(0, 5000), unesc(e.LOCATION?.v || "").slice(0, 300), s.ms, end, s.allDay ? 1 : 0, tz, recJson, ext, now(), now()); res.imported++; }
      } catch (err) { res.skipped.push({ title: e.SUMMARY?.v, reason: err.message }); }
      continue;
    }
    if (!cur) continue;
    const i = raw.indexOf(":"); if (i < 1) continue;
    const head = raw.slice(0, i), name = head.split(";")[0].toUpperCase();
    if (["SUMMARY", "DTSTART", "DTEND", "DURATION", "DESCRIPTION", "LOCATION", "RRULE", "UID"].includes(name)) cur[name] = { v: raw.slice(i + 1), p: head.slice(name.length) };
  }
  res.note = "Imported events are added as-is; check the calendar for overlaps with your existing events.";
  return res;
}
