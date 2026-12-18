// Runs before first paint (external file so the CSP can stay strict).
try { const t = localStorage.getItem("ry-theme"); if (t === "dark" || t === "system" || t === "light") document.documentElement.dataset.theme = t; } catch {}
