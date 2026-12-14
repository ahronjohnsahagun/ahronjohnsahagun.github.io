/* Lakbay SmartUI: the on-screen side of js/brain.js.
   Builds the HTML for: "Ask Lakbay" (describe a trip in words), smart picks, price insight, per-flight scores and reasons,
   the priority switch, the seat assistant and the pre-booking trip check. The pages (app.js, flow.js) call these and wire the events. */
(function () {
  "use strict";
  const E = window.Engine, B = window.Brain, UI = window.UI;
  const { esc, icon, money } = UI;
  const SPARK = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.9 5.4L19.5 10l-5.6 1.7L12 17l-1.9-5.3L4.5 10l5.6-1.6z"/><path d="M19 3v4M17 5h4M5 17v4M3 19h4"/></svg>`;
  const tz = (c) => E.AP[c].tz;
  const flightLine = (f) => { const a = f.segs[0], z = f.segs[f.segs.length - 1]; return `${E.fmtTime(a.dep, tz(a.from))} → ${E.fmtTime(z.arr, tz(z.to))}`; };
  const carriers = (f) => [...new Set(f.segs.map((s) => E.AL[s.carrier].name))].join(" + ");
  const stopsText = (f) => (f.stops ? `${f.stops} stop${f.stops > 1 ? "s" : ""} · ${f.segs.slice(0, -1).map((s) => s.to).join(", ")}` : "Nonstop");

  /* =========================== Ask Lakbay =========================== */
  const EXAMPLES = ["Manila to Tokyo next Friday, 2 adults, business, nonstop", "Cheap flight to Singapore in March for a week", "Family of 4 to Hong Kong Dec 26 to Dec 30 under 60k"];
  function askHTML() {
    return `<div class="ask"><div class="ask-f" role="search"><label class="ask-l" for="ask-in"><span class="ask-ic">${SPARK}</span><span>Ask Lakbay</span><em>Describe your trip in your own words</em></label>
      <div class="ask-row"><input id="ask-in" class="ask-in" type="text" autocomplete="off" maxlength="220" placeholder="e.g. “${esc(EXAMPLES[0])}”"><button type="button" class="btn pri ask-go">${SPARK} Understand</button></div>
      <div class="ask-ex" aria-label="Examples">${EXAMPLES.map((x) => `<button type="button" class="ask-chip" data-ex="${esc(x)}">${esc(x)}</button>`).join("")}</div></div><div class="ask-out" aria-live="polite" hidden></div></div>`;
  }
  /* URL parameters that carry what the request asked for to the results page */
  function extras(r) {
    const p = [];
    if (r.filters.nonstop) p.push("ns=1");
    if (r.filters.maxPrice != null) p.push("mp=" + r.filters.maxPrice);
    if (r.filters.dep) p.push("dp=" + r.filters.dep.join("."));
    if (r.filters.arr) p.push("ap=" + r.filters.arr.join("."));
    if (r.filters.airlines) p.push("al=" + r.filters.airlines.join("."));
    if (r.filters.via) p.push("via=" + r.filters.via);
    if (r.filters.maxDur) p.push("md=" + r.filters.maxDur);
    if (r.priority) p.push("pr=" + r.priority);
    if (r.prefs.avoidRedeye) p.push("re=1");
    p.push("rq=" + encodeURIComponent(r.text.slice(0, 160)));
    return "&" + p.join("&");
  }
  function runRequest(r) {
    const A = window.App, q = Object.assign({}, A.S.q, r.q);
    q.cabin = r.q.cabin || "Y"; q.ret = r.q.ret || E.addDays(q.dep, 7);
    A.S.q = q; A.resetBooking(); A.save();
    A.go(A.searchHash(q) + extras(r));
  }
  function renderUnderstood(out, r) {
    const chips = r.chips.map((c) => `<li class="ask-c ${c.assumed ? "assumed" : ""}"><span>${esc(c.label)}</span><b>${esc(c.value)}</b>${c.assumed ? "<i>assumed</i>" : ""}</li>`).join("");
    const flex = r.flex && !r.flex.pending && r.flex.fare != null ? `<p class="ask-flex">${icon("check")} Cheapest day I found: <b>${esc(r.fmtDate(r.flex.to))}</b> from about <b>${money(r.flex.fare)}</b> per adult (sample fare).</p>` : "";
    out.hidden = false;
    out.innerHTML = `<div class="ask-head"><b>${r.ok ? "Here's what I understood" : "I need a little more"}</b><span>Check it, then search. Nothing is booked.</span></div>
      <ul class="ask-chips">${chips}</ul>${flex}${r.notes.length ? `<ul class="ask-notes">${r.notes.map((n) => `<li>${icon("info")}${esc(n)}</li>`).join("")}</ul>` : ""}
      <div class="ask-act">${r.ok ? `<button type="button" class="btn pri" data-ask-go>${icon("search")} Search flights</button>` : ""}<button type="button" class="btn" data-ask-edit>Edit my request</button></div>`;
    if (r.ok) { const b = out.querySelector("[data-ask-go]"); b.focus({ preventScroll: true }); }
  }
  function wireAsk(form, ctx) {
    const root = form.querySelector(".ask"); if (!root) return;
    const input = root.querySelector(".ask-in"), out = root.querySelector(".ask-out"), f = root.querySelector(".ask-f");
    let last = null;
    const submit = () => {
      const t = input.value.trim();
      if (!t) { UI.toast("Type where you want to go and when, or tap an example."); input.focus(); return; }
      last = B.parseTrip(t, { from: ctx.from(), trip: ctx.trip(), currency: UI.getCurrency() });
      renderUnderstood(out, last);
    };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
    root.querySelector(".ask-go").addEventListener("click", submit);
    root.querySelector(".ask-ex").addEventListener("click", (e) => { const b = e.target.closest("[data-ex]"); if (b) { input.value = b.dataset.ex; submit(); } });
    out.addEventListener("click", (e) => { if (e.target.closest("[data-ask-go]") && last) runRequest(last); else if (e.target.closest("[data-ask-edit]")) { input.focus(); input.select(); } });
  }

  /* =========================== Results =========================== */
  const FILTER_LABEL = { nonstop: "Nonstop only", via: (v) => `Via ${E.AP[v] ? E.AP[v].city : v}` };
  function requestBar(P, text) {
    const bits = [];
    if (P.ns) bits.push("Nonstop only");
    if (P.mp) bits.push(`Up to ${money(+P.mp)} per adult`);
    if (P.dp) bits.push("Departing " + P.dp.map((i) => B.BUCKETS[i][0].toLowerCase()).join(" / "));
    if (P.ap) bits.push("Arriving " + P.ap.map((i) => B.BUCKETS[i][0].toLowerCase()).join(" / "));
    if (P.al) bits.push(P.al.map((c) => (E.AL[c] ? E.AL[c].name : c)).join(", "));
    if (P.via) bits.push(FILTER_LABEL.via(P.via));
    if (P.md) bits.push(`Up to ${E.fmtDur(+P.md)}`);
    if (P.re) bits.push("Avoiding red-eyes");
    return `<div class="reqbar"><span class="reqbar-ic">${SPARK}</span><div><b>From your request</b><span>“${esc(text)}”</span>${bits.length ? `<ul>${bits.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}</div>${bits.length ? `<button type="button" class="btn sm" data-clearreq>Clear these filters</button>` : ""}</div>`;
  }
  function priorityBar(cur) {
    return `<div class="prio" role="radiogroup" aria-label="What matters most to you"><span class="prio-l">${SPARK} Optimise for</span>${Object.entries(B.PRIORITIES).map(([k, v]) => `<button type="button" role="radio" aria-checked="${k === cur}" data-prio="${k}" title="${esc(v.hint)}">${esc(v.label)}</button>`).join("")}</div>`;
  }
  function profileNote(pr) {
    if (pr.off) return `<p class="pnote">Personalisation is off. <button type="button" class="lnk" data-learn="on">Turn on</button></p>`;
    if (pr.n >= 2) return `<p class="pnote">${icon("check")} Personalised from your last ${pr.n} choice${pr.n > 1 ? "s" : ""}${pr.lines.length ? ` (${esc(pr.lines.join(" · "))})` : ""}. Stored only in this browser. <button type="button" class="lnk" data-learn="forget">Forget</button> · <button type="button" class="lnk" data-learn="off">Turn off</button></p>`;
    return "";
  }
  function picksHTML(p, all, prio) {
    if (!p) return "";
    const entries = [];
    const add = (f, label, cls) => { const e = entries.find((x) => x.f.id === f.id); if (e) e.labels.push([label, cls]); else entries.push({ f, labels: [[label, cls]] }); };
    add(p.best, prio === "balanced" ? "Best overall" : `Best for: ${B.PRIORITIES[prio].label.toLowerCase()}`, "best"); add(p.cheapest, "Cheapest", "low"); add(p.fastest, "Fastest", "fast");
    return `<div class="picks3" aria-label="Smart picks">${entries.map(({ f, labels }, i) => `<article class="pk3 ${labels[0][1]}"><div class="pk3-l">${labels.map(([l, c]) => `<span class="pk3-tag ${c}">${esc(l)}</span>`).join("")}</div>
      <div class="pk3-main"><div class="pk3-price">${money(f.adult)}<small>per adult</small></div><div class="pk3-info"><b>${flightLine(f)}</b><span>${esc(carriers(f))}</span><span>${E.fmtDur(f.duration)} · ${esc(stopsText(f))}</span></div></div>
      ${i === 0 && labels[0][1] === "best" ? `<p class="pk3-why">${esc(B.explainPick(f, all))}</p>` : `<p class="pk3-why">${esc(f.smart.pros[0] || f.smart.cons[0] || "")}</p>`}
      <button type="button" class="btn sm pri" data-sp="${f.id}">Select this flight</button></article>`).join("")}</div>`;
  }
  function cardSmart(f) {
    const s = f.smart; if (!s) return "";
    const pro = s.pros.slice(0, 2).map((t) => `<span class="sm-chip pro">${icon("check")}${esc(t)}</span>`);
    const con = s.cons.slice(0, 2).map((t) => `<span class="sm-chip con"><i aria-hidden="true">!</i>${esc(t)}</span>`);
    const risk = s.risk === "high" ? `<span class="sm-risk high" title="${esc(s.riskWhy.join("; "))}">Risky connection</span>` : s.risk === "medium" && f.stops ? `<span class="sm-risk" title="${esc(s.riskWhy.join("; "))}">Check connection</span>` : "";
    return `<div class="rsmart"><span class="sm-score v-${s.verdict.toLowerCase()}" title="Smart score: price, time and comfort combined (${esc(B.PRIORITIES[s.priority].label)})"><b>${s.score}</b><small>${s.verdict}</small></span><div class="sm-why">${pro.join("")}${con.join("")}${risk}</div></div>`;
  }
  function insightHTML(pi, date) {
    if (!pi || !pi.ok) return "";
    const lo = pi.min, hi = pi.max, span = Math.max(1, hi - lo);
    const bars = pi.series.map((s) => `<button type="button" class="pb ${s.k === date ? "on" : ""} ${pi.cheapest && s.k === pi.cheapest.k ? "low" : ""}" style="--h:${Math.round(22 + 78 * ((s.fare - lo) / span))}%" data-pdate="${s.k}" aria-label="${UI.weekday(s.k)} ${UI.fmtLong(s.k)}, from ${money(s.fare)}${s.k === date ? ", selected" : ""}" title="${UI.weekday(s.k).slice(0, 3)} ${UI.fmtLong(s.k)} · ${money(s.fare)}"></button>`).join("");
    const icn = pi.verdict === "great" ? "check" : pi.verdict === "high" ? "info" : "clock";
    return `<section class="pi pi-${pi.verdict}" aria-label="Price insight"><div class="pi-top"><span class="pi-ic">${icon(icn)}</span><div><b>${esc(pi.headline)}</b><ul>${pi.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></div>
      ${pi.cheapest ? `<button type="button" class="btn sm pri pi-go" data-pdate="${pi.cheapest.k}">Switch to ${UI.weekday(pi.cheapest.k).slice(0, 3)} ${UI.fmtLong(pi.cheapest.k).replace(/ \d{4}$/, "")} · save ${money(pi.cheapest.save)}</button>` : ""}</div>
      <div class="pi-chart" role="group" aria-label="Lowest fare by date around your date">${bars}</div>
      <div class="pi-axis"><span>${UI.fmtLong(pi.series[0].k).replace(/ \d{4}$/, "")}</span><span>Lowest fare per day · ${money(lo)} to ${money(hi)}</span><span>${UI.fmtLong(pi.series[pi.series.length - 1].k).replace(/ \d{4}$/, "")}</span></div>
      <p class="pi-note">Based on this demo's sample fare model, not live prices. The price outlook reads the model's own lead-time steps.</p></section>`;
  }

  /* =========================== Seat assistant =========================== */
  function seatAssistantHTML(SA, opts) {
    const pref = (v, l) => `<button type="button" role="radio" aria-checked="${SA.pref === v}" data-sa-pref="${v}">${l}</button>`;
    const tog = (k, l, hint) => `<button type="button" class="sa-t" aria-pressed="${!!SA[k]}" data-sa-opt="${k}" title="${esc(hint)}">${SA[k] ? icon("check") : ""}${l}</button>`;
    return `<div class="sa"><div class="sa-h"><span class="sa-ic">${SPARK}</span><div><b>Seat assistant</b><span>Tell me what matters and I'll pick seats for everyone. You can still change any seat afterwards.</span></div></div>
      <div class="sa-opts"><div class="sa-seg" role="radiogroup" aria-label="Seat position">${pref("any", "No preference")}${pref("window", "Window")}${pref("aisle", "Aisle")}</div>
        <div class="sa-togs">${opts.group ? tog("together", "Sit together", "Keep the whole group in one row") : ""}${tog("legroom", "Extra legroom", "Prefer bulkhead and exit rows")}${tog("forward", "Near the front", "Quicker to get off")}${tog("free", "Lowest cost", "Choose the cheapest seats")}</div></div>
      <div class="sa-act"><button type="button" class="btn pri sm" id="sa-go">${SPARK} Pick seats for me</button>${opts.multi ? `<label class="sa-all"><input type="checkbox" id="sa-all" ${SA.all ? "checked" : ""}> Do the same for every flight</label>` : ""}</div>
      <p class="sa-note" aria-live="polite">${SA.msg ? esc(SA.msg) : "This replaces the seats you have chosen on " + (opts.multi ? "the flights it applies to." : "this flight.")}</p></div>`;
  }

  /* =========================== Trip check =========================== */
  function tripCheckHTML(tc, hashes) {
    const items = tc.items;
    const link = (it) => it.fix === "seats" ? `<a class="tck-fix" href="#/book/seats">Open seats</a>` : it.fix === "flights" ? `<a class="tck-fix" href="${hashes.flights}">Change flight</a>` : "";
    return `<div class="panel tck ${tc.clear ? "ok" : "warn"}"><div class="panel-h"><div><h3>${SPARK} Smart trip check</h3><p>${tc.clear ? "No problems found. A few things worth knowing before you confirm:" : `${tc.warns} thing${tc.warns > 1 ? "s" : ""} worth fixing before you confirm:`}</p></div></div>
      <ul class="tck-list">${items.map((it) => `<li class="tck-i ${it.level}"><span class="tck-ic">${it.level === "warn" ? "!" : icon("info")}</span><div><b>${esc(it.title)}</b><span>${esc(it.detail)}</span></div>${link(it)}</li>`).join("")}</ul></div>`;
  }

  window.SmartUI = { askHTML, wireAsk, extras, requestBar, priorityBar, profileNote, picksHTML, cardSmart, insightHTML, seatAssistantHTML, tripCheckHTML, SPARK };
})();
