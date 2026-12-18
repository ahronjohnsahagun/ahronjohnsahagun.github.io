// Conversations: list/search/paginate, rename, pin (ordered, unlimited), folders, archive, delete, messages.
import { Router } from "express";
import { db, uid, now } from "../db.js";
import { requireAuth } from "../auth.js";
import { getConversation, isReadable, wrap, HttpError } from "../access.js";
import { clampStr, asInt, isId } from "../security.js";
import { deleteConversationFiles } from "../services/storage.js";

export const conversationsRouter = Router();
export const foldersRouter = Router();
conversationsRouter.use(requireAuth);
foldersRouter.use(requireAuth);

const row = (c, shareSet) => ({
  id: c.id, title: c.title, pinned: !!c.pinned, pinOrder: c.pin_order, folderId: c.folder_id, locked: !!c.locked,
  archived: !!c.archived, updatedAt: c.last_message_at || c.updated_at, createdAt: c.created_at, shared: shareSet ? shareSet.has(c.id) : undefined,
});
const activeShareIds = (userId) => new Set(db.prepare("SELECT DISTINCT conversation_id id FROM shares WHERE user_id = ? AND revoked = 0 AND (expires_at IS NULL OR expires_at > ?)").all(userId, now()).map((r) => r.id));

// Sidebar in one call: pinned (all, ordered), folders (with counts), recent (first page), archived count.
conversationsRouter.get("/sidebar", (req, res) => {
  const u = req.user.id, shares = activeShareIds(u);
  const pinned = db.prepare("SELECT * FROM conversations WHERE user_id=? AND pinned=1 AND archived=0 ORDER BY pin_order ASC, updated_at DESC").all(u).map((c) => row(c, shares));
  const folders = db.prepare(`SELECT f.id, f.name, f.sort, (SELECT COUNT(*) FROM conversations c WHERE c.folder_id=f.id AND c.archived=0) AS count FROM folders f WHERE f.user_id=? ORDER BY f.sort, f.created_at`).all(u);
  const limit = 40;
  const recent = db.prepare("SELECT * FROM conversations WHERE user_id=? AND archived=0 AND pinned=0 AND folder_id IS NULL ORDER BY COALESCE(last_message_at, updated_at) DESC, id LIMIT ?").all(u, limit + 1);
  const archivedCount = db.prepare("SELECT COUNT(*) c FROM conversations WHERE user_id=? AND archived=1").get(u).c;
  res.json({ pinned, folders, recent: recent.slice(0, limit).map((c) => row(c, shares)), recentHasMore: recent.length > limit, archivedCount });
});

// Paginated listing for a section, with optional search.  section: recent | pinned | archived | folder | all
conversationsRouter.get("/", (req, res) => {
  const u = req.user.id, section = String(req.query.section || "recent");
  const limit = asInt(req.query.limit, 40, 1, 100), q = clampStr(req.query.q, 200).trim();
  const before = asInt(req.query.before, Number.MAX_SAFE_INTEGER);
  const where = ["c.user_id = @u"], p = { u, before, limit: limit + 1 };
  if (section === "pinned") where.push("c.pinned = 1 AND c.archived = 0");
  else if (section === "archived") where.push("c.archived = 1");
  else if (section === "folder") { if (!isId(req.query.folderId)) throw new HttpError(400, "folderId required"); where.push("c.folder_id = @f AND c.archived = 0"); p.f = req.query.folderId; }
  else if (section === "recent") where.push("c.archived = 0 AND c.pinned = 0 AND c.folder_id IS NULL");
  // section === "all": every section incl. archived (used by search)
  where.push("COALESCE(c.last_message_at, c.updated_at) < @before");
  let sql;
  if (q) {
    // Title match OR message-content match. Locked conversations are matched by title only unless unlocked in this session.
    const fts = q.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean).map((t) => `"${t}"*`).join(" ");
    p.like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    p.fts = fts || '""';
    sql = `SELECT DISTINCT c.* FROM conversations c WHERE ${where.join(" AND ")} AND (
      c.title LIKE @like ESCAPE '\\' OR c.id IN (SELECT conversation_id FROM messages_fts WHERE messages_fts MATCH @fts AND user_id = @u)
    ) ORDER BY COALESCE(c.last_message_at, c.updated_at) DESC LIMIT @limit`;
  } else sql = `SELECT c.* FROM conversations c WHERE ${where.join(" AND ")} ORDER BY ${section === "pinned" ? "c.pin_order ASC" : "COALESCE(c.last_message_at, c.updated_at) DESC"} LIMIT @limit`;
  let rows = db.prepare(sql).all(p);
  if (q) {
    // Drop content-only hits for locked conversations that this session hasn't unlocked (title hits stay).
    const like = q.toLowerCase();
    rows = rows.filter((c) => !c.locked || isReadable(req, c) || c.title.toLowerCase().includes(like));
  }
  const shares = activeShareIds(u);
  res.json({ conversations: rows.slice(0, limit).map((c) => row(c, shares)), hasMore: rows.length > limit });
});

