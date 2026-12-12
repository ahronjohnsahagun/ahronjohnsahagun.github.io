/* Aircraft catalogue, airline fleets and cabin configurations
   ----------------------------------------------------------------------------
   AIRCRAFT        one record per supported model/variant (manufacturer data: typical range, ICAO type).
   CABIN_CONFIGS   reusable cabin layouts. Each cabin lists its seat groups (letters between aisles),
                   row range, exit rows, seat type and pitch. Seat maps are GENERATED from these records.
   FLEETS          airline -> [aircraft id, status, configuration id]. Status: active | on-order | retired.
                   Only "active" aircraft are assigned to sample flights.

   Accuracy notes
   • Fleet lists were compiled from public fleet information as of mid-2026 and list passenger aircraft only.
     Airlines change fleets often; verify against the airline before relying on them.
   • Cabin configurations are SIMULATED: they model typical layouts for each aircraft type and cabin mix,
     not any airline's certified seat map. The UI labels them that way. */
window.AIRCRAFT = {
  //  id            manufacturer  model / variant            category        ICAO   range km  silhouette
  "a220-100":  ["Airbus", "A220", "A220-100", "Narrow-body", "BCS1", 6300, "nb"],
  "a220-300":  ["Airbus", "A220", "A220-300", "Narrow-body", "BCS3", 6200, "nb"],
  "a319":      ["Airbus", "A320 family", "A319", "Narrow-body", "A319", 6800, "nb"],
  "a320":      ["Airbus", "A320 family", "A320", "Narrow-body", "A320", 6100, "nb"],
  "a320neo":   ["Airbus", "A320neo family", "A320neo", "Narrow-body", "A20N", 6300, "nb"],
  "a321":      ["Airbus", "A320 family", "A321", "Narrow-body", "A321", 5900, "nb"],
  "a321neo":   ["Airbus", "A320neo family", "A321neo", "Narrow-body", "A21N", 7400, "nb"],
  "a321xlr":   ["Airbus", "A320neo family", "A321XLR", "Narrow-body", "A21N", 8700, "nb"],
  "a330-200":  ["Airbus", "A330", "A330-200", "Wide-body", "A332", 13400, "wb"],
  "a330-300":  ["Airbus", "A330", "A330-300", "Wide-body", "A333", 11700, "wb"],
  "a330-900":  ["Airbus", "A330neo", "A330-900", "Wide-body", "A339", 13300, "wb"],
  "a340-300":  ["Airbus", "A340", "A340-300", "Wide-body", "A343", 13500, "quad"],
  "a340-600":  ["Airbus", "A340", "A340-600", "Wide-body", "A346", 14400, "quad"],
  "a350-900":  ["Airbus", "A350", "A350-900", "Wide-body", "A359", 15300, "wb"],
  "a350-1000": ["Airbus", "A350", "A350-1000", "Wide-body", "A35K", 16100, "wb"],
  "a380":      ["Airbus", "A380", "A380-800", "Wide-body (double deck)", "A388", 15000, "a380"],
  "b737-700":  ["Boeing", "737 Next Generation", "737-700", "Narrow-body", "B737", 6300, "nb"],
  "b737-800":  ["Boeing", "737 Next Generation", "737-800", "Narrow-body", "B738", 5400, "nb"],
  "b737-8":    ["Boeing", "737 MAX", "737-8 MAX", "Narrow-body", "B38M", 6500, "nb"],
  "b737-9":    ["Boeing", "737 MAX", "737-9 MAX", "Narrow-body", "B39M", 6500, "nb"],
  "b747-400":  ["Boeing", "747", "747-400", "Wide-body", "B744", 13400, "b747"],
  "b747-8":    ["Boeing", "747", "747-8", "Wide-body", "B748", 14300, "b747"],
  "b757-200":  ["Boeing", "757", "757-200", "Narrow-body", "B752", 7200, "nb"],
  "b757-300":  ["Boeing", "757", "757-300", "Narrow-body", "B753", 6400, "nb"],
  "b767-300er":["Boeing", "767", "767-300ER", "Wide-body", "B763", 11000, "wb"],
  "b767-400er":["Boeing", "767", "767-400ER", "Wide-body", "B764", 10400, "wb"],
  "b777-200er":["Boeing", "777", "777-200ER", "Wide-body", "B772", 13000, "wb"],
  "b777-300er":["Boeing", "777", "777-300ER", "Wide-body", "B77W", 13600, "wb"],
  "b777-9":    ["Boeing", "777X", "777-9", "Wide-body", "B779", 13500, "wb"],
  "b787-8":    ["Boeing", "787 Dreamliner", "787-8", "Wide-body", "B788", 13500, "wb"],
  "b787-9":    ["Boeing", "787 Dreamliner", "787-9", "Wide-body", "B789", 14000, "wb"],
  "b787-10":   ["Boeing", "787 Dreamliner", "787-10", "Wide-body", "B78X", 11700, "wb"],
  "e170":      ["Embraer", "E-Jet", "E170", "Regional jet", "E170", 3900, "rj"],
  "e175":      ["Embraer", "E-Jet", "E175", "Regional jet", "E175", 3700, "rj"],
  "e190":      ["Embraer", "E-Jet", "E190", "Regional jet", "E190", 4500, "rj"],
  "e195":      ["Embraer", "E-Jet", "E195", "Regional jet", "E195", 4200, "rj"],
  "e195e2":    ["Embraer", "E-Jet E2", "E195-E2", "Regional jet", "E295", 4800, "rj"],
  "atr72":     ["ATR", "ATR 72", "ATR 72-600", "Turboprop", "AT76", 1500, "tp"],
  "dh8d":      ["De Havilland Canada", "Dash 8", "Dash 8-400", "Turboprop", "DH8D", 2000, "tp"]
};

