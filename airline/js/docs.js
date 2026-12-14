/* Booking documents: per-passenger e-ticket / boarding passes and one consolidated receipt.
   Each document exists twice, from the same booking object:
     • HTML for the screen and for printing (css/docs.css has the print rules)
     • a vector A4 PDF drawn with js/lib/pdf.js (same layout, colours and hierarchy)
   Every document is labelled as a portfolio demonstration and the QR code holds only the demo reference. */
(function () {
  "use strict";
  const E = window.Engine;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- Shared derived data ---------- */
  function lum(hex) {
    const v = parseInt(hex.slice(1), 16), c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  const inkOn = (hex) => (lum(hex) > 0.42 ? "#0b1b33" : "#ffffff");
  const airline = (code) => E.AL[code] || { code, name: code, color: "#2f7de1", country: "", model: "full" };

  /* All segments of a booking, flattened, with stable keys and demo gate/boarding data */
  function segments(b) {
    const out = [];
    b.itins.forEach((it, ii) => it.segs.forEach((s, si) => {
      const h = E.hash(b.pnr + s.flight + s.dep);
      const O = E.AP[s.from], D = E.AP[s.to];
      const board = s.dep - (s.dur > 360 ? 50 : 35) * 60000;
      out.push({ ...s, key: `${ii}-${si}`, dir: ii === 0 ? "Outbound" : "Return", itin: it, O, D,
        gate: "ABCDEFG"[h % 7] + (1 + (h >> 3) % 58), terminal: "T" + (1 + (h >> 9) % 3), board,
        al: airline(s.carrier) });
    }));
    return out;
  }
  const seatFor = (b, seg, pi) => {
    const p = b.passengers[pi];
    if (p.type === "Infant") return "Lap";
    return (b.seats && b.seats[seg.key] && b.seats[seg.key][pi]) || "—";
  };
  const zone = (cabin) => ({ F: "1", J: "1", W: "2", Y: "3" }[cabin] || "3");
  const qrText = (b, pi, seg) => `LAKBAY PORTFOLIO DEMO|PNR ${b.pnr}|PAX ${pi + 1}/${b.passengers.length}|${seg.flight.replace(" ", "")} ${seg.from}-${seg.to}|NOT A BOARDING PASS - NOT VALID FOR TRAVEL`;
  const fullName = (p) => `${p.last.toUpperCase()}/${p.first.toUpperCase()}`;
  const cabinName = (c) => E.CABINS[c].name;
  const PLANE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" fill="currentColor"/></svg>';

  function logoHTML(code, cls = "") {
    const a = airline(code);
    return `<span class="al-logo ${cls}" style="--c:${a.color};--ci:${inkOn(a.color)}"><b>${esc(a.code)}</b><img src="https://pics.avs.io/160/160/${encodeURIComponent(a.code)}.png" alt="" loading="lazy" decoding="async" onerror="this.remove()"></span>`;
  }

  /* ---------- HTML: one boarding pass ---------- */
  function passHTML(b, pi, seg) {
    const p = b.passengers[pi], a = seg.al, tz1 = seg.O.tz, tz2 = seg.D.tz, seat = seatFor(b, seg, pi);
    const plus = E.dayDiff(E.localDateKey(seg.dep, tz1), E.localDateKey(seg.arr, tz2));
    const cell = (k, v, cls) => `<div class="${cls || ""}"><dt>${k}</dt><dd>${esc(v)}</dd></div>`;
    return `<article class="bp" style="--al:${a.color};--al-ink:${inkOn(a.color)}" aria-label="Boarding pass ${esc(seg.flight)} ${seg.from} to ${seg.to}">
      <div class="bp-main">
        <header class="bp-head">${logoHTML(a.code, "sm")}<div class="bp-al"><b>${esc(a.name)}</b><span>${esc(seg.flight)} · ${esc(seg.aircraft)}</span></div><div class="bp-pills"><span class="bp-pill">${seg.dir}</span><span class="bp-pill solid">${cabinName(seg.itin.cabin)}</span></div></header>
        <div class="bp-route">
          <div class="bp-port"><span class="bp-l">From</span><b class="bp-code">${seg.from}</b><span class="bp-city">${esc(seg.O.city)}, ${esc(seg.O.country)}</span><span class="bp-time">${E.fmtTime(seg.dep, tz1)} <small>${E.fmtDate(seg.dep, tz1)}</small></span></div>
          <div class="bp-line"><span class="bp-dur">${E.fmtDur(seg.dur)}</span><span class="bp-track"><i></i><span class="bp-plane">${PLANE}</span><i></i></span><span class="bp-ac">${esc(seg.aircraft)}</span></div>
          <div class="bp-port r"><span class="bp-l">To</span><b class="bp-code">${seg.to}</b><span class="bp-city">${esc(seg.D.city)}, ${esc(seg.D.country)}</span><span class="bp-time">${E.fmtTime(seg.arr, tz2)}${plus ? ` <sup>+${plus}</sup>` : ""} <small>${E.fmtDate(seg.arr, tz2)}</small></span></div>
        </div>
        <dl class="bp-grid">
          ${cell("Passenger", fullName(p), "w2")}${cell("Flight", seg.flight)}${cell("Seat", seat, "hl")}
          ${cell("Boarding (sample)", E.fmtTime(seg.board, tz1))}${cell("Gate (sample)", `${seg.terminal} · ${seg.gate}`)}${cell("Class", cabinName(seg.itin.cabin))}${cell("Zone", zone(seg.itin.cabin))}
        </dl>
      </div>
      <div class="bp-stub">
        <div class="bp-stub-top"><span class="bp-l">Booking ref</span><b class="mono">${b.pnr}</b></div>
        <div class="bp-qr">${window.QR.svg(qrText(b, pi, seg), { margin: 1, label: `QR code containing demo booking reference ${b.pnr}` })}</div>
        <div class="bp-stub-row"><div><span class="bp-l">Seat</span><b>${esc(seat)}</b></div><div><span class="bp-l">Flight</span><b>${esc(seg.flight)}</b></div></div>
        <span class="bp-void">Demo · not valid for travel</span>
      </div>
    </article>`;
  }

  /* ---------- HTML: e-ticket for one passenger (all segments) ---------- */
  function ticketHTML(b, pi) {
    const p = b.passengers[pi], segs = segments(b);
    const issued = new Date(b.created);
    return `<section class="doc ticket" data-doc="ticket-${pi}" aria-label="E-ticket for ${esc(p.first)} ${esc(p.last)}">
      <header class="doc-head"><div class="doc-brand"><span class="lk-mark" aria-hidden="true"></span><div><b>Lakbay</b><span>Electronic ticket &amp; itinerary</span></div></div>
        <div class="doc-ref"><span>Booking reference (PNR)</span><b class="mono">${b.pnr}</b></div></header>
      <p class="doc-ribbon">Portfolio demonstration · not a valid travel document or boarding pass · no ticket has been issued</p>
      <div class="doc-meta">
        <div><span>Passenger</span><b>${esc(p.first)} ${esc(p.last)}</b><small>${p.type} · ${esc(E.countryName(p.nationality))}</small></div>
        <div><span>E-ticket no. <em>(demo)</em></span><b class="mono">${E.ticketNo(b.pnr, pi)}</b></div>
        <div><span>Issued</span><b>${issued.getDate()} ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][issued.getMonth()]} ${issued.getFullYear()}</b></div>
        <div><span>Baggage</span><b>${esc(b.itins[0].baggage.checked)}</b><small>Cabin ${esc(b.itins[0].baggage.cabin)}${b.bags ? ` · +${b.bags} extra bag${b.bags > 1 ? "s" : ""} on booking` : ""}</small></div>
      </div>
      <div class="doc-passes">${segs.map((s) => passHTML(b, pi, s)).join("")}</div>
      <footer class="doc-foot"><p>Check-in, gate and boarding times are sample information generated for this demo. Times are local to each airport.</p><p>Lakbay is a portfolio project by Ahron John Sahagun. Schedules and fares are simulated; no airline reservation exists.</p></footer>
    </section>`;
  }

  /* ---------- HTML: consolidated receipt ---------- */
  function receiptHTML(b, cur) {
    const segs = segments(b), lead = b.passengers[0], pr = b.price;
    const m = (v) => E.money(v, "PHP", { cents: true });
    const d = new Date(b.created);
    const dstr = `${d.getDate()} ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    return `<section class="doc receipt" data-doc="receipt" aria-label="Booking receipt ${b.pnr}">
      <header class="doc-head"><div class="doc-brand"><span class="lk-mark" aria-hidden="true"></span><div><b>Lakbay</b><span>Booking receipt</span></div></div>
        <div class="doc-ref"><span>Receipt no.</span><b class="mono">R-${b.pnr}-${String(E.hash(b.pnr) % 10000).padStart(4, "0")}</b></div></header>
      <p class="doc-ribbon">Portfolio demonstration · simulated reservation · no payment has been taken</p>
      <div class="rc-cols">
        <div><h4>Billed to</h4><b>${esc(lead.first)} ${esc(lead.last)}</b><span>${esc(b.contact.email)}</span><span>${esc(b.contact.dial)} ${esc(b.contact.phone)}</span></div>
        <div><h4>Booking</h4>
          <dl class="rc-dl"><dt>Booking reference</dt><dd class="mono">${b.pnr}</dd><dt>Reservation date</dt><dd>${dstr}</dd><dt>Trip</dt><dd>${b.itins.length > 1 ? "Round trip" : "One way"} · ${cabinName(b.cabin)}</dd>
          <dt>Passengers</dt><dd>${paxSummary(b.pax)}</dd><dt>Payment status</dt><dd><span class="rc-badge">DEMO / SIMULATED</span></dd></dl></div>
      </div>
      <h4 class="rc-h">Itinerary</h4>
      <div class="rc-scroll"><table class="rc-table"><thead><tr><th>Flight</th><th>From</th><th>To</th><th>Departure</th><th>Arrival</th><th>Class</th></tr></thead><tbody>
        ${segs.map((s) => `<tr><td><b>${esc(s.flight)}</b><small>${esc(s.al.name)}</small></td><td><b>${s.from}</b><small>${esc(s.O.city)}</small></td><td><b>${s.to}</b><small>${esc(s.D.city)}</small></td>
          <td>${E.fmtDate(s.dep, s.O.tz)}<small>${E.fmtTime(s.dep, s.O.tz)} local</small></td><td>${E.fmtDate(s.arr, s.D.tz)}<small>${E.fmtTime(s.arr, s.D.tz)} local</small></td><td>${cabinName(s.itin.cabin)}</td></tr>`).join("")}
      </tbody></table></div>
      <h4 class="rc-h">Passengers</h4>
      <div class="rc-scroll"><table class="rc-table"><thead><tr><th>Name</th><th>Type</th><th>E-ticket no. (demo)</th><th>Seats</th></tr></thead><tbody>
        ${b.passengers.map((p, i) => `<tr><td><b>${esc(p.first)} ${esc(p.last)}</b></td><td>${p.type}</td><td class="mono">${E.ticketNo(b.pnr, i)}</td><td>${segs.map((s) => seatFor(b, s, i)).join(" · ")}</td></tr>`).join("")}
      </tbody></table></div>
      <h4 class="rc-h">Charges</h4>
      <div class="rc-scroll"><table class="rc-table rc-money"><thead><tr><th>Description</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>
        ${pr.lines.map((l) => `<tr><td>${esc(l.label)}${l.group ? `<small>${esc(l.group)}</small>` : ""}</td><td>${l.qty}</td><td>${m(l.unit)}</td><td>${m(l.amount)}</td></tr>`).join("")}
      </tbody></table></div>
      <div class="rc-totals">
        <div><span>Base fare</span><b>${m(pr.base)}</b></div>
        <div><span>Taxes &amp; fees</span><b>${m(pr.taxes)}</b></div>
        <div><span>Additional charges</span><b>${m(pr.extras)}</b></div>
        <div class="rc-total"><span>Total (PHP)</span><b>${m(pr.total)}</b></div>
        ${cur && cur !== "PHP" ? `<p class="rc-note">≈ ${E.money(pr.total, cur)} at fixed demo rates (display estimate only; the booking currency is PHP).</p>` : ""}
      </div>
      <footer class="doc-foot"><p>Payment status: DEMO / SIMULATED. No card was charged and no airline ticket was issued.</p><p>Lakbay is a portfolio project by Ahron John Sahagun. Fares, taxes and schedules are sample data for demonstration.</p></footer>
    </section>`;
  }
  function paxSummary(p) {
    const parts = [];
    if (p.adults) parts.push(`${p.adults} adult${p.adults > 1 ? "s" : ""}`);
    if (p.children) parts.push(`${p.children} child${p.children > 1 ? "ren" : ""}`);
    if (p.infants) parts.push(`${p.infants} infant${p.infants > 1 ? "s" : ""}`);
    return parts.join(", ");
  }

  /* =================================================================================
     PDF versions
     ================================================================================= */
  const NAVY = "#0b1b33", SKY = "#2f7de1", INK = "#0b1b33", MUTE = "#6b7487", LINE = "#dfe4ec", PAGE = "#f3f5f9", GOLD = "#f4b860";
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function header(doc, title, refLabel, ref) {
    doc.fill(PAGE).rect(0, 0, doc.w, doc.h);
    doc.fill(NAVY).rect(0, 0, doc.w, 84);
    // brand mark: circle with an arc, echoing the on-screen logo
    doc.fill(SKY).circle(50, 42, 14);
    doc.fill(NAVY).circle(55, 37, 9);
    doc.fill(GOLD).circle(59, 33, 3.2);
    doc.text("Lakbay", 72, 41, { font: "B", size: 19, color: "#ffffff" });
    doc.text(title, 72, 57, { size: 9, color: "#b8c4da" });
    doc.text(refLabel.toUpperCase(), 559, 32, { font: "B", size: 7, color: "#8fa3c7", align: "right", spacing: 0.8 });
    doc.text(ref, 559, 56, { font: "M", size: 20, color: "#ffffff", align: "right" });
    doc.fill(GOLD).rect(0, 84, doc.w, 18);
    doc.text("PORTFOLIO DEMONSTRATION  ·  NOT A VALID TRAVEL DOCUMENT  ·  SIMULATED DATA", doc.w / 2, 96, { font: "B", size: 7.5, color: NAVY, align: "center", spacing: 0.6 });
  }
  function watermark(doc) {
    doc.save().alpha(0.045).rotate(32, doc.w / 2, doc.h / 2);
    doc.text("PORTFOLIO DEMO", doc.w / 2, doc.h / 2 + 30, { font: "B", size: 86, color: NAVY, align: "center" });
    doc.restore();
  }
  function footer(doc, page, pages, note) {
    doc.stroke(LINE).lw(0.6).line(36, 800, 559, 800);
    doc.text(note, 36, 814, { size: 7, color: MUTE, maxWidth: 440 });
    doc.text(`Page ${page} of ${pages}`, 559, 814, { size: 7, color: MUTE, align: "right" });
  }
  function label(doc, t, x, y, o = {}) { doc.text(t.toUpperCase(), x, y, { font: "B", size: 6.3, color: o.color || MUTE, spacing: 0.5, align: o.align }); }
  function planeIcon(doc, cx, cy, s, color) {
    // simple top-down airliner pointing right
    const P = [[-10, -1.2], [-2, -1.2], [-5, -9], [-2.5, -9], [3.5, -1.2], [9, -1.2], [11, 0], [9, 1.2], [3.5, 1.2], [-2.5, 9], [-5, 9], [-2, 1.2], [-10, 1.2], [-12, 4], [-13.5, 4], [-12.5, 0], [-13.5, -4], [-12, -4]];
    doc.fill(color).poly(P.map(([x, y]) => [cx + x * s, cy + y * s]));
  }

  function drawPass(doc, b, pi, seg, x, y) {
    const w = 523, h = 186, stubX = x + 382, a = seg.al, band = a.color, bandInk = inkOn(band);
    const p = b.passengers[pi], tz1 = seg.O.tz, tz2 = seg.D.tz;
    // card + band
    doc.fill("#ffffff").rrect(x, y, w, h, 10);
    doc.save().clipRRect(x, y, w, h, 10).fill(band).rect(x, y, w, 36).restore();
    doc.stroke(LINE).lw(0.7).rrect(x, y, w, h, 10, "S");
    // logo chip (monogram) + airline
    doc.fill("#ffffff").rrect(x + 12, y + 7, 22, 22, 5);
    doc.text(a.code, x + 23, y + 21.5, { font: "B", size: 8.5, color: band === "#ffffff" ? NAVY : band, align: "center" });
    doc.text(a.name, x + 42, y + 17, { font: "B", size: 10, color: bandInk, maxWidth: 210 });
    doc.text(`${seg.flight}  ·  ${seg.aircraft}`, x + 42, y + 28.5, { size: 7.2, color: bandInk });
    const cab = cabinName(seg.itin.cabin).toUpperCase(), cw = doc.width(cab, "B", 6.8, 0.6) + 16;
    doc.fill(bandInk).rrect(stubX - 14 - cw, y + 11, cw, 15, 7.5);
    doc.text(cab, stubX - 14 - cw / 2, y + 21.5, { font: "B", size: 6.8, color: band, align: "center", spacing: 0.6 });
    doc.text(`${seg.dir.toUpperCase()}`, stubX - 22 - cw, y + 22, { font: "B", size: 7, color: bandInk, align: "right", spacing: 0.6 });
    doc.text("DEMO", x + w - 14, y + 22, { font: "B", size: 7, color: bandInk, align: "right", spacing: 1 });
    // route
    const ry = y + 58;
    label(doc, "From", x + 18, ry);
    doc.text(seg.from, x + 18, ry + 30, { font: "B", size: 30, color: INK });
    doc.text(`${seg.O.city}, ${seg.O.country}`, x + 18, ry + 44, { size: 7.5, color: MUTE, maxWidth: 120 });
    doc.text(E.fmtTime(seg.dep, tz1), x + 18, ry + 62, { font: "B", size: 13, color: INK });
    doc.text(E.fmtDate(seg.dep, tz1), x + 58, ry + 62, { size: 7.5, color: MUTE });
    const rx = stubX - 18;
    label(doc, "To", rx, ry, { align: "right" });
    doc.text(seg.to, rx, ry + 30, { font: "B", size: 30, color: INK, align: "right" });
    doc.text(`${seg.D.city}, ${seg.D.country}`, rx, ry + 44, { size: 7.5, color: MUTE, align: "right", maxWidth: 120 });
    const plus = E.dayDiff(E.localDateKey(seg.dep, tz1), E.localDateKey(seg.arr, tz2));
    const arrT = E.fmtTime(seg.arr, tz2) + (plus ? ` +${plus}` : "");
    doc.text(E.fmtDate(seg.arr, tz2), rx - doc.width(arrT, "B", 13) - 12, ry + 62, { size: 7.5, color: MUTE, align: "right" });
    doc.text(arrT, rx, ry + 62, { font: "B", size: 13, color: INK, align: "right" });
    // route line with plane
    const l1 = x + 140, l2 = rx - 122, ly = ry + 20;
    doc.stroke("#b9c3d3").lw(1).dash([2, 3]).line(l1, ly, l2, ly).dash([]);
    doc.fill(band === "#ffffff" ? SKY : band).circle(l1, ly, 2.4).circle(l2, ly, 2.4);
    doc.fill("#ffffff").circle((l1 + l2) / 2, ly, 11);
    planeIcon(doc, (l1 + l2) / 2, ly, 0.75, band === "#ffffff" || lum(band) > 0.6 ? SKY : band);
    doc.text(E.fmtDur(seg.dur), (l1 + l2) / 2, ly + 22, { size: 7.5, color: MUTE, align: "center" });
    doc.text(seg.aircraft, (l1 + l2) / 2, ly + 32, { size: 6.8, color: MUTE, align: "center", maxWidth: l2 - l1 });
    // fields
    const fy = y + 146;
    doc.stroke(LINE).lw(0.6).line(x + 14, fy - 14, stubX - 12, fy - 14);
    const fields = [["Passenger", fullName(p), 96], ["Flight", seg.flight, 44], ["Boarding", E.fmtTime(seg.board, tz1), 66], ["Gate", `${seg.terminal} · ${seg.gate}`, 62], ["Seat", seatFor(b, seg, pi), 30], ["Class", cabinName(seg.itin.cabin), 60]];
    let fx = x + 18;
    fields.forEach(([k, v, fw]) => { label(doc, k, fx, fy); doc.text(String(v), fx, fy + 14, { font: "B", size: 9.5, color: INK, maxWidth: fw - 6 }); fx += fw; });
    doc.text(`Zone ${zone(seg.itin.cabin)}  ·  Baggage ${seg.itin.baggage.checked}  ·  Times are local`, x + 18, fy + 30, { size: 6.8, color: MUTE });
    // perforation + notches
    doc.stroke("#c4ccd9").lw(0.8).dash([3, 3]).line(stubX, y + 10, stubX, y + h - 10).dash([]);
    doc.fill(PAGE).circle(stubX, y, 8).circle(stubX, y + h, 8);
    // stub
    const sx = stubX + 16, sw = x + w - 16 - sx;
    label(doc, "Booking ref", sx, y + 56);
    doc.text(b.pnr, sx, y + 72, { font: "M", size: 14, color: INK });
    const q = window.QR.encode(qrText(b, pi, seg)), qs = 74;
    doc.qr(q, sx + (sw - qs) / 2, y + 80, qs, NAVY);
    label(doc, "Seat", sx, y + 168);
    doc.text(seatFor(b, seg, pi), sx, y + 180, { font: "B", size: 10, color: INK });
    label(doc, "Flight", sx + sw, y + 168, { align: "right" });
    doc.text(seg.flight, sx + sw, y + 180, { font: "B", size: 10, color: INK, align: "right" });
  }

  function ticketPDF(b, only) {
    const doc = new window.PDF({ title: `Lakbay e-ticket ${b.pnr} (demo)` });
    const segs = segments(b), list = only == null ? b.passengers.map((_, i) => i) : [only];
    const perPage = 3;
    const pagesFor = Math.ceil(segs.length / perPage);
    const total = list.length * pagesFor;
    let pageNo = 0;
    list.forEach((pi, li) => {
      const p = b.passengers[pi];
      for (let pg = 0; pg < pagesFor; pg++) {
        if (pageNo > 0) doc.addPage();
        pageNo++;
        header(doc, "Electronic ticket & itinerary", "Booking reference (PNR)", b.pnr);
        watermark(doc);
        // passenger meta
        const my = 128, cols = [[36, "Passenger", `${p.first} ${p.last}`, `${p.type} · ${E.countryName(p.nationality)}`], [210, "E-ticket no. (demo)", E.ticketNo(b.pnr, pi), `Passenger ${pi + 1} of ${b.passengers.length}`],
          [350, "Issued", fmtDay(b.created), `${b.itins.length > 1 ? "Round trip" : "One way"} · ${cabinName(b.cabin)}`], [458, "Baggage", b.itins[0].baggage.checked, `Cabin ${b.itins[0].baggage.cabin}`]];
        cols.forEach(([cx, k, v, s]) => { label(doc, k, cx, my); doc.text(v, cx, my + 15, { font: k.startsWith("E-ticket") ? "M" : "B", size: 11, color: INK, maxWidth: 150 }); doc.text(s, cx, my + 27, { size: 7.5, color: MUTE, maxWidth: 140 }); });
        segs.slice(pg * perPage, pg * perPage + perPage).forEach((s, i) => drawPass(doc, b, pi, s, 36, 176 + i * 204));
        footer(doc, pageNo, total, "Sample gate and boarding information for a portfolio demo. No airline reservation exists.");
      }
    });
    return doc;
  }
  const fmtDay = (ms) => { const d = new Date(ms); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; };

  function receiptPDF(b) {
    const doc = new window.PDF({ title: `Lakbay receipt ${b.pnr} (demo)` });
    const segs = segments(b), pr = b.price, lead = b.passengers[0];
    const mm = (v) => E.money(v, "PHP", { cents: true }).replace("₱", "PHP ");
    let pages = 1;
    const recNo = `R-${b.pnr}-${String(E.hash(b.pnr) % 10000).padStart(4, "0")}`;
    const start = () => { header(doc, "Booking receipt", "Receipt no.", recNo); watermark(doc); };
    start();
    // summary cards
    doc.fill("#ffffff").rrect(36, 120, 250, 96, 8).rrect(298, 120, 261, 96, 8);
    doc.stroke(LINE).lw(0.6).rrect(36, 120, 250, 96, 8, "S").rrect(298, 120, 261, 96, 8, "S");
    label(doc, "Billed to", 50, 138);
    doc.text(`${lead.first} ${lead.last}`, 50, 156, { font: "B", size: 12, color: INK, maxWidth: 220 });
    doc.text(b.contact.email, 50, 172, { size: 8.5, color: MUTE, maxWidth: 220 });
    doc.text(`${b.contact.dial} ${b.contact.phone}`, 50, 185, { size: 8.5, color: MUTE });
    const kv = [["Booking reference", b.pnr, "M"], ["Reservation date", fmtDay(b.created), "B"], ["Trip", `${b.itins.length > 1 ? "Round trip" : "One way"} · ${cabinName(b.cabin)}`, "B"], ["Passengers", paxSummary(b.pax), "B"]];
    kv.forEach(([k, v, f], i) => { doc.text(k, 312, 140 + i * 15, { size: 8, color: MUTE }); doc.text(v, 545, 140 + i * 15, { font: f, size: 8.5, color: INK, align: "right" }); });
    doc.text("Payment status", 312, 202, { size: 8, color: MUTE });
    const badge = "DEMO / SIMULATED", bw = doc.width(badge, "B", 7.5, 0.4) + 14;
    doc.fill("#fff3dc").rrect(545 - bw, 193, bw, 13, 6.5);
    doc.text(badge, 545 - bw / 2, 202.5, { font: "B", size: 7.5, color: "#9a5b00", align: "center", spacing: 0.4 });

    let y = 240;
    const ensure = (need) => { if (y + need > 796) { footer(doc, pages, 0, ""); doc.addPage(); pages++; start(); y = 124; } };
    const table = (title, cols, rows, opts = {}) => {
      ensure(40);
      doc.text(title, 36, y, { font: "B", size: 10.5, color: INK }); y += 10;
      doc.fill(NAVY).rrect(36, y, 523, 18, 4);
      cols.forEach((c) => doc.text(c.t.toUpperCase(), c.align === "right" ? c.x + c.w : c.x, y + 12, { font: "B", size: 6.5, color: "#ffffff", align: c.align, spacing: 0.5 }));
      y += 18;
      rows.forEach((r, ri) => {
        const rh = r.some((c) => c && c.sub) ? 26 : 18;
        ensure(rh);
        if (ri % 2) doc.fill("#f7f9fc").rect(36, y, 523, rh);
        cols.forEach((c, ci) => {
          const cell = r[ci] || {}; const X = c.align === "right" ? c.x + c.w : c.x;
          doc.text(String(cell.t == null ? "" : cell.t), X, y + 12, { font: cell.f || "R", size: 8.3, color: INK, align: c.align, maxWidth: c.w - 4 });
          if (cell.sub) doc.text(cell.sub, X, y + 21.5, { size: 6.8, color: MUTE, align: c.align, maxWidth: c.w - 4 });
        });
        doc.stroke(LINE).lw(0.5).line(36, y + rh, 559, y + rh);
        y += rh;
      });
      y += opts.after || 22;
    };
    table("Itinerary", [{ t: "Flight", x: 44, w: 96 }, { t: "From", x: 142, w: 70 }, { t: "To", x: 214, w: 70 }, { t: "Departure", x: 288, w: 96 }, { t: "Arrival", x: 386, w: 96 }, { t: "Class", x: 484, w: 70 }],
      segs.map((s) => [{ t: s.flight, f: "B", sub: s.al.name }, { t: s.from, f: "B", sub: s.O.city }, { t: s.to, f: "B", sub: s.D.city },
        { t: E.fmtDate(s.dep, s.O.tz), sub: E.fmtTime(s.dep, s.O.tz) + " local" }, { t: E.fmtDate(s.arr, s.D.tz), sub: E.fmtTime(s.arr, s.D.tz) + " local" }, { t: cabinName(s.itin.cabin) }]));
    table("Passengers", [{ t: "Name", x: 44, w: 170 }, { t: "Type", x: 216, w: 60 }, { t: "E-ticket no. (demo)", x: 278, w: 120 }, { t: "Seats", x: 400, w: 155 }],
      b.passengers.map((p, i) => [{ t: `${p.first} ${p.last}`, f: "B" }, { t: p.type }, { t: E.ticketNo(b.pnr, i), f: "M" }, { t: segs.map((s) => seatFor(b, s, i)).join(" · ") }]));
    table("Charges", [{ t: "Description", x: 44, w: 260 }, { t: "Qty", x: 306, w: 40, align: "right" }, { t: "Unit price", x: 350, w: 95, align: "right" }, { t: "Amount", x: 449, w: 104, align: "right" }],
      pr.lines.map((l) => [{ t: l.label, sub: l.group }, { t: l.qty }, { t: mm(l.unit) }, { t: mm(l.amount), f: "B" }]), { after: 12 });
    ensure(84);
    const tot = [["Base fare", pr.base], ["Taxes & fees", pr.taxes], ["Additional charges", pr.extras]];
    tot.forEach(([k, v]) => { doc.text(k, 360, y + 10, { size: 8.5, color: MUTE }); doc.text(mm(v), 553, y + 10, { size: 8.5, color: INK, align: "right" }); y += 16; });
    doc.fill(NAVY).rrect(350, y + 2, 209, 30, 6);
    doc.text("TOTAL (PHP)", 362, y + 21, { font: "B", size: 8, color: "#b8c4da", spacing: 0.6 });
    doc.text(mm(pr.total), 549, y + 22, { font: "B", size: 13, color: "#ffffff", align: "right" });
    doc.para("Payment status: DEMO / SIMULATED. No card was charged and no airline ticket was issued. Fares, taxes and schedules are sample data generated for a software portfolio.", 36, y + 12, 290, { size: 7.8, color: MUTE });
    y += 50;
    footer(doc, pages, pages, "Lakbay booking receipt · portfolio demonstration by Ahron John Sahagun · not a tax invoice");
    // fix "Page x of 0" placeholders on earlier pages
    doc.pages.forEach((ops) => { for (let i = 0; i < ops.length; i++) if (ops[i].includes("(Page ") && ops[i].includes(" of 0)")) ops[i] = ops[i].replace(" of 0)", ` of ${pages})`); });
    return doc;
  }

  /* ---------- Download / print helpers ---------- */
  function download(doc, name) {
    const url = URL.createObjectURL(doc.blob());
    const a = document.createElement("a");
    a.href = url; a.download = name; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  window.Docs = { segments, passHTML, ticketHTML, receiptHTML, ticketPDF, receiptPDF, download, logoHTML, inkOn, airline, paxSummary, esc, PLANE };
})();
