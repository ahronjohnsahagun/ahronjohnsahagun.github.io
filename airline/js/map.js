/* Interactive world map (SVG, equirectangular, dotted).
   - The land is a dot grid (js/data/landdots.js, built from Natural Earth), so it needs no network and works from file://.
   - One red pin per country in the flight dataset (every country that has at least one airport). Pins that would
     overlap are merged into numbered cluster pins that split as you zoom.
   - Any airport can be the origin (or none). With an origin set, pins show whether the country is reachable nonstop,
     using the same canFly() rules as the search engine.
   - The world repeats left/right so the map pans endlessly east–west and Pacific routes stay continuous.
   - mode "route" is the compact version used on the booking confirmation page. */
(function () {
  "use strict";
  const E = window.Engine, UI = window.UI, esc = UI.esc;
  const W = 1000, K_MAX = 16, rad = Math.PI / 180;
  const LD = window.LAND_DOTS || null;
  const LAT_TOP = LD ? LD.lat0 : 84, LAT_BOT = LD ? LD.lat0 - LD.rows.length * LD.step : -58.5;
  const px = (lon) => ((lon + 180) / 360) * W;
  const py = (lat) => ((90 - lat) / 180) * (W / 2);
  const Y0 = py(LAT_TOP), H = py(LAT_BOT) - Y0;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fold = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const FLAG = (cc) => `https://cdn.jsdelivr.net/npm/flag-icons@7.2.3/flags/1x1/${cc.toLowerCase()}.svg`;
  const REDUCED = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  // pin: tip at (0,0), head circle centre (0,-24) radius 13
  const PIN = "M0 0C-2.5-6.5-13-13-13-24a13 13 0 0 1 26 0C13-13 2.5-6.5 0 0z";
  const PLANE = "M8 0L1.5-1.6L-2-8H-4.2L-3.2-1.7L-6.8-1.4L-8-3.4H-9.4L-8.6 0L-9.4 3.4H-8L-6.8 1.4L-3.2 1.7L-4.2 8H-2L1.5 1.6Z";
  const POPULAR = ["MNL", "CEB", "SIN", "HKG", "ICN", "HND", "BKK", "DXB", "DOH", "IST", "LHR", "CDG", "FRA", "AMS", "JFK", "LAX", "YYZ", "SYD", "GRU", "JNB", "DEL"];

  /* ---------- Land dots ---------- */
  let dotsD = null;
  function dots() {
    if (dotsD !== null) return dotsD;
    if (!LD) return (dotsD = "");
    const cell = W / LD.cols; let d = "";
    LD.rows.forEach((runs, r) => {
      const y = py(LD.lat0 - (r + 0.5) * LD.step).toFixed(1); let c = 0, land = false;
      runs.forEach((n) => { if (land) for (let i = 0; i < n; i++) d += `M${((c + i + 0.5) * cell).toFixed(1)} ${y}h0`; c += n; land = !land; });
    });
    return (dotsD = d);
  }

  /* ---------- Great circle with continuous (unwrapped) longitudes ---------- */
  function gc(a, b, n = 64) {
    const [l1, p1, l2, p2] = [a.lon * rad, a.lat * rad, b.lon * rad, b.lat * rad];
    const d = 2 * Math.asin(Math.sqrt(Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2));
    const out = []; let prev = null, off = 0;
    for (let i = 0; i <= n; i++) {
      const f = i / n; let lon, lat;
      if (d < 1e-6) { lon = a.lon; lat = a.lat; } else {
        const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
        const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
        const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
        const z = A * Math.sin(p1) + B * Math.sin(p2);
        lat = Math.atan2(z, Math.sqrt(x * x + y * y)) / rad; lon = Math.atan2(y, x) / rad;
      }
      if (prev != null) { const dl = lon + off - prev; if (dl > 180) off -= 360; else if (dl < -180) off += 360; }
      prev = lon + off; out.push([prev, lat]);
    }
    return out;
  }
  const unwrap = (ref, lon) => { let l = lon; while (l - ref > 180) l -= 360; while (l - ref < -180) l += 360; return l; };
  const pathOf = (pts) => "M" + pts.map((p) => `${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`).join("L");
  const wrapDx = (dx) => (dx > W / 2 ? dx - W : dx < -W / 2 ? dx + W : dx);
  const copies = (s) => [-W, 0, W].map((o) => `<g transform="translate(${o} 0)">${s}</g>`).join("");

  /* ---------- Countries that appear in the flight data ---------- */
  const COUNTRIES = (() => {
    const m = new Map();
    E.AIRPORTS.forEach((a) => { let c = m.get(a.cc); if (!c) m.set(a.cc, (c = { cc: a.cc, name: a.country, apts: [] })); c.apts.push(a); });
    const out = [...m.values()];
    out.forEach((c) => {
      c.apts.sort((a, b) => a.tier - b.tier);
      c.main = c.apts[0]; c.x = px(c.main.lon); c.y = py(c.main.lat);
      c.airlines = E.AIRLINES.filter((a) => a.cc === c.cc);
      c.key = fold(c.name + " " + c.cc);
    });
    return out;
  })();
  const BY_CC = Object.fromEntries(COUNTRIES.map((c) => [c.cc, c]));

  /* Nonstop reachability from an origin, per country (same rules the search engine uses) */
  const reachCache = new Map();
  function reach(code) {
    if (reachCache.has(code)) return reachCache.get(code);
    const O = E.AP[code], m = new Map(), ys = E.AIRLINES.filter((a) => a.cabins.includes("Y"));
    E.AIRPORTS.forEach((A) => {
      if (A.code === code) return;
      let n = 0; for (const al of ys) if (E.canFly(al, O, A, "Y")) n++;
      if (!n) return;
      let c = m.get(A.cc); if (!c) m.set(A.cc, (c = { A, n, ports: new Map() }));
      c.ports.set(A.code, n); if (n > c.n) { c.A = A; c.n = n; }
    });
    reachCache.set(code, m); return m;
  }

  /* ---------- Map instance ----------
     opts: {mode:"explore"|"route", origin?, featured:[{code,label,dest}], segs (route), onSearch(from,to,destId), onFlyTo(to), onView(destId)} */
  function create(host, opts) {
    const route = opts.mode === "route";
    const id = "m" + Math.random().toString(36).slice(2, 7);
    let origin = !route && opts.origin && E.AP[opts.origin] ? opts.origin : null;
    let sel = null, selAp = null, expanded = false, items = [], builtKey = "", fresh = true, box = { w: 1000, h: 400 };
    const featBy = {};
    (opts.featured || []).forEach((f) => { const A = E.AP[f.code]; if (A) featBy[A.cc] = f; });

    host.innerHTML = `<div class="map-card${route ? " route" : ""}">
      ${route ? "" : `<div class="map-tools">
        <div class="m-from"><button type="button" class="m-from-btn" aria-haspopup="listbox" aria-expanded="false">${UI.icon("pin")}<span class="lbl">Flying from</span><b class="m-from-val">Anywhere</b><svg class="m-caret" width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>
          <div class="m-pop m-from-pop" hidden><input type="search" class="m-from-in" placeholder="Search airport, city or country" aria-label="Search origin airport" autocomplete="off"><ul class="m-list" role="listbox" aria-label="Origin airports"></ul></div></div>
        <div class="m-find">${UI.icon("search")}<input type="search" class="m-find-in" placeholder="Find a country or city" aria-label="Find a country or city" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="${id}fl"><ul class="m-pop m-find-pop m-list" id="${id}fl" hidden role="listbox"></ul></div>
        <div class="m-stats" aria-live="polite"></div></div>`}
      <div class="map-view">
        <div class="map-stage">
          <svg class="map-svg" role="${route ? "img" : "application"}" aria-label="${route ? "Map of the selected route" : "Dotted world map with a pin for every country in the flight data"}">
            <defs>
              <linearGradient id="${id}gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6a6a"/><stop offset="1" stop-color="#d11f2e"/></linearGradient>
              <linearGradient id="${id}gm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b6c1d6"/><stop offset="1" stop-color="#7d8aa5"/></linearGradient>
              <linearGradient id="${id}go" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a4f8f"/><stop offset="1" stop-color="#0b1b33"/></linearGradient>
              <g id="${id}pin"><path d="${PIN}"/><ellipse cx="-5" cy="-31" rx="4.2" ry="2.5" transform="rotate(-28 -5 -31)" fill="#fff" opacity=".3"/></g>
              <clipPath id="${id}clip"><circle cx="0" cy="-24" r="7.7"/></clipPath>
              <path id="${id}dots" class="dots" d="${dots()}" fill="none" style="stroke:var(--dot);stroke-width:2.3;stroke-linecap:round"/>
            </defs>
            <use href="#${id}dots" x="-${W}"/><use href="#${id}dots"/><use href="#${id}dots" x="${W}"/>
            <g class="lyr-arcs"></g><g class="lyr-pins"></g>
          </svg>
          ${route ? "" : `<div class="map-legend" aria-hidden="true"></div>`}
          <div class="map-zoom"><button type="button" data-z="1.6" aria-label="Zoom in">+</button><button type="button" data-z="0.625" aria-label="Zoom out">−</button>${route ? "" : `<button type="button" data-z="reset" aria-label="Reset view" class="m-reset">${UI.icon("globe")}</button>`}</div>
          ${route ? "" : `<div class="map-hint" aria-hidden="true">Drag to pan · pinch, double-click or Ctrl + scroll to zoom</div>`}
        </div>
        <div class="map-info-host"></div>
      </div>
      <div class="spot-host"></div>
      <p class="map-note">${route ? "Route shown as great-circle paths between airports · simulated, not an actual flight track" : "One pin per country in the flight data · nonstop status uses the demo's route rules · routes are illustrative great-circle paths · fares are sample data"} · Land outline © Natural Earth</p>
    </div>`;

    const $ = (s) => host.querySelector(s);
    const card = $(".map-card"), stage = $(".map-stage"), svg = $(".map-svg"), arcsG = $(".lyr-arcs"), pinsG = $(".lyr-pins");
    const info = $(".map-info-host"), spotHost = $(".spot-host");
    if ("IntersectionObserver" in window) new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { card.classList.add("in"); o.disconnect(); } }, { threshold: 0.2 }).observe(card); else card.classList.add("in");

    /* ----- view: centre (cx, cy) in map units, zoom k ----- */
    let cx = px(12), cy = Y0 + H / 2, k = 1, pinRefs = [], planeRefs = [], aptRefs = [], anim = 0;
    const aptG = document.createElementNS("http://www.w3.org/2000/svg", "g");
    aptG.setAttribute("class", "lyr-apts");
    pinsG.parentNode.insertBefore(aptG, pinsG);
    const kMin = () => Math.max(1, (W * box.h) / box.w / H);
    const upp = () => W / k / box.w;                       // map units per screen pixel
    const pinPx = () => (box.w < 560 ? 30 : 36);
    const pinScale = () => (pinPx() * upp()) / 37;

    function measure() { const r = svg.getBoundingClientRect(); if (r.width > 0 && r.height > 0) box = { w: r.width, h: r.height }; }
    function setView(light) {
      k = clamp(k, kMin(), K_MAX);
      const vw = W / k, vh = (vw * box.h) / box.w;
      cy = vh >= H ? Y0 + H / 2 : clamp(cy, Y0 + vh / 2, Y0 + H - vh / 2);
      cx = ((cx % W) + W) % W;
      svg.setAttribute("viewBox", `${(cx - vw / 2).toFixed(2)} ${(cy - vh / 2).toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`);
      svg.classList.toggle("labels", k >= 2.6 || route);
      rescale();
      if (!route) {
        const key = Math.round(Math.log2(k) * 3) + ":" + Math.round(box.w);
        if (key !== builtKey) build();
      }
    }
    function rescale() {
      const s = pinScale(), u = upp();
      for (const p of pinRefs) p.el.setAttribute("transform", `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) scale(${(s * p.m).toFixed(4)})`);
      for (const p of planeRefs) p.setAttribute("transform", `scale(${(u * 1.15).toFixed(4)})`);
      for (const a of aptRefs) a.el.setAttribute("transform", `translate(${a.x} ${a.y}) scale(${u.toFixed(4)})`);
    }
    const stopAnim = () => { if (anim) { cancelAnimationFrame(anim); anim = 0; } };
    function animateTo(t, ms = 700) {
      stopAnim();
      const f = { cx, cy, k }, tk = clamp(t.k, kMin(), K_MAX);
      const tcx = f.cx + wrapDx((((t.cx - f.cx) % W) + W) % W);
      const tcy = t.cy;
      if (REDUCED() || ms <= 0) { cx = tcx; cy = tcy; k = tk; setView(); return; }
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - t0) / ms), e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        k = Math.exp(Math.log(f.k) + (Math.log(tk) - Math.log(f.k)) * e);
        cx = f.cx + (tcx - f.cx) * e; cy = f.cy + (tcy - f.cy) * e;
        setView();
        anim = p < 1 ? requestAnimationFrame(step) : 0;
      };
      anim = requestAnimationFrame(step);
    }
    const unitsAt = (clientX, clientY) => {
      const r = svg.getBoundingClientRect(), vw = W / k, vh = (vw * box.h) / box.w;
      return { x: cx - vw / 2 + ((clientX - r.left) / r.width) * vw, y: cy - vh / 2 + ((clientY - r.top) / r.height) * vh };
    };
    function zoomAt(ratio, clientX, clientY, animate) {
      const r = svg.getBoundingClientRect();
      if (clientX == null) { clientX = r.left + r.width / 2; clientY = r.top + r.height / 2; }
      const a = unitsAt(clientX, clientY), nk = clamp(k * ratio, kMin(), K_MAX), vw = W / nk, vh = (vw * box.h) / box.w;
      const ncx = a.x - ((clientX - r.left) / r.width - 0.5) * vw, ncy = a.y - ((clientY - r.top) / r.height - 0.5) * vh;
      if (animate) animateTo({ cx: ncx, cy: ncy, k: nk }, 380); else { stopAnim(); k = nk; cx = ncx; cy = ncy; setView(); }
    }
    const homeView = () => animateTo({ cx: px(12), cy: Y0 + H / 2, k: 1 }, 700);

    /* ----- pins ----- */
    function pinHTML(it, i) {
      const n = it.members.length, C = it.members[0];
      const grad = it.cls === "m" ? "gm" : it.cls === "o" ? "go" : "gr";
      const cls = `pin ${it.cls}${it.sel ? " sel" : ""}${it.fresh ? " fresh" : ""}${it.kind === "k" ? " cluster" : ""}`;
      let aria, face;
      if (it.kind === "k") { aria = `${n} countries, zoom in`; face = `<text class="pin-n" x="0" y="-20.2">${n}</text>`; }
      else if (it.kind === "o") { aria = `Origin ${it.label}`; face = `<path d="${PLANE}" transform="translate(0 -24) rotate(-90) scale(.62)" fill="#0b1b33"/>`; }
      else { aria = `${C.name}${it.cls === "m" ? ", connecting flights only" : ""}`; face = `<text class="pin-c" x="0" y="-21.8">${C.cc}</text><image href="${FLAG(C.cc)}" x="-7.7" y="-31.7" width="15.4" height="15.4" clip-path="url(#${id}clip)" preserveAspectRatio="xMidYMid slice" onerror="this.remove()"/><circle cx="0" cy="-24" r="7.7" fill="none" stroke="rgba(0,0,0,.14)" stroke-width=".7"/>`; }
      return `<g class="${cls}" data-i="${i}" role="button" tabindex="-1" aria-label="${esc(aria)}"><g class="pin-in" style="--i:${Math.min(i, 60)}">
        ${it.sel ? `<ellipse class="pin-pulse" cx="0" cy="0" rx="8" ry="3"/>` : ""}<ellipse class="pin-sh" cx="0" cy="0" rx="7.5" ry="2.6"/>
        <use href="#${id}pin" fill="url(#${id}${grad})"/><circle class="pin-w" cx="0" cy="-24" r="8.6"/>${face}
        ${it.feat ? `<circle class="pin-f" cx="11.5" cy="-34" r="4.3"/>` : ""}
        <text class="pin-l" x="17" y="-19.5">${esc(it.label)}</text></g></g>`;
    }
    const dotHTML = (it, i) => `<g class="pin stop${it.kind === "d" ? " dest" : ""}" data-i="${i}"><circle class="stop-c" cx="0" cy="0" r="6"/><text class="pin-l code" x="10" y="3.6">${esc(it.label)}</text></g>`;

    function paint(list, mult) {
      items = list;
      const html = list.map((it, i) => (it.kind === "s" ? dotHTML(it, i) : pinHTML(it, i))).join("");
      pinsG.innerHTML = copies(html);
      pinRefs = [];
      pinsG.querySelectorAll(".pin").forEach((el) => {
        const it = items[+el.dataset.i], m = it.kind === "o" ? 1.12 : it.kind === "k" ? 1.06 : it.kind === "s" ? 1.05 : 1;
        pinRefs.push({ el, x: it.x, y: it.y, m: m * (mult || 1) });
      });
      rescale();
    }

    function cluster(list, r) {
      const used = new Set(), out = [];
      for (const it of list) {
        if (used.has(it)) continue; used.add(it);
        const mem = [it];
        for (const o of list) {
          if (used.has(o)) continue;
          const dx = wrapDx(o.x - it.x), dy = o.y - it.y;
          if (dx * dx + dy * dy <= r * r) { used.add(o); mem.push(o); }
        }
        if (mem.length === 1) { out.push({ members: [it.c], x: it.x, y: it.y }); continue; }
        let sx = 0, sy = 0; mem.forEach((m) => { sx += wrapDx(m.x - it.x); sy += m.y; });
        out.push({ members: mem.map((m) => m.c), x: (((it.x + sx / mem.length) % W) + W) % W, y: sy / mem.length });
      }
      return out;
    }

    function build() {
      measure();
      const u = upp(), R = origin ? reach(origin) : null, O = origin ? E.AP[origin] : null;
      builtKey = Math.round(Math.log2(k) * 3) + ":" + Math.round(box.w);
      const prio = COUNTRIES.filter((c) => (!O || c.cc !== O.cc) && c.cc !== sel)
        .map((c) => ({ c, x: c.x, y: c.y, p: (featBy[c.cc] ? 0 : 1) * 10 + c.main.tier * 2 - Math.min(c.apts.length, 9) / 10 }))
        .sort((a, b) => a.p - b.p);
      const out = cluster(prio, 26 * u).map((cl) => {
        const single = cl.members.length === 1, c0 = cl.members[0];
        const nonstop = !R || cl.members.some((c) => R.has(c.cc));
        return { kind: single ? "c" : "k", members: cl.members, x: cl.x, y: cl.y, cls: nonstop ? "r" : "m", label: single ? c0.name : `${cl.members.length} countries`, feat: single && !!featBy[c0.cc] };
      });
      out.sort((a, b) => a.y - b.y);
      if (sel && BY_CC[sel] && (!O || O.cc !== sel)) { const c = BY_CC[sel]; out.push({ kind: "c", members: [c], x: c.x, y: c.y, cls: !R || R.has(sel) ? "r" : "m", label: c.name, feat: !!featBy[sel], sel: true }); }
      if (O) out.push({ kind: "o", members: [BY_CC[O.cc]], x: px(O.lon), y: py(O.lat), cls: "o", label: `${O.city} (${O.code})`, sel: sel === O.cc });
      if (fresh) { out.forEach((it) => { it.fresh = true; }); fresh = false; }
      paint(out);
      // airports of the selected country as small markers
      if (sel && BY_CC[sel]) {
        aptG.innerHTML = copies(BY_CC[sel].apts.map((a) => `<g class="apt-m${a.code === selAp ? " on" : ""}" data-ap="${a.code}"><circle r="3.4"/><text x="5" y="3">${a.code}</text></g>`).join(""));
        aptRefs = [...aptG.querySelectorAll(".apt-m")].map((el) => { const a = E.AP[el.dataset.ap]; return { el, x: px(a.lon).toFixed(1), y: py(a.lat).toFixed(1) }; });
      } else { aptG.innerHTML = ""; aptRefs = []; }
      rescale();
    }

    /* ----- arcs ----- */
    function drawArcs() {
      planeRefs = [];
      if (route || !origin) { arcsG.innerHTML = ""; return; }
      const O = E.AP[origin]; let s = "";
      (opts.featured || []).forEach((f) => { const D = E.AP[f.code]; if (D && D.cc !== O.cc) s += `<path class="arc faint" d="${pathOf(gc(O, D))}"/>`; });
      if (selAp && selAp !== origin) {
        const D = E.AP[selAp], pts = gc(O, D, 80), d = pathOf(pts), dur = clamp(Math.round(E.distKm(O, D) / 1800 * 10) / 10, 2.6, 7);
        s += `<path class="arc sel" d="${d}"/>`;
        if (!REDUCED()) s += `<g class="plane"><animateMotion dur="${dur}s" repeatCount="indefinite" rotate="auto" path="${d}"/><path class="plane-i" d="${PLANE}"/></g>`;
      }
      arcsG.innerHTML = copies(s);
      planeRefs = [...arcsG.querySelectorAll(".plane-i")];
      rescale();
    }

    /* ----- explore mode: info card ----- */
    function fareLine(O, D) {
      const date = E.addDays(E.todayKey(), 30), fare = E.lowestFare(O.code, D.code, date, "Y");
      return fare ? `Sample economy fares from <b>${UI.money(fare)}</b> one way in ${UI.fmtLong(date).replace(/ \d{4}$/, "")}` : "No sample flights on this pair.";
    }
    function showInfo() {
      if (!sel) { info.innerHTML = ""; spotHost.innerHTML = ""; return; }
      const C = BY_CC[sel], O = origin ? E.AP[origin] : null, D = E.AP[selAp], feat = featBy[sel];
      const R = O ? reach(origin).get(sel) : null, here = O && O.cc === sel;
      const nStop = R && R.ports.get(selAp), cnt = C.apts.length;
      const lim = expanded ? 99 : 6;
      const chips = C.apts.slice(0, lim).map((a) => `<button type="button" class="chip-ap${a.code === selAp ? " on" : ""}${R && R.ports.has(a.code) ? " ns" : ""}" data-ap="${a.code}" title="${esc(a.name)}${R && R.ports.has(a.code) ? " · nonstop from " + O.code : ""}"><b>${a.code}</b> ${esc(a.city)}</button>`).join("")
        + (cnt > lim ? `<button type="button" class="chip-ap more" data-more="1">+${cnt - lim} more</button>` : "");
      const logos = window.Docs && window.Docs.logoHTML ? C.airlines.slice(0, 5).map((a) => window.Docs.logoHTML(a.code, "sm")).join("") : "";
      let status = "";
      if (here) status = `<span class="tag brand">Your origin country</span>`;
      else if (O) status = nStop ? `<span class="tag ok">Nonstop from ${O.code} · ${nStop} airline${nStop === 1 ? "" : "s"}</span>` : R ? `<span class="tag">Nonstop to other airports here</span>` : `<span class="tag">Connecting flights only</span>`;
      let facts = "";
      if (O && D && D.code !== O.code) {
        const km = Math.round(E.distKm(O, D));
        facts = `<div class="row"><span>${O.code} → ${D.code}</span><span>${km.toLocaleString()} km</span><span>≈ ${E.fmtDur(E.blockMinutes(O, D))} direct flying time</span></div><div class="row">${fareLine(O, D)}</div>`;
      } else if (!O) facts = `<div class="row">Pick a <b>Flying from</b> airport above to see distance, sample fares and nonstop options.</div>`;
      const label = feat ? feat.label || D.city : C.name;
      info.innerHTML = `<div class="map-info" role="dialog" aria-label="${esc(C.name)}">
        <div class="mi-h"><div class="mi-t">${UI.flag(C.cc)}<div><h4>${esc(C.name)}</h4><div class="row"><span>${cnt} airport${cnt === 1 ? "" : "s"}</span>${C.airlines.length ? `<span>${C.airlines.length} airline${C.airlines.length === 1 ? "" : "s"} based here</span>` : ""}</div></div></div><button type="button" class="icon-btn m-x" aria-label="Close">${UI.icon("x")}</button></div>
        ${status ? `<div class="row">${status}</div>` : ""}
        <div class="chips-ap" role="group" aria-label="Airports in ${esc(C.name)}">${chips}</div>
        ${facts}
        ${logos ? `<div class="mi-logos" aria-label="Airlines based in ${esc(C.name)}">${logos}</div>` : ""}
        <div class="mi-act">
          ${O && D.code !== O.code ? `<button type="button" class="btn sm pri m-s">${UI.icon("search")} Search flights</button>` : !O ? `<button type="button" class="btn sm pri m-fly">${UI.icon("plane")} Fly to ${esc(D.city)}</button>` : ""}
          ${!here || cnt > 1 ? `<button type="button" class="btn sm m-from-here">Fly from ${esc(D.code)}</button>` : ""}
          ${feat && feat.dest ? `<button type="button" class="btn sm m-v">About ${esc(label)}</button>` : ""}
        </div></div>`;
      const sp = (window.SPOTS || {})[feat && feat.dest], DS = (window.DESTINATIONS || []).find((x) => feat && x.id === feat.dest);
      const prevSpot = spotHost.dataset.dest;
      if (sp && DS) {
        if (prevSpot !== DS.id) {
          spotHost.dataset.dest = DS.id;
          spotHost.innerHTML = `<div class="spots"><div class="spots-h"><span class="eyebrow">Spotlight · ${esc(C.name)}</span><b>Mga magagandang lugar sa ${esc(feat.label || D.city)}</b></div><div class="spot-row">${sp.map((x, i) => `<article class="spot" style="--d:${i * 0.12}s"><div class="spot-img" style="--tint:${DS.tint}"><img src="${UI.unsplash(DS.photo, 700)}&h=420&crop=focalpoint&fp-x=${x.fp[0]}&fp-y=${x.fp[1]}&fp-z=${x.fp[2]}" alt="${esc(x.n)}" loading="lazy" onerror="this.remove()"></div><div class="spot-b"><h5>${esc(x.n)}</h5><p>${esc(x.d)}</p></div></article>`).join("")}<article class="spot best"><div class="spot-b"><span class="eyebrow">Best time</span><h5>${esc(DS.best)}</h5><p>${esc(DS.blurb)}</p></div></article></div></div>`;
          setTimeout(() => spotHost.scrollIntoView({ behavior: REDUCED() ? "auto" : "smooth", block: "nearest" }), 60);
        }
      } else { spotHost.innerHTML = ""; delete spotHost.dataset.dest; }
    }
    info.addEventListener("click", (e) => {
      if (!sel) return;
      const ap = e.target.closest("[data-ap]"), more = e.target.closest("[data-more]");
      if (more) { expanded = true; showInfo(); return; }
      if (ap) { selAp = ap.dataset.ap; showInfo(); build(); drawArcs(); return; }
      if (e.target.closest(".m-x")) { clearSel(); return; }
      const O = origin && E.AP[origin], D = E.AP[selAp], feat = featBy[sel];
      if (e.target.closest(".m-s") && O) opts.onSearch && opts.onSearch(O.code, D.code, feat && feat.dest);
      else if (e.target.closest(".m-fly")) opts.onFlyTo && opts.onFlyTo(D.code);
      else if (e.target.closest(".m-from-here")) setOrigin(D.code);
      else if (e.target.closest(".m-v") && feat) opts.onView && opts.onView(feat.dest);
    });
    function clearSel() { sel = null; selAp = null; expanded = false; showInfo(); build(); drawArcs(); }

    function selectCountry(cc, ap, o) {
      const C = BY_CC[cc]; if (!C) return;
      const feat = featBy[cc], R = origin ? reach(origin).get(cc) : null;
      sel = cc; expanded = false;
      selAp = ap || (feat && E.AP[feat.code] && feat.code) || (R && R.A.code) || C.main.code;
      if (origin && selAp === origin) { const alt = C.apts.find((a) => a.code !== origin); if (alt) selAp = alt.code; }
      showInfo(); build(); drawArcs();
      if (!(o && o.focus === false)) focusCountry(C);
    }
    function focusCountry(C) {
      const pts = C.apts.map((a) => ({ x: C.x + wrapDx(px(a.lon) - C.x), y: py(a.lat) }));
      const x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x)), y0 = Math.min(...pts.map((p) => p.y)), y1 = Math.max(...pts.map((p) => p.y));
      const need = Math.max((x1 - x0) * 1.9, ((y1 - y0) * 1.9 * box.w) / box.h, 90);
      const tk = clamp(W / need, 2, 4.5), vw = W / tk;
      const shift = box.w >= 760 ? vw * 0.1 : 0;
      animateTo({ cx: (x0 + x1) / 2 - shift, cy: (y0 + y1) / 2, k: Math.max(tk, Math.min(k, 6)) });
    }
    function zoomCluster(it) {
      const lead = it.members[0];
      const xs = it.members.map((c) => it.x + wrapDx(c.x - it.x)), ys = it.members.map((c) => c.y);
      const need = Math.max((Math.max(...xs) - Math.min(...xs)) * 2.1, ((Math.max(...ys) - Math.min(...ys)) * 2.1 * box.w) / box.h, 40);
      animateTo({ cx: it.x, cy: it.y - 8 * upp(), k: Math.max(k * 1.9, Math.min(W / need, K_MAX)) });
    }

    /* ----- origin ----- */
    function setOrigin(code) {
      origin = code && E.AP[code] ? code : null;
      const btn = $(".m-from-val"); if (btn) btn.textContent = origin ? `${E.AP[origin].city} (${origin})` : "Anywhere";
      fresh = true;
      if (sel && origin && selAp === origin) { const C = BY_CC[sel]; const alt = C.apts.find((a) => a.code !== origin); if (alt) selAp = alt.code; }
      updateStats(); updateLegend();
      showInfo(); build(); drawArcs();
      if (origin) { const O = E.AP[origin], vw = W / k, x = px(O.lon); if (Math.abs(wrapDx(x - cx)) > vw * 0.45 || Math.abs(py(O.lat) - cy) > (vw * box.h) / box.w * 0.45) animateTo({ cx: x, cy: py(O.lat), k }, 600); }
    }
    function updateStats() {
      const el = $(".m-stats"); if (!el) return;
      if (!origin) { el.innerHTML = `<span><b>${COUNTRIES.length}</b> countries</span><span><b>${E.AIRPORTS.length}</b> airports</span><span><b>${E.AIRLINES.length}</b> airlines</span>`; return; }
      const R = reach(origin), O = E.AP[origin], n = [...R.keys()].filter((c) => c !== O.cc).length;
      el.innerHTML = `<span class="s-r"><i></i><b>${n}</b> countries nonstop</span><span class="s-m"><i></i><b>${COUNTRIES.length - 1 - n}</b> connecting only</span>`;
    }
    function updateLegend() {
      const el = $(".map-legend"); if (!el) return;
      el.innerHTML = origin
        ? `<span class="lg lg-o"><i></i>${esc(E.AP[origin].city)}</span><span class="lg lg-r"><i></i>Nonstop</span><span class="lg lg-m"><i></i>Connecting</span><span class="lg lg-f"><i></i>Travel guide</span>`
        : `<span class="lg lg-r"><i></i>Country with flights</span><span class="lg lg-f"><i></i>Travel guide</span>`;
    }

    /* ----- popovers: origin picker + find ----- */
    function wirePopovers() {
      const fb = $(".m-from-btn"), fp = $(".m-from-pop"), fi = $(".m-from-in"), fl = fp.querySelector(".m-list");
      const gi = $(".m-find-in"), gl = $(".m-find-pop");
      const optHTML = (a) => `<li role="option"><button type="button" class="m-opt" data-c="${a.code}">${UI.flag(a.cc)}<span class="c">${a.code}</span><span class="t">${esc(a.city)}<small>${esc(a.name)} · ${esc(a.country)}</small></span></button></li>`;
      const drawFrom = (q) => {
        const list = q ? E.searchAirports(q, 30) : POPULAR.map((c) => E.AP[c]).filter(Boolean);
        fl.innerHTML = `<li role="option"><button type="button" class="m-opt none" data-c="">${UI.icon("globe")}<span class="t">Anywhere<small>No origin — just browse the world</small></span></button></li>`
          + (q ? "" : `<li class="m-grp" role="presentation">Popular origins</li>`) + (list.map(optHTML).join("") || `<li class="m-empty">No airport matches “${esc(q)}”.</li>`);
      };
      const closeFrom = () => { fp.hidden = true; fb.setAttribute("aria-expanded", "false"); };
      fb.addEventListener("click", () => { if (!fp.hidden) { closeFrom(); return; } fp.hidden = false; fb.setAttribute("aria-expanded", "true"); fi.value = ""; drawFrom(""); closeFind(); setTimeout(() => fi.focus(), 0); });
      fi.addEventListener("input", () => drawFrom(fi.value.trim()));
      fl.addEventListener("click", (e) => { const b = e.target.closest("[data-c]"); if (!b) return; setOrigin(b.dataset.c); closeFrom(); fb.focus(); });
      fi.addEventListener("keydown", (e) => { if (e.key === "Enter") { const f = fl.querySelector(".m-opt:not(.none)"); if (f) { setOrigin(f.dataset.c); closeFrom(); fb.focus(); } } if (e.key === "ArrowDown") { const f = fl.querySelector(".m-opt"); if (f) { e.preventDefault(); f.focus(); } } });
      fl.addEventListener("keydown", (e) => { const o = [...fl.querySelectorAll(".m-opt")], i = o.indexOf(document.activeElement); if (e.key === "ArrowDown" && o[i + 1]) { e.preventDefault(); o[i + 1].focus(); } if (e.key === "ArrowUp") { e.preventDefault(); (o[i - 1] || fi).focus(); } });

      const closeFind = () => { gl.hidden = true; gi.setAttribute("aria-expanded", "false"); };
      let fres = [];
      const drawFind = () => {
        const s = fold(gi.value.trim()); if (!s) { closeFind(); return; }
        const cs = COUNTRIES.filter((c) => c.key.split(/[\s-]/).some((w) => w.startsWith(s)) || c.key.startsWith(s) || c.cc.toLowerCase() === s)
          .sort((a, b) => (fold(a.name).startsWith(s) ? 0 : 1) - (fold(b.name).startsWith(s) ? 0 : 1) || a.name.localeCompare(b.name)).slice(0, 4);
        const as = E.searchAirports(gi.value.trim(), 8).filter((a) => !(cs.length && fold(a.city) === fold(BY_CC[a.cc].name))).slice(0, 5);
        fres = [...cs.map((c) => ({ cc: c.cc, label: c.name, sub: `${c.apts.length} airport${c.apts.length === 1 ? "" : "s"}` })), ...as.map((a) => ({ cc: a.cc, ap: a.code, label: `${a.city} · ${a.code}`, sub: `${a.name} · ${a.country}` }))];
        gl.innerHTML = fres.map((r, i) => `<li role="option"><button type="button" class="m-opt" data-i="${i}">${UI.flag(r.cc)}<span class="t">${esc(r.label)}<small>${esc(r.sub)}</small></span></button></li>`).join("") || `<li class="m-empty">Nothing matches “${esc(gi.value.trim())}”.</li>`;
        gl.hidden = false; gi.setAttribute("aria-expanded", "true");
      };
      gi.addEventListener("input", drawFind);
      gi.addEventListener("focus", drawFind);
      gi.addEventListener("keydown", (e) => { if (e.key === "Enter") { const b = gl.querySelector(".m-opt"); if (b) b.click(); } if (e.key === "ArrowDown") { const f = gl.querySelector(".m-opt"); if (f) { e.preventDefault(); f.focus(); } } });
      gl.addEventListener("keydown", (e) => { const o = [...gl.querySelectorAll(".m-opt")], i = o.indexOf(document.activeElement); if (e.key === "ArrowDown" && o[i + 1]) { e.preventDefault(); o[i + 1].focus(); } if (e.key === "ArrowUp") { e.preventDefault(); (o[i - 1] || gi).focus(); } });
      gl.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (!b) return; const r = fres[+b.dataset.i]; gi.value = ""; closeFind(); selectCountry(r.cc, r.ap); });
      const outside = (e) => { if (!host.isConnected) { document.removeEventListener("pointerdown", outside); return; } if (!e.target.closest(".m-from")) closeFrom(); if (!e.target.closest(".m-find")) closeFind(); };
      document.addEventListener("pointerdown", outside);
      host.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!fp.hidden) { closeFrom(); fb.focus(); } else if (!gl.hidden) closeFind(); else if (sel) clearSel(); } });
    }

    /* ----- route mode ----- */
    function drawRoute(segs) {
      if (!segs || !segs.length) return;
      let arcs = "", ref = E.AP[segs[0].from].lon, minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      const pts = [];
      segs.forEach((s, i) => {
        const A = E.AP[s.from], B = E.AP[s.to];
        const line = gc({ lat: A.lat, lon: unwrap(ref, A.lon) }, { lat: B.lat, lon: B.lon });
        const shift = unwrap(ref, A.lon) - line[0][0];
        const L = line.map((p) => [p[0] + shift, p[1]]);
        ref = L[L.length - 1][0];
        L.forEach((p) => { const x = px(p[0]), y = py(p[1]); minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); });
        arcs += `<path class="arc ${s.back ? "leg" : "sel"}" style="animation-delay:${i * 0.35}s" d="${pathOf(L)}"><title>${esc(s.flight || "")} ${s.from}–${s.to}</title></path>`;
        if (i === 0 || pts[pts.length - 1].code !== s.from) pts.push({ code: s.from, lon: L[0][0], lat: A.lat, kind: i === 0 ? "o" : "s" });
        pts.push({ code: s.to, lon: L[L.length - 1][0], lat: B.lat, kind: "s" });
      });
      const finalCode = segs.filter((s) => !s.back).slice(-1)[0].to;
      const list = pts.map((p) => {
        const kind = p.code === segs[0].from ? "o" : p.code === finalCode ? "c" : "s";
        const A = E.AP[p.code];
        return { kind: kind === "c" ? "c" : kind, members: [{ cc: A.cc, name: A.city }], x: px(p.lon), y: py(p.lat), cls: kind === "o" ? "o" : "r", label: p.code, sel: kind === "c" };
      });
      // de-duplicate the same airport appearing twice (round trips): keep origin > destination > stop
      const seen = new Map(); list.forEach((it) => { const key = it.label; const rank = { o: 0, c: 1, s: 2 }; if (!seen.has(key) || rank[it.kind] < rank[seen.get(key).kind]) seen.set(key, it); });
      arcsG.innerHTML = copies(arcs);
      paint([...seen.values()].sort((a, b) => (a.kind === "s" ? 0 : 1) - (b.kind === "s" ? 0 : 1)));
      const need = Math.max((maxX - minX) * 1.7, (((maxY - minY) * 2.0 + 30) * box.w) / box.h, 130);
      cx = (minX + maxX) / 2; cy = (minY + maxY) / 2; k = clamp(W / need, kMin(), 6);
      setView();
    }

    /* ----- gestures: drag, pinch, wheel, double-click, clicks on pins ----- */
    const ptrs = new Map(); let drag = null, pinch = null, suppress = false;
    svg.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      stopAnim(); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, cx, cy, moved: false };
      else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], mid = unitsAt((a.x + b.x) / 2, (a.y + b.y) / 2); pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k, ax: mid.x, ay: mid.y }; drag = null; svg.classList.add("drag"); }
    });
    svg.addEventListener("pointermove", (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()], r = svg.getBoundingClientRect(), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        k = clamp(pinch.k * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d), kMin(), K_MAX);
        const vw = W / k, vh = (vw * box.h) / box.w;
        cx = pinch.ax - ((mx - r.left) / r.width - 0.5) * vw; cy = pinch.ay - ((my - r.top) / r.height - 0.5) * vh; setView(); suppress = true; return;
      }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 5) { drag.moved = true; svg.classList.add("drag"); try { svg.setPointerCapture(e.pointerId); } catch (_) {} }
      if (drag.moved) { const u = upp(); cx = drag.cx - dx * u; cy = drag.cy - dy * u; setView(); }
    });
    const end = (e) => {
      ptrs.delete(e.pointerId);
      if (drag && drag.moved) suppress = true;
      if (ptrs.size < 2) pinch = null;
      if (ptrs.size === 0) { drag = null; svg.classList.remove("drag"); }
      else if (ptrs.size === 1 && !drag) { const [p] = [...ptrs.values()]; drag = { x: p.x, y: p.y, cx, cy, moved: true }; }
      setTimeout(() => { suppress = false; }, 0);
    };
    svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
    svg.addEventListener("wheel", (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); stopAnim(); zoomAt(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX, e.clientY); }, { passive: false });
    svg.addEventListener("dblclick", (e) => { if (e.target.closest(".pin")) return; zoomAt(1.9, e.clientX, e.clientY, true); });
    const activate = (el) => {
      const it = items[+el.dataset.i]; if (!it || route) return;
      if (it.kind === "k") zoomCluster(it); else selectCountry(it.members[0].cc);
    };
    svg.addEventListener("click", (e) => { if (suppress) return; const ap = e.target.closest(".apt-m"); if (ap && sel) { selAp = ap.dataset.ap; showInfo(); build(); drawArcs(); return; } const p = e.target.closest(".pin"); if (p) activate(p); });
    svg.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("pin")) { e.preventDefault(); activate(e.target); } });
    host.querySelectorAll(".map-zoom button").forEach((b) => b.addEventListener("click", () => { if (b.dataset.z === "reset") { homeView(); return; } zoomAt(+b.dataset.z, null, null, true); }));

    if ("ResizeObserver" in window) new ResizeObserver(() => { const w = box.w; measure(); if (Math.abs(w - box.w) > 1) { builtKey = ""; setView(); } }).observe(stage);

    /* ----- init ----- */
    measure();
    if (!route) {
      wirePopovers(); updateStats(); updateLegend();
      if (origin) $(".m-from-val").textContent = `${E.AP[origin].city} (${origin})`;
      k = kMin(); setView(); drawArcs();
    } else drawRoute(opts.segs);

    return {
      route: drawRoute,
      setOrigin,
      select: (code) => { const A = E.AP[code]; if (A) selectCountry(A.cc, code); },
      reach,
    };
  }

  window.WorldMap = { create };
})();
