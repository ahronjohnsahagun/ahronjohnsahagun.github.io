// Planner: Today, Tasks, Calendar, Reminders, Focus, Notes, Insights. Everything shown comes from the database; deletes need confirmation.
import { h, icon, mount, toast, modal, confirmDialog, fmtDate, localInputValue, localDateKey, getTz, relTime } from "./util.js";
import { get, post, put, patch, del, ApiError, errMsg } from "./api.js";
import { renderChart } from "./md.js";

const TABS = [["today", "Today"], ["tasks", "Tasks"], ["calendar", "Calendar"], ["reminders", "Reminders"], ["focus", "Focus"], ["notes", "Notes"], ["insights", "Insights"]];
const PRI = { 1: "Urgent", 2: "High", 3: "Normal", 4: "Low" };
const time = (ms) => fmtDate(ms, { timeStyle: "short" }), when = (ms) => fmtDate(ms, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const field = (label, input, id) => h("div", { class: "field" }, h("label", { for: id }, label), input);
const inp = (id, o = {}) => h("input", { class: "input", id, ...o });
const sect = (title, ...kids) => h("section", { style: { marginBottom: "26px" } }, h("h2", { style: { marginBottom: "10px", fontSize: "1.1rem" } }, title), ...kids);
const empty = (t, p) => h("div", { class: "empty", style: { padding: "26px" } }, h("h3", null, t), p && h("p", null, p));
const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { toast(errMsg(e), { error: true }); } };

export async function render(container, { tab }, ctx) {
  const cur = TABS.some(([k]) => k === tab) ? tab : "today";
  ctx.setTitle("Planner");
  const body = h("div", { style: { marginTop: "18px" } });
  mount(container, h("div", { class: "page" }, h("div", { class: "page-head" }, h("h1", null, "Planner")),
    h("div", { class: "tabs", role: "tablist", "aria-label": "Planner sections" }, TABS.map(([k, l]) => h("button", { class: "tab", role: "tab", "aria-selected": k === cur, onclick: () => { location.hash = `#/productivity/${k}`; } }, l))), body));
  const views = { today, tasks, calendar, reminders, focus, notes, insights };
  let cleanup;
  try { cleanup = await views[cur](body); } catch (e) { mount(body, h("div", { class: "notice bad" }, errMsg(e))); }
  return () => typeof cleanup === "function" && cleanup();
}

