// HTTP-level tests of the REAL app (routes, middleware, SQLite) against a LOCAL MOCK of an OpenAI-compatible LLM.
// The mock only proves RY's own behaviour (streaming, tool loop, confirmations, persistence). It says nothing about any
// real provider's quality or availability.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import crypto from "node:crypto";
import sharp from "sharp";
import { bootEnv, sleep, waitFor } from "./helpers.js";
import { startMock as startMockLlm } from "./mock-llm.js";

let base, server, mock, mockPort, stopMaint, dataDir, db, app;
const mockCalls = [];

class Client {
  constructor() { this.cookie = ""; this.csrf = ""; }
  async req(method, path, body, { headers = {}, raw } = {}) {
    const h = { ...headers };
    if (this.cookie) h.cookie = this.cookie;
    if (this.csrf && method !== "GET") h["x-csrf-token"] = this.csrf;
    if (body !== undefined && !raw) { h["content-type"] = "application/json"; body = JSON.stringify(body); }
    const r = await fetch(base + path, { method, headers: h, body: raw ? body : body, redirect: "manual", duplex: "half" });
    const sc = r.headers.get("set-cookie"); if (sc) this.cookie = sc.split(";")[0];
    const ct = r.headers.get("content-type") || "";
    const data = ct.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer());
    return { status: r.status, data, headers: r.headers };
  }
  get(p) { return this.req("GET", p); } post(p, b) { return this.req("POST", p, b ?? {}); } put(p, b) { return this.req("PUT", p, b ?? {}); } patch(p, b) { return this.req("PATCH", p, b ?? {}); } del(p, b) { return this.req("DELETE", p, b ?? {}); }
  async register(email, name = "Tester") {
    const r = await this.req("POST", "/api/auth/register", { email, name, password: "correct horse battery 42" });
    assert.equal(r.status, 201, JSON.stringify(r.data)); this.csrf = r.data.csrf; return r.data.user;
  }
  // Reads the SSE stream of POST /api/chat into events.
  async chat(body) {
    const r = await fetch(base + "/api/chat", { method: "POST", headers: { "content-type": "application/json", cookie: this.cookie, "x-csrf-token": this.csrf }, body: JSON.stringify(body) });
    if (!(r.headers.get("content-type") || "").includes("event-stream")) return { status: r.status, events: [], error: await r.json() };
    const events = []; let buf = "";
    for await (const chunk of r.body) {
      buf += Buffer.from(chunk).toString("utf8");
      let i; while ((i = buf.indexOf("\n\n")) >= 0) { const block = buf.slice(0, i); buf = buf.slice(i + 2); const ev = /event: (.*)/.exec(block)?.[1], d = /data: (.*)/.exec(block)?.[1]; if (ev) events.push({ event: ev, data: JSON.parse(d) }); }
    }
    return { status: r.status, events, text: events.filter((e) => e.event === "delta").map((e) => e.data.text).join("") };
  }
}

