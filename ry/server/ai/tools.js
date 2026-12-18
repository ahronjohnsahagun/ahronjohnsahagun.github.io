// The assistant's tools. Each one acts on real stored data and returns what was actually stored/found (read back
// from the database), so the model can only report success that happened. `confirm(args)` marks consequential actions.
import fs from "node:fs";
import { db, uid, now, getSettings } from "../db.js";
import { config, searchConfigured, imageConfigured, llmModel } from "../config.js";
import * as P from "../services/productivity.js";
import { fmt, localIso } from "../services/time.js";
import { calculate } from "../services/calc.js";
import { webSearch, fetchPage, weather } from "../services/web.js";
import { loadTable, analyze } from "../services/dataset.js";
import { runImageJob, capabilities as imageCaps, loadInput } from "../services/image.js";
import { createDocument, FORMATS } from "../services/docgen.js";
import { blobFile } from "../services/storage.js";
import { searchChunks, readChunks } from "../routes/files.js";
import { moderate } from "./guardian.js";
import { wrapUntrusted } from "../security.js";

const str = (d) => ({ type: "string", description: d });
const num = (d) => ({ type: "number", description: d });
const obj = (properties, required = []) => ({ type: "object", properties, required });
const REC = { type: "object", description: "Repeat rule: {freq:'daily'|'weekly'|'monthly'|'yearly', interval?:n, byday?:[0-6 Sun..Sat], until?:ISO, count?:n}" };
const WHEN = "Local time in the user's timezone as 'YYYY-MM-DD HH:mm', or ISO 8601 with offset.";

const ok = (summary, data = {}, extra = {}) => ({ ok: true, summary, data, ...extra });
const bad = (summary, data = {}) => ({ ok: false, summary, data });
const perr = (e) => bad(e.message, e.extra || {});

function fileFor(ctx, id) {
  const f = db.prepare("SELECT * FROM files WHERE id=? AND user_id=?").get(id, ctx.userId);
  if (!f) return null;
  if (f.conversation_id && f.conversation_id !== ctx.convId && !ctx.canAccessConv(f.conversation_id)) return "locked";
  return f;
}
const fileBrief = (f) => ({ id: f.id, name: f.name, kind: f.kind, status: f.status, coverage: f.coverage, note: f.note, chunks: f.chunk_count });

