/* Lakbay app shell: state, router, search form, and the browse pages
   (home, destinations, airlines, my bookings). The booking flow lives in js/flow.js. */
(function () {
  "use strict";
  const E = window.Engine, D = window.Docs, UI = window.UI, Art = window.Art;
  const { $, $$, esc, icon, flag, money } = UI;
  const main = $("#main");

  /* ---------- State (draft survives reloads and going back; cleared after booking) ---------- */
  const DRAFT = "lakbay.draft";
  const blankQ = () => ({ trip: "round", from: "MNL", to: "", dep: E.addDays(E.todayKey(), 21), ret: E.addDays(E.todayKey(), 28), pax: { adults: 1, children: 0, infants: 0 }, cabin: "Y" });
  let S = { q: blankQ(), sel: null, cabins: {}, seats: {}, bags: 0, passengers: [], contact: { email: "", dial: "+63", phone: "" }, ack: false };
  try { const d = JSON.parse(sessionStorage.getItem(DRAFT) || "null"); if (d && d.q) S = Object.assign(S, d); } catch (e) {}
  // a stale draft (dates in the past) starts fresh
  if (S.q.dep < E.todayKey()) { S.q.dep = E.addDays(E.todayKey(), 21); S.q.ret = E.addDays(E.todayKey(), 28); }
  if (S.sel && S.sel.out && S.sel.out.segs[0].dep < Date.now()) S.sel = null;
  const save = () => { try { sessionStorage.setItem(DRAFT, JSON.stringify(S)); } catch (e) {} };
  const resetBooking = () => { S.sel = null; S.cabins = {}; S.seats = {}; S.bags = 0; S.ack = false; save(); };

  /* ---------- Router ---------- */
  const views = {};
  function parse() {
    const h = location.hash.replace(/^#/, "") || "/";
    const [path, qs] = h.split("?");
    return { path, parts: path.split("/").filter(Boolean), params: new URLSearchParams(qs || "") };
  }
  const go = (h) => { if (location.hash === h) render(); else location.hash = h; };
  let lastPath = null;
  function render() {
    UI.closePop();
    closeDrawer();
    const r = parse();
    const key = r.parts[0] || "home";
    const view = views[key] || views.home;
    $$(".nav a").forEach((a) => {
      const on = a.dataset.nav === (key === "book" || key === "booking" ? (key === "booking" ? "bookings" : "flights") : key === "guide" ? "destinations" : key === "local" ? "home" : key) || (key === "home" && a.dataset.nav === "home");
      a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    const samePage = lastPath === r.path;
    lastPath = r.path;
    view(r);
    if (!samePage) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
    reveal();
    updateCount();
  }
  window.addEventListener("hashchange", render);

  /* ---------- Shared bits ---------- */
  function reveal() {
    const els = $$(".reveal:not(.in)");
    if (!("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); return; }
    const io = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { rootMargin: "0px 0px -40px" });
    els.forEach((e) => io.observe(e));
  }
  function updateCount() {
    const n = E.listBookings().filter((b) => b.status !== "Cancelled").length, el = $("#nav-count");
    el.hidden = !n; el.textContent = n;
  }
  const title = (t) => { document.title = `${t} · Lakbay (portfolio demo)`; };
  const qsOf = (q) => `from=${q.from}&to=${q.to}&dep=${q.dep}${q.trip === "round" ? `&ret=${q.ret}` : ""}&ad=${q.pax.adults}&ch=${q.pax.children}&in=${q.pax.infants}&c=${q.cabin}&trip=${q.trip}`;
  const searchHash = (q) => `#/flights?${qsOf(q)}`;
  const dest = (id) => (window.DESTINATIONS || []).find((d) => d.id === id);
  const destByCode = (code) => (window.DESTINATIONS || []).find((d) => d.code === code);
  function cityPhoto(code) { const d = destByCode(code); return d ? d.photo : null; }

  /* ---------- Search form (hero, results page, destination pages) ---------- */
  function searchForm(host, opts = {}) {
    const q = JSON.parse(JSON.stringify(S.q));
    if (opts.preset) Object.assign(q, opts.preset);
    host.innerHTML = `<form class="sf" novalidate aria-label="Search flights">
      <div class="sf-top"><div class="seg" role="radiogroup" aria-label="Trip type">
        <button type="button" role="radio" data-trip="round" aria-checked="${q.trip === "round"}">Round trip</button>
        <button type="button" role="radio" data-trip="one" aria-checked="${q.trip === "one"}">One way</button></div>
        <span class="tag demo">Sample schedules &amp; fares</span></div>
      ${window.SmartUI ? window.SmartUI.askHTML() : ""}
      <div class="sf-grid ${q.trip === "one" ? "ow" : ""}">
        <div class="field from-field"><button type="button" class="fbtn"></button><button type="button" class="swap" aria-label="Swap origin and destination">${icon("swap")}</button></div>
        <div class="field to-field"><button type="button" class="fbtn"></button></div>
        <div class="field dep-field"><button type="button" class="fbtn"></button></div>
        <div class="field ret-field"><button type="button" class="fbtn"></button></div>
        <div class="field pax-field"><button type="button" class="fbtn"></button></div>
        <div class="field cabin-field"><button type="button" class="fbtn"></button></div>
        <button class="btn pri sf-go" type="submit">${icon("search")} Search flights</button>
      </div>${opts.quick ? `<div class="sf-quick"><span>Popular from Manila</span>${(window.FEATURED_ROUTES || []).slice(0, 6).map(([f, t, id]) => { const d = dest(id); return d ? `<button type="button" class="sf-chip" data-to="${t}" data-from="${f}">${flag(d.cc)}<b>${esc(d.city)}</b><i>${t}</i></button>` : ""; }).join("")}</div>` : ""}</form>`;
    const form = host.querySelector("form"), grid = form.querySelector(".sf-grid");
    if (window.SmartUI) window.SmartUI.wireAsk(form, { from: () => q.from, trip: () => q.trip });
    const fromF = form.querySelector(".from-field"), toF = form.querySelector(".to-field"), depF = form.querySelector(".dep-field"), retF = form.querySelector(".ret-field");
    const clearErr = (f) => { f.classList.remove("invalid"); const e = f.querySelector(".ferr"); if (e) e.remove(); };
    const from = UI.airportField(fromF, { label: "From", get: () => q.from, set: (c) => { q.from = c; clearErr(fromF); dep.paint(); }, other: () => q.to });
    const to = UI.airportField(toF, { label: "To", get: () => q.to, set: (c) => { q.to = c; clearErr(toF); }, other: () => q.from });
    const fares = (k, which) => (q.from && q.to ? E.lowestFare(which === "ret" ? q.to : q.from, which === "ret" ? q.from : q.to, k, q.cabin) : null);
    const setDates = (v) => { q.dep = v.dep; if (q.trip === "round") q.ret = v.ret; clearErr(depF); if (v.ret) clearErr(retF); dep.paint(); ret.paint(); };
    const dep = UI.dateField(depF, { label: "Depart", mode: "dep", get: () => q, set: setDates, fares });
    const ret = UI.dateField(retF, { label: "Return", mode: "ret", get: () => q, set: setDates, fares });
    const pax = UI.paxField(form.querySelector(".pax-field"), { get: () => q.pax, set: (p) => { q.pax = p; } });
    form.querySelector(".swap").addEventListener("click", (e) => {
      if (!q.to) { UI.toast("Choose a destination first."); return; }
      [q.from, q.to] = [q.to, q.from]; from.paint(); to.paint();
      e.currentTarget.classList.toggle("spin");
    });
    form.querySelectorAll("[data-trip]").forEach((b) => b.addEventListener("click", () => {
      q.trip = b.dataset.trip;
      form.querySelectorAll("[data-trip]").forEach((x) => x.setAttribute("aria-checked", x === b));
      grid.classList.toggle("ow", q.trip === "one");
      if (q.trip === "round" && (!q.ret || q.ret < q.dep)) q.ret = E.addDays(q.dep, 7);
      ret.paint();
    }));
    UI.cabinField(form.querySelector(".cabin-field"), { get: () => q.cabin, set: (c) => { q.cabin = c; } });
    form.querySelectorAll(".sf-chip").forEach((b) => b.addEventListener("click", () => {
      q.from = b.dataset.from; q.to = b.dataset.to; clearErr(fromF); clearErr(toF); from.paint(); to.paint(); dep.paint();
      form.querySelectorAll(".sf-chip").forEach((x) => x.classList.toggle("on", x === b));
    }));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      $$(".field", form).forEach(clearErr);
      const errs = [];
      const err = (f, m) => { f.classList.add("invalid"); f.insertAdjacentHTML("beforeend", `<span class="ferr" role="alert">${m}</span>`); errs.push(f); };
      if (!q.from) err(fromF, "Choose where you're flying from");
      if (!q.to) err(toF, "Choose a destination");
      else if (q.from === q.to) err(toF, "Destination must differ from origin");
      else if (q.from && E.distKm(E.AP[q.from], E.AP[q.to]) < 120) err(toF, "These airports are too close for a flight");
      if (!q.dep) err(depF, "Choose a departure date");
      else if (q.dep < E.todayKey()) err(depF, "Departure can't be in the past");
      if (q.trip === "round") { if (!q.ret) err(retF, "Choose a return date"); else if (q.ret < q.dep) err(retF, "Return must be on or after departure"); }
      if (errs.length) { errs[0].querySelector(".fbtn").focus(); return; }
      S.q = q; save();
      if (opts.onSubmit) opts.onSubmit(q);
      go(searchHash(q));
    });
    return { q, prefill(code) { q.to = code; to.paint(); } };
  }

  /* ---------- Drawer (destination + airline details) ---------- */
  let drawerReturn = null;
  function openDrawer(html, label) {
    closeDrawer();
    drawerReturn = document.activeElement;
    const bg = document.createElement("div"); bg.className = "drawer-bg"; bg.id = "drawer-bg";
    const dr = document.createElement("aside"); dr.className = "drawer"; dr.id = "drawer"; dr.setAttribute("role", "dialog"); dr.setAttribute("aria-modal", "true"); dr.setAttribute("aria-label", label);
    dr.innerHTML = html;
    document.body.append(bg, dr);
    bg.addEventListener("click", closeDrawer);
    dr.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeDrawer();
      if (e.key === "Tab") { const f = $$("button, a[href], input, select", dr); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    });
    const c = dr.querySelector(".drawer-close"); if (c) { c.addEventListener("click", closeDrawer); c.focus(); }
    return dr;
  }
  function closeDrawer() {
    const d = $("#drawer"), b = $("#drawer-bg");
    if (!d) return;
    d.remove(); if (b) b.remove();
    if (drawerReturn && drawerReturn.focus) drawerReturn.focus();
    drawerReturn = null;
  }

  function destDrawer(id) {
    const d = dest(id); if (!d) return;
    const A = E.AP[d.code], O = E.AP[S.q.from && S.q.from !== d.code ? S.q.from : "MNL"];
    const date = E.addDays(E.todayKey(), 30), fare = E.lowestFare(O.code, d.code, date, "Y");
    const local = E.fmtTime(Date.now(), A.tz);
    const dr = openDrawer(`<div class="drawer-img" style="--tint:${d.tint}">${UI.img(d.id, d.photo, 960, d.city)}<h2>${esc(d.city)}</h2><button type="button" class="drawer-close" aria-label="Close">${icon("x")}</button></div>
      <div class="drawer-b">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${flag(d.cc)} <b>${esc(A.country)}</b> ${d.tags.map((t) => `<span class="tag">${t}</span>`).join("")}</div>
        <p>${esc(d.blurb)}</p>
        <div class="info-grid">
          <div><span>Main airport</span><b>${esc(A.name)} (${A.code}${A.icao ? ` · ${A.icao}` : ""})</b></div>
          <div><span>Local time now</span><b>${local} · ${E.gmt(A.tz, Date.now())}</b></div>
          <div><span>Best time to visit</span><b>${esc(d.best)}</b></div>
          <div><span>From ${O.city} (${O.code})</span><b>${Math.round(E.distKm(O, A)).toLocaleString()} km · ≈ ${E.fmtDur(E.blockMinutes(O, A))}</b></div>
        </div>
        <p class="note">${icon("info")}<span>${esc(d.info)}</span></p>
        ${fare ? `<p class="small muted">Sample economy fares from <b style="color:var(--ink)">${money(fare)}</b> one way per adult (${UI.fmtLong(date)}). Sample data, not a live offer.</p>` : ""}
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn pri d-go">${icon("search")} Search flights to ${esc(d.city)}</button><button type="button" class="btn d-pre">Set as destination</button></div>
        ${window.GUIDES && window.GUIDES[d.id] ? `<a class="btn g-link" href="#/guide/${d.id}">${icon("globe")} Read the travel guide: places, food &amp; culture</a>` : ""}
      </div>`, `${d.city} destination details`);
    dr.querySelector(".d-go").onclick = () => { const q = Object.assign({}, S.q, { from: O.code, to: d.code }); S.q = q; save(); closeDrawer(); go(searchHash(q)); };
    dr.querySelector(".d-pre").onclick = () => { prefillDest(d.code); closeDrawer(); };
  }
  function prefillDest(code) {
    if (S.q.from === code) { UI.toast("That's your origin. Pick a different origin first."); return; }
    S.q.to = code; save();
    if (parse().parts.length === 0 && heroForm) { heroForm.prefill(code); $(".search-dock").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" }); }
    else go("#/");
    UI.toast(`Destination set to ${E.AP[code].city} (${code}). Choose your dates and search.`);
  }

  /* ---------- Destination cards ---------- */
  function destCard(d, i) {
    const A = E.AP[d.code];
    return `<article class="dcard" style="--tint:${d.tint}">${UI.img(d.id, d.photo, 900, d.city)}
      <div class="dc-top"><span class="glass">${flag(d.cc)} ${esc(A.country)}</span><span class="glass mono">${d.code}</span></div>
      <div class="dc-body"><h3>${esc(d.city)}</h3><div class="dc-c">${d.tags.slice(0, 3).join(" · ")}</div><p>${esc(d.blurb)}</p>
        <div class="dc-act"><button type="button" class="btn white" data-pre="${d.code}" aria-label="Fly to ${esc(d.city)}: set as destination">Fly here</button><button type="button" class="btn glassbtn" data-dest="${d.id}">Details</button>${window.GUIDES && window.GUIDES[d.id] ? `<a class="btn glassbtn" href="#/guide/${d.id}">Guide</a>` : ""}</div></div></article>`;
  }
  function wireDest(root) {
    root.addEventListener("click", (e) => {
      const p = e.target.closest("[data-pre]"); if (p) { prefillDest(p.dataset.pre); return; }
      const d = e.target.closest("[data-dest]"); if (d) destDrawer(d.dataset.dest);
    });
  }
  const TAGS = ["All", "City", "Beach", "Culture", "Food", "Nature"];
  function destGrid(host, list, opts = {}) {
    let tag = "All", text = "";
    host.innerHTML = `<div class="filters-row" role="toolbar" aria-label="Filter destinations">${TAGS.map((t) => `<button type="button" class="chip ${t === "All" ? "on" : ""}" data-t="${t}" aria-pressed="${t === "All"}">${t}</button>`).join("")}
      ${opts.search ? `<input class="inp-search" style="max-width:280px;margin-left:auto;padding-top:7px;padding-bottom:7px" type="search" placeholder="Search destinations" aria-label="Search destinations">` : ""}</div><div class="dest-grid"></div>`;
    const grid = host.querySelector(".dest-grid");
    const draw = () => {
      const f = list.filter((d) => (tag === "All" || d.tags.includes(tag)) && (!text || `${d.city} ${E.AP[d.code].country} ${d.code}`.toLowerCase().includes(text)));
      grid.innerHTML = f.length ? f.map(destCard).join("") : `<div class="empty" style="grid-column:1/-1"><h3>No destinations match</h3><p>Try another filter.</p></div>`;
    };
    host.querySelector(".filters-row").addEventListener("click", (e) => {
      const b = e.target.closest("[data-t]"); if (!b) return;
      tag = b.dataset.t; $$("[data-t]", host).forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); draw();
    });
    const s = host.querySelector(".inp-search"); if (s) s.addEventListener("input", () => { text = s.value.trim().toLowerCase(); draw(); });
    wireDest(grid); draw();
  }

  /* ---------- "Best places to go": photo panels that open on hover/tap, each with a reason to go ---------- */
  const PICKS = [
    { id: "maldives", tag: "Best beach escape", why: "Overwater villas, house reefs and water so clear it looks edited. The one trip that really looks like the postcard." },
    { id: "tokyo", tag: "Best for food & culture", why: "Ramen counters, quiet shrines and skyline views in one trip. Clean, safe and easy to get around, even on a first visit." },
    { id: "switzerland", tag: "Best scenery", why: "Glacier lakes, alpine villages and panoramic trains where the journey is the highlight." },
    { id: "santorini", tag: "Best sunsets", why: "Whitewashed cliffs above the caldera, and golden-hour evenings you will plan the whole day around." },
    { id: "paris", tag: "Best for romance", why: "Riverside walks, bakeries on every corner and the Eiffel Tower lighting up at dusk." },
    { id: "bali", tag: "Best value getaway", why: "Temples, rice terraces and surf beaches, with Ubud's calm an hour from the coast." },
    { id: "rome", tag: "Best for history", why: "The Colosseum, the Vatican and a perfect carbonara, all within walking distance." },
    { id: "newyork", tag: "Best city break", why: "Broadway, bagels and skyline views. Every borough feels like a different city." }
  ];
  function picksShowcase(host) {
    const list = PICKS.map((p) => Object.assign({ d: window.DESTINATIONS.find((x) => x.id === p.id) }, p)).filter((p) => p.d && E.AP[p.d.code]);
    host.innerHTML = `<div class="picks" role="list" style="--g:${Math.max(list.length - 1, 2)}">${list.map((p, i) => {
      const d = p.d, A = E.AP[d.code], dur = E.fmtDur(E.blockMinutes(E.AP.MNL, A));
      return `<article class="pk${i === 0 ? " on" : ""}" role="listitem" tabindex="0" data-i="${i}" style="--tint:${d.tint}" aria-label="${esc(d.city)}: ${esc(p.tag)}">${UI.img(d.id, d.photo, 1200, d.city)}
        <span class="pk-n mono">${String(i + 1).padStart(2, "0")}</span><span class="pk-v" aria-hidden="true">${esc(d.city)}</span>
        <div class="pk-b"><span class="glass pk-tag">★ ${esc(p.tag)}</span><h3>${esc(d.city)}</h3><p class="pk-c">${esc(p.why)}</p>
          <div class="pk-m"><span>${flag(d.cc)} ${esc(A.country)}</span><span>Best: ${esc(d.best)}</span><span>≈ ${dur} from Manila</span></div>
          <div class="dc-act"><button type="button" class="btn white" data-pre="${d.code}" aria-label="Fly to ${esc(d.city)}: set as destination">Fly here</button><button type="button" class="btn glassbtn" data-dest="${d.id}">Details</button>${window.GUIDES && window.GUIDES[d.id] ? `<a class="btn glassbtn" href="#/guide/${d.id}">Travel guide ${icon("chev")}</a>` : ""}</div></div></article>`;
    }).join("")}</div>`;
    const row = host.querySelector(".picks"), items = [...row.children];
    const open = (el, scroll) => {
      if (el.classList.contains("on")) return;
      items.forEach((x) => x.classList.toggle("on", x === el));
      if (scroll && row.scrollWidth > row.clientWidth) row.scrollTo({ left: el.offsetLeft - row.offsetLeft - 8, behavior: "smooth" });
    };
    items.forEach((el) => {
      el.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && matchMedia("(min-width: 901px)").matches) open(el); });
      el.addEventListener("focusin", () => open(el, false));
      el.addEventListener("click", (e) => { if (!e.target.closest("button")) open(el, true); });
    });
    row.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const i = items.findIndex((x) => x.contains(document.activeElement)), n = items[(i + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length];
      if (i >= 0) { e.preventDefault(); n.focus(); }
    });
    wireDest(row);
  }

  /* ---------- Home ---------- */
  let heroForm = null;
  const SAMPLE_WINDOW = (from, to) => {
    // cheapest sample day over two weeks starting three weeks out
    let best = null;
    for (let i = 21; i < 35; i++) { const k = E.addDays(E.todayKey(), i), f = E.lowestFare(from, to, k, "Y"); if (f && (!best || f < best.f)) best = { f, k }; }
    return best;
  };
  let nonstopCache = null;
  function nonstopsFrom(code) {
    if (nonstopCache && nonstopCache.code === code) return nonstopCache.list;
    const O = E.AP[code];
    const list = E.AIRPORTS.filter((A) => A.cc !== O.cc && A.code !== O.code).map((A) => ({ A, carriers: E.AIRLINES.filter((al) => al.cabins.includes("Y") && E.canFly(al, O, A, "Y")) }))
      .filter((x) => x.carriers.length).sort((a, b) => b.carriers.length - a.carriers.length || E.distKm(O, a.A) - E.distKm(O, b.A));
    nonstopCache = { code, list };
    return list;
  }

  /* ---------- Hero spotlight: caption changes with each photo; thumbnails pick a place ---------- */
  const slideUrl = (h) => UI.photoUrl(h.dest || "hero", h.photo, 2400, 85);
  function heroCarousel(hero, slides) {
    const ctl = hero && hero.querySelector(".hero-ctl");
    if (!hero || slides.length < 2) { if (ctl) ctl.hidden = true; return; }
    const els = [...hero.querySelectorAll(".hs")], dots = [...hero.querySelectorAll(".hd")];
    const capEl = hero.querySelector(".hc-cap");
    const cap = { m: capEl.querySelector(".hc-meta"), n: capEl.querySelector(".hc-n"), p: capEl.querySelector(".hc-p"), s: capEl.querySelector(".hc-s"), go: capEl.querySelector(".hc-go") };
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.paused;
    const ok = slides.map(() => true), loaded = new Set([0]);
    let cur = 0, swapT = 0, hovering = false;
    const load = (i) => {
      if (loaded.has(i)) return; loaded.add(i);
      const im = new Image();
      im.onload = () => { els[i].style.backgroundImage = `url('${im.src}')`; };
      im.onerror = () => { ok[i] = false; };
      const u = slideUrl(slides[i]); if (u) im.src = u;
    };
    const first = new Image(); first.onerror = () => { ok[0] = false; }; if (slideUrl(slides[0])) first.src = slideUrl(slides[0]);
    const step = (from, d) => { let i = from; for (let n = 0; n < slides.length; n++) { i = (i + d + slides.length) % slides.length; if (ok[i]) return i; } return from; };
    const lines = (h) => (h.title || `Fly to|<em>${esc(h.place)}.</em>`).split("|").map((t) => `<span class="ln"><span>${t}</span></span>`).join("");
    function fillCaption(i) {
      const h = slides[i];
      cap.n.textContent = `${String(i + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")} · Best of Europe`;
      cap.p.innerHTML = lines(h); cap.s.textContent = h.sub || "";
      const D = h.dest ? dest(h.dest) : null;
      cap.m.innerHTML = D ? `<span><b>Best time</b>${esc(D.best)}</span><span><b>Fly into</b>${esc(D.code)}</span><span>${esc(D.tags.slice(0, 2).join(" · "))}</span>` : "";
      cap.go.textContent = h.dest ? `Explore ${h.place}` : "Search flights"; cap.go.dataset.dest = h.dest || "";
      capEl.classList.remove("out", "hc-in"); void capEl.offsetWidth; if (!still) capEl.classList.add("hc-in");
    }
    function show(i, manual, instant) {
      cur = i;
      els.forEach((e, n) => e.classList.toggle("on", n === i));
      dots.forEach((d, n) => { d.classList.toggle("on", n === i); d.setAttribute("aria-current", n === i ? "true" : "false"); d.classList.remove("run"); });
      hero.style.setProperty("--glow", slides[i].glow || "#f4b860");
      load(i); load(step(i, 1)); load(step(i, -1));
      const rail = dots[i].parentNode; // keep the current thumbnail in view without moving the page
      rail.scrollTo({ left: dots[i].offsetLeft - (rail.clientWidth - dots[i].offsetWidth) / 2, behavior: instant || still ? "auto" : "smooth" });
      void dots[i].offsetWidth; // restart the progress animation
      if (!still) dots[i].classList.add("run");
      clearTimeout(swapT);
      if (instant || still) fillCaption(i);
      else { capEl.classList.add("out"); swapT = setTimeout(() => fillCaption(i), 240); }   // old caption lifts away, new one rises in
    }
    const next = (manual) => show(step(cur, 1), manual), prev = (manual) => show(step(cur, -1), manual);
    ctl.addEventListener("click", (e) => {
      if (e.target.closest(".hc-prev")) return prev(true);
      if (e.target.closest(".hc-next")) return next(true);
      const d = e.target.closest(".hd"); if (d && +d.dataset.i !== cur) show(+d.dataset.i, true);
    });
    capEl.addEventListener("click", (e) => {
      const g = e.target.closest(".hc-go"); if (!g) return;
      if (g.dataset.dest) destDrawer(g.dataset.dest); else $("#search").scrollIntoView({ behavior: "smooth", block: "center" });
    });
    // the thumbnail's progress animation ends → go to the next place
    ctl.addEventListener("animationend", (e) => { if (e.target.closest(".hd") && hero.isConnected) next(false); });
    // hold the current slide while the pointer or keyboard focus is on the dots or the caption
    const hold = (v) => ctl.classList.toggle("hold", v);
    [ctl, capEl].forEach((el) => { el.addEventListener("pointerenter", () => hold(true)); el.addEventListener("pointerleave", () => hold(false)); el.addEventListener("focusin", () => hold(true)); el.addEventListener("focusout", () => hold(false)); });
    document.addEventListener("visibilitychange", () => ctl.classList.toggle("hidden-tab", document.hidden));
    ctl.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") { e.preventDefault(); next(true); } else if (e.key === "ArrowLeft") { e.preventDefault(); prev(true); } });
    // swipe on touch screens
    let sx = null, sy = 0;
    hero.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    hero.addEventListener("touchend", (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null; if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.6) (dx < 0 ? next : prev)(true); }, { passive: true });
    show(0, false, true);
  }
  views.home = function () {
    title("International flights");
    const routes = (window.FEATURED_ROUTES || []).map(([f, t, id]) => ({ f, t, d: dest(id), best: SAMPLE_WINDOW(f, t) }));
    const ns = nonstopsFrom("MNL").slice(0, 8);
    const HS = window.HERO_SLIDES;
    main.innerHTML = `<section class="hero"><div class="hero-aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="hero-slides" aria-hidden="true">${HS.map((h, i) => `<div class="hs${i === 0 ? " on" : ""}" data-i="${i}" style="background-position:${UI.photoPos(h.dest || "hero", h.pos)}${i === 0 && slideUrl(h) ? `;background-image:url('${slideUrl(h)}')` : ""}"></div>`).join("")}</div>
        <div class="wrap hero-main">
          <div class="hc-cap" aria-live="off"><span class="eyebrow hc-n"></span><h1 class="hc-p"></h1><p class="lead hc-s"></p><div class="hc-meta"></div><button type="button" class="btn sm glassbtn hc-go"></button></div>
          <div class="hero-ctl" role="group" aria-roledescription="carousel" aria-label="Featured destinations">
            <button type="button" class="hc-arrow hc-prev" aria-label="Previous destination"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button><div class="hc-dots">${HS.map((h, i) => `<button type="button" class="hd${i === 0 ? " on" : ""}" data-i="${i}" aria-label="Show ${esc(h.place)}"><i></i></button>`).join("")}</div><button type="button" class="hc-arrow hc-next" aria-label="Next destination"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>
          </div></div></section>
      <div class="wrap search-dock" id="search"></div>

      <section class="sec wrap reveal" aria-labelledby="h-dest"><div class="sec-head"><div><h2 class="display" id="h-dest">Where to <em>next?</em></h2><p>Our best places to go, picked for beaches, food, scenery and history. Open a photo, then tap “Fly here” to drop it into your search.</p></div></div><div id="home-dest"></div></section>

      <section class="sec wrap reveal" id="home-local" aria-labelledby="h-local"></section>

      <section class="sec wrap reveal" aria-labelledby="h-deals"><div class="sec-head"><div><span class="eyebrow">From Manila</span><h2 class="display" id="h-deals">Popular routes <em>from MNL</em></h2><p>Lowest sample economy fare per adult, one way, over a two-week window. Generated sample data, not live prices.</p></div><span class="tag demo">Sample fares</span></div>
        <div class="deals">${routes.map((r) => `<a class="deal" href="${searchHash(Object.assign({}, blankQ(), { trip: "one", from: r.f, to: r.t, dep: r.best ? r.best.k : E.addDays(E.todayKey(), 21) }))}">
          <div class="deal-img" style="--tint:${r.d.tint}">${UI.img(r.d.id, r.d.photo, 600, r.d.city)}<span class="glass">${flag(r.d.cc)} ${esc(r.d.city)}</span><span class="deal-tag">Nonstop</span></div>
          <div class="deal-b"><div class="route-mini">${r.f}<i></i>${icon("plane")}<i></i>${r.t}</div>
            <div class="deal-meta"><span>${icon("pin")}${Math.round(E.distKm(E.AP[r.f], E.AP[r.t])).toLocaleString()} km</span><span>${icon("clock")}≈ ${E.fmtDur(E.blockMinutes(E.AP[r.f], E.AP[r.t]))}</span></div>
            <div class="deal-price"><div><small>From · ${r.best ? UI.fmtLong(r.best.k) : "—"}</small><b>${r.best ? money(r.best.f) : "—"}</b></div><span class="deal-go" aria-hidden="true">${icon("chev")}</span></div></div></a>`).join("")}</div></section>

      <section class="sec wrap reveal" aria-labelledby="h-ns"><div class="sec-head"><div><span class="eyebrow">Nonstop vs. connecting</span><h2 class="display" id="h-ns">Fly <em>nonstop</em> from Manila</h2><p>International airports reachable without a connection in the demo network, by number of airlines.</p></div></div>
        <div class="ns-wrap"><div class="ns-list">${ns.map((x) => `<a class="ns-row" href="${searchHash(Object.assign({}, S.q, { from: "MNL", to: x.A.code }))}"><span class="ns-main"><span class="ns-code"><i>MNL</i>${icon("chev")}<b>${x.A.code}</b></span><span class="ns-city">${flag(x.A.cc)}<span>${esc(x.A.city)}<small>${esc(x.A.country)}</small></span></span></span><span class="ns-dur">${icon("clock")}≈ ${E.fmtDur(E.blockMinutes(E.AP.MNL, x.A))}</span><span class="ns-al"><span class="ns-logos">${x.carriers.slice(0, 3).map((a) => D.logoHTML(a.code, "sm")).join("")}</span><small>${x.carriers.length} airline${x.carriers.length === 1 ? "" : "s"}</small></span></a>`).join("")}</div>
          <div class="legend-card"><h3 style="font-size:17px">Reading a route</h3>
            <div><div class="lg-route"><u>${icon("plane")}</u><i></i><u>${icon("pin")}</u></div><p class="small" style="margin-top:8px"><b>Nonstop</b> — one flight, no stops. Shortest total time; usually priced higher.</p></div>
            <div><div class="lg-route"><u>${icon("plane")}</u><i></i><u class="stop">HUB</u><i class="d"></i><u>${icon("pin")}</u></div><p class="small" style="margin-top:8px"><b>Connecting</b> — change planes at a hub such as DXB, SIN or DOH. Longer, often cheaper, and layovers are shown on every result.</p></div>
            <p class="note">${icon("clock")}<span>All flight times are displayed in the local time of each airport. A <b>+1</b> marks an arrival on the next calendar day.</span></p></div></div></section>

      <section class="sec reveal" aria-labelledby="h-al"><div class="wrap sec-head"><div><span class="eyebrow">Airlines</span><h2 class="display" id="h-al">${E.AIRLINES.length} airlines, <em>six regions</em></h2></div><a class="btn" href="#/airlines">Airline directory ${icon("chev")}</a></div>
        <div class="marquee" aria-label="Airlines in the demo">${[E.AIRLINES, E.AIRLINES.slice().reverse()].map((L, r) => `<div class="marquee-track${r ? " rev" : ""}">${[...L, ...L].map((a, i) => `<a class="mq-item" href="#/airlines?al=${a.code}" ${i >= L.length ? 'aria-hidden="true" tabindex="-1"' : ""}>${D.logoHTML(a.code, "sm")}${esc(a.name)}<small>${a.code}</small></a>`).join("")}</div>`).join("")}</div></section>

      <section class="sec wrap reveal" aria-labelledby="h-gtk"><div class="sec-head"><div><span class="eyebrow">Good to know</span><h2 class="display" id="h-gtk">Before you <em>fly</em></h2></div></div>
        <div class="gtk"><div class="gk"><em class="gn">01</em><span class="ib">${icon("bag")}</span><h3>Sample baggage rules</h3><p>The demo uses one simple policy for every airline. Real allowances differ by airline, route and fare.</p>
          <table class="bag-t"><tr><td>Economy (full-service)</td><td>1 × 23 kg</td></tr><tr><td>Economy (low-cost)</td><td>Cabin 7 kg only</td></tr><tr><td>Premium Economy</td><td>2 × 23 kg</td></tr><tr><td>Business</td><td>2 × 32 kg</td></tr><tr><td>First Class</td><td>3 × 32 kg</td></tr></table></div>
          <div class="gk"><em class="gn">02</em><span class="ib">${icon("clock")}</span><h3>Local times, everywhere</h3><p>Departure times use the origin airport's time zone and arrivals use the destination's, with daylight-saving time applied from the IANA time-zone database.</p>
            <div class="gk-ex" aria-label="Example"><span class="gk-ex-l">Example</span><div><span><b>22:00</b>Manila</span><i>${icon("plane")}</i><span><b>18:00</b>Los Angeles</span></div><small>Same calendar day, because Los Angeles is 16 hours behind. Crossing the date line can make a flight “arrive before it leaves”.</small></div></div>
          <div class="gk"><em class="gn">03</em><span class="ib">${icon("info")}</span><h3>What's real here</h3><p>The reference data is real. Everything you can book is simulated, and no payment is ever taken.</p>
            <div class="gk-rs"><div><span class="gk-lbl real">Real data</span><ul><li>Airports and countries</li><li>Time zones</li><li>Airline hubs</li><li>Fleets and aircraft</li></ul></div><div><span class="gk-lbl sim">Simulated</span><ul><li>Schedules</li><li>Fares</li><li>Seat maps</li><li>Bookings</li></ul></div></div></div></div></section>
      <section class="wrap reveal"><div class="cta-band"><div><span class="eyebrow" style="color:var(--gold)">Ready for takeoff?</span><h2 class="display">Your next <em>lakbay</em> is one search away.</h2><p>Pick a route, choose your seat and download your boarding pass in under two minutes.</p></div><button type="button" class="btn pri lg cta-go">Search flights</button></div></section>`;
    main.querySelector(".cta-go").onclick = () => window.scrollTo({ top: 0, behavior: "smooth" });
    heroForm = searchForm($("#search"), { quick: true });
    picksShowcase($("#home-dest"));
    if (window.PHLocal) window.PHLocal.mount($("#home-local"));
    heroCarousel(main.querySelector(".hero"), HS);
  };

  /* ---------- Destinations + browse by country ---------- */
  /* ---------- Travel guide: places, food and culture for one destination ---------- */
  views.local = function (r) { if (window.PHLocal) window.PHLocal.guide(r, main); else go("#/"); };
  views.guide = function (r) {
    const id = r.parts[1], d = dest(id), g = window.GUIDES && window.GUIDES[id];
    if (!d || !g) { go("#/destinations"); return; }
    title(`${d.city} travel guide`);
    const A = E.AP[d.code], O = E.AP.MNL, dur = E.fmtDur(E.blockMinutes(O, A));
    const ph = (slot, photo, w, alt, e) => `<span class="g-ph" aria-hidden="true">${e}</span>${UI.img(slot, photo, w, alt)}`;
    const ids = Object.keys(window.GUIDES), at = ids.indexOf(id);
    const others = ids.slice(at + 1).concat(ids.slice(0, at)).slice(0, 10).map(dest).filter(Boolean);
    const c = g.culture;
    main.innerHTML = `<article class="guide" aria-labelledby="g-h1">
      <header class="g-hero" style="--tint:${d.tint}">${UI.img(d.id, d.photo, 1800, d.city)}
        <div class="wrap g-hero-in"><a class="g-back" href="#/destinations">← All destinations</a>
          <span class="glass">${flag(d.cc)} ${esc(A.country)} · Travel guide</span><h1 id="g-h1">${esc(d.city)}</h1><p class="g-tag">${esc(g.tagline)}</p>
          <div class="g-facts"><span><b>Best time</b>${esc(d.best)}</span><span><b>Suggested stay</b>${esc(g.stay)}</span><span><b>From Manila</b>≈ ${dur}</span><span><b>Money</b>${esc(g.money)}</span></div>
          <div class="g-cta"><button type="button" class="btn white g-fly">${icon("search")} Search flights to ${esc(d.city)}</button><button type="button" class="btn glassbtn g-set">Set as destination</button></div></div></header>
      <nav class="g-nav" aria-label="Guide sections"><div class="wrap"><button type="button" data-s="g-places" class="on">Places</button><button type="button" data-s="g-food">Food</button><button type="button" data-s="g-culture">Culture</button><button type="button" data-s="g-know">Good to know</button></div></nav>
      <div class="wrap">
        <section class="sec reveal" id="g-places"><div class="sec-head"><div><span class="eyebrow">Where to go</span><h2 class="display">Best places in <em>${esc(d.city)}</em></h2><p>Four places that are worth the long-haul, with how long to give each one.</p></div></div>
          <div class="gp-grid">${g.places.map((p, i) => `<figure class="gp" style="--tint:${d.tint}" data-wiki="${p.slot}" data-alt="${esc(p.n)}">${ph(p.slot, p.photo, 1000, p.n, p.e)}<figcaption><span class="glass">${esc(p.t)}</span><h3>${esc(p.n)}</h3><p>${esc(p.d)}</p></figcaption><span class="gp-n mono">${String(i + 1).padStart(2, "0")}</span></figure>`).join("")}</div></section>
        <section class="sec reveal" id="g-food"><div class="sec-head"><div><span class="eyebrow">What to eat</span><h2 class="display">Must-try <em>food</em></h2><p>The dishes people fly for, and what kind of place serves them best.</p></div></div>
          <div class="gf-grid">${g.foods.map((f) => `<figure class="gf" style="--tint:${d.tint}"><div class="gf-img" data-wiki="${f.slot}" data-alt="${esc(f.n)}">${ph(f.slot, f.photo, 700, f.n, f.e)}</div><figcaption><h3>${esc(f.n)}</h3><p>${esc(f.d)}</p><span class="tag">${esc(f.w)}</span></figcaption></figure>`).join("")}</div></section>
        <section class="sec reveal" id="g-culture"><div class="sec-head"><div><span class="eyebrow">Culture &amp; etiquette</span><h2 class="display">Travel like you <em>belong</em></h2><p>${esc(c.intro)}</p></div></div>
          <figure class="g-banner" style="--tint:${d.tint}" data-wiki="${id}-culture" data-alt="${esc(d.city)}">${ph(id + "-culture", g.banner, 1600, d.city, flag(d.cc))}<figcaption>${esc(g.tagline)}</figcaption></figure>
          <div class="gc-grid"><div class="gc gc-do"><h3><span aria-hidden="true">✓</span> Do</h3><ul>${c.dos.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
            <div class="gc gc-skip"><h3><span aria-hidden="true">✕</span> Skip</h3><ul>${c.skips.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
            <div class="gc gc-say"><h3><span aria-hidden="true">“”</span> Say it like a local</h3><dl>${c.phrases.map((x) => `<div><dt>${esc(x.p)}</dt><dd>${esc(x.m)}</dd></div>`).join("")}</dl></div></div></section>
        <section class="sec reveal" id="g-know"><div class="sec-head"><div><span class="eyebrow">Before you go</span><h2 class="display">Good to <em>know</em></h2></div></div>
          <div class="gk-grid">${[["💬", "Language", g.lang], ["💳", "Currency", g.money], ["🔌", "Power plugs", g.plug], ["🪙", "Tipping", g.tip], ["✈️", "Main airport", `${A.name} (${A.code})`], ["🕒", "Local time", `${E.fmtTime(Date.now(), A.tz)} · ${E.gmt(A.tz, Date.now())}`]].map(([ic, k, v]) => `<div><i aria-hidden="true">${ic}</i><span>${k}</span><b>${esc(v)}</b></div>`).join("")}</div>
          <p class="note" style="margin-top:16px">${icon("info")}<span>${esc(d.info)} This guide is general advice for a demo project. Check official sources for entry rules, opening hours and prices before you travel.</span></p></section>
        <section class="sec reveal"><div class="sec-head"><div><span class="eyebrow">Keep exploring</span><h2 class="display">More <em>guides</em></h2></div></div>
          <div class="g-more">${others.map((o) => `<a class="g-m" href="#/guide/${o.id}" style="--tint:${o.tint}">${UI.img(o.id, o.photo, 500, o.city)}<span><b>${esc(o.city)}</b><i>${esc((window.GUIDES[o.id].tagline || "").split(/[.,]/)[0])}</i></span></a>`).join("")}</div></section>
      </div></article>`;
    window.WikiPhotos.fill(main);
    main.querySelector(".g-fly").onclick = () => { const q = Object.assign({}, S.q, { from: S.q.from && S.q.from !== d.code ? S.q.from : "MNL", to: d.code }); S.q = q; save(); go(searchHash(q)); };
    main.querySelector(".g-set").onclick = () => prefillDest(d.code);
    const nav = main.querySelector(".g-nav"), btns = [...nav.querySelectorAll("button")];
    nav.addEventListener("click", (e) => { const b = e.target.closest("[data-s]"); if (b) document.getElementById(b.dataset.s).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); });
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) btns.forEach((b) => b.classList.toggle("on", b.dataset.s === en.target.id)); }), { rootMargin: "-35% 0px -55% 0px" });
      ["g-places", "g-food", "g-culture", "g-know"].forEach((k) => io.observe(document.getElementById(k)));
    }
  };

  views.destinations = function () {
    title("Destinations");
    main.innerHTML = `<div class="wrap"><header class="page-head"><span class="eyebrow">Destinations</span><h1>Find your next <em style="color:var(--brand)">lakbay</em></h1><p>Twenty featured destinations, plus every airport in the demo, browsable by country.</p></header>
      <section class="sec" style="padding-top:28px" id="all-dest"></section>
      <section class="sec reveal" aria-labelledby="h-cb"><div class="sec-head"><div><span class="eyebrow">Browse by country</span><h2 class="display" id="h-cb">${E.COUNTRIES.length} countries &amp; territories</h2><p>Country names come from the ISO 3166 list in your browser's Unicode data. Countries without an airport in the demo dataset are shown greyed out.</p></div></div>
        <div class="cb"><div><input class="inp-search" type="search" id="cb-q" placeholder="Search countries" aria-label="Search countries" style="margin-bottom:10px"><div class="cb-list" id="cb-list" role="listbox" aria-label="Countries"></div></div><div class="cb-apts" id="cb-apts" aria-live="polite"></div></div></section></div>`;
    destGrid($("#all-dest"), window.DESTINATIONS, { search: true });
    const counts = {}; E.AIRPORTS.forEach((a) => { counts[a.cc] = (counts[a.cc] || 0) + 1; });
    let cur = "PH";
    const list = $("#cb-list"), apts = $("#cb-apts");
    const drawList = (t = "") => {
      const f = E.COUNTRIES.filter((c) => c.name.toLowerCase().includes(t) || c.cc.toLowerCase() === t);
      list.innerHTML = f.map((c) => `<button type="button" role="option" aria-selected="${c.cc === cur}" class="${c.cc === cur ? "on" : ""} ${counts[c.cc] ? "" : "none"}" data-cc="${c.cc}">${flag(c.cc)} ${esc(c.name)}<span class="n">${counts[c.cc] || "—"}</span></button>`).join("") || `<p class="combo-empty">No country matches.</p>`;
    };
    const drawApts = () => {
      const a = E.AIRPORTS.filter((x) => x.cc === cur).sort((x, y) => x.tier - y.tier || x.city.localeCompare(y.city));
      apts.innerHTML = a.length ? a.map((x) => `<div class="apt-card"><div style="display:flex;justify-content:space-between;align-items:baseline"><b>${x.code}</b><span class="muted small">${x.icao || ""}</span></div><span><strong>${esc(x.city)}</strong></span><span class="muted">${esc(x.name)}</span><span class="muted small">${x.tier === 1 ? "Major hub" : x.tier === 2 ? "International" : "Regional"} · ${E.gmt(x.tz, Date.now())}</span>
        <div class="acts"><button type="button" class="btn sm" data-from="${x.code}">Fly from</button><button type="button" class="btn sm pri" data-to="${x.code}">Fly to</button></div></div>`).join("")
        : `<div class="empty" style="grid-column:1/-1"><div class="em-ic">${icon("globe")}</div><h3>${esc(E.countryName(cur))}</h3><p>This country isn't in the demo's airport list yet. The list covers major international and regional airports; the build script in <code>tools/</code> can import the full OurAirports dataset.</p></div>`;
    };
    list.addEventListener("click", (e) => { const b = e.target.closest("[data-cc]"); if (!b) return; cur = b.dataset.cc; drawList($("#cb-q").value.trim().toLowerCase()); drawApts(); });
    $("#cb-q").addEventListener("input", (e) => drawList(e.target.value.trim().toLowerCase()));
    apts.addEventListener("click", (e) => {
      const f = e.target.closest("[data-from]"), t = e.target.closest("[data-to]");
      if (f) { if (S.q.to === f.dataset.from) S.q.to = ""; S.q.from = f.dataset.from; save(); UI.toast(`Origin set to ${E.AP[S.q.from].city}.`); go("#/"); }
      if (t) prefillDest(t.dataset.to);
    });
    drawList(); drawApts();
    setTimeout(() => { const on = list.querySelector(".on"); if (on) list.scrollTop = on.offsetTop - 60; }, 0);
  };

  /* ---------- Airlines directory ---------- */
  const REGIONS = ["Asia-Pacific", "Middle East", "Europe", "North America", "Latin America", "Africa"];
  views.airlines = function (r) {
    title("Airlines");
    let region = "All", alliance = "All", text = "";
    main.innerHTML = `<div class="wrap"><header class="page-head"><span class="eyebrow">Airline directory</span><h1>${E.AIRLINES.length} airlines</h1><p>Codes, hubs and fleets. Fleets were compiled from public information as of mid-2026 and list passenger aircraft only; cabin layouts are simulated.</p></header>
      <div class="dir-tools" style="margin-top:20px"><input class="inp-search" type="search" id="al-q" placeholder="Search by airline, IATA/ICAO code, country or hub" aria-label="Search airlines">
        <label class="cur"><span class="sr">Alliance</span><select id="al-all" aria-label="Alliance">${["All", "Star Alliance", "oneworld", "SkyTeam", "None"].map((a) => `<option>${a}</option>`).join("")}</select></label></div>
      <div class="filters-row" role="toolbar" aria-label="Region">${["All", ...REGIONS].map((g) => `<button type="button" class="chip ${g === "All" ? "on" : ""}" data-g="${g}" aria-pressed="${g === "All"}">${g}</button>`).join("")}</div>
      <div id="al-out" aria-live="polite"></div></div>`;
    const out = $("#al-out");
    const draw = () => {
      const t = text.toLowerCase();
      const f = E.AIRLINES.filter((a) => (region === "All" || a.region === region) && (alliance === "All" || (alliance === "None" ? !a.alliance : a.alliance === alliance))
        && (!t || `${a.name} ${a.code} ${a.icao || ""} ${a.country} ${a.hubs.join(" ")}`.toLowerCase().includes(t)));
      if (!f.length) { out.innerHTML = `<div class="empty"><div class="em-ic">${icon("tail")}</div><h3>No airlines match</h3><p>Try a different name, code or region.</p></div>`; return; }
      out.innerHTML = REGIONS.map((g) => { const l = f.filter((a) => a.region === g); return l.length ? `<h2 class="region-h">${g} <span>${l.length}</span></h2><div class="al-grid">${l.map(alCard).join("")}</div>` : ""; }).join("");
    };
    const alCard = (a) => `<button type="button" class="al-card" data-al="${a.code}" aria-label="${esc(a.name)} details"><div class="al-row">${D.logoHTML(a.code)}<div><b>${esc(a.name)}</b><span class="s">${flag(a.cc)} ${esc(a.country)}</span></div></div>
      <div class="al-codes"><span class="tag mono">IATA ${a.code}</span>${a.icao ? `<span class="tag mono">ICAO ${a.icao}</span>` : ""}${a.alliance ? `<span class="tag brand">${a.alliance}</span>` : ""}${a.model === "lcc" ? `<span class="tag">Low-cost</span>` : ""}</div>
      <span class="small muted">Hubs ${a.hubs.join(" · ")} · ${a.active.length} active type${a.active.length === 1 ? "" : "s"}</span></button>`;
    $(".filters-row").addEventListener("click", (e) => { const b = e.target.closest("[data-g]"); if (!b) return; region = b.dataset.g; $$("[data-g]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); draw(); });
    $("#al-q").addEventListener("input", (e) => { text = e.target.value.trim(); draw(); });
    $("#al-all").addEventListener("change", (e) => { alliance = e.target.value; draw(); });
    out.addEventListener("click", (e) => { const c = e.target.closest("[data-al]"); if (c) airlineDrawer(c.dataset.al); });
    draw();
    const pre = r.params.get("al"); if (pre && E.AL[pre]) airlineDrawer(pre);
  };
  function airlineDrawer(code) {
    const a = E.AL[code];
    const cabinsOf = (cfg) => E.configCabins(cfg).map((c) => E.CABINS[c].name).join(" · ");
    const seats = (cfg) => { const s = E.seatCount(cfg); return Object.values(s).reduce((x, y) => x + y, 0); };
    const order = { Active: 0, "On order": 1, Retired: 2 };
    const fleet = a.fleet.slice().sort((x, y) => order[x.status] - order[y.status]);
    const dr = openDrawer(`<div class="drawer-b" style="padding-top:22px">
      <div style="display:flex;justify-content:space-between;gap:10px"><div class="al-row">${D.logoHTML(a.code, "lg")}<div><b style="font-size:20px">${esc(a.name)}</b><span class="s">${flag(a.cc)} ${esc(a.country)} · ${a.region}</span></div></div><button type="button" class="icon-btn drawer-close" aria-label="Close">${icon("x")}</button></div>
      <div class="info-grid"><div><span>IATA / ICAO</span><b class="mono">${a.code} / ${a.icao || "—"}</b></div><div><span>Alliance</span><b>${a.alliance || "None"}</b></div>
        <div><span>Business model</span><b>${a.model === "lcc" ? "Low-cost carrier" : "Full-service carrier"}</b></div><div><span>Cabins in active fleet</span><b>${a.cabins.split("").map((c) => E.CABINS[c].name).join(", ")}</b></div></div>
      <div><h3 style="font-size:15px;margin-bottom:6px">Hubs</h3>${a.hubs.map((h) => E.AP[h] ? `<div class="small" style="padding:4px 0">${flag(E.AP[h].cc)} <b class="mono">${h}</b> ${esc(E.AP[h].name)}, ${esc(E.AP[h].city)}</div>` : "").join("")}</div>
      <div><h3 style="font-size:15px">Fleet</h3><p class="small muted">Passenger aircraft as of mid-2026 (public sources). Configurations are simulated typical layouts, not the airline's certified seat maps.</p>
        <div style="overflow-x:auto"><table class="fleet-table"><thead><tr><th>Aircraft</th><th>Status</th><th>Simulated layout</th></tr></thead><tbody>
        ${fleet.map((f) => `<tr><td><div style="display:flex;gap:10px;align-items:center"><span class="ac-ic" aria-hidden="true">${icon("plane")}</span><span><b>${esc(f.type.name)}</b><br><span class="small muted mono">${f.type.icao} · ${f.type.range.toLocaleString()} km</span></span></div></td>
          <td><span class="tag ${f.status === "Active" ? "ok" : f.status === "On order" ? "brand" : ""}">${f.status}</span></td><td class="small">${esc(cabinsOf(f.config))}<br><span class="muted">${seats(f.config)} seats</span></td></tr>`).join("")}</tbody></table></div>
        <p class="small muted" style="margin-top:6px">Aircraft drawings are illustrations in the airline's colour, not photographs.</p></div>
      <a class="btn pri" href="${searchHash(Object.assign({}, S.q, { from: a.hubs[0], to: S.q.to && S.q.to !== a.hubs[0] ? S.q.to : "" }))}" ${S.q.to && S.q.to !== a.hubs[0] ? "" : `data-hub="${a.hubs[0]}"`}>${icon("plane")} Fly from ${E.AP[a.hubs[0]] ? esc(E.AP[a.hubs[0]].city) : a.hubs[0]}</a>
    </div>`, `${a.name} details`);
    const h = dr.querySelector("[data-hub]");
    if (h) h.addEventListener("click", (e) => { e.preventDefault(); S.q.from = h.dataset.hub; if (S.q.to === S.q.from) S.q.to = ""; save(); closeDrawer(); go("#/"); UI.toast(`Origin set to ${E.AP[S.q.from].city}. Choose a destination.`); });
  }

  /* ---------- My bookings ---------- */
  views.bookings = function () {
    title("My Bookings");
    const list = E.listBookings();
    main.innerHTML = `<div class="wrap"><header class="page-head"><span class="eyebrow">My Bookings</span><h1>Your trips</h1><p>Demo bookings are saved in this browser only. Nothing is sent to an airline.</p></header>
      <form class="dir-tools" id="find" style="margin:22px 0" novalidate><input class="inp-search" id="find-q" placeholder="Find by booking reference, e.g. K7Q2XM" aria-label="Booking reference" maxlength="6" autocapitalize="characters"><button class="btn" type="submit">Find booking</button></form>
      <div class="bk-list">${list.length ? list.map((b) => {
        const o = b.itins[0], segs = D.segments(b), first = segs[0], last = b.itins.length > 1 ? b.itins[1].segs.slice(-1)[0] : o.segs.slice(-1)[0];
        return `<a class="bk-card ${b.status === "Cancelled" ? "cancelled" : ""}" href="#/booking/${b.pnr}">
          <div class="pnr-col"><div class="pnr">${b.pnr}</div><span class="tag ${b.status === "Cancelled" ? "bad" : "ok"}">${b.status === "Cancelled" ? "Cancelled" : "Confirmed · demo"}</span></div>
          <div><div class="rt">${o.from} ${b.itins.length > 1 ? "⇄" : "→"} ${o.to}</div><div class="meta"><span>${E.AP[o.from].city} – ${E.AP[o.to].city}</span><span>${E.fmtDate(first.dep, E.AP[first.from].tz)}${b.itins.length > 1 ? ` – ${E.fmtDate(last.arr, E.AP[last.to].tz)}` : ""}</span><span>${D.paxSummary(b.pax)}</span><span>${E.CABINS[b.cabin].name}</span></div></div>
          <div class="amt">${E.money(b.price.total, "PHP")}<div class="small muted" style="font-weight:400">${UI.getCurrency() !== "PHP" ? money(b.price.total) : "total"}</div></div></a>`;
      }).join("") : `<div class="empty"><div class="em-ic">${icon("ticket")}</div><h3>No bookings yet</h3><p>When you complete a demo booking, it appears here with its e-tickets and receipt.</p><div class="acts"><a class="btn pri" href="#/">Search flights</a><a class="btn" href="#/destinations">Browse destinations</a></div></div>`}</div></div>`;
    $("#find").addEventListener("submit", (e) => {
      e.preventDefault();
      const v = $("#find-q").value.trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(v)) { UI.toast("A booking reference has 6 letters and numbers."); return; }
      if (E.getBooking(v)) go(`#/booking/${v}`); else UI.toast(`No booking ${v} in this browser.`);
    });
  };

  /* ---------- Header controls: currency, theme, embedding ---------- */
  const curSel = $("#currency");
  curSel.innerHTML = Object.keys(E.RATES_PER_USD).map((c) => `<option value="${c}" ${c === UI.getCurrency() ? "selected" : ""}>${c}${c === "PHP" ? "" : " ≈"}</option>`).join("");
  curSel.addEventListener("change", () => { UI.setCurrency(curSel.value); render(); UI.toast(curSel.value === "PHP" ? "Showing prices in Philippine peso." : `Showing ${curSel.value} estimates at fixed demo rates. You'd be charged in PHP.`); });
  function setTheme(t, persist) {
    document.documentElement.dataset.theme = t;
    $("#theme-btn use").setAttribute("href", t === "dark" ? "#i-sun" : "#i-moon");
    $("#theme-btn").setAttribute("aria-label", t === "dark" ? "Switch to light theme" : "Switch to dark theme");
    if (persist) try { localStorage.setItem("lakbay.theme", t); } catch (e) {}
  }
  setTheme(document.documentElement.dataset.theme);
  $("#theme-btn").addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", true));
  // the portfolio page keeps embedded copies in step with its own theme
  window.addEventListener("message", (e) => { const d = e.data; if (d && d.type === "lakbay-pause") { if (d.on) document.documentElement.dataset.paused = "1"; else delete document.documentElement.dataset.paused; return; } if (d && d.type === "lakbay-theme" && (d.theme === "light" || d.theme === "dark")) setTheme(d.theme); });
  // inside the portfolio preview, Esc on the bare page asks the portfolio to close the preview (focus in the iframe would otherwise swallow it)
  if (window.parent !== window) document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.defaultPrevented && (e.target === document.body || e.target === document.documentElement)) { try { window.parent.postMessage({ type: "lakbay-esc" }, "*"); } catch (x) {} } });
  // bookings made in another tab or in the other embedded device appear here too
  window.addEventListener("storage", (e) => { if (e.key === "lakbay.bookings.v1") { updateCount(); const k = parse().parts[0]; if (k === "bookings" || k === "booking") render(); } });

  window.App = { S, save, resetBooking, views, go, render, parse, searchForm, searchHash, qsOf, title, dest, destByCode, cityPhoto, openDrawer, closeDrawer, destDrawer, updateCount, blankQ, setS: (n) => { S = n; } };
  document.addEventListener("DOMContentLoaded", render);
  if (document.readyState !== "loading") setTimeout(render, 0);
})();
