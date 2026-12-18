// LLM provider abstraction. One internal message format (Anthropic-style content blocks),
// two adapters: Anthropic Messages API, and any OpenAI-compatible Chat Completions endpoint
// (OpenAI, OpenRouter, Groq, Together, Ollama, Gemini's OpenAI-compat endpoint, ...).
//
// Internal blocks:
//   {type:'text', text}
//   {type:'image', mime, data /*base64*/}
//   {type:'tool_use', id, name, input}
//   {type:'tool_result', tool_use_id, content /*string*/, is_error?}
//
// stream() yields: {type:'text', text} | {type:'tool_use', id, name, input} | {type:'usage', input, output} | {type:'stop', reason}
import { config, llmModel } from "../config.js";

export class ProviderError extends Error {
  constructor(message, { status, retryable = false, kind = "provider" } = {}) { super(message); this.status = status; this.retryable = retryable; this.kind = kind; }
}

function friendlyHttpError(status, bodyText) {
  let detail = "";
  try { const j = JSON.parse(bodyText); detail = j.error?.message || j.message || ""; } catch { detail = String(bodyText).slice(0, 200); }
  if (status === 401 || status === 403) return new ProviderError("The AI provider rejected the server's credentials. The administrator needs to check LLM_API_KEY.", { status, kind: "auth" });
  if (status === 404) return new ProviderError(`The AI provider could not find the configured model or endpoint. ${detail}`.trim(), { status, kind: "config" });
  if (status === 429) return new ProviderError("The AI provider's rate limit or quota has been reached. Please try again shortly.", { status, retryable: true, kind: "rate_limit" });
  if (status === 413 || /context|too long|maximum/i.test(detail) && status === 400) return new ProviderError(`This request is too large for the model. ${detail}`.trim(), { status, kind: "too_large" });
  if (status >= 500) return new ProviderError("The AI provider is temporarily unavailable.", { status, retryable: true, kind: "unavailable" });
  return new ProviderError(`The AI provider returned an error (${status}). ${detail}`.trim(), { status });
}

async function* sse(res, signal) {
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.search(/\r?\n\r?\n/)) >= 0) {
        const raw = buf.slice(0, i); buf = buf.slice(i).replace(/^\r?\n\r?\n/, "");
        let event = "message", data = [];
        for (const line of raw.split(/\r?\n/)) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
        }
        if (data.length) yield { event, data: data.join("\n") };
      }
    }
  } finally { try { reader.releaseLock(); } catch {} if (signal?.aborted) try { await res.body.cancel(); } catch {} }
}

async function post(url, headers, body, signal) {
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal });
      if (res.ok) return res;
      const err = friendlyHttpError(res.status, await res.text().catch(() => ""));
      if (!err.retryable || attempt === 2) throw err;
      lastErr = err;
    } catch (e) {
      if (e.name === "AbortError" || e instanceof ProviderError && !e.retryable) throw e;
      lastErr = e instanceof ProviderError ? e : new ProviderError("Could not reach the AI provider. Check the server's network connection.", { retryable: true, kind: "network" });
      if (attempt === 2) throw lastErr;
    }
    await new Promise((r) => setTimeout(r, 600 * 2 ** attempt));
  }
  throw lastErr;
}

// ---- Anthropic ----------------------------------------------------------------
function toAnthropicContent(content) {
  if (typeof content === "string") return content;
  return content.map((b) => {
    if (b.type === "image") return { type: "image", source: { type: "base64", media_type: b.mime, data: b.data } };
    if (b.type === "tool_result") return { type: "tool_result", tool_use_id: b.tool_use_id, content: b.content, ...(b.is_error ? { is_error: true } : {}) };
    return b;
  });
}
async function* anthropicStream({ system, messages, tools, model, maxTokens, signal }) {
  const base = (config.llm.baseUrl || "https://api.anthropic.com").replace(/\/$/, "");
  const body = { model, max_tokens: maxTokens, stream: true, system, messages: messages.map((m) => ({ role: m.role, content: toAnthropicContent(m.content) })) };
  if (tools?.length) body.tools = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters }));
  const res = await post(`${base}/v1/messages`, { "x-api-key": config.llm.apiKey, "anthropic-version": "2023-06-01" }, body, signal);
  const blocks = {};
  let inTok = 0, outTok = 0, stop = "end";
  for await (const { event, data } of sse(res, signal)) {
    let j; try { j = JSON.parse(data); } catch { continue; }
    if (event === "message_start") inTok = j.message?.usage?.input_tokens || 0;
    else if (event === "content_block_start") blocks[j.index] = { type: j.content_block.type, id: j.content_block.id, name: j.content_block.name, json: "" };
    else if (event === "content_block_delta") {
      if (j.delta.type === "text_delta") yield { type: "text", text: j.delta.text };
      else if (j.delta.type === "input_json_delta" && blocks[j.index]) blocks[j.index].json += j.delta.partial_json;
    } else if (event === "content_block_stop") {
      const b = blocks[j.index];
      if (b?.type === "tool_use") { let input = {}; try { input = b.json ? JSON.parse(b.json) : {}; } catch {} yield { type: "tool_use", id: b.id, name: b.name, input }; }
    } else if (event === "message_delta") {
      outTok = j.usage?.output_tokens ?? outTok;
      if (j.delta?.stop_reason) stop = j.delta.stop_reason === "tool_use" ? "tool_use" : j.delta.stop_reason === "max_tokens" ? "length" : "end";
    } else if (event === "error") throw new ProviderError(j.error?.message || "The AI provider reported an error.", { retryable: j.error?.type === "overloaded_error" });
  }
  yield { type: "usage", input: inTok, output: outTok };
  yield { type: "stop", reason: stop };
}

