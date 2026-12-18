// Local mock of an OpenAI-compatible streaming LLM, used ONLY by tests. It scripts behaviour from markers in the user message.
import http from "node:http";
import { sleep } from "./helpers.js";

export function startMock(mockCalls = []) {
  return new Promise((resolve) => {
    const s = http.createServer((req, res) => {
      let raw = ""; req.on("data", (d) => (raw += d));
      req.on("end", async () => {
        const body = JSON.parse(raw || "{}"); mockCalls.push(body);
        const msgs = body.messages || [], last = msgs.at(-1);
        const lastUser = [...msgs].reverse().find((m) => m.role === "user");
        const utext = typeof lastUser?.content === "string" ? lastUser.content : (lastUser?.content || []).map((p) => p.text || "").join("");
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        const send = (delta, finish, usage) => res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish || null }], ...(usage ? { usage } : {}) })}\n\n`);
        const end = () => { res.write("data: [DONE]\n\n"); res.end(); };
        if (!body.tools) { send({ content: "Mock Title" }, "stop", { prompt_tokens: 5, completion_tokens: 2 }); return end(); }   // title/summary helper
        if (last?.role === "tool") { send({ content: `Tool said: ${String(last.content).slice(0, 300)}` }, "stop", { prompt_tokens: 50, completion_tokens: 10 }); return end(); }
        let m;
        if ((m = /\[\[remind:([^\]]+)\]\]/.exec(utext))) { send({ tool_calls: [{ index: 0, id: "c1", function: { name: "create_reminder", arguments: JSON.stringify({ title: "Mock reminder", at: m[1] }) } }] }, "tool_calls"); return end(); }
        if ((m = /\[\[deltask:([^\]]+)\]\]/.exec(utext))) { send({ tool_calls: [{ index: 0, id: "c2", function: { name: "delete_task", arguments: JSON.stringify({ id: m[1] }) } }] }, "tool_calls"); return end(); }
        if (/\[\[slow\]\]/.test(utext)) { for (let i = 0; i < 100 && !res.destroyed; i++) { send({ content: `w${i} ` }); await sleep(60); } send({}, "stop"); return end(); }
        if (/\[\[long\]\]/.test(utext)) { send({ content: "partial answer that hit the limit" }, "length", { prompt_tokens: 10, completion_tokens: 4096 }); return end(); }
        for (const w of `Echo: ${utext.replace(/\[\[.*?\]\]/g, "").trim()}`.split(" ")) send({ content: w + " " });
        send({}, "stop", { prompt_tokens: 20, completion_tokens: 8 }); end();
      });
    });
    s.listen(0, "127.0.0.1", () => resolve(s));
  });
}

