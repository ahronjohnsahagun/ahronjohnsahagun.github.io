/* Reusable interface pieces: airport combobox, fare calendar, passenger picker, toasts, money and flags. */
(function () {
  "use strict";
  const E = window.Engine;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = window.Docs.esc;
  const icon = (id, cls = "ic") => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;

  /* ---------- Flags: flag-icons CSS (SVG) with the emoji as text fallback for screen readers ---------- */
  const flag = (cc, title) => `<span class="fi fi-${String(cc).toLowerCase()}" role="img" aria-label="${esc(title || E.countryName(cc))} flag"></span>`;

  /* ---------- Display currency ---------- */
  let currency = "PHP";
  try { const c = localStorage.getItem("lakbay.currency"); if (c && E.RATES_PER_USD[c]) currency = c; } catch (e) {}
  const getCurrency = () => currency;
  function setCurrency(c) { currency = c; try { localStorage.setItem("lakbay.currency", c); } catch (e) {} }
  /* Amounts are computed in PHP. Other currencies are shown as estimates, so they get a ≈ prefix */
  const money = (php, opts = {}) => (currency === "PHP" ? "" : "≈ ") + E.money(php, currency, opts);
  const php = (v) => E.money(v, "PHP");

  /* ---------- Toast ---------- */
  let toastT;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 3200);
  }

  /* ---------- Popover manager: one open at a time, closes on outside click and Escape ---------- */
  let open = null;
  function openPop(field, pop, onClose) {
    closePop();
    field.classList.add("open");
    field.appendChild(pop);
    open = { field, pop, onClose };
    const btn = field.querySelector(".fbtn"); if (btn) btn.setAttribute("aria-expanded", "true");
  }
  function closePop(restoreFocus) {
    if (!open) return;
    const o = open; open = null;
    o.field.classList.remove("open");
    o.pop.remove();
    const btn = o.field.querySelector(".fbtn"); if (btn) { btn.setAttribute("aria-expanded", "false"); if (restoreFocus) btn.focus(); }
    if (o.onClose) o.onClose();
  }
  document.addEventListener("pointerdown", (e) => { if (open && !open.field.contains(e.target)) closePop(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) { e.preventDefault(); closePop(true); } });

  /* ---------- Airport combobox ---------- */
  // field: .field element containing button.fbtn. opts: {label, get(), set(code), other()}
  const POPULAR = ["MNL", "CEB", "HND", "ICN", "SIN", "HKG", "BKK", "DXB", "LHR", "CDG", "JFK", "SYD", "LAX", "DPS"];
  function airportField(field, opts) {
    const btn = field.querySelector(".fbtn");
    const paint = () => {
      const a = E.AP[opts.get()];
      btn.innerHTML = `<span class="flbl">${esc(opts.label)}</span>` + (a
        ? `<span class="fval">${flag(a.cc)}<span class="code">${a.code}</span> ${esc(a.city)}</span><span class="fsub">${esc(a.name)}</span>`
        : `<span class="fval ph">City, airport or country</span><span class="fsub">Search ${E.AIRPORTS.length} airports</span>`);
      btn.setAttribute("aria-label", `${opts.label}: ${a ? `${a.city}, ${a.name} (${a.code})` : "not selected"}`);
    };
    paint();
    btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false");
    btn.addEventListener("click", () => {
      if (field.classList.contains("open")) return closePop();
      const pop = document.createElement("div");
      const lid = "lb" + Math.random().toString(36).slice(2, 7);
      pop.className = "pop combo";
      pop.innerHTML = `<label class="sr" for="${lid}i">${esc(opts.label)} airport</label>
        <input id="${lid}i" type="text" autocomplete="off" spellcheck="false" placeholder="Try “Tokyo”, “Philippines” or “LHR”" role="combobox" aria-expanded="true" aria-controls="${lid}" aria-autocomplete="list">
        <div class="combo-list" id="${lid}" role="listbox" aria-label="Airports"></div>`;
      openPop(field, pop);
      const inp = pop.querySelector("input"), list = pop.querySelector(".combo-list");
      let items = [], act = 0;
      const render = () => {
        const q = inp.value.trim(), other = opts.other();
        let html = "";
        if (!q) {
          items = POPULAR.map((c) => E.AP[c]).filter(Boolean);
          html += `<div class="combo-h">Popular airports</div>`;
        } else {
          items = E.searchAirports(q, 40);
        }
        html += items.map((a, i) => {
          const same = a.code === other;
          return `<div class="opt" role="option" id="${lid}-${i}" data-i="${i}" aria-selected="${i === act}" ${same ? 'aria-disabled="true"' : ""}>${flag(a.cc)}<span><b>${esc(a.city)}${a.tier === 1 ? "" : ""}</b><span class="s">${esc(a.name)} · ${esc(a.country)}${same ? " · already selected" : ""}</span></span><span class="code">${a.code}</span></div>`;
        }).join("");
        if (q && !items.length) {
          const un = E.unavailableCountries(q);
          html += `<div class="combo-empty">${un.length
            ? `${un.map((c) => `${flag(c.cc)} <b>${esc(c.name)}</b>`).join(", ")} ${un.length > 1 ? "are" : "is"} not in the demo's airport list yet.`
            : `No airports match “${esc(q)}”. Try a city, a country or a 3-letter code.`}</div>`;
        }
        list.innerHTML = html;
        inp.setAttribute("aria-activedescendant", items.length ? `${lid}-${act}` : "");
      };
      const choose = (i) => {
        const a = items[i]; if (!a) return;
        if (a.code === opts.other()) { toast("Origin and destination must be different airports."); return; }
        opts.set(a.code); paint(); closePop(true);
      };
      inp.addEventListener("input", () => { act = 0; render(); });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown") { e.preventDefault(); act = Math.min(items.length - 1, act + 1); render(); scroll(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); act = Math.max(0, act - 1); render(); scroll(); }
        else if (e.key === "Enter") { e.preventDefault(); choose(act); }
        else if (e.key === "Tab") closePop();
      });
      const scroll = () => { const el = list.querySelector(`[data-i="${act}"]`); if (el) el.scrollIntoView({ block: "nearest" }); };
      list.addEventListener("click", (e) => { const o = e.target.closest(".opt"); if (o) choose(+o.dataset.i); });
      render();
      setTimeout(() => inp.focus(), 0);
    });
    return { paint };
  }

  /* ---------- Calendar (single date or range) with sample lowest fares ---------- */
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const WD = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
  const MAX_DAYS = 330;
  // opts: {label, mode:"dep"|"ret", get():{dep,ret,trip}, set({dep,ret}), fares(dateKey, which) -> number|null}
  function dateField(field, opts) {
    const btn = field.querySelector(".fbtn");
    const paint = () => {
      const s = opts.get(), v = opts.mode === "dep" ? s.dep : s.ret;
      btn.innerHTML = `<span class="flbl">${esc(opts.label)}</span>` + (v
        ? `<span class="fval">${fmtLong(v)}</span><span class="fsub">${weekday(v)}</span>`
        : `<span class="fval ph">${opts.mode === "ret" ? "Add return" : "Select date"}</span><span class="fsub">&nbsp;</span>`);
      btn.setAttribute("aria-label", `${opts.label}: ${v ? fmtLong(v) + ", " + weekday(v) : "not selected"}`);
    };
    paint();
    btn.setAttribute("aria-haspopup", "dialog"); btn.setAttribute("aria-expanded", "false");
    btn.addEventListener("click", () => {
      if (field.classList.contains("open")) return closePop();
      const s = opts.get();
      const today = E.todayKey(), max = E.addDays(today, MAX_DAYS);
      let picking = opts.mode === "ret" && s.dep ? "ret" : "dep";
      let dep = s.dep, ret = s.trip === "round" ? s.ret : null;
      const anchor = (picking === "ret" ? ret || dep : dep) || today;
      let view = anchor.slice(0, 7);
      const pop = document.createElement("div");
      pop.className = "pop calpop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Choose travel dates");
      openPop(field, pop);
      const monthHTML = (ym) => {
        const [y, m] = ym.split("-").map(Number);
        const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
        const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
        let cells = WD.map((d) => `<span class="wd" aria-hidden="true">${d}</span>`).join("");
        for (let i = 0; i < (first + 6) % 7; i++) cells += "<span></span>";
        const fares = [];
        for (let d = 1; d <= days; d++) {
          const k = `${ym}-${String(d).padStart(2, "0")}`;
          const minK = picking === "ret" && dep ? dep : today;
          const dis = k < minK || k > max;
          fares.push(dis ? null : opts.fares ? opts.fares(k, picking) : null);
        }
        const valid = fares.filter((f) => f != null), low = valid.length ? Math.min(...valid) : null;
        for (let d = 1; d <= days; d++) {
          const k = `${ym}-${String(d).padStart(2, "0")}`;
          const minK = picking === "ret" && dep ? dep : today;
          const dis = k < minK || k > max;
          const isS = k === dep, isE = k === ret, inr = dep && ret && k > dep && k < ret;
          const f = fares[d - 1];
          const cls = ["day", k === today ? "today" : "", isS || isE ? "sel" : "", isS ? "start" : "", isE ? "end" : "", isS && ret ? "has-range" : "", inr ? "inr" : ""].join(" ");
          const lbl = `${weekday(k)}, ${d} ${MONTHS[m - 1]} ${y}${k === today ? ", today" : ""}${dis ? ", unavailable" : ""}${f != null ? `, from ${money(f)} sample fare` : ""}`;
          cells += `<button type="button" class="${cls}" data-k="${k}" ${dis ? "disabled" : ""} aria-label="${lbl}" ${isS || isE ? 'aria-pressed="true"' : ""}>${d}${f != null ? `<small class="${f === low ? "low" : ""}">${short(f)}</small>` : "<small>&nbsp;</small>"}</button>`;
        }
        return `<div class="cal-m"><h5>${MONTHS[m - 1]} ${y}</h5><div class="cal-g">${cells}</div></div>`;
      };
      const nextYM = (ym, n) => { const [y, m] = ym.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`; };
      const render = () => {
        const round = opts.get().trip === "round";
        pop.innerHTML = `<div class="cal-head"><span class="hint">${picking === "dep" ? "Choose your departure date" : "Choose your return date"}</span>
          <div class="cal-nav"><button type="button" class="back" aria-label="Previous month" ${view <= today.slice(0, 7) ? "disabled" : ""}>${icon("chev")}</button><button type="button" class="fwd" aria-label="Next month" ${nextYM(view, 1) >= max.slice(0, 7) ? "disabled" : ""}>${icon("chev")}</button></div></div>
          <div class="cal-months">${monthHTML(view)}${monthHTML(nextYM(view, 1))}</div>
          <div class="cal-foot"><span>Lowest sample economy fare per adult${currency === "PHP" ? "" : " (converted estimate)"}. ${round ? (dep ? `Departing ${fmtLong(dep)}${ret ? ` · returning ${fmtLong(ret)}` : ""}` : "") : ""}</span>
          <button type="button" class="btn sm pri done">Done</button></div>`;
      };
      render();
      pop.addEventListener("click", (e) => {
        if (e.target.closest(".back")) { view = nextYM(view, -1); render(); return; }
        if (e.target.closest(".fwd")) { view = nextYM(view, 1); render(); return; }
        if (e.target.closest(".done")) { closePop(true); return; }
        const d = e.target.closest(".day"); if (!d || d.disabled) return;
        const k = d.dataset.k, round = opts.get().trip === "round";
        if (picking === "dep") {
          dep = k;
          if (ret && ret < dep) ret = null;
          opts.set({ dep, ret: round ? ret : null });
          if (round) { picking = "ret"; render(); const f = pop.querySelector(`[data-k="${k}"]`); if (f) f.focus(); }
          else closePop(true);
        } else {
          ret = k; opts.set({ dep, ret }); closePop(true);
        }
      });
      pop.addEventListener("keydown", (e) => {
        const d = e.target.closest(".day"); if (!d) return;
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        if (!step) return;
        e.preventDefault();
        const k = E.addDays(d.dataset.k, step);
        if (k.slice(0, 7) !== view && k.slice(0, 7) !== nextYM(view, 1)) { view = k.slice(0, 7) < view ? nextYM(view, -1) : nextYM(view, 1); render(); }
        const t = pop.querySelector(`[data-k="${k}"]`); if (t && !t.disabled) t.focus();
      });
      setTimeout(() => { const t = pop.querySelector(".day.sel:not([disabled])") || pop.querySelector(".day:not([disabled])"); if (t) t.focus(); }, 0);
    });
    return { paint };
  }
  const short = (v) => { const c = E.convert(v, currency); const sym = (E.CUR_SYMBOL[currency] || "").trim(); return c >= 10000 ? `${sym}${Math.round(c / 1000)}k` : c >= 1000 ? `${sym}${(c / 1000).toFixed(1)}k` : `${sym}${Math.round(c)}`; };
  function fmtLong(k) { const [y, m, d] = k.split("-").map(Number); return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`; }
  function weekday(k) { const [y, m, d] = k.split("-").map(Number); return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; }

  /* ---------- Passengers ---------- */
  function paxText(p) {
    const n = p.adults + p.children + p.infants;
    return `${n} traveller${n > 1 ? "s" : ""}`;
  }
  function paxField(field, opts) {
    const btn = field.querySelector(".fbtn");
    const paint = () => {
      const p = opts.get();
      btn.innerHTML = `<span class="flbl">Travellers</span><span class="fval">${icon("user")} ${paxText(p)}</span><span class="fsub">${window.Docs.paxSummary(p)}</span>`;
      btn.setAttribute("aria-label", `Travellers: ${window.Docs.paxSummary(p)}`);
    };
    paint();
    btn.setAttribute("aria-haspopup", "dialog"); btn.setAttribute("aria-expanded", "false");
    btn.addEventListener("click", () => {
      if (field.classList.contains("open")) return closePop();
      const pop = document.createElement("div");
      pop.className = "pop paxpop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Travellers");
      openPop(field, pop);
      const rows = [["adults", "Adults", "12 years and over"], ["children", "Children", "2 – 11 years"], ["infants", "Infants", "Under 2, on an adult's lap"]];
      const render = () => {
        const p = opts.get(), total = p.adults + p.children + p.infants;
        pop.innerHTML = rows.map(([k, l, s]) => {
          const min = k === "adults" ? 1 : 0;
          const canAdd = total < 9 && (k !== "infants" || p.infants < p.adults);
          return `<div class="prow"><div><b>${l}</b><span>${s}</span></div><div class="stepper">
            <button type="button" data-k="${k}" data-d="-1" aria-label="Remove one ${l.toLowerCase().replace(/s$/, "")}" ${p[k] <= min || (k === "adults" && p.infants >= p.adults) ? "disabled" : ""}>−</button>
            <output aria-live="polite" aria-label="${l}">${p[k]}</output>
            <button type="button" data-k="${k}" data-d="1" aria-label="Add one ${l.toLowerCase().replace(/s$/, "")}" ${canAdd ? "" : "disabled"}>+</button></div></div>`;
        }).join("") + `<p class="note">${icon("info")}<span>Up to 9 travellers per booking. Each infant travels on an adult's lap, so infants can't outnumber adults.</span></p>
          <div style="display:flex;justify-content:flex-end;margin-top:12px"><button type="button" class="btn sm pri done">Done</button></div>`;
      };
      render();
      pop.addEventListener("click", (e) => {
        if (e.target.closest(".done")) return closePop(true);
        const b = e.target.closest("button[data-k]"); if (!b || b.disabled) return;
        const p = Object.assign({}, opts.get()); p[b.dataset.k] += +b.dataset.d;
        opts.set(p); paint(); render();
        const again = pop.querySelector(`button[data-k="${b.dataset.k}"][data-d="${b.dataset.d}"]`);
        (again && !again.disabled ? again : pop.querySelector("button:not([disabled])")).focus();
      });
      setTimeout(() => { const t = pop.querySelector("button:not([disabled])"); if (t) t.focus(); }, 0);
    });
    return { paint };
  }

  /* ---------- Images with graceful fallback ---------- */
  const unsplash = (id, w, q = 72) => id.startsWith("https:") ? `${id}?auto=compress&cs=tinysrgb&w=${w}` : `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=${q}`;
  /* A slot's own checked photo wins; otherwise the Unsplash id (unless only checked photos are allowed). */
  const own = (slot) => (window.PHOTOS || {})[slot] || null;
  const photoUrl = (slot, id, w, q) => own(slot) ? own(slot).src : (id && !window.PHOTOS_VERIFIED_ONLY ? unsplash(id, w, q) : "");
  const photoPos = (slot, fallback) => (own(slot) && own(slot).pos) || fallback || "center";
  const img = (slot, id, w, alt) => {
    const src = photoUrl(slot, id, w);
    return src ? `<img src="${esc(src)}" alt="${esc(alt || "")}" style="object-position:${photoPos(slot)}" loading="lazy" decoding="async" onerror="this.parentNode.classList.add('img-fail');this.remove()">` : "";
  };

  /* ---------- Cabin dropdown ---------- */
  const CABIN_BLURB = { Y: "Great-value fares, standard seat", W: "More legroom, extra baggage", J: "Wider seats, priority service", F: "Private suites, top-tier service" };
  function cabinField(field, opts) {
    const btn = field.querySelector(".fbtn"), cabins = () => Object.entries(E.CABINS);
    const paint = () => {
      const cur = opts.get(), c = Object.fromEntries(cabins())[cur];
      btn.innerHTML = `<span class="flbl">Cabin</span><span class="fval">${c ? esc(c.name) : ""}</span><span class="fsub">${esc(CABIN_BLURB[cur] || "")}</span><svg class="ic cab-chev" aria-hidden="true"><use href="#i-chev"/></svg>`;
      btn.setAttribute("aria-label", `Cabin: ${c ? c.name : ""}`);
    };
    paint();
    btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false");
    btn.addEventListener("click", () => {
      if (field.classList.contains("open")) return closePop();
      const pop = document.createElement("div");
      pop.className = "pop cabpop"; pop.setAttribute("role", "listbox"); pop.setAttribute("aria-label", "Cabin class");
      openPop(field, pop);
      const cur = opts.get();
      pop.innerHTML = cabins().map(([k, c]) => `<button type="button" role="option" class="copt" data-c="${k}" aria-selected="${k === cur}"><span class="co-t"><b>${esc(c.name)}</b><span>${esc(CABIN_BLURB[k] || "")}</span></span><svg class="ic co-ck" aria-hidden="true"><use href="#i-check"/></svg></button>`).join("");
      const items = [...pop.querySelectorAll(".copt")];
      (items.find((b) => b.dataset.c === cur) || items[0]).focus();
      pop.addEventListener("click", (e) => { const b = e.target.closest(".copt"); if (!b) return; opts.set(b.dataset.c); paint(); closePop(true); });
      pop.addEventListener("keydown", (e) => {
        const i = items.indexOf(document.activeElement);
        if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      });
    });
    return { paint };
  }

  window.UI = { $, $$, esc, icon, flag, money, php, getCurrency, setCurrency, toast, airportField, dateField, paxField, cabinField, closePop, fmtLong, weekday, unsplash, img, photoUrl, photoPos, short };
})();
