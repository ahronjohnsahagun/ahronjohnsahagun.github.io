/* Manufacturer reference data shown on the Cabin step ("Aircraft on this journey").
   Sources: airbus.com / aircraft.airbus.com (A320 Family Facts & Figures, Nov 2025; A321XLR page) and
   boeing.com (737 MAX "By design", 777, 777X, 787 pages). Other rows use the same manufacturers' published
   figures, rounded. Always check the manufacturer's page before quoting a number.
   s = typical seats in the manufacturer's quoted layout, x = maximum seats, h = height (m), r = published range (km),
   u = page to open ("a" = Airbus, "b" = Boeing; "" = none), w = Wikipedia article(s) used for a representative photo. */
(function () {
  "use strict";
  const AB = "https://www.airbus.com/en/products-services/commercial-aircraft/passenger-aircraft", BO = "https://www.boeing.com/commercial";
  const REF = {
    "a220-100": { s: "100–120 · 2-class", x: 135, h: 11.5, r: 6300, u: AB, w: "Airbus A220" },
    "a220-300": { s: "130–145 · 2-class", x: 160, h: 11.5, r: 6200, u: AB, w: "Airbus A220" },
    a319:       { s: "124 · 2-class", x: 156, h: 11.76, r: 6950, u: AB, w: "Airbus A319" },
    a320:       { s: "150 · 2-class", x: 180, h: 11.76, r: 6200, u: AB, w: "Airbus A320" },
    a320neo:    { s: "150–180 · 2-class", x: 194, h: 11.76, r: 6400, u: AB, w: "Airbus A320neo family|Airbus A320" },
    a321:       { s: "185 · 2-class", x: 220, h: 11.76, r: 5950, u: AB, w: "Airbus A321" },
    a321neo:    { s: "180–220 · 2-class", x: 244, h: 11.76, r: 6500, u: "https://aircraft.airbus.com/en/aircraft/a320-family/a321neo", w: "Airbus A321neo|Airbus A321" },
    a321xlr:    { s: "206–220 · 2-class", x: 244, h: 11.76, r: 8700, u: "https://aircraft.airbus.com/en/aircraft/a320-family/a321XLR", w: "Airbus A321XLR|Airbus A321" },
    "a330-200": { s: "247 · 3-class", x: 406, h: 17.4, r: 13450, u: AB, w: "Airbus A330" },
    "a330-300": { s: "277 · 3-class", x: 440, h: 16.8, r: 11750, u: AB, w: "Airbus A330" },
    "a330-900": { s: "287 · 3-class", x: 440, h: 16.8, r: 13330, u: AB, w: "Airbus A330neo|Airbus A330" },
    "a340-300": { s: "295 · 3-class", h: 16.8, r: 13500, u: AB, w: "Airbus A340" },
    "a340-600": { s: "380 · 3-class", h: 17.9, r: 14450, u: AB, w: "Airbus A340" },
    "a350-900": { s: "300–350 · 3-class", h: 17.1, r: 15000, u: AB, w: "Airbus A350" },
    "a350-1000":{ s: "350–410 · 3-class", h: 17.1, r: 16100, u: AB, w: "Airbus A350" },
    a380:       { s: "525 · 3-class", x: 853, h: 24.1, r: 15000, u: AB, w: "Airbus A380" },
    "b737-700": { s: "126 · 2-class", x: 149, h: 12.5, r: 6230, u: BO, w: "Boeing 737 Next Generation|Boeing 737" },
    "b737-800": { s: "162 · 2-class", x: 189, h: 12.5, r: 5765, u: BO, w: "Boeing 737 Next Generation|Boeing 737" },
    "b737-8":   { s: "162–178 · 2-class", x: 210, h: 12.3, r: 6480, u: BO + "/737max", w: "Boeing 737 MAX" },
    "b737-9":   { s: "178–193 · 2-class", x: 220, h: 12.3, r: 6110, u: BO + "/737max", w: "Boeing 737 MAX" },
    "b747-400": { s: "416 · 3-class", x: 660, h: 19.4, r: 13450, u: BO, w: "Boeing 747-400|Boeing 747" },
    "b747-8":   { s: "410 · 3-class", x: 605, h: 19.4, r: 14815, u: BO, w: "Boeing 747-8|Boeing 747" },
    "b757-200": { s: "200 · 2-class", x: 239, h: 13.6, r: 7250, u: BO, w: "Boeing 757" },
    "b757-300": { s: "243 · 2-class", x: 295, h: 13.6, r: 6420, u: BO, w: "Boeing 757" },
    "b767-300er":{ s: "218 · 2-class", x: 350, h: 15.9, r: 11070, u: BO, w: "Boeing 767" },
    "b767-400er":{ s: "245 · 2-class", x: 409, h: 16.8, r: 10415, u: BO, w: "Boeing 767" },
    "b777-200er":{ s: "301 · 3-class", x: 440, h: 18.5, r: 13080, u: BO + "/777", w: "Boeing 777" },
    "b777-300er":{ s: "365 · 3-class", x: 550, h: 18.5, r: 13650, u: BO + "/777", w: "Boeing 777" },
    "b777-9":   { s: "426 · 2-class", h: 19.7, r: 13500, u: BO + "/777x", w: "Boeing 777X" },
    "b787-8":   { s: "248 · 2-class", h: 17.0, r: 13530, u: BO + "/787", w: "Boeing 787 Dreamliner" },
    "b787-9":   { s: "296 · 2-class", h: 17.0, r: 14010, u: BO + "/787", w: "Boeing 787 Dreamliner" },
    "b787-10":  { s: "336 · 2-class", h: 17.0, r: 11910, u: BO + "/787", w: "Boeing 787 Dreamliner" },
    e170:       { s: "72–78", x: 80, h: 9.7, u: "", w: "Embraer 170" },
    e175:       { s: "78–88", x: 88, h: 9.7, u: "", w: "Embraer 175|Embraer 170" },
    e190:       { s: "96–114", x: 114, h: 10.6, u: "", w: "Embraer 190" },
    e195:       { s: "100–124", x: 124, h: 10.5, u: "", w: "Embraer 190" },
    e195e2:     { s: "120–146", x: 146, u: "", w: "Embraer E-Jet E2 family" },
    atr72:      { s: "70", x: 78, h: 7.7, r: 1528, u: "", w: "ATR 72" },
    dh8d:       { s: "78", x: 90, h: 8.3, r: 2040, u: "", w: "De Havilland Canada Dash 8" }
  };
  window.AC_REF = REF;

  /* Photo slots for Art/Cabin step (see js/wiki-photos.js). Free-licensed Wikipedia / Commons images only,
     with the drawn illustration underneath as the fallback. Put your own file at img/cabin/Y.jpg, W.jpg, J.jpg or F.jpg
     to override the cabin pictures. */
  const slots = {
    "cab-Y": "File:British Airways A321 Y cabin, GB (GT) March 2008.jpg|Economy class",
    "cab-W": "Premium economy|Aircraft cabin",
    "cab-J": "Business class|Aircraft cabin",
    "cab-F": "First class (aviation)|First class|Aircraft cabin"
  };
  Object.keys(REF).forEach((id) => { slots["ac-" + id] = REF[id].w; });
  window.WIKI_PHOTOS = Object.assign(window.WIKI_PHOTOS || {}, slots);
})();
