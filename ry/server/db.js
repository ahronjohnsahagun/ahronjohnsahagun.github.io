// SQLite persistence. WAL mode, foreign keys, FTS5 for conversation + file search.
import Database from "better-sqlite3";
import crypto from "node:crypto";
import { config } from "./config.js";

export const db = new Database(process.env.RY_DB_FILE || config.dbFile);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");

export const uid = () => crypto.randomUUID();
export const now = () => Date.now();

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user',
  totp_secret TEXT, totp_enabled INTEGER NOT NULL DEFAULT 0,
  birth_year INTEGER, disabled INTEGER NOT NULL DEFAULT 0,
  failed_logins INTEGER NOT NULL DEFAULT 0, locked_until INTEGER,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL, ip TEXT, ua TEXT, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  pending_2fa INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  preferred_name TEXT, gender TEXT, gender_text TEXT, onboarding_done INTEGER NOT NULL DEFAULT 0,
  avatar_sha TEXT, avatar_ver INTEGER NOT NULL DEFAULT 0, avatar_crop TEXT, avatar_meta TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS lock_config (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  pin_hash TEXT, pin_fail INTEGER NOT NULL DEFAULT 0, pin_locked_until INTEGER,
  auto_lock_min INTEGER NOT NULL DEFAULT 10, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS unlock_grants (    -- server-side proof that this session verified for this conversation
  token_hash TEXT NOT NULL, conversation_id TEXT NOT NULL, user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL, last_used INTEGER NOT NULL, PRIMARY KEY (token_hash, conversation_id)
);
CREATE TABLE IF NOT EXISTS webauthn_credentials (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key BLOB NOT NULL, counter INTEGER NOT NULL DEFAULT 0, transports TEXT, label TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS webauthn_challenges (
  user_id TEXT NOT NULL, purpose TEXT NOT NULL, challenge TEXT NOT NULL, conversation_id TEXT, expires_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, purpose)
);
CREATE TABLE IF NOT EXISTS shares (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE, token_enc TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'all', message_ids TEXT,            -- scope: all | selected
  include_files INTEGER NOT NULL DEFAULT 0, file_ids TEXT,
  access TEXT NOT NULL DEFAULT 'anyone', allowed_emails TEXT,     -- access: anyone | restricted
  expires_at INTEGER, revoked INTEGER NOT NULL DEFAULT 0, views INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shares_conv ON shares(conversation_id);
CREATE TABLE IF NOT EXISTS settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, json TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS folders (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New chat', archived INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 0,
  pin_order INTEGER NOT NULL DEFAULT 0, folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
  locked INTEGER NOT NULL DEFAULT 0, last_message_at INTEGER,
  summary TEXT NOT NULL DEFAULT '', summary_upto INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_conv_user ON conversations(user_id, archived, updated_at DESC);
CREATE TABLE IF NOT EXISTS messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL, role TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',        -- plain text of the turn
  blocks TEXT,                              -- JSON: tool calls/results needed to replay the turn faithfully
  attachments TEXT,                         -- JSON array of file ids
  model TEXT, usage TEXT, error TEXT, incomplete INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages(conversation_id, seq);
CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(content, conversation_id UNINDEXED, user_id UNINDEXED, msg_seq UNINDEXED, tokenize='unicode61 remove_diacritics 2');
CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'general',
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | approved
  source_conversation TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'todo', -- todo | doing | done
  priority INTEGER NOT NULL DEFAULT 2,      -- 1 urgent .. 4 low
  due_at INTEGER, category TEXT NOT NULL DEFAULT '', parent_id TEXT REFERENCES tasks(id) ON DELETE CASCADE,
  recurrence TEXT,                          -- JSON {freq:'daily'|'weekly'|'monthly', interval, byday?:[0-6], until?}
  estimate_min INTEGER, completed_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks(user_id, status, due_at);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '',
  start_at INTEGER NOT NULL, end_at INTEGER NOT NULL, all_day INTEGER NOT NULL DEFAULT 0, tz TEXT,
  recurrence TEXT, kind TEXT NOT NULL DEFAULT 'event',  -- event | block (time-block)
  source TEXT NOT NULL DEFAULT 'local', external_id TEXT, cancelled INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_user ON events(user_id, start_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_events_ext ON events(user_id, source, external_id) WHERE external_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', remind_at INTEGER NOT NULL,
  recurrence TEXT, status TEXT NOT NULL DEFAULT 'pending', -- pending | fired | dismissed | cancelled
  task_id TEXT, event_id TEXT, fired_count INTEGER NOT NULL DEFAULT 0, last_fired_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rem_due ON reminders(status, remind_at);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', data TEXT,
  read INTEGER NOT NULL DEFAULT 0, delivered TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, read, created_at DESC);
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE, keys TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS blobs (            -- content-addressed storage, one copy per unique content
  sha256 TEXT PRIMARY KEY, path TEXT NOT NULL, size INTEGER NOT NULL, refs INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id TEXT, name TEXT NOT NULL, mime TEXT, size INTEGER NOT NULL, kind TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',     -- queued | processing | ready | failed | needs_password | unsupported
  note TEXT, meta TEXT, coverage REAL,       -- coverage = fraction of the file's content actually read (0..1), null if n/a
  chunk_count INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_files_user ON files(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS file_chunks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL, path TEXT NOT NULL DEFAULT '',    -- path inside an archive, or '' for the file itself
  ord INTEGER NOT NULL, locator TEXT,                       -- e.g. "page 3", "sheet Sales", "slide 4", "lines 120-180"
  text TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chunks_file ON file_chunks(file_id, path, ord);
CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(text, content='file_chunks', content_rowid='id', tokenize='unicode61 remove_diacritics 2');
CREATE TRIGGER IF NOT EXISTS chunks_ai AFTER INSERT ON file_chunks BEGIN INSERT INTO chunks_fts(rowid, text) VALUES (new.id, new.text); END;
CREATE TRIGGER IF NOT EXISTS chunks_ad AFTER DELETE ON file_chunks BEGIN INSERT INTO chunks_fts(chunks_fts, rowid, text) VALUES ('delete', old.id, old.text); END;
CREATE TABLE IF NOT EXISTS archive_entries (
  file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE, path TEXT NOT NULL, size INTEGER NOT NULL,
  is_dir INTEGER NOT NULL DEFAULT 0, ext TEXT, analyzable INTEGER NOT NULL DEFAULT 0, note TEXT,
  PRIMARY KEY (file_id, path)
);
CREATE TABLE IF NOT EXISTS upload_sessions (    -- resumable uploads
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, mime TEXT, size INTEGER NOT NULL, received INTEGER NOT NULL DEFAULT 0,
  tmp_path TEXT NOT NULL, conversation_id TEXT, file_id TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, ref_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',      -- queued | running | done | failed
  attempts INTEGER NOT NULL DEFAULT 0, error TEXT, extra TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status, created_at);
CREATE TABLE IF NOT EXISTS images (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL, params TEXT, provider TEXT, model TEXT, op TEXT NOT NULL DEFAULT 'generate',
  parent_id TEXT, path TEXT, mime TEXT, status TEXT NOT NULL DEFAULT 'pending', error TEXT, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_images_user ON images(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS focus_sessions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id TEXT, kind TEXT NOT NULL DEFAULT 'focus', planned_sec INTEGER NOT NULL, actual_sec INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'running', started_at INTEGER NOT NULL, ended_at INTEGER
);
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, format TEXT NOT NULL, path TEXT NOT NULL, size INTEGER NOT NULL,
  validation TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                      -- code | whiteboard | analysis
  title TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id, kind, updated_at DESC);
CREATE TABLE IF NOT EXISTS integrations (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, tokens_enc TEXT NOT NULL, scope TEXT, meta TEXT, created_at INTEGER NOT NULL,
  UNIQUE(user_id, provider)
);
CREATE TABLE IF NOT EXISTS pending_actions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id TEXT, tool TEXT NOT NULL, args TEXT NOT NULL, summary TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending | confirmed | rejected | failed
  result TEXT, created_at INTEGER NOT NULL, resolved_at INTEGER
);
CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id TEXT, goal TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'running', -- running | done | stopped | failed
  steps TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, ended_at INTEGER
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, action TEXT NOT NULL, detail TEXT, ip TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, kind TEXT NOT NULL, tokens_in INTEGER DEFAULT 0, tokens_out INTEGER DEFAULT 0, created_at INTEGER NOT NULL
);
`);

export function audit(userId, action, detail = "", ip = "") {
  try { db.prepare("INSERT INTO audit_log (user_id, action, detail, ip, created_at) VALUES (?,?,?,?,?)").run(userId || null, action, String(detail).slice(0, 500), ip, now()); } catch {}
}

// ---- settings helpers -------------------------------------------------------
export const DEFAULT_SETTINGS = {
  language: "auto", tone: "balanced", responseLength: "adaptive", timezone: "Asia/Manila",
  workHours: { start: "09:00", end: "18:00", days: [1, 2, 3, 4, 5] }, breakMinutes: 10, minGapMinutes: 10,
  memoryEnabled: true, quality: "high", voice: { browserVoice: "", serverVoice: "", rate: 1, autoSpeak: false },
  notifications: { inApp: true, push: true, email: false, morningBriefing: false, briefingTime: "07:30", maxPerHour: 6, followUps: true },
  focus: { focusMin: 25, breakMin: 5, longBreakMin: 15, cycles: 4 },
  theme: "light", model: "", confirmConsequential: true,
};
export function getSettings(userId) {
  const row = db.prepare("SELECT json FROM settings WHERE user_id = ?").get(userId);
  let saved = {};
  try { saved = row ? JSON.parse(row.json) : {}; } catch {}
  return deepMerge(structuredClone(DEFAULT_SETTINGS), saved);
}
export function saveSettings(userId, patch) {
  const cur = getSettings(userId);
  const next = deepMerge(cur, patch);
  db.prepare("INSERT INTO settings (user_id, json) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET json = excluded.json").run(userId, JSON.stringify(next));
  return next;
}
function deepMerge(a, b) {
  for (const [k, v] of Object.entries(b || {})) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    if (v && typeof v === "object" && !Array.isArray(v) && a[k] && typeof a[k] === "object" && !Array.isArray(a[k])) deepMerge(a[k], v);
    else a[k] = v;
  }
  return a;
}
