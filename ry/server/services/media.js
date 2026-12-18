// Audio / video understanding: speech-to-text through the configured speech provider, ffmpeg to extract audio and frames.
// Nothing here pretends: if ffmpeg or a speech service is missing, callers get an honest "not analyzed" note.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, spawnSync } from "node:child_process";
import { config, speechConfigured } from "../config.js";

let ff;
export const haveFfmpeg = () => (ff ??= (() => { try { return spawnSync("ffmpeg", ["-version"], { timeout: 5000 }).status === 0; } catch { return false; } })());
export const speechAvailable = () => speechConfigured();

function run(cmd, args, timeoutMs = 300_000) {
  return new Promise((res, rej) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "ignore", "pipe"], env: { PATH: process.env.PATH } }); let err = "";
    p.stderr.on("data", (d) => { if (err.length < 4000) err += d; });
    const t = setTimeout(() => { p.kill("SIGKILL"); rej(new Error(`${cmd} timed out`)); }, timeoutMs);
    p.on("exit", (c) => { clearTimeout(t); c === 0 ? res() : rej(new Error(`${cmd} failed: ${err.slice(-200)}`)); }); p.on("error", rej);
  });
}

export async function transcribeBuffer(buf, filename, { language, signal } = {}) {
  const base = (config.speech.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
  const fd = new FormData();
  fd.set("model", config.speech.sttModel); fd.set("response_format", "json");
  if (language && language !== "auto") fd.set("language", language);
  fd.set("file", new Blob([buf]), filename);
  const res = await fetch(`${base}/audio/transcriptions`, { method: "POST", headers: { authorization: `Bearer ${config.speech.apiKey}` }, body: fd, signal });
  if (!res.ok) throw Object.assign(new Error(res.status === 401 ? "Speech service rejected the server's key." : `Speech service error (${res.status}).`), { transient: res.status >= 500 || res.status === 429 });
  return (await res.json()).text || "";
}

// Long audio/video: ffmpeg → 16 kHz mono mp3, split into 10-minute segments (each well under provider upload limits).
export async function transcribeFile(blobPath, file) {
  const stat = fs.statSync(blobPath);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ry-media-"));
  try {
    let parts = [];
    if (haveFfmpeg()) {
      await run("ffmpeg", ["-v", "error", "-y", "-i", blobPath, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "48k", "-f", "segment", "-segment_time", "600", path.join(tmp, "seg%04d.mp3")]);
      parts = fs.readdirSync(tmp).filter((f) => f.endsWith(".mp3")).sort().map((f) => path.join(tmp, f));
      if (!parts.length) return { chunks: [], coverage: 0, note: file.kind === "video" ? "This video has no audio track to transcribe." : "No audio could be decoded from this file." };
    } else if (file.kind === "audio" && stat.size <= 24 * 1024 * 1024) parts = [blobPath];
    else return { chunks: [], coverage: 0, note: "ffmpeg isn't installed on this server, so this larger/video file couldn't be transcribed. Nothing from it was analyzed." };

    const chunks = []; let done = 0;
    for (let i = 0; i < parts.length; i++) {
      const text = await transcribeBuffer(fs.readFileSync(parts[i]), path.basename(parts[i]));
      done++;
      const start = i * 10, label = `${String(start).padStart(2, "0")}:00–${String(start + 10).padStart(2, "0")}:00`;
      if (text.trim()) chunks.push({ locator: `transcript ${label}`, text: text.trim() });
    }
    const meta = {};
    if (file.kind === "video" && haveFfmpeg()) meta.frames = await extractFrames(blobPath, file.id);
    return { chunks, coverage: done / parts.length, note: `Transcribed speech only${file.kind === "video" ? " (plus a few still frames the assistant can look at)" : ""}; non-speech sound isn't described.`, meta };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// Up to 6 evenly spaced still frames for video, stored beside the file (derived data, deleted with it).
export async function extractFrames(blobPath, fileId, count = 6) {
  const out = path.join(config.dataDir, "derived", fileId);
  fs.mkdirSync(out, { recursive: true });
  const dur = await new Promise((res) => { const p = spawn("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", blobPath], { stdio: ["ignore", "pipe", "ignore"] }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => res(parseFloat(o) || 0)); p.on("error", () => res(0)); });
  if (!dur) return 0;
  let n = 0;
  for (let i = 0; i < count; i++) {
    const t = (dur * (i + 0.5)) / count;
    try { await run("ffmpeg", ["-v", "error", "-y", "-ss", String(t), "-i", blobPath, "-frames:v", "1", "-vf", "scale='min(1024,iw)':-2", path.join(out, `frame-${i}.jpg`)], 60_000); n++; } catch {}
  }
  return n;
}
