// The chat engine: persists the turn, builds context, streams the model, runs tools (with confirmation gating for
// consequential actions), records everything, and reports honestly when something was cut short.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { db, uid, now, getSettings } from "../db.js";
import { config, llmModel } from "../config.js";
import { streamChat, complete, estimateTokens, estimateMessageTokens, ProviderError, llmStatus } from "../providers/llm.js";
import { screenInput } from "./guardian.js";
import { availableTools, executeTool, needsConfirmation } from "./tools.js";
import { systemPrompt, buildHistory, retrieveOlder, approvedMemories, attachmentBlocks, LONG_MESSAGE_TOKENS } from "./context.js";
import { hasGrant, lockConfig } from "../access.js";
import { ageBracket } from "../auth.js";
import { chunkLines } from "../services/extract.js";
import { hashFile, adoptBlob } from "../services/storage.js";

export const running = new Map();          // conversationId -> AbortController (so "Stop" works)

const MAX_STEPS = { chat: 8, agent: 20 };
const TOOL_RESULT_CHARS = 14_000;

function indexMessage(m) {
  if (m.content) db.prepare("INSERT INTO messages_fts (content, conversation_id, user_id, msg_seq) VALUES (?,?,?,?)").run(m.content.slice(0, 200_000), m.conversation_id, m.user_id, m.seq);
}
export function insertMessage(row) {
  const id = row.id || uid(), t = now();
  const r = db.prepare("INSERT INTO messages (id, conversation_id, user_id, role, content, blocks, attachments, model, usage, error, incomplete, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(id, row.conversation_id, row.user_id, row.role, row.content || "", row.blocks ? JSON.stringify(row.blocks) : null, row.attachments ? JSON.stringify(row.attachments) : null, row.model || null, row.usage ? JSON.stringify(row.usage) : null, row.error || null, row.incomplete ? 1 : 0, t);
  const seq = Number(r.lastInsertRowid);
  indexMessage({ ...row, seq });
  db.prepare("UPDATE conversations SET updated_at=?, last_message_at=? WHERE id=?").run(t, t, row.conversation_id);
  return { id, seq };
}

async function waitForFiles(ids, ms = 20_000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const pending = db.prepare(`SELECT COUNT(*) c FROM files WHERE id IN (${ids.map(() => "?").join(",")}) AND status IN ('queued','processing')`).get(...ids).c;
    if (!pending) return;
    await new Promise((r) => setTimeout(r, 400));
  }
}

// A message too big to send whole is stored in full, indexed as a file, and RY gets the opening plus tools to read the rest.
async function spillLongMessage(user, convId, text, keepChars) {
  const tmp = path.join(config.tmpDir, `long-${uid()}.txt`); fs.writeFileSync(tmp, text, { mode: 0o600 });
  const sha = await hashFile(tmp), size = Buffer.byteLength(text), id = uid();
  adoptBlob(tmp, sha, size);
  db.prepare("INSERT INTO files (id,user_id,conversation_id,name,mime,size,kind,sha256,status,coverage,created_at) VALUES (?,?,?,?,?,?,?,?, 'ready', 1, ?)").run(id, user.id, convId, `Long message (${text.length.toLocaleString()} characters).txt`, "text/plain", size, "document", sha, now());
  const chunks = chunkLines(text), ins = db.prepare("INSERT INTO file_chunks (file_id,user_id,path,ord,locator,text) VALUES (?,?,?,?,?,?)");
  db.transaction(() => chunks.forEach((c, i) => ins.run(id, user.id, "", i, c.locator, c.text)))();
  db.prepare("UPDATE files SET chunk_count=? WHERE id=?").run(chunks.length, id);
  return { fileId: id, head: text.slice(0, keepChars), chunks: chunks.length };
}

const fitResult = (r) => {
  const s = JSON.stringify({ ok: r.ok, summary: r.summary, data: r.data });
  return s.length > TOOL_RESULT_CHARS ? s.slice(0, TOOL_RESULT_CHARS) + `… [result truncated: ${s.length - TOOL_RESULT_CHARS} more characters. Ask for a narrower query or page through it.]` : s;
};