/* Cabin templates. groups = seat letters per block, aisles between blocks. rows = [first, last]. */
window.CABIN_CONFIGS = (function () {
  const Y = (groups, rows, exits = [], extra = {}) => Object.assign({ c: "Y", groups, rows, exits, seat: "Standard recliner", pitch: "29–31 in" }, extra);
  const W = (groups, rows, extra = {}) => Object.assign({ c: "W", groups, rows, exits: [], seat: "Premium recliner with leg rest", pitch: "37–38 in" }, extra);
  const J = (groups, rows, extra = {}) => Object.assign({ c: "J", groups, rows, exits: [], seat: "Lie-flat seat, direct aisle access", pitch: "Fully flat" }, extra);
  const JR = (groups, rows) => J(groups, rows, { seat: "Business recliner", pitch: "36–40 in" });
  const F = (groups, rows, extra = {}) => Object.assign({ c: "F", groups, rows, exits: [], seat: "Private suite with flat bed", pitch: "Suite" }, extra);
  const NB = ["ABC", "DEF"], A330Y = ["AC", "DEFG", "HK"], Y333 = ["ABC", "DEF", "HJK"], Y343 = ["ABC", "DEFG", "HJK"];
  const J121 = ["A", "DG", "K"], J222 = ["AC", "DG", "HK"], W232 = ["AC", "DEF", "HK"], W242 = ["AC", "DEFG", "HK"];
  return {
    "nb-y":        { name: "Single-class narrow-body", cabins: [Y(NB, [1, 31], [12, 13])] },
    "nb-jy":       { name: "Two-class narrow-body", cabins: [JR(["AC", "DF"], [1, 3]), Y(NB, [6, 30], [12, 13])] },
    "nb-jy-flat":  { name: "Two-class narrow-body, flat-bed business", cabins: [J(["A", "DF"], [1, 5]), Y(NB, [7, 30], [14, 15])] },
    "nb-757":      { name: "Two-class 757", cabins: [J(["AC", "DF"], [1, 4]), Y(NB, [8, 36], [17, 18])] },
    "a220-jy":     { name: "Two-class A220", cabins: [JR(["AC", "DF"], [1, 3]), Y(["AC", "DEF"], [4, 25], [11, 12])] },
    "rj-y":        { name: "Single-class regional jet", cabins: [Y(["AC", "DF"], [1, 25], [10, 11])] },
    "rj-jy":       { name: "Two-class regional jet", cabins: [JR(["A", "DF"], [1, 4]), Y(["AC", "DF"], [5, 25], [11, 12])] },
    "tp-y":        { name: "Turboprop", cabins: [Y(["AC", "DF"], [1, 18], [], { pitch: "29–30 in" })] },
    "a330-y":      { name: "High-density A330", cabins: [Y(Y333, [1, 52], [16, 34])] },
    "a330-jy":     { name: "Two-class A330", cabins: [J(J121, [1, 8]), Y(A330Y, [10, 44], [10, 27])] },
    "a330-jwy":    { name: "Three-class A330", cabins: [J(J121, [1, 7]), W(W232, [10, 12]), Y(A330Y, [15, 44], [15, 30])] },
    "a340-jwy":    { name: "Three-class A340", cabins: [J(J222, [1, 8]), W(W242, [10, 13]), Y(A330Y, [15, 45], [15, 31])] },
    "b767-jy":     { name: "Two-class 767", cabins: [J(J121, [1, 8]), Y(["AC", "DEF", "HK"], [10, 40], [20, 21])] },
    "b787-y":      { name: "Single-class 787", cabins: [Y(Y333, [1, 46], [14, 32])] },
    "b787-jy":     { name: "Two-class 787", cabins: [J(J121, [1, 8]), Y(Y333, [10, 43], [10, 27])] },
    "b787-jwy":    { name: "Three-class 787", cabins: [J(J121, [1, 7]), W(W232, [10, 13]), Y(Y333, [20, 45], [20, 32])] },
    "b777-jy":     { name: "Two-class 777", cabins: [J(J121, [1, 11]), Y(Y343, [15, 50], [15, 31])] },
    "b777-jwy":    { name: "Three-class 777", cabins: [J(J121, [1, 10]), W(W242, [20, 24]), Y(Y343, [30, 60], [30, 45])] },
    "b777-fjy":    { name: "Three-class 777 with First", cabins: [F(J121, [1, 2]), J(J121, [5, 12]), Y(Y343, [15, 52], [15, 32])] },
    "b777-fjwy":   { name: "Four-class 777", cabins: [F(["A", "E", "K"], [1, 2]), J(J121, [5, 12]), W(W242, [20, 23]), Y(Y343, [30, 58], [30, 44])] },
    "a350-jy":     { name: "Two-class A350", cabins: [J(J121, [1, 10]), Y(Y333, [11, 44], [11, 30])] },
    "a350-jwy":    { name: "Three-class A350", cabins: [J(J121, [1, 10]), W(W242, [30, 34]), Y(Y333, [40, 66], [40, 52])] },
    "a350-fjwy":   { name: "Four-class A350", cabins: [F(J121, [1, 2]), J(J121, [3, 11]), W(W242, [15, 18]), Y(Y333, [20, 48], [20, 36])] },
    "a380-fjy":    { name: "A380 (main and upper deck shown as one sequence)", cabins: [F(J121, [1, 3]), J(J121, [6, 16]), Y(Y343, [20, 60], [20, 43])] },
    "a380-fjwy":   { name: "A380 (main and upper deck shown as one sequence)", cabins: [F(J121, [1, 3]), J(J121, [6, 16]), W(W242, [20, 24]), Y(Y343, [30, 70], [30, 50])] },
    "b747-fjwy":   { name: "Four-class 747", cabins: [F(J121, [1, 2]), J(J222, [3, 10]), W(W242, [15, 18]), Y(Y343, [20, 56], [20, 37])] },
    "b747-fjy":    { name: "Three-class 747", cabins: [F(J121, [1, 2]), J(J222, [3, 10]), Y(Y343, [15, 55], [15, 33])] }
  };
})();

