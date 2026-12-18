import { start, signup } from "./harness.mjs";
import os from "node:os"; import path from "node:path"; const S = (process.env.SHOT_DIR || os.tmpdir()) + path.sep;
const t = await start({ viewport: { width: 390, height: 800 } }); const p = t.page; const out = (k, v) => console.log(k.padEnd(24), v);
try {
  await signup(p, t.base); await p.waitForSelector("dialog[open]"); await p.getByRole("button", { name: "Skip for now" }).click(); await p.waitForTimeout(500);
  await p.screenshot({ path: S + "30-m-home.png" });
  // send message & share
  await p.getByLabel("Message RY").fill("Tell me **hello** $E=mc^2$"); await p.keyboard.press("Enter"); await p.waitForFunction(() => !document.querySelector(".typing"), null, { timeout: 15000 }); await p.waitForTimeout(500);
  await p.screenshot({ path: S + "31-m-chat.png" });
  const info = await p.evaluate(async () => { const me = await (await fetch("/api/auth/me")).json(); const h = { "content-type": "application/json", "x-csrf-token": me.csrf }; const cs = await (await fetch("/api/conversations")).json(); const id = (cs.conversations || cs.items || Object.values(cs)[0])[0].id; const r = await fetch("/api/shares", { method: "POST", headers: h, body: JSON.stringify({ conversationId: id, scope: "all", access: "anyone", confirm: true }) }); return { status: r.status, body: await r.json() }; });
  out("share create:", info.status + " " + JSON.stringify(info.body).slice(0, 160));
  const url = info.body.url || info.body.share?.url || info.body.link;
  out("share url:", url);
  const p2 = await t.context.newPage(); await p2.goto(url.startsWith("http") ? url : t.base + url); await p2.waitForTimeout(1500); await p2.screenshot({ path: S + "32-m-shared.png" });
  out("shared text:", (await p2.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 160));
  await p2.goto(t.base + "/s/not-a-real-token"); await p2.waitForTimeout(800); out("bad token:", (await p2.locator("main h3").innerText()));
  // mobile pages
  for (const [h, n] of [["/productivity/calendar", "33-m-cal"], ["/code", "34-m-code"], ["/board", "35-m-board"], ["/files", "36-m-files"], ["/settings", "37-m-settings"]]) { await p.goto(t.base + "/#" + h); await p.waitForTimeout(900); await p.screenshot({ path: S + n + ".png" }); const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); out("overflow " + h, ov); }
} catch (e) { console.log("FAIL", e.message); process.exitCode = 1; await p.screenshot({ path: S + "fail.png" }); }
console.log("ERRORS:", t.errors); await t.stop(); process.exit(process.exitCode || 0);