conversationsRouter.post("/", (req, res) => {
  const id = uid(), t = now();
  const title = clampStr(req.body?.title, 200).trim() || "New chat";
  const folderId = isId(req.body?.folderId) && db.prepare("SELECT 1 FROM folders WHERE id=? AND user_id=?").get(req.body.folderId, req.user.id) ? req.body.folderId : null;
  db.prepare("INSERT INTO conversations (id, user_id, title, folder_id, created_at, updated_at) VALUES (?,?,?,?,?,?)").run(id, req.user.id, title, folderId, t, t);
  res.status(201).json({ conversation: row(db.prepare("SELECT * FROM conversations WHERE id=?").get(id)) });
});

// Pin order (drag and drop). Ids not owned or not pinned are ignored; unlisted pinned items keep their relative order after the listed ones.
conversationsRouter.put("/pins/order", (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter(isId) : [];
  const pinned = db.prepare("SELECT id FROM conversations WHERE user_id=? AND pinned=1 AND archived=0 ORDER BY pin_order").all(req.user.id).map((r) => r.id);
  const set = new Set(pinned), ordered = [...new Set(ids)].filter((i) => set.has(i));
  const rest = pinned.filter((i) => !ordered.includes(i));
  const up = db.prepare("UPDATE conversations SET pin_order=? WHERE id=? AND user_id=?");
  db.transaction(() => [...ordered, ...rest].forEach((id, i) => up.run(i, id, req.user.id)))();
  res.json({ ok: true });
});

const MSG_LIMIT_DEFAULT = 50;
function messageView(m) {
  const blocks = m.blocks ? JSON.parse(m.blocks) : null;
  return {
    id: m.id, seq: m.seq, role: m.role, content: m.content, createdAt: m.created_at, model: m.model || undefined,
    attachments: m.attachments ? JSON.parse(m.attachments) : [], incomplete: !!m.incomplete, error: m.error || undefined,
    // Tool activity is shown to the owner as compact chips; raw payloads stay server-side.
    tools: blocks?.tools?.map((t) => ({ name: t.name, summary: t.summary, ok: t.ok, pending: t.pending })) || undefined,
    confirm: blocks?.confirm?.map((c) => ({ ...c, status: db.prepare("SELECT status FROM pending_actions WHERE id=?").get(c.id)?.status || "expired" })) || undefined, artifacts: blocks?.artifacts || undefined,
  };
}
export { messageView };

conversationsRouter.get("/:id", wrap((req, res) => {
  const c = getConversation(req, req.params.id, { allowLocked: true });
  if (c.locked && !isReadable(req, c)) return res.status(423).json({ error: "This conversation is locked. Verify to open it.", locked: true, conversation: row(c) });
  if (c.locked) getConversation(req, c.id); // refresh sliding window
  const limit = asInt(req.query.limit, MSG_LIMIT_DEFAULT, 1, 200);
  const msgs = db.prepare("SELECT * FROM messages WHERE conversation_id=? ORDER BY seq DESC LIMIT ?").all(c.id, limit + 1);
  res.json({ conversation: row(c), messages: msgs.slice(0, limit).reverse().map(messageView), hasMore: msgs.length > limit });
}));

// Older messages on demand (infinite scroll upward); the browser never needs the whole history.
conversationsRouter.get("/:id/messages", wrap((req, res) => {
  const c = getConversation(req, req.params.id);
  const before = asInt(req.query.before, Number.MAX_SAFE_INTEGER), limit = asInt(req.query.limit, MSG_LIMIT_DEFAULT, 1, 200);
  const msgs = db.prepare("SELECT * FROM messages WHERE conversation_id=? AND seq < ? ORDER BY seq DESC LIMIT ?").all(c.id, before, limit + 1);
  res.json({ messages: msgs.slice(0, limit).reverse().map(messageView), hasMore: msgs.length > limit });
}));