/* Airline fleets: "aircraft:status:config" (status a = active, o = on order, r = retired) */
window.FLEETS_RAW = {
  PR: "a321:a:nb-jy a321neo:a:nb-jy a330-300:a:a330-jy a350-900:a:a350-jwy b777-300er:a:b777-jwy a350-1000:o:a350-jwy",
  "5J": "a320:a:nb-y a320neo:a:nb-y a321neo:a:nb-y a330-900:a:a330-y atr72:a:tp-y",
  Z2: "a320:a:nb-y",
  AK: "a320:a:nb-y a320neo:a:nb-y a321neo:a:nb-y",
  SQ: "b737-8:a:nb-jy-flat a350-900:a:a350-jwy b787-10:a:b787-jy b777-300er:a:b777-fjwy a380:a:a380-fjwy b777-9:o:b777-fjwy",
  TR: "a320:a:nb-y a321neo:a:nb-y b787-8:a:b787-y b787-9:a:b787-y",
  JL: "b737-800:a:nb-jy a350-900:a:a350-jy a350-1000:a:a350-fjwy b787-8:a:b787-jwy b787-9:a:b787-jwy b777-300er:r:b777-fjwy a321neo:o:nb-jy",
  NH: "a320neo:a:nb-jy a321neo:a:nb-jy b737-800:a:nb-jy b787-8:a:b787-jy b787-9:a:b787-jwy b787-10:a:b787-jy b777-300er:a:b777-fjwy a380:a:a380-fjwy b777-9:o:b777-fjwy",
  MM: "a320:a:nb-y a321neo:a:nb-y",
  ZG: "b787-8:a:b787-jy",
  KE: "a220-300:a:a220-jy b737-8:a:nb-jy a321neo:a:nb-jy a330-300:a:a330-jy b777-300er:a:b777-fjy b787-9:a:b787-jy b787-10:a:b787-jy a380:a:a380-fjy b747-8:a:b747-fjy a350-1000:o:a350-jy",
  OZ: "a321neo:a:nb-jy a330-300:a:a330-jy a350-900:a:a350-jwy b777-200er:a:b777-jy a380:a:a380-fjy",
  "7C": "b737-800:a:nb-y b737-8:a:nb-y",
  CX: "a320neo:a:nb-jy a321neo:a:nb-jy a330-300:a:a330-jy a350-900:a:a350-jwy a350-1000:a:a350-jwy b777-300er:a:b777-fjwy b777-9:o:b777-fjwy",
  UO: "a320:a:nb-y a321neo:a:nb-y",
  HX: "a320:a:nb-jy a330-300:a:a330-jy",
  BR: "a321:a:nb-jy b787-9:a:b787-jwy b787-10:a:b787-jwy b777-300er:a:b777-jwy a350-1000:o:a350-jwy",
  CI: "b737-800:a:nb-jy a321neo:a:nb-jy a350-900:a:a350-jwy b777-300er:a:b777-jwy b787-10:o:b787-jwy",
  JX: "a321neo:a:nb-jy a330-900:a:a330-jwy a350-900:a:a350-fjwy a350-1000:o:a350-fjwy",
  CA: "a320neo:a:nb-jy a321:a:nb-jy a330-300:a:a330-jy a350-900:a:a350-jwy b777-300er:a:b777-fjy b787-9:a:b787-jwy b747-8:a:b747-fjy",
  MU: "a320neo:a:nb-jy a321:a:nb-jy a330-300:a:a330-jy a350-900:a:a350-jwy b777-300er:a:b777-jwy b787-9:a:b787-jy",
  CZ: "a320neo:a:nb-jy a321neo:a:nb-jy a330-300:a:a330-jy a350-900:a:a350-jwy b777-300er:a:b777-jwy b787-8:a:b787-jy b787-9:a:b787-jwy",
  HU: "b737-8:a:nb-jy b787-8:a:b787-jy b787-9:a:b787-jy a330-300:a:a330-jy",
  TG: "a320:a:nb-jy a321neo:a:nb-jy a350-900:a:a350-jy b777-300er:a:b777-jy b787-9:a:b787-jy",
  PG: "a319:a:nb-jy a320:a:nb-jy atr72:a:tp-y",
  FD: "a320:a:nb-y",
  MH: "b737-8:a:nb-jy a330-300:a:a330-jy a330-900:a:a330-jy a350-900:a:a350-jy",
  GA: "b737-800:a:nb-jy a330-300:a:a330-jy a330-900:a:a330-jy b777-300er:a:b777-jy",
  VN: "a321:a:nb-jy a321neo:a:nb-jy a350-900:a:a350-jwy b787-9:a:b787-jwy b787-10:a:b787-jwy",
  VJ: "a320:a:nb-y a321neo:a:nb-y a330-300:a:a330-y",
  BI: "a320neo:a:nb-jy b787-8:a:b787-jy",
  AI: "a320neo:a:nb-jy a321neo:a:nb-jy b787-8:a:b787-jy b777-300er:a:b777-fjy a350-900:a:a350-jwy a350-1000:o:a350-fjwy",
  "6E": "a320neo:a:nb-y a321neo:a:nb-jy atr72:a:tp-y a350-900:o:a350-jy",
  UL: "a320neo:a:nb-jy a321neo:a:nb-jy a330-300:a:a330-jy",
  BG: "b737-800:a:nb-jy b787-8:a:b787-jy b787-9:a:b787-jy dh8d:a:tp-y",
  KC: "a320neo:a:nb-jy a321neo:a:nb-jy b767-300er:a:b767-jy b787-9:o:b787-jy",
  HY: "a320neo:a:nb-jy a321neo:a:nb-jy b787-8:a:b787-jy",
  QF: "b737-800:a:nb-jy a321xlr:a:nb-jy-flat a330-300:a:a330-jy b787-9:a:b787-jwy a380:a:a380-fjwy a350-1000:o:a350-fjwy",
  VA: "b737-800:a:nb-jy b737-8:a:nb-jy",
  JQ: "a320:a:nb-y a321neo:a:nb-y b787-8:a:b787-jy",
  NZ: "a320neo:a:nb-y a321neo:a:nb-y atr72:a:tp-y b777-300er:a:b777-jwy b787-9:a:b787-jwy",
  FJ: "b737-8:a:nb-jy a330-200:a:a330-jy a330-900:a:a330-jy a350-900:a:a350-jy",
  EK: "a380:a:a380-fjwy b777-300er:a:b777-fjwy a350-900:a:a350-jwy b777-9:o:b777-fjwy b787-9:o:b787-jwy",
  EY: "a321neo:a:nb-jy b787-9:a:b787-jy b787-10:a:b787-jy a350-1000:a:a350-jy a380:a:a380-fjy b777-300er:r:b777-fjy",
  FZ: "b737-800:a:nb-jy b737-8:a:nb-jy b737-9:a:nb-jy",
  G9: "a320:a:nb-y a321neo:a:nb-y",
  QR: "a320:a:nb-jy b737-8:a:nb-jy a350-900:a:a350-jy a350-1000:a:a350-jy b777-300er:a:b777-jy b787-8:a:b787-jy b787-9:a:b787-jy a380:a:a380-fjy b777-9:o:b777-jy",
  SV: "a320neo:a:nb-jy a321neo:a:nb-jy a330-300:a:a330-jy b777-300er:a:b777-fjy b787-9:a:b787-jy b787-10:a:b787-jy",
  WY: "b737-8:a:nb-jy b787-8:a:b787-jy b787-9:a:b787-jy",
  GF: "a320neo:a:nb-jy a321neo:a:nb-jy b787-9:a:b787-jy",
  KU: "a320neo:a:nb-jy b777-300er:a:b777-fjy",
  RJ: "a320:a:nb-jy e175:a:rj-jy e195:a:rj-jy b787-8:a:b787-jy",
  LY: "b737-800:a:nb-jy b777-200er:a:b777-jwy b787-8:a:b787-jwy b787-9:a:b787-jwy",
  BA: "a320:a:nb-jy a320neo:a:nb-jy a321neo:a:nb-jy e190:a:rj-jy b777-200er:a:b777-jwy b777-300er:a:b777-fjwy b787-8:a:b787-jwy b787-9:a:b787-jwy b787-10:a:b787-jwy a350-1000:a:a350-jwy a380:a:a380-fjwy b747-400:r:b747-fjwy b777-9:o:b777-fjwy",
  VS: "a330-300:a:a330-jwy a330-900:a:a330-jwy b787-9:a:b787-jwy a350-1000:a:a350-jwy",
  U2: "a319:a:nb-y a320:a:nb-y a320neo:a:nb-y a321neo:a:nb-y",
  EI: "a320:a:nb-y a320neo:a:nb-y a321neo:a:nb-jy-flat a321xlr:a:nb-jy-flat a330-300:a:a330-jy",
  FR: "b737-800:a:nb-y b737-8:a:nb-y",
  LH: "a320neo:a:nb-jy a321neo:a:nb-jy a330-300:a:a330-jy a340-300:a:a340-jwy a340-600:a:a340-jwy a350-900:a:a350-jwy b787-9:a:b787-jwy b747-400:a:b747-fjwy b747-8:a:b747-fjwy a380:a:a380-fjwy b777-9:o:b777-fjwy",
  AF: "a220-300:a:a220-jy a320:a:nb-jy a321:a:nb-jy a330-200:a:a330-jwy a350-900:a:a350-jwy b777-300er:a:b777-fjwy b787-9:a:b787-jwy a380:r:a380-fjwy",
  KL: "b737-800:a:nb-jy a321neo:a:nb-jy e175:a:rj-jy e195e2:a:rj-jy b777-200er:a:b777-jwy b777-300er:a:b777-jwy b787-9:a:b787-jwy b787-10:a:b787-jwy a350-900:o:a350-jwy",
  TK: "a321neo:a:nb-jy b737-8:a:nb-jy a330-300:a:a330-jy a350-900:a:a350-jy b777-300er:a:b777-jy b787-9:a:b787-jy a350-1000:o:a350-jy",
  PC: "b737-800:a:nb-y a320neo:a:nb-y a321neo:a:nb-y",
  LX: "a220-100:a:a220-jy a220-300:a:a220-jy a320neo:a:nb-jy a321neo:a:nb-jy a330-300:a:a330-jwy a340-300:a:a340-jwy b777-300er:a:b777-fjwy a350-900:o:a350-fjwy",
  OS: "a320:a:nb-jy e195:a:rj-jy b777-200er:a:b777-jwy b787-9:a:b787-jwy",
  SN: "a319:a:nb-jy a320:a:nb-jy a330-300:a:a330-jwy",
  IB: "a320neo:a:nb-jy a321neo:a:nb-jy a321xlr:a:nb-jy-flat a330-200:a:a330-jwy a330-300:a:a330-jwy a350-900:a:a350-jwy",
  UX: "b737-800:a:nb-jy b787-8:a:b787-jy b787-9:a:b787-jy",
  VY: "a320:a:nb-y a321neo:a:nb-y",
  TP: "a320neo:a:nb-jy a321neo:a:nb-jy e195e2:a:rj-jy a330-900:a:a330-jwy",
  AZ: "a220-100:a:a220-jy a220-300:a:a220-jy a320neo:a:nb-jy a321neo:a:nb-jy a330-900:a:a330-jwy a350-900:a:a350-jwy",
  AY: "a320:a:nb-jy a321:a:nb-jy a330-300:a:a330-jwy a350-900:a:a350-jwy atr72:a:tp-y",
  SK: "a320neo:a:nb-jy a321neo:a:nb-jy a330-300:a:a330-jwy a350-900:a:a350-jwy",
  DY: "b737-800:a:nb-y b737-8:a:nb-y",
  FI: "b737-8:a:nb-jy b737-9:a:nb-jy b757-200:a:nb-757 a321neo:a:nb-jy b767-300er:r:b767-jy",
  LO: "b737-8:a:nb-jy e175:a:rj-jy e195:a:rj-jy b787-8:a:b787-jwy b787-9:a:b787-jwy a220-300:o:a220-jy",
  W6: "a320neo:a:nb-y a321neo:a:nb-y a321xlr:o:nb-y",
  A3: "a320neo:a:nb-jy a321neo:a:nb-jy atr72:a:tp-y",
  AA: "a319:a:nb-jy a320:a:nb-jy a321:a:nb-jy a321neo:a:nb-jy a321xlr:a:nb-jy-flat b737-800:a:nb-jy b737-8:a:nb-jy e175:a:rj-jy b777-200er:a:b777-jwy b777-300er:a:b777-jwy b787-8:a:b787-jwy b787-9:a:b787-jwy",
  DL: "a220-100:a:a220-jy a220-300:a:a220-jy a319:a:nb-jy a320:a:nb-jy a321:a:nb-jy a321neo:a:nb-jy b737-800:a:nb-jy b757-200:a:nb-757 b767-300er:a:b767-jy b767-400er:a:b767-jy e175:a:rj-jy a330-200:a:a330-jwy a330-300:a:a330-jwy a330-900:a:a330-jwy a350-900:a:a350-jwy a350-1000:o:a350-jwy",
  UA: "a319:a:nb-jy a320:a:nb-jy a321neo:a:nb-jy b737-800:a:nb-jy b737-8:a:nb-jy b737-9:a:nb-jy b757-200:a:nb-757 b757-300:a:nb-757 b767-300er:a:b767-jy b767-400er:a:b767-jy e175:a:rj-jy b777-200er:a:b777-jwy b777-300er:a:b777-jwy b787-8:a:b787-jwy b787-9:a:b787-jwy b787-10:a:b787-jwy a321xlr:o:nb-jy-flat",
  WN: "b737-700:a:nb-y b737-800:a:nb-y b737-8:a:nb-y",
  AS: "b737-800:a:nb-jy b737-9:a:nb-jy e175:a:rj-jy a330-200:a:a330-jy b787-9:a:b787-jwy",
  B6: "a220-300:a:a220-jy a320:a:nb-y a321:a:nb-jy-flat a321neo:a:nb-jy-flat e190:r:rj-y",
  AC: "a220-300:a:a220-jy a320:a:nb-jy a321:a:nb-jy b737-8:a:nb-jy a330-300:a:a330-jwy b777-300er:a:b777-jwy b787-8:a:b787-jwy b787-9:a:b787-jwy b787-10:o:b787-jwy a321xlr:o:nb-jy-flat",
  WS: "b737-700:a:nb-y b737-800:a:nb-jy b737-8:a:nb-jy b787-9:a:b787-jwy",
  AM: "b737-800:a:nb-jy b737-8:a:nb-jy b737-9:a:nb-jy e190:a:rj-jy b787-8:a:b787-jwy b787-9:a:b787-jwy",
  Y4: "a320:a:nb-y a320neo:a:nb-y a321neo:a:nb-y",
  CM: "b737-800:a:nb-jy b737-8:a:nb-jy b737-9:a:nb-jy",
  AV: "a320:a:nb-jy a320neo:a:nb-jy b787-8:a:b787-jy",
  LA: "a320:a:nb-jy a320neo:a:nb-jy a321:a:nb-jy a321neo:a:nb-jy b767-300er:a:b767-jy b787-8:a:b787-jwy b787-9:a:b787-jwy",
  AR: "b737-800:a:nb-jy b737-8:a:nb-jy a330-200:a:a330-jy",
  G3: "b737-700:a:nb-y b737-800:a:nb-y b737-8:a:nb-y",
  AD: "a320neo:a:nb-y e195:a:rj-y e195e2:a:rj-y atr72:a:tp-y a330-900:a:a330-jwy",
  ET: "dh8d:a:tp-y b737-8:a:nb-jy a350-900:a:a350-jy a350-1000:a:a350-jy b777-300er:a:b777-jy b787-8:a:b787-jy b787-9:a:b787-jy",
  KQ: "e190:a:rj-jy b737-800:a:nb-jy b787-8:a:b787-jy",
  MS: "a220-300:a:a220-jy a320neo:a:nb-jy a321neo:a:nb-jy b737-800:a:nb-jy b787-9:a:b787-jy b777-300er:a:b777-jy",
  SA: "a320:a:nb-jy a330-300:a:a330-jy a350-900:a:a350-jy",
  AT: "e190:a:rj-jy b737-800:a:nb-jy b737-8:a:nb-jy b787-8:a:b787-jy b787-9:a:b787-jy",
  WB: "dh8d:a:tp-y b737-800:a:nb-jy b737-8:a:nb-jy a330-200:a:a330-jy a330-300:a:a330-jy",
  MK: "atr72:a:tp-y a330-900:a:a330-jy a350-900:a:a350-jy",
  TU: "a320:a:nb-jy a320neo:a:nb-jy a330-200:a:a330-jy",
  HF: "dh8d:a:tp-y a319:a:nb-jy a320neo:a:nb-jy a330-900:a:a330-jy"
};

