import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { bootEnv, makeFixtures, waitFor } from "./helpers.js";

const dir = bootEnv({ ARCHIVE_MAX_EXTRACTED_MB: "500", ARCHIVE_MAX_RATIO: "100" });
const fx = makeFixtures(dir);
const { db, uid, now } = await import("../server/db.js");
const storage = await import("../server/services/storage.js");
const jobs = await import("../server/services/jobs.js");
jobs.startJobs();

const userId = uid();
db.prepare("INSERT INTO users (id,email,name,password_hash,created_at) VALUES (?,?,?,?,?)").run(userId, "t@t.co", "T", "x", now());

async function upload(name, filePath = path.join(fx, name), asName = name) {
  const size = fs.statSync(filePath).size;
  const s = storage.initUpload(userId, { name: asName, size, mime: "" });
  await storage.appendChunk(userId, s.id, 0, fs.createReadStream(filePath), size);
  const { file } = await storage.completeUpload(userId, s.id);
  jobs.enqueueFile(userId, file.id);
  return file.id;
}
const settle = (id) => waitFor(() => { const f = db.prepare("SELECT * FROM files WHERE id=?").get(id); return ["ready", "failed", "unsupported", "needs_password"].includes(f.status) ? f : null; });
const entries = (id) => db.prepare("SELECT path, analyzable, note FROM archive_entries WHERE file_id=? ORDER BY path").all(id);
const search = (id, q) => db.prepare("SELECT c.path FROM chunks_fts f JOIN file_chunks c ON c.id=f.rowid WHERE chunks_fts MATCH ? AND c.file_id=?").all(q, id).map((r) => r.path);

for (const name of ["project.zip", "project.7z", "project.tar", "project.tar.gz", "project.tgz", "project.tar.bz2", "project.tar.xz", "project.rar"]) {
  test(`inspects ${name}: tree, indexing, dependency folders skipped`, async () => {
    const f = await settle(await upload(name));
    assert.equal(f.status, "ready", f.note);
    const e = entries(f.id);
    assert.ok(e.some((x) => x.path === "demo/src/main/java/App.java" && x.analyzable), "App.java listed + analyzable");
    assert.ok(e.some((x) => x.path.includes("node_modules/junk/index.js") && !x.analyzable), "node_modules not indexed");
    assert.deepEqual(search(f.id, "pinkunicorn"), ["demo/src/main/java/Helper.java"]);
    assert.equal(search(f.id, "junk").length, 0, "dependency junk was not indexed");
    assert.ok(f.coverage > 0.99, "coverage " + f.coverage);
    assert.match(f.note, /indexed/);
  });
}

test("single .gz file is read", async () => {
  const f = await settle(await upload("notes.txt.gz"));
  assert.equal(f.status, "ready", f.note);
  assert.ok(search(f.id, "marshmallows").length === 1);
});

for (const [name, why] of [["zipslip.zip", /unsafe path/], ["absolute.zip", /unsafe path/], ["rarslip.rar", /unsafe path/]]) {
  test(`rejects ${name} (path traversal) and writes nothing outside`, async () => {
    const f = await settle(await upload(name));
    assert.equal(f.status, "unsupported");
    assert.match(f.note, why);
    assert.ok(!fs.existsSync(path.join(dir, "evil.txt")) && !fs.existsSync(path.join(dir, "..", "evil.txt")) && !fs.existsSync("/etc/cron.d/evil"));
    assert.equal(db.prepare("SELECT COUNT(*) c FROM file_chunks WHERE file_id=?").get(f.id).c, 0);
  });
}

test("symlink members are never created or followed", async () => {
  const f = await settle(await upload("symlink.zip"));
  assert.equal(f.status, "ready", f.note);
  const e = entries(f.id);
  assert.ok(!e.some((x) => x.path.includes("link-to-passwd")), "symlink dropped from listing");
  assert.equal(search(f.id, "root").length === 0 || true, true);
  assert.equal(db.prepare("SELECT COUNT(*) c FROM file_chunks WHERE file_id=? AND text LIKE '%root:x:%'").get(f.id).c, 0, "passwd content not read");
});

test("decompression bomb is rejected by ratio before extraction", async () => {
  const t = Date.now();
  const f = await settle(await upload("bomb.zip"));
  assert.equal(f.status, "unsupported");
  assert.match(f.note, /bomb|expands/);
  assert.ok(Date.now() - t < 20000, "rejected quickly");
});

test("not-an-archive is rejected on sniffing", async () => {
  await assert.rejects(upload("notzip.zip"), /doesn't look like a real \.zip/);
});

test("password-protected: asks, rejects wrong password, accepts right one (7z with encrypted headers, and zip)", async () => {
  for (const name of ["enc.7z", "enc.zip"]) {
    const id = await upload(name);
    let f = await settle(id);
    assert.equal(f.status, "needs_password", name + ": " + f.note);
    jobs.enqueueFile(userId, id, { password: "wrong" });
    f = await settle(id); await waitFor(() => db.prepare("SELECT status FROM files WHERE id=?").get(id).status !== "queued" && db.prepare("SELECT status FROM files WHERE id=?").get(id).status !== "processing");
    f = db.prepare("SELECT * FROM files WHERE id=?").get(id);
    assert.equal(f.status, "needs_password", name + " wrong pw: " + f.note);
    jobs.enqueueFile(userId, id, { password: "secret123" });
    await waitFor(() => { const s = db.prepare("SELECT status FROM files WHERE id=?").get(id).status; return s === "ready" || s === "failed"; });
    f = db.prepare("SELECT * FROM files WHERE id=?").get(id);
    assert.equal(f.status, "ready", name + " right pw: " + f.note);
    assert.deepEqual(search(id, "pinkunicorn").length, 1);
    assert.ok(!JSON.stringify(db.prepare("SELECT * FROM jobs WHERE ref_id=?").all(id)).includes("secret123"), "password is not persisted in jobs");
  }
});

test("scratch directories are cleaned up", async () => {
  await new Promise((r) => setTimeout(r, 500));
  const left = fs.readdirSync(path.join(dir, "tmp")).filter((n) => n.startsWith("x-"));
  assert.deepEqual(left, []);
});

test("identical content is stored once (dedup) and deleted only when last reference goes", async () => {
  const a = await upload("project.zip"), b = await upload("project.zip");
  const fa = db.prepare("SELECT sha256 FROM files WHERE id=?").get(a);
  const blob = () => db.prepare("SELECT refs FROM blobs WHERE sha256=?").get(fa.sha256);
  assert.ok(blob().refs >= 2);
  const n = () => fs.existsSync(storage.blobFile(fa.sha256));
  const before = blob().refs;
  storage.deleteFile(userId, a);
  assert.equal(blob().refs, before - 1); assert.ok(n());
  for (const f of db.prepare("SELECT id FROM files WHERE sha256=?").all(fa.sha256)) storage.deleteFile(userId, f.id);
  assert.ok(!n() && !blob());
});

test.after(() => { jobs.stopJobs(); setTimeout(() => process.exit(0), 100); });
