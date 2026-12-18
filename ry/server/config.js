// Central configuration. Everything comes from environment variables; nothing secret is ever sent to the browser.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, "..");

// Minimal .env loader (no dependency). Real environment variables win.
function loadDotEnv() {
  const f = path.join(ROOT, ".env");
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i);
    if (!m || line.trim().startsWith("#")) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}
loadDotEnv();

const env = (k, d = "") => (process.env[k] === undefined || process.env[k] === "" ? d : process.env[k]);
const int = (k, d) => { const n = parseInt(env(k, ""), 10); return Number.isFinite(n) ? n : d; };
const bool = (k, d) => { const v = env(k, ""); return v === "" ? d : /^(1|true|yes|on)$/i.test(v); };

const isProd = env("NODE_ENV") === "production";
const dataDir = path.resolve(env("DATA_DIR", path.join(ROOT, "data")));
fs.mkdirSync(dataDir, { recursive: true });

// APP_SECRET encrypts stored third-party tokens. In production it must be set explicitly,
// otherwise tokens would become unreadable after a restart.
let appSecret = env("APP_SECRET");
if (!appSecret) {
  if (isProd) throw new Error("APP_SECRET is required in production (generate with: openssl rand -hex 32)");
  const f = path.join(dataDir, ".dev-secret");
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
  appSecret = fs.readFileSync(f, "utf8").trim();
}