conversationsRouter.patch("/:id", wrap((req, res) => {
  const c = getConversation(req, req.params.id, { allowLocked: true });  // organizing (rename/pin/move/archive) doesn't reveal content
  const b = req.body || {}, sets = [], vals = [];
  if ("title" in b) { const t = clampStr(b.title, 200).trim(); if (!t) throw new HttpError(400, "Title can't be empty."); sets.push("title=?"); vals.push(t); }
  if ("folderId" in b) {
    if (b.folderId !== null && !(isId(b.folderId) && db.prepare("SELECT 1 FROM folders WHERE id=? AND user_id=?").get(b.folderId, req.user.id))) throw new HttpError(400, "Folder not found.");
    sets.push("folder_id=?"); vals.push(b.folderId);
  }
  if ("archived" in b) {
    sets.push("archived=?"); vals.push(b.archived ? 1 : 0);
    if (b.archived) { sets.push("pinned=0"); } // archived conversations never appear in Pinned
  }
  if ("pinned" in b && !(b.archived)) {
    if (b.pinned && c.archived && !("archived" in b)) throw new HttpError(400, "Restore this conversation from the archive before pinning it.");
    sets.push("pinned=?"); vals.push(b.pinned ? 1 : 0);
    if (b.pinned) { const max = db.prepare("SELECT COALESCE(MAX(pin_order), -1) m FROM conversations WHERE user_id=? AND pinned=1").get(req.user.id).m; sets.push("pin_order=?"); vals.push(max + 1); }
  }
  if (!sets.length) throw new HttpError(400, "Nothing to change.");
  db.prepare(`UPDATE conversations SET ${sets.join(", ")}, updated_at=? WHERE id=? AND user_id=?`).run(...vals, now(), c.id, req.user.id);
  res.json({ conversation: row(db.prepare("SELECT * FROM conversations WHERE id=?").get(c.id), activeShareIds(req.user.id)) });
}));

// Permanent deletion. Requires explicit confirmation and (for locked conversations) an unlocked session.
conversationsRouter.delete("/:id", wrap((req, res) => {
  if (req.body?.confirm !== true) throw new HttpError(400, "Deletion must be confirmed.");
  const c = getConversation(req, req.params.id);   // locked => 423 unless verified
  deleteConversationFiles(req.user.id, c.id);
  db.prepare("DELETE FROM messages_fts WHERE conversation_id = ?").run(c.id);
  db.prepare("DELETE FROM conversations WHERE id=? AND user_id=?").run(c.id, req.user.id);   // messages + shares cascade
  res.json({ ok: true });
}));

// ---- folders -----------------------------------------------------------------------
foldersRouter.get("/", (req, res) => res.json({ folders: db.prepare(`SELECT f.id, f.name, f.sort, (SELECT COUNT(*) FROM conversations c WHERE c.folder_id=f.id AND c.archived=0) AS count FROM folders f WHERE f.user_id=? ORDER BY f.sort, f.created_at`).all(req.user.id) }));
foldersRouter.post("/", (req, res) => {
  const name = clampStr(req.body?.name, 80).replace(/[<>]/g, "").trim();
  if (!name) return res.status(400).json({ error: "Give the folder a name." });
  if (db.prepare("SELECT 1 FROM folders WHERE user_id=? AND lower(name)=lower(?)").get(req.user.id, name)) return res.status(409).json({ error: "You already have a folder with that name." });
  const id = uid(), sort = db.prepare("SELECT COALESCE(MAX(sort),-1)+1 s FROM folders WHERE user_id=?").get(req.user.id).s;
  db.prepare("INSERT INTO folders (id, user_id, name, sort, created_at) VALUES (?,?,?,?,?)").run(id, req.user.id, name, sort, now());
  res.status(201).json({ folder: { id, name, sort, count: 0 } });
});
foldersRouter.patch("/:id", (req, res) => {
  const name = clampStr(req.body?.name, 80).replace(/[<>]/g, "").trim();
  if (!name) return res.status(400).json({ error: "Give the folder a name." });
  if (db.prepare("SELECT 1 FROM folders WHERE user_id=? AND lower(name)=lower(?) AND id != ?").get(req.user.id, name, req.params.id)) return res.status(409).json({ error: "You already have a folder with that name." });
  const r = db.prepare("UPDATE folders SET name=? WHERE id=? AND user_id=?").run(name, req.params.id, req.user.id);
  r.changes ? res.json({ ok: true }) : res.status(404).json({ error: "Folder not found." });
});
// Deleting a folder never deletes conversations: they return to Recent (folder_id -> NULL via FK).
foldersRouter.delete("/:id", (req, res) => {
  const owned = db.prepare("SELECT 1 FROM folders WHERE id=? AND user_id=?").get(req.params.id, req.user.id);
  if (!owned) return res.status(404).json({ error: "Folder not found." });
  db.transaction(() => {
    db.prepare("UPDATE conversations SET folder_id=NULL WHERE folder_id=? AND user_id=?").run(req.params.id, req.user.id);
    db.prepare("DELETE FROM folders WHERE id=? AND user_id=?").run(req.params.id, req.user.id);
  })();
  res.json({ ok: true });
});
