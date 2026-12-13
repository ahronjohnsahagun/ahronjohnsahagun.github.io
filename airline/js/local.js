/* Local destinations (Philippines): the home section, the Fly here drawer, the Details modal and the Travel guide page.
   Content lives in js/data/philippines.js. Styles are in css/local.css.
   Uses the existing drawer (App.openDrawer), router (App.go / views.local) and flight search (App.searchHash).
   Flights: this file never shows schedules, fares or airline availability. It shows airports, distance and an
   estimated flight time from airport coordinates, plus links to the airlines' own sites for live information. */
(function () {
  "use strict";
  const E = window.Engine, UI = window.UI, DATA = window.PH_DESTS || [];
  const { esc, icon } = UI;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const App = () => window.App;
  const byId = (id) => DATA.find((d) => d.id === id);
  const reduce = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const AP = (c) => E.AP[c];

  const ICON = {
    guide: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/></svg>`,
    arrow: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`,
    back: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>`,
    ext: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>`
  };

  /* ---------- Photos: Wikimedia Commons by file name, with a fallback chain ---------- */
  const isLocal = (f) => /^local:/.test(f);
  const commons = (f, w) => isLocal(f) ? f.slice(6) : `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(f)}?width=${w}`;
  const filePage = (f) => isLocal(f) ? "" : `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(f.replace(/ /g, "_"))}`;
  function pimg(slot, w, alt, opts) {
    opts = opts || {};
    return `<img src="${esc(commons(slot.files[0], w))}" alt="${esc(alt)}" data-f="${esc(slot.files.join("|"))}" data-w="${w}" data-i="0" data-wiki="${esc(opts.wiki || "")}" style="object-position:${esc(slot.pos || "50% 50%")}" decoding="async" ${opts.eager ? 'fetchpriority="high"' : 'loading="lazy"'}>`;
  }
  const wikiCache = {};
  function wikiLead(title, w) {
    const k = title + w;
    return wikiCache[k] || (wikiCache[k] = fetch(`https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=${w}&titles=${encodeURIComponent(title)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { const p = j && j.query && j.query.pages && j.query.pages[0]; return p && p.thumbnail ? p.thumbnail.source : ""; })
      .catch(() => ""));
  }
  const failImg = (im) => { const p = im.closest(".ph-img"); if (p) p.classList.add("img-fail"); im.remove(); };
  let wired = false;
  function wireImages() {
    if (wired) return; wired = true;
    document.addEventListener("error", (e) => {
      const im = e.target;
      if (!im || im.tagName !== "IMG" || !im.dataset || !im.dataset.f) return;
      const list = im.dataset.f.split("|"), i = +im.dataset.i + 1;
      if (i < list.length) { im.dataset.i = i; im.src = commons(list[i], im.dataset.w); return; }
      if (im.dataset.wiki && !im.dataset.tried) {
        im.dataset.tried = "1";
        wikiLead(im.dataset.wiki, im.dataset.w).then((u) => { if (u && im.isConnected) im.src = u; else failImg(im); });
        return;
      }
      failImg(im);
    }, true);
    document.addEventListener("load", (e) => {
      const im = e.target;
      if (im && im.tagName === "IMG" && im.dataset && im.dataset.f) { im.classList.add("ld"); const p = im.closest(".ph-img"); if (p) p.classList.add("is-ld"); }
    }, true);
    /* Images that finished loading before they were attached (cache, local files) never fire a usable load event. */
    const mark = (im) => { if (im.complete && im.naturalWidth) { im.classList.add("ld"); const p = im.closest(".ph-img"); if (p) p.classList.add("is-ld"); } };
    const sweep = (n) => { if (n.nodeType !== 1) return; if (n.tagName === "IMG" && n.dataset.f) mark(n); else n.querySelectorAll && n.querySelectorAll("img[data-f]").forEach(mark); };
    new MutationObserver((ms) => { ms.forEach((m) => m.addedNodes.forEach((n) => { sweep(n); setTimeout(() => sweep(n), 120); })); }).observe(document.body, { childList: true, subtree: true });
  }

  /* ---------- Small helpers ---------- */
  const heroOf = (d) => d.photos.hero;
  const fmtMin = (m) => { m = Math.round(m / 5) * 5; return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`; };
  const PH_ORDER = ["manila", "cebu", "iloilo", "palawan", "boracay", "siargao", "bohol", "leyte"];
  DATA.sort((x, y) => PH_ORDER.indexOf(x.id) - PH_ORDER.indexOf(y.id));
  const gateways = (d) => d.fly.airports.map((a) => a.code);
  function hint(d) {
    const O = AP(d.fly.origin), A = AP(d.fly.airports[0].code);
    return { from: O.city, dur: fmtMin(E.blockMinutes(O, A)) };
  }
  function busy(btn, fn) {
    if (btn.classList.contains("is-loading")) return;
    btn.classList.add("is-loading"); btn.setAttribute("aria-busy", "true");
    setTimeout(() => {
      try { fn(); } finally { setTimeout(() => { btn.classList.remove("is-loading"); btn.removeAttribute("aria-busy"); }, 150); }
    }, reduce() ? 0 : 220);
  }
  const split = (s) => { const i = s.indexOf(": "); return i > 0 && i < 14 ? [s.slice(0, i), s.slice(i + 2)] : ["", s]; };
  const flyBtn = (id, cls) => `<button type="button" class="btn pri ${cls || ""}" data-act="fly" data-id="${id}">${icon("plane")}<span>Fly here</span></button>`;

  /* ---------- Home section ---------- */
  function card(d, i) {
    const L = d.layout || {}, h = hint(d), span = L.span || 2;
    return `<article class="ph-card s${span}${L.feat ? " is-feat" : ""}" data-id="${d.id}" style="--tint:${d.tint};--i:${i}">
      <button type="button" class="ph-media" data-act="details" aria-label="${esc(d.name)}: open details">
        <span class="ph-img">${pimg(heroOf(d), L.feat ? 1600 : 1000, `${d.name}: ${heroOf(d).cap}`, { wiki: d.wiki, eager: i < 2 })}</span>
        <span class="ph-chip">${esc(d.area.split(" · ").pop())}</span><span class="ph-chip r mono">${esc(gateways(d)[0])}</span>
      </button>
      <div class="ph-body">
        <div class="ph-txt">
          <h3 class="ph-name">${esc(d.name)}</h3>
          <p class="ph-blurb">${esc(d.blurb)}</p>
          <ul class="ph-meta"><li>${icon("clock")}<span>≈ ${h.dur} from ${esc(h.from)}</span></li><li>${icon("cal")}<span>Best ${esc(d.best)}</span></li></ul>
        </div>
        <button type="button" class="ph-fly" data-act="fly" aria-label="Fly here: flight information for ${esc(d.name)}">${icon("plane")}<span>Fly here</span></button>
      </div>
    </article>`;
  }
  function mount(host) {
    if (!host || !DATA.length) return;
    wireImages();
    host.classList.add("ph-wrap");
    host.innerHTML = `<header class="ph-head"><div class="ph-head-t"><h2 class="display" id="h-local">Local Destinations <em>Philippines</em></h2><p>Eight islands and cities, from Luzon to Mindanao. Tap a place to see what makes it special, or fly there in a tap.</p></div></header>
      <div class="ph-grid">${DATA.map(card).join("")}</div>
      <p class="ph-foot">${icon("info")}<span>Hero photos are supplied by the site owner; other photos are from Wikimedia Commons, with file links in each destination’s Details. Flight times are estimates from airport coordinates, not schedules.</span></p>`;
    host.addEventListener("click", (e) => {
      const c = e.target.closest(".ph-card"); if (!c) return;
      const t = e.target.closest("[data-act]"), id = c.dataset.id;
      if (!t) { if (!e.target.closest("a,button")) openDetails(id, c.querySelector(".ph-media")); return; }
      if (t.dataset.act === "guide") return;
      e.preventDefault();
      if (t.dataset.act === "fly") busy(t, () => openFly(id)); else openDetails(id, t);
    });
    if (window.__phScroll) { window.__phScroll = false; requestAnimationFrame(() => host.scrollIntoView({ behavior: reduce() ? "auto" : "smooth", block: "start" })); }
  }

  /* ---------- Fly here drawer ---------- */
  const CARRIERS = [
    ["Philippine Airlines", "Flag carrier", "https://www.philippineairlines.com/"],
    ["Cebu Pacific", "Low-cost carrier", "https://www.cebupacificair.com/"],
    ["AirAsia Philippines", "Low-cost carrier", "https://www.airasia.com/"]
  ];
  const ORIGINS = ["MNL", "CEB", "CRK", "DVO"];
  const originsFor = (apCode) => ORIGINS.filter((o) => o !== apCode && E.distKm(AP(o), AP(apCode)) >= 120);

  function openFly(id) {
    const d = byId(id); if (!d) return;
    closeDetailsSoft();
    const st = { ap: d.fly.airports[0].code, from: d.fly.origin };
    const dr = App().openDrawer(`<div class="drawer-img ph-dimg" style="--tint:${d.tint}"><span class="ph-img">${pimg(heroOf(d), 960, heroOf(d).cap, { wiki: d.wiki, eager: true })}</span><h2>${esc(d.name)}</h2><button type="button" class="drawer-close" aria-label="Close">${icon("x")}</button></div><div class="drawer-b ph-flyb"></div>`, `Flights to ${d.name}`);
    const body = $(".ph-flyb", dr);
    const paint = () => {
      const opts = originsFor(st.ap); if (!opts.includes(st.from)) st.from = opts[0];
      const A = AP(st.ap), O = AP(st.from), a = d.fly.airports.find((x) => x.code === st.ap);
      const km = E.distKm(O, A), dur = fmtMin(E.blockMinutes(O, A)), sameTz = O.tz === A.tz;
      body.innerHTML = `<div><span class="eyebrow">Fly here</span><h3 class="ph-h3">Flying to ${esc(d.name)}</h3><p class="muted small">${esc(d.fly.note)}</p></div>
        ${d.fly.airports.length > 1 ? `<div class="ph-field"><span class="ph-lbl" id="phl-ap">Arrival airport</span><div class="ph-seg" role="radiogroup" aria-labelledby="phl-ap">${d.fly.airports.map((x) => `<button type="button" role="radio" aria-checked="${x.code === st.ap}" class="${x.code === st.ap ? "on" : ""}" data-ap="${x.code}"><b class="mono">${x.code}</b><span>${esc(AP(x.code).city)}</span></button>`).join("")}</div></div>` : ""}
        <div class="ph-field"><span class="ph-lbl" id="phl-from">Flying from</span><div class="ph-seg" role="radiogroup" aria-labelledby="phl-from">${opts.map((o) => `<button type="button" role="radio" aria-checked="${o === st.from}" class="${o === st.from ? "on" : ""}" data-from="${o}"><b class="mono">${o}</b><span>${esc(AP(o).city)}</span></button>`).join("")}</div></div>
        <div class="ph-route" aria-label="Route from ${esc(O.city)} to ${esc(A.city)}"><div><b class="mono">${O.code}</b><span>${esc(O.city)}</span></div><i aria-hidden="true">${icon("plane")}</i><div><b class="mono">${A.code}</b><span>${esc(A.city)}</span></div></div>
        <div class="info-grid ph-facts">
          <div><span>Distance</span><b>${Math.round(km).toLocaleString()} km</b></div>
          <div><span>Typical flight time</span><b>≈ ${dur}</b></div>
          <div><span>Time difference</span><b>${sameTz ? "None (same time zone)" : "Different time zones"}</b></div>
          <div><span>Local time there now</span><b>${E.fmtTime(Date.now(), A.tz)} · ${E.gmt(A.tz, Date.now())}</b></div>
        </div>
        <div class="ph-da"><div><span class="ph-lbl">Depart</span><b>${esc(O.name)} (${O.code})</b><p>${esc(O.city)}</p></div>
          <div><span class="ph-lbl">Arrive</span><b>${esc(A.name)} (${A.code}${A.icao ? ` · ${esc(A.icao)}` : ""})</b><p>${esc(a.role)}. ${esc(a.note)}</p></div></div>
        <p class="note">${icon("info")}<span>Flight time is an estimate from airport coordinates. Schedules, fares and seat availability change daily, so they are not listed here. Not every airport pair has a nonstop flight; Manila and Cebu are the main domestic hubs.</span></p>
        <div><span class="ph-lbl">Check live schedules with the airlines</span><ul class="ph-air">${CARRIERS.map((c) => `<li><a href="${c[2]}" target="_blank" rel="noopener noreferrer"><span><b>${c[0]}</b><small>${c[1]}</small></span>${ICON.ext}<span class="sr"> (opens the airline’s site in a new tab)</span></a></li>`).join("")}</ul>
          <p class="small muted">Airlines that commonly fly domestic routes. Whether one serves this exact route changes by season, so confirm on the airline’s site.</p></div>
        <div class="ph-cta"><button type="button" class="btn pri lg" data-go>${icon("search")}<span>Search flights ${O.code} → ${A.code}</span></button>
          <p class="small muted">Opens this site’s demo flight search. Schedules and fares there are simulated samples and nothing is booked for real.</p>
          <a class="btn ghost" href="#/local/${d.id}">${ICON.guide}<span>Read the ${esc(d.name)} travel guide</span></a></div>`;
    };
    dr.addEventListener("click", (e) => {
      const ap = e.target.closest("[data-ap]"), fr = e.target.closest("[data-from]"), go = e.target.closest("[data-go]");
      if (ap) { st.ap = ap.dataset.ap; paint(); const n = $(`[data-ap="${st.ap}"]`, dr); if (n) n.focus(); }
      else if (fr) { st.from = fr.dataset.from; paint(); const n = $(`[data-from="${st.from}"]`, dr); if (n) n.focus(); }
      else if (go) busy(go, () => { const app = App(), q = Object.assign({}, app.S.q, { from: st.from, to: st.ap }); app.S.q = q; app.save(); app.closeDrawer(); closeDetails(true); app.go(app.searchHash(q)); });
    });
    paint();
  }

  /* ---------- Details modal ---------- */
  let modal = null, modalBg = null, modalReturn = null;
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MLBL = { p: "Best time", g: "Good", s: "Mixed weather", w: "Wet or typhoon risk" };
  const credit = (d) => [heroOf(d)].concat(d.photos.gallery).map((p) => ({ f: p.files[0], cap: p.cap })).filter((x) => filePage(x.f))
    .map((x) => `<a href="${filePage(x.f)}" target="_blank" rel="noopener noreferrer">${esc(x.cap)}</a>`).join(" · ");
  function detailsHTML(d, i) {
    const prev = DATA[(i + DATA.length - 1) % DATA.length], next = DATA[(i + 1) % DATA.length];
    return `<button type="button" class="ph-x" aria-label="Close details">${icon("x")}</button>
      <header class="ph-m-hero" style="--tint:${d.tint}"><span class="ph-img">${pimg(heroOf(d), 1600, `${d.name}: ${heroOf(d).cap}`, { wiki: d.wiki, eager: true })}</span>
        <div class="ph-m-title"><span class="ph-chip">${esc(d.area)}</span><h2 id="phm-t">${esc(d.name)}</h2><p>${esc(d.scene)}</p></div></header>
      <div class="ph-m-body">
        <div class="ph-facts4"><div><span>Best time</span><b>${esc(d.best)}</b></div><div><span>Suggested stay</span><b>${esc(d.stay)}</b></div><div><span>Fly into</span><b class="mono">${gateways(d).join(" · ")}</b></div><div><span>Region</span><b>${esc(d.area.split(" · ").pop())}</b></div></div>
        <section class="ph-ms"><h3>Overview</h3><p class="ph-lead">${esc(d.overview)}</p></section>
        <section class="ph-ms"><h3>Famous attractions</h3><ol class="ph-attr">${d.attractions.map((a, k) => `<li><span class="ph-num">${k + 1}</span><div><b>${esc(a[0])}</b><p>${esc(a[1])}</p></div></li>`).join("")}</ol></section>
        <div class="ph-two"><section class="ph-ms"><h3>Must-visit places</h3><ul class="ph-pins">${d.mustVisit.map((x) => `<li>${icon("pin")}<span>${esc(x)}</span></li>`).join("")}</ul></section>
          <section class="ph-ms"><h3>Popular activities</h3><ul class="ph-chips">${d.activities.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section></div>
        <section class="ph-ms"><h3>Best time to visit</h3><ul class="ph-months" aria-label="Month by month">${d.months.split("").map((c, k) => `<li class="m-${c}"><i></i><b>${MON[k]}</b><span class="sr">${MLBL[c]}</span></li>`).join("")}</ul>
          <ul class="ph-legend">${["p", "g", "s", "w"].map((c) => `<li class="m-${c}"><i></i>${MLBL[c]}</li>`).join("")}</ul><p class="small muted">${esc(d.bestNote)} A general climate guide, not a forecast.</p></section>
        <section class="ph-ms"><h3>Local highlights</h3><ul class="ph-hl">${d.highlights.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>
        <section class="ph-ms"><h3>Gallery</h3><div class="ph-gal">${d.photos.gallery.map((g) => `<figure><span class="ph-img">${pimg(g, 1000, g.cap)}</span><figcaption>${esc(g.cap)}</figcaption></figure>`).join("")}</div>
          <p class="ph-credit">Photos from Wikimedia Commons: ${credit(d)}</p></section>
      </div>
      <footer class="ph-m-foot"><div class="ph-m-act">${flyBtn(d.id, "lg")}<a class="btn lg ph-b2" href="#/local/${d.id}">${ICON.guide}<span>Travel guide</span></a></div>
        <div class="ph-m-nav"><button type="button" class="btn ghost sm" data-step="${prev.id}" aria-label="Previous destination: ${esc(prev.name)}">${ICON.back}<span>${esc(prev.name)}</span></button><button type="button" class="btn ghost sm" data-step="${next.id}" aria-label="Next destination: ${esc(next.name)}"><span>${esc(next.name)}</span>${ICON.arrow}</button></div></footer>`;
  }
  function openDetails(id, trigger) {
    const d = byId(id), i = DATA.indexOf(d); if (!d) return;
    const stepping = !!modal;
    if (!stepping) modalReturn = trigger || document.activeElement;
    closeDetailsSoft();
    modalBg = document.createElement("div"); modalBg.className = "ph-modal-bg";
    modal = document.createElement("div"); modal.className = "ph-modal"; modal.setAttribute("role", "dialog"); modal.setAttribute("aria-modal", "true"); modal.setAttribute("aria-labelledby", "phm-t");
    modal.innerHTML = detailsHTML(d, i);
    document.body.append(modalBg, modal);
    document.documentElement.classList.add("ph-lock");
    modalBg.addEventListener("click", () => closeDetails());
    modal.addEventListener("click", (e) => {
      if (e.target.closest(".ph-x")) { closeDetails(); return; }
      const s = e.target.closest("[data-step]"); if (s) { openDetails(s.dataset.step); return; }
      const f = e.target.closest('[data-act="fly"]'); if (f) { e.preventDefault(); busy(f, () => openFly(f.dataset.id)); return; }
      if (e.target.closest('a[href^="#/local/"]')) closeDetails(true);
    });
    modal.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.stopPropagation(); closeDetails(); return; }
      if (e.key !== "Tab") return;
      const f = $$("button:not([disabled]), a[href]", modal); if (!f.length) return;
      const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    });
    modal.scrollTop = 0;
    $(".ph-x", modal).focus({ preventScroll: true });
  }
  function closeDetailsSoft() {
    if (modal) { modal.remove(); modal = null; }
    if (modalBg) { modalBg.remove(); modalBg = null; }
  }
  function closeDetails(skipFocus) {
    if (!modal) return;
    closeDetailsSoft();
    document.documentElement.classList.remove("ph-lock");
    const r = modalReturn; modalReturn = null;
    if (!skipFocus && r && r.isConnected && r.focus) r.focus({ preventScroll: true });
  }
  window.addEventListener("hashchange", () => closeDetails(true));

  /* ---------- Travel guide page (#/local/<id>) ---------- */
  const SECTIONS = [["phg-itin", "Itinerary"], ["phg-places", "Places"], ["phg-go", "Getting there & around"], ["phg-cost", "Costs"], ["phg-stay", "Where to stay"], ["phg-food", "Food"], ["phg-remind", "Reminders"]];
  function guide(r, main) {
    const d = byId(r.parts[1]);
    if (!d) { App().go("#/"); return; }
    closeDetails(true); wireImages();
    App().title(`${d.name} travel guide`);
    const g = d.guide, h = hint(d), others = DATA.filter((x) => x.id !== d.id);
    const sec = (id, eyebrow, title, intro, inner) => `<section class="sec reveal" id="${id}"><div class="sec-head"><div><span class="eyebrow">${eyebrow}</span><h2 class="display">${title}</h2>${intro ? `<p>${intro}</p>` : ""}</div></div>${inner}</section>`;
    main.innerHTML = `<article class="phg" aria-labelledby="phg-h1">
      <header class="phg-hero" style="--tint:${d.tint}"><span class="ph-img">${pimg(heroOf(d), 1800, `${d.name}: ${heroOf(d).cap}`, { wiki: d.wiki, eager: true })}</span>
        <div class="wrap phg-hero-in"><a class="phg-back" href="#/" data-back>${ICON.back}<span>Local destinations</span></a>
          <div><span class="ph-chip">${esc(d.area)} · Travel guide</span><h1 id="phg-h1">${esc(d.name)}</h1><p class="phg-tag">${esc(g.tagline)}</p></div></div></header>
      <div class="wrap phg-bar"><div class="phg-facts"><span><b>Best time</b>${esc(d.best)}</span><span><b>Suggested stay</b>${esc(d.stay)}</span><span><b>Fly into</b><i class="mono">${gateways(d).join(" · ")}</i></span><span><b>Flight from ${esc(h.from)}</b>≈ ${h.dur}</span></div>
        <div class="phg-cta">${flyBtn(d.id, "lg")}<button type="button" class="btn lg ph-b2" data-act="details" data-id="${d.id}">${icon("info")}<span>Details</span></button></div></div>
      <nav class="phg-nav" aria-label="Guide sections"><div class="wrap">${SECTIONS.map((s, i) => `<button type="button" data-s="${s[0]}"${i ? "" : ' class="on"'}>${s[1]}</button>`).join("")}</div></nav>
      <div class="wrap">
        ${sec("phg-itin", "Suggested itinerary", `${g.itinerary.length} days in <em>${esc(d.name)}</em>`, "A relaxed plan you can copy or trim. Swap days around to match the weather and your flights.", `<div class="phg-days">${g.itinerary.map((day) => `<div class="phg-day"><h3>${esc(day.t)}</h3><ul>${day.s.map((s) => { const p = split(s); return `<li><b>${esc(p[0])}</b><span>${esc(p[1])}</span></li>`; }).join("")}</ul></div>`).join("")}</div>`)}
        ${sec("phg-places", "Where to go", `Recommended <em>places</em>`, "Stops worth the detour, from heritage sites to day trips.", `<div class="phg-cards">${g.places.map((p) => `<div class="phg-c"><span class="tag brand">${esc(p[0])}</span><h3>${esc(p[1])}</h3><p>${esc(p[2])}</p></div>`).join("")}</div>`)}
        ${sec("phg-go", "Transport", `Getting there &amp; <em>around</em>`, "Where to fly into, then how people actually move once they land.", `<div class="phg-air">${d.fly.airports.map((a) => { const A = AP(a.code); return `<div class="phg-ap"><span class="mono">${a.code}</span><div><b>${esc(A.name)}</b><small>${esc(a.role)}</small><p>${esc(a.note)}</p></div></div>`; }).join("")}</div>
          <p class="note">${icon("info")}<span>${esc(d.fly.note)}</span></p>
          <div class="phg-cards two">${g.transport.map((t) => `<div class="phg-c"><h3>${esc(t[0])}</h3><p>${esc(t[1])}</p></div>`).join("")}</div>
          <div class="phg-tips"><h3>Local travel tips</h3><ul>${g.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>`)}
        ${sec("phg-cost", "Budget", `Estimated <em>costs</em>`, "", `<p class="note warn-note">${icon("info")}<span><b>Estimates only.</b> Rough amounts in Philippine pesos, per person unless noted. Prices change with the season, the operator and group size, so confirm before you book.</span></p>
          <div class="phg-budget" role="table" aria-label="Estimated costs"><div role="row" class="phg-hd"><span role="columnheader">Item</span><span role="columnheader">Amount <em class="tag warn">Estimate</em></span></div>${g.budget.map((b) => `<div role="row"><span role="cell">${esc(b[0])}</span><b role="cell">${esc(b[1])}</b></div>`).join("")}</div>`)}
        ${sec("phg-stay", "Accommodation", `Where to <em>stay</em>`, "", `<div class="phg-cards">${g.stayAreas.map((s) => `<div class="phg-c"><h3>${esc(s[0])}</h3><p>${esc(s[1])}</p></div>`).join("")}</div>`)}
        ${sec("phg-food", "Dining", `What to <em>eat</em>`, "", `<ul class="phg-food">${g.food.map((f) => `<li><b>${esc(f[0])}</b><span>${esc(f[1])}</span></li>`).join("")}</ul>`)}
        ${sec("phg-remind", "Before you go", `Essential <em>reminders</em>`, "Tick them off as you prepare.", `<ul class="phg-check">${g.reminders.map((t, i) => `<li><label><input type="checkbox" data-k="${i}"><span>${esc(t)}</span></label></li>`).join("")}</ul>`)}
        <section class="sec reveal"><div class="sec-head"><div><span class="eyebrow">Keep exploring</span><h2 class="display">More <em>guides</em></h2></div></div>
          <div class="phg-more">${others.map((o) => `<a href="#/local/${o.id}" style="--tint:${o.tint}"><span class="ph-img">${pimg(heroOf(o), 500, `${o.name}: ${heroOf(o).cap}`, { wiki: o.wiki })}</span><span><b>${esc(o.name)}</b><i>${esc(o.tag)}</i></span></a>`).join("")}</div></section>
        <p class="ph-credit phg-credit">Photos from Wikimedia Commons: ${credit(d)}. Guide content is general advice; check official sources for rules, opening hours and prices before you travel.</p>
      </div></article>`;

    // actions
    main.addEventListener("click", function onGuide(e) {
      if (!main.contains($("#phg-h1"))) { main.removeEventListener("click", onGuide); return; }
      const back = e.target.closest("[data-back]"); if (back) { window.__phScroll = true; return; }
      const t = e.target.closest("[data-act]"); if (!t) return;
      e.preventDefault();
      if (t.dataset.act === "fly") busy(t, () => openFly(t.dataset.id)); else if (t.dataset.act === "details") openDetails(t.dataset.id, t);
    });
    // section nav
    const nav = $(".phg-nav", main), btns = $$("button", nav);
    nav.addEventListener("click", (e) => {
      const b = e.target.closest("[data-s]"); if (!b) return;
      const el = document.getElementById(b.dataset.s); if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY - (nav.offsetHeight + 64 + 12);
      window.scrollTo({ top, behavior: reduce() ? "auto" : "smooth" });
    });
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) { btns.forEach((b) => { const on = b.dataset.s === en.target.id; b.classList.toggle("on", on); if (on) b.scrollIntoView({ inline: "center", block: "nearest" }); }); } }), { rootMargin: "-30% 0px -60% 0px" });
      SECTIONS.forEach((s) => { const el = document.getElementById(s[0]); if (el) io.observe(el); });
    }
    // reminders checklist (remembered for this tab only)
    const key = `lakbay.ph.check.${d.id}`; let saved = [];
    try { saved = JSON.parse(sessionStorage.getItem(key) || "[]"); } catch (e) {}
    $$(".phg-check input", main).forEach((cb) => {
      cb.checked = saved.includes(cb.dataset.k);
      cb.addEventListener("change", () => {
        saved = $$(".phg-check input", main).filter((x) => x.checked).map((x) => x.dataset.k);
        try { sessionStorage.setItem(key, JSON.stringify(saved)); } catch (e) {}
      });
    });
  }

  window.PHLocal = { mount, guide, openFly, openDetails };
})();
