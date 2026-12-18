// Voice input/output. Uses the server's speech service when one is configured; otherwise the browser's own
// SpeechRecognition / speechSynthesis where available. Where neither exists we say so instead of faking it.
import { h, icon, toast } from "./util.js";
import { api, state, errMsg } from "./api.js";

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const serverSpeech = () => !!state.caps?.speech?.server;
let active = null, audioEl = null;
const lang = () => { const l = state.settings?.language; return !l || l === "auto" ? navigator.language || "en-US" : l; };

export async function toggleDictation(ta, btn, onChange) {
  if (active) { active.stop(); return; }
  const setOn = (on) => { btn.setAttribute("aria-pressed", on); btn.classList.toggle("primary", on); btn.setAttribute("aria-label", on ? "Stop dictation" : "Dictate with your voice"); };
  const insert = (t) => { if (!t) return; ta.value = (ta.value && !/\s$/.test(ta.value) ? ta.value + " " : ta.value) + t; ta.dispatchEvent(new Event("input")); onChange?.(); };
  if (serverSpeech() && navigator.mediaDevices?.getUserMedia && window.MediaRecorder) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), rec = new MediaRecorder(stream), chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop()); setOn(false); active = null;
        if (!chunks.length) return; btn.disabled = true; toast("Transcribing…");
        try { const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" }); const r = await api("POST", "/voice/transcribe", blob, { raw: true, headers: { "content-type": blob.type } }); insert(r.text); if (!r.text) toast("I didn't catch any speech."); }
        catch (e) { toast(errMsg(e), { error: true }); } finally { btn.disabled = false; }
      };
      rec.start(); setOn(true); active = { stop: () => rec.stop() }; toast("Listening… tap the mic again to stop.");
    } catch { toast("Microphone access was blocked. Allow it in your browser's site settings.", { error: true }); }
    return;
  }
  if (!SR) return toast("Voice input isn't available: this browser has no speech recognition and the server has no speech service configured.", { error: true });
  const r = new SR(); r.lang = lang(); r.interimResults = false; r.continuous = true;
  r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) insert(e.results[i][0].transcript.trim()); };
  r.onerror = (e) => { toast(e.error === "not-allowed" ? "Microphone access was blocked. Allow it in your browser's site settings." : e.error === "no-speech" ? "I didn't hear anything." : "Voice input stopped (" + e.error + ").", { error: e.error !== "no-speech" }); };
  r.onend = () => { setOn(false); active = null; };
  try { r.start(); setOn(true); active = { stop: () => r.stop() }; toast("Listening… tap the mic again to stop."); } catch { toast("Couldn't start voice input.", { error: true }); }
}

const plain = (md) => md.replace(/```[\s\S]*?```/g, " (code omitted) ").replace(/`([^`]*)`/g, "$1").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#*_>~|]/g, "").replace(/\$\$?[^$]+\$\$?/g, " formula ").replace(/\n+/g, ". ");
export function stopSpeaking() { speechSynthesis?.cancel(); if (audioEl) { audioEl.pause(); audioEl = null; } }
export async function speak(text, btn) {
  if (btn?.dataset.speaking) { stopSpeaking(); delete btn.dataset.speaking; return; }
  stopSpeaking(); const clean = plain(text).slice(0, 4000); if (!clean.trim()) return;
  const mark = (on) => { if (!btn) return; on ? (btn.dataset.speaking = "1") : delete btn.dataset.speaking; btn.setAttribute("aria-pressed", !!on); btn.classList.toggle("primary", !!on); };
  if (serverSpeech()) {
    try { mark(true); const r = await api("POST", "/voice/speak", { text: clean, voice: state.settings?.voice?.serverVoice }); const blob = await r.blob(); audioEl = new Audio(URL.createObjectURL(blob)); audioEl.onended = () => mark(false); audioEl.onerror = () => mark(false); await audioEl.play(); }
    catch (e) { mark(false); toast(errMsg(e), { error: true }); }
    return;
  }
  if (!window.speechSynthesis) return toast("Read-aloud isn't available in this browser and no speech service is configured on the server.", { error: true });
  const u = new SpeechSynthesisUtterance(clean); u.lang = lang(); u.rate = state.settings?.voice?.rate || 1;
  const want = state.settings?.voice?.browserVoice; const v = speechSynthesis.getVoices().find((x) => x.name === want) || speechSynthesis.getVoices().find((x) => x.lang?.toLowerCase().startsWith(u.lang.slice(0, 2).toLowerCase())); if (v) u.voice = v;
  u.onend = u.onerror = () => mark(false); mark(true); speechSynthesis.speak(u);
}
export const browserVoices = () => (window.speechSynthesis ? speechSynthesis.getVoices() : []);
