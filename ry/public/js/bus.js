const t = new EventTarget();
export const bus = { on: (n, f) => { const g = (e) => f(e.detail); t.addEventListener(n, g); return () => t.removeEventListener(n, g); }, emit: (n, d) => t.dispatchEvent(new CustomEvent(n, { detail: d })) };
