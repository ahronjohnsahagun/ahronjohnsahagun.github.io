/* Pauses looping animations (hero aurora, airline marquee, pulses) while they are scrolled out of view. */
(function () {
  "use strict";
  if (!("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("is-off", !e.isIntersecting)), { rootMargin: "80px" });
  const SEL = ".hero, .marquee, .hero-aurora, .step.on, .ac-art";
  const seen = new WeakSet();
  const scan = (n) => {
    if (n.nodeType !== 1) return;
    const list = n.matches && n.matches(SEL) ? [n] : [];
    if (n.querySelectorAll) n.querySelectorAll(SEL).forEach((x) => list.push(x));
    list.forEach((x) => { if (!seen.has(x)) { seen.add(x); io.observe(x); } });
  };
  const start = () => { scan(document.body); new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach(scan))).observe(document.body, { childList: true, subtree: true }); };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
