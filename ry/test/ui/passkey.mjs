// WebAuthn: uses Chromium's virtual authenticator (a software authenticator driven through DevTools). It verifies RY's server-side
// WebAuthn flow end to end; it does NOT prove behaviour on real phones/Touch ID/Windows Hello hardware.
import { start, signup } from "./harness.mjs";
const t = await start(); const p = t.page; let fail = false; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fail = true; };
try {
  const cdp = await t.context.newCDPSession(p); await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  const base = t.base.replace("127.0.0.1", "localhost"); await signup(p, base); await p.waitForSelector("dialog[open]"); await p.getByRole("button", { name: "Skip for now" }).click(); await p.waitForTimeout(400);
  await p.getByLabel("Message RY").fill("secret plans"); await p.keyboard.press("Enter"); await p.waitForFunction(() => !document.querySelector(".typing"), null, { timeout: 15000 }); await p.waitForTimeout(400);
  await p.goto(base + "/#/settings/privacy"); await p.waitForTimeout(800);
  p.on("response", async (r) => { if (r.url().includes("/webauthn")) console.log("  >>", r.status(), r.url().replace(/^.*\/api/, ""), (await r.text().catch(() => "")).slice(0, 160)); });
  await p.getByRole("button", { name: "Add this device" }).click(); await p.waitForTimeout(1500); console.log("toast:", await p.locator(".toast").allInnerTexts());
  const reg = await p.evaluate(async () => (await (await fetch("/api/locks/status")).json()));
  ok(JSON.stringify(reg).includes("passkeys") && reg.passkeys?.length === 1, "passkey registered on the server (" + (reg.passkeys?.length ?? "?") + ")");
  await p.goto(base + "/#/"); await p.waitForTimeout(600); await p.locator(".sb-item[data-id]").first().click(); await p.waitForTimeout(600);
  await p.locator(".sb-item[data-id] .dots").first().click({ force: true }); await p.getByRole("menuitem", { name: "Lock" }).click(); await p.waitForTimeout(800); if (await p.locator("dialog[open]").count()) { console.log("dialog:", (await p.locator("dialog[open]").innerText()).replace(/\s+/g, " ").slice(0, 200)); await p.screenshot({ path: (process.env.SHOT_DIR || "/tmp") + "/passkey-dlg.png" }); }
  await p.reload(); await p.waitForTimeout(900);
  ok(await p.locator(".lock-screen").count() === 1, "conversation locked after reload");
  await p.getByRole("button", { name: "Unlock" }).click(); await p.waitForSelector("dialog[open]");
  await p.getByRole("button", { name: "Verify with this device" }).click(); await p.waitForTimeout(1800);
  ok(await p.locator(".msg").count() > 0, "biometric unlock reveals the messages");
} catch (e) { console.log("FAIL", e.message); fail = true; await p.screenshot({ path: (process.env.SHOT_DIR || "/tmp") + "/passkey-fail.png" }); }
console.log("page errors:", t.errors.filter((e) => !/423/.test(e)));
await t.stop(); process.exit(fail ? 1 : 0);
