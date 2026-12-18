// Boots the real app (fresh temp DB) + the mock LLM and returns a Playwright page. UI tests only.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");   // Playwright is provided by the environment, not a project dependency
import { bootEnv } from "../helpers.js";
import { startMock } from "../mock-llm.js";

export async function start({ viewport = { width: 1280, height: 860 }, extraEnv = {} } = {}) {
  const calls = []; const mock = await startMock(calls);
  const dir = bootEnv({ LLM_PROVIDER: "openai", LLM_BASE_URL: `http://127.0.0.1:${mock.address().port}`, LLM_API_KEY: "mock", LLM_MODEL: "mock-model", RATE_AUTH_PER_15MIN: "1000", RATE_CHAT_PER_MIN: "1000", ...extraEnv });
  const { createApp, startMaintenance } = await import("../../server/index.js");
  const app = createApp(), stopM = startMaintenance(); const server = app.listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch(); const context = await browser.newContext({ viewport, deviceScaleFactor: 1, acceptDownloads: true }); const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push("pageerror: " + e.message)); page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  page.on("requestfailed", (r) => errors.push("requestfailed: " + r.url()));
  return { base, page, context, browser, errors, calls, dir, async stop() { await browser.close(); stopM(); server.close(); mock.close(); } };
}
export async function signup(page, base, email = "tester@example.com", pw = "correct horse battery 42") {
  await page.goto(base + "/"); await page.getByRole("link", { name: /create an account/i }).click();
  await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill(pw); await page.getByRole("button", { name: "Create account" }).click();
}
