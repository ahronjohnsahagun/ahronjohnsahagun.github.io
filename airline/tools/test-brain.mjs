/* Tests for js/brain.js (the "intelligence" layer). No dependencies, no browser:
     node tools/test-brain.mjs
   Loads the real airport / airline / fleet data and the real engine into a sandbox, then checks the parser,
   scoring, price insight, preference memory, seat assistant and trip check against concrete expectations. */
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const win = {}; const store = {};
const ctx = vm.createContext({
  window: win, console, Intl, Date, Math, JSON, Object, Array, Set, Map, String, Number, parseInt, parseFloat, isNaN, RegExp,
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } }
});
for (const f of ["data/airports", "data/airlines", "data/fleet", "data/destinations", "engine", "brain"]) {
  vm.runInContext("Object.assign(globalThis, window)", ctx);
  vm.runInContext(fs.readFileSync(path.join(root, "js", f + ".js"), "utf8"), ctx, { filename: f + ".js" });
}
const E = win.Engine, B = win.Brain;

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log("  ok  " + name); } catch (e) { fail++; console.log("FAIL  " + name + "\n      " + e.message); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || "expected"}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`); };
const ok = (c, m) => { if (!c) throw new Error(m || "assertion failed"); };
const TODAY = "2026-12-14";   // a Monday
const P = (txt, o = {}) => B.parseTrip(txt, Object.assign({ today: TODAY }, o));

console.log("\nParser");
t("full request: route, weekday, pax, cabin, nonstop, budget", () => {
  const r = P("Manila to Tokyo next Friday, 2 adults, business class, nonstop under 40k");
  eq([r.q.from, r.q.to, r.q.dep, r.q.trip, r.q.pax.adults, r.q.cabin], ["MNL", "HND", "2026-12-25", "one", 2, "J"]);
  ok(r.filters.nonstop, "nonstop"); eq(r.filters.maxPrice, 40000, "budget in PHP"); ok(r.ok);
});
t("'this friday' is the coming one, 'next friday' the one after this week", () => {
  eq(P("to Seoul this friday").q.dep, "2026-12-18"); eq(P("to Seoul next friday").q.dep, "2026-12-25");
  eq(P("to Seoul on monday").q.dep, "2026-12-21", "bare weekday on the same weekday means next week");
});
t("tomorrow / today / tonight / in N days / next week", () => {
  eq(P("flights to Seoul tomorrow").q.dep, "2026-12-15"); eq(P("Manila to Hong Kong tonight").q.dep, TODAY);
  eq(P("to Bangkok in 10 days").q.dep, "2026-12-24"); eq(P("to Bangkok next week").q.dep, "2026-12-21");
});
t("airport codes: MNL-SIN, MNL SIN, mnl to sin", () => {
  for (const s of ["MNL-SIN jan 5", "MNL SIN jan 5", "mnl to sin jan 5"]) { const r = P(s); eq([r.q.from, r.q.to, r.q.dep], ["MNL", "SIN", "2027-01-05"], s); }
});
t("month/day forms and a year rollover", () => {
  eq(P("to Rome 5 January").q.dep, "2027-01-05"); eq(P("to Rome january 5th 2027").q.dep, "2027-01-05"); eq(P("to Rome on 2027-02-03").q.dep, "2027-02-03");
  eq(P("to Rome dec 20").q.dep, "2026-12-20"); eq(P("to Rome dec 2").q.dep, "2027-12-02", "a past day this year means next year");
});
t("date ranges give a round trip", () => {
  let r = P("MNL-SIN jan 5 to jan 12"); eq([r.q.dep, r.q.ret, r.q.trip], ["2027-01-05", "2027-01-12", "round"]);
  r = P("Manila to Bali 5-12 January"); eq([r.q.dep, r.q.ret], ["2027-01-05", "2027-01-12"]);
  r = P("Manila to Bali depart 5 January return 12 January round trip"); eq([r.q.dep, r.q.ret], ["2027-01-05", "2027-01-12"]);
});
t("durations: 'for 5 days', '3 nights', 'for the weekend'", () => {
  let r = P("to Bali on jan 5 for 5 days"); eq([r.q.ret, r.q.trip], ["2027-01-10", "round"]);
  r = P("Singapore this weekend for 3 nights"); eq([r.q.dep, r.q.ret], ["2026-12-19", "2026-12-22"]);
  r = P("to Singapore for the weekend"); eq([r.q.dep, r.q.ret], ["2026-12-19", "2026-12-20"]);
});
t("travellers: family of 4, wife + baby, solo, groups", () => {
  eq(P("to Seoul family of 4").q.pax, { adults: 2, children: 2, infants: 0 });
  eq(P("from Cebu to Dubai dec 20 with my wife and a baby").q.pax, { adults: 2, children: 0, infants: 1 });
  eq(P("to Seoul solo").q.pax, { adults: 1, children: 0, infants: 0 });
  eq(P("to Seoul 3 adults 2 kids 1 infant").q.pax, { adults: 3, children: 2, infants: 1 });
  eq(P("flights to Seoul for 4 people").q.pax.adults, 4);
  eq(P("to Seoul 1 adult 3 infants").q.pax.infants, 1, "infants can't outnumber adults");
});
t("kids with no adult count assume one adult, and say so", () => {
  const r = P("to the USA in 2 weeks, 2 kids"); eq(r.q.pax, { adults: 1, children: 2, infants: 0 }); ok(r.chips.find((c) => c.key === "pax").assumed, "marked as assumed");
});
t("countries resolve to a sensible gateway", () => {
  eq(P("Manila to the USA").q.to, "JFK"); eq(P("Manila to UK").q.to, "LHR"); eq(P("to Japan").q.to, "HND"); eq(P("to South Korea").q.to, "ICN");
});
t("origin defaults to the supplied airport; explicit origin wins", () => {
  eq(P("to Seoul", { from: "CEB" }).q.from, "CEB"); eq(P("Dubai to Manila").q.from, "DXB"); eq(P("from Cebu to Dubai").q.from, "CEB");
});
t("cabins, and 'business trip' is not business class", () => {
  eq(P("to Seoul premium economy").q.cabin, "W"); eq(P("to Seoul first class").q.cabin, "F"); eq(P("to Seoul in business").q.cabin, "J");
  eq(P("business trip to Singapore").q.cabin, undefined); eq(P("to Singapore for business").q.cabin, undefined);
});
t("budgets: k, currency symbols, 'total', durations are not budgets", () => {
  eq(P("to Seoul under ₱25,000").filters.maxPrice, 25000); eq(P("to Seoul below 30k").filters.maxPrice, 30000);
  eq(P("to Paris under $800").filters.maxPrice, Math.round(800 / 1 * 58.5), "USD converted at the demo rate");
  eq(P("to Seoul 2 adults under 60k total").filters.maxPrice, 30000, "total split across the group");
  const d = P("to London under 10 hours"); eq(d.filters.maxDur, 600); eq(d.filters.maxPrice, undefined);
  eq(P("to Seoul within 3 days").filters.maxPrice, undefined);
});
t("time of day, arrival time, priorities", () => {
  const r = P("cheapest flight to Osaka in the morning arriving in the evening");
  eq(r.filters.dep, [0, 1]); eq(r.filters.arr, [3]); eq(r.priority, "cheapest");
  eq(P("fastest way to Seoul").priority, "fastest"); eq(P("a comfortable trip to Seoul").priority, "comfort");
  ok(P("to Seoul avoid red-eye flights").prefs.avoidRedeye);
});
t("airlines only after a cue; 'to Singapore' stays a place; via = stopover", () => {
  const a = P("Manila to Singapore on Cebu Pacific"); eq([a.q.to, a.filters.airlines], ["SIN", ["5J"]]);
  const b = P("Manila to Singapore"); eq(b.filters.airlines, undefined);
  const c = P("Manila to London via Dubai on Emirates"); eq([c.q.to, c.filters.via, c.filters.airlines], ["LHR", "DXB", ["EK"]]);
  eq(P("Manila to London with Philippine Airlines").filters.airlines, ["PR"]);
});
t("bare place names need a capital or a cue; adjectives are not cities", () => {
  eq(P("Tokyo").q.to, "HND"); eq(P("Manila Seoul dec 24").q.to, "ICN"); eq(P("trip in japan").q.to, "HND");
  const r = P("a nice trip to Tokyo"); eq(r.q.to, "HND", "'nice' is not Nice");
  eq(P("something nice and cheap").ok, false);
});
t("one date → one way (assumed); with a return → round trip; none → default trip type", () => {
  eq(P("to Seoul dec 20").q.trip, "one"); eq(P("to Seoul dec 20 round trip").q.trip, "round"); eq(P("to Seoul", { trip: "round" }).q.trip, "round");
  ok(P("to Seoul dec 20").chips.find((c) => c.key === "trip").assumed);
  ok(P("to Seoul").chips.find((c) => c.key === "dep").assumed, "an unspoken date is shown as assumed");
});
t("failure modes are explained, not silent", () => {
  let r = P("asdf qwerty"); eq(r.ok, false); ok(r.notes.length > 0);
  r = P("Manila to Manila"); eq(r.ok, false); ok(/same/i.test(r.notes.join(" ")));
  r = P(""); eq(r.ok, false);
  r = P("to Seoul under 100"); eq(r.filters.maxPrice, undefined, "an impossibly low budget is ignored and said so");
});
t("flexible dates pick the cheapest day inside the window", () => {
  const future = E.addDays(E.todayKey(), 40);
  const r = B.parseTrip(`Manila to Singapore on ${future} flexible ±3 days`, { today: E.todayKey() });
  ok(r.flex && r.flex.days === 3, "flex detected");
  const win = []; for (let d = -3; d <= 3; d++) win.push(E.lowestFare("MNL", "SIN", E.addDays(future, d), "Y"));
  eq(r.flex.fare, Math.min(...win.filter((x) => x != null)), "picked the window minimum");
});

console.log("\nRanking");
const DATE = E.addDays(E.todayKey(), 30);
const flights = E.search({ from: "MNL", to: "SIN", date: DATE, cabin: "Y" }).flights;
t("scores are 0-100, ordered sensibly, with reasons", () => {
  ok(flights.length >= 3, "enough sample flights");
  B.analyze(flights, {});
  flights.forEach((f) => { ok(f.smart.score >= 0 && f.smart.score <= 100, "score range"); ok(["low", "medium", "high"].includes(f.smart.risk)); });
  const p = B.picks(flights); ok(p.best && p.cheapest && p.fastest);
  eq(p.cheapest.adult, Math.min(...flights.map((f) => f.adult)), "cheapest pick is the cheapest");
  eq(p.fastest.duration, Math.min(...flights.map((f) => f.duration)), "fastest pick is the fastest");
});
t("priority changes the ranking in the right direction", () => {
  B.analyze(flights, { priority: "cheapest" }); const c = B.picks(flights).best;
  B.analyze(flights, { priority: "fastest" }); const f = B.picks(flights).best;
  ok(c.adult <= f.adult + 1, "lowest-price priority doesn't pick a pricier flight than fastest priority");
  ok(f.duration <= c.duration, "fastest priority doesn't pick a slower flight");
});
t("a tight, risky connection is flagged and ranks below a safe one", () => {
  const mk = (id, lay) => ({ id, adult: 9000, duration: 400, stops: 1, lcc: false, seatsLeft: 9, refundable: false, carrier: "EK", from: "MNL", to: "LHR", baggage: { checked: "1 × 23 kg" },
    segs: [{ carrier: "EK", from: "MNL", to: "DXB", dep: Date.UTC(2027, 2, 1, 0, 0), arr: Date.UTC(2027, 2, 1, 8, 0), dur: 480, flight: "EK 1" }, { carrier: "EK", from: "DXB", to: "LHR", dep: Date.UTC(2027, 2, 1, 8, 0) + lay * 60000, arr: Date.UTC(2027, 2, 1, 16, 0) + lay * 60000, dur: 480, flight: "EK 2" }] });
  const safe = mk("safe", 120), tight = mk("tight", 35), long = mk("long", 600);
  B.analyze([safe, tight, long], {});
  ok(tight.smart.risk === "high" && tight.smart.cons.some((c) => /Tight/.test(c)), "tight connection flagged high risk");
  ok(safe.smart.risk === "low", "a 2h same-airline connection is low risk");
  ok(safe.smart.score > tight.smart.score && safe.smart.score > long.smart.score, "safe connection outranks tight and very long ones");
  ok(long.smart.cons.some((c) => /layover/i.test(c)), "very long layover noted");
});
t("low-cost fares are compared by true cost including a bag", () => {
  const lcc = flights.find((f) => !f.smart.bagIncluded);
  if (lcc) { eq(lcc.smart.trueCost, lcc.adult + E.BAG_FEE); ok(lcc.smart.cons.some((c) => /No checked bag/.test(c))); }
});
t("explanations are produced for the top pick", () => { B.analyze(flights, {}); ok(/Scores \d+\/100/.test(B.explainPick(B.picks(flights).best, flights))); });

console.log("\nPrice insight");
t("verdict, window stats and the lead-time forecast", () => {
  const far = E.addDays(E.todayKey(), 120), pi = B.priceInsight("MNL", "SIN", far, "Y");
  ok(pi.ok); ok(["great", "fair", "high"].includes(pi.verdict)); ok(pi.min <= pi.cur && pi.cur <= pi.max);
  ok(pi.forecast && pi.forecast.inDays === 30 && pi.forecast.rise >= 10, "beyond 90 days, the model steps up once inside 90 (in 30 days): " + JSON.stringify(pi.forecast));
  const near = B.priceInsight("MNL", "SIN", E.addDays(E.todayKey(), 3), "Y"); ok(near.forecast === null, "no step left inside a week");
  const mid = B.priceInsight("MNL", "SIN", E.addDays(E.todayKey(), 40), "Y"); eq(mid.forecast.inDays, 20); ok(mid.forecast.rise === 16);
});
t("a cheaper nearby date is suggested only when worth it", () => {
  const pi = B.priceInsight("MNL", "SIN", E.addDays(E.todayKey(), 45), "Y");
  if (pi.cheapest) { ok(pi.cheapest.fare < pi.cur); ok(pi.cheapest.savePct >= 0.06 || pi.cheapest.save >= 600); }
  eq(pi.series.filter((s) => s.k === pi.date).length, 1);
});

console.log("\nPreference memory");
t("learns habits only after two choices, can be reset and turned off", () => {
  B.resetProfile(); eq(B.profile().n, 0);
  B.analyze(flights, {});
  const ns = flights.slice().sort((a, b) => a.stops - b.stops)[0];
  B.learn(ns, flights); eq(B.profile().stopPref, null, "one choice is not a habit");
  B.learn(ns, flights); B.learn(ns, flights);
  eq(B.profile().stopPref, Math.min(ns.stops, 2)); ok(B.profile().lines.length > 0);
  B.analyze(flights, { learned: B.profile() }); ok(ns.smart.pros.some((p) => /Matches your habits/.test(p)), "habit is named in the reasons");
  B.resetProfile(); eq(B.profile().n, 0);
  B.setLearning(false); B.learn(ns, flights); eq(B.profile().n, 0, "no learning while off");
  B.setLearning(true); B.learn(ns, flights); eq(B.profile().n, 1);
  B.resetProfile();
});

console.log("\nSeat assistant");
const segFor = (cabin) => { const f = E.search({ from: "MNL", to: "SIN", date: DATE, cabin }).flights[0]; return { seg: f.segs[0], map: E.seatMap(f.segs[0]) }; };
const rowOf = (id) => parseInt(id, 10), letter = (id) => id.replace(/\d+/, "");
t("a group of three sits side by side in one row", () => {
  const { map } = segFor("Y");
  const r = B.autoSeats(map, [{ type: "Adult" }, { type: "Adult" }, { type: "Child", noExit: true }], { cabin: "Y", together: true });
  ok(r.seats.every(Boolean), "all seated"); ok(r.seats.every((s) => rowOf(s) === rowOf(r.seats[0])), "same row"); ok(r.together, r.notes.join(" "));
  const l = r.seats.map(letter).map((c) => c.charCodeAt(0)).sort(); ok(l[2] - l[0] <= 3, "adjacent letters: " + r.seats);
  const taken = new Set(map.sections.flatMap((s) => s.rows.flatMap((x) => x.groups.flat())).filter((s) => s.taken).map((s) => s.id));
  ok(r.seats.every((s) => !taken.has(s)), "never an occupied seat");
});
t("exit rows are never given to children or adults with infants", () => {
  const { map } = segFor("Y");
  for (const pref of ["any", "window", "aisle"]) {
    const r = B.autoSeats(map, [{ type: "Child", noExit: true }, { type: "Adult", noExit: true }], { cabin: "Y", together: true, legroom: true, pref });
    const byId = Object.fromEntries(map.sections.flatMap((s) => s.rows.flatMap((x) => x.groups.flat())).map((s) => [s.id, s]));
    r.seats.filter(Boolean).forEach((id) => ok(byId[id].type !== "exit", `${pref}: ${id} is an exit-row seat`));
  }
});
t("infants don't get a seat; window / aisle preferences are honoured", () => {
  const { map } = segFor("Y"); const byId = Object.fromEntries(map.sections.flatMap((s) => s.rows.flatMap((x) => x.groups.flat())).map((s) => [s.id, s]));
  const r = B.autoSeats(map, [{ type: "Adult" }, { type: "Infant" }], { cabin: "Y", pref: "window" });
  eq(r.seats[1], null); eq(byId[r.seats[0]].pos, "Window");
  const a = B.autoSeats(map, [{ type: "Adult" }], { cabin: "Y", pref: "aisle" }); eq(byId[a.seats[0]].pos, "Aisle");
});
t("legroom and cheapest options", () => {
  const { map } = segFor("Y"); const byId = Object.fromEntries(map.sections.flatMap((s) => s.rows.flatMap((x) => x.groups.flat())).map((s) => [s.id, s]));
  const L = B.autoSeats(map, [{ type: "Adult" }], { cabin: "Y", legroom: true }); ok(["legroom", "exit"].includes(byId[L.seats[0]].type), "extra-legroom seat chosen: " + L.seats[0]);
  const C = B.autoSeats(map, [{ type: "Adult" }, { type: "Adult" }], { cabin: "Y", free: true, together: false });
  const minFee = Math.min(...Object.values(byId).filter((s) => !s.taken && s.cabin === "Y").map((s) => s.fee));
  eq(C.fee, minFee * 2, "two cheapest seats"); ok(C.notes.some((n) => /cheapest|No seat fees/.test(n)));
});
t("business cabin seats are free and in the right cabin", () => {
  const f = E.search({ from: "MNL", to: "SIN", date: DATE, cabin: "J" }).flights[0];
  if (f) { const map = E.seatMap(f.segs[0]); const r = B.autoSeats(map, [{ type: "Adult" }, { type: "Adult" }], { cabin: "J", together: true }); eq(r.fee, 0); ok(r.seats.every(Boolean)); }
});
t("a group larger than a seat block still comes out together or says why", () => {
  const { map } = segFor("Y"); const people = Array.from({ length: 6 }, () => ({ type: "Adult" }));
  const r = B.autoSeats(map, people, { cabin: "Y", together: true });
  ok(r.seats.every(Boolean), "six seated"); ok(r.notes.length > 0);
  ok(r.seats.every((s) => rowOf(s) === rowOf(r.seats[0])) || /close as possible/.test(r.notes.join(" ")));
});

console.log("\nTrip check");
t("flags a split group and a child alone; clean trip has no warnings", () => {
  const it = E.search({ from: "MNL", to: "SIN", date: DATE, cabin: "Y" }).flights.find((f) => f.stops === 0) || flights[0];
  const segKeys = it.segs.map((seg, i) => ({ key: `0-${i}`, seg, it }));
  const pax = { adults: 2, children: 1, infants: 0 };
  let r = B.tripCheck([it], { pax, seats: { "0-0": ["12A", "20C", "12B"] }, segKeys, bags: 0 });
  ok(r.items.some((i) => /isn't in one row/.test(i.title)), "split group flagged"); ok(r.warns >= 1 && !r.clear);
  r = B.tripCheck([it], { pax, seats: { "0-0": ["12A", "12B", "12C"] }, segKeys, bags: 0 });
  eq(r.warns, 0, "together = no warnings: " + r.items.map((i) => i.title));
  r = B.tripCheck([it], { pax: { adults: 1, children: 0, infants: 0 }, seats: {}, segKeys, bags: 0 }); ok(!r.items.some((i) => /No seats chosen/.test(i.title)), "solo traveller isn't nagged about seats");
  r = B.tripCheck([it], { pax, seats: { "0-0": ["12A", "14B", "30C"] }, segKeys, bags: 0 }); ok(r.items.some((i) => /child/i.test(i.title)), "child without an adult in the row");
});
t("a tight connection raises a warning with a fix link", () => {
  const f = { from: "MNL", to: "LHR", adult: 9000, duration: 900, stops: 1, baggage: { checked: "1 × 23 kg" }, carrier: "EK",
    segs: [{ carrier: "EK", from: "MNL", to: "DXB", dep: Date.UTC(2027, 2, 1, 0), arr: Date.UTC(2027, 2, 1, 8), flight: "EK 1" }, { carrier: "QR", from: "DXB", to: "LHR", dep: Date.UTC(2027, 2, 1, 8, 40), arr: Date.UTC(2027, 2, 1, 16), flight: "QR 2" }] };
  const r = B.tripCheck([f], { pax: { adults: 1, children: 0, infants: 0 }, seats: {}, segKeys: [], bags: 0 });
  const w = r.items.find((i) => i.level === "warn"); ok(w && /tight connection/i.test(w.title) && w.fix === "flights");
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
