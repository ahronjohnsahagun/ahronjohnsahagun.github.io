import { start, signup } from "./harness.mjs";
import os from "node:os"; import path from "node:path"; const S = (process.env.SHOT_DIR || os.tmpdir()) + path.sep;
const t = await start();
const p = t.page;
try {
  await signup(p, t.base); await p.waitForSelector("dialog[open]"); await p.getByRole("button", { name: "Skip for now" }).click(); await p.waitForTimeout(600);
  console.log("welcome (no name):", await p.locator(".welcome h1").innerText());
  const send = async (text) => { await p.getByLabel("Message RY").fill(text); await p.keyboard.press("Enter"); await p.waitForFunction(() => !document.querySelector(".typing"), null, { timeout: 15000 }); await p.waitForTimeout(500); };
  await send("Explain with math: $x^2 + y^2 = z^2$ and a table\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```js\nconsole.log(1)\n```");
  await p.screenshot({ path: S + "05-markdown.png" });
  // sidebar menu
  await p.locator(".sb-item[data-id] .dots").first().click({ force: true }); await p.waitForTimeout(200); await p.screenshot({ path: S + "06-menu.png" });
  console.log("menu items:", await p.locator(".menu button").allInnerTexts());
  await p.getByRole("menuitem", { name: "Pin" }).click(); await p.waitForTimeout(500);
  console.log("pinned section:", await p.locator("section[aria-label=Pinned] .sb-item").count());
  // lock flow
  await p.locator(".sb-item[data-id] .dots").first().click({ force: true }); await p.getByRole("menuitem", { name: "Lock" }).click(); await p.waitForTimeout(500);
  await p.reload(); await p.waitForTimeout(1000); await p.screenshot({ path: S + "07-locked.png" });
  console.log("locked screen:", await p.locator(".lock-screen h2").innerText().catch(() => "none"));
  await p.getByRole("button", { name: "Unlock" }).click(); await p.waitForSelector("dialog[open]"); await p.screenshot({ path: S + "08-unlock.png" });
  await p.getByLabel("Enter your account password").fill("correct horse battery 42"); await p.locator("dialog button[type=submit]").click(); await p.waitForTimeout(800);
  console.log("after unlock msgs:", await p.locator(".msg").count()); if (!(await p.locator(".msg").count())) { console.log("FAIL unlock did not reveal the messages"); process.exitCode = 1; }
  // settings
  await p.goto(t.base + "/#/settings"); await p.waitForTimeout(700); await p.screenshot({ path: S + "09-settings.png" });
  // mobile
} catch (e) { console.log("FAIL", e.message); process.exitCode = 1; await p.screenshot({ path: S + "fail.png" }); }
console.log("ERRORS:", t.errors);
await t.stop(); process.exit(process.exitCode || 0);
