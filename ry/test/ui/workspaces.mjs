import { start, signup } from "./harness.mjs";
import fs from "node:fs";
import os from "node:os"; import path from "node:path"; const S = (process.env.SHOT_DIR || os.tmpdir()) + path.sep;
fs.writeFileSync(S + "sales.csv", "region,units,price\nNorth,10,2.5\nSouth,20,3\nNorth,5,2.5\nEast,7,4\n");
fs.writeFileSync(S + "note.txt", "hello RY, this is a test file\n");
const t = await start(); const p = t.page; const out = (k, v) => console.log(k.padEnd(22), v);
const go = async (hash, shot) => { await p.goto(t.base + "/#" + hash); await p.waitForTimeout(900); if (shot) await p.screenshot({ path: S + shot + ".png" }); };
try {
  await signup(p, t.base); await p.waitForSelector("dialog[open]"); await p.getByRole("button", { name: "Skip for now" }).click(); await p.waitForTimeout(500);
  // images (not configured)
  await go("/images", "10-images"); out("images notice:", (await p.locator(".notice").first().innerText()).slice(0, 70));
  // files upload
  await go("/files"); await p.setInputFiles("#file-pick", [S + "sales.csv", S + "note.txt"]); await p.waitForTimeout(2500); await p.screenshot({ path: S + "11-files.png" });
  out("files rows:", await p.locator(".list-row").count());
  // data
  await go("/data"); await p.waitForTimeout(500);
  const opts = await p.locator("#da-file option").allInnerTexts(); out("data files:", opts.join(" | "));
  await p.selectOption("#da-file", { index: 0 });
  await p.selectOption("#da-op", "groupby"); await p.waitForTimeout(600); await p.selectOption("#da-by", "region"); await p.selectOption("#da-agg", "sum"); await p.selectOption("#da-col", "units");
  await p.getByRole("button", { name: "Analyze" }).click(); await p.waitForTimeout(1500); await p.screenshot({ path: S + "12-data.png" });
  out("data table:", (await p.locator(".prose table").first().innerText().catch(() => "none")).replace(/\s+/g, " ").slice(0, 80));
  // docs
  await go("/docs"); await p.locator("#d-body").fill("# Plan\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |"); await p.locator("#d-title").fill("My plan");
  for (const f of ["pdf", "docx", "xlsx"]) { await p.selectOption("#d-fmt", f); await p.getByRole("button", { name: "Create document" }).click(); await p.waitForTimeout(1800); }
  await p.screenshot({ path: S + "13-docs.png" }); out("docs rows:", await p.locator(".list-row").count());
  const [dlp] = await Promise.all([p.waitForEvent("download"), p.locator(".list-row a.btn").first().click()]); out("download:", dlp.suggestedFilename());
  // planner
  await go("/productivity/tasks");
  await p.getByRole("button", { name: "New task" }).click(); await p.locator("#t-title").fill("Write report"); await p.locator("#t-pri").selectOption("2"); await p.getByRole("button", { name: "Add task" }).click(); await p.waitForTimeout(700);
  out("tasks:", await p.locator(".task").count()); await p.screenshot({ path: S + "14-tasks.png" });
  await p.getByRole("checkbox", { name: /Complete Write report/ }).click(); await p.waitForTimeout(600); out("open tasks after complete:", await p.locator(".task").count());
  await go("/productivity/calendar");
  const mk = async (title) => { await p.getByRole("button", { name: "New event", exact: true }).click(); await p.locator("#e-title").fill(title); await p.getByRole("button", { name: "Add event", exact: true }).click(); await p.waitForTimeout(700); };
  await mk("Standup"); out("events on grid:", await p.locator(".ev").count());
  await mk("Overlapping"); out("conflict warning:", (await p.locator("dialog .notice").first().innerText().catch(() => "none")).replace(/\s+/g, " ").slice(0, 100)); await p.screenshot({ path: S + "15-conflict.png" });
  const alt = p.locator("dialog .notice button").first(); out("alternatives btn:", await alt.innerText().catch(() => "none"));
  await alt.click(); await p.getByRole("button", { name: "Add event", exact: true }).click(); await p.waitForTimeout(800); out("events after alt:", await p.locator(".ev").count());
  await p.screenshot({ path: S + "16-calendar.png" });
  await go("/productivity/reminders"); await p.locator("#r-title").fill("Call mom"); await p.getByRole("button", { name: "Set reminder" }).click(); await p.waitForTimeout(700); out("reminders:", await p.locator(".list-row").count());
  await go("/productivity/focus"); await p.getByRole("button", { name: /Focus \d+ min/ }).click(); await p.waitForTimeout(1500); out("timer:", await p.locator(".ring .t").innerText()); await p.screenshot({ path: S + "17-focus.png" }); await p.getByRole("button", { name: "Stop" }).click(); await p.waitForTimeout(600);
  await go("/productivity/notes"); await p.getByRole("button", { name: "New note" }).click(); await p.locator("#n-body").fill("remember milk"); await p.getByRole("button", { name: "Save" }).click(); await p.waitForTimeout(600); out("notes:", await p.locator(".card").count());
  await go("/productivity/insights", "18-insights"); await go("/productivity", "19-today");
  // code studio
  await go("/code"); await p.getByRole("button", { name: "Run" }).click(); await p.waitForTimeout(1500); out("js output:", (await p.locator(".console").innerText()).replace(/\s+/g, " "));
  await p.locator(".editor").fill("while(true){}"); await p.getByRole("button", { name: "Run" }).click(); await p.waitForTimeout(17000); out("loop result:", (await p.locator(".console").innerText()).replace(/\s+/g, " ").slice(0, 80));
  await p.locator(".editor").fill("document.cookie='x=1'; console.log(typeof localStorage === 'undefined' ? 'no-ls' : 'ls', self.location.origin)"); await p.getByRole("button", { name: "Run" }).click(); await p.waitForTimeout(1200); out("sandbox probe:", (await p.locator(".console").innerText()).replace(/\s+/g, " ").slice(0, 100));
  await p.getByRole("button", { name: "Save" }).click(); await p.waitForTimeout(600); out("code url:", p.url().split("#")[1]); await p.screenshot({ path: S + "20-code.png" });
  // board
  await go("/board"); await p.getByRole("button", { name: "Mermaid text" }).click(); await p.waitForTimeout(1500); await p.screenshot({ path: S + "21-mermaid.png" });
  await p.getByRole("button", { name: "Convert to editable board" }).click(); await p.waitForTimeout(800); out("board nodes:", await p.locator(".board .node").count());
  await p.getByRole("button", { name: "Box" }).click(); out("after add:", await p.locator(".board .node").count()); await p.screenshot({ path: S + "22-board.png" });
  await p.getByRole("button", { name: "Save" }).click(); await p.waitForTimeout(700); out("board url:", p.url().split("#")[1]);
  // shared page via API
  const token = await p.evaluate(async () => { const csrf = (await (await fetch("/api/auth/me")).json()).csrf; const h = { "content-type": "application/json", "x-csrf-token": csrf }; const c = await (await fetch("/api/conversations", { method: "POST", headers: h, body: "{}" })).json(); return { csrf, c }; }).catch((e) => String(e));
  out("api probe:", JSON.stringify(token).slice(0, 120));
} catch (e) { console.log("FAIL", e.message); process.exitCode = 1; await p.screenshot({ path: S + "fail.png" }); }
console.log("ERRORS:", t.errors);
await t.stop(); process.exit(process.exitCode || 0);