/* ICAO codes (airline three-letter designators, and four-letter codes for major airports) */
window.ICAO_AIRLINE = Object.fromEntries(("PR:PAL 5J:CEB Z2:APG AK:AXM SQ:SIA TR:TGW JL:JAL NH:ANA MM:APJ ZG:TZP KE:KAL OZ:AAR 7C:JJA CX:CPA UO:HKE HX:CRK BR:EVA CI:CAL JX:SJX CA:CCA MU:CES CZ:CSN HU:CHH TG:THA PG:BKP FD:AIQ MH:MAS GA:GIA VN:HVN VJ:VJC BI:RBA AI:AIC 6E:IGO UL:ALK BG:BBC KC:KZR HY:UZB QF:QFA VA:VOZ JQ:JST NZ:ANZ FJ:FJI " +
  "EK:UAE EY:ETD FZ:FDB G9:ABY QR:QTR SV:SVA WY:OMA GF:GFA KU:KAC RJ:RJA LY:ELY BA:BAW VS:VIR U2:EZY EI:EIN FR:RYR LH:DLH AF:AFR KL:KLM TK:THY PC:PGT LX:SWR OS:AUA SN:BEL IB:IBE UX:AEA VY:VLG TP:TAP AZ:ITY AY:FIN SK:SAS DY:NOZ FI:ICE LO:LOT W6:WZZ A3:AEE " +
  "AA:AAL DL:DAL UA:UAL WN:SWA AS:ASA B6:JBU AC:ACA WS:WJA AM:AMX Y4:VOI CM:CMP AV:AVA LA:LAN AR:ARG G3:GLO AD:AZU ET:ETH KQ:KQA MS:MSR SA:SAA AT:RAM WB:RWD MK:MAU TU:TAR HF:VRE").split(" ").map((p) => p.split(":")));