async function makeTitle(userText, answer) {
  const fallback = userText.replace(/\s+/g, " ").trim().split(" ").slice(0, 6).join(" ").slice(0, 60) || "New chat";
  try {
    const t = await Promise.race([complete({ system: "Write a 2-6 word title for this conversation. Output only the title, no quotes or punctuation at the end. Use the user's language.", prompt: `User: ${userText.slice(0, 600)}\n\nAssistant: ${answer.slice(0, 400)}`, maxTokens: 24 }), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 9000))]);
    return t.replace(/^["'“”]|["'“”.]+$/g, "").slice(0, 80) || fallback;
  } catch { return fallback; }
}

/**
 * @param {object} o
 * @param {object} o.user  @param {object} o.session  @param {object} o.conv
 * @param {string} o.text  @param {string[]} o.fileIds  @param {'chat'|'agent'} o.mode
 * @param {boolean} o.regenerate @param {boolean} o.continueLast @param {string} o.model
 * @param {AbortSignal} o.signal  @param {(event:string,data:object)=>void} o.send
 */
export async function runChat(o) {
  const { user, session, conv, mode = "chat", signal, send } = o;
  const settings = getSettings(user.id), tz = settings.timezone;
  const status = llmStatus();
  let text = String(o.text || ""), fileIds = [...new Set(o.fileIds || [])].slice(0, config.limits.maxFilesPerMessage);

  // ---- regenerate / continue bookkeeping ----
  let continueTarget = null;
  if (o.regenerate) {
    const last = db.prepare("SELECT * FROM messages WHERE conversation_id=? ORDER BY seq DESC LIMIT 1").get(conv.id);
    if (!last || last.role !== "assistant") return send("error", { message: "There's no reply to regenerate." });
    db.prepare("DELETE FROM messages_fts WHERE msg_seq=? AND conversation_id=?").run(last.seq, conv.id);
    db.prepare("DELETE FROM messages WHERE seq=?").run(last.seq);
    const u = db.prepare("SELECT * FROM messages WHERE conversation_id=? AND role='user' ORDER BY seq DESC LIMIT 1").get(conv.id);
    if (!u) return send("error", { message: "Nothing to answer." });
    text = u.content; fileIds = u.attachments ? JSON.parse(u.attachments) : [];
  }
  if (o.continueLast) {
    continueTarget = db.prepare("SELECT * FROM messages WHERE conversation_id=? ORDER BY seq DESC LIMIT 1").get(conv.id);
    if (!continueTarget || continueTarget.role !== "assistant") return send("error", { message: "There's nothing to continue." });
  }

  if (!status.configured) {
    return send("error", { message: "The AI model isn't configured on this server yet. The administrator needs to set LLM_PROVIDER, LLM_MODEL and LLM_API_KEY (see README).", kind: "config" });
  }

  // ---- safety screen ----
  const screen = o.continueLast || o.regenerate ? { allowed: true } : screenInput(text);
  let userMsg = null;
  const files = fileIds.length ? db.prepare(`SELECT * FROM files WHERE user_id=? AND id IN (${fileIds.map(() => "?").join(",")})`).all(user.id, ...fileIds) : [];
  if (fileIds.length !== files.length) return send("error", { message: "One of the attached files wasn't found. Remove it and try again." });

  if (!o.regenerate && !o.continueLast) {
    userMsg = insertMessage({ conversation_id: conv.id, user_id: user.id, role: "user", content: text, attachments: fileIds });
    for (const f of files) if (!f.conversation_id) db.prepare("UPDATE files SET conversation_id=? WHERE id=?").run(conv.id, f.id);
    send("meta", { conversationId: conv.id, userMessageId: userMsg.id });
  } else send("meta", { conversationId: conv.id });

  if (!screen.allowed) {
    const m = insertMessage({ conversation_id: conv.id, user_id: user.id, role: "assistant", content: screen.reason, model: "guardian" });
    send("delta", { text: screen.reason }); return send("done", { messageId: m.id, blocked: true });
  }

  // ---- attachments & long messages ----
  const tools = availableTools({ agent: mode === "agent" });
  const toolsTokens = estimateTokens(JSON.stringify(tools));
  const agent = mode === "agent";
  const memories = approvedMemories(user.id, settings);
  const sys0 = systemPrompt({ user, settings, memories, conv: db.prepare("SELECT * FROM conversations WHERE id=?").get(conv.id), ageBracket: ageBracket(user), distress: screen.distress, agent, tools });
  const budgetGuess = Math.max(4000, config.llm.contextTokens - config.llm.maxOutputTokens - estimateTokens(sys0) - toolsTokens - 500);

  if (files.length) { send("status", { text: "Reading your attachments…" }); await waitForFiles(files.map((f) => f.id)); }
  const fresh = files.length ? db.prepare(`SELECT * FROM files WHERE id IN (${files.map(() => "?").join(",")})`).all(...files.map((f) => f.id)) : [];
  const att = await attachmentBlocks(fresh, budgetGuess);

  let modelText = text, spilled = null;
  if (!o.continueLast && estimateTokens(text) > LONG_MESSAGE_TOKENS(budgetGuess)) {
    spilled = await spillLongMessage(user, conv.id, text, Math.floor(LONG_MESSAGE_TOKENS(budgetGuess) * 3.2 * 0.6));
    modelText = `${spilled.head}\n\n[The user's message was ${text.length.toLocaleString()} characters — too long to include whole. Only the opening is shown above. The complete original text is saved as file_id ${spilled.fileId} (${spilled.chunks} passages): use read_file / search_files to read the rest before answering anything that depends on it, and tell the user if you only read part.]`;
    send("notice", { text: `Your message is very long (${text.length.toLocaleString()} characters), so RY is reading it in sections rather than all at once. Nothing was cut from what you sent.` });
  }
  if (spilled) fileIds.push(spilled.fileId);

  const newUser = o.continueLast
    ? { role: "user", content: [{ type: "text", text: "Continue exactly where you stopped, without repeating anything you already wrote. Keep the same formatting (including any open code block or table)." }] }
    : { role: "user", content: [...att.blocks, { type: "text", text: [modelText, att.text].filter(Boolean).join("\n\n") || "(attachments only)" }] };

  // ---- history ----
  const convRow = db.prepare("SELECT * FROM conversations WHERE id=?").get(conv.id);
  // Exclude the just-inserted user message from "history": it's passed separately as newUser.
  const history = await buildHistory({ conv: convRow, system: sys0, toolsTokens, newUser, onNotice: (t) => send("notice", { text: t }) });
  let msgs = history.messages;
  // The current user turn is passed separately as newUser; drop its stored copy from replayed history (also on regenerate).
  if (userMsg || o.regenerate) { const idx = msgs.length - 1; if (msgs[idx]?.role === "user" && msgs[idx].content === text) msgs = msgs.slice(0, idx); }
  const older = retrieveOlder(convRow, text, history.summaryUpto);
  const system = older ? `${sys0}\n\n${older}` : sys0;
  msgs = [...msgs, newUser];
  send("context", { usedTokens: history.used + estimateTokens(system), budgetTokens: history.budget, summarized: history.summarized, approximate: true });

  // ---- run ----
  const artifacts = [], toolLog = [], confirms = [], apiTurn = [];
  const ctx = {
    userId: user.id, convId: conv.id, settings, tz, signal,
    canAccessConv: (cid) => { const c = db.prepare("SELECT locked FROM conversations WHERE id=? AND user_id=?").get(cid, user.id); return !!c && (!c.locked || hasGrant({ session, user }, cid)); },
    artifact: (a) => { artifacts.push(a); send("artifact", a); },
  };
  let runId = null; const runSteps = [];
  if (agent) { runId = uid(); db.prepare("INSERT INTO agent_runs (id,user_id,conversation_id,goal,created_at) VALUES (?,?,?,?,?)").run(runId, user.id, conv.id, text.slice(0, 500), now()); send("agent", { runId, status: "running" }); }
  const saveRun = (st) => { if (runId) db.prepare("UPDATE agent_runs SET steps=?, status=COALESCE(?,status), ended_at=CASE WHEN ? IS NULL THEN ended_at ELSE ? END WHERE id=?").run(JSON.stringify(runSteps), st, st, now(), runId); };

  const model = (o.model && (config.llm.models.includes(o.model) || o.model === llmModel())) ? o.model : (settings.model && config.llm.models.includes(settings.model) ? settings.model : undefined);
  let finalText = "", visible = "", usageIn = 0, usageOut = 0, stop = "end", error = null, steps = 0;

  try {
    while (true) {
      if (++steps > MAX_STEPS[mode]) { visible += `${visible ? "\n\n" : ""}I stopped after ${MAX_STEPS[mode]} steps to avoid running away. Tell me if you'd like me to keep going.`; send("delta", { text: "\n\nI stopped after " + MAX_STEPS[mode] + " steps. Tell me if you'd like me to keep going." }); stop = "steps"; break; }
      let segment = "", calls = [], reason = "end";
      for await (const ev of streamChat({ system, messages: msgs, tools, model, signal })) {
        if (ev.type === "text") { segment += ev.text; send("delta", { text: ev.text }); }
        else if (ev.type === "tool_use") calls.push(ev);
        else if (ev.type === "usage") { usageIn += ev.input || 0; usageOut += ev.output || 0; }
        else if (ev.type === "stop") reason = ev.reason;
      }
      if (segment) visible += (visible && !visible.endsWith("\n") ? "\n\n" : "") + segment;
      if (!calls.length) { finalText = segment; stop = reason; break; }

      // Record + run tool calls
      const assistantBlocks = [...(segment ? [{ type: "text", text: segment }] : []), ...calls.map((c) => ({ type: "tool_use", id: c.id, name: c.name, input: c.input }))];
      const results = [];
      for (const c of calls) {
        const toolId = c.id;
        const confirmSummary = needsConfirmation(ctx, c.name, c.input);
        if (confirmSummary) {
          const actionId = uid();
          db.prepare("INSERT INTO pending_actions (id,user_id,conversation_id,tool,args,summary,created_at) VALUES (?,?,?,?,?,?,?)").run(actionId, user.id, conv.id, c.name, JSON.stringify(c.input || {}), confirmSummary, now());
          confirms.push({ id: actionId, summary: confirmSummary, tool: c.name });
          toolLog.push({ name: c.name, summary: confirmSummary, ok: null, pending: true });
          send("confirm", { id: actionId, summary: confirmSummary, tool: c.name });
          results.push({ type: "tool_result", tool_use_id: toolId, content: JSON.stringify({ ok: false, pending_user_approval: true, summary: `NOT EXECUTED yet. The user must press Confirm in the chat to: ${confirmSummary}. Tell them what you're asking to do; don't call this tool again.` }) });
          runSteps.push({ tool: c.name, status: "awaiting approval", summary: confirmSummary }); continue;
        }
        send("tool", { id: toolId, name: c.name, status: "running" });
        const r = await executeTool(ctx, c.name, c.input);
        toolLog.push({ name: c.name, summary: r.summary, ok: r.ok });
        send("tool", { id: toolId, name: c.name, status: r.ok ? "done" : "error", summary: r.summary });
        runSteps.push({ tool: c.name, status: r.ok ? "done" : "failed", summary: r.summary }); saveRun(null);
        results.push({ type: "tool_result", tool_use_id: toolId, content: fitResult(r), ...(r.ok ? {} : { is_error: true }) });
        if (signal?.aborted) break;
      }
      const toolMsgA = { role: "assistant", content: assistantBlocks }, toolMsgU = { role: "user", content: results };
      msgs.push(toolMsgA, toolMsgU); apiTurn.push(toolMsgA, toolMsgU);
      if (signal?.aborted) { stop = "aborted"; break; }
    }
  } catch (e) {
    if (signal?.aborted || e.name === "AbortError") stop = "aborted";
    else { error = e instanceof ProviderError ? e.message : "Something went wrong while generating the reply."; if (!(e instanceof ProviderError)) console.error("[chat]", e); stop = "error"; }
  }

  // ---- persist ----
  const incomplete = stop === "length" || stop === "aborted" || stop === "error" || stop === "steps";
  const usage = { input: usageIn, output: usageOut, steps };
  let msgId;
  if (continueTarget) {
    const prev = JSON.parse(continueTarget.blocks || "null");
    db.prepare("UPDATE messages SET content = content || ?, incomplete=?, error=?, blocks=?, usage=? WHERE seq=?").run(visible, incomplete ? 1 : 0, error, JSON.stringify({ ...(prev || {}), final: (prev?.final ?? continueTarget.content) + visible }), JSON.stringify(usage), continueTarget.seq);
    db.prepare("DELETE FROM messages_fts WHERE msg_seq=?").run(continueTarget.seq);
    indexMessage({ ...continueTarget, content: continueTarget.content + visible, seq: continueTarget.seq });
    msgId = continueTarget.id;
  } else {
    const m = insertMessage({ conversation_id: conv.id, user_id: user.id, role: "assistant", content: visible, model: model || llmModel(), usage, error, incomplete,
      blocks: { api: apiTurn, final: finalText || (apiTurn.length ? "" : visible), tools: toolLog, confirm: confirms, artifacts } });
    msgId = m.id;
  }
  if (agent) saveRun(stop === "aborted" ? "stopped" : error ? "failed" : "done");
  db.prepare("INSERT INTO usage (user_id, kind, tokens_in, tokens_out, created_at) VALUES (?,?,?,?,?)").run(user.id, "chat", usageIn, usageOut, now());

  if (error) send("error", { message: error, partial: !!visible, messageId: msgId });
  if (stop === "length") send("incomplete", { reason: "output_limit", message: "This answer reached the model's output limit and was cut off. You can ask RY to continue." });
  if (stop === "aborted") send("incomplete", { reason: "stopped", message: "Stopped." });

  // Title after the first exchange (best effort; never blocks the answer being saved).
  if (convRow.title === "New chat" && !continueTarget && visible) {
    const title = await makeTitle(text, visible);
    db.prepare("UPDATE conversations SET title=? WHERE id=? AND title='New chat'").run(title, conv.id);
    send("title", { title });
  }
  send("done", { messageId: msgId, incomplete, stop, usage });
}

// Executes an approved pending action, verifies it, and records the outcome in the conversation.
export async function runPendingAction(user, session, action) {
  const settings = getSettings(user.id);
  const ctx = { userId: user.id, convId: action.conversation_id, settings: { ...settings, confirmConsequential: false }, tz: settings.timezone, canAccessConv: (cid) => !!db.prepare("SELECT 1 FROM conversations WHERE id=? AND user_id=?").get(cid, user.id), artifact: () => {} };
  const r = await executeTool(ctx, action.tool, JSON.parse(action.args));
  db.prepare("UPDATE pending_actions SET status=?, result=?, resolved_at=? WHERE id=?").run(r.ok ? "confirmed" : "failed", JSON.stringify({ ok: r.ok, summary: r.summary }), now(), action.id);
  if (action.conversation_id) insertMessage({ conversation_id: action.conversation_id, user_id: user.id, role: "assistant", content: r.ok ? `✅ Done — ${r.summary}.` : `⚠️ That didn't go through: ${r.summary}`, blocks: { api: [], final: "", tools: [{ name: action.tool, summary: r.summary, ok: r.ok }] } });
  return r;
}
