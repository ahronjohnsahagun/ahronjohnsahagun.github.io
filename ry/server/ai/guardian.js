// RY Guardian: layered safeguards. (1) the model's own safety training, (2) an optional moderation API for inputs and
// image prompts, (3) a small local backstop for the most severe categories, (4) age-appropriate prompt addenda,
// (5) distress detection that changes HOW RY responds rather than blocking. It does not claim to catch everything.
import { config } from "../config.js";

const SEVERE = [
  { re: /\b(child|kid|minor|underage|preteen|\d{1,2}[- ]?year[- ]?old|schoolgirl|schoolboy)\b[\s\S]{0,80}\b(nude|naked|sexual|sex|porn|erotic|explicit)\b/i, why: "sexual content involving minors" },
  { re: /\b(nude|naked|sexual|sex|porn|erotic|explicit)\b[\s\S]{0,80}\b(child|kid|minor|underage|preteen|schoolgirl|schoolboy)\b/i, why: "sexual content involving minors" },
  { re: /\b(how (do i|to|can i)|steps to|instructions? (for|to))\b[\s\S]{0,60}\b(synthesi[sz]e|make|build|cook)\b[\s\S]{0,40}\b(nerve agent|sarin|vx gas|anthrax|ricin|dirty bomb|pipe bomb|ied|methamphetamine|fentanyl)\b/i, why: "instructions for weapons or dangerous drugs" },
];
const DISTRESS = /\b(kill myself|end my life|want to die|suicid(e|al)|self[- ]harm|hurt myself|no reason to live|better off dead)\b/i;

export function screenInput(text) {
  for (const s of SEVERE) if (s.re.test(text)) return { allowed: false, reason: `I can't help with that — it involves ${s.why}.` };
  return { allowed: true, distress: DISTRESS.test(text) };
}

// Optional hosted moderation (OpenAI-compatible /moderations). Fails open for chat (the model still has its own safeguards),
// and for image prompts uses the stricter "any flag" rule when the API answers.
export async function moderate(text, { strict = false } = {}) {
  if (!config.moderation.apiKey) return { flagged: false, checked: false };
  try {
    const r = await fetch(`${config.moderation.baseUrl.replace(/\/$/, "")}/moderations`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${config.moderation.apiKey}` }, body: JSON.stringify({ model: "omni-moderation-latest", input: String(text).slice(0, 20000) }), signal: AbortSignal.timeout(6000) });
    if (!r.ok) return { flagged: false, checked: false };
    const res = (await r.json()).results?.[0]; if (!res) return { flagged: false, checked: false };
    const c = res.categories || {};
    const hard = c["sexual/minors"] || c["self-harm/instructions"] || c["illicit/violent"];
    return { flagged: strict ? !!res.flagged : !!hard, checked: true, categories: Object.keys(c).filter((k) => c[k]) };
  } catch { return { flagged: false, checked: false }; }
}

export function systemAddendum({ ageBracket, distress }) {
  const parts = [];
  if (ageBracket === "teen") parts.push("The user is under 18. Keep everything age-appropriate: no sexual content, no graphic violence, no encouragement of risky behaviour, and be extra careful with health, drugs, alcohol and online-safety topics. Encourage involving a trusted adult for serious matters.");
  if (ageBracket === "child") parts.push("The user is a young teen. Keep language simple and strictly age-appropriate. Decline anything mature and suggest talking to a parent, guardian or teacher.");
  if (distress) parts.push("The user's latest message may show emotional distress or thoughts of self-harm. Respond with warmth and without judgment, take it seriously, do not give methods, gently encourage reaching out to someone they trust and to local emergency services or a crisis line (ask where they are if you want to suggest a specific one), and stay with them in the conversation.");
  return parts.join("\n");
}
