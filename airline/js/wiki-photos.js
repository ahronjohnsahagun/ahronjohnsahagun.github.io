/* Fills empty guide photo slots with the lead image of a Wikipedia article (see js/data/wiki.js).
   Order: your own photo, then the Unsplash pick, then Wikipedia. The emoji panel stays if all fail. */
(function () {
  "use strict";
  const API = "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=pageimages%7Cdescription&piprop=thumbnail%7Cname&pilicense=free&pithumbsize=1280&titles=";
  /* A title can land on a person with the same name ("Dhoni"), so pages described as people are rejected. */
  const PERSON = /\b(born \d|cricketer|footballer|player|actor|actress|singer|rapper|politician|writer|author|musician|athlete)\b|\(\d{4}\s*[–-]\s*(\d{4})?\)/i;
  const cache = {}; /* title -> { src, file } or null */

  async function lookup(titles) {
    /* "File:Name.jpg" points straight at a Commons file (no article lookup), for when an article's lead image is the wrong picture */
    titles.forEach((t) => { if (/^File:/.test(t) && !(t in cache)) { const f = t.slice(5); cache[t] = { src: "https://commons.wikimedia.org/wiki/Special:FilePath/" + encodeURIComponent(f) + "?width=1280", file: f }; } });
    const need = [...new Set(titles)].filter((t) => !(t in cache));
    for (let i = 0; i < need.length; i += 40) {
      const batch = need.slice(i, i + 40);
      try {
        const res = await fetch(API + encodeURIComponent(batch.join("|")));
        if (!res.ok) continue;
        const q = (await res.json()).query || {};
        const step = (list, t) => { const hit = (list || []).find((x) => x.from === t); return hit ? hit.to : t; };
        batch.forEach((t) => {
          const final = step(q.redirects, step(q.normalized, t));
          const p = (q.pages || []).find((x) => x.title === final);
          cache[t] = p && p.thumbnail && !PERSON.test(p.description || "") ? { src: p.thumbnail.source, file: p.pageimage } : null;
        });
      } catch (e) { /* offline or blocked: leave uncached so a later visit retries */ }
    }
  }

  /* Puts the first candidate that actually loads into the holder, with a credit link to its file page. */
  function place(el, candidates) {
    const next = candidates.shift();
    if (!next || !el.isConnected) return;
    const img = new Image();
    img.alt = el.dataset.alt || "";
    img.decoding = "async";
    img.onload = () => {
      el.classList.remove("img-fail");
      el.prepend(img);
      if (!next.file) return;
      const a = document.createElement("a");
      a.className = "g-credit";
      a.href = "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(next.file);
      a.target = "_blank"; a.rel = "noopener";
      a.textContent = "Photo: Wikimedia";
      a.setAttribute("aria-label", "Photo credit and licence for " + img.alt);
      el.appendChild(a);
    };
    img.onerror = () => place(el, candidates);
    img.src = next.src;
  }

  /* Call after rendering: every [data-wiki="slot"] without a working image gets one. */
  async function fill(root) {
    if (window.PHOTOS_VERIFIED_ONLY) return;
    const map = window.WIKI_PHOTOS || {};
    const titlesOf = (el) => (map[el.dataset.wiki] || "").split("|").filter(Boolean);
    const run = async (els) => {
      if (!els.length) return;
      await lookup(els.flatMap(titlesOf));
      els.forEach((el) => place(el, titlesOf(el).map((t) => cache[t]).filter(Boolean)));
    };
    const empty = [];
    root.querySelectorAll("[data-wiki]").forEach((el) => {
      const own = el.querySelector(":scope > img");
      if (own) own.addEventListener("error", () => run([el]), { once: true });
      else empty.push(el);
    });
    await run(empty);
  }

  window.WikiPhotos = { fill };
})();
