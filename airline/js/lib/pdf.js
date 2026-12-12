/* Tiny vector PDF writer (no dependencies).
   Produces real, selectable-text PDF 1.4 files using the standard Helvetica / Courier fonts, so
   e-tickets and receipts download as crisp A4 documents that print at any size.
   API uses a top-left origin in points (1 pt = 1/72 in); A4 = 595.28 × 841.89 pt. */
(function () {
  "use strict";
  const W = window.PDF_WIDTHS || {};
  const FONTS = { R: ["F1", "Helvetica"], B: ["F2", "Helvetica-Bold"], M: ["F3", "Courier-Bold"] };
  const WMAP = { R: W.Helvetica, B: W["Helvetica-Bold"], M: W["Courier-Bold"] };
  /* Unicode -> WinAnsi (cp1252) for the characters outside Latin-1 that we actually use */
  const CP1252 = { "€": 128, "‚": 130, "ƒ": 131, "„": 132, "…": 133, "†": 134, "‡": 135, "ˆ": 136, "‰": 137, "Š": 138, "‹": 139, "Œ": 140, "Ž": 142,
    "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "˜": 152, "™": 153, "š": 154, "›": 155, "œ": 156, "ž": 158, "Ÿ": 159 };
  const SUBST = { "→": "-", "₱": "PHP ", "✈": "", "·": "·", "−": "-", "×": "x", "₩": "KRW ", "฿": "THB ", "≈": "~", "ʻ": "'" };

  function codes(str) {
    const out = [];
    for (const ch of String(str)) {
      if (SUBST[ch] !== undefined && ch !== "·") { for (const c of SUBST[ch]) out.push(c.charCodeAt(0)); continue; }
      const cp = ch.codePointAt(0);
      if (CP1252[ch]) out.push(CP1252[ch]);
      else if (cp >= 32 && cp < 127) out.push(cp);
      else if (cp >= 160 && cp <= 255) out.push(cp);
      else {                                                  // strip accents, else '?'
        const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
        const b = base.codePointAt(0);
        out.push(b >= 32 && b < 127 ? b : 63);
      }
    }
    return out;
  }
  const lit = (cs) => "(" + cs.map((c) => c === 40 || c === 41 || c === 92 ? "\\" + String.fromCharCode(c) : c < 32 || c > 126 ? "\\" + c.toString(8).padStart(3, "0") : String.fromCharCode(c)).join("") + ")";
  const n = (v) => (Math.round(v * 100) / 100).toString();
  function rgb(hex) {
    let h = hex.replace("#", "");
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const v = parseInt(h, 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255].map((x) => n(x)).join(" ");
  }

  class PDF {
    constructor(opts = {}) {
      this.w = opts.width || 595.28; this.h = opts.height || 841.89;
      this.pages = []; this.title = opts.title || "Document"; this.alphas = new Map();
      this.addPage();
    }
    addPage() { this.c = []; this.pages.push(this.c); return this; }
    Y(y) { return this.h - y; }
    op(s) { this.c.push(s); return this; }
    fill(hex) { return this.op(rgb(hex) + " rg"); }
    stroke(hex) { return this.op(rgb(hex) + " RG"); }
    lw(w) { return this.op(n(w) + " w"); }
    dash(a) { return this.op(a && a.length ? `[${a.map(n).join(" ")}] 0 d` : "[] 0 d"); }
    alpha(a) {
      const k = n(a); if (!this.alphas.has(k)) this.alphas.set(k, "GS" + this.alphas.size);
      return this.op(`/${this.alphas.get(k)} gs`);
    }
    save() { return this.op("q"); }
    restore() { return this.op("Q"); }
    rect(x, y, w, h, mode = "f") { return this.op(`${n(x)} ${n(this.Y(y + h))} ${n(w)} ${n(h)} re ${mode}`); }
    rrect(x, y, w, h, r, mode = "f") {
      const k = 0.5523 * r, X = x, Yt = this.Y(y), Yb = this.Y(y + h);
      return this.op([
        `${n(X + r)} ${n(Yt)} m`, `${n(X + w - r)} ${n(Yt)} l`, `${n(X + w - r + k)} ${n(Yt)} ${n(X + w)} ${n(Yt - r + k)} ${n(X + w)} ${n(Yt - r)} c`,
        `${n(X + w)} ${n(Yb + r)} l`, `${n(X + w)} ${n(Yb + r - k)} ${n(X + w - r + k)} ${n(Yb)} ${n(X + w - r)} ${n(Yb)} c`,
        `${n(X + r)} ${n(Yb)} l`, `${n(X + r - k)} ${n(Yb)} ${n(X)} ${n(Yb + r - k)} ${n(X)} ${n(Yb + r)} c`,
        `${n(X)} ${n(Yt - r)} l`, `${n(X)} ${n(Yt - r + k)} ${n(X + r - k)} ${n(Yt)} ${n(X + r)} ${n(Yt)} c`, `h ${mode}`
      ].join(" "));
    }
    clipRRect(x, y, w, h, r) { return this.rrect(x, y, w, h, r, "W n"); }
    line(x1, y1, x2, y2) { return this.op(`${n(x1)} ${n(this.Y(y1))} m ${n(x2)} ${n(this.Y(y2))} l S`); }
    circle(cx, cy, r, mode = "f") {
      const k = 0.5523 * r, y = this.Y(cy);
      return this.op([`${n(cx + r)} ${n(y)} m`, `${n(cx + r)} ${n(y + k)} ${n(cx + k)} ${n(y + r)} ${n(cx)} ${n(y + r)} c`,
        `${n(cx - k)} ${n(y + r)} ${n(cx - r)} ${n(y + k)} ${n(cx - r)} ${n(y)} c`, `${n(cx - r)} ${n(y - k)} ${n(cx - k)} ${n(y - r)} ${n(cx)} ${n(y - r)} c`,
        `${n(cx + k)} ${n(y - r)} ${n(cx + r)} ${n(y - k)} ${n(cx + r)} ${n(y)} c`, `h ${mode}`].join(" "));
    }
    /* Polygon / path from [[x,y],...] points (closed) */
    poly(pts, mode = "f") { return this.op(pts.map((p, i) => `${n(p[0])} ${n(this.Y(p[1]))} ${i ? "l" : "m"}`).join(" ") + ` h ${mode}`); }
    width(str, font = "R", size = 10, spacing = 0) {
      const t = WMAP[font] || WMAP.R; const cs = codes(str);
      return cs.reduce((s, c) => s + (font === "M" ? 600 : (t && t[c - 32]) || 556), 0) * size / 1000 + spacing * Math.max(0, cs.length - 1);
    }
    /* Text at baseline y. opts: font R|B|M, size, color, align left|center|right, spacing (pt), maxWidth (shrinks to fit) */
    text(str, x, y, o = {}) {
      let size = o.size || 10; const font = o.font || "R", sp = o.spacing || 0;
      if (o.maxWidth) while (size > 5 && this.width(str, font, size, sp) > o.maxWidth) size -= 0.5;
      const w = this.width(str, font, size, sp);
      const X = o.align === "right" ? x - w : o.align === "center" ? x - w / 2 : x;
      if (o.color) this.fill(o.color);
      return this.op(`BT /${FONTS[font][0]} ${n(size)} Tf ${sp ? n(sp) + " Tc " : ""}${n(X)} ${n(this.Y(y))} Td ${lit(codes(str))} Tj ET`);
    }
    /* Wrap text into lines that fit maxWidth; returns the y after the last line */
    para(str, x, y, maxWidth, o = {}) {
      const size = o.size || 9, lh = o.lineHeight || size * 1.35, words = String(str).split(/\s+/);
      let line = "", yy = y;
      words.forEach((w) => {
        const t = line ? line + " " + w : w;
        if (this.width(t, o.font || "R", size) > maxWidth && line) { this.text(line, x, yy, o); yy += lh; line = w; } else line = t;
      });
      if (line) { this.text(line, x, yy, o); yy += lh; }
      return yy;
    }
    /* Draw a QR matrix (from QR.encode) as filled squares */
    qr(q, x, y, size, color = "#0b1b33") {
      const m = size / q.size; this.fill(color);
      let ops = "";
      for (let r = 0; r < q.size; r++) for (let c = 0; c < q.size; c++) if (q.get(c, r)) ops += `${n(x + c * m)} ${n(this.Y(y + (r + 1) * m))} ${n(m + 0.05)} ${n(m + 0.05)} re `;
      return this.op(ops + "f");
    }
    /* Rotate subsequent drawing around (cx, cy) by deg (counter-clockwise on paper) */
    rotate(deg, cx, cy) {
      const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), X = cx, Y = this.Y(cy);
      return this.op(`1 0 0 1 ${n(X)} ${n(Y)} cm ${n(c)} ${n(s)} ${n(-s)} ${n(c)} 0 0 cm 1 0 0 1 ${n(-X)} ${n(-Y)} cm`);
    }

    output() {
      const objs = [];
      const add = (s) => { objs.push(s); return objs.length; };
      const catalog = add(null), pagesObj = add(null);
      const fontIds = Object.values(FONTS).map(([, base]) => add(`<< /Type /Font /Subtype /Type1 /BaseFont /${base} /Encoding /WinAnsiEncoding >>`));
      const gsIds = [...this.alphas.entries()].map(([a]) => add(`<< /Type /ExtGState /ca ${a} /CA ${a} >>`));
      const fontRes = Object.values(FONTS).map(([id], i) => `/${id} ${fontIds[i]} 0 R`).join(" ");
      const gsRes = [...this.alphas.values()].map((name, i) => `/${name} ${gsIds[i]} 0 R`).join(" ");
      const res = `<< /Font << ${fontRes} >>${gsRes ? ` /ExtGState << ${gsRes} >>` : ""} >>`;
      const kids = this.pages.map((ops) => {
        const body = ops.join("\n");
        const len = latin1Len(body);
        const cid = add(`<< /Length ${len} >>\nstream\n${body}\nendstream`);
        return add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${n(this.w)} ${n(this.h)}] /Resources ${res} /Contents ${cid} 0 R >>`);
      });
      objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => k + " 0 R").join(" ")}] /Count ${kids.length} >>`;
      objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
      const info = add(`<< /Title ${lit(codes(this.title))} /Producer (Lakbay demo PDF writer) /Creator (Lakbay - portfolio demonstration) >>`);
      let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
      const offs = [];
      objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
      const xref = out.length;
      out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
      out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF`;
      const bytes = new Uint8Array(out.length);
      for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
      return bytes;
    }
    blob() { return new Blob([this.output()], { type: "application/pdf" }); }
  }
  const latin1Len = (s) => s.length;   // content is pure ASCII (non-ASCII is escaped as octal)

  window.PDF = PDF;
})();
