/* Illustrations drawn in SVG: aircraft side profiles (painted in the airline's colour)
   and one distinct cabin illustration per class. These are ILLUSTRATIONS, not photos of any
   airline's product, and the UI labels them that way. Real photos can be supplied per aircraft
   type or cabin through the optional `photo` hooks in app.js. */
(function () {
  "use strict";

  /* ---------- Aircraft profiles ---------- */
  // Each shape: fuselage length, height, nose/tail style, wing + engine placement
  const SHAPES = {
    nb:   { L: 300, H: 34, eng: [[118, 1]], wing: 120, tail: 52, label: "Narrow-body twinjet" },
    wb:   { L: 380, H: 46, eng: [[150, 1.35]], wing: 150, tail: 66, label: "Wide-body twinjet" },
    quad: { L: 390, H: 44, eng: [[132, 1.05], [176, 1.05]], wing: 150, tail: 66, label: "Four-engine wide-body" },
    a380: { L: 380, H: 68, eng: [[136, 1.15], [184, 1.15]], wing: 150, tail: 74, deck: true, label: "Double-deck wide-body" },
    b747: { L: 390, H: 48, eng: [[134, 1.15], [180, 1.15]], wing: 150, tail: 72, hump: true, label: "Four-engine wide-body" },
    rj:   { L: 250, H: 30, eng: [[100, 0.85]], wing: 100, tail: 46, label: "Regional jet" },
    tp:   { L: 240, H: 30, prop: true, wing: 96, tail: 50, ttail: true, label: "Twin turboprop" }
  };

  function aircraft(shape, color = "#2f7de1", opts = {}) {
    const s = SHAPES[shape] || SHAPES.nb;
    const W = 440, Hh = 150, x0 = (W - s.L) / 2, base = 92, top = base - s.H;
    const nose = x0 + s.L, mid = base - s.H / 2;
    const id = "g" + Math.random().toString(36).slice(2, 8);
    let p = "";
    // fuselage: rounded nose (right), tapered tail (left)
    const body = `M${x0 + 34},${top} L${nose - 40},${top} C${nose - 12},${top} ${nose},${mid - 4} ${nose},${mid + 2} C${nose},${base - 3} ${nose - 10},${base} ${nose - 30},${base} L${x0 + 40},${base} C${x0 + 22},${base} ${x0 + 6},${base - s.H * 0.55} ${x0},${top + 2} L${x0 + 4},${top} Z`;
    const hump = s.hump ? `M${nose - 150},${top} C${nose - 110},${top - 20} ${nose - 60},${top - 20} ${nose - 40},${top} Z` : "";
    // tail fin
    const fin = s.ttail
      ? `M${x0 + 6},${top + 2} L${x0 - 4},${top - s.tail} L${x0 + 18},${top - s.tail} L${x0 + 46},${top} Z`
      : `M${x0 + 4},${top + 1} L${x0 - 8},${top - s.tail} L${x0 + 14},${top - s.tail} L${x0 + 70},${top} Z`;
    const stab = s.ttail ? `M${x0 - 14},${top - s.tail + 2} L${x0 + 30},${top - s.tail + 2} L${x0 + 26},${top - s.tail + 7} L${x0 - 14},${top - s.tail + 7} Z`
      : `M${x0 + 2},${mid - 2} L${x0 + 50},${mid} L${x0 + 30},${mid + 7} L${x0 - 6},${mid + 5} Z`;
    // wing (seen from the side as a swept sliver below the fuselage)
    const wx = x0 + s.L * 0.42;
    const wing = s.prop
      ? `M${wx},${top + 1} L${wx + s.wing * 0.6},${top + 1} L${wx + s.wing * 0.6},${top + 6} L${wx},${top + 6} Z`
      : `M${wx},${base - 6} L${wx + s.wing},${base - 10} L${wx + s.wing - 8},${base - 2} L${wx - 20},${base + 8} Z`;
    let engines = "";
    (s.eng || []).forEach(([ex, k]) => {
      const cx = x0 + ex + 70, ew = 46 * k, eh = 15 * k, ey = base + 2;
      engines += `<rect x="${cx}" y="${ey}" width="${ew}" height="${eh}" rx="${eh / 2}" fill="url(#${id}e)"/><rect x="${cx + ew - 5}" y="${ey + 2}" width="4" height="${eh - 4}" rx="2" fill="#0b1b33" opacity=".55"/>`;
    });
    if (s.prop) [wx + 16, wx + s.wing * 0.6 - 30].forEach((ex) => {
      engines += `<rect x="${ex}" y="${top + 4}" width="30" height="11" rx="5" fill="url(#${id}e)"/><ellipse cx="${ex + 33}" cy="${top + 9}" rx="2" ry="17" fill="#0b1b33" opacity=".35"/>`;
    });
    // windows
    let win = "";
    const wy = s.deck ? top + 13 : top + s.H * 0.36;
    for (let x = x0 + 60; x < nose - 56; x += 9) win += `<rect x="${x}" y="${wy}" width="4.2" height="5.4" rx="2"/>`;
    if (s.deck) for (let x = x0 + 70; x < nose - 70; x += 9) win += `<rect x="${x}" y="${top + s.H * 0.6}" width="4.2" height="5.4" rx="2"/>`;
    if (s.hump) for (let x = nose - 130; x < nose - 66; x += 9) win += `<rect x="${x}" y="${top - 9}" width="4" height="5" rx="2"/>`;
    const cockpit = `M${nose - 34},${top + (s.hump ? -3 : 6)} L${nose - 16},${top + (s.hump ? 2 : 8)} L${nose - 10},${top + (s.hump ? 8 : 14)} L${nose - 32},${top + (s.hump ? 8 : 14)} Z`;
    p = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${opts.label || s.label} illustration" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".62" stop-color="#eef2f8"/><stop offset="1" stop-color="#c9d3e2"/></linearGradient>
        <linearGradient id="${id}e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfe5ee"/><stop offset="1" stop-color="#9aa7bb"/></linearGradient>
        <linearGradient id="${id}t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${shade(color, -0.25)}"/></linearGradient>
      </defs>
      <ellipse cx="${W / 2}" cy="${base + 36}" rx="${s.L * 0.46}" ry="5" fill="#0b1b33" opacity=".10"/>
      <path d="${stab}" fill="url(#${id}t)"/>
      <path d="${fin}" fill="url(#${id}t)"/>
      ${hump ? `<path d="${hump}" fill="url(#${id}b)"/>` : ""}
      <path d="${body}" fill="url(#${id}b)" stroke="#b5c0d0" stroke-width=".8"/>
      <path d="M${x0 + 40},${base - 7} L${nose - 30},${base - 7}" stroke="${color}" stroke-width="3" opacity=".85"/>
      <g fill="#2a3a55" opacity=".75">${win}</g>
      <path d="${cockpit}" fill="#1c2b44"/>
      <path d="${wing}" fill="#c3ccda" stroke="#aab5c6" stroke-width=".6"/>
      ${engines}
      ${s.prop ? "" : `<rect x="${wx + 30}" y="${base + 14}" width="3" height="14" fill="#6f7c92"/><circle cx="${wx + 31.5}" cy="${base + 30}" r="4" fill="#33415a"/><rect x="${nose - 46}" y="${base}" width="2.5" height="14" fill="#6f7c92"/><circle cx="${nose - 45}" cy="${base + 16}" r="3.4" fill="#33415a"/>`}
    </svg>`;
    return p;
  }
  function shade(hex, k) {
    const v = parseInt(hex.slice(1), 16);
    const f = (c) => Math.max(0, Math.min(255, Math.round(c + (k < 0 ? c * k : (255 - c) * k))));
    return "#" + [(v >> 16) & 255, (v >> 8) & 255, v & 255].map(f).map((c) => c.toString(16).padStart(2, "0")).join("");
  }

  /* ---------- Cabin illustrations (one per class, each a different scene) ---------- */
  const WIN = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w / 2}" fill="#9cc7f2"/><rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h * 0.45}" rx="${(w - 4) / 2}" fill="#d9ecff" opacity=".7"/>`;

  // Economy: looking down the aisle at rows of 3-3 seats, overhead bins
  function economy() {
    let rows = "";
    for (let i = 5; i >= 0; i--) {
      const k = 1 - i * 0.12, y = 150 - i * 15, w = 44 * k, h = 52 * k, g = 6 * k;
      const left = 160 - 30 * k - 3 * (w + g), right = 160 + 30 * k;
      for (let j = 0; j < 3; j++) {
        rows += seatE(left + j * (w + g), y - h, w, h, i);
        rows += seatE(right + j * (w + g), y - h, w, h, i);
      }
    }
    return scene("#1d3557", `<rect width="320" height="200" fill="url(#ebg)"/>
      <path d="M0 0h320v46c-40 12-100 18-160 18S40 58 0 46z" fill="#e8edf4"/>
      <path d="M0 46c40 12 100 18 160 18s120-6 160-18v8c-40 12-100 18-160 18S40 66 0 54z" fill="#c5d0de"/>
      ${[30, 70, 250, 290].map((x) => `<circle cx="${x}" cy="30" r="2" fill="#f4b860"/>`).join("")}
      <path d="M130 200 L150 70 L170 70 L190 200z" fill="#4b5b78" opacity=".55"/>
      <path d="M156 70 L164 70 L170 200 L150 200z" fill="#f4b860" opacity=".25"/>
      ${WIN(6, 80, 12, 22)}${WIN(302, 80, 12, 22)}
      ${rows}`, `<linearGradient id="ebg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfe6ef"/><stop offset="1" stop-color="#8ea0ba"/></linearGradient>`);
  }
  function seatE(x, y, w, h, depth) {
    const c = depth % 2 ? "#2f5fa7" : "#2a559a";
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w * 0.22}" fill="${c}"/><rect x="${x + w * 0.12}" y="${y + h * 0.08}" width="${w * 0.76}" height="${h * 0.22}" rx="${w * 0.1}" fill="#e8eef7" opacity=".9"/><rect x="${x + w * 0.2}" y="${y + h * 0.42}" width="${w * 0.6}" height="${h * 0.28}" rx="3" fill="#0e1a2c" opacity=".75"/>`;
  }

  // Premium Economy: two wide recliners side-on with leg rest, footrest and amenity
  function premium() {
    const chair = (x, c) => `<g transform="translate(${x} 0)">
      <path d="M40 60 q-6 0 -6 8 l10 78 q2 10 12 10 h40 l-8 -16 h-30z" fill="${c}"/>
      <rect x="44" y="134" width="70" height="18" rx="9" fill="${c}"/>
      <path d="M110 140 l42 18 l-4 10 l-44 -16z" fill="${shade(c, -0.2)}"/>
      <rect x="50" y="122" width="58" height="8" rx="4" fill="#0b1b33" opacity=".35"/>
      <rect x="38" y="62" width="22" height="18" rx="6" fill="#f2efe8"/>
      <rect x="60" y="176" width="8" height="16" fill="#3a4357"/><rect x="100" y="176" width="8" height="16" fill="#3a4357"/>
      <path d="M150 170 h28 l4 6 h-36z" fill="#3a4357"/></g>`;
    return scene("#28304a", `<rect width="320" height="200" fill="url(#wbg)"/>
      <rect x="0" y="0" width="320" height="34" fill="#efe9df"/><rect x="0" y="34" width="320" height="5" fill="#d7cfc1"/>
      ${WIN(30, 64, 18, 32)}${WIN(118, 64, 18, 32)}${WIN(206, 64, 18, 32)}${WIN(290, 64, 18, 32)}
      <rect y="186" width="320" height="14" fill="#3d3a4a"/>
      ${chair(-6, "#6a5a8e")}${chair(140, "#6a5a8e")}
      <rect x="248" y="112" width="34" height="24" rx="3" fill="#0b1b33"/><rect x="251" y="115" width="28" height="18" rx="2" fill="#3f7fd6"/>
      <circle cx="226" cy="58" r="10" fill="#f4b860" opacity=".2"/>`,
      `<linearGradient id="wbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6f1e8"/><stop offset="1" stop-color="#bdb3c9"/></linearGradient>`);
  }

  // Business: a lie-flat pod seen from above-front: shell, flat bed, side console, lamp, screen
  function business() {
    return scene("#0f2238", `<rect width="320" height="200" fill="url(#jbg)"/>
      <path d="M20 30 h280 v150 h-280z" fill="#203854" opacity=".35"/>
      <path d="M44 40 h232 q14 0 14 14 v120 h-260 v-120 q0 -14 14 -14z" fill="#d8cbb5"/>
      <path d="M58 52 h204 v118 h-204z" fill="#efe6d6"/>
      <rect x="70" y="110" width="150" height="40" rx="10" fill="#1f3b5c"/>
      <rect x="78" y="114" width="50" height="32" rx="8" fill="#f6f2ea"/>
      <rect x="132" y="118" width="84" height="26" rx="6" fill="#28507d"/>
      <rect x="226" y="68" width="30" height="94" rx="6" fill="#b49d78"/>
      <rect x="232" y="76" width="18" height="12" rx="3" fill="#0b1b33"/><circle cx="241" cy="100" r="4" fill="#f4b860"/>
      <rect x="232" y="112" width="18" height="3" rx="1.5" fill="#8a7553"/><rect x="232" y="119" width="18" height="3" rx="1.5" fill="#8a7553"/>
      <rect x="90" y="58" width="96" height="40" rx="4" fill="#0b1b33"/><rect x="94" y="62" width="88" height="32" rx="3" fill="url(#jscr)"/>
      <path d="M68 86 q-10 -18 4 -30" stroke="#8a7553" stroke-width="3" fill="none"/><circle cx="74" cy="56" r="5" fill="#ffe3a8"/><circle cx="74" cy="56" r="16" fill="#ffd27a" opacity=".18"/>
      ${WIN(24, 70, 12, 26)}${WIN(24, 112, 12, 26)}`,
      `<linearGradient id="jbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#18304d"/><stop offset="1" stop-color="#0a1626"/></linearGradient>
       <linearGradient id="jscr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f7de1"/><stop offset="1" stop-color="#f4b860"/></linearGradient>`);
  }

  // First: a private suite with sliding door, made-up bed, wide screen, window, glass on the side table
  function first() {
    return scene("#1a1410", `<rect width="320" height="200" fill="url(#fbg)"/>
      <rect x="0" y="0" width="320" height="22" fill="#2a2018"/>
      <rect x="16" y="30" width="250" height="160" rx="10" fill="#3b2c20"/>
      <rect x="22" y="36" width="238" height="148" rx="7" fill="#f3e7d3"/>
      ${WIN(36, 56, 16, 30)}${WIN(36, 100, 16, 30)}
      <rect x="64" y="46" width="120" height="58" rx="4" fill="#120d09"/><rect x="68" y="50" width="112" height="50" rx="3" fill="url(#fscr)"/>
      <rect x="196" y="50" width="52" height="54" rx="6" fill="#c7a46a"/><rect x="202" y="58" width="40" height="4" rx="2" fill="#8f6f3c"/><rect x="202" y="68" width="40" height="4" rx="2" fill="#8f6f3c"/>
      <path d="M60 128 h180 q10 0 10 10 v36 h-200 v-36 q0 -10 10 -10z" fill="#ffffff"/>
      <path d="M60 128 h180 q10 0 10 10 v8 h-200 v-8 q0 -10 10 -10z" fill="#e9dcc6"/>
      <rect x="64" y="134" width="40" height="18" rx="7" fill="#f8f3ea" stroke="#e2d4bd"/>
      <path d="M130 146 h120 v28 h-120z" fill="#9b2f3d" opacity=".9"/>
      <path d="M212 108 l6 0 l-1 12 a3 3 0 0 1 -4 0z" fill="#fff6d8" stroke="#d8c08a" stroke-width=".8"/><rect x="214.5" y="120" width="1" height="6" fill="#d8c08a"/><rect x="211" y="126" width="8" height="1.5" fill="#d8c08a"/>
      <rect x="268" y="30" width="44" height="160" rx="6" fill="#4a3727"/><rect x="274" y="90" width="4" height="30" rx="2" fill="#d2b37a"/>
      <circle cx="160" cy="16" r="40" fill="#ffd27a" opacity=".08"/>`,
      `<linearGradient id="fbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2118"/><stop offset="1" stop-color="#120d09"/></linearGradient>
       <linearGradient id="fscr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1b33"/><stop offset=".6" stop-color="#2f7de1"/><stop offset="1" stop-color="#f4b860"/></linearGradient>`);
  }

  function scene(bg, body, defs) {
    return `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>${defs || ""}</defs><rect width="320" height="200" fill="${bg}"/>${body}</svg>`;
  }

  const CABIN_ART = { Y: economy, W: premium, J: business, F: first };
  const cabin = (c) => (CABIN_ART[c] || economy)();

  window.Art = { aircraft, cabin, SHAPES, shade };
})();