// ---------------- shared dialogs ----------------
function taskDialog(t, done) {
  const title = inp("t-title", { value: t?.title || "", maxlength: 300, required: true }), notes = h("textarea", { class: "input", id: "t-notes", rows: 3, maxlength: 5000 }, t?.notes || "");
  const due = inp("t-due", { type: "datetime-local", value: t?.dueAt ? localInputValue(t.dueAt) : "" });
  const pri = h("select", { class: "input", id: "t-pri" }, [1, 2, 3, 4].map((p) => h("option", { value: p, selected: p === (t?.priority ?? 3) }, PRI[p])));
  const cat = inp("t-cat", { value: t?.category || "", maxlength: 60, placeholder: "e.g. Work, Home" }), est = inp("t-est", { type: "number", min: 1, max: 1440, value: t?.estimateMin || "", placeholder: "minutes" });
  const rec = h("select", { class: "input", id: "t-rec" }, [["", "Doesn't repeat"], ["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"]].map(([v, l]) => h("option", { value: v, selected: (t?.recurrence?.freq || "") === v }, l)));
  const m = modal({ title: t ? "Edit task" : "New task", body: h("form", { id: "task-form", onsubmit: (e) => e.preventDefault() }, field("Title", title, "t-title"), field("Notes", notes, "t-notes"), h("div", { class: "grid cols-2" }, field("Due", due, "t-due"), field("Priority", pri, "t-pri"), field("Category", cat, "t-cat"), field("Estimate (minutes)", est, "t-est")), field("Repeats", rec, "t-rec")),
    actions: [{ label: "Cancel" }, { label: t ? "Save" : "Add task", primary: true, keepOpen: true, onClick: async (close) => {
      if (!title.value.trim()) return toast("Give the task a title.", { error: true });
      const b = { title: title.value, notes: notes.value, priority: +pri.value, category: cat.value, estimateMin: est.value ? +est.value : null, due: due.value || (t ? null : undefined), recurrence: rec.value ? { freq: rec.value, interval: 1 } : t ? null : undefined };
      try { t ? await patch(`/tasks/${t.id}`, b) : await post("/tasks", b); close(); done(); } catch (e) { toast(errMsg(e), { error: true }); }
    } }] });
  setTimeout(() => title.focus(), 50); return m;
}
const taskRow = (t, reload) => h("div", { class: "task" + (t.status === "done" ? " done" : "") },
  h("button", { class: "round-check", role: "checkbox", "aria-checked": t.status === "done", "aria-label": `${t.status === "done" ? "Reopen" : "Complete"} ${t.title}`, onclick: guard(async () => { await patch(`/tasks/${t.id}`, { status: t.status === "done" ? "todo" : "done" }); reload(); }) }, t.status === "done" && icon("check")),
  h("div", { class: "grow" }, h("div", { class: "tt", style: { fontWeight: 500 } }, t.title),
    h("div", { class: "row wrap", style: { gap: "6px", marginTop: "4px" } }, t.dueAt && h("span", { class: "chip " + (t.overdue ? "bad" : "plain") }, (t.overdue ? "Overdue · " : "Due ") + when(t.dueAt)), t.priority <= 2 && h("span", { class: "chip warn" }, PRI[t.priority]), t.category && h("span", { class: "chip plain" }, t.category), t.estimateMin && h("span", { class: "chip plain" }, `${t.estimateMin} min`), t.recurrence && h("span", { class: "chip plain" }, "Repeats " + t.recurrence.freq))),
  h("button", { class: "btn ghost icon sm", "aria-label": `Edit ${t.title}`, onclick: () => taskDialog(t, reload) }, icon("edit")),
  h("button", { class: "btn ghost icon sm", "aria-label": `Delete ${t.title}`, onclick: guard(async () => { if (await confirmDialog({ title: "Delete this task?", message: `“${t.title}” will be permanently deleted.`, confirmLabel: "Delete", danger: true })) { await del(`/tasks/${t.id}`, { confirm: true }); reload(); } }) }, icon("trash")));

// Conflict-aware event dialog. A conflict is never resolved silently: the user sees it and picks an alternative or schedules anyway.
function eventDialog(ev, defaults, done) {
  const base = ev || defaults;
  const title = inp("e-title", { value: ev?.title || "", maxlength: 300, required: true }), loc = inp("e-loc", { value: ev?.location || "" });
  const allDay = h("input", { type: "checkbox", id: "e-all", checked: !!ev?.allDay });
  const start = inp("e-start", { type: "datetime-local", value: localInputValue(base.startAt) }), end = inp("e-end", { type: "datetime-local", value: localInputValue(base.endAt) });
  const notes = h("textarea", { class: "input", id: "e-notes", rows: 2 }, ev?.notes || "");
  const rec = h("select", { class: "input", id: "e-rec" }, [["", "Doesn't repeat"], ["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"]].map(([v, l]) => h("option", { value: v, selected: (ev?.recurrence?.freq || "") === v }, l)));
  const warn = h("div", { "aria-live": "polite" });
  const payload = (force) => ({ title: title.value, start: start.value, end: end.value, allDay: allDay.checked, location: loc.value, notes: notes.value, recurrence: rec.value ? { freq: rec.value, interval: 1 } : ev ? null : undefined, force: force || undefined });
  const showIssues = (issues, alts, close) => mount(warn, h("div", { class: "notice" + (issues.some((i) => i.type === "overlap") ? " bad" : ""), role: "alert" }, icon("alert"), h("div", { class: "grow" }, h("strong", null, "Heads up"), h("ul", { style: { margin: "6px 0 0 18px" } }, issues.map((i) => h("li", null, i.message))),
    alts?.length > 0 && h("div", { style: { marginTop: "8px" } }, h("div", { class: "small" }, "Free times that would work:"), h("div", { class: "row wrap", style: { gap: "6px", marginTop: "4px" } }, alts.map((a) => h("button", { class: "btn sm", type: "button", onclick: () => { start.value = localInputValue(a.start); end.value = localInputValue(a.end); mount(warn); } }, a.label)))))));
  const save = async (close, force) => {
    if (!title.value.trim()) return toast("Give the event a title.", { error: true });
    if (Date.parse(end.value) <= Date.parse(start.value)) return toast("The end must be after the start.", { error: true });
    try { ev ? await patch(`/events/${ev.id}`, payload(force)) : await post("/events", payload(force)); close(); done(); }
    catch (e) { if (e instanceof ApiError && e.status === 409 && e.data.conflicts) { showIssues(e.data.conflicts, e.data.alternatives, close); warn.scrollIntoView?.({ block: "nearest" }); warn.append(h("button", { class: "btn sm danger", type: "button", style: { marginTop: "8px" }, onclick: () => save(close, true) }, "Schedule anyway")); } else toast(errMsg(e), { error: true }); }
  };
  const actions = [{ label: "Cancel" }, ev && { label: "Cancel event", danger: true, keepOpen: true, onClick: async (close) => { if (await confirmDialog({ title: "Cancel this event?", message: ev.recurrence ? "This cancels the whole repeating series." : `“${ev.title}” will be removed from your calendar.`, confirmLabel: "Cancel event", danger: true })) { try { await del(`/events/${ev.id}`, { confirm: true, remove: true }); close(); done(); } catch (e) { toast(errMsg(e), { error: true }); } } } }, { label: ev ? "Save" : "Add event", primary: true, keepOpen: true, onClick: (close) => save(close, false) }].filter(Boolean);
  const m = modal({ title: ev ? "Edit event" : "New event", body: h("form", { onsubmit: (e) => e.preventDefault() }, field("Title", title, "e-title"), h("div", { class: "grid cols-2" }, field("Starts", start, "e-start"), field("Ends", end, "e-end")), h("label", { class: "check", style: { marginBottom: "12px" } }, allDay, "All day"), field("Location", loc, "e-loc"), field("Repeats", rec, "e-rec"), field("Notes", notes, "e-notes"), warn), actions });
  setTimeout(() => title.focus(), 50); return m;
}