export const config = {
  isProd,
  port: int("PORT", 3000),
  publicUrl: env("PUBLIC_URL", ""),
  dataDir,
  uploadDir: path.join(dataDir, "uploads"),
  imageDir: path.join(dataDir, "images"),
  docDir: path.join(dataDir, "documents"),
  tmpDir: path.join(dataDir, "tmp"),
  dbFile: path.join(dataDir, "ry.sqlite"),
  appSecret,
  trustProxy: bool("TRUST_PROXY", isProd),
  allowRegistration: bool("ALLOW_REGISTRATION", true),
  adminEmails: env("ADMIN_EMAILS").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
  sessionDays: int("SESSION_DAYS", 30),

  llm: {
    provider: env("LLM_PROVIDER", "anthropic"), // anthropic | openai (any OpenAI-compatible endpoint)
    apiKey: env("LLM_API_KEY"),
    baseUrl: env("LLM_BASE_URL"),               // optional override
    model: env("LLM_MODEL", ""),
    // Comma separated list shown in the model picker; the first is the default if LLM_MODEL is empty.
    models: env("LLM_MODELS").split(",").map((s) => s.trim()).filter(Boolean),
    maxOutputTokens: int("LLM_MAX_OUTPUT_TOKENS", 4096),
    contextTokens: int("LLM_CONTEXT_TOKENS", 100000), // budget RY manages against (set to your model's real window)
    // Used for summaries / titles / memory extraction when set (cheaper model). Falls back to the main model.
    fastModel: env("LLM_FAST_MODEL"),
  },
  image: {
    provider: env("IMAGE_PROVIDER", ""), // openai | stability | "" (disabled)
    apiKey: env("IMAGE_API_KEY"),
    baseUrl: env("IMAGE_BASE_URL"),
    model: env("IMAGE_MODEL", ""),
    // Stability edit/upscale endpoints use the same key when provider=stability
    stabilityKey: env("STABILITY_API_KEY") || (env("IMAGE_PROVIDER") === "stability" ? env("IMAGE_API_KEY") : ""),
    openaiKey: env("OPENAI_API_KEY") || (env("IMAGE_PROVIDER") === "openai" ? env("IMAGE_API_KEY") : ""),
  },
  speech: {
    provider: env("SPEECH_PROVIDER", ""), // openai | "" (browser speech only)
    apiKey: env("SPEECH_API_KEY") || env("OPENAI_API_KEY"),
    baseUrl: env("SPEECH_BASE_URL"),
    sttModel: env("SPEECH_STT_MODEL", "whisper-1"),
    ttsModel: env("SPEECH_TTS_MODEL", "tts-1"),
    ttsVoices: env("SPEECH_TTS_VOICES", "alloy,nova,shimmer,echo,fable,onyx").split(",").map((s) => s.trim()).filter(Boolean),
  },
  search: {
    provider: env("SEARCH_PROVIDER", ""), // tavily | brave | "" (disabled)
    apiKey: env("SEARCH_API_KEY"),
  },
  moderation: {
    // OpenAI-compatible /moderations endpoint. Optional; a local heuristic backstop always runs.
    apiKey: env("MODERATION_API_KEY"),
    baseUrl: env("MODERATION_BASE_URL", "https://api.openai.com/v1"),
  },
  codeRunner: {
    // Piston-compatible execution API (https://github.com/engineer-man/piston). Never runs code on this server.
    url: env("CODE_RUNNER_URL"),
    apiKey: env("CODE_RUNNER_API_KEY"),
  },
  google: {
    clientId: env("GOOGLE_CLIENT_ID"),
    clientSecret: env("GOOGLE_CLIENT_SECRET"),
  },
  push: {
    publicKey: env("VAPID_PUBLIC_KEY"),
    privateKey: env("VAPID_PRIVATE_KEY"),
    subject: env("VAPID_SUBJECT", "mailto:admin@example.com"),
  },
  smtp: {
    url: env("SMTP_URL"), // e.g. smtps://user:pass@smtp.example.com
    from: env("SMTP_FROM"),
  },
  limits: {
    // Per-kind attachment ceilings (MB). These are configuration, not hard-coded promises: set them to what your
    // host's disk, request timeouts and AI provider can really handle. The UI shows these exact numbers before upload.
    uploadMb: {
      image: int("MAX_IMAGE_MB", 50), document: int("MAX_DOCUMENT_MB", 200), spreadsheet: int("MAX_SPREADSHEET_MB", 200),
      presentation: int("MAX_PRESENTATION_MB", 200), code: int("MAX_CODE_MB", 50), archive: int("MAX_ARCHIVE_UPLOAD_MB", 1024),
      audio: int("MAX_AUDIO_MB", 500), video: int("MAX_VIDEO_MB", 1024),
    },
    userQuotaBytes: int("USER_STORAGE_QUOTA_MB", 5120) * 1024 * 1024,   // per-user storage quota
    maxFilesPerMessage: int("MAX_FILES_PER_MESSAGE", 50),
    maxJsonBytes: int("MAX_JSON_MB", 10) * 1024 * 1024,                    // long chat messages fit here
    uploadChunkBytes: int("UPLOAD_CHUNK_MB", 8) * 1024 * 1024,
    jobConcurrency: int("JOB_CONCURRENCY", 2),
    indexMaxBytesPerFile: int("INDEX_MAX_MB_PER_FILE", 64) * 1024 * 1024,   // text read for indexing from one file
    archiveIndexMaxBytes: int("ARCHIVE_INDEX_MAX_MB", 200) * 1024 * 1024,   // total text indexed from one archive
    archive: {
      maxArchiveBytes: int("ARCHIVE_MAX_MB", 100) * 1024 * 1024,
      maxExtractedBytes: int("ARCHIVE_MAX_EXTRACTED_MB", 500) * 1024 * 1024,
      maxFiles: int("ARCHIVE_MAX_FILES", 5000),
      maxDepth: int("ARCHIVE_MAX_DEPTH", 3),          // nested archive depth
      maxRatio: int("ARCHIVE_MAX_RATIO", 100),        // compression-bomb ratio
      maxPathDepth: 30,
      timeoutMs: int("ARCHIVE_TIMEOUT_SEC", 180) * 1000,
    },
    chatPerMinute: int("RATE_CHAT_PER_MIN", 30),
    apiPerMinute: int("RATE_API_PER_MIN", 300),
    authPerFifteenMin: int("RATE_AUTH_PER_15MIN", 20),
    imagesPerHour: int("RATE_IMAGES_PER_HOUR", 30),
  },
};

export function llmModel() {
  return config.llm.model || config.llm.models[0] || "";
}
export const llmConfigured = () => !!(config.llm.apiKey && llmModel()) || (config.llm.provider === "openai" && !!config.llm.baseUrl && !!llmModel());
export const imageConfigured = () => !!config.image.provider && !!(config.image.apiKey || config.image.stabilityKey || config.image.openaiKey);
export const speechConfigured = () => config.speech.provider === "openai" && !!config.speech.apiKey;
export const searchConfigured = () => !!config.search.provider && !!config.search.apiKey;
export const pushConfigured = () => !!(config.push.publicKey && config.push.privateKey);
export const smtpConfigured = () => !!config.smtp.url;
export const googleConfigured = () => !!(config.google.clientId && config.google.clientSecret);

for (const d of [config.uploadDir, config.imageDir, config.docDir, config.tmpDir]) fs.mkdirSync(d, { recursive: true });
