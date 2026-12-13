/* Header polish: the route line that follows the current page, the currency symbol chip and the scroll shadow.
   Purely visual; routing, currency and theme are still handled in app.js. */
(function () {
  "use strict";
  const top = document.getElementById("top"), nav = top.querySelector(".nav"), ink = nav.querySelector(".nav-ink");
  const select = document.getElementById("currency"), symbol = document.getElementById("cur-sym");

  function place() {
    const a = nav.querySelector("a.on");
    ink.style.opacity = a ? "1" : "0";
    if (!a) return;
    ink.style.width = `${Math.max(24, a.offsetWidth - 28)}px`;
    ink.style.transform = `translateX(${a.offsetLeft + (a.offsetWidth - parseFloat(ink.style.width)) / 2}px)`;
  }
  new MutationObserver(place).observe(nav, { subtree: true, attributes: true, attributeFilter: ["class"], childList: true, characterData: true });
  if (window.ResizeObserver) new ResizeObserver(place).observe(nav); else addEventListener("resize", place);
  if (document.fonts) document.fonts.ready.then(place);

  function showSymbol() {
    let s = select.value;
    try { s = new Intl.NumberFormat("en", { style: "currency", currency: select.value, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((p) => p.type === "currency").value; } catch (e) {}
    symbol.textContent = s.slice(0, 3);
  }
  select.addEventListener("change", showSymbol);

  addEventListener("scroll", () => top.classList.toggle("scrolled", scrollY > 8), { passive: true });
  showSymbol(); place();
  requestAnimationFrame(() => nav.classList.add("ready"));
})();