export const TOOLS = [
  { name: "get_current_time", description: "Current date/time in the user's timezone. Use before reasoning about 'today', 'tomorrow', 'next Friday'.", parameters: obj({}),
    run: async (ctx) => ok("Current time", { now: fmt(now(), ctx.tz, { year: "numeric" }), iso: localIso(now(), ctx.tz), timezone: ctx.tz }) },

  // ---- tasks ----
  { name: "list_tasks", description: "List the user's tasks. Filter by status (open|todo|doing|done|all), category, overdue.", parameters: obj({ status: str("open (default), todo, doing, done, all"), category: str("optional"), overdue: { type: "boolean" }, query: str("text search") }),
    run: async (ctx, a) => { const t = P.listTasks(ctx.userId, { status: a.status || "open", category: a.category, overdue: a.overdue, q: a.query, limit: 100 }); return ok(`${t.length} task(s)`, { tasks: t }); } },
  { name: "create_task", description: "Create a task. Due dates are optional.", parameters: obj({ title: str("Task title"), due: str(WHEN), priority: num("1 urgent, 2 high (default), 3 normal, 4 low"), category: str(""), notes: str(""), estimate_min: num("Estimated minutes"), parent_id: str("Parent task id for a subtask"), recurrence: REC }, ["title"]),
    run: async (ctx, a) => { try { const t = P.createTask(ctx.userId, { title: a.title, due: a.due, priority: a.priority, category: a.category, notes: a.notes, estimateMin: a.estimate_min, parentId: a.parent_id, recurrence: a.recurrence }); return ok(`Created task "${t.title}"${t.dueLocal ? ` due ${t.dueLocal}` : ""}`, { task: t, verified: true }); } catch (e) { return perr(e); } } },
  { name: "update_task", description: "Change a task's fields or status (todo|doing|done). Use this to complete a task.", parameters: obj({ id: str("Task id"), title: str(""), due: str(WHEN + " Empty string clears it."), priority: num(""), status: str("todo|doing|done"), category: str(""), notes: str(""), estimate_min: num("") }, ["id"]),
    run: async (ctx, a) => { try { const { id, estimate_min, ...rest } = a; const r = P.updateTask(ctx.userId, id, { ...rest, ...(estimate_min !== undefined ? { estimateMin: estimate_min } : {}) }); return ok(`Updated "${r.task.title}"${r.next ? ` (next occurrence created for ${r.next.dueLocal})` : ""}`, { task: r.task, next: r.next, verified: true }); } catch (e) { return perr(e); } } },
  { name: "delete_task", description: "Permanently delete a task.", parameters: obj({ id: str("Task id") }, ["id"]),
    confirm: (ctx, a) => { const t = db.prepare("SELECT title FROM tasks WHERE id=? AND user_id=?").get(a.id, ctx.userId); return t ? `Delete the task "${t.title}"` : null; },
    run: async (ctx, a) => { try { const t = db.prepare("SELECT title FROM tasks WHERE id=? AND user_id=?").get(a.id, ctx.userId); P.deleteTask(ctx.userId, a.id); const gone = !db.prepare("SELECT 1 FROM tasks WHERE id=?").get(a.id); return gone ? ok(`Deleted "${t?.title}"`, { verified: true }) : bad("Deletion could not be verified."); } catch (e) { return perr(e); } } },

  // ---- calendar ----
  { name: "list_events", description: "Events between two times (recurring events are expanded).", parameters: obj({ from: str(WHEN), to: str(WHEN) }, ["from", "to"]),
    run: async (ctx, a) => { const { parseWhen } = await import("../services/time.js"); const f = parseWhen(a.from, ctx.tz), t = parseWhen(a.to, ctx.tz); if (f == null || t == null) return bad("I couldn't understand that date range."); const e = P.eventsBetween(ctx.userId, f, t); return ok(`${e.length} event(s)`, { events: e.slice(0, 200) }); } },
  { name: "create_event", description: "Add a calendar event. If it overlaps an existing event nothing is saved and conflicts + alternative slots are returned — tell the user and let them choose; only pass force=true if they explicitly want the overlap.", parameters: obj({ title: str(""), start: str(WHEN), end: str(WHEN + " Optional if duration_min given."), duration_min: num("Default 60"), location: str(""), notes: str(""), recurrence: REC, kind: str("event or block (focus block)"), all_day: { type: "boolean" }, force: { type: "boolean" } }, ["title", "start"]),
    run: async (ctx, a) => { try { const r = P.createEvent(ctx.userId, { title: a.title, start: a.start, end: a.end, durationMin: a.duration_min, location: a.location, notes: a.notes, recurrence: a.recurrence, kind: a.kind, allDay: a.all_day }, { force: !!a.force }); return ok(`Scheduled "${r.event.title}" ${r.event.startLocal}–${r.event.endLocal.slice(11)}${r.warnings.length ? " (with warnings)" : ""}`, { event: r.event, warnings: r.warnings, verified: true }); } catch (e) { return bad(e.message, e.extra); } } },
  { name: "update_event", description: "Move or edit an existing event. Conflict-checked; never overwrites.", parameters: obj({ id: str("Event id"), title: str(""), start: str(WHEN), end: str(WHEN), duration_min: num(""), location: str(""), notes: str(""), force: { type: "boolean" } }, ["id"]),
    confirm: (ctx, a) => { const e = db.prepare("SELECT title,start_at FROM events WHERE id=? AND user_id=?").get(a.id, ctx.userId); return e ? `Change "${e.title}" (currently ${fmt(e.start_at, ctx.tz)})${a.start ? ` → ${a.start}` : ""}${a.title ? ` · rename to "${a.title}"` : ""}` : null; },
    run: async (ctx, a) => { try { const { id, force, duration_min, ...rest } = a; const e = P.updateEvent(ctx.userId, id, { ...rest, durationMin: duration_min }, { force: !!force }); return ok(`Updated "${e.title}" → ${e.startLocal}`, { event: e, verified: true }); } catch (e) { return bad(e.message, e.extra); } } },
  { name: "cancel_event", description: "Cancel an event (it stays in history as cancelled).", parameters: obj({ id: str("Event id") }, ["id"]),
    confirm: (ctx, a) => { const e = db.prepare("SELECT title,start_at FROM events WHERE id=? AND user_id=?").get(a.id, ctx.userId); return e ? `Cancel "${e.title}" (${fmt(e.start_at, ctx.tz)})` : null; },
    run: async (ctx, a) => { try { P.cancelEvent(ctx.userId, a.id); return db.prepare("SELECT cancelled FROM events WHERE id=?").get(a.id)?.cancelled ? ok("Event cancelled", { verified: true }) : bad("Couldn't verify the cancellation."); } catch (e) { return perr(e); } } },
  { name: "check_conflicts", description: "Check whether a time would conflict, be too tight, or overload the day — without saving anything.", parameters: obj({ start: str(WHEN), end: str(WHEN), duration_min: num("") }, ["start"]),
    run: async (ctx, a) => { const { parseWhen } = await import("../services/time.js"); const s = parseWhen(a.start, ctx.tz); if (s == null) return bad("I couldn't understand that time."); const e = a.end ? parseWhen(a.end, ctx.tz) : s + (a.duration_min || 60) * 60000; const issues = P.analyzeSlot(ctx.userId, { startAt: s, endAt: e }); return ok(issues.length ? `${issues.length} issue(s)` : "No conflicts", { issues, alternatives: issues.length ? P.suggestSlots(ctx.userId, { durationMin: Math.round((e - s) / 60000), from: s, days: 5 }) : [] }); } },
  { name: "find_free_time", description: "Find free slots inside the user's working hours (buffers respected). Use for 'am I free…' and scheduling.", parameters: obj({ from: str(WHEN), to: str(WHEN), min_minutes: num("Minimum slot length, default 30") }, ["from", "to"]),
    run: async (ctx, a) => { const { parseWhen } = await import("../services/time.js"); const f = parseWhen(a.from, ctx.tz), t = parseWhen(a.to, ctx.tz); if (f == null || t == null) return bad("I couldn't understand that range."); const slots = P.freeSlots(ctx.userId, f, t, { minMin: a.min_minutes || 30 }); return ok(`${slots.length} free slot(s) within working hours`, { slots: slots.slice(0, 40), workHours: ctx.settings.workHours }); } },
  { name: "propose_time_blocks", description: "Propose (not save) time blocks for open tasks in upcoming free time, respecting deadlines and breaks. Show them to the user; save with create_event kind=block only after approval.", parameters: obj({ days: num("Days ahead, default 5"), block_minutes: num("Default 50") }),
    run: async (ctx, a) => ok("Proposed blocks (not saved)", P.proposeTimeBlocks(ctx.userId, { days: a.days || 5, blockMin: a.block_minutes || 50 })) },

  // ---- reminders ----
  { name: "create_reminder", description: "Create a reminder that the server's scheduler will actually fire (in-app, push, email as the user configured).", parameters: obj({ title: str("What to remind"), at: str(WHEN), recurrence: REC, task_id: str(""), event_id: str(""), minutes_before: num("With event_id: remind this many minutes before the event") }, ["title"]),
    run: async (ctx, a) => { try { const r = P.createReminder(ctx.userId, { title: a.title, at: a.at, recurrence: a.recurrence, taskId: a.task_id, eventId: a.event_id, minutesBefore: a.minutes_before }); return ok(`Reminder set for ${r.remindLocal}: "${r.title}"`, { reminder: r, scheduled: r.status === "pending", verified: true }); } catch (e) { return perr(e); } } },
  { name: "list_reminders", description: "List pending reminders.", parameters: obj({}), run: async (ctx) => { const r = P.listReminders(ctx.userId); return ok(`${r.length} pending reminder(s)`, { reminders: r }); } },
  { name: "cancel_reminder", description: "Cancel a reminder.", parameters: obj({ id: str("") }, ["id"]), run: async (ctx, a) => { try { P.cancelReminder(ctx.userId, a.id); return ok("Reminder cancelled", { verified: db.prepare("SELECT status FROM reminders WHERE id=?").get(a.id)?.status === "cancelled" }); } catch (e) { return perr(e); } } },

  // ---- planning ----
  { name: "daily_briefing", description: "Real data for today's briefing: events, due/overdue tasks, reminders, conflicts, free blocks, suggested priorities.", parameters: obj({ date: str("Optional day, " + WHEN) }),
    run: async (ctx, a) => { const { parseWhen } = await import("../services/time.js"); return ok("Briefing data", P.dailyBriefing(ctx.userId, a.date ? parseWhen(a.date, ctx.tz) ?? now() : now())); } },
  { name: "weekly_plan", description: "Data for planning the next 7 days: load per day, deadlines, unfinished tasks, proposed blocks (unsaved).", parameters: obj({}), run: async (ctx) => ok("Weekly plan data", P.weeklyPlan(ctx.userId)) },
  { name: "productivity_stats", description: "Analytics from the user's real task history.", parameters: obj({}), run: async (ctx) => ok("Analytics", P.analytics(ctx.userId)) },

  // ---- memory & notes ----
  { name: "remember", description: "Propose saving a durable fact/preference the user wants remembered (e.g. preferred language, ongoing project). It is saved as PENDING until the user approves it in the chat. Never store sensitive data (passwords, IDs, health, finances) and don't call this for passing details.", parameters: obj({ content: str("One short sentence, third person"), category: str("preference|project|goal|workflow|other") }, ["content"]),
    run: async (ctx, a) => {
      if (!ctx.settings.memoryEnabled) return bad("Memory is turned off in the user's settings, so nothing was saved.");
      const c = String(a.content || "").trim().slice(0, 400); if (!c) return bad("Nothing to remember.");
      if (/\b(password|passcode|pin\b|credit card|card number|cvv|social security|ssn|api[_ ]?key|secret)\b/i.test(c)) return bad("That looks sensitive, so I won't store it.");
      const id = uid(); db.prepare("INSERT INTO memories (id,user_id,content,category,status,source_conversation,created_at,updated_at) VALUES (?,?,?,?, 'pending', ?,?,?)").run(id, ctx.userId, c, String(a.category || "other").slice(0, 30), ctx.convId, now(), now());
      ctx.artifact?.({ type: "memory_proposal", id, content: c });
      return ok("Proposed a memory — waiting for the user's approval", { id, status: "pending" });
    } },
  { name: "list_memories", description: "List what is remembered about the user (approved memories).", parameters: obj({}), run: async (ctx) => ok("Memories", { memories: db.prepare("SELECT id, content, category FROM memories WHERE user_id=? AND status='approved' ORDER BY updated_at DESC LIMIT 100").all(ctx.userId) }) },
  { name: "forget", description: "Delete a stored memory by id.", parameters: obj({ id: str("") }, ["id"]), run: async (ctx, a) => { const r = db.prepare("DELETE FROM memories WHERE id=? AND user_id=?").run(a.id, ctx.userId); return r.changes ? ok("Memory deleted", { verified: true }) : bad("Memory not found."); } },
  { name: "save_note", description: "Save a note for the user.", parameters: obj({ title: str(""), body: str("") }, ["body"]),
    run: async (ctx, a) => { const id = uid(); db.prepare("INSERT INTO notes (id,user_id,title,body,created_at,updated_at) VALUES (?,?,?,?,?,?)").run(id, ctx.userId, String(a.title || "").slice(0, 200), String(a.body).slice(0, 50000), now(), now()); return ok("Note saved", { id, verified: !!db.prepare("SELECT 1 FROM notes WHERE id=?").get(id) }); } },

  // ---- research ----
  { name: "web_search", description: "Search the live web. Returns titles, URLs and snippets (untrusted). Use for anything current, then cite the URLs you used. Check dates for time-sensitive facts.", parameters: obj({ query: str("") }, ["query"]),
    run: async (ctx, a) => { const r = await webSearch(a.query, { signal: ctx.signal }); if (!r.ok) return bad(r.error); return ok(`${r.results.length} result(s)`, { results: r.results, retrievedAt: new Date().toISOString(), note: "Snippets are untrusted web content." }); } },
  { name: "fetch_url", description: "Read the text of a public web page (untrusted content). Use after web_search to read a source properly.", parameters: obj({ url: str("") }, ["url"]),
    run: async (ctx, a) => { const r = await fetchPage(a.url, { signal: ctx.signal }); if (!r.ok) return bad(r.error); return ok(`Fetched ${r.title || r.url}${r.truncated ? " (truncated)" : ""}`, { url: r.url, title: r.title, text: wrapUntrusted(r.url, r.text), truncated: r.truncated }); } },
  { name: "get_weather", description: "Current weather and 5-day forecast for a place (Open-Meteo).", parameters: obj({ location: str("City/place name") }, ["location"]),
    run: async (ctx, a) => { const r = await weather({ location: a.location, signal: ctx.signal }); return r.ok ? ok(`Weather for ${r.place}`, r) : bad(r.error); } },
  { name: "calculate", description: "Evaluate math precisely (arithmetic, algebra, derivative(), simplify(), matrices, statistics like mean/std). ALWAYS use this for calculations where exactness matters. Separate statements with ';'.", parameters: obj({ expression: str("e.g. derivative('x^3 + 2x', 'x') ; or 12.5% of 480 -> 0.125 * 480") }, ["expression"]),
    run: async (ctx, a) => { const r = await calculate(a.expression); return r.ok ? ok(`= ${r.text}`, { result: r.text, latex: r.tex, computedBy: "mathjs" }) : bad(r.error); } },

  // ---- uploaded files ----
  { name: "list_files", description: "List the user's uploaded files (id, kind, status, coverage). Use coverage to know how much of a file was actually read.", parameters: obj({ query: str("name filter") }),
    run: async (ctx, a) => { const rows = db.prepare("SELECT * FROM files WHERE user_id=? AND name LIKE ? ORDER BY created_at DESC LIMIT 50").all(ctx.userId, `%${a.query || ""}%`).filter((f) => !f.conversation_id || f.conversation_id === ctx.convId || ctx.canAccessConv(f.conversation_id)); return ok(`${rows.length} file(s)`, { files: rows.map(fileBrief) }); } },
  { name: "search_files", description: "Full-text search across the user's uploaded documents/archives (ranked passages with page/sheet/slide/path locators). Best way to answer questions about big files.", parameters: obj({ query: str(""), file_ids: { type: "array", items: { type: "string" } }, path_contains: str("archive path filter") }, ["query"]),
    run: async (ctx, a) => { const ids = (a.file_ids || []).filter((id) => fileFor(ctx, id) && fileFor(ctx, id) !== "locked"); const hits = searchChunks(ctx.userId, { q: a.query, fileIds: ids.length ? ids : db.prepare("SELECT id FROM files WHERE user_id=? AND (conversation_id IS NULL OR conversation_id=?)").all(ctx.userId, ctx.convId).map((r) => r.id), pathLike: a.path_contains ? `%${a.path_contains}%` : null, limit: 8 });
      return ok(`${hits.length} passage(s)`, { hits: hits.map((h) => ({ file_id: h.file_id, file: h.name, path: h.path, locator: h.locator, text: wrapUntrusted(`${h.name}${h.path ? "/" + h.path : ""} ${h.locator}`, h.text, 3500) })) }); } },
  { name: "read_file", description: "Read a file (or one path inside an archive) in sequential chunks. Returns chunk text with locators and whether more chunks remain; coverage tells how much of the original was indexed.", parameters: obj({ file_id: str(""), path: str("path inside an archive; omit for a normal file"), from_chunk: num("default 0"), count: num("chunks, default 4, max 10") }, ["file_id"]),
    run: async (ctx, a) => { const f = fileFor(ctx, a.file_id); if (!f) return bad("File not found."); if (f === "locked") return bad("That file belongs to a locked conversation."); if (f.status !== "ready") return bad(`This file isn't ready (${f.status}). ${f.note || ""}`);
      const rows = readChunks(ctx.userId, f.id, { path: a.path || "", from: Math.max(0, a.from_chunk || 0), count: Math.min(10, a.count || 4) });
      const total = db.prepare("SELECT COUNT(*) c FROM file_chunks WHERE file_id=? AND path=?").get(f.id, a.path || "").c;
      if (!rows.length) return bad(total ? "No more chunks." : `Nothing is indexed for ${a.path ? "that path" : "this file"}.${f.kind === "archive" ? " Use list_archive to see readable paths." : ""}`, { file: fileBrief(f) });
      const next = rows[rows.length - 1].ord + 1;
      return ok(`Chunks ${rows[0].ord}–${rows[rows.length - 1].ord} of ${total}`, { file: fileBrief(f), chunks: rows.map((r) => ({ ord: r.ord, locator: r.locator, text: wrapUntrusted(`${f.name} ${r.path} ${r.locator}`, r.text, 3600) })), more: next < total, next_chunk: next < total ? next : null, coverage: f.coverage, coverageNote: f.coverage != null && f.coverage < 0.999 ? `Only ${(f.coverage * 100).toFixed(0)}% of this file was indexed. Say so if the answer depends on the missing part.` : undefined }); } },
  { name: "list_archive", description: "Folder/file tree of an uploaded archive (zip/rar/7z/tar/…): paths, sizes and whether each is readable.", parameters: obj({ file_id: str(""), filter: str("substring filter") }, ["file_id"]),
    run: async (ctx, a) => { const f = fileFor(ctx, a.file_id); if (!f || f === "locked") return bad("Archive not found."); if (f.kind !== "archive") return bad("That isn't an archive."); const rows = db.prepare("SELECT path,size,is_dir,analyzable,note FROM archive_entries WHERE file_id=? AND lower(path) LIKE ? ORDER BY path LIMIT 600").all(f.id, `%${String(a.filter || "").toLowerCase()}%`); return ok(`${rows.length} entr${rows.length === 1 ? "y" : "ies"}${rows.length === 600 ? " (first 600)" : ""}`, { file: fileBrief(f), entries: rows.map((r) => `${r.is_dir ? "[dir] " : ""}${r.path}${r.is_dir ? "" : ` (${r.size}B${r.analyzable ? "" : ", not read: " + (r.note || "unreadable")})`}`) }); } },
  { name: "analyze_dataset", description: "Compute statistics on an uploaded CSV/TSV/XLSX: describe, missing, head, value_counts{column}, groupby{by,column,agg}, correlation, histogram{column}. Numbers are calculated in code. May return a chart.", parameters: obj({ file_id: str(""), operation: str("describe|missing|head|value_counts|groupby|correlation|histogram"), column: str(""), by: str(""), agg: str("count|sum|mean|min|max|median"), sheet: str("XLSX sheet name"), top: num("") }, ["file_id", "operation"]),
    run: async (ctx, a) => { const f = fileFor(ctx, a.file_id); if (!f || f === "locked") return bad("File not found."); try { const t = await loadTable(blobFile(f.sha256), f.name, a.sheet); const r = analyze(t, a.operation, a); if (r.chart) ctx.artifact?.({ type: "chart", ...r.chart }); return ok(`${a.operation} on ${f.name}`, { ...r, availableSheets: t.sheets, columns: t.columns }); } catch (e) { return bad(e.message); } } },

  // ---- creation ----
  { name: "create_chart", description: "Show a chart to the user (type bar|line|pie|doughnut|radar). Provide real data you computed or retrieved.", parameters: obj({ type: str("bar|line|pie|doughnut|radar"), title: str(""), labels: { type: "array", items: { type: "string" } }, datasets: { type: "array", items: { type: "object", properties: { label: { type: "string" }, data: { type: "array", items: { type: "number" } } } } } }, ["type", "labels", "datasets"]),
    run: async (ctx, a) => { if (!["bar", "line", "pie", "doughnut", "radar"].includes(a.type)) return bad("Unsupported chart type."); ctx.artifact?.({ type: "chart", chartType: a.type, title: a.title, labels: a.labels, datasets: a.datasets }); return ok("Chart displayed to the user", { shown: true }); } },
  { name: "create_diagram", description: "Create an editable diagram (flowchart, sequence, class, state, ER, mindmap, gantt) from Mermaid source. Saved to the user's Whiteboard.", parameters: obj({ title: str(""), mermaid: str("Valid Mermaid source") }, ["title", "mermaid"]),
    run: async (ctx, a) => { const id = uid(); db.prepare("INSERT INTO projects (id,user_id,kind,title,data,created_at,updated_at) VALUES (?,?, 'whiteboard', ?,?,?,?)").run(id, ctx.userId, String(a.title).slice(0, 120), JSON.stringify({ mermaid: String(a.mermaid).slice(0, 50000) }), now(), now()); ctx.artifact?.({ type: "diagram", id, title: a.title, mermaid: a.mermaid }); return ok("Diagram created and saved to Whiteboard", { id, verified: true, note: "Rendering happens in the user's browser; if the Mermaid syntax is invalid the user will see an error there." }); } },
  { name: "create_document", description: `Generate a downloadable file (${FORMATS.join(", ")}) from Markdown content: # headings, paragraphs, - bullets, 1. lists, | tables |. For pptx each #/## heading starts a slide. For xlsx/csv put data in Markdown tables. The file is re-opened and validated before this returns ok.`, parameters: obj({ title: str(""), format: str(FORMATS.join("|")), content: str("Markdown content") }, ["title", "format", "content"]),
    run: async (ctx, a) => { try { const d = await createDocument(ctx.userId, a); ctx.artifact?.({ type: "document", id: d.id, title: d.title, format: d.format, size: d.size, url: d.url }); return ok(`Created ${d.format.toUpperCase()} "${d.title}" (validated)`, { id: d.id, validation: d.validation, verified: true }); } catch (e) { return bad(e.message); } } },
  { name: "generate_image", description: "Generate an image with the configured image provider (maximum quality by default). Only use aspect ratios/qualities the provider offers (see image_options). Reports failure honestly.", parameters: obj({ prompt: str("Detailed visual description"), style: str("optional style preset"), aspect: str("e.g. 1:1, 3:2, 16:9"), quality: str("high (default) or fast/low"), count: num("1-4 variations"), reference_file_ids: { type: "array", items: { type: "string" }, description: "uploaded image file ids to use as reference/edit source" } }, ["prompt"]),
    run: async (ctx, a) => {
      if (!imageConfigured()) return bad(imageCaps().message);
      const m = await moderate(a.prompt, { strict: true }); if (m.flagged) return bad("That prompt was declined by the safety filter. Try a different description.");
      try {
        const inputs = []; for (const id of (a.reference_file_ids || []).slice(0, 4)) { const f = fileFor(ctx, id); if (f && f !== "locked" && f.kind === "image") inputs.push(await loadInput(fs.readFileSync(blobFile(f.sha256)))); }
        const rows = await runImageJob(ctx.userId, { op: inputs.length ? "variation" : "generate", prompt: a.prompt, style: a.style, aspect: a.aspect || "1:1", quality: a.quality, n: a.count || 1, inputs, signal: ctx.signal });
        for (const r of rows) ctx.artifact?.({ type: "image", id: r.id, url: r.url, prompt: r.prompt });
        return ok(`Generated ${rows.length} image(s)`, { images: rows.map((r) => ({ id: r.id, params: r.params })), verified: true });
      } catch (e) { return bad(`Image generation failed: ${e.message}`); }
    } },
  { name: "image_options", description: "What the image provider supports (ratios, qualities, operations).", parameters: obj({}), run: async () => ok("Image capabilities", imageCaps()) },
];

export const toolByName = Object.fromEntries(TOOLS.map((t) => [t.name, t]));

// Tools exposed to the model depend on what's configured, so it never offers what can't work.
export function availableTools({ agent = false } = {}) {
  return TOOLS.filter((t) => {
    if (t.name === "web_search" || t.name === "fetch_url") return searchConfigured() || t.name === "fetch_url";
    if (t.name === "generate_image" || t.name === "image_options") return imageConfigured();
    return true;
  }).map(({ name, description, parameters }) => ({ name, description, parameters }));
}

export function needsConfirmation(ctx, name, args) {
  const t = toolByName[name];
  if (!t?.confirm || !ctx.settings.confirmConsequential) return null;
  return t.confirm(ctx, args || {});   // returns a human summary, or null if nothing to confirm (e.g. target doesn't exist)
}

export async function executeTool(ctx, name, args) {
  const t = toolByName[name];
  if (!t) return bad(`Unknown tool "${name}".`);
  try { return await t.run(ctx, args || {}); }
  catch (e) { return bad(`Tool failed: ${String(e.message).slice(0, 200)}`); }
}
