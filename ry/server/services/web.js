// Live web research (search provider API) and guarded page fetching. Results are untrusted data.
import { config, searchConfigured } from "../config.js";
import { assertPublicUrl } from "../security.js";

export async function webSearch(query, { max = 6, signal } = {}) {
  if (!searchConfigured()) return { ok: false, error: "Web search isn't configured on this server (set SEARCH_PROVIDER and SEARCH_API_KEY)." };
  const q = String(query).slice(0, 400);
  try {
    if (config.search.provider === "tavily") {
      const r = await fetch("https://api.tavily.com/search", { method: "POST", signal, headers: { "content-type": "application/json", authorization: `Bearer ${config.search.apiKey}` }, body: JSON.stringify({ query: q, max_results: max, include_answer: false }) });
      if (!r.ok) return { ok: false, error: `Search provider error (${r.status}).` };
      const j = await r.json();
      return { ok: true, results: (j.results || []).map((x) => ({ title: x.title, url: x.url, snippet: String(x.content || "").slice(0, 500), published: x.published_date || null })) };
    }
    if (config.search.provider === "brave") {
      const r = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=${max}`, { signal, headers: { "x-subscription-token": config.search.apiKey, accept: "application/json" } });
      if (!r.ok) return { ok: false, error: `Search provider error (${r.status}).` };
      const j = await r.json();
      return { ok: true, results: (j.web?.results || []).map((x) => ({ title: x.title, url: x.url, snippet: String(x.description || "").replace(/<[^>]+>/g, "").slice(0, 500), published: x.page_age || null })) };
    }
    return { ok: false, error: `Unknown search provider "${config.search.provider}".` };
  } catch (e) { return { ok: false, error: e.name === "AbortError" ? "Search cancelled." : "Couldn't reach the search provider." }; }
}

const strip = (html) => html.replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
export async function fetchPage(rawUrl, { maxChars = 20000, signal } = {}) {
  let url;
  try { url = await assertPublicUrl(rawUrl); } catch (e) { return { ok: false, error: e.message }; }
  try {
    // Manual redirects so every hop is re-validated against the SSRF guard.
    let cur = url, res;
    for (let i = 0; i < 4; i++) {
      res = await fetch(cur, { redirect: "manual", signal: signal || AbortSignal.timeout(12_000), headers: { "user-agent": "RY-Assistant/1.0 (+personal assistant fetch)", accept: "text/html,text/plain,application/json;q=0.9,*/*;q=0.1" } });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) { cur = await assertPublicUrl(new URL(res.headers.get("location"), cur).href); continue; }
      break;
    }
    if (!res.ok) return { ok: false, error: `The page returned ${res.status}.` };
    const type = res.headers.get("content-type") || "";
    if (!/text\/|json|xml/.test(type)) return { ok: false, error: `That URL is a ${type.split(";")[0] || "binary"} file, which can't be read as a web page.` };
    const reader = res.body.getReader(); let buf = Buffer.alloc(0);
    while (buf.length < 1_500_000) { const { done, value } = await reader.read(); if (done) break; buf = Buffer.concat([buf, Buffer.from(value)]); }
    try { reader.cancel(); } catch {}
    const raw = buf.toString("utf8"), title = (raw.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1]?.trim() || "";
    const text = /html/.test(type) ? strip(raw) : raw;
    return { ok: true, url: cur.href, title, text: text.slice(0, maxChars), truncated: text.length > maxChars };
  } catch (e) { return { ok: false, error: e.name === "TimeoutError" ? "The page took too long to respond." : e.message || "Couldn't fetch that page." }; }
}

// Weather via Open-Meteo (no API key). Geocodes a place name first.
export async function weather({ location, latitude, longitude, signal }) {
  try {
    let lat = latitude, lon = longitude, name = location;
    if (lat == null || lon == null) {
      const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1`, { signal: signal || AbortSignal.timeout(8000) })).json();
      const r = g.results?.[0]; if (!r) return { ok: false, error: `I couldn't find a place called "${location}".` };
      lat = r.latitude; lon = r.longitude; name = [r.name, r.admin1, r.country].filter(Boolean).join(", ");
    }
    const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=5`, { signal: signal || AbortSignal.timeout(8000) })).json();
    return { ok: true, place: name, timezone: w.timezone, current: w.current, units: w.current_units, daily: w.daily, source: "Open-Meteo" };
  } catch { return { ok: false, error: "The weather service couldn't be reached." }; }
}
