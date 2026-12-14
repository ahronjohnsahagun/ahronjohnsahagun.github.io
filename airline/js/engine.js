/* Lakbay demo engine: reference data, sample schedules, fares and bookings.
   ---------------------------------------------------------------------------
   Everything here is DEMONSTRATION DATA. Schedules and fares are generated
   deterministically from real airport coordinates, time zones and airline hubs,
   so the same search always returns the same flights, but none of them are
   live offers. Swap `Engine.search` for a real provider (e.g. an NDC or GDS
   API) to go live; the rest of the app only depends on the itinerary shape. */
(function () {
  "use strict";

  /* ---------- Small utilities ---------- */
  const R = 6371; // km
  const rad = (d) => (d * Math.PI) / 180;
  function distKm(a, b) {
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function hash(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = typeof seed === "number" ? seed : hash(seed);
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

  /* ---------- Countries (names from the browser's ISO-3166 data, never hand-typed) ---------- */
  const ISO = ("AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW").split(" ");
  let dn = null;
  try { dn = new Intl.DisplayNames(["en"], { type: "region" }); } catch (e) { /* very old browser */ }
  const FALLBACK_NAMES = { XK: "Kosovo" };
  const countryName = (cc) => {
    if (FALLBACK_NAMES[cc]) return FALLBACK_NAMES[cc];
    try { const n = dn && dn.of(cc); if (n && n !== cc) return n; } catch (e) {}
    return cc;
  };
  const flagEmoji = (cc) => cc.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
  const COUNTRIES = ISO.map((cc) => ({ cc, name: countryName(cc) })).sort((a, b) => a.name.localeCompare(b.name));
  const COUNTRY = Object.fromEntries(COUNTRIES.map((c) => [c.cc, c.name]));

  /* ---------- Airports ---------- */
  const AIRPORTS = (window.AIRPORTS_RAW || []).map((r) => ({
    code: r[0], name: r[1], city: r[2], cc: r[3], lat: r[4], lon: r[5], tz: r[6], tier: r[7],
    country: COUNTRY[r[3]] || r[3], icao: (window.ICAO_AIRPORT || {})[r[0]] || null
  }));
  const AP = Object.fromEntries(AIRPORTS.map((a) => [a.code, a]));
  const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  AIRPORTS.forEach((a) => { a.key = fold(`${a.code} ${a.city} ${a.name} ${a.country} ${a.cc}`); });
  const COUNTRIES_WITH_AIRPORTS = new Set(AIRPORTS.map((a) => a.cc));

  /* Search by IATA code, city, airport name or country. Exact code first, then city / country matches. */
  function searchAirports(q, limit = 40) {
    const s = fold(q.trim());
    if (!s) return [];
    const words = s.split(/\s+/);
    const out = [];
    for (const a of AIRPORTS) {
      if (!words.every((w) => a.key.includes(w))) continue;
      let score = 50 - a.tier * 3;
      if (a.code.toLowerCase() === s) score += 100;
      else if (fold(a.city).startsWith(s)) score += 40;
      else if (fold(a.country).startsWith(s)) score += 25;
      else if (a.code.toLowerCase().startsWith(s)) score += 30;
      out.push([score, a]);
    }
    out.sort((x, y) => y[0] - x[0] || x[1].city.localeCompare(y[1].city));
    return out.slice(0, limit).map((x) => x[1]);
  }
  /* Countries in the ISO list that match the query but have no airport in the demo dataset */
  function unavailableCountries(q) {
    const s = fold(q.trim());
    if (s.length < 3) return [];
    return COUNTRIES.filter((c) => !COUNTRIES_WITH_AIRPORTS.has(c.cc) && fold(c.name).includes(s)).slice(0, 3);
  }

  /* ---------- Airlines ---------- */
  const AIRLINES = (window.AIRLINES_RAW || []).map((r) => ({
    code: r[0], name: r[1], cc: r[2], region: r[3], hubs: r[4], model: r[5], alliance: r[6], color: r[7], cabins: r[8],
    country: COUNTRY[r[2]] || r[2], icao: (window.ICAO_AIRLINE || {})[r[0]] || null
  }));
  const AL = Object.fromEntries(AIRLINES.map((a) => [a.code, a]));

  /* ---------- Aircraft, fleets and cabin configurations (js/data/fleet.js) ---------- */
  const TYPES = Object.fromEntries(Object.entries(window.AIRCRAFT || {}).map(([id, r]) => [id, {
    id, maker: r[0], family: r[1], variant: r[2], category: r[3], icao: r[4], range: r[5], shape: r[6],
    name: r[2].startsWith(r[0]) ? r[2] : `${r[0] === "De Havilland Canada" ? "De Havilland" : r[0]} ${r[2]}`
  }]));
  const CONFIGS = window.CABIN_CONFIGS || {};
  const CABIN_ORDER = ["F", "J", "W", "Y"];
  const configCabins = (cid) => (CONFIGS[cid] ? CONFIGS[cid].cabins.map((c) => c.c) : []);
  function seatCount(cid) {
    const out = {};
    (CONFIGS[cid] ? CONFIGS[cid].cabins : []).forEach((c) => { out[c.c] = (c.rows[1] - c.rows[0] + 1 - (c.skip || 0)) * c.groups.join("").length; });
    return out;
  }
  const STATUS = { a: "Active", o: "On order", r: "Retired" };
  AIRLINES.forEach((A) => {
    const raw = (window.FLEETS_RAW || {})[A.code] || "";
    A.fleet = raw.split(/\s+/).filter(Boolean).map((t) => { const [id, st, cfg] = t.split(":"); return { id, type: TYPES[id], status: STATUS[st] || st, config: cfg }; }).filter((f) => f.type && CONFIGS[f.config]);
    A.active = A.fleet.filter((f) => f.status === "Active");
    A.cabins = CABIN_ORDER.filter((c) => A.active.some((f) => configCabins(f.config).includes(c))).join("");
    A.maxRange = Math.max(0, ...A.active.map((f) => f.type.range));
  });
  const rangeOf = (a) => a.maxRange;
  const SIZE = { tp: 0, rj: 0, nb: 1, wb: 2, quad: 2, a380: 2, b747: 2 };
  /* Deterministic aircraft assignment: an active type in this airline's fleet that has the range and the cabin */
  function pickAircraft(A, X, Y, cabin) {
    const d = distKm(X, Y);
    const ok = A.active.filter((f) => f.type.range >= d * 1.04);
    if (!ok.length) return null;
    const want = d < 900 ? 0 : d < 3800 ? 1 : 2;
    let pool = ok.filter((f) => SIZE[f.type.shape] === want);
    if (!pool.length && want === 0) pool = ok.filter((f) => SIZE[f.type.shape] === 1);
    if (!pool.length) pool = ok.filter((f) => SIZE[f.type.shape] === (want === 2 ? 1 : 2));
    if (!pool.length) pool = ok;
    const pickd = pool[hash(A.code + X.code + Y.code) % pool.length];
    // the natural aircraft for the route decides which cabins exist; we never swap aircraft to fit a cabin
    return !cabin || configCabins(pickd.config).includes(cabin) ? pickd : null;
  }

  /* Cabotage groups: airports in the same group count as domestic */
  const GROUP = { GU: "US", MP: "US", PR: "US" };
  const grp = (cc) => GROUP[cc] || cc;

  /* Can airline A plausibly operate a nonstop X -> Y (sample-data rules, not a real network)? */
  function canFly(A, X, Y, cabin) {
    const d = distKm(X, Y);
    if (d < 120 || d > rangeOf(A)) return false;
    if (!pickAircraft(A, X, Y, cabin)) return false;
    const dom = grp(X.cc) === grp(Y.cc);
    if (dom && grp(X.cc) !== grp(A.cc)) return false;              // no foreign carriers on domestic routes
    const hX = A.hubs.includes(X.code), hY = A.hubs.includes(Y.code);
    if (!hX && !hY) return dom && A.model === "lcc" && X.tier <= 2 && Y.tier <= 2 && d < 2200; // point-to-point LCC
    const hub = hX ? X : Y, other = hX ? Y : X;
    if (hub.tier > 1 && d > 5000 && !(hX && hY)) return false;      // secondary hubs don't run long-haul
    if (hub.tier > 2 && d > 2500) return false;
    if (grp(other.cc) === grp(A.cc)) return true;                     // home-country spoke
    if (other.tier === 1) return true;
    if (other.tier === 2) return d <= (A.model === "lcc" ? rangeOf(A) : 9000);
    return d <= 3200 && A.model !== "lcc" ? (hash(A.code + other.code) % 3 === 0) : false;   // a few regional spokes
  }

  const carriersFor = (X, Y, cabin) => AIRLINES.filter((A) => A.cabins.includes(cabin) && canFly(A, X, Y, cabin));
  const HUBS = [...new Set(AIRLINES.flatMap((a) => a.hubs))].map((c) => AP[c]).filter(Boolean);
  /* Global network carriers get a small ranking boost so classic connections (via DXB, SIN, DOH, IST…) surface first */
  const MAJOR = new Set("EK QR SQ CX EY TK LH BA AF KL QF NH JL KE UA AA DL AC LX ET".split(" "));
  const bias = (A, O, D) => (MAJOR.has(A.code) ? -700 : 0) + (A.cc === O.cc || A.cc === D.cc ? -900 : 0) + (A.model === "lcc" ? 300 : 0);

  /* ---------- Time zones: everything is stored in UTC and shown in each airport's local time ---------- */
  const fmtCache = {};
  function partsFmt(tz) {
    return fmtCache[tz] || (fmtCache[tz] = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
    }));
  }
  function tzOffsetMin(tz, ms) {
    try {
      const p = {}; partsFmt(tz).formatToParts(new Date(ms)).forEach((x) => { p[x.type] = x.value; });
      const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
      return Math.round((asUtc - Math.floor(ms / 60000) * 60000) / 60000);
    } catch (e) { return 0; }
  }
  /* Local wall-clock time at an airport -> UTC ms */
  function zonedToUtc(dateStr, minutes, tz) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const guess = Date.UTC(y, m - 1, d, 0, minutes);
    let off = tzOffsetMin(tz, guess);
    let utc = guess - off * 60000;
    const off2 = tzOffsetMin(tz, utc);
    if (off2 !== off) utc = guess - off2 * 60000;
    return utc;
  }
  function local(ms, tz) {
    const off = tzOffsetMin(tz, ms);
    const t = new Date(ms + off * 60000);
    return { y: t.getUTCFullYear(), mo: t.getUTCMonth(), d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes(), wd: t.getUTCDay(), off };
  }
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const two = (n) => String(n).padStart(2, "0");
  const fmtTime = (ms, tz) => { const l = local(ms, tz); return `${two(l.h)}:${two(l.mi)}`; };
  const fmtDate = (ms, tz, long) => { const l = local(ms, tz); return long ? `${WD[l.wd]}, ${l.d} ${MON[l.mo]} ${l.y}` : `${WD[l.wd]}, ${l.d} ${MON[l.mo]}`; };
  const localDateKey = (ms, tz) => { const l = local(ms, tz); return `${l.y}-${two(l.mo + 1)}-${two(l.d)}`; };
  const dayDiff = (a, b) => Math.round((Date.UTC(...b.split("-").map((v, i) => i === 1 ? v - 1 : +v)) - Date.UTC(...a.split("-").map((v, i) => i === 1 ? v - 1 : +v))) / 86400000);
  const fmtDur = (min) => `${Math.floor(min / 60)}h ${two(min % 60)}m`;
  const gmt = (tz, ms) => { const o = tzOffsetMin(tz, ms); const s = o < 0 ? "−" : "+"; const a = Math.abs(o); return `GMT${s}${Math.floor(a / 60)}${a % 60 ? ":" + two(a % 60) : ""}`; };
  const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
  const addDays = (key, n) => { const [y, m, d] = key.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return `${t.getUTCFullYear()}-${two(t.getUTCMonth() + 1)}-${two(t.getUTCDate())}`; };

  /* Block time from great-circle distance: climb/descent allowance + cruise, with a small jet-stream effect */
  function blockMinutes(X, Y) {
    const d = distKm(X, Y);
    let dl = Y.lon - X.lon; if (dl > 180) dl -= 360; if (dl < -180) dl += 360;
    const wind = 1 - 0.045 * Math.sign(dl) * Math.min(1, Math.abs(dl) / 40);   // eastbound a little faster
    const cruise = d < 1000 ? 640 : d < 3000 ? 760 : 840;
    return Math.round(((d / cruise) * 60 * wind + (d < 1000 ? 28 : 38)) / 5) * 5;
  }

  /* ---------- Fares (Philippine peso is the transaction currency of the demo) ---------- */
  const CABINS = {
    Y: { name: "Economy", mult: 1 },
    W: { name: "Premium Economy", mult: 1.65 },
    J: { name: "Business", mult: 3.4 },
    F: { name: "First Class", mult: 6.2 }
  };
  function baggage(A, cabin) {
    if (A.model === "lcc" && cabin === "Y") return { cabin: "7 kg", checked: "Not included", short: "7 kg cabin bag" };
    const c = { Y: "1 × 23 kg", W: "2 × 23 kg", J: "2 × 32 kg", F: "3 × 32 kg" }[cabin];
    return { cabin: cabin === "Y" || cabin === "W" ? "7 kg" : "2 × 7 kg", checked: c, short: `${c} checked` };
  }
  /* Lead-time fare tiers of the sample fare model (exposed so the price-outlook feature reads the same numbers) */
  const leadFactor = (days) => (days < 7 ? 1.38 : days < 21 ? 1.16 : days > 90 ? 0.9 : 1);
  function demand(dateKey) {
    const days = dayDiff(todayKey(), dateKey);
    let f = leadFactor(days);
    const [y, m, d] = dateKey.split("-").map(Number);
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (wd === 5 || wd === 0) f *= 1.06;
    if ((m === 12 && d >= 18) || (m === 1 && d <= 3) || (m === 4 && d <= 10)) f *= 1.18;   // holidays
    return f;
  }

  /* ---------- Search: nonstop, one-stop (online or interline) and, if needed, two-stop itineraries ---------- */
  const optCache = new Map();
  function routeOptions(O, D, cabin) {
    const key = `${O.code}|${D.code}|${cabin}`;
    if (!optCache.has(key)) optCache.set(key, buildOptions(O, D, cabin));
    return optCache.get(key);
  }
  function buildOptions(O, D, cabin) {
    const dOD = distKm(O, D);
    const opts = [];
    carriersFor(O, D, cabin).forEach((A) => opts.push({ legs: [[A, O, D]], score: dOD }));

    const one = [];
    for (const H of HUBS) {
      if (H.code === O.code || H.code === D.code) continue;
      const d1 = distKm(O, H), d2 = distKm(H, D);
      if (d1 + d2 > dOD * 1.42 + 900) continue;
      const c1 = carriersFor(O, H, cabin), c2 = carriersFor(H, D, cabin);
      if (!c1.length || !c2.length) continue;
      const same = c1.filter((a) => c2.includes(a));
      const pair = same.length ? same.map((a) => [a, a]) : [[c1.find((a) => a.hubs.includes(H.code)) || c1[0], c2.find((a) => a.hubs.includes(H.code)) || c2[0]]];
      pair.forEach(([a1, a2]) => one.push({ legs: [[a1, O, H], [a2, H, D]], score: d1 + d2 + (a1 === a2 ? 0 : 900) + bias(a1, O, D) + (H.tier > 1 ? 600 : 0) }));
    }
    one.sort((a, b) => a.score - b.score);
    const maxOpts = opts.length >= 3 ? opts.length + 7 : 16;
    const seen = new Set();
    for (const o of one) {
      const k = o.legs.map((l) => l[0].code).join("-") + o.legs[0][2].code;
      const kc = o.legs.map((l) => l[0].code).join("-");
      if (seen.has(k) || seen.has(kc)) continue;
      seen.add(k); seen.add(kc);
      opts.push(o);
      if (opts.length >= maxOpts) break;
    }

    if (opts.length < 3) {   // two-stop: home carrier to a hub, then a long-haul carrier onward
      const two = [];
      const near = HUBS.filter((H) => H.code !== O.code && H.code !== D.code && carriersFor(O, H, cabin).length);
      const far = HUBS.filter((H) => H.code !== D.code && H.code !== O.code && carriersFor(H, D, cabin).length).sort((a, b) => distKm(a, D) - distKm(b, D)).slice(0, 5);
      for (const H1 of near) for (const H2 of far) {
        if (H1.code === H2.code) continue;
        const c = carriersFor(H1, H2, cabin);
        if (!c.length) continue;
        const total = distKm(O, H1) + distKm(H1, H2) + distKm(H2, D);
        if (total > dOD * 1.7 + 1500) continue;
        const c0 = carriersFor(O, H1, cabin), c3 = carriersFor(H2, D, cabin);
        const best = (list, H) => list.find((a) => a.hubs.includes(H.code)) || list[0];
        two.push({ legs: [[best(c0, H1), O, H1], [best(c, H1), H1, H2], [best(c3, H2), H2, D]], score: total + 2000 + bias(c[0], O, D) });
      }
      const seen2 = new Set();
      two.sort((a, b) => a.score - b.score).forEach((o) => {
        const k = o.legs[1][0].code;
        if (seen2.has(k) || seen2.size >= 5) return;
        seen2.add(k); opts.push(o);
      });
    }
    return opts;
  }

  function flightNumber(A, X, Y, k) {
    const h = hash(A.code + X.code + Y.code);
    const base = A.model === "lcc" ? 100 + (h % 800) : (distKm(X, Y) > 5000 ? 1 + (h % 120) : 200 + (h % 700));
    return `${A.code} ${base + k * 2}`;
  }
  /* Sample fare for one adult on an itinerary in a cabin (before taxes) */
  function cabinFare(baseY, cabin) { return Math.round((baseY * CABINS[cabin].mult) / 10) * 10; }

  /* Build concrete dated itineraries for one direction (memoised: results are deterministic) */
  const searchCache = new Map();
  function search(q) {
    const key = `${q.from}|${q.to}|${q.date}|${q.cabin || "Y"}`;
    if (!searchCache.has(key)) { if (searchCache.size > 400) searchCache.clear(); searchCache.set(key, doSearch(q)); }
    const r = searchCache.get(key);
    return Object.assign({}, r, { flights: r.flights.map((f) => JSON.parse(JSON.stringify(f))) });
  }
  /* Lowest sample adult fare for a date (used by the fare calendar and the flexible-date strip) */
  function lowestFare(from, to, date, cabin) {
    const key = `${from}|${to}|${date}|${cabin || "Y"}`;
    if (!searchCache.has(key)) search({ from, to, date, cabin });
    const fl = searchCache.get(key).flights;
    return fl.length ? Math.min(...fl.map((f) => f.adult)) : null;
  }
  /* Re-price an itinerary in another cabin it offers (cabin step) */
  function withCabin(it, cabin) {
    if (!it.fares[cabin]) return it;
    return Object.assign({}, it, { cabin, adult: it.fares[cabin], baggage: baggage(AL[it.carrier], cabin), refundable: !it.lcc && cabin !== "Y" });
  }
  function doSearch(q) {
    const O = AP[q.from], D = AP[q.to];
    if (!O || !D) return { error: "unknown-airport", flights: [] };
    if (O.code === D.code) return { error: "same-airport", flights: [] };
    if (distKm(O, D) < 120) return { error: "too-close", flights: [] };
    const cabin = q.cabin || "Y";
    const options = routeOptions(O, D, cabin);
    const flights = [];
    const dm = demand(q.date);
    options.forEach((opt, oi) => {
      const r = rng(`${q.date}|${opt.legs.map((l) => l[0].code + l[1].code + l[2].code).join(",")}`);
      const n = opt.legs.length === 1 ? 1 + Math.floor(r() * (opt.legs[0][0].model === "lcc" ? 2.6 : 2.2)) : 1 + (r() < 0.45 ? 1 : 0);
      const slots = [];
      for (let k = 0; k < n; k++) {
        let start = Math.round((5 * 60 + r() * 18 * 60) / 5) * 5;        // 05:00–23:00
        if (slots.some((s) => Math.abs(s - start) < 150)) continue;
        slots.push(start);
        const segs = [];
        let t = zonedToUtc(q.date, start, O.tz);
        opt.legs.forEach(([A, X, Y], li) => {
          if (li > 0) {
            const lay = Math.round((70 + r() * (opt.legs.length > 2 ? 200 : 260)) / 5) * 5;
            t += lay * 60000;
          }
          const dur = blockMinutes(X, Y);
          const ac = pickAircraft(A, X, Y, cabin);
          const seg = { carrier: A.code, flight: flightNumber(A, X, Y, k), from: X.code, to: Y.code, dep: t, arr: t + dur * 60000, dur,
            type: ac.id, config: ac.config, aircraft: ac.type.name };
          segs.push(seg);
          t = seg.arr;
        });
        const total = Math.round((segs[segs.length - 1].arr - segs[0].dep) / 60000);
        const lead = AL[segs[0].carrier];
        const lcc = segs.every((s) => AL[s.carrier].model === "lcc");
        const flown = segs.reduce((s, g) => s + distKm(AP[g.from], AP[g.to]), 0);
        let baseY = (1500 + 4.6 * Math.pow(flown, 0.985)) * dm;
        baseY *= lcc ? 0.62 : 1;
        baseY *= segs.length === 1 ? 1.08 : segs.length === 2 ? 0.93 : 0.88;
        baseY *= 0.88 + r() * 0.26;
        // cabins offered on every segment of this itinerary, cheapest first
        const cabins = ["Y", "W", "J", "F"].filter((c) => segs.every((g) => configCabins(g.config).includes(c)));
        const fares = Object.fromEntries(cabins.map((c) => [c, cabinFare(baseY, c)]));
        flights.push({
          id: `${q.from}-${q.to}-${q.date}-${oi}-${k}`,
          from: O.code, to: D.code, date: q.date, cabin, cabins, fares, segs, stops: segs.length - 1, duration: total,
          carrier: lead.code, lcc, adult: fares[cabin], seatsLeft: 2 + Math.floor(r() * 9),
          baggage: baggage(lead, cabin), refundable: !lcc && cabin !== "Y"
        });
      }
    });
    return { flights, origin: O, dest: D, cabin, demoData: true };
  }

  /* ---------- Pricing for a set of chosen itineraries ---------- */
  const BAG_FEE = 2400;   // one extra checked bag (23 kg), PHP
  function price(itins, pax, extras = {}) {
    const lines = [];
    let base = 0, taxes = 0, surcharges = 0, add = 0;
    itins.forEach((it) => {
      const segN = it.segs.length;
      const lcc = it.lcc;
      const yFare = it.fares && it.fares.Y ? it.fares.Y : it.adult;
      [["Adult", pax.adults, 1], ["Child", pax.children, 0.75], ["Infant", pax.infants, 0.1]].forEach(([label, n, f]) => {
        if (!n) return;
        const unit = Math.round((it.adult * f) / 10) * 10;
        const yUnit = Math.min(unit, Math.round((yFare * f) / 10) * 10);
        base += unit * n;
        const tUnit = label === "Infant" ? Math.round(unit * 0.25) : Math.round(unit * 0.09 + 480 * segN);
        const sUnit = lcc || label === "Infant" ? 0 : Math.round(unit * 0.05);
        taxes += tUnit * n; surcharges += sUnit * n;
        lines.push({ group: `${it.from} → ${it.to}`, label: `${label} base fare`, qty: n, unit: yUnit, amount: yUnit * n, kind: "base" });
        if (unit > yUnit) lines.push({ group: `${it.from} → ${it.to}`, label: `${label} cabin difference · ${CABINS[it.cabin].name}`, qty: n, unit: unit - yUnit, amount: (unit - yUnit) * n, kind: "base" });
      });
    });
    lines.push({ label: "Taxes & government fees", qty: 1, unit: taxes, amount: taxes, kind: "tax" });
    if (surcharges) lines.push({ label: "Carrier-imposed surcharges", qty: 1, unit: surcharges, amount: surcharges, kind: "tax" });
    (extras.seatLines || []).forEach((l) => { add += l.fee; lines.push({ label: `Seat ${l.seat} · ${l.kind}`, group: `${l.flight} · ${l.pax}`, qty: 1, unit: l.fee, amount: l.fee, kind: "seat" }); });
    const bags = extras.bags || 0;
    if (bags) { const u = BAG_FEE; add += bags * u; lines.push({ label: "Extra checked bag (23 kg)", qty: bags, unit: u, amount: bags * u, kind: "extra" }); }
    const svc = 250;
    add += svc; lines.push({ label: "Booking service fee", qty: 1, unit: svc, amount: svc, kind: "extra" });
    return { base, taxes: taxes + surcharges, extras: add, total: base + taxes + surcharges + add, lines, currency: "PHP" };
  }
  const adultFareTotal = (it, pax) => price([it], pax).total;

  /* ---------- Seat maps, generated from the segment's cabin configuration ---------- */
  const SEAT_TYPES = {
    std: { label: "Standard", fee: { Y: 350 }, info: "Standard seat" },
    preferred: { label: "Preferred", fee: { Y: 650 }, info: "Forward cabin, quicker to deplane" },
    legroom: { label: "Extra legroom", fee: { Y: 1200, W: 0 }, info: "Bulkhead row with extra legroom" },
    exit: { label: "Exit row", fee: { Y: 1200 }, info: "Exit row: extra legroom. Adults only, able to assist in an emergency" },
    premium: { label: "Included", fee: {}, info: "Seat selection included with this cabin" }
  };
  const seatFee = (type, cabin) => (SEAT_TYPES[type] && SEAT_TYPES[type].fee[cabin]) || 0;
  function seatMap(seg) {
    const cfg = CONFIGS[seg.config];
    if (!cfg) return null;
    const r = rng(`seat|${seg.flight}|${seg.dep}`);
    const sections = cfg.cabins.map((cab, ci) => {
      const letters = cab.groups.join("");
      const rows = [];
      for (let n = cab.rows[0]; n <= cab.rows[1]; n++) {
        if (n === 13 && cab.c === "Y") continue;                     // many airlines skip row 13
        const exit = cab.exits.includes(n);
        const first = n === cab.rows[0];
        const seats = cab.groups.map((g, gi) => g.split("").map((L, li) => {
          const pos = (gi === 0 && li === 0) || (gi === cab.groups.length - 1 && li === g.length - 1) ? "Window"
            : li === 0 || li === g.length - 1 ? "Aisle" : "Middle";
          const type = cab.c !== "Y" ? "premium" : exit ? "exit" : first ? "legroom" : n < cab.rows[0] + 6 ? "preferred" : "std";
          const busy = cab.c === "Y" ? 0.5 : cab.c === "W" ? 0.4 : 0.35;
          return { id: `${n}${L}`, row: n, letter: L, pos, type, cabin: cab.c, taken: r() < busy, fee: seatFee(type, cab.c) };
        }));
        rows.push({ n, exit, groups: seats });
      }
      return { cabin: cab.c, name: CABINS[cab.c].name, seat: cab.seat, pitch: cab.pitch, layout: cab.groups.map((g) => g.length).join("-"), letters, groups: cab.groups, rows, index: ci };
    });
    return { config: seg.config, name: cfg.name, sections, type: TYPES[seg.type] };
  }

  /* ---------- Bookings (simulated; stored in this browser only) ---------- */
  const KEY = "lakbay.bookings.v1";
  const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  function newPNR() {
    const used = new Set(listBookings().map((b) => b.pnr));
    let p;
    do { p = Array.from({ length: 6 }, (_, i) => i === 0 ? LETTERS[Math.floor(Math.random() * LETTERS.length)] : (LETTERS + "23456789")[Math.floor(Math.random() * 32)]).join(""); }
    while (used.has(p));
    return p;
  }
  const ticketNo = (pnr, i) => `000-${String(hash(pnr + i) % 1e10).padStart(10, "0")}`;
  function listBookings() {
    try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return memBookings; }
  }
  let memBookings = [];
  function saveBookings(list) {
    memBookings = list;
    try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
  }
  const getBooking = (pnr) => listBookings().find((b) => b.pnr === String(pnr).toUpperCase());
  function addBooking(b) { const l = listBookings(); l.unshift(b); saveBookings(l); }
  function updateBooking(pnr, patch) { const l = listBookings().map((b) => b.pnr === pnr ? Object.assign({}, b, patch) : b); saveBookings(l); }

  /* ---------- Display currency (fixed indicative rates; the demo transaction currency is PHP) ---------- */
  const RATES_PER_USD = { PHP: 58.5, USD: 1, EUR: 0.92, GBP: 0.79, JPY: 150, KRW: 1380, SGD: 1.34, HKD: 7.8, AUD: 1.52, AED: 3.6725, THB: 34.5 };
  const CUR_SYMBOL = { PHP: "₱", USD: "$", EUR: "€", GBP: "£", JPY: "¥", KRW: "₩", SGD: "S$", HKD: "HK$", AUD: "A$", AED: "AED ", THB: "฿" };
  const convert = (php, cur) => (php / RATES_PER_USD.PHP) * RATES_PER_USD[cur];
  function money(php, cur = "PHP", opts = {}) {
    const v = convert(php, cur);
    const dp = cur === "JPY" || cur === "KRW" ? 0 : opts.cents ? 2 : 0;
    return (CUR_SYMBOL[cur] || cur + " ") + v.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
  }

  window.Engine = {
    AIRPORTS, AP, AIRLINES, AL, COUNTRIES, COUNTRY, CABINS, SEAT_TYPES, RATES_PER_USD, CUR_SYMBOL, TYPES, CONFIGS,
    countryName, flagEmoji, searchAirports, unavailableCountries, distKm, blockMinutes, configCabins, seatCount, pickAircraft,
    search, lowestFare, withCabin, price, adultFareTotal, seatMap, seatFee, baggage, canFly,
    fmtTime, fmtDate, fmtDur, localDateKey, dayDiff, gmt, todayKey, addDays, tzOffsetMin, zonedToUtc,
    newPNR, ticketNo, listBookings, getBooking, addBooking, updateBooking, money, convert, hash, rng,
    leadFactor, BAG_FEE, fold, local, HUBS
  };
})();
