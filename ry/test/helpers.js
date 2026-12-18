// Test bootstrap: isolated data dir + in-memory-ish DB, set BEFORE the app modules load.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

export function bootEnv(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ry-test-"));
  Object.assign(process.env, { DATA_DIR: dir, RY_DB_FILE: path.join(dir, "t.sqlite"), NODE_ENV: "test", APP_SECRET: "test-secret", ...extra });
  return dir;
}
export function makeFixtures(dir) {
  const require = createRequire(import.meta.url);
  const bin = require("7zip-bin").path7za; try { fs.chmodSync(bin, 0o755); } catch {}
  const out = path.join(dir, "fx");
  const r = spawnSync("python3", [path.join(path.dirname(new URL(import.meta.url).pathname), "make-fixtures.py"), out, bin], { encoding: "utf8" });
  if (r.status !== 0) throw new Error("fixture build failed: " + r.stderr);
  return out;
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function waitFor(fn, ms = 60000, step = 150) {
  const t = Date.now();
  while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await sleep(step); }
  throw new Error("waitFor timed out");
}