// ---------------- Today ----------------
async function today(el) {
  const b = await get("/briefing");
  const blocks = h("div");
  const row = (kids) => h("div", { class: "list-row" }, ...kids);
  const reload = () => render_();
  const render_ = async () => { const nb = await get("/briefing"); draw(nb); };
  const draw = (b) => mount(el,
    h("div", { class: "row", style: { justifyContent: "space-between", marginBottom: "14px", flexWrap: "wrap" } }, h("div", null, h("h2", null, b.date), h("p", { class: "muted small" }, `${b.events.length} event${b.events.length === 1 ? "" : "s"} · ${b.loadHours} h scheduled · ${b.freeBlocks.length} free block${b.freeBlocks.length === 1 ? "" : "s"} · ${b.timezone}`)), h("div", { class: "row" }, h("button", { class: "btn", onclick: () => taskDialog(null, reload) }, icon("plus"), "Task"), h("button", { class: "btn primary", onclick: () => proposeBlocks(blocks, reload) }, icon("clock"), "Suggest time blocks"))),
    blocks,
    b.conflicts.length > 0 && h("div", { class: "notice bad" }, icon("alert"), h("div", null, h("strong", null, "Conflicts today: "), b.conflicts.join("; "))),
    b.overdue.length > 0 && sect("Overdue", b.overdue.map((t) => taskRow(t, reload))),
    sect("Schedule", b.events.length ? b.events.map((e) => row([h("span", { class: "chip" }, e.allDay ? "All day" : `${time(e.startAt)} – ${time(e.endAt)}`), h("div", { class: "grow" }, e.title, e.location && h("span", { class: "muted small" }, ` · ${e.location}`)), h("button", { class: "btn sm", onclick: () => eventDialog(e, null, reload) }, "Open")])) : empty("Nothing scheduled today")),
    sect("Due today", b.dueToday.length ? b.dueToday.map((t) => taskRow(t, reload)) : empty("No tasks due today")),
    b.reminders.length > 0 && sect("Reminders", b.reminders.map((r) => row([h("span", { class: "chip" }, time(r.remindAt)), h("div", { class: "grow" }, r.title)]))),
    b.freeBlocks.length > 0 && sect("Free time", h("div", { class: "row wrap", style: { gap: "8px" } }, b.freeBlocks.map((f) => h("span", { class: "chip ok" }, `${time(f.start)} – ${time(f.end)}`)))),
    b.upcoming.length > 0 && sect("Coming up (3 days)", b.upcoming.map((t) => taskRow(t, reload))));
  draw(b);
}
async function proposeBlocks(host, reload) {
  mount(host, h("div", { class: "spinner" }));
  try {
    const r = await post("/time-blocks/propose", { days: 5, blockMin: 50 });
    if (!r.blocks.length) return mount(host, h("div", { class: "notice info" }, "No open tasks need time blocks, or there's no free working time in the next 5 days."));
    const checks = r.blocks.map((bl) => h("input", { type: "checkbox", checked: true, "aria-label": `${bl.title} ${when(bl.start)}` }));
    mount(host, h("div", { class: "card", style: { marginBottom: "18px" } }, h("h3", null, "Proposed time blocks"), h("p", { class: "hint" }, r.note),
      r.blocks.map((bl, i) => h("label", { class: "check", style: { padding: "6px 0" } }, checks[i], h("span", null, h("strong", null, bl.title), ` — ${when(bl.start)} to ${time(bl.end)}`))),
      r.unplaced.map((u) => h("div", { class: "notice" }, `${u.title}: ${u.reason}`)),
      h("div", { class: "row", style: { marginTop: "10px" } }, h("button", { class: "btn primary", onclick: guard(async () => { const sel = r.blocks.filter((_, i) => checks[i].checked); if (!sel.length) return toast("Select at least one block.", { error: true }); const a = await post("/time-blocks/accept", { blocks: sel }); toast(`${a.created.length} added${a.failed.length ? `, ${a.failed.length} couldn't be added` : ""}`, { error: a.failed.length > 0 }); reload(); }) }, "Add selected to calendar"), h("button", { class: "btn", onclick: () => mount(host) }, "Dismiss"))));
  } catch (e) { mount(host, h("div", { class: "notice bad" }, errMsg(e))); }
}

// ---------------- Tasks ----------------
async function tasks(el) {
  let status = "open", q = "";
  const list = h("div");
  const load = async () => { const r = await get(`/tasks?status=${status}${q ? `&q=${encodeURIComponent(q)}` : ""}`); mount(list, r.tasks.length ? r.tasks.map((t) => taskRow(t, load)) : empty(status === "done" ? "Nothing completed yet" : "No tasks", status === "open" ? "Add one, or ask RY in chat." : "")); };
  const seg = h("div", { class: "seg", role: "group", "aria-label": "Task filter" }, [["open", "Open"], ["done", "Done"], ["all", "All"]].map(([k, l]) => h("button", { type: "button", "aria-pressed": k === status, onclick: (e) => { status = k; seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === e.currentTarget)); load(); } }, l)));
  const search = h("input", { class: "input", type: "search", placeholder: "Search tasks", "aria-label": "Search tasks", style: { maxWidth: "240px" }, onchange: (e) => { q = e.target.value; load(); } });
  mount(el, h("div", { class: "row wrap", style: { justifyContent: "space-between", marginBottom: "14px" } }, h("div", { class: "row" }, seg, search), h("button", { class: "btn primary", onclick: () => taskDialog(null, load) }, icon("plus"), "New task")), list);
  await load();
}

// ---------------- Calendar ----------------
async function calendar(el) {
  let month = new Date(); month.setDate(1);
  const grid = h("div", { class: "cal", role: "group", "aria-label": "Month calendar" }), label = h("h2", { "aria-live": "polite" });
  const load = async () => {
    const y = month.getFullYear(), m = month.getMonth(), first = new Date(y, m, 1), startOff = first.getDay(), from = new Date(y, m, 1 - startOff).getTime() - 86400_000, to = from + 44 * 86400_000;
    const { events } = await get(`/events?from=${from}&to=${to}`);
    const byDay = {}; for (const e of events) (byDay[localDateKey(e.startAt)] ||= []).push(e);
    label.textContent = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(first);
    const today = localDateKey(Date.now()), cells = [];
    for (const d of ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]) cells.push(h("div", { class: "dow", "aria-hidden": "true" }, d));
    for (let i = 0; i < 42; i++) {
      const d = new Date(y, m, 1 - startOff + i), key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, evs = byDay[key] || [];
      const noon = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9).getTime();
      cells.push(h("div", { class: "day" + (d.getMonth() !== m ? " out" : "") + (key === today ? " today" : ""), },
        h("button", { class: "btn ghost sm", style: { padding: "0 6px", minHeight: "22px" }, "aria-label": `Add event on ${d.toDateString()}`, onclick: () => eventDialog(null, { startAt: Math.max(noon, Date.now() + 3600_000 > noon && key === today ? Math.ceil((Date.now() + 1800_000) / 1800_000) * 1800_000 : noon), endAt: Math.max(noon, key === today ? Math.ceil((Date.now() + 1800_000) / 1800_000) * 1800_000 : noon) + 3600_000 }, load) }, String(d.getDate())),
        evs.slice(0, 3).map((e) => h("button", { class: "ev " + (e.kind === "block" ? "block" : ""), title: `${e.title} · ${e.allDay ? "all day" : time(e.startAt)}`, onclick: () => eventDialog(e, null, load) }, (e.allDay ? "" : time(e.startAt) + " ") + e.title)),
        evs.length > 3 && h("div", { class: "tiny muted" }, `+${evs.length - 3} more`)));
    }
    mount(grid, cells);
  };
  const nav = (n) => () => { month = new Date(month.getFullYear(), month.getMonth() + n, 1); load(); };
  mount(el, h("div", { class: "row wrap", style: { justifyContent: "space-between", marginBottom: "12px" } }, h("div", { class: "row" }, h("button", { class: "btn icon", "aria-label": "Previous month", onclick: nav(-1) }, h("span", { style: { transform: "rotate(180deg)", display: "inline-flex" } }, icon("chevron"))), h("button", { class: "btn icon", "aria-label": "Next month", onclick: nav(1) }, icon("chevron")), h("button", { class: "btn", onclick: () => { month = new Date(); month.setDate(1); load(); } }, "Today"), label),
    h("div", { class: "row" }, h("a", { class: "btn", href: "/api/calendar.ics", download: "ry-calendar.ics" }, icon("download"), "Export .ics"), h("button", { class: "btn primary", onclick: () => eventDialog(null, { startAt: Math.ceil((Date.now() + 1800_000) / 1800_000) * 1800_000, endAt: Math.ceil((Date.now() + 1800_000) / 1800_000) * 1800_000 + 3600_000 }, load) }, icon("plus"), "New event"))), grid, h("p", { class: "hint", style: { marginTop: "8px" } }, `Times shown in ${getTz()}. RY warns before double-booking and never moves your events without asking.`));
  await load();
}

// ---------------- Reminders ----------------
async function reminders(el) {
  const list = h("div");
  const load = async () => {
    const [p, f] = await Promise.all([get("/reminders?status=pending"), get("/reminders?status=fired")]);
    mount(list, sect("Upcoming", p.reminders.length ? p.reminders.map((r) => h("div", { class: "list-row" }, h("span", { class: "chip" }, when(r.remindAt)), h("div", { class: "grow" }, r.title, r.recurrence && h("span", { class: "muted small" }, ` · repeats ${r.recurrence.freq}`)), h("button", { class: "btn sm", onclick: guard(async () => { await post(`/reminders/${r.id}/snooze`, { minutes: 10 }); load(); }) }, "Snooze 10 min"), h("button", { class: "btn sm icon danger", "aria-label": `Cancel ${r.title}`, onclick: guard(async () => { if (await confirmDialog({ title: "Cancel this reminder?", message: `“${r.title}” won't fire.`, confirmLabel: "Cancel reminder", danger: true })) { await del(`/reminders/${r.id}`, { confirm: true }); load(); } }) }, icon("trash")))) : empty("No upcoming reminders")),
      f.reminders.length > 0 && sect("Recently fired", f.reminders.slice(0, 15).map((r) => h("div", { class: "list-row" }, h("span", { class: "chip plain" }, when(r.lastFiredAt || r.remindAt)), h("div", { class: "grow" }, r.title)))));
  };
  const title = inp("r-title", { maxlength: 300, required: true }), at = inp("r-at", { type: "datetime-local", required: true, value: localInputValue(Date.now() + 3600_000) });
  const rec = h("select", { class: "input", id: "r-rec", "aria-label": "Repeat" }, [["", "Once"], ["daily", "Daily"], ["weekly", "Weekly"]].map(([v, l]) => h("option", { value: v }, l)));
  mount(el, h("form", { class: "card", style: { marginBottom: "22px" }, onsubmit: guard(async (e) => { e.preventDefault(); await post("/reminders", { title: title.value, at: at.value, recurrence: rec.value ? { freq: rec.value, interval: 1 } : undefined }); title.value = ""; toast("Reminder set"); load(); }) },
    h("div", { class: "grid cols-3" }, field("Remind me to…", title, "r-title"), field("When", at, "r-at"), field("Repeat", rec, "r-rec")), h("button", { class: "btn primary", type: "submit" }, "Set reminder"), h("p", { class: "hint", style: { marginTop: "8px" } }, "Reminders fire from the server even when this page is closed (in-app, and as push if you've enabled it in Settings → Notifications).")), list);
  await load();
}

// ---------------- Focus ----------------
async function focus(el) {
  let d = await get("/focus"), tick, off = d.serverTime - Date.now(), openTasks = (await get("/tasks?status=open")).tasks;
  const ring = h("div", { class: "ring", role: "timer", "aria-label": "Focus timer" }), hist = h("div");
  const C = 2 * Math.PI * 108;
  const draw = () => {
    clearInterval(tick); const s = d.running;
    const left = s ? Math.max(0, s.planned_sec - Math.floor((Date.now() + off - s.started_at) / 1000)) : d.settings.focusMin * 60, frac = s ? left / s.planned_sec : 1;
    const mm = String(Math.floor(left / 60)).padStart(2, "0"), ss = String(left % 60).padStart(2, "0");
    mount(ring, h("svg", { viewBox: "0 0 240 240", "aria-hidden": "true", html: `<circle cx="120" cy="120" r="108" fill="none" stroke="var(--primary-soft)" stroke-width="10"/><circle cx="120" cy="120" r="108" fill="none" stroke="var(--accent)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - frac)}"/>` }), h("div", { class: "t" }, `${mm}:${ss}`));
    if (s && left <= 0) { clearInterval(tick); return finish("completed"); }
    if (s) tick = setInterval(draw, 1000);
  };
  const finish = guard(async (status) => { await post(`/focus/${d.running.id}/end`, { status }); toast(status === "completed" ? "Session complete. Nice work." : "Session stopped."); d = await get("/focus"); drawAll(); });
  const taskSel = h("select", { class: "input", "aria-label": "Task for this session", style: { maxWidth: "280px" } }, h("option", { value: "" }, "No specific task"), openTasks.map((t) => h("option", { value: t.id }, t.title)));
  const start = (kind, minutes) => guard(async () => { const r = await post("/focus/start", { kind, minutes, taskId: taskSel.value || undefined }); d = await get("/focus"); off = d.serverTime - Date.now(); drawAll(); });
  const controls = h("div", { class: "row wrap", style: { justifyContent: "center", marginTop: "16px" } });
  const drawAll = () => {
    draw(); const s = d.running;
    mount(controls, s ? [h("div", { class: "chip" }, `${s.kind.replace("_", " ")} session`), h("button", { class: "btn", onclick: () => finish("abandoned") }, "Stop"), h("button", { class: "btn primary", onclick: () => finish("completed") }, "Finish early")] : [taskSel, h("button", { class: "btn primary", onclick: start("focus") }, `Focus ${d.settings.focusMin} min`), h("button", { class: "btn", onclick: start("break") }, `Break ${d.settings.breakMin} min`), h("button", { class: "btn", onclick: start("long_break") }, `Long break ${d.settings.longBreakMin} min`)]);
    mount(hist, sect("Recent sessions", d.history.length ? d.history.slice(0, 12).map((f) => h("div", { class: "list-row" }, h("span", { class: "chip " + (f.status === "completed" ? "ok" : "plain") }, f.status), h("div", { class: "grow" }, `${f.kind.replace("_", " ")}${f.task_title ? " · " + f.task_title : ""}`), h("span", { class: "muted small" }, `${Math.round((f.actual_sec || 0) / 60)} min · ${relTime(f.started_at)}`))) : empty("No sessions yet")));
  };
  mount(el, h("div", { style: { textAlign: "center" } }, ring, controls), h("div", { style: { marginTop: "30px" } }, hist), h("p", { class: "hint" }, "The timer runs from the server clock, so it stays correct if you close this tab. Lengths are in Settings → Preferences."));
  drawAll(); return () => clearInterval(tick);
}

// ---------------- Notes ----------------
async function notes(el) {
  let { notes: list } = await get("/notes");
  const box = h("div");
  const draw = () => mount(box, list.length ? list.map((n) => h("div", { class: "card", style: { marginBottom: "10px" } }, h("div", { class: "row", style: { justifyContent: "space-between" } }, h("strong", null, n.title || "Untitled note"), h("span", { class: "tiny muted" }, relTime(n.updatedAt))), h("p", { style: { whiteSpace: "pre-wrap", margin: "8px 0" } }, n.body.length > 400 ? n.body.slice(0, 400) + "…" : n.body), h("div", { class: "row" }, h("button", { class: "btn sm", onclick: () => edit(n) }, "Edit"), h("button", { class: "btn sm danger", onclick: guard(async () => { if (await confirmDialog({ title: "Delete this note?", message: "It will be permanently deleted.", confirmLabel: "Delete", danger: true })) { await del(`/notes/${n.id}`, { confirm: true }); list = list.filter((x) => x.id !== n.id); draw(); } }) }, "Delete")))) : empty("No notes yet", "Capture quick thoughts here."));
  const edit = (n) => { const t = inp("n-title", { value: n?.title || "", maxlength: 200 }), b = h("textarea", { class: "input", id: "n-body", rows: 8, maxlength: 100000 }, n?.body || ""); modal({ title: n ? "Edit note" : "New note", wide: true, body: [field("Title", t, "n-title"), field("Note", b, "n-body")], actions: [{ label: "Cancel" }, { label: "Save", primary: true, keepOpen: true, onClick: async (close) => { try { n ? await patch(`/notes/${n.id}`, { title: t.value, body: b.value }) : await post("/notes", { title: t.value, body: b.value }); close(); list = (await get("/notes")).notes; draw(); } catch (e) { toast(errMsg(e), { error: true }); } } }] }); };
  mount(el, h("div", { class: "row", style: { justifyContent: "flex-end", marginBottom: "12px" } }, h("button", { class: "btn primary", onclick: () => edit(null) }, icon("plus"), "New note")), box); draw();
}

// ---------------- Insights ----------------
async function insights(el) {
  const a = await get("/analytics"), w = await get("/weekly-plan");
  const c1 = h("div", { class: "chart-box" }), c2 = h("div", { class: "chart-box" });
  const stat = (v, l) => h("div", { class: "card stat" }, h("div", { class: "v" }, v), h("div", { class: "l" }, l));
  mount(el, h("p", { class: "hint", style: { marginBottom: "12px" } }, `Based on ${a.basedOn}. Nothing here is estimated or scored.`),
    h("div", { class: "grid cols-3", style: { marginBottom: "18px" } }, stat(a.totals.completed, "Completed"), stat(a.totals.pending, "Open"), stat(a.totals.overdue, "Overdue"), stat(a.totals.dueIn7Days, "Due in 7 days"), stat(a.completionRate == null ? "—" : Math.round(a.completionRate * 100) + "%", "Completion rate"), stat(`${a.focusThisWeek.minutes} min`, `Focus this week (${a.focusThisWeek.sessions} sessions)`)),
    h("div", { class: "grid cols-2" }, c1, c2),
    sect("Workload", h("p", null, `${a.workload.eventHoursNext7Days} h of events in the next 7 days · ${a.workload.estimatedTaskHoursOpen} h estimated for open tasks${a.workload.tasksWithoutEstimate ? ` (${a.workload.tasksWithoutEstimate} without an estimate, not counted)` : ""}.`)),
    sect(`Next 7 days (${w.range})`, w.days.map((d) => h("div", { class: "list-row" }, h("strong", { style: { minWidth: "120px" } }, d.day), h("span", { class: "grow muted small" }, `${d.events} event${d.events === 1 ? "" : "s"} · ${d.hours} h`, d.deadlines?.length ? ` · due: ${d.deadlines.join(", ")}` : "")))));
  renderChart({ type: "bar", title: "Tasks completed vs created per week", labels: a.weekly.map((x) => x.label), datasets: [{ label: "Completed", data: a.weekly.map((x) => x.completed) }, { label: "Created", data: a.weekly.map((x) => x.created) }] }, c1);
  if (a.categories.length) renderChart({ type: "doughnut", title: "Open tasks by category", labels: a.categories.map((x) => x.name), datasets: [{ label: "Open", data: a.categories.map((x) => x.count) }] }, c2); else c2.append(empty("No open tasks", "Categories appear when you have some."));
}
