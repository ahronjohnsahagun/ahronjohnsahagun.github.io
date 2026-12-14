/* Lakbay booking flow: results → cabin → seats → passengers → summary → confirmation.
   Seven visible steps: Flight Search, Flight Selection, Cabin Class, Seat Selection, Passenger Details, Booking Summary, Confirmation.
   Nothing the traveller chose is ever changed silently: when a change invalidates something (e.g. a new cabin clears seats), a message says so. */
(function () {
  "use strict";
  const E = window.Engine, D = window.Docs, UI = window.UI, Art = window.Art, A = window.App;
  const { $, $$, esc, icon, flag, money } = UI;
  const SU = window.SmartUI, B = window.Brain;
  const main = $("#main"), S = A.S, save = A.save, go = A.go, views = A.views;
  const STEPS = ["Flight Search", "Flight Selection", "Cabin Class", "Seat Selection", "Passenger Details", "Booking Summary", "Confirmation"];
  const progress = (n) => `<nav class="bkprog" aria-label="Booking progress" style="--p:${((Math.min(n, STEPS.length) - 1) / (STEPS.length - 1)) * 100}%">
    <div class="bkprog-now"><span>Step ${Math.min(n, STEPS.length)} of ${STEPS.length}</span><b>${STEPS[Math.min(n, STEPS.length) - 1]}</b></div>
    <ol class="bkprog-list">${STEPS.map((s, i) => `<li class="bks ${i + 1 < n ? "done" : i + 1 === n ? "on" : ""}" ${i + 1 === n ? 'aria-current="step"' : ""}><i>${i + 1 < n ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>` : i + 1}</i><span>${s}</span></li>`).join("")}</ol>
    <div class="bkprog-bar" aria-hidden="true"><i></i></div></nav>`;
  const tzOf = (c) => E.AP[c].tz;
  /* Banner for a featured arrival city (nothing for other airports, or when it has no photo to show) */
  const destBanner = (code) => { const d = A.destByCode(code), pic = d && UI.img(d.id, d.photo, 1400, d.city); return pic ? `<div class="dest-banner" style="--tint:${d.tint}">${pic}<div><h2>${esc(d.city)}</h2><span>Best time: ${esc(d.best)}</span></div></div>` : ""; };
  const paxList = () => { const p = S.q.pax, out = []; for (let i = 0; i < p.adults; i++) out.push({ type: "Adult" }); for (let i = 0; i < p.children; i++) out.push({ type: "Child" }); for (let i = 0; i < p.infants; i++) out.push({ type: "Infant" }); return out; };
  const journeys = () => [S.sel.out && { k: "out", f: S.sel.out, label: "Outbound" }, S.sel.ret && { k: "ret", f: S.sel.ret, label: "Return" }].filter(Boolean);
  const itins = () => journeys().map((j) => E.withCabin(j.f, S.cabins[j.k] || j.f.cabin));
  const segKeys = () => itins().flatMap((it, ii) => it.segs.map((s, si) => ({ key: `${ii}-${si}`, seg: s, it, ii })));
  const seatLines = () => {
    const out = [], pl = paxList();
    segKeys().forEach(({ key, seg, it }) => { const map = E.seatMap(seg); (S.seats[key] || []).forEach((id, pi) => {
      if (!id || pl[pi].type === "Infant") return;
      const st = map.sections.flatMap((s) => s.rows.flatMap((r) => r.groups.flat())).find((x) => x.id === id);
      if (st && st.fee) out.push({ seat: id, kind: E.SEAT_TYPES[st.type].label, flight: seg.flight, pax: `Passenger ${pi + 1}`, fee: st.fee });
    }); });
    return out;
  };
  const priceNow = () => E.price(itins(), S.q.pax, { seatLines: seatLines(), bags: S.bags });
  const needSel = () => { if (!S.sel || !S.sel.out || (S.q.trip === "round" && !S.sel.ret)) { UI.toast("Choose your flights first."); go("#/"); return true; } return false; };

  /* ---------- time helpers ---------- */
  const plusDay = (f) => { const a = f.segs[0], z = f.segs[f.segs.length - 1]; return E.dayDiff(E.localDateKey(a.dep, tzOf(a.from)), E.localDateKey(z.arr, tzOf(z.to))); };
  const depH = (f) => { const s = f.segs[0], t = E.fmtTime(s.dep, tzOf(s.from)); return +t.slice(0, 2) + +t.slice(3) / 60; };
  const arrH = (f) => { const s = f.segs[f.segs.length - 1], t = E.fmtTime(s.arr, tzOf(s.to)); return +t.slice(0, 2) + +t.slice(3) / 60; };
  const BUCKETS = [["Early morning", "04–08", 4, 8], ["Morning", "08–12", 8, 12], ["Afternoon", "12–17", 12, 17], ["Evening", "17–21", 17, 21], ["Night", "21–04", 21, 28]];
  const inBucket = (h, b) => { const x = h < 4 ? h + 24 : h; return x >= b[2] && x < b[3]; };
  const names = (f) => [...new Set(f.segs.map((s) => E.AL[s.carrier].name))];
  const layover = (f, i) => Math.round((f.segs[i + 1].dep - f.segs[i].arr) / 60000);

  /* ======================= Results ======================= */
  views.flights = function (r) {
    A.title("Flights");
    const P = r.params;
    if (P.get("from") && P.get("to")) {
      const q = A.blankQ();
      Object.assign(q, { from: P.get("from"), to: P.get("to"), dep: P.get("dep") || q.dep, trip: P.get("trip") === "one" ? "one" : "round", cabin: P.get("c") || "Y",
        pax: { adults: Math.max(1, +P.get("ad") || 1), children: +P.get("ch") || 0, infants: +P.get("in") || 0 } });
      q.ret = P.get("ret") || E.addDays(q.dep, 7);
      if (!E.CABINS[q.cabin]) q.cabin = "Y";
      const sig = (x) => JSON.stringify([x.from, x.to, x.dep, x.ret, x.trip, x.pax, x.cabin]);
      if (sig(q) !== sig(S.q)) { S.q = q; A.resetBooking(); } // a changed search starts a new selection (explicitly, by searching again)
      Object.assign(S.q, q);
    }
    const q = S.q;
    if (!q.from || !q.to) {
      main.innerHTML = `<div class="wrap"><header class="page-head"><span class="eyebrow">Flights</span><h1>Search flights</h1></header><div id="sf" style="margin-top:20px"></div></div>`;
      A.searchForm($("#sf")); return;
    }
    const round = q.trip === "round";
    let leg = round && P.get("leg") === "ret" && S.sel && S.sel.out ? "ret" : "out";
    if (leg === "out" && P.get("leg") !== "ret") { /* first stage */ }
    const from = leg === "out" ? q.from : q.to, to = leg === "out" ? q.to : q.from, date = leg === "out" ? q.dep : q.ret;
    const O = E.AP[from], Dst = E.AP[to];
    const cabinName = E.CABINS[q.cabin].name;
    main.innerHTML = `<div class="wrap">${progress(2)}
      <div class="sumbar"><span class="rt">${from} ${icon("plane")} ${to}</span><span class="meta">${esc(O.city)} to ${esc(Dst.city)} · ${UI.fmtLong(date)} · ${window.Docs.paxSummary(q.pax)} · ${cabinName}</span><button class="btn sm" id="mod" type="button" aria-expanded="false">Modify search</button></div>
      <div class="modify" id="modify" hidden></div>
      ${destBanner(to)}
      ${round ? `<div class="leg-banner"><b>${leg === "out" ? "Step 1 of 2: choose your outbound flight" : "Step 2 of 2: choose your return flight"}</b>${leg === "ret" ? `<span class="picked">${D.logoHTML(S.sel.out.carrier, "sm")} Outbound ${S.sel.out.from}→${S.sel.out.to} · ${E.fmtTime(S.sel.out.segs[0].dep, tzOf(S.sel.out.from))} · ${UI.money(S.sel.out.adult)} <button type="button" class="btn sm ghost" id="chg">Change</button></span>` : ""}</div>` : ""}
      <div class="datestrip" id="strip" aria-label="Flexible dates"></div>
      <p class="tznote">${icon("clock")} All flight times are displayed in the local time of each airport.</p>
      <div class="res-layout"><aside class="filters" id="filters" aria-label="Filters"></aside><section aria-live="polite" id="res"></section></div></div>`;
    const modHost = $("#modify");
    $("#mod").onclick = () => { const o = modHost.hidden; modHost.hidden = !o; $("#mod").setAttribute("aria-expanded", o); if (o && !modHost.firstChild) A.searchForm(modHost); };
    const chg = $("#chg"); if (chg) chg.onclick = () => { S.sel.out = null; S.sel.ret = null; S.cabins = {}; S.seats = {}; save(); go(A.searchHash(q)); };

    /* flexible dates */
    const strip = $("#strip");
    const minD = leg === "ret" ? (q.dep) : E.todayKey();
    const drawStrip = () => {
      const start = E.addDays(date, -3);
      let h = `<button type="button" class="arrow back" aria-label="Earlier dates" ${E.addDays(start, -7) < minD && start <= minD ? "disabled" : ""}>${icon("chev")}</button>`;
      const cells = []; for (let i = 0; i < 7; i++) cells.push(E.addDays(start, i));
      const fares = cells.map((k) => (k < minD ? null : E.lowestFare(from, to, k, q.cabin)));
      const low = Math.min(...fares.filter((x) => x != null));
      cells.forEach((k, i) => { h += `<button type="button" data-k="${k}" class="${k === date ? "on" : ""} ${fares[i] === low ? "low" : ""}" ${k < minD ? "disabled" : ""} aria-label="${UI.weekday(k)} ${UI.fmtLong(k)}, ${fares[i] != null ? "from " + money(fares[i]) : "no sample flights"}"><span class="dn">${UI.weekday(k).slice(0, 3)} ${UI.fmtLong(k).replace(/ \d{4}$/, "")}</span><span class="dp ${fares[i] == null ? "none" : ""}">${fares[i] != null ? money(fares[i]) : "—"}</span></button>`; });
      h += `<button type="button" class="arrow" aria-label="Later dates">${icon("chev")}</button>`;
      strip.innerHTML = h;
    };
    let prio = B && ["balanced", "cheapest", "fastest", "comfort"].includes(P.get("pr")) ? P.get("pr") : "balanced";
    const keepPr = () => (prio !== "balanced" ? "&pr=" + prio : "");
    const changeDate = (k) => {
      if (k < minD) { UI.toast("That date is before your outbound flight."); return; }
      const nq = JSON.parse(JSON.stringify(q));
      if (leg === "out") { nq.dep = k; if (round && nq.ret < k) nq.ret = k; if (round) { const gap = Math.max(0, E.dayDiff(q.dep, q.ret)); nq.ret = E.addDays(k, gap); } }
      else nq.ret = k;
      if (leg === "ret") { S.sel.ret = null; S.q = nq; save(); go(A.searchHash(nq) + "&leg=ret" + keepPr()); } else { S.q = nq; S.sel = null; S.cabins = {}; S.seats = {}; save(); go(A.searchHash(nq) + keepPr()); }
    };
    strip.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b || b.disabled) return;
      let k = b.dataset.k;
      if (!k) { const sh = b.classList.contains("back") ? -7 : 7; k = E.addDays(date, sh); if (k < minD) k = minD; }
      changeDate(k);
    });
    drawStrip();

    /* loading → results */
    const res = $("#res"), filt = $("#filters");
    res.innerHTML = `<div class="loading-line"><svg class="ic pl"><use href="#i-plane"/></svg> Searching sample schedules for ${from} → ${to}…</div>${'<div class="skel" style="margin-bottom:12px"></div>'.repeat(4)}`;
    let allRef = null;
    const token = {}; views.flights.token = token;
    setTimeout(() => { if (views.flights.token !== token) return; show(); }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650);

    function show() {
      const resu = E.search({ from, to, date, cabin: q.cabin });
      let all = resu.flights;
      if (resu.error) {
        const msg = { "same-airport": "Origin and destination are the same airport.", "too-close": "These two airports are too close together for a flight in the demo network." }[resu.error] || "We couldn't read this search.";
        res.innerHTML = `<div class="empty"><div class="em-ic">${icon("info")}</div><h3>No flights for this search</h3><p>${msg}</p><div class="acts"><button class="btn pri" onclick="document.getElementById('mod').click()">Modify search</button></div></div>`; filt.style.display = "none"; return;
      }
      const F = { stops: new Set(), al: new Set(), dep: new Set(), arr: new Set(), maxP: Infinity, maxD: Infinity, sort: "rec", via: null };
      allRef = all;
      const pr = all.map((f) => f.adult), pMin = Math.min(...pr, 0), pMax = Math.max(...pr, 1), dMax = Math.max(...all.map((f) => f.duration), 60), dMin = Math.min(...all.map((f) => f.duration), 60);
      F.maxP = pMax; F.maxD = dMax;
      const alMap = {}; all.forEach((f) => { names(f).forEach((n, i) => { const code = [...new Set(f.segs.map((s) => s.carrier))][i]; alMap[code] = alMap[code] ? Math.min(alMap[code], f.adult) : f.adult; }); });
      const rec = (f) => f.adult * 0.55 + f.duration * 14 + f.stops * 1800;
      const req = { text: P.get("rq") || "", ns: P.get("ns") === "1", mp: P.get("mp") ? +P.get("mp") : null, dp: P.get("dp") ? P.get("dp").split(".").map(Number) : null, ap: P.get("ap") ? P.get("ap").split(".").map(Number) : null, al: P.get("al") ? P.get("al").split(".") : null, via: P.get("via") || null, md: P.get("md") ? +P.get("md") : null, re: P.get("re") === "1" };
      let reqOn = !!req.text && leg === "out";
      const analyze = () => { if (B) B.analyze(all, { priority: prio, learned: B.profile(), prefs: { avoidRedeye: req.re } }); };
      analyze();
      const sorters = { rec: (a, b) => (B ? b.smart.score - a.smart.score || a.adult - b.adult : rec(a) - rec(b)), low: (a, b) => a.adult - b.adult, dep: (a, b) => a.segs[0].dep - b.segs[0].dep, depl: (a, b) => b.segs[0].dep - a.segs[0].dep, arr: (a, b) => a.segs.slice(-1)[0].arr - b.segs.slice(-1)[0].arr, dur: (a, b) => a.duration - b.duration };
      const applyF = () => all.filter((f) => (!F.stops.size || F.stops.has(Math.min(f.stops, 2))) && (!F.al.size || f.segs.some((s) => F.al.has(s.carrier))) && (!F.dep.size || [...F.dep].some((i) => inBucket(depH(f), BUCKETS[i]))) && (!F.arr.size || [...F.arr].some((i) => inBucket(arrH(f), BUCKETS[i]))) && (!F.via || f.segs.slice(0, -1).some((s) => s.to === F.via)) && f.adult <= F.maxP && f.duration <= F.maxD);
      const stopCt = (n) => all.filter((f) => Math.min(f.stops, 2) === n).length;
      const stopMin = (n) => { const l = all.filter((f) => Math.min(f.stops, 2) === n); return l.length ? Math.min(...l.map((f) => f.adult)) : null; };
      filt.innerHTML = `<div class="fhead"><b>Filters</b><button class="btn sm ghost" type="button" id="fclr">Reset</button></div>
        <div class="fgroup"><h4>Stops</h4>${[0, 1, 2].map((n) => stopCt(n) ? `<label class="chk"><input type="checkbox" data-stops="${n}"> ${["Nonstop", "1 stop", "2+ stops"][n]}<span class="r">${money(stopMin(n))}</span></label>` : "").join("")}</div>
        <div class="fgroup"><h4>Airlines</h4>${Object.entries(alMap).sort((a, b) => a[1] - b[1]).map(([c, p]) => `<label class="chk"><input type="checkbox" data-al="${c}">${D.logoHTML(c, "sm")} ${esc(E.AL[c].name)}<span class="r">${money(p)}</span></label>`).join("")}</div>
        <div class="fgroup"><h4>Departure time <span style="text-transform:none;letter-spacing:0">(${esc(O.city)})</span></h4><div class="tbuckets">${BUCKETS.map((b, i) => `<button type="button" data-dep="${i}" aria-pressed="false">${b[0]}<small>${b[1]}</small></button>`).join("")}</div></div>
        <div class="fgroup"><h4>Arrival time <span style="text-transform:none;letter-spacing:0">(${esc(Dst.city)})</span></h4><div class="tbuckets">${BUCKETS.map((b, i) => `<button type="button" data-arr="${i}" aria-pressed="false">${b[0]}<small>${b[1]}</small></button>`).join("")}</div></div>
        <div class="fgroup"><h4>Max price (adult)</h4><input type="range" id="fp" min="${pMin}" max="${pMax}" step="50" value="${pMax}" aria-label="Maximum price"><div class="range-v"><span>${money(pMin)}</span><b id="fpv" style="color:var(--ink)">${money(pMax)}</b></div></div>
        <div class="fgroup"><h4>Max duration</h4><input type="range" id="fd" min="${dMin}" max="${dMax}" step="15" value="${dMax}" aria-label="Maximum duration"><div class="range-v"><span>${E.fmtDur(dMin)}</span><b id="fdv" style="color:var(--ink)">${E.fmtDur(dMax)}</b></div></div>
        <button class="btn pri" type="button" id="fdone" style="width:100%;margin-top:8px;display:none">Show results</button>`;
      filt.style.display = "";
      const syncUI = () => {
        $$("[data-stops]", filt).forEach((c) => { c.checked = F.stops.has(+c.dataset.stops); });
        $$("[data-al]", filt).forEach((c) => { c.checked = F.al.has(c.dataset.al); });
        for (const k of ["dep", "arr"]) $$(`[data-${k}]`, filt).forEach((b) => b.setAttribute("aria-pressed", F[k].has(+b.dataset[k])));
        $("#fp").value = Math.min(pMax, Math.max(pMin, F.maxP)); $("#fpv").textContent = money(F.maxP);
        $("#fd").value = Math.min(dMax, Math.max(dMin, F.maxD)); $("#fdv").textContent = E.fmtDur(F.maxD);
      };
      if (reqOn) {
        if (req.ns) F.stops.add(0);
        if (req.mp != null) F.maxP = Math.min(pMax, req.mp);
        if (req.dp) req.dp.forEach((i) => F.dep.add(i));
        if (req.ap) req.ap.forEach((i) => F.arr.add(i));
        if (req.al) req.al.filter((c) => alMap[c]).forEach((c) => F.al.add(c));
        if (req.md) F.maxD = Math.min(dMax, Math.max(req.md, 1));
        if (req.via) F.via = req.via;
        syncUI();
      }
      let insight = null;
      if (B) { try { insight = B.priceInsight(from, to, date, q.cabin); } catch (e) { insight = null; } if (insight && insight.ok && leg === "ret") { insight.series = insight.series.filter((x) => x.k >= minD); if (insight.cheapest && insight.cheapest.k < minD) insight.cheapest = null; if (insight.series.length < 5) insight = null; } }
      const cheapestByAl = Object.entries(alMap).map(([c]) => { const l = all.filter((f) => f.segs.some((s) => s.carrier === c)); const b = l.slice().sort((x, y) => x.adult - y.adult)[0]; const ns = l.filter((f) => f.stops === 0).sort((x, y) => x.adult - y.adult)[0]; return { c, b, ns, fast: l.slice().sort((x, y) => x.duration - y.duration)[0] }; }).sort((a, b) => a.b.adult - b.b.adult);
      const draw = () => {
        const list = applyF().sort(sorters[F.sort]);
        const best = Math.min(...all.map((f) => f.adult));
        const pk = B && list.length >= 3 ? B.picks(list) : null;
        res.innerHTML = `${reqOn ? SU.requestBar({ ns: F.stops.size === 1 && F.stops.has(0), mp: req.mp != null ? F.maxP : null, dp: F.dep.size ? [...F.dep] : null, ap: F.arr.size ? [...F.arr] : null, al: F.al.size ? [...F.al] : null, via: F.via, md: req.md ? F.maxD : null, re: req.re }, req.text) : ""}${B ? SU.profileNote(B.profile()) : ""}${B ? SU.priorityBar(prio) : ""}${pk ? SU.picksHTML(pk, list, prio) : ""}${insight ? SU.insightHTML(insight, date) : ""}${all.length >= 3 ? `<details class="cmp"><summary>Compare airlines <span>${icon("chev")}</span></summary><div class="cmp-scroll"><table><thead><tr><th>Airline</th><th>Cheapest</th><th>Nonstop</th><th>Fastest</th></tr></thead><tbody>${cheapestByAl.map((x) => `<tr><td><span style="display:inline-flex;gap:8px;align-items:center">${D.logoHTML(x.c, "sm")} ${esc(E.AL[x.c].name)}</span></td><td><b class="${x.b.adult === best ? "best" : ""}">${money(x.b.adult)}</b></td><td>${x.ns ? money(x.ns.adult) : "—"}</td><td>${E.fmtDur(x.fast.duration)}</td></tr>`).join("")}</tbody></table></div></details>` : ""}
          <div class="sortbar"><button class="btn sm filter-toggle" type="button" id="ftog">${icon("filter")} Filters</button><span class="count"><b>${list.length}</b> of ${all.length} flights · sample data</span><label class="sr" for="sort">Sort by</label><select id="sort">${[["rec", "Recommended"], ["low", "Lowest price"], ["dep", "Earliest departure"], ["depl", "Latest departure"], ["arr", "Earliest arrival"], ["dur", "Shortest duration"]].map(([k, l]) => `<option value="${k}" ${F.sort === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
          <div class="rlist">${list.length ? list.map((f, i) => card(f, i, best)).join("") : `<div class="empty"><div class="em-ic">${icon("filter")}</div><h3>No flights match your filters</h3><p>${all.length} sample flights exist for this date. Loosen a filter to see them.</p><div class="acts"><button class="btn pri" id="fclr2" type="button">Clear filters</button></div></div>`}</div>`;
      };
      const card = (f, i, best) => {
        const a = f.segs[0], z = f.segs[f.segs.length - 1], pd = plusDay(f), ids = [...new Set(f.segs.map((s) => s.carrier))];
        const via = f.segs.slice(0, -1).map((s) => s.to);
        const picked = S.sel && S.sel[leg] && S.sel[leg].id === f.id;
        return `<article class="rcard ${picked ? "picked" : ""}" data-id="${f.id}" style="--i:${Math.min(i, 8)}">
          <div class="rmain"><div class="ral">${ids.slice(0, 2).map((c) => D.logoHTML(c)).join("")}<div style="min-width:0"><b>${esc(names(f)[0])}${ids.length > 1 ? ` + ${ids.length - 1}` : ""}</b><span class="s">${f.segs.map((s) => s.flight).join(" · ")}</span></div></div>
          <div class="rtl"><div class="rt-t"><b>${E.fmtTime(a.dep, tzOf(a.from))}</b><span>${a.from}</span><small>${E.fmtDate(a.dep, tzOf(a.from))}</small></div>
            <div class="rline"><span class="dur">${E.fmtDur(f.duration)}</span><div class="rtrack ${f.stops ? "" : "ns"}">${via.map(() => "<u></u>").join("")}</div><span class="stops ${f.stops ? "cx" : "ns"}">${f.stops ? `${f.stops} stop${f.stops > 1 ? "s" : ""} · ${via.join(", ")}` : "Nonstop"}</span></div>
            <div class="rt-t r"><b>${E.fmtTime(z.arr, tzOf(z.to))}${pd ? `<sup aria-label="arrives ${pd} day later">+${pd}</sup>` : ""}</b><span>${z.to}</span><small>${E.fmtDate(z.arr, tzOf(z.to))}</small></div></div>
          <div class="rprice"><span class="amt">${money(f.adult)}</span><span class="per">per adult · ${E.CABINS[f.cabin].name}</span><button type="button" class="btn pri sm" data-pick="${f.id}">${picked ? "Selected" : "Select"}</button></div></div>
          ${B ? SU.cardSmart(f) : ""}
          <div class="rfoot">${f.adult === best ? `<span class="tag ok">Lowest fare</span>` : ""}${f.seatsLeft < 5 ? `<span class="tag warn">${f.seatsLeft} seats left (sample)</span>` : ""}<span class="tag">${esc(f.baggage.short)}</span><span class="tag">${f.refundable ? "Refundable (sample)" : "Non-refundable"}</span><span class="tag">${f.cabins.length} cabin${f.cabins.length > 1 ? "s" : ""}</span>
          <button type="button" class="lnk" data-det="${f.id}" aria-expanded="false">Flight details ${icon("chev")}</button></div>
          <div class="rdet">${details(f)}</div></article>`;
      };
      const details = (f) => `<div class="tl">${f.segs.map((s, i) => { const o = E.AP[s.from], d = E.AP[s.to], pd = E.dayDiff(E.localDateKey(s.dep, o.tz), E.localDateKey(s.arr, d.tz)), al = E.AL[s.carrier];
        return `<div class="tl-seg"><div class="tl-p"><b>${E.fmtTime(s.dep, o.tz)}</b><span>${esc(o.city)} · ${esc(o.name)} (${o.code}${o.icao ? ` / ${o.icao}` : ""}) · ${E.fmtDate(s.dep, o.tz)}</span></div>
          <div class="tl-fl">${D.logoHTML(s.carrier, "sm")}<span><b>${esc(al.name)}</b> ${esc(s.flight)}</span><span>${E.fmtDur(s.dur)}</span><span>${esc(s.aircraft)}</span></div>
          <div class="tl-p"><b>${E.fmtTime(s.arr, d.tz)}${pd ? `<sup style="color:var(--warn)"> +${pd}</sup>` : ""}</b><span>${esc(d.city)} · ${esc(d.name)} (${d.code}${d.icao ? ` / ${d.icao}` : ""}) · ${E.fmtDate(s.arr, d.tz)}</span></div>
          ${i < f.segs.length - 1 ? `<div class="tl-lay">Layover ${E.fmtDur(layover(f, i))} in ${esc(d.city)}${E.AP[f.segs[i + 1].from].code !== d.code ? " (airport change)" : ""}${f.segs[i].carrier !== f.segs[i + 1].carrier ? " · separate airlines: sample itinerary, bags may need re-checking" : ""}</div>` : ""}</div>`; }).join("")}</div>
        <p class="small muted" style="margin-top:8px">Cabins offered on every flight of this itinerary: ${f.cabins.map((c) => E.CABINS[c].name).join(", ")}. Aircraft chosen from each airline's active fleet; layouts are simulated.</p>`;
      draw();
      let draftDone = false;
      const redraw = () => draw();
      filt.addEventListener("input", (e) => {
        const t = e.target;
        if (t.dataset.stops != null) { t.checked ? F.stops.add(+t.dataset.stops) : F.stops.delete(+t.dataset.stops); }
        else if (t.dataset.al) { t.checked ? F.al.add(t.dataset.al) : F.al.delete(t.dataset.al); }
        else if (t.id === "fp") { F.maxP = +t.value; $("#fpv").textContent = money(F.maxP); }
        else if (t.id === "fd") { F.maxD = +t.value; $("#fdv").textContent = E.fmtDur(F.maxD); }
        redraw();
      });
      filt.addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        for (const k of ["dep", "arr"]) if (b.dataset[k] != null) { const i = +b.dataset[k]; F[k].has(i) ? F[k].delete(i) : F[k].add(i); b.setAttribute("aria-pressed", F[k].has(i)); redraw(); }
        if (b.id === "fclr") clear();
        if (b.id === "fdone") filt.classList.remove("open");
      });
      const clear = () => { F.stops.clear(); F.al.clear(); F.dep.clear(); F.arr.clear(); F.via = null; reqOn = false; F.maxP = pMax; F.maxD = dMax; syncUI(); redraw(); };
      res.addEventListener("click", (e) => {
        if (e.target.closest("#fclr2") || e.target.closest("[data-clearreq]")) return clear();
        const pb = e.target.closest("[data-prio]");
        if (pb) { prio = pb.dataset.prio; analyze(); draw(); const nb = res.querySelector(`[data-prio="${prio}"]`); if (nb) nb.focus({ preventScroll: true }); return; }
        const lb = e.target.closest("[data-learn]");
        if (lb) { const a = lb.dataset.learn; if (a === "forget") B.resetProfile(); else B.setLearning(a === "on"); analyze(); draw(); UI.toast(a === "forget" ? "Your saved choices were cleared." : a === "off" ? "Personalisation is off." : "Personalisation is on."); return; }
        const pd = e.target.closest("[data-pdate]");
        if (pd) return changeDate(pd.dataset.pdate);
        const sp = e.target.closest("[data-sp]");
        if (sp) return pick(all.find((f) => f.id === sp.dataset.sp));
        if (e.target.closest("#ftog")) { filt.classList.add("open"); $("#fdone").style.display = "block"; return; }
        const dt = e.target.closest("[data-det]");
        if (dt) { const c = dt.closest(".rcard"); const o = c.classList.toggle("open"); dt.setAttribute("aria-expanded", o); return; }
        const pk = e.target.closest("[data-pick]");
        if (pk) pick(all.find((f) => f.id === pk.dataset.pick));
      });
      res.addEventListener("change", (e) => { if (e.target.id === "sort") { F.sort = e.target.value; redraw(); $("#sort").focus(); } });
    }
    function pick(f) {
      if (!S.sel) S.sel = {};
      S.sel[leg] = f;
      if (!f.cabins.includes(q.cabin)) { /* never expected: search is cabin-specific */ }
      S.cabins[leg] = q.cabin; S.seats = {}; save();
      if (B && allRef) { try { B.learn(f, allRef); } catch (e) { /* preference memory is optional */ } }
      if (round && leg === "out") { S.sel.ret = null; save(); UI.toast("Outbound flight selected. Now choose your return."); go(A.searchHash(q) + "&leg=ret" + keepPr()); }
      else go("#/book/cabin");
    }
  };

  /* ======================= Cabin step ======================= */
  const CAB_FEAT = { Y: "Comfortable and affordable travel for every journey.", W: "More space and comfort for a better travel experience.", J: "Enjoy elevated comfort, privacy, and premium service.", F: "Experience exceptional luxury, privacy, and exclusivity." };
  views.book = function (r) {
    const step = r.parts[1];
    if (needSel()) return;
    ({ cabin: cabinStep, seats: seatStep, passengers: paxStep, summary: summaryStep }[step] || cabinStep)();
  };
  function aside(n) {
    const its = itins(), p = priceNow();
    return `<aside class="aside" aria-label="Trip summary"><div class="ts">
      <div class="ts-top"><span class="ts-eyebrow">Your trip</span>
        <div class="ts-route"><b>${its[0].from}</b><span class="ts-plane" aria-hidden="true">${icon("plane")}</span><b>${its[0].to}</b></div>
        <span class="ts-sub">${S.q.trip === "round" ? "Round trip" : "One way"} · ${window.Docs.paxSummary(S.q.pax)}</span></div>
      <div class="ts-legs">${its.map((it, i) => `<div class="ts-leg"><div class="ts-lh"><span class="ts-dir">${its.length > 1 ? (i ? "Return" : "Outbound") : "Flight"}</span><b>${it.from} → ${it.to}</b></div>
        <div class="ts-when"><b>${UI.fmtLong(E.localDateKey(it.segs[0].dep, tzOf(it.from)))}</b><span>${E.fmtTime(it.segs[0].dep, tzOf(it.from))} → ${E.fmtTime(it.segs.slice(-1)[0].arr, tzOf(it.to))}</span></div>
        <div class="ts-meta">${esc(names(it).join(" + "))} · ${it.stops ? it.stops + " stop" + (it.stops > 1 ? "s" : "") : "Nonstop"} · <b>${E.CABINS[it.cabin].name}</b></div></div>`).join("")}</div>
      <div class="ts-cut" aria-hidden="true"></div>
      <div class="ts-lines"><div><span>Base fare</span><span>${E.money(p.base)}</span></div><div><span>Taxes &amp; fees</span><span>${E.money(p.taxes)}</span></div><div><span>Seats, bags &amp; service</span><span>${E.money(p.extras)}</span></div>
        <div class="ts-tot"><span>Total</span><b>${E.money(p.total)}</b></div>${UI.getCurrency() !== "PHP" ? `<div class="ts-conv">${money(p.total)} (estimate)</div>` : ""}</div></div>
      <p class="small muted">Prices are simulated and charged in PHP. Nothing is paid in this demo.</p></aside>`;
  }
  /* Aircraft on the journey: a plain card, plane icon + type name + the figures that matter (no drawing or photo) */
  function acCard(seg) {
    const T = E.TYPES[seg.type], al = E.AL[seg.carrier], map = E.seatMap(seg), sp = Art.specOf(T.id), R = (window.AC_REF || {})[T.id] || {};
    const total = Object.values(E.seatCount(seg.config)).reduce((a, b) => a + b, 0), range = R.r || T.range;
    const stat = (l, v, cls) => v == null || v === "" ? "" : `<div><dt>${l}</dt><dd class="${cls || ""}">${v}</dd></div>`;
    const src = R.u ? `<a class="ac3-src" href="${R.u}" target="_blank" rel="noopener">${T.maker === "Boeing" ? "boeing.com" : "airbus.com"} ↗<span class="sr-only"> official ${esc(T.name)} page</span></a>` : "";
    return `<article class="ac3"><span class="ac3-ic" aria-hidden="true">${icon("plane")}</span>
      <div class="ac3-main"><div class="ac3-kick"><b>${esc(seg.flight)}</b> · ${seg.from} → ${seg.to} · ${esc(al.name)}</div>
        <h4>${esc(T.name.startsWith(T.maker) ? T.name : T.maker + " " + T.name)}</h4>
        <div class="ac3-tags"><span class="tag">${T.category}</span><span class="tag mono">ICAO ${T.icao}</span></div>
        <dl class="ac3-facts">${stat("Typical seats", R.s ? esc(R.s) : "")}${stat("Range", range.toLocaleString() + " km")}${sp ? stat("Length", sp.len + " m") + stat("Wingspan", sp.span + " m") : ""}${stat("Height", R.h ? R.h + " m" : "")}</dl>
        <div class="ac3-foot"><span>This demo’s cabin: <b>${total}</b> simulated seats · ${map.sections.map((s) => `${s.cabin} ${s.layout}`).join(" · ")}</span>${src}</div></div></article>`;
  }
  function cabinStep() {
    A.title("Cabin class");
    const js = journeys();
    let tab = js[0].k;
    main.innerHTML = `<div class="wrap">${progress(3)}<div class="bk-layout"><div id="cab"></div><div id="asd"></div></div></div>`;
    const draw = () => {
      const j = js.find((x) => x.k === tab), f = j.f, cur = S.cabins[tab] || f.cabin, it = E.withCabin(f, cur);
      $("#asd").innerHTML = aside(3);
      const pl = paxList();
      $("#cab").innerHTML = `<div class="panel"><div class="panel-h"><div><h2>Choose your cabin</h2><p>Only cabins fitted to every aircraft on this journey are offered. Each journey can use a different cabin.</p></div></div>
        ${js.length > 1 ? `<div class="journey-tabs" role="tablist">${js.map((x) => `<button role="tab" type="button" data-t="${x.k}" aria-selected="${x.k === tab}">${x.label} ${x.f.from} → ${x.f.to} <span class="tag">${E.CABINS[S.cabins[x.k] || x.f.cabin].name}</span></button>`).join("")}</div>` : ""}
        <h3 style="margin-bottom:4px">Aircraft on this journey</h3><p class="small muted" style="margin-bottom:10px">Dimensions, seats and range follow the manufacturer’s published data (airbus.com, boeing.com).</p><div class="ac-grid">${f.segs.map((s) => acCard(s)).join("")}</div>
        <p class="small muted" style="margin-top:8px">Aircraft come from each airline's active fleet and are assigned by route length. Your exact aircraft can change before departure.</p>
        <h3 style="margin:26px 0 4px">Choose a cabin</h3><p class="small muted" style="margin-bottom:2px">Pictures are representative of each class, not of a specific airline’s seat.</p>
        <div class="cabins" role="radiogroup" aria-label="Cabin class">${["Y", "W", "J", "F"].map((c) => {
          const ok = f.fares[c] != null, fare = ok ? f.fares[c] : null, seg = f.segs[0], cab = ok ? E.CONFIGS[seg.config].cabins.find((x) => x.c === c) : null, bag = E.baggage(E.AL[f.carrier], c);
          const delta = ok ? fare - f.fares[cur] : 0, name = E.CABINS[c].name, lay = cab ? cab.groups.map((g) => g.length).join("-") : "";
          const lack = ok ? null : f.segs.find((s) => !E.CONFIGS[s.config].cabins.some((x) => x.c === c)) || f.segs[0];
          return `<button type="button" class="ccard cc2" role="radio" aria-checked="${cur === c}" data-c="${c}" ${ok ? "" : "disabled"} aria-label="${name}${ok ? "" : ", not available on this journey"}">
            <div class="cc-art"><div class="cc-fb">${Art.cabin(c, cab && cab.groups.map((g) => g.length))}</div>
              <div class="cc-photo"><img src="img/cabin/${c}.jpg" alt="${name} cabin" loading="lazy" onerror="this.remove()"></div>
              <span class="cc-ill">Illustration</span>${cab ? `<span class="cc-lay">${lay} layout</span>` : ""}${ok ? "" : `<span class="cc-na">Not on this journey</span>`}<span class="cc-check">${icon("check")}</span></div>
            <div class="cc-b"><div class="cc-top"><h4>${name}</h4>${cur === c ? `<span class="tag brand">Selected</span>` : ""}</div><p>${CAB_FEAT[c]}</p>
              ${ok ? `<ul class="cc-feat"><li>${icon("check")}${esc(cab.seat)}</li><li>${icon("check")}Seat pitch ${esc(cab.pitch)}</li><li>${icon("check")}${esc(bag.short)}</li><li>${icon("check")}${c === "Y" ? "Seat selection from a small fee" : "Seat selection included"}</li></ul>
              <div class="cc-price"><b>${money(fare)}</b><span>${cur === c ? "per adult" : (delta > 0 ? "+" + money(delta) : money(delta)) + " per adult"}</span></div>`
              : `<div class="cc-off"><b>Not available here</b><span>${esc(lack.flight)} (${esc(E.TYPES[lack.type].name)}) has no ${name} cabin. Pick another flight to fly ${name}.</span></div>`}</div></button>`; }).join("")}</div>
        <h3 style="margin:26px 0 8px">Compare cabins</h3><div class="cmp-scroll" style="overflow-x:auto"><table class="cmp-table"><thead><tr><th></th>${f.cabins.map((c) => `<th>${E.CABINS[c].name}</th>`).join("")}</tr></thead><tbody>
          ${[["Seat", (c, cab) => cab.seat], ["Seat pitch", (c, cab) => cab.pitch], ["Layout", (c, cab) => cab.groups.map((g) => g.length).join("-")], ["Checked baggage", (c) => E.baggage(E.AL[f.carrier], c).checked], ["Cabin baggage", (c) => E.baggage(E.AL[f.carrier], c).cabin], ["Seat selection", (c) => c === "Y" ? "Fee applies" : "Included"], ["Fare per adult", (c) => money(f.fares[c])]]
            .map(([l, fn]) => `<tr><th scope="row">${l}</th>${f.cabins.map((c) => `<td class="${c === cur ? "on" : ""}">${esc(fn(c, E.CONFIGS[f.segs[0].config].cabins.find((x) => x.c === c)))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
        <p class="small muted" style="margin-top:6px">Seat type, pitch and layout come from simulated configurations for the aircraft on the first flight (${esc(f.segs[0].flight)}); they can differ on other aircraft. Baggage uses the demo's simple policy.</p>
        <div class="bk-nav"><a class="btn" href="${A.searchHash(S.q)}${S.q.trip === "round" ? "&leg=ret" : ""}">← Back to flights</a><span class="bk-sel"><small>Your cabin</small><b>${E.CABINS[cur].name} · ${money(f.fares[cur])}</b></span><button type="button" class="btn pri lg" id="next">Continue to seats →</button></div></div>`;
    };
    draw();
    main.addEventListener("click", function h(e) {
      if (!main.contains($("#cab"))) return main.removeEventListener("click", h);
      const t = e.target.closest("[data-t]"); if (t) { tab = t.dataset.t; draw(); return; }
      const c = e.target.closest(".ccard"); if (c && !c.disabled) {
        const prev = S.cabins[tab] || js.find((x) => x.k === tab).f.cabin;
        if (prev !== c.dataset.c) {
          const had = Object.keys(S.seats).some((k) => k.startsWith(tab === "out" ? "0-" : "1-") && (S.seats[k] || []).some(Boolean));
          S.cabins[tab] = c.dataset.c;
          if (had) { Object.keys(S.seats).forEach((k) => { if (k.startsWith(tab === "out" ? "0-" : "1-")) delete S.seats[k]; }); UI.toast("Cabin changed. Seats you'd picked for this journey were cleared; choose again in the next step."); }
        }
        save(); draw(); const nb = $(`.ccard[data-c="${c.dataset.c}"]`); if (nb) nb.focus(); return;
      }
      if (e.target.closest("#next")) go("#/book/seats");
    });
  }

  /* ======================= Seat step ======================= */
  function seatStep() {
    A.title("Seat selection");
    const keys = segKeys(), pl = paxList();
    const trav = pl.map((p, i) => ({ ...p, i })).filter((p) => p.type !== "Infant");
    let ki = 0, pi = trav[0].i, focusSeat = null;
    const SA = { pref: "any", together: true, legroom: false, forward: false, free: false, all: false, msg: "" };
    const noExit = (i) => pl[i].type === "Child" || (pl[i].type === "Adult" && pl.slice(0, i).filter((x) => x.type === "Adult").length < S.q.pax.infants);
    main.innerHTML = `<div class="wrap">${progress(4)}<div class="bk-layout"><div class="panel" id="sp"></div><div id="asd"></div></div></div>`;
    const draw = () => {
      const { key, seg, it } = keys[ki], map = E.seatMap(seg), mine = S.seats[key] || (S.seats[key] = []);
      const used = (id) => mine.findIndex((x, i) => x === id && i !== pi);
      $("#asd").innerHTML = aside(4);
      const secOf = (st) => map.sections.find((s) => s.cabin === st.cabin);
      const seatHTML = (st) => {
        const own = mine[pi] === st.id, other = used(st.id) >= 0 && !own, wrong = st.cabin !== it.cabin;
        const barred = !wrong && st.type === "exit" && noExit(pi);
        const cls = ["seat", st.type === "std" ? "" : st.type, own ? "mine" : "", other ? "other" : "", wrong || barred ? "nope" : "", focusSeat === st.id ? "cur" : ""].join(" ");
        return `<button type="button" class="${cls}" data-s="${st.id}" ${st.taken ? "disabled" : ""} ${wrong || barred ? 'aria-disabled="true"' : ""} aria-pressed="${own}" aria-label="Seat ${st.id}, ${st.pos.toLowerCase()}, ${E.CABINS[st.cabin].name}, ${st.taken ? "occupied" : wrong ? "different cabin" : barred ? "not available to this passenger" : (E.SEAT_TYPES[st.type].label + (st.fee ? ", " + E.money(st.fee) : ", no fee")) + (other ? ", chosen by another passenger" : "")}">${own ? pi + 1 : other ? used(st.id) + 1 : st.letter}</button>`;
      };
      const body = map.sections.map((s, si) => `<div class="sm-cabin ${s.cabin === it.cabin ? "" : "off"}"><div class="sm-cabin-h"><b>${s.name}</b><span class="muted">${esc(s.seat)} · ${s.layout}${s.cabin === it.cabin ? "" : " · not your cabin"}</span></div>
        ${si === 0 ? `<div class="sm-fac"><span>Galley</span><span>Lav</span><span>Galley</span></div>` : `<div class="sm-fac"><span>Lav</span><span>Galley</span></div>`}
        <div class="sm-letters" aria-hidden="true">${s.groups.map((g, gi) => (gi ? `<span class="sm-aisle"></span>` : "") + g.split("").map((l) => `<span>${l}</span>`).join("")).join("")}</div>
        ${s.rows.map((rw) => `<div class="sm-row ${rw.exit ? "exit" : ""}">${rw.groups.map((g, gi) => (gi ? `<span class="sm-aisle">${rw.n}</span>` : "") + `<div class="sm-grp">${g.map(seatHTML).join("")}</div>`).join("")}</div>`).join("")}
        <div class="sm-fac"><span>Lav</span>${si === map.sections.length - 1 ? "<span>Galley</span>" : "<span>Exit</span>"}</div></div>`).join("");
      const infoSeat = focusSeat ? map.sections.flatMap((s) => s.rows.flatMap((r) => r.groups.flat())).find((x) => x.id === focusSeat) : null;
      const si = infoSeat && secOf(infoSeat);
      $("#sp").innerHTML = `<div class="panel-h"><div><h2>Choose your seats</h2><p>Seat selection is optional. Skip it and seats are assigned at check-in (simulated). Availability shown is sample data.</p></div></div>
        <div class="seg-tabs" role="tablist" aria-label="Flight">${keys.map((k, i) => `<button type="button" role="tab" data-k="${i}" aria-selected="${i === ki}"><b>${k.seg.flight} ${k.seg.from}→${k.seg.to}</b>${k.ii ? "Return" : "Outbound"} · ${E.CABINS[k.it.cabin].name} ${(S.seats[k.key] || []).some(Boolean) ? '<i class="done-dot" aria-label="seats chosen"></i>' : ""}</button>`).join("")}</div>
        <p class="small muted" style="margin-bottom:10px">${esc(E.TYPES[seg.type].name)} · ${esc(map.name)} (simulated layout). Your cabin: <b>${E.CABINS[it.cabin].name}</b>.</p>
        <div class="pax-tabs" role="group" aria-label="Passenger">${trav.map((p) => `<button type="button" data-p="${p.i}" aria-pressed="${p.i === pi}" class="${mine[p.i] ? "has" : ""}"><i>${mine[p.i] || p.i + 1}</i>Passenger ${p.i + 1} · ${p.type}</button>`).join("")}</div>
        ${S.q.pax.infants ? `<p class="small muted" style="margin-bottom:8px">Infants travel on an adult's lap and don't get a seat. Exit rows aren't offered to children or to adults travelling with an infant.</p>` : ""}
        ${B ? SU.seatAssistantHTML(SA, { group: trav.length > 1, multi: keys.length > 1 }) : ""}
        <div class="seat-wrap"><div class="fuse-scroll"><div class="fuselage"><div class="sm-nose"><div class="cockpit" aria-hidden="true"></div>Front</div>${body}<div class="sm-tail">Rear</div></div></div>
          <div style="display:grid;gap:14px"><div class="seat-info" aria-live="polite">${infoSeat ? `<span class="big">${infoSeat.id}</span><dl><dt>Cabin</dt><dd>${E.CABINS[infoSeat.cabin].name}</dd><dt>Position</dt><dd>${infoSeat.pos}</dd><dt>Type</dt><dd>${E.SEAT_TYPES[infoSeat.type].label}</dd><dt>Pitch</dt><dd>${esc(si.pitch)}</dd><dt>Fee</dt><dd>${infoSeat.fee ? E.money(infoSeat.fee) : "Included / none"}</dd><dt>Status</dt><dd>${infoSeat.taken ? "Occupied" : infoSeat.cabin !== it.cabin ? "Other cabin" : mine.includes(infoSeat.id) ? "Yours" : "Available"}</dd></dl><span class="small muted">${esc(E.SEAT_TYPES[infoSeat.type].info)}</span>` : `<b>Seat details</b><span class="small muted">Tap or hover a seat to see its position, type and fee.</span>`}</div>
            <div class="legend" aria-label="Legend"><span><i class="seat" style="display:inline-block"></i>Available</span><span><i class="seat mine" style="display:inline-block"></i>Selected</span><span><i class="seat" disabled style="display:inline-block;background:repeating-linear-gradient(135deg,var(--surface-3) 0 3px,var(--surface-2) 3px 6px)"></i>Occupied</span><span><i class="seat legroom" style="display:inline-block"></i>Extra legroom / exit</span><span><i class="seat preferred" style="display:inline-block"></i>Preferred</span><span><i class="seat premium" style="display:inline-block"></i>Premium (included)</span></div>
            <div class="assign-list">${trav.map((p) => `<div><span>Passenger ${p.i + 1}</span><b>${mine[p.i] || "—"}</b></div>`).join("")}</div></div></div>
        <div class="bk-nav"><a class="btn" href="#/book/cabin">← Cabin</a><button type="button" class="btn pri lg" id="next">Continue to passengers →</button></div>`;
    };
    draw();
    const root = $("#sp");
    main.addEventListener("click", function h(e) {
      if (!document.body.contains(root)) return main.removeEventListener("click", h);
      const sp = e.target.closest("[data-sa-pref]"); if (sp) { SA.pref = sp.dataset.saPref; draw(); const b = $(`[data-sa-pref="${SA.pref}"]`); if (b) b.focus(); return; }
      const so = e.target.closest("[data-sa-opt]"); if (so) { const k = so.dataset.saOpt; SA[k] = !SA[k]; draw(); const b = $(`[data-sa-opt="${k}"]`); if (b) b.focus(); return; }
      if (e.target.id === "sa-all") { SA.all = e.target.checked; return; }
      if (e.target.closest("#sa-go")) {
        const targets = SA.all ? keys : [keys[ki]], parts = []; let fee = 0, placed = 0;
        targets.forEach(({ key, seg, it }) => {
          const res = B.autoSeats(E.seatMap(seg), pl.map((x, i) => ({ type: x.type, noExit: noExit(i) })), { cabin: it.cabin, pref: SA.pref, together: SA.together, legroom: SA.legroom, forward: SA.forward, free: SA.free });
          const got = res.seats.filter(Boolean);
          if (got.length) { S.seats[key] = res.seats.slice(); fee += res.fee; placed++; }
          parts.push(`${seg.flight}: ${got.length ? got.join(", ") : "no seats found"}${res.notes.length ? " (" + res.notes.join(" ") + ")" : ""}`);
        });
        SA.msg = parts.join(" · ") + (fee ? ` · Seat fees ${E.money(fee)}` : placed ? " · No seat fees" : "");
        save(); draw(); const g = $("#sa-go"); if (g) g.focus();
        return;
      }
      const t = e.target.closest("[data-k]"); if (t) { ki = +t.dataset.k; focusSeat = null; SA.msg = ""; draw(); return; }
      const p = e.target.closest("[data-p]"); if (p) { pi = +p.dataset.p; draw(); return; }
      const s = e.target.closest("[data-s]");
      if (s) {
        const { key, seg, it } = keys[ki], map = E.seatMap(seg), st = map.sections.flatMap((x) => x.rows.flatMap((r) => r.groups.flat())).find((x) => x.id === s.dataset.s), mine = S.seats[key] || (S.seats[key] = []);
        focusSeat = st.id;
        if (st.cabin !== it.cabin) UI.toast(`Seat ${st.id} is in ${E.CABINS[st.cabin].name}. Your ticket is ${E.CABINS[it.cabin].name}. Change cabin in the previous step to sit there.`);
        else if (st.type === "exit" && noExit(pi)) UI.toast("Exit-row seats can't be assigned to children or to adults travelling with an infant.");
        else if (mine.some((x, i) => x === st.id && i !== pi)) UI.toast(`Seat ${st.id} is already chosen by passenger ${mine.indexOf(st.id) + 1}.`);
        else { mine[pi] = mine[pi] === st.id ? null : st.id; save(); const nx = trav.find((x) => !mine[x.i]); if (mine[pi] && nx) pi = nx.i; }
        draw(); const again = $(`[data-s="${st.id}"]`); if (again) again.focus();
        return;
      }
      if (e.target.closest("#next")) go("#/book/passengers");
    });
    main.addEventListener("mouseover", (e) => { const s = e.target.closest && e.target.closest("[data-s]"); if (s && root.isConnected && focusSeat !== s.dataset.s && matchMedia("(hover:hover)").matches) { focusSeat = s.dataset.s; const ph = $(".seat-info"); if (ph) { const keep = document.activeElement; draw(); } } }, { passive: true });
  }

  /* ======================= Passengers ======================= */
  const DIAL = [["+63", "PH"], ["+1", "US"], ["+44", "GB"], ["+61", "AU"], ["+65", "SG"], ["+81", "JP"], ["+82", "KR"], ["+852", "HK"], ["+971", "AE"], ["+66", "TH"], ["+62", "ID"], ["+60", "MY"], ["+49", "DE"], ["+33", "FR"], ["+39", "IT"], ["+34", "ES"], ["+86", "CN"], ["+91", "IN"], ["+966", "SA"], ["+974", "QA"]];
  const NAME_RE = /^[A-Za-z][A-Za-z '’.-]{0,39}$/;
  function lastTravel() { const it = itins().slice(-1)[0]; return E.localDateKey(it.segs[0].dep, tzOf(it.from)); }
  function ageOn(dob, on) { const [y, m, d] = dob.split("-").map(Number), [y2, m2, d2] = on.split("-").map(Number); return y2 - y - (m2 < m || (m2 === m && d2 < d) ? 1 : 0); }
  function dobRange(type) {
    const on = lastTravel(), [y, m, d] = on.split("-").map(Number), pad = (n) => String(n).padStart(2, "0");
    if (type === "Adult") return { min: `${y - 120}-${pad(m)}-${pad(d)}`, max: `${y - 12}-${pad(m)}-${pad(d)}` };
    if (type === "Child") return { min: E.addDays(`${y - 12}-${pad(m)}-${pad(d)}`, 1), max: `${y - 2}-${pad(m)}-${pad(d)}` };
    return { min: E.addDays(`${y - 2}-${pad(m)}-${pad(d)}`, 1), max: E.todayKey() };
  }
  function paxStep() {
    A.title("Passenger details");
    const pl = paxList();
    if (S.passengers.length !== pl.length || S.passengers.some((p, i) => p.type !== pl[i].type)) {
      const old = S.passengers; S.passengers = pl.map((p, i) => Object.assign({ first: "", middle: "", last: "", nationality: "PH", dob: "" }, old[i] && old[i].type === p.type ? old[i] : {}, { type: p.type }));
      save();
    }
    const C = S.contact;
    main.innerHTML = `<div class="wrap">${progress(5)}<div class="bk-layout"><div class="panel"><div class="panel-h"><div><h2>Who's travelling?</h2><p>Enter names in Latin letters, as they will appear on travel documents. This demo asks for no passport, gender or payment details.</p></div></div>
      <div class="pf-tips"><span>${icon("check")}Names as on your travel ID</span><span>${icon("info")}No passport or payment needed</span><span>${icon("clock")}Takes about a minute</span></div><div class="pf-meter" aria-live="polite"><div class="pf-bar"><i id="pf-fill"></i></div><span id="pf-txt"></span></div>
      <form id="pf" novalidate>${S.passengers.map((p, i) => `<fieldset class="pax-form" style="border:1px solid var(--line)"><legend class="sr">Passenger ${i + 1}</legend><h4><i>${i + 1}</i> Passenger ${i + 1} <span class="tag">${p.type}</span>${p.type === "Infant" ? `<span class="small muted">Travels on an adult's lap</span>` : ""}</h4>
        <div class="form-grid"><label class="fl"><span>First name</span><input class="inp" placeholder="e.g. Juan" data-f="first" data-i="${i}" value="${esc(p.first)}" autocomplete="given-name" maxlength="40"><span class="em"></span></label>
          <label class="fl"><span>Middle name <em>(optional)</em></span><input class="inp" placeholder="Optional" data-f="middle" data-i="${i}" value="${esc(p.middle)}" autocomplete="additional-name" maxlength="40"><span class="em"></span></label>
          <label class="fl"><span>Last name</span><input class="inp" placeholder="e.g. Dela Cruz" data-f="last" data-i="${i}" value="${esc(p.last)}" autocomplete="family-name" maxlength="40"><span class="em"></span></label>
          <label class="fl"><span>Date of birth</span><input class="inp" type="date" data-f="dob" data-i="${i}" value="${p.dob}" min="${dobRange(p.type).min}" max="${dobRange(p.type).max}"><span class="em"></span></label>
          <label class="fl s2"><span>Nationality</span><select class="inp" data-f="nationality" data-i="${i}">${E.COUNTRIES.map((c) => `<option value="${c.cc}" ${c.cc === p.nationality ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label></div></fieldset>`).join("")}
        <fieldset class="pax-form" style="border:1px solid var(--line)"><legend class="sr">Contact</legend><h4><i>@</i> Contact details <span class="small muted">for the booking confirmation (not sent anywhere)</span></h4>
          <div class="form-grid"><label class="fl s2"><span>Email</span><input class="inp" type="email" placeholder="name@example.com" id="em" value="${esc(C.email)}" autocomplete="email"><span class="em"></span></label>
          <div class="fl"><span>Mobile phone</span><div class="phone"><select class="inp" id="dial" aria-label="Country code">${DIAL.map(([d, c]) => `<option value="${d}" ${d === C.dial ? "selected" : ""}>${d} ${c}</option>`).join("")}</select><input class="inp" placeholder="917 123 4567" id="ph" inputmode="tel" value="${esc(C.phone)}" autocomplete="tel-national" aria-label="Phone number"></div><span class="em"></span></div></div></fieldset>
        <div class="bk-nav"><a class="btn" href="#/book/seats">← Seats</a><span class="err" id="perr" role="alert"></span><button class="btn pri lg" type="submit">Review booking →</button></div></form></div><div id="asd">${aside(5)}</div></div></div>`;
    const form = $("#pf");
    const meter = () => { const need = [...form.querySelectorAll('[data-f="first"],[data-f="last"],[data-f="dob"],#em,#ph')], ok = need.filter((x) => x.value.trim()).length; $("#pf-fill").style.width = Math.round((ok / need.length) * 100) + "%"; $("#pf-txt").textContent = ok === need.length ? "All set. Ready to review" : `${ok} of ${need.length} required fields done`; };
    form.addEventListener("input", meter); form.addEventListener("change", meter); meter();
    const setErr = (el, m) => { const l = el.closest(".fl"); l.classList.toggle("bad", !!m); const em = l.querySelector(".em"); if (em) em.textContent = m || ""; el.setAttribute("aria-invalid", !!m); };
    const check = {
      first: (v) => !v.trim() ? "Enter a first name" : !NAME_RE.test(v.trim()) ? "Use Latin letters only (A–Z)" : "",
      middle: (v) => v.trim() && !NAME_RE.test(v.trim()) ? "Use Latin letters only (A–Z)" : "",
      last: (v) => !v.trim() ? "Enter a last name" : !NAME_RE.test(v.trim()) ? "Use Latin letters only (A–Z)" : "",
      dob: (v, p) => { if (!v) return "Enter date of birth"; const a = ageOn(v, lastTravel()); if (v > E.todayKey()) return "Date of birth can't be in the future"; if (p.type === "Adult" && a < 12) return "Adults must be 12 or over on the travel date"; if (p.type === "Child" && (a < 2 || a > 11)) return "Children must be 2–11 on the travel date"; if (p.type === "Infant" && a >= 2) return "Infants must be under 2 on the travel date"; return ""; }
    };
    form.addEventListener("input", (e) => { const t = e.target, i = +t.dataset.i; if (t.dataset.f) { S.passengers[i][t.dataset.f] = t.value; if (t.dataset.f !== "nationality" && check[t.dataset.f] && t.closest(".fl").classList.contains("bad")) setErr(t, check[t.dataset.f](t.value, S.passengers[i])); } if (t.id === "em") C.email = t.value; if (t.id === "ph") C.phone = t.value; if (t.id === "dial") C.dial = t.value; save(); });
    form.addEventListener("blur", (e) => { const t = e.target, i = +t.dataset.i; if (t.dataset.f && check[t.dataset.f]) setErr(t, check[t.dataset.f](t.value, S.passengers[i])); }, true);
    form.addEventListener("submit", (e) => {
      e.preventDefault(); let first = null, bad = 0;
      $$("[data-f]", form).forEach((el) => { const f = el.dataset.f; if (!check[f]) return; const m = check[f](el.value, S.passengers[+el.dataset.i]); setErr(el, m); if (m) { bad++; first = first || el; } });
      const em = $("#em"), ph = $("#ph");
      const me = !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em.value.trim()) ? "Enter a valid email address" : ""; setErr(em, me); if (me) { bad++; first = first || em; }
      const digits = ph.value.replace(/[\s()-]/g, ""), mp = !/^\d{6,14}$/.test(digits) ? "Enter 6–14 digits" : ""; setErr(ph, mp); if (mp) { bad++; first = first || ph; }
      $("#perr").textContent = bad ? `Please fix ${bad} field${bad > 1 ? "s" : ""} above.` : "";
      if (bad) { first.focus(); return; }
      S.passengers.forEach((p) => { p.first = p.first.trim(); p.middle = p.middle.trim(); p.last = p.last.trim(); }); C.email = em.value.trim(); C.phone = digits; save();
      go("#/book/summary");
    });
  }

  /* ======================= Summary ======================= */
  function summaryStep() {
    A.title("Booking summary");
    if (!S.passengers.length || S.passengers.some((p) => !p.first || !p.last || !p.dob)) { UI.toast("Add passenger details first."); go("#/book/passengers"); return; }
    const its = itins(), p = priceNow(), pl = paxList();
    main.innerHTML = `<div class="wrap">${progress(6)}<div class="bk-layout"><div><div class="panel"><div class="panel-h"><div><h2>Review your booking</h2><p>Check everything before you confirm. Nothing is changed unless you go back and change it.</p></div></div>
      ${its.map((it, ii) => `<div class="sum-leg"><div class="sl-h"><b>${ii ? "Return" : "Outbound"} · ${it.from} → ${it.to}</b><span><span class="tag brand">${E.CABINS[it.cabin].name}</span> <span class="tag">${esc(it.baggage.short)}</span></span></div>
        ${it.segs.map((s, si) => `<div class="sl-seg"><span>${D.logoHTML(s.carrier, "sm")}</span><div><div class="t">${E.fmtTime(s.dep, tzOf(s.from))} ${s.from} → ${E.fmtTime(s.arr, tzOf(s.to))} ${s.to}${E.dayDiff(E.localDateKey(s.dep, tzOf(s.from)), E.localDateKey(s.arr, tzOf(s.to))) ? " +1" : ""}</div><div class="s">${esc(s.flight)} · ${esc(s.aircraft)} · ${E.fmtDate(s.dep, tzOf(s.from))} · ${E.fmtDur(s.dur)} · local times</div></div><div class="small">${pl.map((x, i) => x.type === "Infant" ? "" : `<div>P${i + 1}: <b>${(S.seats[`${ii}-${si}`] || [])[i] || "at check-in"}</b></div>`).join("")}</div></div>`).join("")}</div>`).join("")}</div>
      <div class="panel"><h3 style="margin-bottom:10px">Passengers</h3><div class="kv">${S.passengers.map((x, i) => `<div><span>Passenger ${i + 1} · ${x.type}</span><b>${esc([x.first, x.middle, x.last].filter(Boolean).join(" "))}</b></div>`).join("")}<div><span>Contact</span><b>${esc(S.contact.email)}</b><br><span style="text-transform:none;letter-spacing:0">${esc(S.contact.dial)} ${esc(S.contact.phone)}</span></div></div></div>
      <div class="panel"><h3 style="margin-bottom:6px">Price breakdown</h3><div style="overflow-x:auto"><table class="ptable"><thead><tr><th>Item</th><th>Qty</th><th>Amount</th></tr></thead><tbody>${p.lines.map((l) => `<tr><td>${esc(l.label)}${l.group ? `<small>${esc(l.group)}</small>` : ""}</td><td>${l.qty}</td><td>${E.money(l.amount)}</td></tr>`).join("")}
        <tr class="sub"><td>Base fare</td><td></td><td>${E.money(p.base)}</td></tr><tr class="sub"><td>Taxes &amp; fees</td><td></td><td>${E.money(p.taxes)}</td></tr><tr class="sub"><td>Seats, bags &amp; service</td><td></td><td>${E.money(p.extras)}</td></tr><tr class="grand"><td>Total (PHP)</td><td></td><td>${E.money(p.total)}</td></tr></tbody></table></div>
        ${UI.getCurrency() !== "PHP" ? `<p class="small muted">${money(p.total)} in ${UI.getCurrency()} is an estimate at fixed demo rates. The booking currency is PHP.</p>` : ""}
        <div class="fl" style="margin-top:12px;max-width:260px"><label for="bags"><span>Extra checked bags (₱2,400 each)</span></label><select class="inp" id="bags">${[0, 1, 2, 3, 4].map((n) => `<option ${n === S.bags ? "selected" : ""}>${n}</option>`).join("")}</select></div></div>
      ${B ? SU.tripCheckHTML(B.tripCheck(its, { pax: S.q.pax, seats: S.seats, segKeys: segKeys(), bags: S.bags }), { flights: A.searchHash(S.q) }) : ""}
      <div class="panel"><label class="consent" id="cons"><input type="checkbox" id="ack" ${S.ack ? "checked" : ""}><span>I understand this is a <b>portfolio demonstration</b>: no real airline reservation will be made, no payment is taken, and the documents I receive are not valid for travel.</span></label>
        <div class="bk-nav"><a class="btn" href="#/book/passengers">← Passengers</a><button class="btn pri lg" id="confirm" type="button">Confirm demo booking</button></div></div></div><div id="asd">${aside(6)}</div></div></div>`;
    $("#bags").onchange = (e) => { S.bags = +e.target.value; save(); summaryStep(); };
    $("#ack").onchange = (e) => { S.ack = e.target.checked; $("#cons").classList.remove("bad"); save(); };
    $("#confirm").onclick = () => {
      if (!S.ack) { $("#cons").classList.add("bad"); $("#ack").focus(); UI.toast("Please confirm that you understand this is a demo."); return; }
      main.innerHTML = `<div class="wrap"><div class="processing" role="status">${progress(7)}<div class="ring"></div><h2 class="display" style="font-size:30px">Creating your demo booking…</h2><p class="muted">Simulated step. No payment is processed.</p></div></div>`;
      const b = { pnr: E.newPNR(), created: Date.now(), status: "Confirmed", cabin: its[0].cabin, pax: Object.assign({}, S.q.pax), itins: its, passengers: S.passengers.map((x) => ({ first: x.first, middle: x.middle, last: x.last, type: x.type, nationality: x.nationality, dob: x.dob })),
        contact: Object.assign({}, S.contact), seats: JSON.parse(JSON.stringify(S.seats)), bags: S.bags, price: priceNow() };
      setTimeout(() => { E.addBooking(b); A.updateCount(); const keep = { q: S.q }; A.resetBooking(); S.passengers = []; S.contact.phone = ""; save(); go(`#/booking/${b.pnr}`); }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1400);
    };
  }

  /* ======================= Confirmation / booking page ======================= */
  views.booking = function (r) {
    const pnr = (r.parts[1] || "").toUpperCase(), b = E.getBooking(pnr);
    A.title(b ? `Booking ${pnr}` : "Booking not found");
    if (!b) { main.innerHTML = `<div class="wrap"><div class="empty" style="margin-top:40px"><div class="em-ic">${icon("ticket")}</div><h3>Booking not found</h3><p>No demo booking ${esc(pnr)} exists in this browser. Demo bookings are stored locally and can't be looked up elsewhere.</p><div class="acts"><a class="btn pri" href="#/bookings">My Bookings</a><a class="btn" href="#/">Home</a></div></div></div>`; return; }
    const cancelled = b.status === "Cancelled", fresh = Date.now() - b.created < 120000, cur = UI.getCurrency();
    let tab = "t0";
    main.innerHTML = `<div class="wrap">${fresh && !cancelled ? progress(8) : ""}
      <div class="cf-hero">${cancelled ? "" : `<div class="cf-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>`}
        <span class="eyebrow">${cancelled ? "Booking cancelled (demo)" : "Demo booking confirmed"}</span><h1>${cancelled ? "This demo booking was cancelled" : "Your trip is ready (demo)"}</h1>
        <div class="cf-ref"><span class="small muted">Booking reference</span><b>${b.pnr}</b></div>
        <p class="muted" style="max-width:560px">This is a simulated reservation saved in this browser only. No airline ticket was issued and no payment was taken; the documents below are labelled as demonstrations.</p></div>
      <div class="cf-actions"><button class="btn pri" id="dl-t" type="button">${icon("down")} Download e-tickets (PDF)</button><button class="btn" id="dl-r" type="button">${icon("down")} Download receipt (PDF)</button><button class="btn" id="pr" type="button">${icon("print")} Print current</button><a class="btn" href="#/bookings">My Bookings</a><a class="btn ghost" href="#/">Return home</a></div>
      <div class="doc-tabs" role="tablist" aria-label="Documents">${b.passengers.map((p, i) => `<button role="tab" type="button" data-tab="t${i}" aria-selected="${i === 0}">E-ticket · ${esc(p.first)} ${esc(p.last)}</button>`).join("")}<button role="tab" type="button" data-tab="rc" aria-selected="false">Receipt</button><button role="tab" type="button" data-tab="dt" aria-selected="false">Trip details</button></div>
      <div id="doc" role="tabpanel" style="margin-bottom:24px"></div>
      ${cancelled ? "" : `<div class="panel" style="margin-bottom:20px"><div class="panel-h"><div><h3>Manage this demo booking</h3><p>Cancelling only changes the demo record stored in this browser.</p></div><button type="button" class="btn" id="cx">Cancel booking</button></div></div>`}</div>`;
    const docEl = $("#doc");
    const show = () => {
      $$("[data-tab]").forEach((x) => x.setAttribute("aria-selected", x.dataset.tab === tab));
      if (tab[0] === "t") docEl.innerHTML = D.ticketHTML(b, +tab.slice(1));
      else if (tab === "rc") docEl.innerHTML = D.receiptHTML(b, cur);
      else {
        const segs = D.segments(b);
        docEl.innerHTML = `<div class="panel"><h3 style="margin-bottom:10px">Itinerary</h3>${b.itins.map((it, ii) => `<div class="sum-leg"><div class="sl-h"><b>${ii ? "Return" : "Outbound"} · ${it.from} → ${it.to}</b><span class="tag brand">${E.CABINS[it.cabin].name}</span></div>${it.segs.map((s) => { const x = segs.find((g) => g.dep === s.dep && g.flight === s.flight); return `<div class="sl-seg"><span>${D.logoHTML(s.carrier, "sm")}</span><div><div class="t">${E.fmtTime(s.dep, tzOf(s.from))} ${s.from} → ${E.fmtTime(s.arr, tzOf(s.to))} ${s.to}</div><div class="s">${esc(s.flight)} · ${esc(s.aircraft)} · ${E.fmtDate(s.dep, tzOf(s.from))} · local times</div></div><div class="small">${b.passengers.map((p, i) => p.type === "Infant" ? "" : `<div>P${i + 1}: ${(b.seats[x.key] || [])[i] || "—"}</div>`).join("")}</div></div>`; }).join("")}</div>`).join("")}</div>
          <div class="panel"><h3 style="margin-bottom:10px">Route map (simulated)</h3><div id="rmap"></div></div>`;
        const ms = []; b.itins.forEach((it, ii) => it.segs.forEach((s) => ms.push({ from: s.from, to: s.to, flight: s.flight, back: ii > 0 })));
        window.WorldMap.create($("#rmap"), { mode: "route", segs: ms });
      }
    };
    show();
    $(".doc-tabs").addEventListener("click", (e) => { const t = e.target.closest("[data-tab]"); if (t) { tab = t.dataset.tab; show(); } });
    $("#dl-t").onclick = () => { D.download(D.ticketPDF(b), `Lakbay-demo-eticket-${b.pnr}.pdf`); UI.toast("E-tickets (demo) downloaded as PDF."); };
    $("#dl-r").onclick = () => { D.download(D.receiptPDF(b), `Lakbay-demo-receipt-${b.pnr}.pdf`); UI.toast("Receipt (demo) downloaded as PDF."); };
    $("#pr").onclick = () => {
      if (tab === "dt") { UI.toast("Choose an e-ticket or the receipt tab to print."); return; }
      let area = $("#print-area"); if (!area) { area = document.createElement("div"); area.id = "print-area"; document.body.appendChild(area); }
      area.innerHTML = tab === "rc" ? D.receiptHTML(b, cur) : D.ticketHTML(b, +tab.slice(1));
      document.body.classList.add("printing");
      const done = () => { document.body.classList.remove("printing"); area.innerHTML = ""; window.removeEventListener("afterprint", done); };
      window.addEventListener("afterprint", done); setTimeout(() => window.print(), 50);
    };
    const cx = $("#cx");
    if (cx) cx.onclick = () => { if (cx.dataset.sure) { E.updateBooking(b.pnr, { status: "Cancelled" }); A.updateCount(); UI.toast(`Booking ${b.pnr} cancelled (demo).`); A.render(); } else { cx.dataset.sure = 1; cx.textContent = "Tap again to confirm cancellation"; cx.classList.add("pri"); setTimeout(() => { if (cx.isConnected) { delete cx.dataset.sure; cx.textContent = "Cancel booking"; cx.classList.remove("pri"); } }, 4000); } };
  };
})();