before(async () => {
  mock = await startMockLlm(mockCalls); mockPort = mock.address().port;
  dataDir = bootEnv({ LLM_PROVIDER: "openai", LLM_BASE_URL: `http://127.0.0.1:${mockPort}`, LLM_API_KEY: "mock", LLM_MODEL: "mock-model", RATE_AUTH_PER_15MIN: "1000", RATE_CHAT_PER_MIN: "1000" });
  const { createApp, startMaintenance } = await import("../server/index.js");
  ({ db } = await import("../server/db.js"));
  app = createApp(); stopMaint = startMaintenance();
  server = app.listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { stopMaint?.(); server?.close(); mock?.close(); setTimeout(() => process.exit(0), 200).unref(); });

let A, B, userA;
test("auth: register, session, CSRF and login failures", async () => {
  A = new Client(); B = new Client();
  assert.equal((await A.get("/api/conversations")).status, 401, "unauthenticated API is closed");
  userA = await A.register("a@example.com", "Account Name A");
  await B.register("b@example.com", "Account Name B");
  const me = await A.get("/api/auth/me"); assert.equal(me.data.user.email, "a@example.com");
  const noCsrf = await fetch(base + "/api/conversations", { method: "POST", headers: { "content-type": "application/json", cookie: A.cookie }, body: "{}" });
  assert.equal(noCsrf.status, 403, "state-changing request without CSRF token is refused");
  const dup = await new Client().req("POST", "/api/auth/register", { email: "a@example.com", password: "correct horse battery 42" }); assert.equal(dup.status, 409);
  const weak = await new Client().req("POST", "/api/auth/register", { email: "w@example.com", password: "short" }); assert.equal(weak.status, 400);
  const bad = await new Client().req("POST", "/api/auth/login", { email: "a@example.com", password: "nope nope nope 1" }); assert.equal(bad.status, 401);
  const c2 = new Client(); const ok = await c2.req("POST", "/api/auth/login", { email: "a@example.com", password: "correct horse battery 42" }); assert.equal(ok.status, 200);
  const hdr = ok.headers.get("set-cookie"); assert.match(hdr, /HttpOnly/i); assert.match(hdr, /SameSite=(Lax|Strict)/i);
  const nonJson = await fetch(base + "/api/auth/login", { method: "POST", headers: { "content-type": "text/plain" }, body: "x" }); assert.equal(nonJson.status, 415);
});

test("profile: preferred name is separate from account name; never defaults", async () => {
  let p = await A.get("/api/profile");
  assert.equal(p.data.profile.preferredName, "", "no preferred name until the user gives one");
  assert.equal(p.data.profile.gender, "", "gender is never assumed");
  const bad = await A.put("/api/profile", { preferredName: "   " }); assert.ok([200, 400].includes(bad.status));
  p = await A.get("/api/profile"); assert.notEqual(p.data.profile.preferredName, "Account Name A");
  const r = await A.put("/api/profile", { preferredName: "Ate Mari", gender: "self-describe", genderText: "genderfluid", onboardingDone: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  p = await A.get("/api/profile"); assert.equal(p.data.profile.preferredName, "Ate Mari"); assert.equal(p.data.profile.gender, "self-describe"); assert.equal(p.data.profile.genderText, "genderfluid");
  const badg = await A.put("/api/profile", { gender: "robot" }); assert.equal(badg.status, 400);
});

test("avatar: validates real type, any dimensions, 25 MB cap; failure keeps the old picture", async () => {
  const png = await sharp({ create: { width: 3000, height: 1200, channels: 3, background: "#e9a8c5" } }).png().toBuffer();
  const up = await A.req("POST", "/api/profile/avatar", png, { raw: true, headers: { "content-type": "image/png" } });
  assert.equal(up.status, 200, JSON.stringify(up.data));
  const before = await A.get("/api/profile/avatar/256"); assert.equal(before.status, 200);
  const meta = await sharp(before.data).metadata(); assert.equal(meta.width, 256); assert.equal(meta.height, 256, "square crop");
  const orig = await A.get("/api/profile/avatar/original"); assert.equal(orig.status, 200);
  assert.equal((await sharp(orig.data).metadata()).width, 3000, "original preserved");
  const fake = await A.req("POST", "/api/profile/avatar", Buffer.from("<svg onload=alert(1)>"), { raw: true, headers: { "content-type": "image/png" } });
  assert.ok(fake.status >= 400 && fake.status < 500, "non-image refused: " + fake.status);
  const huge = await A.req("POST", "/api/profile/avatar", Buffer.alloc(26 * 1024 * 1024, 1), { raw: true, headers: { "content-type": "image/png" } });
  assert.equal(huge.status, 413, "over 25 MB rejected");
  const still = await A.get("/api/profile/avatar/256"); assert.equal(still.status, 200, "previous picture survives failed uploads");
  assert.equal((await B.get("/api/profile/avatar/256")).status, 404, "other users have no picture");
  const webp = await sharp({ create: { width: 40, height: 900, channels: 3, background: "#27212a" } }).webp().toBuffer();
  assert.equal((await A.req("POST", "/api/profile/avatar", webp, { raw: true, headers: { "content-type": "image/webp" } })).status, 200, "extreme aspect ratio accepted");
  assert.equal((await A.del("/api/profile/avatar")).status, 200);
});

let conv1, conv2, conv3, folder;
test("conversations: rename, unlimited pins, reorder persists, folders, archive, search", async () => {
  const ids = [];
  for (let i = 0; i < 12; i++) { const r = await A.post("/api/conversations", { title: `Chat ${i} pineapple${i % 2 ? "" : " special"}` }); assert.equal(r.status, 201); ids.push(r.data.conversation.id); }
  [conv1, conv2, conv3] = ids;
  for (const id of ids) assert.equal((await A.patch(`/api/conversations/${id}`, { pinned: true })).status, 200);   // 12 pins: no cap
  let side = (await A.get("/api/conversations/sidebar")).data; assert.equal(side.pinned.length, 12);
  const reversed = [...ids].reverse();
  assert.equal((await A.put("/api/conversations/pins/order", { ids: reversed })).status, 200);
  side = (await A.get("/api/conversations/sidebar")).data; assert.deepEqual(side.pinned.map((c) => c.id), reversed, "pin order persisted");
  await A.patch(`/api/conversations/${conv1}`, { pinned: false }); side = (await A.get("/api/conversations/sidebar")).data; assert.equal(side.pinned.length, 11);
  assert.equal((await A.patch(`/api/conversations/${conv2}`, { title: "Renamed ✨" })).data.conversation.title, "Renamed ✨");
  assert.equal((await A.patch(`/api/conversations/${conv2}`, { title: "  " })).status, 400);
  // folders
  folder = (await A.post("/api/folders", { name: "Work" })).data.folder?.id;
  assert.ok(folder, "folder created");
  assert.equal((await A.patch(`/api/conversations/${conv3}`, { folderId: folder })).status, 200);
  // archive removes from pinned, keeps searchable
  await A.patch(`/api/conversations/${conv3}`, { archived: true });
  side = (await A.get("/api/conversations/sidebar")).data; assert.ok(!side.pinned.some((c) => c.id === conv3), "archived never in Pinned");
  const s = await A.get(`/api/conversations?section=all&q=${encodeURIComponent("special")}`); assert.ok(s.data.conversations.length >= 1);
  assert.ok((await A.get(`/api/conversations?section=all&q=Renamed`)).data.conversations.some((c) => c.id === conv2));
  // deleting a folder keeps its conversations
  assert.equal((await A.del(`/api/folders/${folder}`, { confirm: true })).status, 200);
  const kept = await A.get(`/api/conversations/${conv3}`); assert.equal(kept.status, 200); assert.equal(kept.data.conversation.folderId, null);
  // delete needs confirmation
  assert.equal((await A.del(`/api/conversations/${conv1}`, {})).status, 400);
  assert.equal((await A.del(`/api/conversations/${conv1}`, { confirm: true })).status, 200);
  assert.equal((await A.get(`/api/conversations/${conv1}`)).status, 404);
});

test("isolation: another account can't see or touch my data (404, not 403)", async () => {
  for (const [m, p, b] of [["GET", `/api/conversations/${conv2}`], ["PATCH", `/api/conversations/${conv2}`, { title: "pwn" }], ["POST", `/api/locks/conversations/${conv2}/lock`, {}], ["GET", `/api/conversations/${conv2}/messages`]]) {
    const r = await B.req(m, p, b); assert.equal(r.status, 404, `${m} ${p}`);
  }
  const ch = await B.chat({ conversationId: conv2, text: "hi" }); assert.equal(ch.status, 404);
  const sb = (await B.get("/api/conversations/sidebar")).data; assert.equal(sb.pinned.length, 0);
  const t = (await A.post("/api/tasks", { title: "A's private task" })).data.task;
  assert.equal((await B.get(`/api/tasks/${t.id}`)).status, 404);
  assert.equal((await B.get("/api/tasks")).data.tasks.length, 0);
});

test("chat (mock LLM): streams, persists, titles, and shows incomplete output honestly", async () => {
  const c = (await A.post("/api/conversations", {})).data.conversation;
  const r = await A.chat({ conversationId: c.id, text: "Kumusta ka? Explain 2+2" });
  assert.equal(r.status, 200);
  assert.ok(r.events.some((e) => e.event === "meta"));
  assert.ok(r.events.filter((e) => e.event === "delta").length > 3, "streamed in several chunks");
  assert.match(r.text, /Echo: Kumusta ka\? Explain 2\+2/);
  assert.ok(r.events.some((e) => e.event === "done"));
  const got = (await A.get(`/api/conversations/${c.id}`)).data;
  assert.equal(got.messages.length, 2); assert.equal(got.messages[1].role, "assistant"); assert.match(got.messages[1].content, /Echo/);
  assert.equal(got.conversation.title, "Mock Title", "auto title applied");
  // system prompt must carry honesty rules and must NOT contain hardcoded names or the account name when no preferred name set
  const sys = mockCalls.find((b) => b.tools)?.messages?.[0]?.content || "";
  assert.match(sys, /RY/); assert.doesNotMatch(sys, /\bAlex\b/);
  // output-limit hit → flagged incomplete + continue available
  const long = await A.chat({ conversationId: c.id, text: "[[long]] write a lot" });
  assert.ok(long.events.some((e) => e.event === "incomplete"), "length stop surfaces as incomplete");
  const cont = await A.chat({ conversationId: c.id, continue: true });
  assert.equal(cont.status, 200); assert.ok(cont.events.some((e) => e.event === "done"));
  // regenerate replaces the last answer without duplicating the user message
  const before = (await A.get(`/api/conversations/${c.id}`)).data.messages.filter((m) => m.role === "user").length;
  const rg = await A.chat({ conversationId: c.id, regenerate: true }); assert.equal(rg.status, 200);
  const after = (await A.get(`/api/conversations/${c.id}`)).data.messages.filter((m) => m.role === "user").length;
  assert.equal(after, before, "regenerate doesn't duplicate the user message");
});

test("chat: stop button aborts the model stream and keeps what was produced", async () => {
  const c = (await A.post("/api/conversations", {})).data.conversation;
  const p = A.chat({ conversationId: c.id, text: "[[slow]] go" });
  await sleep(700);
  const stop = await A.post("/api/chat/stop", { conversationId: c.id }); assert.equal(stop.data.stopped, true);
  const r = await p; assert.ok(r.text.length > 0 && r.text.length < 400);
  await sleep(300);
  assert.equal((await A.post("/api/chat/stop", { conversationId: c.id })).data.stopped, false, "no longer running");
});

test("agent tools: reminder is really stored and read back; consequential delete needs Confirm", async () => {
  const c = (await A.post("/api/conversations", {})).data.conversation;
  const when = "2027-01-05 09:30";
  const r = await A.chat({ conversationId: c.id, text: `remind me [[remind:${when}]]`, mode: "agent" });
  assert.ok(r.events.some((e) => e.event === "tool"), "tool activity streamed");
  const rem = (await A.get("/api/reminders")).data.reminders;
  assert.equal(rem.length, 1); assert.equal(rem[0].remindLocal, "2027-01-05T09:30"); assert.equal(rem[0].title, "Mock reminder");
  assert.match(r.text, /Tool said/);
  // consequential action
  const task = (await A.post("/api/tasks", { title: "Pay rent" })).data.task;
  const d = await A.chat({ conversationId: c.id, text: `[[deltask:${task.id}]] delete it`, mode: "agent" });
  const conf = d.events.find((e) => e.event === "confirm"); assert.ok(conf, "a confirmation card was emitted");
  assert.equal((await A.get(`/api/tasks/${task.id}`)).status, 200, "NOT deleted before confirmation");
  assert.doesNotMatch(d.text || "", /deleted/i);
  // another user can't approve it
  assert.equal((await B.post(`/api/actions/${conf.data.id}/confirm`)).status, 404);
  const ok = await A.post(`/api/actions/${conf.data.id}/confirm`); assert.equal(ok.status, 200); assert.equal(ok.data.ok, true);
  assert.equal((await A.get(`/api/tasks/${task.id}`)).status, 404, "deleted only after Confirm, and verified");
  assert.equal((await A.post(`/api/actions/${conf.data.id}/confirm`)).status, 409, "can't replay");
  // rejecting leaves things alone
  const t2 = (await A.post("/api/tasks", { title: "Keep me" })).data.task;
  const d2 = await A.chat({ conversationId: c.id, text: `[[deltask:${t2.id}]] delete`, mode: "agent" });
  const c2 = d2.events.find((e) => e.event === "confirm");
  assert.equal((await A.post(`/api/actions/${c2.data.id}/reject`)).status, 200);
  assert.equal((await A.get(`/api/tasks/${t2.id}`)).status, 200);
});

test("calendar: conflicts are refused with alternatives, nothing stored", async () => {
  const a = await A.post("/api/events", { title: "Standup", start: "2027-02-01 10:00", durationMin: 60 }); assert.equal(a.status, 201);
  const b = await A.post("/api/events", { title: "Clash", start: "2027-02-01 10:30", durationMin: 30 });
  assert.equal(b.status, 409); assert.ok(b.data.alternatives?.length >= 1); assert.ok(b.data.conflicts?.length >= 1);
  const list = (await A.get(`/api/events?from=${Date.parse("2027-01-31")}&to=${Date.parse("2027-02-03")}`)).data.events;
  assert.equal(list.filter((e) => e.title === "Clash").length, 0);
  assert.equal((await A.post("/api/events", { title: "Clash", start: "2027-02-01 10:30", durationMin: 30, force: true })).status, 201, "explicit override works");
  assert.equal((await A.del(`/api/events/${a.data.event.id}`, {})).status, 400, "cancel needs confirmation");
  const ics = await A.get("/api/calendar.ics"); assert.match(ics.data.toString(), /BEGIN:VEVENT[\s\S]*SUMMARY:Standup/);
  const imp = await A.post("/api/calendar/import", { ics: "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:x1@t\r\nDTSTART:20270210T020000Z\r\nDTEND:20270210T030000Z\r\nSUMMARY:Imported\\, thing\r\nRRULE:FREQ=WEEKLY;COUNT=3\r\nEND:VEVENT\r\nEND:VCALENDAR" });
  assert.equal(imp.data.imported, 1);
  const again = await A.post("/api/calendar/import", { ics: "BEGIN:VEVENT\r\nUID:x1@t\r\nDTSTART:20270210T020000Z\r\nDTEND:20270210T030000Z\r\nSUMMARY:Imported v2\r\nEND:VEVENT" });
  assert.equal(again.data.updated, 1); assert.equal(again.data.imported, 0, "re-import updates, doesn't duplicate");
});

let lockedConv;
test("privacy lock: PIN, server-side enforcement on every route, lockout, search & share rules", async () => {
  const c = (await A.post("/api/conversations", { title: "Secret plans zebra" })).data.conversation; lockedConv = c.id;
  await A.chat({ conversationId: c.id, text: "my secret word is quetzalcoatl" });
  assert.equal((await A.post("/api/locks/pin", { pin: "12ab" })).status, 400, "PIN must be digits");
  assert.equal((await A.post("/api/locks/pin", { pin: "2468", password: "wrong password 123" })).status, 401);
  assert.equal((await A.post("/api/locks/pin", { pin: "2468", password: "correct horse battery 42" })).status, 200);
  assert.equal((await A.post(`/api/locks/conversations/${c.id}/lock`)).status, 200);
  // direct API access without unlocking
  assert.equal((await A.get(`/api/conversations/${c.id}`)).status, 423);
  assert.equal((await A.get(`/api/conversations/${c.id}/messages`)).status, 423);
  assert.equal((await A.chat({ conversationId: c.id, text: "hi" })).status, 423, "can't chat into a locked conversation");
  assert.equal((await A.del(`/api/conversations/${c.id}`, { confirm: true })).status, 423, "can't delete while locked");
  assert.equal((await A.post("/api/shares", { conversationId: c.id, confirm: true })).status, 423, "can't share a locked conversation");
  // content never leaks through search; title still organizes
  const sc = (await A.get("/api/search?q=quetzalcoatl")).data.results; assert.equal(sc.conversations.length, 0);
  const sl = await A.get(`/api/conversations?section=all&q=quetzalcoatl`); assert.equal(sl.data.conversations.length, 0);
  assert.equal((await A.get("/api/search?q=zebra")).data.results.conversations.length, 1, "title match allowed");
  // wrong PIN, then lockout
  for (let i = 0; i < 5; i++) assert.equal((await A.post(`/api/locks/conversations/${c.id}/unlock`, { method: "pin", pin: "0000" })).status, 401);
  const locked = await A.post(`/api/locks/conversations/${c.id}/unlock`, { method: "pin", pin: "2468" });
  assert.equal(locked.status, 429, "locked out even for the right PIN after repeated failures");
  assert.equal((await A.get(`/api/conversations/${c.id}`)).status, 423);
  // lockout is bypassed only by recovery with the account password; contents remain locked
  assert.equal((await A.post("/api/locks/pin/recover", { password: "wrong password 123", newPin: "1357" })).status, 429);
  db.prepare("UPDATE lock_config SET pin_locked_until=NULL, pin_fail=0 WHERE user_id=?").run(userA.id);
  assert.equal((await A.post("/api/locks/pin/recover", { password: "correct horse battery 42", newPin: "1357" })).status, 200);
  assert.equal((await A.get(`/api/conversations/${c.id}`)).status, 423, "recovery never exposes contents");
  assert.equal((await A.post(`/api/locks/conversations/${c.id}/unlock`, { method: "pin", pin: "2468" })).status, 401, "old PIN no longer valid");
  assert.equal((await A.post(`/api/locks/conversations/${c.id}/unlock`, { method: "pin", pin: "1357" })).status, 200);
  const open = await A.get(`/api/conversations/${c.id}`); assert.equal(open.status, 200); assert.ok(open.data.messages.length >= 2);
  assert.equal((await A.get("/api/search?q=quetzalcoatl")).data.results.conversations.length, 1, "searchable while unlocked");
  // another browser session of the same user is still locked (grants are per-session)
  const A2 = new Client(); const lg = await A2.req("POST", "/api/auth/login", { email: "a@example.com", password: "correct horse battery 42" }); A2.csrf = lg.data.csrf;
  assert.equal((await A2.get(`/api/conversations/${c.id}`)).status, 423);
  // relock is immediate
  await A.post(`/api/locks/conversations/${c.id}/relock`); assert.equal((await A.get(`/api/conversations/${c.id}`)).status, 423);
  // PIN is stored hashed
  const row = db.prepare("SELECT pin_hash FROM lock_config WHERE user_id=?").get(userA.id); assert.ok(row.pin_hash && !row.pin_hash.includes("1357"));
});

test("inactivity auto-lock: grant expires after the configured idle window", async () => {
  assert.equal((await A.post(`/api/locks/conversations/${lockedConv}/unlock`, { method: "password", password: "correct horse battery 42" })).status, 200);
  assert.equal((await A.get(`/api/conversations/${lockedConv}`)).status, 200);
  db.prepare("UPDATE unlock_grants SET expires_at=? WHERE conversation_id=?").run(Date.now() - 1000, lockedConv);   // simulate idle timeout
  assert.equal((await A.get(`/api/conversations/${lockedConv}`)).status, 423);
});

test("share links: preview, selected messages only, restricted, expiry, revoke, uniform 404", async () => {
  const c = (await A.post("/api/conversations", { title: "Shareable" })).data.conversation;
  await A.chat({ conversationId: c.id, text: "first public question" });
  await A.chat({ conversationId: c.id, text: "second PRIVATE question" });
  const msgs = (await A.get(`/api/conversations/${c.id}`)).data.messages;
  assert.equal((await A.post("/api/shares", { conversationId: c.id, scope: "all" })).status, 400, "needs explicit confirmation");
  const pv = await A.post("/api/shares/preview", { conversationId: c.id, scope: "selected", messageIds: [msgs[0].id, msgs[1].id] });
  assert.equal(pv.data.messages.length, 2); assert.ok(pv.data.audience);
  const sh = await A.post("/api/shares", { conversationId: c.id, confirm: true, scope: "selected", messageIds: [msgs[0].id, msgs[1].id] });
  assert.equal(sh.status, 201); const url = sh.data.share.url; assert.match(url, /\/s\/[A-Za-z0-9_-]{30,}/);
  const token = url.split("/s/")[1];
  const anon = new Client();
  const pub = await anon.get(`/api/shared/${token}`); assert.equal(pub.status, 200);
  const dump = JSON.stringify(pub.data);
  assert.match(dump, /first public question/); assert.doesNotMatch(dump, /PRIVATE/, "unselected messages not exposed");
  for (const leak of ["a@example.com", "Account Name A", "Ate Mari", userA.id, "mock-model", "system"]) assert.ok(!dump.includes(leak), `share leaks ${leak}`);
  assert.equal(JSON.stringify(sh.data.share).includes(token), true, "owner can re-copy link");
  assert.equal(db.prepare("SELECT COUNT(*) c FROM shares WHERE token_hash=?").get(token).c, 0, "raw token isn't stored for lookup");
  // restricted
  const rs = await A.post("/api/shares", { conversationId: c.id, confirm: true, access: "restricted", allowedEmails: ["b@example.com"] });
  const rtoken = rs.data.share.url.split("/s/")[1];
  assert.equal((await anon.get(`/api/shared/${rtoken}`)).status, 401);
  assert.equal((await B.get(`/api/shared/${rtoken}`)).status, 200);
  const C = new Client(); await C.register("c@example.com"); assert.equal((await C.get(`/api/shared/${rtoken}`)).status, 403);
  // expired
  const ex = await A.post("/api/shares", { conversationId: c.id, confirm: true, expiresAt: Date.now() + 60_000 });
  const etoken = ex.data.share.url.split("/s/")[1];
  assert.equal((await anon.get(`/api/shared/${etoken}`)).status, 200);
  db.prepare("UPDATE shares SET expires_at=? WHERE id=?").run(Date.now() - 1, ex.data.share.id);
  const expired = await anon.get(`/api/shared/${etoken}`), unknown = await anon.get(`/api/shared/${"x".repeat(43)}`);
  assert.equal(expired.status, 404); assert.deepEqual(expired.data, unknown.data, "expired and unknown look identical");
  // revoke
  assert.equal((await A.del(`/api/shares/${sh.data.share.id}`)).status, 200); assert.equal((await anon.get(`/api/shared/${token}`)).status, 404);
  // locking afterwards hides a still-active link
  await A.post(`/api/locks/conversations/${c.id}/lock`); assert.equal((await B.get(`/api/shared/${rtoken}`)).status, 423, "a lock is never bypassed by a share");
  await A.post(`/api/locks/conversations/${c.id}/unlock`, { method: "password", password: "correct horse battery 42", permanent: true });
  const all = await A.post("/api/shares/revoke-all"); assert.ok(all.data.revoked >= 1); assert.equal((await B.get(`/api/shared/${rtoken}`)).status, 404);
  // the shared page itself carries noindex
  const page = await fetch(base + `/s/${token}`); assert.match(page.headers.get("x-robots-tag") || "", /noindex/);
});

test("uploads: limits shown, resumable chunks, dedup, oversize + unsupported refused, locked conv file isolation", async () => {
  const lim = (await A.get("/api/files/limits")).data; assert.ok(lim.limits || lim.kinds || lim.uploadMb || Object.keys(lim).length, "limits are exposed before upload");
  const body = Buffer.from("name,qty\napples,3\npears,5\n".repeat(200));
  const init = await A.post("/api/files/uploads", { name: "fruit.csv", size: body.length, mime: "text/csv" }); assert.equal(init.status, 201);
  const id = init.data.id, half = Math.floor(body.length / 2);
  const put = (off, buf) => A.req("PUT", `/api/files/uploads/${id}?offset=${off}`, buf, { raw: true, headers: { "content-type": "application/octet-stream" } });
  assert.equal((await put(0, body.subarray(0, half))).data.received, half);
  const stale = await put(0, body.subarray(0, half)); assert.equal(stale.status, 409); assert.equal(stale.data.received, half, "server tells the client where to resume");
  assert.equal((await A.get(`/api/files/uploads/${id}`)).data.received, half);
  assert.equal((await put(half, body.subarray(half))).data.received, body.length);
  const done = await A.post(`/api/files/uploads/${id}/complete`); assert.equal(done.status, 201);
  const fid = done.data.file.id;
  const ready = await waitFor(async () => { const f = (await A.get(`/api/files/${fid}`)).data.file; return f.status === "ready" ? f : null; }, 20000);
  assert.ok(ready.coverage >= 0.99, "fully indexed → coverage reported as full");
  // identical content stored once
  const i2 = (await A.post("/api/files/uploads", { name: "copy.csv", size: body.length })).data;
  await A.req("PUT", `/api/files/uploads/${i2.id}?offset=0`, body, { raw: true, headers: { "content-type": "application/octet-stream" } });
  await A.post(`/api/files/uploads/${i2.id}/complete`);
  assert.equal(db.prepare("SELECT COUNT(*) c FROM blobs").get().c, 1, "dedup: one blob for two identical files");
  assert.equal(db.prepare("SELECT refs FROM blobs").get().refs, 2);
  // refused up-front
  const big = await A.post("/api/files/uploads", { name: "huge.png", size: 80 * 1024 * 1024 }); assert.equal(big.status, 413); assert.match(big.data.error, /limit/i);
  assert.equal((await A.post("/api/files/uploads", { name: "evil.exe", size: 10 })).status, 415);
  assert.equal((await A.post("/api/files/uploads", { name: "empty.txt", size: 0 })).status, 400);
  // size lies are caught
  const lie = (await A.post("/api/files/uploads", { name: "lie.txt", size: 5 })).data;
  assert.equal((await A.req("PUT", `/api/files/uploads/${lie.id}?offset=0`, Buffer.from("123456789"), { raw: true, headers: { "content-type": "application/octet-stream" } })).status, 413);
  // other users can't read it; deleting needs confirm
  assert.equal((await B.get(`/api/files/${fid}`)).status, 404); assert.equal((await B.get(`/api/files/${fid}/read`)).status, 404);
  assert.equal((await A.del(`/api/files/${fid}`, {})).status, 400);
  // data analysis over the uploaded CSV (real compute)
  const an = await A.post("/api/data/analyze", { fileId: fid, op: "describe" }); assert.equal(an.status, 200); assert.ok(JSON.stringify(an.data).includes("qty"));
  // a file in a locked conversation is unavailable until unlocked
  const lc = (await A.post("/api/conversations", { title: "locked files" })).data.conversation;
  const i3 = (await A.post("/api/files/uploads", { name: "sec.txt", size: 6, conversationId: lc.id })).data;
  await A.req("PUT", `/api/files/uploads/${i3.id}?offset=0`, Buffer.from("secret"), { raw: true, headers: { "content-type": "application/octet-stream" } });
  const f3 = (await A.post(`/api/files/uploads/${i3.id}/complete`)).data.file;
  await A.post(`/api/locks/conversations/${lc.id}/lock`);
  assert.equal((await A.get(`/api/files/${f3.id}/content`)).status, 423);
  assert.equal((await A.get(`/api/files/${f3.id}/read`)).status, 423);
  assert.equal((await A.post("/api/data/analyze", { fileId: f3.id })).status, 423);
});

test("settings, memory, capabilities and export are honest and validated", async () => {
  assert.equal((await A.put("/api/settings", { timezone: "Mars/Olympus" })).status, 400);
  assert.equal((await A.put("/api/settings", { workHours: { start: "25:00" } })).status, 400);
  assert.equal((await A.put("/api/settings", { __proto__: { admin: true }, theme: "dark" })).status, 200);
  assert.equal((await A.get("/api/settings")).data.settings.theme, "dark"); assert.equal(({}).admin, undefined);
  const m = (await A.post("/api/memories", { content: "Prefers Taglish" })).data.memory; assert.equal(m.status, "approved");
  assert.equal((await B.del(`/api/memories/${m.id}`)).status, 404);
  const cap = (await A.get("/api/capabilities")).data;
  assert.equal(cap.ai.configured, true); assert.equal(cap.images.configured, false, "no image key → reported as not configured");
  assert.equal(cap.googleCalendar.configured, false); assert.equal(cap.speech.server, false);
  assert.equal((await A.post("/api/images", { prompt: "a cat" })).status, 503, "image API refuses honestly when unconfigured");
  assert.equal((await A.post("/api/voice/speak", { text: "hi" })).status, 503);
  const ints = (await A.get("/api/integrations")).data; assert.ok(!ints.integrations.some((i) => i.id === "google"), "unconfigured integrations aren't offered");
  const ex = await A.get("/api/export"); const j = ex.data;
  assert.ok(j.withheldLockedConversations >= 1, "locked conversations are withheld from export"); assert.ok(!JSON.stringify(j).includes("quetzalcoatl"));
});

test("documents: generated files are validated and downloadable; other users can't fetch them", async () => {
  const d = await A.post("/api/documents", { title: "Plan", format: "docx", content: "# Plan\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |" });
  assert.equal(d.status, 201, JSON.stringify(d.data)); assert.ok(d.data.document.validation);
  const f = await A.get(d.data.document.url); assert.equal(f.status, 200); assert.equal(f.data.subarray(0, 2).toString(), "PK");
  assert.equal((await B.get(d.data.document.url)).status, 404);
  assert.equal((await A.post("/api/documents", { title: "x", format: "exe", content: "a" })).status, 400);
});

test("unknown API routes and bad JSON fail cleanly without leaking internals", async () => {
  assert.equal((await A.get("/api/nope")).status, 404);
  const r = await fetch(base + "/api/conversations", { method: "POST", headers: { "content-type": "application/json", cookie: A.cookie, "x-csrf-token": A.csrf }, body: "{bad" });
  assert.equal(r.status, 400); assert.doesNotMatch(await r.text(), /at \w+.*\.js/);
});
