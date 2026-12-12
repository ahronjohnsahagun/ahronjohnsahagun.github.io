/* Builds js/data/landdots.js: a coarse equirectangular grid of land cells (RLE) from Natural Earth
   land polygons (world-atlas), rasterised in headless Chromium. Run: node build-landdots.mjs <out.js>
   Needs: npm i world-atlas topojson-client playwright */
import { createRequire as cr } from "node:module";
const { chromium } = cr(import.meta.url)(process.env.PW_PATH || "playwright");
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const topo = JSON.parse(readFileSync(require.resolve("world-atlas/land-50m.json"), "utf8"));
const tc = readFileSync(require.resolve("topojson-client/dist/topojson-client.min.js"), "utf8");
const STEP = 1.25, LAT0 = 84, ROWS = 114, COLS = 360 / STEP, SS = 10; // SS = raster pixels per cell
const out = process.argv[2] || "landdots.js";
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent("<canvas id=c></canvas>");
await page.addScriptTag({ content: tc });
const rows = await page.evaluate(({ topo, STEP, LAT0, ROWS, COLS, SS }) => {
  const W = COLS * SS, H = ROWS * SS, c = document.getElementById("c"); c.width = W; c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.fillStyle = "#fff";
  const land = topojson.feature(topo, topo.objects.land);
  const X = (lon) => ((lon + 180) / 360) * W, Y = (lat) => ((LAT0 - lat) / (STEP * ROWS)) * H;
  (land.features || [land]).forEach((f) => {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    polys.forEach((p) => { g.beginPath(); p.forEach((r) => r.forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1])))); g.fill("evenodd"); });
  });
  const d = g.getImageData(0, 0, W, H).data, res = [];
  for (let r = 0; r < ROWS; r++) {
    const runs = []; let cur = 0, n = 0;
    for (let k = 0; k < COLS; k++) {
      let s = 0;
      for (let y = 0; y < SS; y++) for (let x = 0; x < SS; x++) s += d[((r * SS + y) * W + k * SS + x) * 4] > 127 ? 1 : 0;
      const v = s / (SS * SS) >= 0.3 ? 1 : 0;
      if (v === cur) n++; else { runs.push(n); cur = v; n = 1; }
    }
    runs.push(n); res.push(runs);
  }
  return res;
}, { topo, STEP, LAT0, ROWS, COLS, SS });
await browser.close();
const dots = rows.reduce((a, r) => a + r.filter((_, i) => i % 2).reduce((s, n) => s + n, 0), 0);
writeFileSync(out, `/* Land mask for the dotted world map: ${COLS} columns × ${ROWS} rows, ${STEP}° cells, top edge at ${LAT0}°N.
   Each row is run lengths that alternate ocean, land, ocean, land… starting with ocean.
   Generated from Natural Earth land (world-atlas 50m) by tools/build-landdots.mjs · ${dots} land cells. */
window.LAND_DOTS = { step: ${STEP}, lat0: ${LAT0}, cols: ${COLS}, rows: ${JSON.stringify(rows)} };
`);
console.log("cells", dots, "bytes", readFileSync(out).length);
