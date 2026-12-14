/* Lakbay Brain: the "intelligence" layer of the demo (no server, no API key; everything runs in the browser).
   ---------------------------------------------------------------------------
   1. parseTrip      natural-language trip request  ->  search + filters + priority  ("Manila to Tokyo next Friday, 2 adults, business, nonstop under 40k")
   2. analyze/picks  multi-factor flight scoring with plain-language reasons, connection-risk checks and "true cost" (bags)
   3. priceInsight   how good is this fare compared with nearby dates, and when does the sample fare model step up
   4. learn/profile  tiny on-device preference memory (what you tend to pick), shown to you and resettable
   5. autoSeats      seat assistant: keeps groups together, honours window/aisle/legroom/free-only and exit-row rules
   6. tripCheck      pre-booking advisories (split seating, tight connections, late arrivals, bag surprises)
   Pure functions on top of window.Engine: they can be run and tested in Node (see tools/test-brain.mjs).
   Everything here explains itself: each score has reasons, each parse is shown back as chips before it is used. */
(function () {
  "use strict";
  const E = window.Engine;
  const fold = E.fold;
  const two = (n) => String(n).padStart(2, "0");
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

  /* =====================================================================================
     1. NATURAL-LANGUAGE TRIP PARSER
     ===================================================================================== */
  const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  const NUMRE = "(\\d{1,3}|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";
  const num = (s) => (/^\d/.test(s) ? parseInt(s, 10) : NUM[s]);
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const MONRE = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
  const monIdx = (s) => MONTHS.indexOf(s.slice(0, 3));
  const WDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const WDRE = "(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)";
  const WDSHORT = "(?:sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)";

  const mk = (y, m, d) => `${y}-${two(m + 1)}-${two(d)}`;                       // m is 0-based
  const validYMD = (y, m, d) => { const t = new Date(Date.UTC(y, m, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m && t.getUTCDate() === d; };
  const parts = (k) => k.split("-").map(Number);
  const wdOf = (k) => { const [y, m, d] = parts(k); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
  function addMonths(k, n) { const [y, m, d] = parts(k); const t = new Date(Date.UTC(y, m - 1 + n, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return mk(t.getUTCFullYear(), t.getUTCMonth(), Math.min(d, last)); }
  /* a month/day without a year means the next time it occurs (never in the past) */
  function nextOccurrence(today, m, d, year) {
    const ty = parts(today)[0];
    if (year) return validYMD(year, m, d) ? mk(year, m, d) : null;
    for (const y of [ty, ty + 1]) if (validYMD(y, m, d) && mk(y, m, d) >= today) return mk(y, m, d);
    return null;
  }
  const normText = (t) => " " + fold(String(t || "")).replace(/[→⟶➝➔]|->|=>/g, " to ").replace(/[“”"()[\]!?;]/g, " ").replace(/\s+/g, " ") + " ";

  /* ---------- Places ---------- */
  const PLACE_ALIAS = { nyc: "JFK", ny: "JFK", la: "LAX", sf: "SFO", kl: "KUL", hk: "HKG", uae: "DXB", usa: "JFK", us: "JFK", america: "JFK", "u s": "JFK", "u s a": "JFK", uk: "LHR", england: "LHR", britain: "LHR", "great britain": "LHR", korea: "ICN", "south korea": "ICN", holland: "AMS", "the netherlands": "AMS", vegas: "LAS", "las vegas": "LAS", "bkk": "BKK", "saigon": "SGN", "ho chi minh": "SGN", "ho chi minh city": "SGN", "bombay": "BOM", "peking": "PEK", "burma": "RGN", "czechia": "PRG", "czech republic": "PRG", "dubai uae": "DXB", "abu dhabi uae": "AUH" };
  const COUNTRY_ALIAS = { usa: "US", "u s": "US", "u s a": "US", us: "US", america: "US", "united states of america": "US", uk: "GB", england: "GB", britain: "GB", "great britain": "GB", scotland: "GB", korea: "KR", "south korea": "KR", uae: "AE", holland: "NL", "the netherlands": "NL", czechia: "CZ", "czech republic": "CZ", russia: "RU", vietnam: "VN", turkiye: "TR", turkey: "TR", burma: "MM", laos: "LA" };
  const HUBCOUNT = {}; E.AIRLINES.forEach((a) => a.hubs.forEach((h) => { HUBCOUNT[h] = (HUBCOUNT[h] || 0) + 1; }));
  const bestOf = (list) => list.slice().sort((a, b) => a.tier - b.tier || (HUBCOUNT[b.code] || 0) - (HUBCOUNT[a.code] || 0) || a.code.localeCompare(b.code))[0];
  const COUNTRY_BY_NAME = {}; E.COUNTRIES.forEach((c) => { COUNTRY_BY_NAME[fold(c.name)] = c.cc; });
  const destOfCode = (code) => (window.DESTINATIONS || []).find((d) => d.code === code);
  const labelOf = (a) => `${a.city} (${a.code})`;

  /* phrase -> airport. `slot` is true when the phrase sits where a place must be (after "from" / "to"), which allows bare 3-letter codes. */
  const GENERIC = new Set("beach island city international airport national regional county field central north south east west new san santa saint port mount lake river bay valley park trip work home school town village hill mountain mountains sea ocean harbour harbor".split(" "));
  function resolvePlace(raw, slot, strict) {
    let p = fold(String(raw || "")).replace(/[.,]/g, " ").replace(/\s+/g, " ").trim();
    p = p.replace(/^(?:the|city of)\s+/, "").replace(/\s+(?:international|intl|airport|city)$/, "").trim();
    if (!p || p.length < 2) return null;
    const hit = (code, how) => { const a = E.AP[code]; return a ? { code, how, airport: a, label: labelOf(a) } : null; };
    if (PLACE_ALIAS[p]) return hit(PLACE_ALIAS[p], "alias");
    if (/^[a-z]{3}$/.test(p) && E.AP[p.toUpperCase()] && (slot || String(raw) === String(raw).toUpperCase())) return hit(p.toUpperCase(), "code");
    const dest = (window.DESTINATIONS || []).find((d) => fold(d.city) === p || d.id === p.replace(/\s+/g, ""));
    if (dest) return hit(dest.code, "city");
    const cities = E.AIRPORTS.filter((a) => fold(a.city) === p);
    if (cities.length) return hit(bestOf(cities).code, "city");
    const cc = COUNTRY_ALIAS[p] || COUNTRY_BY_NAME[p];
    if (cc) {
      const inCountry = E.AIRPORTS.filter((a) => a.cc === cc);
      if (inCountry.length) { const d = (window.DESTINATIONS || []).find((x) => E.AP[x.code] && E.AP[x.code].cc === cc); const r = hit((d ? E.AP[d.code] : bestOf(inCountry)).code, "country"); r.country = E.countryName(cc); return r; }
    }
    if (slot && !strict && p.length >= 5 && !GENERIC.has(p) && !p.split(" ").every((w) => GENERIC.has(w))) {   // airport names and partial city names ("heathrow", "narita", "tokyo narita")
      const r = E.searchAirports(p, 1)[0];
      if (r && (fold(r.city).startsWith(p) || new RegExp(`\\b${p.replace(/[^a-z ]/g, "")}\\b`).test(fold(r.name)))) return hit(r.code, "fuzzy");
    }
    return null;
  }
  /* greedy phrase reader: the longest run of up to 4 words, starting at `i` (forward) or ending at `i` (backward), that is a known place */
  function readPlace(words, i, dir, strict) {
    for (let len = 4; len >= 1; len--) {
      const w = dir > 0 ? words.slice(i, i + len) : words.slice(Math.max(0, i - len + 1), i + 1);
      if (w.length !== len) continue;
      if (w.slice(0, -1).some((x) => /[,]$/.test(x))) continue;                         // a comma ends a place name
      const r = resolvePlace(w.join(" "), true, strict);
      if (r) return Object.assign(r, { len });
    }
    return null;
  }
  const AIRLINE_ALIAS = { pal: "PR", cebpac: "5J", "cebu pac": "5J", "cebu": "5J", airasia: "AK", "air asia": "AK", "air france": "AF", "klm": "KL", "ana": "NH", "jal": "JL", "sia": "SQ", "singapore air": "SQ", "cathay": "CX", "etihad": "EY", "qatar": "QR", "emirates": "EK", "turkish": "TK" };
  function resolveAirline(raw) {
    const p = fold(raw).replace(/[.,]/g, " ").replace(/\s+/g, " ").trim();
    if (!p || p.length < 2) return null;
    if (AIRLINE_ALIAS[p]) return E.AL[AIRLINE_ALIAS[p]] || null;
    const strip = (s) => fold(s).replace(/\(.*?\)/g, "").replace(/\b(airlines?|airways|air lines|aviation|aero|group)\b/g, "").replace(/\s+/g, " ").trim();
    const all = E.AIRLINES.filter((a) => fold(a.name) === p || strip(a.name) === p || strip(a.name) === strip(p));
    if (all.length) return all.slice().sort((a, b) => (E.AIRLINES.indexOf(a) - E.AIRLINES.indexOf(b)))[0];
    return null;
  }
  function readAirline(words, i) {
    for (let len = 4; len >= 1; len--) { const w = words.slice(i, i + len); if (w.length !== len || w.slice(0, -1).some((x) => /,$/.test(x))) continue; const a = resolveAirline(w.join(" ")); if (a) return { airline: a, len }; }
    return null;
  }

  /* ---------- The parser ---------- */
  const PAX_REL = "wife|husband|partner|spouse|girlfriend|boyfriend|gf|bf|wifey|hubby|fiance|fiancee|friend|bestie|cousin|mom|mum|dad|mother|father|sister|brother|colleague|coworker|officemate|classmate|boss|bestfriend|bff";
  /* opts: { today, from (default origin code), currency (display currency), trip (default) }  ->  { q, filters, priority, prefs, chips, notes, ok } */
  function parseTrip(text, opts = {}) {
    const today = opts.today || E.todayKey();
    const cur = opts.currency || "PHP";
    const original = String(text || "");
    let rest = normText(original);
    const out = { text: original.trim(), q: {}, filters: {}, priority: null, prefs: {}, chips: [], notes: [], ok: false, missing: [] };
    const chip = (key, label, value, assumed) => out.chips.push({ key, label, value, assumed: !!assumed });
    const take = (re) => { const m = re.exec(rest); if (!m) return null; rest = rest.slice(0, m.index) + " ".repeat(m[0].length) + rest.slice(m.index + m[0].length); return m; };
    const takeAll = (re) => { const res = []; let m; while ((m = take(re))) res.push(m); return res; };
    if (!out.text) { out.notes.push("Type where you want to go and when, for example “Manila to Tokyo next Friday for 2 adults”."); return out; }

    /* ---- cheap, unambiguous things first: routes written as airport codes ("MNL HND", "MNL-HND", "mnl to hnd") ---- */
    let from = null, to = null, via = null;
    const codePair = /\b([A-Z]{3})\s*(?:-|–|—|\/|to|>)?\s*([A-Z]{3})\b/.exec(original);
    if (codePair && E.AP[codePair[1]] && E.AP[codePair[2]] && codePair[1] !== codePair[2]) {
      from = resolvePlace(codePair[1], true); to = resolvePlace(codePair[2], true);
      rest = rest.replace(new RegExp(`\\b${codePair[1].toLowerCase()}\\b\\s*(?:-|–|—|/|to|>)?\\s*\\b${codePair[2].toLowerCase()}\\b`), " ");
    }

    /* ---- trip type ---- */
    let trip = null;
    if (take(/\b(?:one[- ]?way|single|oneway)\b/)) trip = "one";
    else if (take(/\b(?:round[- ]?trip|roundtrip|return(?: flights?| trip| ticket)?|two[- ]?way|there and back)\b(?! (?:on|date))/)) trip = "round";
    const tripExplicit = !!trip;

    /* ---- duration limits and budget (before dates/pax, so "under 10 hours" or "under 30k" are not mistaken for something else) ---- */
    const dm = take(new RegExp(`\\b(?:under|below|less than|within|max(?:imum)?(?: of)?|up to|at most|no more than|shorter than)\\s+(\\d{1,2}(?:\\.\\d)?)\\s*(?:h|hr|hrs|hours?)\\b`));
    if (dm) { out.filters.maxDur = Math.round(parseFloat(dm[1]) * 60); chip("dur", "Flight time", `Up to ${E.fmtDur(out.filters.maxDur)}`); }
    const CUR = "php|usd|eur|gbp|jpy|sgd|aud|krw|hkd|aed|thb|us\\$|₱|\\$|€|£|pesos?|dollars?|euros?|pounds?|yen|baht|dirhams?";
    const curCode = (s) => { s = (s || "").toLowerCase(); if (!s) return null; if (/^(php|₱|pesos?|p)$/.test(s)) return "PHP"; if (/^(usd|us\$|\$|dollars?)$/.test(s)) return "USD"; if (/^(eur|€|euros?)$/.test(s)) return "EUR"; if (/^(gbp|£|pounds?)$/.test(s)) return "GBP"; if (/^(jpy|yen)$/.test(s)) return "JPY"; if (/^(thb|baht)$/.test(s)) return "THB"; if (/^(aed|dirhams?)$/.test(s)) return "AED"; return s.toUpperCase(); };
    const bm = take(new RegExp(`\\b(?:under|below|less than|lower than|cheaper than|max(?:imum)?(?: of)?|up to|within|at most|not more than|no more than|budget(?: of| is)?|<=?)\\s*(${CUR})?\\s*(\\d[\\d,]*(?:\\.\\d+)?)(?!\\d)\\s*(k|thousand|m|million)?\\s*(${CUR})?(?!\\s*(?:h|hr|hrs|hours?|min|mins|minutes?|days?|nights?|weeks?|adults?|kids?|children|child|pax|people|passengers?|persons?|stops?))`))
      || take(new RegExp(`(?:^|\\s)(${CUR})?\\s*(\\d[\\d,]*(?:\\.\\d+)?)(?!\\d)\\s*(k|thousand|m|million)?\\s*(${CUR})?\\s*(?:or less|or below|or under|max|maximum|budget|limit)\\b`));
    if (bm) {
      let v = parseFloat(bm[2].replace(/,/g, "")); const mult = bm[3]; if (mult === "k" || mult === "thousand") v *= 1000; else if (mult === "m" || mult === "million") v *= 1e6;
      const code = curCode(bm[1] || bm[4]) || cur;
      const known = E.RATES_PER_USD[code] ? code : cur;
      out.filters.maxPriceRaw = { value: v, cur: known };
      out.filters.maxPrice = Math.round((v / E.RATES_PER_USD[known]) * E.RATES_PER_USD.PHP);
    }
    const totalBudget = !!take(/\b(?:in total|total|altogether|combined|all[- ]in|for everyone|for all of us)\b/);

    /* ---- dates ---- */
    const dates = []; // {key, idx, ret?}
    const addDate = (key, idx, extra) => { if (key) dates.push(Object.assign({ key, idx }, extra)); };
    // ranges: "5-12 jan", "jan 5-12", "jan 5 to jan 12" are caught by the single-date passes below in order
    let m;
    const r1 = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:-|to|until|till|–)\\s*(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONRE})\\b(?:,?\\s+(\\d{4}))?`);
    if ((m = take(r1))) { const mi = monIdx(m[3]); addDate(nextOccurrence(today, mi, +m[1], m[4] && +m[4]), m.index); addDate(nextOccurrence(today, mi, +m[2], m[4] && +m[4]), m.index + 1); }
    const r2 = new RegExp(`\\b(${MONRE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:-|to|until|till|–)\\s*(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*(?:adults?|kids?|pax))(?:,?\\s+(\\d{4}))?`);
    if ((m = take(r2))) { const mi = monIdx(m[1]); addDate(nextOccurrence(today, mi, +m[2], m[4] && +m[4]), m.index); addDate(nextOccurrence(today, mi, +m[3], m[4] && +m[4]), m.index + 1); }
    for (const x of takeAll(/\b(\d{4})-(\d{2})-(\d{2})\b/)) addDate(validYMD(+x[1], +x[2] - 1, +x[3]) ? x[0].trim() : null, x.index);
    for (const x of takeAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/)) {
      let a = +x[1], b = +x[2], mo = a, d = b; if (a > 12 && b <= 12) { mo = b; d = a; }
      const yr = x[3] ? (x[3].length === 2 ? 2000 + +x[3] : +x[3]) : null; addDate(mo >= 1 && mo <= 12 ? nextOccurrence(today, mo - 1, d, yr) : null, x.index);
    }
    for (const x of takeAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONRE})\\b(?:,?\\s+(\\d{4}))?`))) addDate(nextOccurrence(today, monIdx(x[2]), +x[1], x[3] && +x[3]), x.index);
    for (const x of takeAll(new RegExp(`\\b(${MONRE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*(?:adults?|kids?|children|pax|people|passengers?|days?|nights?))(?:,?\\s+(\\d{4}))?`))) addDate(nextOccurrence(today, monIdx(x[1]), +x[2], x[3] && +x[3]), x.index);
    // relative expressions
    const rel = (re, fn) => { for (const x of takeAll(re)) addDate(fn(x), x.index); };
    rel(/\bday after tomorrow\b/, () => E.addDays(today, 2));
    rel(/\b(?:tomorrow|tmrw)\b/, () => E.addDays(today, 1));
    rel(/\b(?:today|tonight)\b/, () => today);
    rel(new RegExp(`\\bin ${NUMRE}\\s*(day|week|month)s?\\b`), (x) => { const n = num(x[1]); return x[2] === "day" ? E.addDays(today, n) : x[2] === "week" ? E.addDays(today, n * 7) : addMonths(today, n); });
    rel(/\bnext week\b/, () => E.addDays(today, 7));
    rel(/\bnext month\b/, () => addMonths(today, 1));
    let weekendTrip = false;
    const satOf = (nextWeek) => { const sat = E.addDays(today, ((6 - wdOf(today)) + 7) % 7 || 7); return nextWeek ? E.addDays(sat, 7) : sat; };
    rel(/\b(?:for|over)\s+(this|next|the|a)\s+weekend\b/, (x) => { weekendTrip = true; return satOf(x[1] === "next"); });
    rel(/\b(this|next|coming)?\s*weekend\b/, (x) => satOf(x[1] === "next"));
    rel(/\bchristmas(?: eve| day)?\b/, (x) => nextOccurrence(today, 11, /day/.test(x[0]) ? 25 : 24));
    rel(/\bnew year(?:'?s)?(?: eve)?\b/, (x) => nextOccurrence(today, 11, /eve/.test(x[0]) ? 31 : 30));
    const weekday = (x) => {
      const word = x[2], target = WDAYS.findIndex((w) => w.startsWith(word.slice(0, 3)));
      let diff = (target - wdOf(today) + 7) % 7; if (diff === 0) diff = x[1] === "this" ? 0 : 7;                // "this friday" on a Friday is today; "friday" or "next friday" is a week away
      let k = E.addDays(today, diff);
      if (x[1] === "next") { const toSunday = (7 - wdOf(today)) % 7; if (diff <= toSunday) k = E.addDays(k, 7); }       // "next friday" is the Friday after this week ends
      return k;
    };
    rel(new RegExp(`\\b(this|next|coming|upcoming|on|by|until|till)?\\s*(${WDRE})\\b`), (x) => weekday([x[0], x[1] === "coming" || x[1] === "upcoming" ? "this" : x[1], x[2]]));
    rel(new RegExp(`\\b(this|next|coming|on)\\s+(${WDSHORT})\\b`), (x) => weekday([x[0], x[1] === "coming" ? "this" : x[1], x[2]]));
    // a month with no day ("in March", "early March"): the cheapest day of that month is found once the route is known
    let monthWin = null;
    if (!dates.length) {
      const mm = take(new RegExp(`\\b(?:(in|during|around|sometime in|next|this)\\s+)?(?:(early|mid|late|end of|beginning of)\\s+)?(${MONRE})\\b(?!\\s*\\d)`));
      if (mm && (mm[1] || mm[2] || (mm[3].length >= 4 && mm[3] !== "may"))) {
        const mi = monIdx(mm[3]), ty = parts(today)[0];
        const span = (y) => { const last = new Date(Date.UTC(y, mi + 1, 0)).getUTCDate(), q = mm[2]; return { a: q === "mid" ? 11 : /late|end/.test(q || "") ? 21 : 1, b: q === "early" || q === "beginning of" ? 10 : q === "mid" ? 20 : last, y }; };
        for (const y of [ty, ty + 1]) {
          const sp = span(y); let start = mk(y, mi, sp.a); const end = mk(y, mi, sp.b);
          if (start <= today) start = E.addDays(today, 1);
          if (end >= start) { monthWin = { start, end, label: mm[3].length > 3 ? mm[3][0].toUpperCase() + mm[3].slice(1) : ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][mi], q: mm[2] || "" }; dates.push({ key: start, idx: mm.index }); break; }
        }
      }
    }
    // durations
    let dur = null;
    const dd = take(new RegExp(`\\bfor ${NUMRE}[\\s-]*(day|night|week|month)s?\\b`)) || take(new RegExp(`\\b${NUMRE}[\\s-]*(day|night|week|month)s?\\s*(?:trip|stay|vacation|holiday|getaway|break|visit)\\b`)) || take(/\b(\d{1,3})\s*(day|night)s?\b/);
    if (dd) { const n = num(dd[1]), u = dd[2]; dur = u === "week" ? n * 7 : u === "month" ? n * 30 : n; }
    else if (take(/\b(?:a )?week[- ]long\b/)) dur = 7;
    if (!dur && weekendTrip) dur = 1;
    dates.sort((a, b) => a.idx - b.idx);
    let dep = null, ret = null; const keys = dates.map((d) => d.key);
    if (keys.length) { dep = keys[0]; if (keys.length > 1) { ret = keys[1]; if (ret < dep) { const [y, mo, d] = parts(ret); ret = mk(y + 1, mo - 1, d); } } }
    let retFromDur = false;
    if (dep && !ret && dur) { ret = E.addDays(dep, dur); retFromDur = true; }
    if (dep && dep < today) { out.notes.push("That date is in the past, so I used the next date available."); dep = today; }
    if (ret && dep && ret < dep) { out.notes.push("The return date is before the departure date."); ret = null; }

    /* ---- cabin ---- */
    let cabin = null;
    take(/\b(?:for|on)\s+business\b(?!\s+class)/);
    if (take(/\bfirst[- ]class\b/)) cabin = "F";
    else if (take(/\bpremium[- ]?(?:economy|eco|econ)\b/)) cabin = "W";
    else if (take(/\bbusiness(?:[- ]class| cabin)\b/) || take(/\b(?:in|fly(?:ing)?|take|book)\s+business\b/) || take(/\bbusiness\b(?!\s*(?:trip|travel|meeting|conference|purposes?|visit))/)) cabin = "J";
    else if (take(/\b(?:economy|coach|eco)(?: class)?\b/)) cabin = "Y";

    /* ---- travellers ---- */
    let adults = null, children = 0, infants = 0, paxAssumed = false;
    const fam = take(new RegExp(`\\bfamily of ${NUMRE}\\b`));
    if (fam) { const n = num(fam[1]); adults = Math.min(2, n); children = Math.max(0, n - 2); paxAssumed = n > 2; }
    if (take(/\b(?:couple|honeymoon(?:ers)?|newlyweds?)\b/)) adults = Math.max(adults || 0, 2);
    const rel2 = take(new RegExp(`\\b(?:me and my|with my|with our|and my|my)\\s+(?:${PAX_REL})\\b`));
    if (rel2) adults = Math.max(adults || 0, 2);
    const a = take(new RegExp(`\\b${NUMRE}\\s*(?:adults?|grown[- ]?ups?|seniors?)\\b`)); if (a) adults = num(a[1]);
    const k = take(new RegExp(`\\b${NUMRE}\\s*(?:kids?|child(?:ren)?|toddlers?|teens?|boys?|girls?)\\b`)); if (k) children += num(k[1]);
    const i = take(new RegExp(`\\b${NUMRE}\\s*(?:infants?|babies|baby|newborns?)\\b`)); if (i) infants += num(i[1]);
    if (!i && take(/\b(?:with |and )?(?:a|my|our)\s+(?:baby|infant|newborn)\b/)) infants += 1;
    if (!k && take(/\b(?:with |and )?(?:a|my|our)\s+(?:kid|child|toddler|son|daughter)\b/)) children += 1;
    if (!k && take(/\b(?:my|our)\s+(?:kids|children)\b/)) { children += 2; paxAssumed = true; }
    const withN = take(new RegExp(`\\bwith ${NUMRE}\\s*(?:friends|colleagues|classmates|cousins|buddies|officemates|coworkers|relatives)\\b`));
    if (withN) { adults = Math.max(adults || 0, num(withN[1]) + 1); paxAssumed = true; }
    const tot = take(new RegExp(`\\b(?:for\\s+)?${NUMRE}\\s*(?:pax|passengers?|people|persons?|travell?ers?|of us|guests?|tickets?|seats?)\\b`)) || take(new RegExp(`\\b(?:group|party) of ${NUMRE}\\b`)) || take(/\bfor (\d{1,2})\b(?!\s*(?:day|night|week|month|h\b|hours?))/);
    if (tot && adults == null) adults = Math.max(1, num(tot[1]) - children - infants);
    if (take(/\b(?:solo|alone|just me|myself|by myself|single traveller|single traveler)\b/)) adults = 1;
    if (adults == null && (children || infants)) { adults = 1; paxAssumed = true; }
    const paxFound = adults != null;
    if (adults == null) adults = 1;
    adults = clamp(adults, 1, 9);
    if (adults + children + infants > 9) { const over = adults + children + infants - 9; children = Math.max(0, children - over); out.notes.push("Up to 9 travellers can be booked together, so I trimmed the group."); }
    if (infants > adults) { infants = adults; out.notes.push("Each infant travels on an adult's lap, so there can't be more infants than adults."); }

    /* ---- priorities, stops, time of day, airlines (soft preferences) ---- */
    if (take(/\b(?:non-?stop|direct(?: flights?)?|no stop(?:s|overs?)?|no layovers?|without (?:any )?(?:stops?|layovers?|connections?|transfers?))\b/)) out.filters.nonstop = true;
    if (take(/\b(?:avoid|no|not|without|skip|hate)\s+(?:the\s+)?(?:red-?eye|overnight|late[- ]night)(?:\s+(?:flights?|layovers?))?\b/)) out.prefs.avoidRedeye = true;
    const arrWords = "(?:arriv(?:e|ing|al)|land(?:ing)?|get(?:ting)? in)";
    const tod = (w) => /early morning/.test(w) ? [0] : /morning/.test(w) ? [0, 1] : /afternoon/.test(w) ? [2] : /evening/.test(w) ? [3] : [4];
    const am = take(new RegExp(`\\b${arrWords}\\s+(?:in the |in |on the |at |by )?(early morning|morning|afternoon|evening|night|red-?eye)\\b`));
    if (am) out.filters.arr = tod(am[1]);
    const dmn = take(/\b(?:depart(?:ing|ure)?|leav(?:e|ing)|fly(?:ing)?|flight|take off|an?)?\s*(?:in the |in |on the |at |by )?(early morning|morning|afternoon|evening|night|red-?eye)\b(?: flights?)?/);
    if (dmn) out.filters.dep = tod(dmn[1]);
    let flex = null;
    const fx = take(/(?:\bflexible\b|\bflexi\b|\bany day\b|\bcheapest (?:day|date)\b|(?:\+\/-|±|plus or minus)\s*(\d)\s*days?\b)/);
    if (fx) flex = fx[1] ? clamp(+fx[1], 1, 7) : 3;
    if (take(/\b(?:cheapest|cheap|lowest (?:price|fare|cost)|affordable|budget(?! of)|save money|inexpensive)\b/)) out.priority = "cheapest";
    else if (take(/\b(?:fastest|quickest|shortest|fast|quick|speediest)\b/)) out.priority = "fastest";
    else if (take(/\b(?:comfortable|comfort|relaxed|stress[- ]free|hassle[- ]free|least hassle|convenient|easy|cozy|cosy)\b/)) out.priority = "comfort";
    else if (take(/\b(?:best|balanced|good value|best value|recommended)\b/)) out.priority = "balanced";
    // airlines: only after a cue word, so "to Singapore" is never read as Singapore Airlines ("via" is handled with the places)
    {
      const words = rest.trim().split(/\s+/).filter(Boolean); const airlines = [];
      for (let w = 0; w < words.length; w++) {
        if (!/^(on|with|using|aboard|prefer|preferably|preferring|only|airline|flying|fly)$/.test(words[w])) continue;
        const r = readAirline(words, w + 1);
        if (r) { airlines.push(r.airline.code); words.splice(w, 1 + r.len); w--; }
      }
      if (airlines.length) out.filters.airlines = [...new Set(airlines)];
      rest = " " + words.join(" ") + " ";
    }

    /* ---- places ---- */
    {
      const words = rest.trim().split(/\s+/).filter(Boolean);
      const plain = original.normalize("NFD").replace(/[̀-ͯ]/g, "");
      const isCap = (ph) => ph.split(" ").every((x) => new RegExp(`(?:^|[^A-Za-z])(?:${x[0].toUpperCase()}${x.slice(1)}|${x.toUpperCase()})(?![A-Za-z])`).test(plain));
      const viaIdx = words.indexOf("via"), stopIdx = words.indexOf("stopover");
      if (viaIdx >= 0) {
        const r = readPlace(words, viaIdx + 1, 1);
        if (r) { via = r; words.splice(viaIdx, 1 + r.len); }
        else { const al = readAirline(words, viaIdx + 1); if (al) { out.filters.airlines = [...new Set([...(out.filters.airlines || []), al.airline.code])]; words.splice(viaIdx, 1 + al.len); } }
      } else if (stopIdx >= 0 && words[stopIdx + 1] === "in") { const r = readPlace(words, stopIdx + 2, 1); if (r) { via = r; words.splice(stopIdx, 2 + r.len); } }
      if (!from || !to) {
        const fIdx = words.indexOf("from");
        if (fIdx >= 0 && !from) { const r = readPlace(words, fIdx + 1, 1); if (r) { from = r; words.splice(fIdx, 1 + r.len); } }
        for (let w = 0; w < words.length && !to; w++) {
          if (!/^(to|towards|into|visit|visiting)$/.test(words[w])) continue;
          const r = readPlace(words, w + 1, 1);
          if (r && !(from && r.code === from.code)) {
            to = r;
            if (!from && w > 0) { const o = readPlace(words, w - 1, -1, true); if (o) from = o; }
            const alt = words[w + 1 + r.len] === "or" ? readPlace(words, w + 2 + r.len, 1) : null;
            if (alt && alt.code !== r.code) out.notes.push(`You mentioned ${alt.label} too. I searched ${r.label}; tell me if you'd rather fly to ${alt.airport.city}.`);
            break;
          }
        }
        if (!to) {   // bare place names ("Tokyo in March", "Manila Seoul"): exact city / country / alias matches only, and only if capitalised or after a cue like "in"
          const found = []; let w = 0;
          while (w < words.length) {
            let hit = null;
            for (let len = 3; len >= 1 && !hit; len--) {
              const seq = words.slice(w, w + len); if (seq.length !== len) continue;
              const ph = seq.join(" "); if (ph.length < 4 && !PLACE_ALIAS[ph]) continue;
              const r = resolvePlace(ph, false);
              const cued = w > 0 && /^(in|for|visit|visiting|at|around)$/.test(words[w - 1]);
              if (r && r.how !== "fuzzy" && r.how !== "code" && (cued || isCap(ph) || (from && ph.length >= 4))) hit = Object.assign(r, { len });
            }
            if (hit) { found.push(hit); w += hit.len; } else w++;
          }
          if (found.length >= 2 && !from) { from = found[0]; to = found[1]; }
          else if (found.length) { const c = found.find((r) => !(from && r.code === from.code)); if (c) to = c; }
        }
      }
    }
    const dFrom = opts.from && E.AP[opts.from] ? opts.from : "MNL";
    if (to && to.code === (from ? from.code : dFrom)) { out.notes.push(from ? "The origin and destination are the same airport." : `You're flying from ${labelOf(E.AP[dFrom])}, so pick a different destination or tell me where you're flying from.`); to = null; }

    /* ---- assemble ---- */
    if (from) out.q.from = from.code;
    else { out.q.from = dFrom; }
    if (to) out.q.to = to.code;
    if (!trip) trip = (ret || retFromDur) ? "round" : (dates.length ? "one" : (opts.trip || "round"));
    out.q.trip = trip;
    out.q.pax = { adults, children, infants };
    if (cabin) out.q.cabin = cabin;
    let depAssumed = false;
    if (!dep) { dep = E.addDays(today, 21); depAssumed = true; }
    out.q.dep = dep;
    let retAssumed = false;
    const stay = dur || 7;
    if (trip === "round") { if (!ret) { ret = E.addDays(dep, stay); retAssumed = !dur; } out.q.ret = ret; } else ret = null;

    // "in March": search every day of the month for this route and take the cheapest
    if (monthWin) {
      depAssumed = false;
      if (out.q.to) {
        let best = null;
        for (let kk = monthWin.start; kk <= monthWin.end; kk = E.addDays(kk, 1)) { const f = E.lowestFare(out.q.from, out.q.to, kk, out.q.cabin || "Y"); if (f != null && (!best || f < best.f)) best = { f, k: kk }; }
        if (best) { out.q.dep = best.k; if (trip === "round") out.q.ret = E.addDays(best.k, stay); out.flex = { month: monthWin.label, from: monthWin.start, to: best.k, fare: best.f }; }
      } else out.flex = { month: monthWin.label, from: monthWin.start, to: monthWin.start, fare: null, pending: true };
    }

    // flexible dates: move to the cheapest day within ±N days (all of it shown back to the person)
    if (flex && out.q.from && out.q.to && !depAssumed && !monthWin) {
      let best = null; const minD = today;
      for (let dlt = -flex; dlt <= flex; dlt++) { const kk = E.addDays(dep, dlt); if (kk < minD) continue; const f = E.lowestFare(out.q.from, out.q.to, kk, out.q.cabin || "Y"); if (f != null && (!best || f < best.f)) best = { f, k: kk, dlt }; }
      if (best && best.k !== dep) { out.flex = { days: flex, from: dep, to: best.k, fare: best.f }; out.q.dep = best.k; if (trip === "round") out.q.ret = E.addDays(out.q.ret, best.dlt); }
      else if (best) out.flex = { days: flex, from: dep, to: dep, fare: best.f };
    }

    // budget "in total" is divided across the group using the engine's own fare factors
    if (out.filters.maxPrice != null && totalBudget) { const eq = adults + 0.75 * children + 0.1 * infants; out.filters.maxPrice = Math.round(out.filters.maxPrice / eq); out.filters.maxPriceTotal = true; }
    if (out.filters.maxPrice != null && out.filters.maxPrice < 500) { out.notes.push("That budget looks too low for any flight, so I ignored it."); delete out.filters.maxPrice; delete out.filters.maxPriceRaw; }
    if (via) out.filters.via = via.code;
    if (flex && !out.flex) out.notes.push("Tell me a date and I'll find the cheapest day around it.");

    /* ---- chips (what the person will read back) ---- */
    const AP = E.AP, fmt = (k) => `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][wdOf(k)]} ${parts(k)[2]} ${MONTHS[parts(k)[1] - 1].replace(/^./, (c) => c.toUpperCase())} ${parts(k)[0]}`;
    out.fmtDate = fmt;
    chip("from", "From", from ? from.label : labelOf(AP[out.q.from]), !from);
    if (to) chip("to", "To", to.label + (to.how === "country" ? ` · main gateway for ${to.country}` : ""), false);
    else { out.missing.push("to"); chip("to", "To", "Not found", true); }
    chip("trip", "Trip", trip === "round" ? "Round trip" : "One way", !tripExplicit && !ret);
    chip("dep", "Depart", fmt(out.q.dep) + (out.flex ? (out.flex.month ? (out.flex.pending ? ` · pick a day in ${out.flex.month}` : ` · cheapest day in ${out.flex.month}`) : ` · cheapest day within ±${out.flex.days}`) : ""), depAssumed);
    if (trip === "round") chip("ret", "Return", fmt(out.q.ret), retAssumed || (!!out.flex && !dur && !ret));
    chip("pax", "Travellers", `${adults} adult${adults > 1 ? "s" : ""}${children ? ` · ${children} child${children > 1 ? "ren" : ""}` : ""}${infants ? ` · ${infants} infant${infants > 1 ? "s" : ""}` : ""}`, !paxFound || paxAssumed);
    chip("cabin", "Cabin", E.CABINS[out.q.cabin || "Y"].name, !cabin);
    if (out.filters.nonstop) chip("nonstop", "Stops", "Nonstop only");
    if (out.filters.via) chip("via", "Connect via", labelOf(AP[out.filters.via]));
    if (out.filters.maxPrice != null) chip("price", "Budget", `Up to ${E.money(out.filters.maxPrice, "PHP")} per adult${out.filters.maxPriceTotal ? " (from your total)" : ""}`);
    if (out.filters.dep) chip("dept", "Departing", out.filters.dep.map((i) => BUCKETS[i][0]).join(" / "));
    if (out.filters.arr) chip("arrt", "Arriving", out.filters.arr.map((i) => BUCKETS[i][0]).join(" / "));
    if (out.filters.airlines) chip("al", "Airline", out.filters.airlines.map((c) => E.AL[c].name).join(", "));
    if (out.prefs.avoidRedeye) chip("redeye", "Avoid", "Red-eyes and overnight layovers");
    if (out.priority) chip("prio", "Priority", PRIORITIES[out.priority].label);

    out.ok = !!to;
    if (!to) out.notes.push(from || /\bfrom\b/.test(rest) ? "I couldn't tell where you want to go. Try a city, country or airport code." : "Tell me where you want to fly to, for example “to Tokyo” or “Manila to Seoul”.");
    return out;
  }

  /* =====================================================================================
     2. SMART RANKING
     ===================================================================================== */
  const BUCKETS = [["Early morning", "04–08", 4, 8], ["Morning", "08–12", 8, 12], ["Afternoon", "12–17", 12, 17], ["Evening", "17–21", 17, 21], ["Night", "21–04", 21, 28]];
  const bucketOf = (h) => { const x = h < 4 ? h + 24 : h; return BUCKETS.findIndex((b) => x >= b[2] && x < b[3]); };
  const PRIORITIES = {
    balanced: { label: "Balanced", short: "Best overall", w: { price: 0.38, time: 0.30, comfort: 0.32 }, hint: "A fair trade between price, time and a smooth journey" },
    cheapest: { label: "Lowest price", short: "Cheapest", w: { price: 0.72, time: 0.10, comfort: 0.18 }, hint: "Price first, as long as the trip is still sensible" },
    fastest: { label: "Fastest", short: "Fastest", w: { price: 0.14, time: 0.62, comfort: 0.24 }, hint: "Shortest total travel time" },
    comfort: { label: "Most comfortable", short: "Most comfortable", w: { price: 0.14, time: 0.22, comfort: 0.64 }, hint: "Fewest stops, safe connections, civilised hours" }
  };
  const hourOf = (ms, tz) => { const l = E.local(ms, tz); return l.h + l.mi / 60; };
  const hhmm = (ms, tz) => E.fmtTime(ms, tz);

  /* Connection quality for each layover of an itinerary */
  function layovers(f) {
    const out = [];
    for (let i = 0; i < f.segs.length - 1; i++) {
      const a = f.segs[i], b = f.segs[i + 1], ap = E.AP[a.to];
      const mins = Math.round((b.dep - a.arr) / 60000), interline = a.carrier !== b.carrier, change = a.to !== b.from;
      const need = change ? 240 : interline ? 120 : 60;
      let night = false;
      if (mins >= 180) for (let t = a.arr; t <= b.dep; t += 30 * 60000) { const h = hourOf(t, ap.tz); if (h >= 0 && h < 5) { night = true; break; } }
      out.push({ at: a.to, city: ap.city, mins, interline, change, need, tight: mins < need, snug: mins >= need && mins < need + 20, long: mins > 360, night });
    }
    return out;
  }
  function features(f) {
    const first = f.segs[0], last = f.segs[f.segs.length - 1];
    const dep = hourOf(first.dep, E.AP[first.from].tz), arr = hourOf(last.arr, E.AP[last.to].tz);
    const lays = layovers(f), carriers = [...new Set(f.segs.map((s) => s.carrier))];
    const bagIncluded = f.baggage && f.baggage.checked !== "Not included";
    return { dep, arr, lays, carriers, interline: carriers.length > 1, earlyDep: dep < 6, lateArr: arr >= 23 || arr < 5, depBucket: bucketOf(dep), arrBucket: bucketOf(arr), bagIncluded,
      trueCost: f.adult + (bagIncluded ? 0 : E.BAG_FEE) };
  }
  const money = (v) => E.money(v, "PHP");

  /* analyze(flights, ctx) mutates each flight with `.smart` = { score, verdict, pros, cons, risk, riskWhy, trueCost, ...features }.
     ctx: { priority, learned (from profile()), prefs ({avoidRedeye}) }. Normalisation uses the whole list so scores stay stable as filters change. */
  function analyze(all, ctx = {}) {
    if (!all.length) return all;
    const prio = PRIORITIES[ctx.priority] ? ctx.priority : "balanced";
    const W = Object.assign({}, PRIORITIES[prio].w);
    const L = ctx.learned && ctx.learned.n >= 2 ? ctx.learned : null;
    if (L && L.priceSens === "high") { W.price += 0.10; W.comfort -= 0.05; W.time -= 0.05; }
    if (L && L.priceSens === "low") { W.price -= 0.08; W.comfort += 0.05; W.time += 0.03; }
    const feats = all.map(features);
    const minP = Math.min(...feats.map((x) => x.trueCost)), minD = Math.min(...all.map((f) => f.duration));
    const avgP = all.reduce((s, f) => s + f.adult, 0) / all.length, avgD = all.reduce((s, f) => s + f.duration, 0) / all.length;
    const cheapestRaw = Math.min(...all.map((f) => f.adult)), fastest = minD;
    all.forEach((f, i) => {
      const x = feats[i], pros = [], cons = [];
      const sPrice = clamp(1 - (x.trueCost / minP - 1) / 0.9);
      const sTime = clamp(1 - (f.duration / minD - 1) / 1.2);
      let c = 1;
      c -= 0.17 * f.stops;
      if (x.interline) { c -= 0.12; }
      x.lays.forEach((l) => {
        if (l.tight) { c -= l.mins < l.need - 15 || l.interline || l.change ? 0.42 : 0.28; }
        else if (l.snug) c -= 0.08;
        if (l.night) c -= ctx.prefs && ctx.prefs.avoidRedeye ? 0.5 : 0.2;
        else if (l.long) c -= 0.1;
        if (l.change) c -= 0.15;
      });
      if (x.lateArr) c -= ctx.prefs && ctx.prefs.avoidRedeye ? 0.3 : 0.12;
      if (x.earlyDep) c -= 0.08;
      if (!x.bagIncluded) c -= 0.05;
      if (f.refundable) c += 0.05;
      if (f.seatsLeft < 4) c -= 0.03;
      const sComfort = clamp(c);
      let score = W.price * sPrice + W.time * sTime + W.comfort * sComfort;
      // learned habits: small, capped, and always named in the reasons
      const habit = [];
      if (L) {
        if (L.stopPref != null && Math.min(f.stops, 2) === L.stopPref) { score += 0.05; habit.push(L.stopPref === 0 ? "nonstop, like most of your choices" : `${L.stopPref} stop${L.stopPref > 1 ? "s" : ""}, like most of your choices`); }
        if (L.depPref != null && x.depBucket === L.depPref) { score += 0.035; habit.push(`${BUCKETS[L.depPref][0].toLowerCase()} departure, which you often pick`); }
        if (L.carriers.length && x.carriers.some((c2) => L.carriers.includes(c2))) { score += 0.035; habit.push("an airline you've chosen before"); }
      }
      score = Math.round(clamp(score) * 100);

      // reasons, most useful first
      if (f.adult === cheapestRaw) pros.push("Lowest fare on this date");
      else if (f.adult < avgP * 0.9) pros.push(`${Math.round((1 - f.adult / avgP) * 100)}% below the average fare`);
      if (f.duration === fastest) pros.push("Fastest option");
      else if (f.duration < avgD * 0.88) pros.push(`${E.fmtDur(Math.round(avgD - f.duration))} quicker than average`);
      if (f.stops === 0 && all.some((g) => g.stops > 0)) pros.push("Nonstop, no connection to miss");
      x.lays.forEach((l) => { if (!l.tight && !l.snug && !l.night && !l.long && !l.change && l.mins <= 180 && f.stops === 1) pros.push(`Comfortable ${E.fmtDur(l.mins)} connection in ${l.city}`); });
      if (f.refundable) pros.push("Refundable (sample)");
      if (!x.interline && f.stops > 0) pros.push(`One airline all the way (${E.AL[f.carrier].name})`);
      habit.forEach((h) => pros.push(`Matches your habits: ${h}`));
      let risk = "low", riskWhy = [];
      x.lays.forEach((l) => {
        if (l.tight) { cons.push(`Tight ${E.fmtDur(l.mins)} connection in ${l.city} (${E.fmtDur(l.need)}+ advised)`); risk = "high"; riskWhy.push(`only ${E.fmtDur(l.mins)} to connect in ${l.city}`); }
        else if (l.snug) { cons.push(`Short ${E.fmtDur(l.mins)} connection in ${l.city}`); if (risk === "low") risk = "medium"; riskWhy.push(`a short connection in ${l.city}`); }
        if (l.night) cons.push(`Overnight layover in ${l.city} (${E.fmtDur(l.mins)})`);
        else if (l.long) cons.push(`Long ${E.fmtDur(l.mins)} layover in ${l.city}`);
        if (l.change) { cons.push(`Change airports in ${l.city}`); risk = "high"; riskWhy.push(`an airport change in ${l.city}`); }
      });
      if (x.interline) { cons.push("Separate airlines: bags may need re-checking"); if (risk === "low") risk = "medium"; riskWhy.push("two airlines on one trip"); }
      if (x.lateArr) cons.push(`Arrives ${hhmm(f.segs[f.segs.length - 1].arr, E.AP[f.to].tz)}, a late-night arrival`);
      if (x.earlyDep) cons.push(`Departs very early (${hhmm(f.segs[0].dep, E.AP[f.from].tz)})`);
      if (!x.bagIncluded) cons.push(`No checked bag included: about ${money(x.trueCost)} with one bag`);
      if (f.seatsLeft < 4) cons.push(`Only ${f.seatsLeft} seats left (sample)`);
      f.smart = Object.assign(x, { score, verdict: score >= 80 ? "Excellent" : score >= 65 ? "Good" : score >= 50 ? "Fair" : "Weak", pros, cons, risk, riskWhy, priority: prio, habit });
    });
    return all;
  }
  /* The three headline picks. A flight may win several. */
  function picks(all) {
    if (!all.length) return null;
    const by = (fn) => all.slice().sort(fn)[0];
    const best = by((a, b) => b.smart.score - a.smart.score || a.adult - b.adult);
    const cheapest = by((a, b) => a.adult - b.adult || b.smart.score - a.smart.score);
    const fastest = by((a, b) => a.duration - b.duration || a.adult - b.adult);
    return { best, cheapest, fastest };
  }
  /* "Why this one": one sentence for the top pick */
  function explainPick(f, all) {
    const s = f.smart, bits = [];
    if (f.stops === 0) bits.push("flies nonstop");
    else if (!s.interline) bits.push(`stays with ${E.AL[f.carrier].name} all the way`);
    const cheaper = all.filter((g) => g.adult < f.adult).length;
    if (cheaper === 0) bits.push("is the lowest fare");
    else if (f.adult <= all.slice().sort((a, b) => a.adult - b.adult)[Math.floor(all.length * 0.3)].adult) bits.push("is priced in the lower third");
    const quicker = all.filter((g) => g.duration < f.duration - 30).length;
    if (quicker === 0) bits.push("is among the quickest");
    if (s.risk === "low" && f.stops > 0) bits.push("has no risky connection");
    if (!bits.length) bits.push("balances price, time and comfort best");
    return `Scores ${s.score}/100 because it ${bits.slice(0, 3).join(", ").replace(/, ([^,]*)$/, " and $1")}.`;
  }

  /* =====================================================================================
     3. PRICE INTELLIGENCE
     ===================================================================================== */
  /* Compares this date's lowest sample fare with the nearby window and reads the sample model's lead-time tiers */
  function priceInsight(from, to, date, cabin, opts = {}) {
    const today = opts.today || E.todayKey();
    const early = E.addDays(date, -10), lo = early > today ? early : today, hi = E.addDays(date, 20);
    const series = [];
    for (let k = lo; k <= hi; k = E.addDays(k, 1)) { const f = E.lowestFare(from, to, k, cabin || "Y"); if (f != null) series.push({ k, fare: f }); }
    const cur = series.find((s) => s.k === date);
    if (!cur || series.length < 5) return { ok: false };
    const fares = series.map((s) => s.fare).sort((a, b) => a - b);
    const min = fares[0], max = fares[fares.length - 1], median = fares[Math.floor(fares.length / 2)];
    const cheaperShare = fares.filter((x) => x < cur.fare).length / fares.length;
    const verdict = cheaperShare <= 0.2 ? "great" : cheaperShare <= 0.55 ? "fair" : "high";
    const bestDay = series.slice().sort((a, b) => a.fare - b.fare || Math.abs(E.dayDiff(date, a.k)) - Math.abs(E.dayDiff(date, b.k)))[0];
    const save = cur.fare - bestDay.fare, savePct = save / cur.fare;
    const cheapest = bestDay.k !== date && (savePct >= 0.06 || save >= 600) ? { k: bestDay.k, fare: bestDay.fare, save, savePct, days: E.dayDiff(date, bestDay.k) } : null;
    // lead-time tiers: the sample model raises the fare for a date as departure approaches
    const days = E.dayDiff(today, date);
    let forecast = null;
    if (days > 90) forecast = { inDays: days - 90, factor: 1 / E.leadFactor(days) };
    else if (days >= 21) forecast = { inDays: days - 20, factor: E.leadFactor(20) / E.leadFactor(days) };
    else if (days >= 7) forecast = { inDays: days - 6, factor: E.leadFactor(6) / E.leadFactor(days) };
    if (forecast) { forecast.rise = Math.round((forecast.factor - 1) * 100); forecast.on = E.addDays(today, forecast.inDays); if (forecast.rise < 3) forecast = null; }
    const pctCheaper = Math.round((1 - cheaperShare) * 100);
    const headline = verdict === "great" ? "Good price for these dates" : verdict === "fair" ? "A typical price for this route" : "Pricier than most nearby dates";
    const lines = [];
    lines.push(verdict === "great" ? `Cheaper than ${Math.round(pctCheaperThan(fares, cur.fare))}% of the nearby dates I checked.` : verdict === "high" ? `Only ${pctCheaper}% of the nearby dates cost more.` : `Close to the middle of the nearby range (${money(min)} to ${money(max)}).`);
    if (cheapest) lines.push(`Moving ${Math.abs(cheapest.days)} day${Math.abs(cheapest.days) > 1 ? "s" : ""} ${cheapest.days < 0 ? "earlier" : "later"} could save about ${money(cheapest.save)} (${Math.round(cheapest.savePct * 100)}%).`);
    if (forecast) lines.push(`The sample fare model steps up about ${forecast.rise}% for this date on ${E.fmtDate(Date.UTC(...parts(forecast.on).map((v, i) => i === 1 ? v - 1 : v)), "UTC")} (in ${forecast.inDays} day${forecast.inDays > 1 ? "s" : ""}).`);
    else if (days < 7) lines.push("You're inside the last week before departure, where the sample model is at its highest fare tier.");
    const action = forecast && forecast.rise >= 8 && verdict !== "high" ? "book" : cheapest && verdict !== "great" ? "flex" : verdict === "great" ? "book" : "watch";
    return { ok: true, date, cur: cur.fare, min, max, median, verdict, headline, lines, series, cheapest, forecast, days, action, pctCheaper };
  }
  function pctCheaperThan(sorted, v) { return (sorted.filter((x) => x > v).length / sorted.length) * 100; }

  /* =====================================================================================
     4. ON-DEVICE PREFERENCE MEMORY
     ===================================================================================== */
  const LKEY = "lakbay.brain.v1";
  let memStore = null;
  const blank = () => ({ n: 0, off: false, stops: {}, dep: {}, al: {}, cheap: 0, pricey: 0 });
  function load() { try { const v = JSON.parse(localStorage.getItem(LKEY) || "null"); if (v && typeof v === "object") return Object.assign(blank(), v); } catch (e) { if (memStore) return memStore; } return memStore || blank(); }
  function store(s) { memStore = s; try { localStorage.setItem(LKEY, JSON.stringify(s)); } catch (e) { /* private mode: keep in memory */ } }
  function learn(f, all) {
    const s = load(); if (s.off) return;
    const x = f.smart || features(f);
    const sorted = all.map((g) => g.adult).sort((a, b) => a - b), rank = all.length > 1 ? sorted.filter((p) => p < f.adult).length / (all.length - 1) : 0.5;
    s.n++; const sk = Math.min(f.stops, 2); s.stops[sk] = (s.stops[sk] || 0) + 1;
    s.dep[x.depBucket] = (s.dep[x.depBucket] || 0) + 1;
    x.carriers.forEach((c) => { s.al[c] = (s.al[c] || 0) + 1; });
    if (rank <= 0.25) s.cheap++; else if (rank >= 0.6) s.pricey++;
    store(s);
  }
  function profile() {
    const s = load(), n = s.n;
    const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0];
    const out = { n, off: !!s.off, stopPref: null, depPref: null, carriers: [], priceSens: null, lines: [] };
    if (n >= 2 && !s.off) {
      const ts = top(s.stops); if (ts && ts[1] / n >= 0.6) { out.stopPref = +ts[0]; out.lines.push(out.stopPref === 0 ? "nonstop flights" : out.stopPref === 1 ? "one-stop trips" : "connecting itineraries"); }
      const td = top(s.dep); if (td && td[1] / n >= 0.5 && n >= 3) { out.depPref = +td[0]; out.lines.push(`${BUCKETS[out.depPref][0].toLowerCase()} departures`); }
      out.carriers = Object.entries(s.al).filter(([, c]) => c / n >= 0.5 && c >= 2).map(([c]) => c);
      if (out.carriers.length) out.lines.push(out.carriers.map((c) => (E.AL[c] ? E.AL[c].name : c)).join(" / "));
      if (s.cheap / n >= 0.6) { out.priceSens = "high"; out.lines.push("lower fares"); } else if (s.pricey / n >= 0.6) { out.priceSens = "low"; out.lines.push("comfort over price"); }
    }
    return out;
  }
  const resetProfile = () => { const s = blank(); s.off = load().off; store(s); };
  const setLearning = (on) => { const s = on ? Object.assign(blank(), { off: false }) : Object.assign(blank(), { off: true }); store(s); };

  /* =====================================================================================
     5. SEAT ASSISTANT
     ===================================================================================== */
  /* map: Engine.seatMap(seg). travellers: [{ type, noExit }] in passenger order (infants get no seat).
     opts: { pref: "any"|"window"|"aisle", together: bool, legroom: bool, free: bool, cabin } -> { seats: [id|null per traveller], fee, notes, together } */
  function autoSeats(map, travellers, opts = {}) {
    const cabin = opts.cabin, pref = opts.pref || "any", together = opts.together !== false;
    const sec = map.sections.find((s) => s.cabin === cabin);
    const res = { seats: travellers.map(() => null), fee: 0, notes: [], together: false };
    if (!sec) { res.notes.push("This aircraft has no seats in your cabin."); return res; }
    const idx = travellers.map((t, i) => ({ t, i })).filter((x) => x.t.type !== "Infant");
    const n = idx.length; if (!n) return res;
    const anyFree = sec.rows.some((r) => r.groups.some((g) => g.some((st) => !st.taken && !st.fee)));
    const strictFree = !!opts.free && anyFree;                     // economy seats all carry a fee in this demo: "free only" then means "cheapest"
    const okFor = (st, t) => !st.taken && !(st.type === "exit" && t.noExit) && (!strictFree || !st.fee);
    const rows = sec.rows.map((r) => ({ n: r.n, flat: r.groups.flatMap((g, gi) => g.map((st, k) => Object.assign({ gi, k }, st))) }));
    const seatScore = (st, rowI) => {
      let s = 0;
      if (pref === "window") s += st.pos === "Window" ? 3 : st.pos === "Aisle" ? 0.5 : -1.5;
      else if (pref === "aisle") s += st.pos === "Aisle" ? 3 : st.pos === "Window" ? 0.5 : -1.5;
      else s += st.pos === "Middle" ? -1.4 : st.pos === "Aisle" ? 0.5 : 0.35;
      if (opts.legroom && (st.type === "legroom" || st.type === "exit")) s += 2.5;
      if (opts.forward) s += Math.max(0, 1.5 - rowI * 0.08);
      s -= rowI * 0.01;
      s -= st.fee / (opts.free ? 90 : 500);
      return s;
    };
    const assign = (seats, order) => idx.map((x, j) => ({ x, st: seats[order[j]] }));
    let best = null;
    if (together && n > 1) {
      rows.forEach((r, ri) => {
        for (let a = 0; a + n <= r.flat.length; a++) {
          const w = r.flat.slice(a, a + n);
          const crossings = w.reduce((c, st, k) => c + (k && st.gi !== w[k - 1].gi ? 1 : 0), 0);
          const adjacent = w.every((st, k) => !k || (st.gi === w[k - 1].gi ? st.k === w[k - 1].k + 1 : true));
          if (!adjacent) continue;
          for (const order of [w.map((_, k) => k), w.map((_, k) => n - 1 - k)]) {
            const pairs = assign(w, order); if (pairs.some((p) => !okFor(p.st, p.x.t))) continue;
            const sc = pairs.reduce((s, p) => s + seatScore(p.st, ri), 0) - crossings * 2.5 + (n > 1 ? 4 : 0);
            if (!best || sc > best.sc) best = { sc, pairs, crossings };
          }
        }
      });
      if (!best) {      // no block in a single row: two adjacent rows, same letters, as close as possible
        for (let ri = 0; ri + 1 < rows.length; ri++) {
          const cand = [...rows[ri].flat.map((st) => [st, ri]), ...rows[ri + 1].flat.map((st) => [st, ri + 1])].filter(([st]) => !st.taken && (!strictFree || !st.fee));
          const sorted = cand.sort((a, b) => (seatScore(b[0], b[1]) - seatScore(a[0], a[1])));
          const pick = []; const used = new Set();
          for (const x of idx) { const c = sorted.find(([st]) => !used.has(st.id) && okFor(st, x.t)); if (!c) { pick.length = 0; break; } used.add(c[0].id); pick.push({ x, st: c[0], ri: c[1] }); }
          if (pick.length === n) { const sc = pick.reduce((s, p) => s + seatScore(p.st, p.ri), 0) - 8; if (!best || sc > best.sc) best = { sc, pairs: pick, crossings: 0, split: true }; }
        }
      }
    }
    if (!best) {       // independent best seats (also the fallback)
      const all = []; rows.forEach((r, ri) => r.flat.forEach((st) => all.push([st, ri])));
      const used = new Set(); const pairs = [];
      for (const x of idx) {
        const c = all.filter(([st]) => !used.has(st.id) && okFor(st, x.t)).sort((a, b) => seatScore(b[0], b[1]) - seatScore(a[0], a[1]))[0];
        if (c) { used.add(c[0].id); pairs.push({ x, st: c[0] }); }
      }
      best = { sc: 0, pairs, crossings: 0, solo: together && n > 1 };
    }
    best.pairs.forEach((p) => { res.seats[p.x.i] = p.st.id; res.fee += p.st.fee; });
    const got = best.pairs.length;
    if (got < n) res.notes.push(`Only ${got} of ${n} seats could be found${strictFree ? " without a fee" : ""}.`);
    if (together && n > 1) {
      const rowsUsed = [...new Set(best.pairs.map((p) => p.st.row))];
      if (best.solo || best.split || rowsUsed.length > 1) res.notes.push("There isn't a free block for the whole group in one row, so seats are as close as possible.");
      else { res.together = true; res.notes.push(best.crossings ? `Seated together in row ${rowsUsed[0]}, across the aisle.` : `Seated side by side in row ${rowsUsed[0]}.`); }
    }
    if (opts.free) res.notes.push(res.fee === 0 ? "No seat fees." : anyFree ? "" : "Every economy seat has a selection fee here, so these are the cheapest ones. Skip seat selection to be assigned a seat free at check-in (simulated).");
    res.notes = res.notes.filter(Boolean);
    return res;
  }

  /* =====================================================================================
     6. TRIP CHECK (before confirming)
     ===================================================================================== */
  /* itins: priced itineraries (same shape as search results). state: { seats, passengers, pax, bags, segKeys } */
  function tripCheck(itins, state) {
    const out = [], P = state.pax;
    itins.forEach((it, ii) => {
      const f = features(it), label = `${ii ? "Return" : "Outbound"} ${it.from} → ${it.to}`;
      f.lays.forEach((l) => {
        if (l.tight) out.push({ level: "warn", title: `${label}: tight connection in ${l.city}`, detail: `Only ${E.fmtDur(l.mins)} between flights${l.interline ? " on different airlines" : ""}${l.change ? " and you must change airports" : ""}. ${E.fmtDur(l.need)} or more is advised. Consider another flight.`, fix: "flights" });
        if (l.night) out.push({ level: "info", title: `${label}: overnight layover in ${l.city}`, detail: `You wait ${E.fmtDur(l.mins)} through the night. Check whether you can leave the airport or need a place to rest.` });
      });
      if (f.interline) out.push({ level: "info", title: `${label}: more than one airline`, detail: "Bags may need to be collected and re-checked between flights in this sample itinerary." });
      const last = it.segs[it.segs.length - 1];
      if (f.lateArr) out.push({ level: "info", title: `${label}: arrives at ${hhmm(last.arr, E.AP[it.to].tz)}`, detail: "Late-night arrivals can mean limited airport transport and hotel check-in. Plan how you'll get from the airport." });
      if (E.dayDiff(E.localDateKey(it.segs[0].dep, E.AP[it.from].tz), E.localDateKey(last.arr, E.AP[it.to].tz)) > 0) out.push({ level: "info", title: `${label}: arrives the next day`, detail: "The arrival date is later than the departure date. Keep this in mind for hotel nights and pick-ups." });
      if (!f.bagIncluded && !state.bags) out.push({ level: "info", title: `${label}: no checked bag included`, detail: `This low-cost fare includes a cabin bag only. A checked bag adds ${money(E.BAG_FEE)} each; you can add one in the price section above.` });
    });
    // seating
    const travellers = P.adults + P.children;
    if (travellers > 1 && state.segKeys) {
      const unseated = [];
      state.segKeys.forEach(({ key, seg }) => {
        const ids = (state.seats[key] || []).filter(Boolean);
        if (!ids.length) { unseated.push(seg.flight); return; }
        if (ids.length < travellers) { out.push({ level: "info", title: `Seats chosen for ${ids.length} of ${travellers} travellers on ${seg.flight}`, detail: "The others will be assigned at check-in (simulated).", fix: "seats" }); return; }
        const rows = ids.map((id) => parseInt(id, 10)), codes = ids.map((id) => id.replace(/\d+/, "").charCodeAt(0));
        const sameRow = rows.every((r) => r === rows[0]);
        if (!sameRow) out.push({ level: "warn", title: `Your group isn't in one row on ${seg.flight}`, detail: `Seats: ${ids.join(", ")}. The seat assistant can find seats together.`, fix: "seats" });
        else if (Math.max(...codes) - Math.min(...codes) + 1 > travellers + 1) out.push({ level: "info", title: `Your group is spread out within row ${rows[0]} on ${seg.flight}`, detail: `Seats: ${ids.join(", ")}.`, fix: "seats" });
      });
      if (unseated.length) out.push({ level: "info", title: unseated.length === state.segKeys.length ? "No seats chosen yet" : `No seats chosen on ${unseated.join(", ")}`, detail: "Seats will be assigned at check-in (simulated), and a group may be split up. The seat assistant can pick seats together in one tap.", fix: "seats" });
    }
    if (P.children && state.segKeys) {
      state.segKeys.forEach(({ key, seg }) => {
        const mine = state.seats[key] || [], pl = []; for (let i = 0; i < P.adults; i++) pl.push("Adult"); for (let i = 0; i < P.children; i++) pl.push("Child");
        pl.forEach((t, i) => { if (t !== "Child" || !mine[i]) return; const row = parseInt(mine[i], 10); const adultInRow = pl.some((t2, j) => t2 === "Adult" && mine[j] && parseInt(mine[j], 10) === row); if (!adultInRow) out.push({ level: "warn", title: `A child isn't seated with an adult on ${seg.flight}`, detail: `Passenger ${i + 1} has seat ${mine[i]} with no adult in the same row.`, fix: "seats" }); });
      });
    }
    out.push({ level: "info", title: "Check your passport and entry rules", detail: "Many countries ask that a passport is valid for several months after your trip, and some require a visa. Always confirm with the official source for your destination. This demo can't check it for you." });
    const warns = out.filter((o) => o.level === "warn").length;
    return { items: out, warns, clear: warns === 0 };
  }

  window.Brain = { parseTrip, resolvePlace, analyze, picks, explainPick, features, layovers, priceInsight, learn, profile, resetProfile, setLearning, autoSeats, tripCheck, PRIORITIES, BUCKETS, bucketOf };
})();