// ---- OpenAI-compatible ---------------------------------------------------------
function toOpenAIMessages(system, messages) {
  const out = [{ role: "system", content: system }];
  for (const m of messages) {
    if (typeof m.content === "string") { out.push({ role: m.role, content: m.content }); continue; }
    if (m.role === "assistant") {
      const text = m.content.filter((b) => b.type === "text").map((b) => b.text).join("");
      const calls = m.content.filter((b) => b.type === "tool_use").map((b) => ({ id: b.id, type: "function", function: { name: b.name, arguments: JSON.stringify(b.input || {}) } }));
      out.push({ role: "assistant", content: text || null, ...(calls.length ? { tool_calls: calls } : {}) });
    } else {
      for (const b of m.content.filter((b) => b.type === "tool_result")) out.push({ role: "tool", tool_call_id: b.tool_use_id, content: b.content });
      const parts = m.content.filter((b) => b.type === "text" || b.type === "image").map((b) => b.type === "text" ? { type: "text", text: b.text } : { type: "image_url", image_url: { url: `data:${b.mime};base64,${b.data}` } });
      if (parts.length) out.push({ role: "user", content: parts.length === 1 && parts[0].type === "text" ? parts[0].text : parts });
    }
  }
  return out;
}
async function* openaiStream({ system, messages, tools, model, maxTokens, signal }) {
  const base = (config.llm.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
  const official = /api\.openai\.com/.test(base);
  const body = { model, stream: true, stream_options: { include_usage: true }, messages: toOpenAIMessages(system, messages) };
  body[official ? "max_completion_tokens" : "max_tokens"] = maxTokens;
  if (tools?.length) body.tools = tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } }));
  const headers = config.llm.apiKey ? { authorization: `Bearer ${config.llm.apiKey}` } : {};
  const res = await post(`${base}/chat/completions`, headers, body, signal);
  const calls = {};
  let inTok = 0, outTok = 0, stop = "end";
  for await (const { data } of sse(res, signal)) {
    if (data === "[DONE]") break;
    let j; try { j = JSON.parse(data); } catch { continue; }
    if (j.error) throw new ProviderError(j.error.message || "The AI provider reported an error.");
    if (j.usage) { inTok = j.usage.prompt_tokens || inTok; outTok = j.usage.completion_tokens || outTok; }
    const ch = j.choices?.[0]; if (!ch) continue;
    if (ch.delta?.content) yield { type: "text", text: ch.delta.content };
    for (const tc of ch.delta?.tool_calls || []) {
      const c = (calls[tc.index] ||= { id: "", name: "", args: "" });
      if (tc.id) c.id = tc.id; if (tc.function?.name) c.name += tc.function.name; if (tc.function?.arguments) c.args += tc.function.arguments;
    }
    if (ch.finish_reason) stop = ch.finish_reason === "tool_calls" ? "tool_use" : ch.finish_reason === "length" ? "length" : "end";
  }
  for (const c of Object.values(calls)) { let input = {}; try { input = c.args ? JSON.parse(c.args) : {}; } catch {} yield { type: "tool_use", id: c.id || `call_${Math.random().toString(36).slice(2)}`, name: c.name, input }; }
  if (Object.keys(calls).length) stop = "tool_use";
  yield { type: "usage", input: inTok, output: outTok };
  yield { type: "stop", reason: stop };
}

// ---- public API -----------------------------------------------------------------
export function llmStatus() {
  const model = llmModel();
  const ok = !!model && (!!config.llm.apiKey || (config.llm.provider === "openai" && !!config.llm.baseUrl));
  return { configured: ok, provider: config.llm.provider, model, models: config.llm.models.length ? config.llm.models : model ? [model] : [] };
}

export async function* streamChat(opts) {
  const model = opts.model || llmModel();
  if (!llmStatus().configured) throw new ProviderError("The AI model isn't configured yet. The administrator must set LLM_PROVIDER, LLM_MODEL and LLM_API_KEY.", { kind: "config" });
  const args = { ...opts, model, maxTokens: opts.maxTokens || config.llm.maxOutputTokens };
  yield* (config.llm.provider === "anthropic" ? anthropicStream(args) : openaiStream(args));
}

// Non-streaming helper for titles, summaries and memory extraction.
export async function complete({ system, prompt, model, maxTokens = 600, signal }) {
  let text = "";
  for await (const ev of streamChat({ system, messages: [{ role: "user", content: prompt }], model: model || config.llm.fastModel || llmModel(), maxTokens, signal })) if (ev.type === "text") text += ev.text;
  return text.trim();
}

export function estimateTokens(s) { return Math.ceil(String(s || "").length / 3.6); }
export function estimateMessageTokens(m) {
  if (typeof m.content === "string") return estimateTokens(m.content) + 4;
  let n = 4;
  for (const b of m.content) n += b.type === "image" ? 1200 : estimateTokens(b.text || b.content || JSON.stringify(b.input || {}));
  return n;
}
