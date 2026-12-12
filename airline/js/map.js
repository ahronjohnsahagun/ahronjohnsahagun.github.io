/* Interactive world map (SVG, equirectangular). No map library: land outlines come from the
   world-atlas TopoJSON (Natural Earth 110m) on jsDelivr and are decoded here. The world is drawn
   once and repeated left/right with <use>, so the map pans endlessly east–west and routes that cross
   the Pacific stay continuous. If the land file can't load, the map still works with a graticule. */
(function () {
  "use strict";
  const E = window.Engine, UI = window.UI, esc = UI.esc;
  const W = 1000, LAT_TOP = 80, LAT_BOT = -60;
  const px = (lon) => ((lon + 180) / 360) * W;
  const py = (lat) => ((90 - lat) / 180) * (W / 2);
  const Y0 = py(LAT_TOP), H = py(LAT_BOT) - Y0;
  const LAND_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json";
  const NS = "http://www.w3.org/2000/svg";

  /* ---------- TopoJSON -> SVG path (planar, equirectangular) ---------- */
  let landPromise = null;
  function loadLand() {
    if (!landPromise) landPromise = fetch(LAND_URL, { mode: "cors" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(topoPath).catch(() => null);
    return landPromise;
  }
  function topoPath(topo) {
    const t = topo.transform, sx = t ? t.scale[0] : 1, sy = t ? t.scale[1] : 1, tx = t ? t.translate[0] : 0, ty = t ? t.translate[1] : 0;
    const arcs = topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map((p) => { if (t) { x += p[0]; y += p[1]; } else { x = p[0]; y = p[1]; } return [x * sx + tx, y * sy + ty]; }); });
    const ring = (idx) => {
      const pts = [];
      idx.forEach((i) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; a.forEach((p, k) => { if (k || !pts.length) pts.push(p); }); });
      return "M" + pts.map((p) => `${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`).join("L") + "Z";
    };
    let d = "";
    const geom = (g) => {
      if (g.type === "GeometryCollection") g.geometries.forEach(geom);
      else if (g.type === "Polygon") g.arcs.forEach((r) => { d += ring(r); });
      else if (g.type === "MultiPolygon") g.arcs.forEach((p) => p.forEach((r) => { d += ring(r); }));
    };
    Object.values(topo.objects).forEach(geom);
    return d;
  }

  /* ---------- Great circle with continuous (unwrapped) longitudes ---------- */
  const rad = Math.PI / 180;
  function gc(a, b, n = 64) {
    const [l1, p1, l2, p2] = [a.lon * rad, a.lat * rad, b.lon * rad, b.lat * rad];
    const d = 2 * Math.asin(Math.sqrt(Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2));
    const out = [];
    let prev = null, off = 0;
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      let lon, lat;
      if (d < 1e-6) { lon = a.lon; lat = a.lat; } else {
        const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
        const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
        const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
        const z = A * Math.sin(p1) + B * Math.sin(p2);
        lat = Math.atan2(z, Math.sqrt(x * x + y * y)) / rad; lon = Math.atan2(y, x) / rad;
      }
      if (prev != null) { const dl = lon + off - prev; if (dl > 180) off -= 360; else if (dl < -180) off += 360; }
      prev = lon + off;
      out.push([prev, lat]);
    }
    return out;
  }
  // continuous longitude of point b relative to a
  const unwrap = (ref, lon) => { let l = lon; while (l - ref > 180) l -= 360; while (l - ref < -180) l += 360; return l; };
  const pathOf = (pts) => "M" + pts.map((p) => `${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`).join("L");

  function graticule() {
    let d = "";
    for (let lon = -180; lon <= 180; lon += 30) d += `M${px(lon)},${Y0}V${Y0 + H}`;
    for (let lat = -60; lat <= 80; lat += 20) d += `M0,${py(lat)}H${W}`;
    return d;
  }

  /* ---------- Map instance ---------- */
  // opts: {mode:"explore"|"route", origin, featured:[{code, dest}], segs:[{from,to}] (route mode), onSearch(from,to,destId), onView(destId)}
  function create(host, opts) {
    const id = "m" + Math.random().toString(36).slice(2, 7);
    host.innerHTML = `<div class="map-card">
      ${opts.mode === "route" ? "" : `<div class="map-tools"><label>${UI.icon("pin")} Flying from <select class="m-origin" aria-label="Map origin">${["MNL", "CEB", "CRK", "SIN", "HKG", "ICN", "HND", "DXB", "LHR", "JFK", "SYD"].map((c) => `<option value="${c}" ${c === opts.origin ? "selected" : ""}>${E.AP[c].city} (${c})</option>`).join("")}</select></label><span class="muted small">Tap a gold marker to explore a destination.</span></div>`}
      <div class="map-stage">
        <svg class="map-svg" viewBox="0 ${Y0} ${W} ${H}" role="${opts.mode === "route" ? "img" : "application"}" aria-label="${opts.mode === "route" ? "Map of the selected route" : "World map of featured destinations"}">
          <defs><style>.land{fill:var(--land,#cfe3d4);stroke:var(--landline,#8fb59b);stroke-width:.5}.grat{fill:none;stroke:rgba(255,255,255,.35);stroke-width:.5}.arc{fill:none;stroke:#2f7de1;stroke-width:1.8;stroke-linecap:round}.arc.faint{stroke:#f4b860;stroke-width:1;opacity:.5;stroke-dasharray:3 4}.arc.leg{stroke:#f4b860}.apt{fill:#5a7396;opacity:.55}.apt.hub{fill:#2f7de1;opacity:.9}.feat{fill:#f4b860;stroke:#fff;stroke-width:1.5;cursor:pointer}.feat.sel{fill:#2f7de1}.origin{fill:#0b1b33;stroke:#fff;stroke-width:2}.ring{fill:none;stroke:#f4b860;stroke-width:1.4}</style><g id="${id}w"><rect x="0" y="${Y0}" width="${W}" height="${H}" fill="transparent"/><path class="grat" d="${graticule()}" vector-effect="non-scaling-stroke"/><path class="land" vector-effect="non-scaling-stroke"/><g class="apts"></g><g class="arcs"></g><g class="pins"></g></g></defs>
          <use href="#${id}w" x="-${W}"/><use href="#${id}w"/><use href="#${id}w" x="${W}"/>
        </svg>
        <div class="map-zoom"><button type="button" data-z="1.6" aria-label="Zoom in">+</button><button type="button" data-z="0.625" aria-label="Zoom out">−</button></div>
        <div class="map-info-host"></div>
      </div>
      <div class="spot-host"></div>
      <p class="map-note">${opts.mode === "route" ? "Route shown as great-circle paths between airports · simulated, not an actual flight track" : "Routes are illustrative great-circle paths from the selected origin · fares are sample data"} · Map data © Natural Earth</p>
    </div>`;
    const svg = host.querySelector(".map-svg"), world = svg.querySelector(`#${id}w`);
    const land = world.querySelector(".land"), aptG = world.querySelector(".apts"), arcG = world.querySelector(".arcs"), pinG = world.querySelector(".pins");
    const info = host.querySelector(".map-info-host"), spotHost = host.querySelector(".spot-host"), card = host.querySelector(".map-card");
    if ("IntersectionObserver" in window) new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { card.classList.add("in"); o.disconnect(); } }, { threshold: 0.25 }).observe(card); else card.classList.add("in");
    loadLand().then((d) => { if (d) land.setAttribute("d", d); });

    let origin = opts.origin || "MNL", sel = null;
    let cx = px(E.AP[origin] ? E.AP[origin].lon : 120), cy = Y0 + H / 2, k = 1;
    const setView = () => {
      const w = W / k, h = H / k;
      cy = Math.max(Y0 + h / 2, Math.min(Y0 + H - h / 2, cy));
      cx = ((cx % W) + W) % W;
      svg.setAttribute("viewBox", `${(cx - w / 2).toFixed(1)} ${(cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
      const s = 1 / Math.sqrt(k);
      world.querySelectorAll("[data-r]").forEach((c) => c.setAttribute("r", (+c.dataset.r * s).toFixed(2)));
      world.querySelectorAll("text").forEach((t) => t.setAttribute("font-size", (9 * s).toFixed(2)));
    };

    // all airports as faint dots, hubs a little stronger
    const hubs = new Set(E.AIRLINES.flatMap((a) => a.hubs));
    aptG.innerHTML = E.AIRPORTS.map((a) => `<circle class="apt ${hubs.has(a.code) ? "hub" : ""}" cx="${px(a.lon).toFixed(1)}" cy="${py(a.lat).toFixed(1)}" data-r="${hubs.has(a.code) ? 1.4 : 1}" r="1"><title>${esc(a.city)} (${a.code})</title></circle>`).join("");

    function drawExplore() {
      const O = E.AP[origin];
      let arcs = "", pins = "", pinN = 0;
      (opts.featured || []).forEach((f) => {
        const D = E.AP[f.code]; if (!D || D.code === O.code) return;
        const on = sel === f.code;
        arcs += `<path class="arc ${on ? "draw" : "faint"}" d="${pathOf(gc(O, D))}" vector-effect="non-scaling-stroke"/>`;
        const lon = unwrap(O.lon, D.lon);
        pins += `<circle class="ring" style="--i:${pinN}" cx="${px(lon).toFixed(1)}" cy="${py(D.lat).toFixed(1)}" r="5"/><circle style="--i:${pinN++}" class="feat ${on ? "sel" : ""}" cx="${px(lon).toFixed(1)}" cy="${py(D.lat).toFixed(1)}" data-r="${on ? 6 : 4.2}" r="4"/>`;
        pins += `<text x="${(px(lon) + 6).toFixed(1)}" y="${(py(D.lat) - 6).toFixed(1)}">${esc(f.label || D.city)}</text>`;
      });
      pins += `<circle class="origin" cx="${px(O.lon)}" cy="${py(O.lat)}" data-r="5" r="5"/><text class="code" x="${px(O.lon) + 7}" y="${py(O.lat) + 12}">${O.code}</text>`;
      arcG.innerHTML = arcs; pinG.innerHTML = pins;
      setView();
    }

    function showInfo(code) {
      const f = (opts.featured || []).find((x) => x.code === code), D = E.AP[code], O = E.AP[origin];
      if (!f || !D) { info.innerHTML = ""; return; }
      const dist = Math.round(E.distKm(O, D));
      const date = E.addDays(E.todayKey(), 30);
      const fare = E.lowestFare(O.code, D.code, date, "Y");
      info.innerHTML = `<div class="map-info" role="dialog" aria-label="${esc(D.city)}">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div><h4>${esc(f.label || D.city)}</h4><div class="row">${UI.flag(D.cc)} ${esc(D.country)} · ${D.code}</div></div><button type="button" class="icon-btn m-x" aria-label="Close">${UI.icon("x")}</button></div>
        <div class="row"><span>${O.code} → ${D.code}</span><span>${dist.toLocaleString()} km</span><span>≈ ${E.fmtDur(E.blockMinutes(O, D))} nonstop block time</span></div>
        ${fare ? `<div class="row">Sample economy fares from <b style="color:var(--ink)">${UI.money(fare)}</b> one way in ${UI.fmtLong(date).replace(/ \d{4}$/, "")}</div>` : `<div class="row">No sample flights on this pair.</div>`}
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn sm pri m-s">${UI.icon("search")} Search flights</button>${f.dest ? `<button type="button" class="btn sm m-v">About ${esc(f.label || D.city)}</button>` : ""}</div>
      </div>`;
      const sp = (window.SPOTS || {})[f.dest], DS = (window.DESTINATIONS || []).find((x) => x.id === f.dest);
      spotHost.innerHTML = sp && DS ? `<div class="spots"><div class="spots-h"><span class="eyebrow">Spotlight · ${esc(D.country)}</span><b>Mga magagandang lugar sa ${esc(f.label || D.city)}</b></div><div class="spot-row">${sp.map((x, i) => `<article class="spot" style="--d:${i * 0.12}s"><div class="spot-img" style="--tint:${DS.tint}"><img src="${UI.unsplash(DS.photo, 700)}&h=420&crop=focalpoint&fp-x=${x.fp[0]}&fp-y=${x.fp[1]}&fp-z=${x.fp[2]}" alt="${esc(x.n)}" loading="lazy" onerror="this.remove()"></div><div class="spot-b"><h5>${esc(x.n)}</h5><p>${esc(x.d)}</p></div></article>`).join("")}<article class="spot best"><div class="spot-b"><span class="eyebrow">Best time</span><h5>${esc(DS.best)}</h5><p>${esc(DS.blurb)}</p></div></article></div></div>` : "";
      if (spotHost.firstChild) setTimeout(() => spotHost.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
      info.querySelector(".m-x").onclick = () => { sel = null; info.innerHTML = ""; spotHost.innerHTML = ""; drawExplore(); };
      info.querySelector(".m-s").onclick = () => opts.onSearch && opts.onSearch(O.code, D.code, f.dest);
      const v = info.querySelector(".m-v"); if (v) v.onclick = () => opts.onView && opts.onView(f.dest);
    }

    function drawRoute(segs) {
      if (!segs || !segs.length) return;
      let arcs = "", pins = "", ref = E.AP[segs[0].from].lon, minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      const pts = [];
      segs.forEach((s, i) => {
        const A = E.AP[s.from], B = E.AP[s.to];
        const line = gc({ lat: A.lat, lon: unwrap(ref, A.lon) }, { lat: B.lat, lon: B.lon });
        // shift so the path starts at the continuous longitude
        const shift = unwrap(ref, A.lon) - line[0][0];
        const L = line.map((p) => [p[0] + shift, p[1]]);
        ref = L[L.length - 1][0];
        L.forEach((p) => { const x = px(p[0]), y = py(p[1]); minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); });
        arcs += `<path class="arc ${s.back ? "leg" : ""} draw" style="animation-delay:${i * 0.35}s" d="${pathOf(L)}" vector-effect="non-scaling-stroke"><title>${s.flight || ""} ${s.from}–${s.to}</title></path>`;
        if (i === 0 || pts[pts.length - 1].code !== s.from) pts.push({ code: s.from, lon: L[0][0], lat: A.lat, kind: i === 0 ? "origin" : "stop" });
        pts.push({ code: s.to, lon: L[L.length - 1][0], lat: B.lat, kind: "stop" });
      });
      // origin & final destination strong, connections amber
      const finalCode = segs.filter((s) => !s.back).slice(-1)[0].to;
      pts.forEach((p) => {
        const kind = p.code === segs[0].from ? "origin" : p.code === finalCode ? "feat sel" : "feat";
        pins += `<circle class="${kind}" ${kind === "feat" ? 'style="fill:var(--warn)"' : ""} cx="${px(p.lon).toFixed(1)}" cy="${py(p.lat).toFixed(1)}" data-r="${kind === "feat" ? 3.6 : 5}" r="4"/><text class="code" x="${(px(p.lon) + 6).toFixed(1)}" y="${(py(p.lat) - 6).toFixed(1)}">${p.code}</text>`;
      });
      arcG.innerHTML = arcs; pinG.innerHTML = pins;
      cx = (minX + maxX) / 2; cy = (minY + maxY) / 2;
      k = Math.max(1, Math.min(6, Math.min(W / ((maxX - minX) * 1.5 + 40), H / ((maxY - minY) * 1.6 + 40))));
      setView();
    }

    /* Pan + zoom (pointer drag, wheel with ctrl/⌘ or on the zoom buttons) */
    let drag = null;
    svg.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, cx, cy, moved: false }; svg.setPointerCapture(e.pointerId); });
    svg.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const r = svg.getBoundingClientRect(), s = (W / k) / r.width;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) { drag.moved = true; svg.classList.add("drag"); }
      cx = drag.cx - dx * s; cy = drag.cy - dy * s; setView();
    });
    const end = (e) => {
      if (!drag) return;
      const moved = drag.moved; drag = null; svg.classList.remove("drag");
      if (moved || opts.mode === "route") return;
      // click: find the nearest featured marker (works on every repeated copy of the world)
      const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
      const m = pt.matrixTransform(svg.getScreenCTM().inverse());
      const mx = ((m.x % W) + W) % W, O = E.AP[origin];
      let best = null, bd = 18 / Math.sqrt(k);
      (opts.featured || []).forEach((f) => {
        const D = E.AP[f.code]; if (!D) return;
        let x = px(unwrap(O.lon, D.lon)); x = ((x % W) + W) % W;
        const d = Math.hypot(x - mx, py(D.lat) - m.y);
        if (d < bd) { bd = d; best = f.code; }
      });
      if (best) { sel = best; drawExplore(); showInfo(best); }
    };
    svg.addEventListener("pointerup", end);
    svg.addEventListener("pointercancel", () => { drag = null; });
    svg.addEventListener("wheel", (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); k = Math.max(1, Math.min(8, k * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); setView(); }, { passive: false });
    host.querySelectorAll(".map-zoom button").forEach((b) => b.addEventListener("click", () => { k = Math.max(1, Math.min(8, k * +b.dataset.z)); setView(); }));
    const os = host.querySelector(".m-origin");
    if (os) os.addEventListener("change", () => { origin = os.value; sel = null; info.innerHTML = ""; cx = px(E.AP[origin].lon); drawExplore(); });

    // keyboard access: featured destinations as a list of buttons for screen readers / keyboard users
    if (opts.mode !== "route") {
      const kb = document.createElement("div");
      kb.className = "sr";
      kb.innerHTML = `<p>Featured destinations on the map:</p>` + (opts.featured || []).map((f) => `<button type="button" data-c="${f.code}">${esc(f.label || E.AP[f.code].city)}</button>`).join("");
      kb.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { sel = b.dataset.c; drawExplore(); showInfo(sel); const btn = info.querySelector(".m-s"); if (btn) btn.focus(); } });
      host.querySelector(".map-card").appendChild(kb);
      drawExplore();
    } else drawRoute(opts.segs);

    return { route: drawRoute, select: (code) => { sel = code; drawExplore(); showInfo(code); } };
  }

  window.WorldMap = { create, loadLand };
})();