window.ICAO_AIRPORT = Object.fromEntries(("MNL:RPLL CEB:RPVM CRK:RPLC DVO:RPMD TAG:RPSP KLO:RPVK PPS:RPVP ILO:RPVI MPH:RPVE HND:RJTT NRT:RJAA KIX:RJBB NGO:RJGG FUK:RJFF CTS:RJCC OKA:ROAH ICN:RKSI GMP:RKSS PUS:RKPK CJU:RKPC " +
  "HKG:VHHH MFM:VMMC TPE:RCTP PEK:ZBAA PKX:ZBAD PVG:ZSPD SHA:ZSSS CAN:ZGGG SZX:ZGSZ CTU:ZUTF SIN:WSSS BKK:VTBS DMK:VTBD HKT:VTSP CNX:VTCC KUL:WMKK PEN:WMKP BKI:WBKK CGK:WIII DPS:WADD SGN:VVTS HAN:VVNB DAD:VVDN " +
  "DEL:VIDP BOM:VABB BLR:VOBL MAA:VOMM CMB:VCBI MLE:VRMM KTM:VNKT DAC:VGHS DXB:OMDB AUH:OMAA SHJ:OMSJ DOH:OTHH BAH:OBBI KWI:OKKK MCT:OOMS RUH:OERK JED:OEJN AMM:OJAI TLV:LLBG IST:LTFM SAW:LTFJ AYT:LTAI ESB:LTAC " +
  "LHR:EGLL LGW:EGKK STN:EGSS MAN:EGCC EDI:EGPH DUB:EIDW CDG:LFPG ORY:LFPO NCE:LFMN AMS:EHAM BRU:EBBR FRA:EDDF MUC:EDDM BER:EDDB ZRH:LSZH GVA:LSGG VIE:LOWW MAD:LEMD BCN:LEBL LIS:LPPT FCO:LIRF MXP:LIMC VCE:LIPZ " +
  "ATH:LGAV HER:LGIR MLA:LMML CPH:EKCH ARN:ESSA OSL:ENGM HEL:EFHK KEF:BIKF WAW:EPWA PRG:LKPR BUD:LHBP JFK:KJFK EWR:KEWR LGA:KLGA LAX:KLAX SFO:KSFO SEA:KSEA ORD:KORD ATL:KATL DFW:KDFW IAH:KIAH MIA:KMIA IAD:KIAD " +
  "BOS:KBOS DEN:KDEN LAS:KLAS HNL:PHNL GUM:PGUM YYZ:CYYZ YVR:CYVR YUL:CYUL YYC:CYYC MEX:MMMX CUN:MMUN PTY:MPTO GRU:SBGR GIG:SBGL EZE:SAEZ SCL:SCEL LIM:SPJC BOG:SKBO CAI:HECA CMN:GMMN ADD:HAAB NBO:HKJK " +
  "JNB:FAOR CPT:FACT LOS:DNMM KGL:HRYR MRU:FIMP SYD:YSSY MEL:YMML BNE:YBBN PER:YPPH ADL:YPAD OOL:YBCG CNS:YBCS AKL:NZAA CHC:NZCH NAN:NFFN PPT:NTAA").split(" ").map((p) => p.split(":")));
