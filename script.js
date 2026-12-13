/* =====================================================================
   Portfolio script. Edit your details in CONFIG; the page builds from it.
   ===================================================================== */

const CONFIG = {
  githubUser: "ahronjohnsahagun",
  name: "Ahron John Sahagun",
  handle: "ahronjohnsahagun",
  photo: "photo.png",
  resume: "resume.pdf",
  location: "Philippines",
  timezone: "Asia/Manila",
  status: "Open to OJT and internships",
  email: "ahron.sahagun2008@gmail.com",

  about: "A Computer Science student at Saint Louis University in the Philippines. I enjoy working with Java, solving problems, and building applications that turn ideas into reality. I'm always looking to learn new things, improve my skills, and gain experience as I work toward becoming a Software Engineer.",
  /* Phrases in the about text that get emphasised (must match the text exactly) */
  aboutHighlights: ["Saint Louis University", "Java", "Software Engineer"],

  /* [label, value, icon id] */
  facts: [
    ["Based in", "Philippines", "i-pin"],
    ["University", "Saint Louis University", "i-cap"],
    ["Studying", "Computer Science", "i-code"],
    ["Learning now", "Data structures and algorithms in Java", "i-layers"]
  ],

  /* "tag" links a skill to the projects that list that tag */
  skills: [
    { group: "Java core", icon: "i-code", items: [
      { name: "Java programming fundamentals", tag: "Java" },
      { name: "Object-oriented programming" },
      { name: "Java Collections Framework", tag: "Collections" },
      { name: "Exception handling", tag: "Exceptions" } ] },
    { group: "Data and storage", icon: "i-db", items: [
      { name: "File handling and I/O", tag: "File I/O" },
      { name: "Database connectivity (JDBC and MySQL)", tag: "JDBC" },
      { name: "CRUD operations" } ] },
    { group: "Problem solving and tools", icon: "i-tool", items: [
      { name: "Data structures and algorithms", tag: "Sorting" },
      { name: "Debugging and troubleshooting" },
      { name: "Git and GitHub version control" } ] }
  ],

  tools: ["Java", "Swing", "JavaFX", "JDBC", "MySQL", "Git", "GitHub", "JavaScript", "HTML", "CSS"],

  /* Technology filters shown above the project grid */
  filters: ["JDBC", "Swing", "Collections", "File I/O"],

  /* Add real certificates, awards or seminars here; the block stays hidden while this is empty.
     Example: { title: "Certificate name", issuer: "Who gave it", date: "Mar 2026", link: "certificate.pdf" } */
  achievements: [],

  /* The first project is shown as the flagship. A "link" value adds a "View code" link. */
  projects: [
    { name: "Airline Reservation System", desc: "Lakbay is an international flight booking web app. Search 400+ airports, compare airlines and aircraft, choose a cabin and seats, then get per-passenger boarding passes and a receipt as PDFs. It includes travel guides for 20 destinations and runs on simulated schedules and fares.", tags: ["JavaScript", "SVG", "PDF", "Time zones"], link: "" },
    { name: "Student Ranking System", desc: "Manages student records and grades, then sorts and displays rankings using CSV file handling.", tags: ["Java", "File I/O", "Sorting"], link: "" },
    { name: "Library Management System", desc: "Manages book records, search, borrowing, returns, and library inventory.", tags: ["Java", "Swing", "Collections"], link: "" },
    { name: "Banking Management System", desc: "Simulates bank account management, deposits, withdrawals, and transaction records.", tags: ["Java", "Exceptions", "File I/O"], link: "" },
    { name: "Inventory Management System", desc: "Tracks products, stock levels, inventory updates, and basic reports.", tags: ["Java", "JDBC", "Collections"], link: "" },
    { name: "Employee Payroll Management System", desc: "Maintains employee records and calculates salaries, allowances, and deductions.", tags: ["Java", "Swing", "JDBC"], link: "" },
    { name: "Hotel Reservation System", desc: "Manages room availability, guest details, reservations, check-in, and check-out records.", tags: ["Java", "JavaFX", "JDBC"], link: "" },
    { name: "Student Enrollment System", desc: "Handles student registration, subject selection, and enrollment records.", tags: ["Java", "JDBC", "MVC"], link: "" },
    { name: "Point of Sale (POS) System", desc: "Provides a product catalog, shopping cart, checkout, receipt generation, and sales tracking.", tags: ["Java", "Swing", "JDBC"], link: "" },
    { name: "Task Management System", desc: "Organizes tasks with priorities, deadlines, and completion statuses.", tags: ["Java", "Swing", "Collections"], link: "" }
  ]
};

/* Sentences for the typing test */
const TT_TEXTS = [
  "A stack follows last in first out while a queue follows first in first out.",
  "Binary search halves the search space at every step, so it runs in logarithmic time.",
  "A linked list stores each element in a node that points to the next one.",
  "Good code is easy to read, easy to test, and easy to change when requirements move.",
  "A hash map trades a little extra memory for lookups that are fast on average."
];

/* Helpers */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = (n) => String(n + 1).padStart(2, "0");
const mailHref = () => "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(CONFIG.email);

/* Set by initPalette / initTypingTest, used by shortcuts and the sidebar buttons */
let openPalette = () => {};
let openTypingTest = () => {};

/* Theme system: colors live in style.css; this only sets data-theme.
   The saved choice is "system", "light" or "dark". */
const root = document.documentElement;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const systemDark = matchMedia("(prefers-color-scheme: dark)");
let switching = false;
let fadeTimer;
let themePref = "light";   /* first visit: the white canvas */
try {
  const saved = localStorage.getItem("theme");
  if (saved === "light" || saved === "dark" || saved === "system") themePref = saved;
} catch (e) {}

const currentTheme = () => root.dataset.theme === "light" ? "light" : "dark";
const resolveTheme = (pref) => pref === "system" ? (systemDark.matches ? "dark" : "light") : pref;

function applyTheme(theme) {
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')
    .setAttribute("content", theme === "dark" ? "#000000" : "#ffffff");
  document.querySelectorAll("iframe[src^='airline/']").forEach((f) => { try { f.contentWindow.postMessage({ type: "lakbay-theme", theme }, "*"); } catch (e) {} });
}

function syncThemeButtons() {
  document.querySelectorAll("[data-theme-choice]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.themeChoice === themePref)));
}

/* Plain cross-fade of all colors */
function fadeTheme(theme) {
  clearTimeout(fadeTimer);
  if (!reducedMotion.matches) {
    root.classList.add("theme-fade");
    void root.offsetWidth; // register the transition before colors change
  }
  applyTheme(theme);
  fadeTimer = setTimeout(() => root.classList.remove("theme-fade"), 500);
}

/* Formal theme change: a calm cross-fade of the whole page (timing lives in style.css).
   Browsers without View Transitions fall back to the plain color fade above. */
function changeTheme(theme) {
  if (switching || theme === currentTheme()) return;
  if (!document.startViewTransition || reducedMotion.matches) return fadeTheme(theme);

  switching = true;
  root.classList.add("theme-reveal");
  const transition = document.startViewTransition(() => applyTheme(theme));
  transition.finished.finally(() => {
    root.classList.remove("theme-reveal");
    switching = false;
  });
}

function setThemePref(pref) {
  themePref = pref;
  try { localStorage.setItem("theme", pref); } catch (e) {}
  syncThemeButtons();
  changeTheme(resolveTheme(pref));
}

function initTheme() {
  applyTheme(currentTheme());
  syncThemeButtons();

  document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
    btn.addEventListener("click", () => setThemePref(btn.dataset.themeChoice));
  });

  // While "system" is selected, follow the OS setting
  systemDark.addEventListener("change", (e) => {
    if (themePref === "system") fadeTheme(e.matches ? "dark" : "light");
  });
}

/* Portrait: falls back to initials if the image fails to load */
function initPortrait() {
  const img = $("portrait");
  const wrap = $("portrait-wrap");
  img.onerror = () => wrap.classList.add("no-photo");
  img.src = CONFIG.photo;
}

/* Scroll progress bar */
function initProgress() {
  const bar = $("progress");
  const update = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  };
  addEventListener("scroll", update, { passive: true });
  update();
}

/* ============ Page content ============ */
const icon = (id) => `<svg class="icon" aria-hidden="true"><use href="#${id}"/></svg>`;
const withTag = (tag) => CONFIG.projects.filter((p) => p.tags.includes(tag)).length;

function renderContent() {
  let about = esc(CONFIG.about);
  CONFIG.aboutHighlights.forEach((h) => { about = about.split(esc(h)).join(`<b>${esc(h)}</b>`); });
  $("about-text").innerHTML = about;

  $("facts").innerHTML = CONFIG.facts.map(([k, v, ic]) =>
    `<div>${icon(ic)}<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div></div>`).join("");

  $("skill-cols").innerHTML = CONFIG.skills.map((g) => `
    <article class="skill-col">
      <span class="badge-icon">${icon(g.icon)}</span>
      <h3>${esc(g.group)}</h3>
      <ul>${g.items.map((s) => {
        const count = s.tag ? withTag(s.tag) : 0;
        return `<li><span>${esc(s.name)}</span>${count ? `<button type="button" class="uses" data-tag="${esc(s.tag)}" aria-label="Show ${count} ${count === 1 ? "project" : "projects"} using ${esc(s.tag)}">${count} ${count === 1 ? "project" : "projects"}</button>` : ""}</li>`;
      }).join("")}</ul>
    </article>`).join("");

  $("toolbox").innerHTML = CONFIG.tools.map((t) => `<li>${esc(t)}</li>`).join("");

  /* Highlights: every number is counted from the projects above */
  const java = withTag("Java"), jdbc = withTag("JDBC");
  $("ledger").innerHTML = [
    ["414", "Airports searchable in Lakbay", "A flight booking app that runs in the browser, with 103 airlines, seat selection and downloadable boarding passes."],
    [java, "Java management systems", "Banking, payroll, library, hotel, inventory, enrollment, point of sale, student ranking and task tracking."],
    [jdbc, "Database-backed projects", "Systems that read and write records through JDBC."]
  ].map(([n, t, d]) => `<li><strong data-to="${n}">${n}</strong><div><b>${esc(t)}</b><span>${esc(d)}</span></div></li>`).join("");

  if (CONFIG.achievements.length) {
    $("certs").hidden = false;
    $("cert-list").innerHTML = CONFIG.achievements.map((a) =>
      `<li><b>${a.link ? `<a href="${esc(a.link)}" target="_blank" rel="noopener">${esc(a.title)}</a>` : esc(a.title)}</b><span>${esc([a.issuer, a.date].filter(Boolean).join(", "))}</span></li>`).join("");
  }

  $("status-text").textContent = CONFIG.status;
  $("handle").textContent = "@" + CONFIG.handle;
  $("contact-mail").textContent = CONFIG.email;
  $("footer-name").textContent = CONFIG.name;
  $("year").textContent = new Date().getFullYear();

  const set = (sel, url) => document.querySelectorAll(sel).forEach((a) => { a.href = url; });
  set("[data-mail]", mailHref());
  set("[data-github]", "https://github.com/" + CONFIG.githubUser);
  set("[data-resume]", CONFIG.resume);

  renderProjects();
}

/* ============ Projects: flagship, grid and filters ============ */
function renderProjects() {
  const codeLink = (p) => p.link ? `<a class="code-link" href="${esc(p.link)}" target="_blank" rel="noopener">View code</a>` : "";
  const tags = (p) => `<div class="meta">${p.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>`;
  const stage = (i) => `<div class="stage" style="--pa:${LOOK[i][2]}" aria-hidden="true">${stageHTML(i)}</div>`;

  const f = CONFIG.projects[0];
  $("featured").innerHTML = `
    <article class="card feature" id="project-0" data-i="0">
      <div class="feature-body">
        <span class="flag">Flagship project</span>
        <h3>${esc(f.name)}</h3>
        <p>${esc(f.desc)}</p>
        ${tags(f)}
        <div class="actions">
          <button type="button" class="btn fill open" aria-haspopup="dialog">Open the live app</button>
          ${f.link ? `<a class="btn" href="${esc(f.link)}" target="_blank" rel="noopener">View code</a>` : ""}
        </div>
      </div>
      ${stage(0)}
    </article>`;

  $("project-grid").innerHTML = CONFIG.projects.slice(1).map((p, k) => {
    const i = k + 1;
    return `<article class="card" id="project-${i}" data-i="${i}" style="view-transition-name: p${i}">
      ${stage(i)}
      <div class="card-body">
        <h4>${esc(p.name)}</h4>
        <p>${esc(p.desc)}</p>
        ${tags(p)}
        <div class="card-foot">
          <button type="button" class="try open" aria-haspopup="dialog" aria-label="Try the ${esc(p.name)} demo">Try the demo ${icon("i-arrow")}</button>
          ${codeLink(p)}
        </div>
      </div>
    </article>`;
  }).join("");
}

let activeFilter = "All";
function setFilter(tag, scroll) {
  activeFilter = tag;
  const cards = [...$("project-grid").children];
  const apply = () => {
    let shown = 0;
    cards.forEach((c) => {
      const match = tag === "All" || CONFIG.projects[+c.dataset.i].tags.includes(tag);
      c.hidden = !match;
      if (match) shown++;
    });
    const list = ["All", ...CONFIG.filters];
    if (!list.includes(tag)) list.push(tag);          // a skill can point at a tag with no chip yet
    $("filters").innerHTML = list.map((t) => {
      const n = t === "All" ? cards.length : withTag(t);
      return `<button type="button" data-filter="${esc(t)}" aria-pressed="${t === tag}">${esc(t)} <small>${n}</small></button>`;
    }).join("");
    $("filter-status").textContent = `Showing ${shown} of ${cards.length} projects`;
  };
  if (document.startViewTransition && !reducedMotion.matches && $("filters").children.length) document.startViewTransition(apply);
  else apply();
  if (scroll) $("more-head").scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth" });
}

function initFilters() {
  setFilter("All");
  $("filters").addEventListener("click", (e) => {
    const b = e.target.closest("[data-filter]");
    if (b) setFilter(b.dataset.filter);
  });
  $("skill-cols").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tag]");
    if (b) setFilter(b.dataset.tag, true);
  });
}

/* ============ Loading screen ============ */
function initLoader() {
  const html = document.documentElement;
  const loader = $("loader");
  setTimeout(() => html.classList.add("played"), 4200);   // the entrance has finished by now
  if (!html.classList.contains("intro")) { loader.remove(); return; }
  try { sessionStorage.setItem("intro-seen", "1"); } catch (e) {}
  let done = false;
  const finish = (skipped) => {
    if (done) return;
    done = true;
    if (skipped) html.classList.add("skipped");
    loader.classList.add("done");
    removeEventListener("keydown", skip);
    setTimeout(() => loader.remove(), 800);
  };
  const skip = () => finish(true);
  addEventListener("keydown", skip);
  loader.addEventListener("click", skip);
  setTimeout(() => finish(false), 1150);
}

/* ============ Navigation ============ */
function initNav() {
  const nav = $("nav"), box = $("nav-links"), ink = $("nav-ink"), btn = $("menu-btn"), sheet = $("sheet");
  const links = [...box.querySelectorAll("a")];
  const sheetLinks = [...sheet.querySelectorAll("nav a")];
  let current = null;

  const moveInk = (a) => {
    if (!a || !a.offsetWidth) { ink.style.opacity = 0; return; }
    ink.style.opacity = 1;
    ink.style.width = a.offsetWidth + "px";
    ink.style.transform = `translateX(${a.offsetLeft}px)`;
  };
  const update = () => {
    nav.classList.toggle("stuck", scrollY > 12);
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
    let active = null;
    links.forEach((a) => { if (document.querySelector(a.hash).getBoundingClientRect().top <= innerHeight * 0.4) active = a; });
    if (atEnd) active = links[links.length - 1];
    if (active === current) return;
    current = active;
    [links, sheetLinks].forEach((list) => list.forEach((a) => active && a.hash === active.hash
      ? a.setAttribute("aria-current", "true")
      : a.removeAttribute("aria-current")));
    moveInk(active);
  };
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", () => moveInk(current));
  box.addEventListener("pointerover", (e) => { const a = e.target.closest("a"); if (a) moveInk(a); });
  box.addEventListener("pointerleave", () => moveInk(current));
  if (document.fonts) document.fonts.ready.then(() => moveInk(current));
  update();

  const setMenu = (open) => {
    nav.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", String(open));
    btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  };
  btn.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  sheet.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("click", (e) => { if (!nav.contains(e.target)) setMenu(false); });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("open")) { setMenu(false); btn.focus(); }
  });
  matchMedia("(min-width: 1061px)").addEventListener("change", () => setMenu(false));
}

/* ============ Scroll reveal and number count-up ============ */
function initReveal() {
  if (reducedMotion.matches || !("IntersectionObserver" in window)) return;
  document.documentElement.classList.add("io");
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add("in");
    io.unobserve(e.target);
    e.target.querySelectorAll("[data-to]").forEach((n) => {
      const to = Number(n.dataset.to), t0 = performance.now();
      n.textContent = "0";
      requestAnimationFrame(function step(now) {
        const p = Math.min(Math.max((now - t0) / 1100, 0), 1);
        n.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(step);
      });
    });
  }), { rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));
}

/* ============ Local time, copy email ============ */
function initClock() {
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: CONFIG.timezone, hour: "numeric", minute: "2-digit" });
  const tick = () => { $("clock").textContent = fmt.format(new Date()); };
  tick();
  setInterval(tick, 15000);
}

let toastTimer;
function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}
async function copyEmail() {
  try {
    await navigator.clipboard.writeText(CONFIG.email);
    toast("Email address copied");
  } catch (e) {
    toast("Couldn't copy. Select the address and copy it.");
  }
}
function initCopyEmail() {
  document.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", copyEmail));
}

/* ============ Command palette (Alt+K) ============ */
function initPalette() {
  const dlg = $("palette");
  const input = $("palette-input");
  const list = $("palette-list");
  const jump = (sel) => () => document.querySelector(sel)
    .scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth" });

  const commands = () => [
    ...["About", "Skills", "Projects", "Highlights", "Contact"].map((label) =>
      ({ group: "Go to", label, run: jump("#" + label.toLowerCase()) })),
    ...CONFIG.projects.map((p, i) => ({ group: "Project", label: p.name, run: () => {
      if (i && $("project-" + i).hidden) setFilter("All");
      setTimeout(jump("#project-" + i), 60);
    } })),
    { group: "Action", label: currentTheme() === "dark" ? "Switch to light theme" : "Switch to dark theme",
      run: () => setThemePref(currentTheme() === "dark" ? "light" : "dark") },
    { group: "Action", label: "Copy email address", run: copyEmail },
    { group: "Action", label: "Open résumé", run: () => window.open(CONFIG.resume, "_blank", "noopener") },
    { group: "Action", label: "Open GitHub", run: () => window.open("https://github.com/" + CONFIG.githubUser, "_blank", "noopener") },
    { group: "Action", label: "Start typing test", run: () => openTypingTest() }
  ];

  let items = [];
  let active = 0;

  function render() {
    const q = input.value.trim().toLowerCase();
    items = commands().filter((c) => c.label.toLowerCase().includes(q));
    active = Math.min(active, Math.max(items.length - 1, 0));
    list.innerHTML = items.length
      ? items.map((c, i) => `<li role="option" data-i="${i}" aria-selected="${i === active}"><span>${esc(c.label)}</span><small>${esc(c.group)}</small></li>`).join("")
      : `<li class="empty">No matches. Try a section or project name.</li>`;
    const sel = list.querySelector('[aria-selected="true"]');
    if (sel) sel.scrollIntoView({ block: "nearest" });
  }
  function run(i) {
    const c = items[i];
    if (!c) return;
    dlg.close();
    c.run();
  }
  input.addEventListener("input", () => { active = 0; render(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); active = Math.min(active + 1, items.length - 1); render(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(active - 1, 0); render(); }
    else if (e.key === "Enter") { e.preventDefault(); run(active); }
  });
  list.addEventListener("click", (e) => {
    const li = e.target.closest("li[data-i]");
    if (li) run(Number(li.dataset.i));
  });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  openPalette = () => {
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    input.value = "";
    active = 0;
    render();
    dlg.showModal();
    input.focus();
  };
}

/* Typing test (Alt+J): type the sentence, get WPM and accuracy */
function initTypingTest() {
  const dlg = $("typing");
  const text = $("tt-text");
  const input = $("tt-input");
  const result = $("tt-result");
  let target = "";
  let start = 0;
  let done = false;

  function paint() {
    const typed = input.value;
    const spans = text.children;
    for (let i = 0; i < spans.length; i++) {
      spans[i].className = i < typed.length
        ? (typed[i] === target[i] ? "ok" : "bad")
        : (i === typed.length ? "cur" : "");
    }
  }

  function reset() {
    target = TT_TEXTS[Math.floor(Math.random() * TT_TEXTS.length)];
    text.innerHTML = [...target].map((c) => `<span>${esc(c)}</span>`).join("");
    input.value = "";
    input.disabled = false;
    start = 0;
    done = false;
    result.textContent = "Type the sentence above. The timer starts on your first key.";
    paint();
  }

  input.addEventListener("paste", (e) => e.preventDefault());
  input.addEventListener("input", () => {
    if (done) return;
    if (!start && input.value) start = performance.now();
    if (input.value.length > target.length) input.value = input.value.slice(0, target.length);
    paint();

    if (input.value.length === target.length) {
      done = true;
      input.disabled = true;
      const minutes = Math.max((performance.now() - start) / 60000, 1 / 600);
      let correct = 0;
      for (let i = 0; i < target.length; i++) if (input.value[i] === target[i]) correct++;
      const wpm = Math.round((target.length / 5) / minutes);
      const accuracy = Math.round((correct / target.length) * 100);
      result.textContent = `${wpm} WPM · ${accuracy}% accuracy`;
    }
  });

  $("tt-restart").addEventListener("click", () => { reset(); input.focus(); });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  openTypingTest = () => {
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    reset();
    dlg.showModal();
    input.focus();
  };
}

/* Keyboard shortcuts and the sidebar shortcut buttons */
function initShortcuts() {
  addEventListener("keydown", (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === "KeyK") { e.preventDefault(); openPalette(); }
    else if (e.code === "KeyJ") { e.preventDefault(); openTypingTest(); }
  });

  document.querySelectorAll("[data-open]").forEach((b) => {
    b.addEventListener("click", () => {
      if (b.dataset.open === "palette") openPalette();
      else openTypingTest();
    });
  });
}

/* Project showcase: every project gets a device and an interface designed for its own industry.
   The screens are built from HTML and CSS (no images) with sample data, and are labelled as
   interface previews: they illustrate each project's purpose and are not screenshots.
   LOOK is [device, scene, brand color] per project, in the same order as CONFIG.projects. */
const LOOK = [
  ["live", "airline", "#2f7de1"], ["window", "ranking", "#7c5cf0"], ["monitor", "library", "#b7773a"],
  ["phone", "bank", "#0f9d7a"], ["laptop", "inventory", "#e0832a"], ["monitor", "payroll", "#c2457e"],
  ["laptop", "hotel", "#b08d3c"], ["window", "enroll", "#2a9d5c"], ["monitor", "pos", "#e5484d"],
  ["phone", "tasks", "#0ea5c6"]
];
const DEVICE_NAME = { live: "live web app", duo: "laptop and mobile", laptop: "laptop", monitor: "desktop", window: "application window", phone: "mobile" };

const sk = (w, c = "") => `<i class="u-b ${c}" style="width:${w}%"></i>`;
const ch = (t, c = "") => `<span class="u-chip ${c}">${t}</span>`;
const ico = (d) => `<svg class="u-svg" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
const PLANE = ico("M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z");
const side = (items, on) => `<div class="u-side">${items.map((t, i) => `<div class="u-nav${i === on ? " on" : ""}"><i></i><span>${t}</span></div>`).join("")}</div>`;
const kpi = (l, v, s, c = "") => `<div class="u-pn u-kpi u-f1"><span class="u-m u-xs">${l}</span><b class="u-big">${v}</b><span class="u-xs ${c}">${s}</span></div>`;
const stat = '<div class="u-stat"><span>9:41</span><span class="u-m">●●●</span></div>';
const topbar = (title, right = "", icon = "") => `<div class="u-top"><i class="u-lg">${icon}</i><b>${title}</b><span class="u-sp"></span>${right}</div>`;

const SCENES = {
  /* Airline: aviation blue, search hero, results, seat map, booking summary */
  airline() {
    let seats = "";
    for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) {
      if (c === 3) { seats += `<u>${r + 1}</u>`; continue; }
      seats += `<i class="${r === 2 && c === 2 ? "on" : (r * 5 + c * 3) % 7 === 0 || (r + c) % 9 === 4 ? "x" : ""}"></i>`;
    }
    const fl = (a, b, d, p, t, sel) => `<div class="u-pn u-row u-fl${sel ? " sel" : ""}"><div class="u-tm"><b>${a}</b><span class="u-xs u-m">MNL</span></div>
      <div class="u-route"><i></i><span class="u-xs u-m">${d}</span></div><div class="u-tm"><b>${b}</b><span class="u-xs u-m">CEB</span></div>
      <span class="u-f1"></span>${ch(t)}<b>₱${p}</b></div>`;
    return `${topbar("Airline Reservation", `${ch("Flights", "ac")}${ch("Manage booking")}${ch("Check-in")}`, PLANE)}
      <div class="u-banner"><b class="u-big">Where to next?</b>
        <div class="u-row u-search"><div class="u-inp u-f1"><span class="u-xs u-m">From</span><b>Manila (MNL)</b></div><div class="u-inp u-f1"><span class="u-xs u-m">To</span><b>Cebu (CEB)</b></div>
          <div class="u-inp"><span class="u-xs u-m">Depart</span><b>12 Jan</b></div><div class="u-inp"><span class="u-xs u-m">Passengers</span><b>1 Adult</b></div><span class="u-btn">Search</span></div></div>
      <div class="u-body u-row u-top0"><div class="u-col u-f1"><div class="u-row u-sp"><b>Select flight</b><span class="u-m u-xs">3 results · Economy</span></div>
          ${fl("06:10", "07:35", "1h 25m", "2,450", "Direct")}${fl("09:40", "11:05", "1h 25m", "2,980", "Direct", 1)}${fl("13:20", "14:45", "1h 25m", "3,320", "Direct")}</div>
        <div class="u-col u-w36"><div class="u-pn u-col"><div class="u-row u-sp"><b>Seat</b>${ch("3C", "ac")}</div><div class="u-seats">${seats}</div></div>
          <div class="u-pn u-col"><span class="u-m u-xs">Booking total · fare &amp; taxes</span><div class="u-row u-sp"><b class="u-big">₱3,400</b>${ch("Reserved", "ok")}</div></div></div></div>`;
  },
  boarding() {
    return `${stat}<div class="u-body u-col"><div class="u-row u-sp"><b>My booking</b>${ch("Confirmed", "ok")}</div>
      <div class="u-pn u-col u-pass"><span class="u-m u-xs">Manila → Cebu · 12 Jan</span>
        <div class="u-row u-sp"><b class="u-big">MNL</b><span class="u-pl">${PLANE}</span><b class="u-big">CEB</b></div>
        <div class="u-row u-sp"><div class="u-col"><span class="u-m u-xs">Depart</span><b>09:40</b></div><div class="u-col"><span class="u-m u-xs">Arrive</span><b>11:05</b></div><div class="u-col"><span class="u-m u-xs">Seat</span><b>3C</b></div></div>
        <div class="u-rule"></div><div class="u-row u-sp"><span class="u-m u-xs">Passenger 1</span><span class="u-m u-xs">Economy</span></div><div class="u-barcode"></div></div>
      <span class="u-btn u-full">View reservation</span></div>`;
  },
  /* Student ranking: academic violet, KPIs, ranked table */
  ranking() {
    const st = [["Santos, Maria", "A", 98.2, "▲"], ["Reyes, Juan", "A", 96.7, "▲"], ["Cruz, Ana", "B", 95.1, "–"], ["Garcia, Luis", "A", 93.8, "▼"], ["Dela Cruz, Paolo", "B", 92.4, "▲"]]
      .map((s, i) => `<div class="u-tr" style="--cols:1.8em 1fr 2.2em 3em 26% 1.2em"><b class="${i < 3 ? "u-medal" : "u-m"}">${i + 1}</b><b>${s[0]}</b><span class="u-m">${s[1]}</span><b>${s[2]}</b><div class="u-track"><i style="width:${s[2]}%"></i></div><span class="u-m u-xs">${s[3]}</span></div>`).join("");
    return `${topbar("Academic Records", `<span class="u-sel">Grade 10 · Section A ▾</span><span class="u-btn o">Import CSV</span>`)}
      <div class="u-body u-col"><div class="u-row">${kpi("Students", "42", "Class roster")}${kpi("Class average", "91.3", "General average")}${kpi("Highest grade", "98.2", "Rank 1", "u-up")}</div>
        <div class="u-row u-sp"><b>Class ranking</b><span class="u-m u-xs">Sorted by general average</span></div>
        <div class="u-tr u-m u-xs" style="--cols:1.8em 1fr 2.2em 3em 26% 1.2em"><span>#</span><span>Student</span><span>Sec</span><span>Avg</span><span></span><span></span></div>${st}</div>`;
  },
  /* Library: warm catalog with book covers and transaction history */
  library() {
    const cov = ["#b7773a", "#5a7a9a", "#8a5a7a", "#4f8a6a", "#c0583a", "#6a6aa8"];
    const books = cov.map((c, i) => `<div class="u-book"><i style="background:linear-gradient(135deg,${c},color-mix(in srgb,${c} 55%,#000))"></i>${sk(80)}${sk(50)}<span class="u-xs ${i === 1 || i === 4 ? "u-wn" : "u-ok"}">● ${i === 1 || i === 4 ? "Borrowed" : "Available"}</span></div>`).join("");
    const tx = [["Borrowed", "wn", "Nov 28"], ["Returned", "ok", "Nov 27"], ["Borrowed", "wn", "Nov 26"], ["Returned", "ok", "Nov 24"]]
      .map((t) => `<div class="u-row"><i class="u-av"></i><div class="u-f1 u-col">${sk(70)}${sk(45)}</div><div class="u-col u-end">${ch(t[0], t[1])}<span class="u-xs u-m">${t[2]}</span></div></div>`).join("");
    return `${topbar("Library Administration", `<div class="u-inp u-w30"><span class="u-m u-xs">Search title, author or ISBN</span></div><span class="u-btn">Add book</span>`)}
      <div class="u-body u-row u-top0">${side(["Catalog", "Members", "Borrowing", "Returns", "Inventory"], 0)}
        <div class="u-col u-f1"><div class="u-row">${ch("All", "ac")}${ch("Available")}${ch("Borrowed")}<span class="u-sp u-m u-xs">248 books</span></div><div class="u-books">${books}</div></div>
        <div class="u-pn u-col u-w36"><b>Recent transactions</b>${tx}</div></div>`;
  },
  /* Banking: mobile, emerald card, quick actions, transactions */
  bank() {
    const act = ["Deposit", "Withdraw", "Accounts", "History"].map((a, i) => `<div class="u-col u-act"><i>${["+", "−", "▤", "↺"][i]}</i><span class="u-xs">${a}</span></div>`).join("");
    const tx = [["Deposit", "+₱5,000.00", "ok", "Today"], ["Withdrawal", "−₱1,200.00", "", "Yesterday"], ["Deposit", "+₱10,000.00", "ok", "Nov 28"], ["Withdrawal", "−₱350.00", "", "Nov 27"]]
      .map((t) => `<div class="u-row"><i class="u-ic ${t[2] ? "ok" : "wn"}">${t[2] ? "+" : "−"}</i><div class="u-f1"><b>${t[0]}</b><div class="u-m u-xs">${t[3]}</div></div><b class="${t[2] ? "u-ok" : ""}">${t[1]}</b></div>`).join("");
    return `${stat}<div class="u-body u-col"><div class="u-row u-sp"><div class="u-col"><span class="u-m u-xs">Welcome back</span><b>My accounts</b></div><i class="u-av"></i></div>
      <div class="u-acct u-col"><span class="u-xs">Savings account</span><b class="u-big u-bal">₱48,250.00</b><div class="u-row u-sp"><span class="u-xs">•••• 4821</span><span class="u-xs">Available balance</span></div></div>
      <div class="u-row u-sp">${act}</div><div class="u-row u-sp"><b>Recent transactions</b><span class="u-m u-xs">See all</span></div>${tx}</div>`;
  },
  /* Inventory: orange business dashboard with stock levels */
  inventory() {
    const rows = [["Product A", "SKU-1042", "Beverages", 82, "ok", "In stock"], ["Product B", "SKU-1043", "Snacks", 14, "wn", "Low stock"], ["Product C", "SKU-1044", "Household", 56, "ok", "In stock"], ["Product D", "SKU-1045", "Beverages", 0, "bad", "Out of stock"], ["Product E", "SKU-1046", "Snacks", 38, "ok", "In stock"]]
      .map((r) => `<div class="u-tr" style="--cols:1fr 4.6em 4.8em 22% 5.6em"><b>${r[0]}</b><span class="u-m u-xs">${r[1]}</span><span class="u-m">${r[2]}</span><div class="u-track ${r[4]}"><i style="width:${Math.max(r[3], 3)}%"></i></div>${ch(r[5], r[4])}</div>`).join("");
    return `${topbar("Inventory", `<div class="u-inp u-w30"><span class="u-m u-xs">Search products</span></div><span class="u-btn">Add product</span>`)}
      <div class="u-body u-row u-top0">${side(["Overview", "Products", "Stock levels", "Reports"], 1)}
        <div class="u-col u-f1"><div class="u-row">${kpi("Products", "248", "8 categories")}${kpi("Low stock", "12", "Needs restock", "u-wn")}${kpi("Out of stock", "3", "Unavailable", "u-bd")}</div>
          <div class="u-tr u-m u-xs" style="--cols:1fr 4.6em 4.8em 22% 5.6em"><span>Product</span><span>SKU</span><span>Category</span><span>Quantity</span><span>Status</span></div>${rows}</div></div>`;
  },
  /* Payroll: rose HR workspace with profile, hours and payslip */
  payroll() {
    const emp = [["Employee 001", "Operations"], ["Employee 002", "Finance"], ["Employee 003", "Sales"], ["Employee 004", "Support"]]
      .map((e, i) => `<div class="u-row u-emp${i === 1 ? " sel" : ""}"><i class="u-av"></i><div class="u-f1 u-col"><b>${e[0]}</b><span class="u-xs u-m">${e[1]}</span></div></div>`).join("");
    const days = [8, 8, 7.5, 8, 8].map((h, i) => `<div class="u-col u-day"><i style="--h:${h * 11}%"></i><span class="u-xs u-m">${"MTWTF"[i]}</span></div>`).join("");
    const ln = (l, v, c = "") => `<div class="u-row u-sp"><span class="u-m">${l}</span><b class="${c}">${v}</b></div>`;
    const hist = [["Nov 2026", "Paid"], ["Oct 2026", "Paid"]].map((h) => `<div class="u-row u-sp"><span>${h[0]}</span>${ch(h[1], "ok")}</div>`).join("");
    return `${topbar("Payroll", `<div class="u-inp u-w30"><span class="u-m u-xs">Search employee</span></div><span class="u-btn">Add employee</span>`)}
      <div class="u-body u-row u-top0"><div class="u-col u-w30">${emp}</div>
        <div class="u-col u-f1"><div class="u-pn u-row"><i class="u-av big"></i><div class="u-f1 u-col"><b>Employee 002</b><span class="u-xs u-m">Finance · ID 0002</span></div>${ch("Active", "ok")}</div>
          <div class="u-row u-top0"><div class="u-pn u-col u-f1"><span class="u-m u-xs">Hours this week · 39.5</span><div class="u-days">${days}</div></div>
            <div class="u-pn u-col u-f1"><b>Payslip · Nov 2026</b>${ln("Basic salary", "₱28,000")}${ln("Allowances", "+₱3,500", "u-ok")}${ln("Deductions", "−₱2,870", "u-bd")}<div class="u-rule"></div>${ln("Net pay", "₱28,630")}</div></div>
          <div class="u-pn u-col"><span class="u-m u-xs">Payroll history</span>${hist}</div></div></div>`;
  },
  /* Hotel: warm gold hospitality, room categories, reservation summary */
  hotel() {
    const room = (n, p, c, g) => `<div class="u-pn u-col u-rm"><i style="background:${g}"></i><b>${n}</b><span class="u-xs u-m">${c}</span><div class="u-row u-sp"><b>₱${p}<span class="u-m u-xs"> / night</span></b>${ch("Available", "ok")}</div></div>`;
    const cal = ["12", "13", "14", "15", "16", "17", "18"].map((d, i) => `<div class="u-cd${i < 3 ? " on" : i === 3 ? " end" : ""}"><span class="u-xs u-m">${"MTWTFSS"[i]}</span><b>${d}</b></div>`).join("");
    return `${topbar("Hotel Reservations", `${ch("Rooms", "ac")}${ch("Guests")}${ch("Reservations")}`, "H")}
      <div class="u-banner hot"><b class="u-big">Find a room</b><div class="u-row u-search"><div class="u-inp u-f1"><span class="u-xs u-m">Check-in</span><b>12 Jan</b></div><div class="u-inp u-f1"><span class="u-xs u-m">Check-out</span><b>15 Jan</b></div><div class="u-inp u-f1"><span class="u-xs u-m">Guests</span><b>2 Adults</b></div><span class="u-btn">Check availability</span></div></div>
      <div class="u-body u-row u-top0"><div class="u-col u-f1"><div class="u-cals">${cal}</div><div class="u-row">${room("Standard", "2,800", "1 queen bed", "linear-gradient(135deg,#d9c9a8,#a8916a)")}${room("Deluxe", "4,200", "1 king bed", "linear-gradient(135deg,#c9b27a,#8c7236)")}</div></div>
        <div class="u-pn u-col u-w36"><div class="u-row u-sp"><b>Reservation</b>${ch("Pending", "wn")}</div><div class="u-row u-sp"><span class="u-m">Guest</span>${sk(40)}</div><div class="u-row u-sp"><span class="u-m">Room</span><b>Deluxe</b></div><div class="u-row u-sp"><span class="u-m">Nights</span><b>3</b></div><div class="u-rule"></div>
          <div class="u-row u-sp"><b>Total</b><b class="u-big">₱12,600</b></div><span class="u-btn u-full">Confirm booking</span></div></div>`;
  },
  /* Enrollment: school green, stepper, subject schedule */
  enroll() {
    const sub = [["CS 201", "Data Structures", "3", "MWF 9:00", 1], ["CS 202", "Database Systems", "3", "TTh 10:30", 1], ["MATH 201", "Discrete Mathematics", "3", "MWF 1:00", 1], ["ENG 102", "Technical Writing", "3", "TTh 2:00", 0]]
      .map((s) => `<div class="u-tr" style="--cols:1.2em 4.4em 1fr 2.6em 6.4em"><i class="u-ck${s[4] ? " on" : ""}"></i><b class="u-xs">${s[0]}</b><span>${s[1]}</span><span class="u-m">${s[2]}</span><span class="u-m u-xs">${s[3]}</span></div>`).join("");
    const step = (n, t, st) => `<div class="u-step ${st}"><i>${st === "done" ? "✓" : n}</i><span>${t}</span></div>`;
    return `${topbar("Student Enrollment", `${ch("A.Y. 2026–2027", "ac")}`)}
      <div class="u-body u-col"><div class="u-steps">${step(1, "Student info", "done")}<hr>${step(2, "Subjects", "on")}<hr>${step(3, "Review", "")}</div>
        <div class="u-pn u-row"><i class="u-av big"></i><div class="u-f1 u-col"><b>Student record</b><span class="u-xs u-m">BS Computer Science · 2nd year</span></div>${ch("Registered", "ok")}</div>
        <div class="u-tr u-m u-xs" style="--cols:1.2em 4.4em 1fr 2.6em 6.4em"><span></span><span>Code</span><span>Subject</span><span>Units</span><span>Schedule</span></div>${sub}
        <div class="u-row u-sp u-foot"><span><b>9 units</b> <span class="u-m u-xs">selected</span></span><span class="u-btn">Enroll</span></div></div>`;
  },
  /* POS: retail red, product grid, cart, payment, receipt */
  pos() {
    const col = ["#e5484d", "#e0832a", "#c9a227", "#2a9d5c", "#2f7de1", "#7c5cf0", "#c2457e", "#0ea5c6"];
    const items = col.map((c, i) => `<div class="u-pn u-col u-tile"><i style="background:linear-gradient(135deg,${c},color-mix(in srgb,${c} 50%,#000))"></i>${sk(75)}<b class="u-xs">₱${[45, 80, 120, 65, 95, 30, 150, 55][i]}</b></div>`).join("");
    const ln = (q, p) => `<div class="u-row u-sp">${sk(44)}<span class="u-m u-xs">${q}</span><b>${p}</b></div>`;
    return `${topbar("Point of Sale", `<span class="u-m u-xs">Cashier 01</span>${ch("Open", "ok")}`)}
      <div class="u-body u-row u-top0"><div class="u-col u-f1"><div class="u-row">${ch("All", "ac")}${ch("Drinks")}${ch("Food")}${ch("Others")}</div><div class="u-tiles">${items}</div></div>
        <div class="u-pn u-col u-w36"><b>Current order</b>${ln("x2", "₱90")}${ln("x1", "₱120")}${ln("x3", "₱195")}<div class="u-rule"></div>
          <div class="u-row u-sp"><span class="u-m">Total</span><b class="u-big">₱405</b></div>
          <div class="u-seg"><span class="on">Cash</span><span>Card</span></div><span class="u-btn u-full">Charge ₱405</span></div></div>
      <div class="u-receipt"><b class="u-xs">RECEIPT</b>${sk(80)}${sk(60)}${sk(70)}<div class="u-rule"></div><div class="u-row u-sp"><span class="u-xs">TOTAL</span><b class="u-xs">₱405</b></div></div>`;
  },
  /* Tasks: mobile productivity, progress ring, priorities */
  tasks() {
    const t = [["High", "bad", "Today", 0], ["Medium", "wn", "Tomorrow", 0], ["Low", "ac", "Fri", 0], ["Medium", "wn", "Done", 1]]
      .map((x, i) => `<div class="u-pn u-row u-task ${x[1]}"><i class="u-ck${x[3] ? " on" : ""}"></i><div class="u-f1 u-col">${sk(74 - i * 9, x[3] ? "done" : "")}<span class="u-m u-xs">Due ${x[2]}</span></div>${ch(x[0], x[1])}</div>`).join("");
    return `${stat}<div class="u-body u-col"><div class="u-row u-sp"><div class="u-col"><span class="u-m u-xs">Project</span><b>Semester tasks</b></div><i class="u-av"></i></div>
      <div class="u-pn u-row u-prog"><div class="u-ring"><b>68%</b></div><div class="u-f1 u-col"><b>Overall progress</b><span class="u-m u-xs">11 of 16 tasks done</span><div class="u-track"><i style="width:68%"></i></div></div></div>
      <div class="u-row">${ch("All", "ac")}${ch("Today")}${ch("Upcoming")}${ch("Done")}</div>${t}</div>`;
  }
};

/* Live embed of the Lakbay app: a desktop monitor and an iPhone, each a real iframe of the same app at its own breakpoint */
const liveSrc = (mode, paused) => `airline/index.html?embed=${mode}&theme=${root.dataset.theme === "light" ? "light" : "dark"}${paused ? "&paused=1" : ""}`;
/* Three-device showcase. Bodies are a front face plus stacked slices (real thickness); each screen is a live iframe at its own breakpoint */
const SL = (n, cls) => Array.from({ length: n }, (_, k) => `<i class="sl${cls && k === n - 1 ? " " + cls : ""}" style="--k:${k + 1}"></i>`).join("");
const lite = !!(navigator.connection && navigator.connection.saveData) || (navigator.hardwareConcurrency || 8) <= 2 || (navigator.deviceMemory || 8) <= 2 || !(window.CSS && CSS.supports("transform-style", "preserve-3d")) || (matchMedia("(pointer: coarse)").matches && Math.min(screen.width, innerWidth) <= 900);
const TRIO = { desktop: ["Desktop", 1440, "desktop layout"], tablet: ["iPad", 820, "iPad layout"], phone: ["iPhone", 390, "iPhone layout"] };
const screen3 = (d, eager) => `<div class="scr3"><div class="lv" data-w="${TRIO[d][1]}"><iframe title="Lakbay flight booking app, ${TRIO[d][2]}" data-mode="${d}" tabindex="-1"></iframe></div></div>`;
const SV = (b) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${b}</svg>`;
const ICON3 = {
  desktop: SV('<rect x="2.5" y="3.5" width="19" height="12.5" rx="2"/><path d="M9 20.5h6M12 16v4.5"/>'),
  tablet: SV('<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><path d="M11 18.5h2"/>'),
  phone: SV('<rect x="7.5" y="2.5" width="9" height="19" rx="2.5"/><path d="M11 5.5h2"/>')
};
const hit = (d) => `<button type="button" class="hit" data-d="${d}" aria-label="Show the ${TRIO[d][0]} view"></button>`;
const liveHTML = () => `<div class="trio-wrap"><div class="trio${lite ? " lite" : ""}" data-focus="desktop"><div class="trio-rig">
  <i class="gs gs-m"></i><i class="gs gs-t"></i><i class="gs gs-p"></i>
  <div class="dv dv-mon on" data-d="desktop">
    <div class="bs">${SL(5, "top")}</div><div class="nk">${SL(5)}</div>
    <div class="face">${screen3("desktop", 1)}<i class="chin"></i>${hit("desktop")}</div>${SL(10)}
  </div>
  <div class="dv dv-pad" data-d="tablet">
    <div class="face">${screen3("tablet", !lite)}<i class="cam"></i>${hit("tablet")}</div>${SL(6)}
    <i class="sb r" style="top:14%;height:6%"></i><i class="sb r" style="top:22%;height:6%"></i><i class="sb t"></i>
  </div>
  <div class="dv dv-phn" data-d="phone">
    <div class="face">${screen3("phone", !lite)}<i class="isl"></i>${hit("phone")}</div>${SL(7)}
    <i class="sb l" style="top:13%;height:3.2%"></i><i class="sb l" style="top:19%;height:6.5%"></i><i class="sb l" style="top:27%;height:6.5%"></i><i class="sb r" style="top:23%;height:10%"></i>
  </div>
</div></div>
<div class="trio-tabs" role="group" aria-label="Choose a device">${Object.keys(TRIO).map((d) => `<button type="button" data-d="${d}" aria-pressed="${d === "desktop"}" aria-label="${TRIO[d][0]}" title="${TRIO[d][0]}">${ICON3[d]}</button>`).join("")}</div></div>`;
let trioPick = "desktop";
const pauseFrame = (f, on) => { try { f.contentWindow.postMessage({ type: "lakbay-pause", on }, "*"); } catch (e) {} };
function loadFrame(f, inDialog, on) {
  if (!f.getAttribute("src")) {
    f.addEventListener("load", () => pauseFrame(f, !(inDialog && f.closest(".dv").classList.contains("on"))));   // state may have changed while it loaded
    f.src = liveSrc(f.dataset.mode, !(inDialog && on));
  }
}
/* Load the desktop screen first, the others when the browser is idle; nothing loads until the showcase is near the viewport */
const trioIO = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((en) => {
  if (!en.isIntersecting) return; trioIO.unobserve(en.target); wakeTrio(en.target.closest(".trio-wrap") || en.target);
}), { rootMargin: "300px" }) : null;
function wakeTrio(wrap) {
  const inDlg = !!wrap.closest(".pd3-dev");
  const fr = [...wrap.querySelectorAll(".dv iframe")];
  fr.sort((a, b) => (b.closest(".dv").classList.contains("on") ? 1 : 0) - (a.closest(".dv").classList.contains("on") ? 1 : 0));
  fr.forEach((f, k) => {
    const go = () => loadFrame(f, inDlg, f.closest(".dv").classList.contains("on"));
    if (k === 0) go(); else if (lite) return; else setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 1500 }) : go()), 600 * k);
  });
}
function trioFocus(wrap, d) {
  const tr = wrap.querySelector(".trio"); if (!tr || !TRIO[d]) return;
  const inDlg = !!wrap.closest(".pd3-dev");
  tr.dataset.focus = d; trioPick = d;
  tr.querySelectorAll(".dv").forEach((dv) => {
    const on = dv.dataset.d === d; dv.classList.toggle("on", on);
    const f = dv.querySelector("iframe"); if (!f) return;
    if (on && !f.getAttribute("src")) loadFrame(f, inDlg, on); else pauseFrame(f, !(inDlg && on));
  });
  wrap.querySelectorAll(".trio-tabs button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.d === d)));
}
const lvRO = new ResizeObserver((es) => es.forEach((e) => { const f = e.target.firstElementChild, w = +e.target.dataset.w; if (f && e.contentRect.width) { f.style.width = w + "px"; f.style.height = (e.contentRect.height / (e.contentRect.width / w)) + "px"; f.style.transform = `scale(${e.contentRect.width / w})`; } }));
new MutationObserver(() => document.querySelectorAll(".lv:not([data-o])").forEach((el) => { el.dataset.o = 1; lvRO.observe(el); })).observe(document.body, { childList: true, subtree: true });
function deviceHTML(type, scene, title) {
  const scr = (s, ph) => `<div class="d-screen"><div class="scr"><div class="sc${ph ? " ph" : ""}">${SCENES[s]()}</div></div></div>`;
  if (type === "live") return liveHTML();
  if (type === "duo") return `<div class="device d-duo"><div class="d-laptop"><div class="d-lid">${scr(scene)}</div><div class="d-base"></div></div><div class="d-phone">${scr("boarding", 1)}<i class="d-isl"></i></div></div>`;
  if (type === "laptop") return `<div class="device d-laptop"><div class="d-lid">${scr(scene)}</div><div class="d-base"></div></div>`;
  if (type === "monitor") return `<div class="device d-monitor"><div class="d-lid">${scr(scene)}</div><div class="d-neck"></div><div class="d-foot"></div></div>`;
  if (type === "window") return `<div class="device d-window"><div class="d-bar"><i></i><i></i><i></i><span>${esc(title)}</span></div>${scr(scene)}</div>`;
  return `<div class="device d-phone">${scr(scene, 1)}<i class="d-isl"></i></div>`;
}
/* Card banner for the live project: destination photos, routes and a boarding pass in HTML/CSS/SVG.
   The real app opens large from the dialog. Swap a photo by changing its id in PICS. */
const bannerHTML = () => {
  const PICS = [ /* city, code, flight time from MNL, Unsplash id, fallback colour */
    ["Tokyo", "HND", "4h 30m", "photo-1754379446407-215d8afdd1ff", "#7a2a3a"],
    ["Dubai", "DXB", "9h 45m", "photo-1749273858638-ea678cb48e94", "#8a6a3a"],
    ["Maldives", "MLE", "1 stop", "photo-1514282401047-d79a71a590e8", "#1a6a7a"],
    ["Paris", "CDG", "1 stop", "photo-1502602898657-3e91760cbb34", "#3b4a6b"]
  ];
  const url = (id, w) => `url('https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70')`;
  const route = "M24 66 Q150 -4 300 40 T576 28";
  const stops = [[24, 66, "MNL"], [168, 23, "SIN"], [300, 40, "DXB"], [438, 54, "LHR"], [576, 28, "JFK"]];
  return `<div class="bn" aria-hidden="true">
    <div class="bn-bg">${PICS.map((p, i) => `<i style="background-image:${url(p[3], 1200)};--n:${i}"></i>`).join("")}</div>
    <div class="bn-head">
      <div class="bn-copy">
        <div class="bn-logo"><i></i>Lakbay</div>
        <h4>Every journey starts <em>with a lakbay.</em></h4>
        <p>Search, compare, pick a seat and fly. A full flight booking app, running live in your browser.</p>
        <ul class="bn-chips"><li>Live seat maps</li><li>PDF boarding passes</li><li>20 travel guides</li></ul>
      </div>
      <div class="bn-pass">
        <div class="bn-pass-top"><span>Boarding pass</span><b>DEMO</b></div>
        <div class="bn-route"><span><strong>MNL</strong>Manila</span><svg viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="M21 12c0-.8-.7-1.5-1.5-1.5H15L10 3H8l2.500 7.500H5.500L4 8.500H2.500L3.500 12l-1 3.500H4l1.500-2h5L8 21h2l5-7.500h4.500c.8 0 1.500-.7 1.500-1.500z"/></svg><span><strong>HND</strong>Tokyo</span></div>
        <div class="bn-grid"><span>Gate<b>B12</b></span><span>Seat<b>3C</b></span><span>Class<b>Business</b></span></div>
        <div class="bn-ok"><i></i>Seat 3C reserved</div>
        <i class="bn-bars"></i>
      </div>
    </div>
    <div class="bn-sky">
      <svg viewBox="0 0 600 96" preserveAspectRatio="xMidYMid meet">
        <path d="${route}" fill="none" stroke="#f6b95b" stroke-width="7" stroke-linecap="round" opacity=".16"/>
        <path class="bn-arc" d="${route}" fill="none" stroke="#ffd48a" stroke-width="1.6" stroke-dasharray="3 6" stroke-linecap="round"/>
        ${stops.map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="9" fill="#fff" opacity=".16"/><circle cx="${x}" cy="${y}" r="4.500" fill="${c === "MNL" ? "#f6b95b" : "#fff"}"/><rect class="bn-code" x="${x - 17}" y="${y + 11}" width="34" height="16" rx="8"/><text x="${x}" y="${y + 22.5}" text-anchor="middle">${c}</text>`).join("")}
        <g class="bn-plane"><path fill="#fff" transform="rotate(0) scale(1.1) translate(-12 -12)" d="M21 12c0-.8-.7-1.5-1.5-1.5H15L10 3H8l2.500 7.500H5.500L4 8.500H2.500L3.500 12l-1 3.500H4l1.500-2h5L8 21h2l5-7.500h4.500c.8 0 1.500-.7 1.500-1.500z"/><animateMotion dur="9s" repeatCount="indefinite" rotate="auto" path="${route}"/></g>
      </svg>
    </div>
    <ul class="bn-dests">${PICS.map(([city, code, time, id, tint]) => `<li style="background-color:${tint}"><i style="background-image:${url(id, 400)}"></i><em>${time}</em><b>${city}</b><span>Manila → ${code}</span></li>`).join("")}</ul>
    <div class="bn-foot">
      <ul class="bn-stats"><li><b>414</b>airports</li><li><b>103</b>airlines</li><li><b>39</b>aircraft</li><li><b>4</b>cabins</li><li><b>20</b>guides</li></ul>
      <span class="bn-cta">▶ Open live demo</span>
    </div>
  </div>`;
};
const stageHTML = (i) => {
  const p = CONFIG.projects[i], [dev, scene] = LOOK[i];
  return `<span class="prev-tag">${LOOK[i][0] === "live" ? "Live app" : "Interface preview"}</span><div class="float">${dev === "live" ? bannerHTML() : deviceHTML(dev, scene, p.name)}</div>`;
};

/* ===== Live demos: one per project, same order as CONFIG.projects ===== */
const money = (n) => "₱" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
const dmChip = (t, c = "") => `<span class="dm-chip ${c}">${t}</span>`;
const inVal = (s, n, d = "") => esc(s.in && n in s.in ? s.in[n] : d);
const dmErr = (s) => s.err ? `<div class="dm-err">${esc(s.err)}</div>` : "";

/* Tiny runner: state, a view that returns HTML, and actions triggered by data-a buttons */
function app(host, s, view, acts) {
  const draw = () => { host.innerHTML = view(s); };
  const save = () => { s.in = {}; host.querySelectorAll("[name]").forEach((x) => { s.in[x.name] = x.value; }); };
  host.onclick = (e) => {
    const b = e.target.closest("[data-a]");
    if (!b || b.disabled) return;
    save(); s.err = ""; acts[b.dataset.a](b.dataset.v, s); draw();
  };
  host.onkeydown = (e) => {
    e.stopPropagation(); // typing must not trigger the dialog's arrow-key navigation
    const a = e.target.dataset && e.target.dataset.enter;
    if (e.key !== "Enter" || !a) return;
    e.preventDefault();
    const nm = e.target.name;
    save(); s.err = ""; acts[a](e.target.value, s); draw();
    const el = host.querySelector(`[name="${nm}"]`); if (el) el.focus();
  };
  draw();
}

const DEMOS = [
/* 0 Airline */
(h) => {
  const F = [["06:10", "07:35", 2450], ["09:40", "11:05", 2980], ["13:20", "14:45", 3320]];
  const X = ["1B", "2D", "3A", "3F", "4C"];
  app(h, { f: -1, seat: "", ref: "" }, (s) => s.ref
    ? `<div class="dm-done"><b class="dm-big">Booking confirmed</b><span>Ref ${s.ref} · MNL → CEB · ${F[s.f][0]} · Seat ${s.seat}</span><span class="dm-m">Passenger: ${inVal(s, "n") || "Guest"} · Total ${money(F[s.f][2])}</span><button class="dm-btn" data-a="reset">New booking</button></div>`
    : `<h4>Manila → Cebu · 12 Jan</h4>
      ${F.map((f, i) => `<button class="dm-row${s.f === i ? " on" : ""}" data-a="flight" data-v="${i}"><b>${f[0]} → ${f[1]}</b><span class="dm-m">Direct</span><b>${money(f[2])}</b></button>`).join("")}
      <span class="dm-m">Choose a seat</span>
      <div class="dm-seats">${[1, 2, 3, 4].flatMap((r) => [..."ABCDEF"].map((c) => { const id = r + c; return `<button class="dm-seat${s.seat === id ? " on" : ""}" data-a="seat" data-v="${id}"${X.includes(id) ? " disabled" : ""}>${id}</button>`; })).join("")}</div>
      <input name="n" placeholder="Passenger name" value="${inVal(s, "n")}">
      <button class="dm-btn" data-a="book"${s.f < 0 || !s.seat ? " disabled" : ""}>Reserve</button>`,
  { flight: (v, s) => { s.f = +v; }, seat: (v, s) => { s.seat = v; },
    book: (v, s) => { s.ref = "AJ" + Math.floor(1000 + Math.random() * 9000); },
    reset: (v, s) => { s.f = -1; s.seat = ""; s.ref = ""; s.in = {}; } });
},
/* 1 Student Ranking */
(h) => {
  app(h, { desc: true, rows: [["Santos, Maria", 98.2], ["Reyes, Juan", 96.7], ["Cruz, Ana", 95.1], ["Garcia, Luis", 93.8]] }, (s) => {
    const L = s.rows.map((r, i) => ({ r, i })).sort((a, b) => s.desc ? b.r[1] - a.r[1] : a.r[1] - b.r[1]);
    const avg = s.rows.length ? (s.rows.reduce((t, r) => t + r[1], 0) / s.rows.length).toFixed(1) : "–";
    return `<div class="dm-row"><span>${s.rows.length} students · average <b>${avg}</b></span><button class="dm-btn o sm" data-a="sort">${s.desc ? "Highest first ↓" : "Lowest first ↑"}</button></div>
      ${L.map((x, k) => `<div class="dm-row"><b>${k + 1}</b><span style="flex:1">${esc(x.r[0])}</span><b>${x.r[1]}</b><button class="dm-btn o sm" data-a="del" data-v="${x.i}" aria-label="Remove">✕</button></div>`).join("")}
      <div class="dm-add"><input name="n" placeholder="Student name" value="${inVal(s, "n")}" data-enter="add"><input name="g" type="number" min="0" max="100" step="0.1" placeholder="Grade" style="width:90px" value="${inVal(s, "g")}" data-enter="add"><button class="dm-btn" data-a="add">Add</button></div>${dmErr(s)}`;
  }, { sort: (v, s) => { s.desc = !s.desc; }, del: (v, s) => { s.rows.splice(+v, 1); },
    add: (v, s) => { const g = parseFloat(s.in.g), n = s.in.n.trim(); if (!n || isNaN(g) || g < 0 || g > 100) { s.err = "Enter a name and a grade from 0 to 100."; return; } s.rows.push([n, g]); s.in = {}; } });
},
/* 2 Library */
(h) => {
  app(h, { f: "All", log: [], b: [["Clean Code", 0], ["Effective Java", 1], ["Data Structures in Java", 0], ["Database Systems", 0], ["Head First Java", 1]] }, (s) => `
    <div class="dm-tabs">${["All", "Available", "Borrowed"].map((t) => `<button class="dm-btn o sm${s.f === t ? " on" : ""}" data-a="f" data-v="${t}">${t}</button>`).join("")}</div>
    ${s.b.map((b, i) => ({ b, i })).filter((x) => s.f === "All" || (s.f === "Borrowed") === !!x.b[1]).map((x) => `<div class="dm-row"><span style="flex:1">${x.b[0]}</span>${dmChip(x.b[1] ? "Borrowed" : "Available", x.b[1] ? "wn" : "ok")}<button class="dm-btn sm" data-a="t" data-v="${x.i}">${x.b[1] ? "Return" : "Borrow"}</button></div>`).join("")}
    <span class="dm-m">${s.log.slice(-3).reverse().join(" · ") || "No transactions yet"}</span>`,
  { f: (v, s) => { s.f = v; }, t: (v, s) => { const b = s.b[+v]; b[1] = b[1] ? 0 : 1; s.log.push((b[1] ? "Borrowed " : "Returned ") + b[0]); } });
},
/* 3 Banking */
(h) => {
  const mv = (s, d) => { const a = parseFloat(s.in.a); if (!(a > 0)) { s.err = "Enter an amount greater than zero."; return; } if (d < 0 && a > s.bal) { s.err = "Insufficient balance."; return; } s.bal += d * a; s.tx.push([d > 0 ? "Deposit" : "Withdrawal", d * a]); s.in = {}; };
  app(h, { bal: 48250, tx: [] }, (s) => `<div class="dm-done"><span class="dm-m">Savings account · •••• 4821</span><b class="dm-big">${money(s.bal)}</b></div>
    <div class="dm-add"><input name="a" type="number" min="0" placeholder="Amount" value="${inVal(s, "a")}" data-enter="dep"><button class="dm-btn" data-a="dep">Deposit</button><button class="dm-btn o" data-a="wd">Withdraw</button></div>${dmErr(s)}
    ${s.tx.slice(-5).reverse().map((t) => `<div class="dm-row"><span>${t[0]}</span><b style="color:${t[1] > 0 ? "#2fb86b" : "#e5484d"}">${t[1] > 0 ? "+" : "−"}${money(Math.abs(t[1]))}</b></div>`).join("") || '<span class="dm-m">No transactions yet</span>'}`,
  { dep: (v, s) => mv(s, 1), wd: (v, s) => mv(s, -1) });
},
/* 4 Inventory */
(h) => {
  const st = (q) => q <= 0 ? ["Out of stock", "bad"] : q < 15 ? ["Low stock", "wn"] : ["In stock", "ok"];
  app(h, { p: [["Product A", 82], ["Product B", 14], ["Product C", 56], ["Product D", 0]] }, (s) => `
    <span class="dm-m">${s.p.length} products · ${s.p.filter((x) => x[1] < 15).length} need attention</span>
    ${s.p.map((x, i) => `<div class="dm-row"><span style="flex:1">${esc(x[0])}</span>${dmChip(...st(x[1]))}<button class="dm-btn o sm" data-a="q" data-v="${i}:-5">−5</button><b>${x[1]}</b><button class="dm-btn o sm" data-a="q" data-v="${i}:5">+5</button></div>`).join("")}
    <div class="dm-add"><input name="n" placeholder="New product" value="${inVal(s, "n")}" data-enter="add"><input name="q" type="number" min="0" placeholder="Qty" style="width:80px" value="${inVal(s, "q")}" data-enter="add"><button class="dm-btn" data-a="add">Add</button></div>${dmErr(s)}`,
  { q: (v, s) => { const [i, d] = v.split(":").map(Number); s.p[i][1] = Math.max(0, s.p[i][1] + d); },
    add: (v, s) => { const n = s.in.n.trim(), q = parseInt(s.in.q, 10); if (!n || !(q >= 0)) { s.err = "Enter a product name and a quantity."; return; } s.p.push([n, q]); s.in = {}; } });
},
/* 5 Payroll */
(h) => {
  const E = [["Employee 001", "Operations", 25000], ["Employee 002", "Finance", 28000], ["Employee 003", "Sales", 22000]];
  app(h, { e: 1, slip: false }, (s) => {
    const e = E[s.e], al = +inVal(s, "al", 3500) || 0, de = +inVal(s, "de", 2870) || 0;
    return `<div class="dm-tabs">${E.map((x, i) => `<button class="dm-btn o sm${s.e === i ? " on" : ""}" data-a="e" data-v="${i}">${x[0]}</button>`).join("")}</div>
      <div class="dm-row"><b>${e[0]}</b><span class="dm-m">${e[1]} · basic ${money(e[2])}</span></div>
      <div class="dm-add"><input name="al" type="number" min="0" placeholder="Allowances" value="${inVal(s, "al", 3500)}"><input name="de" type="number" min="0" placeholder="Deductions" value="${inVal(s, "de", 2870)}"></div>
      <button class="dm-btn" data-a="go">Compute payslip</button>
      ${s.slip ? `<div class="dm-done"><span class="dm-m">Payslip · ${e[0]}</span><span>Basic ${money(e[2])} + allowances ${money(al)} − deductions ${money(de)}</span><b class="dm-big">Net pay ${money(e[2] + al - de)}</b></div>` : ""}`;
  }, { e: (v, s) => { s.e = +v; s.slip = false; }, go: (v, s) => { s.slip = true; } });
},
/* 6 Hotel */
(h) => {
  app(h, { n: 2, r: [["Standard", 2800, 0], ["Deluxe", 4200, 0], ["Suite", 6500, 0]] }, (s) => `
    <div class="dm-row"><span>Nights</span><span><button class="dm-btn o sm" data-a="n" data-v="-1">−</button> <b>${s.n}</b> <button class="dm-btn o sm" data-a="n" data-v="1">+</button></span></div>
    ${s.r.map((r, i) => `<div class="dm-row"><span style="flex:1"><b>${r[0]}</b><br><span class="dm-m">${money(r[1])} / night</span></span>${r[2] ? `${dmChip("Booked · " + money(r[2]), "wn")}<button class="dm-btn o sm" data-a="out" data-v="${i}">Check out</button>` : `${dmChip("Available", "ok")}<button class="dm-btn sm" data-a="book" data-v="${i}">Book ${money(r[1] * s.n)}</button>`}</div>`).join("")}`,
  { n: (v, s) => { s.n = Math.min(14, Math.max(1, s.n + +v)); }, book: (v, s) => { s.r[+v][2] = s.r[+v][1] * s.n; }, out: (v, s) => { s.r[+v][2] = 0; } });
},
/* 7 Enrollment */
(h) => {
  const S = [["CS 201", "Data Structures", 3], ["CS 202", "Database Systems", 3], ["MATH 201", "Discrete Mathematics", 3], ["ENG 102", "Technical Writing", 3], ["CS 210", "Object-Oriented Programming", 3]];
  app(h, { sel: [], ok: false }, (s) => {
    const u = s.sel.reduce((t, i) => t + S[i][2], 0);
    return s.ok
      ? `<div class="dm-done"><b class="dm-big">Enrolled</b><span>${s.sel.length} subjects · ${u} units · A.Y. 2026–2027</span><button class="dm-btn" data-a="reset">Start over</button></div>`
      : `<span class="dm-m">Pick subjects (max 12 units)</span>
        ${S.map((x, i) => `<button class="dm-row${s.sel.includes(i) ? " on" : ""}" data-a="t" data-v="${i}"><b>${x[0]}</b><span style="flex:1">${x[1]}</span><span class="dm-m">${x[2]} units</span></button>`).join("")}
        <div class="dm-row"><span><b>${u}</b> units selected</span><button class="dm-btn" data-a="go"${u ? "" : " disabled"}>Enroll</button></div>${dmErr(s)}`;
  }, { t: (v, s) => { const i = +v; if (s.sel.includes(i)) s.sel = s.sel.filter((x) => x !== i); else if ((s.sel.length + 1) * 3 > 12) s.err = "Maximum of 12 units reached."; else s.sel.push(i); },
    go: (v, s) => { s.ok = true; }, reset: (v, s) => { s.sel = []; s.ok = false; } });
},
/* 8 Point of Sale */
(h) => {
  const P = [["Coffee", 45], ["Sandwich", 80], ["Burger", 120], ["Juice", 65], ["Cake", 95], ["Water", 30]];
  const tot = (s) => Object.entries(s.c).reduce((t, [i, q]) => t + P[i][1] * q, 0);
  app(h, { c: {}, rc: null }, (s) => {
    const T = tot(s);
    return s.rc
      ? `<div class="dm-done"><b>Receipt</b>${s.rc.l.map((l) => `<span>${l}</span>`).join("")}<span>Total ${money(s.rc.t)} · Cash ${money(s.rc.cash)}</span><b class="dm-big">Change ${money(s.rc.cash - s.rc.t)}</b><button class="dm-btn" data-a="new">New sale</button></div>`
      : `<div class="dm-seats" style="grid-template-columns:repeat(3,1fr)">${P.map((p, i) => `<button class="dm-seat" style="padding:12px 4px;font-size:.8rem" data-a="add" data-v="${i}">${p[0]}<br>${money(p[1])}</button>`).join("")}</div>
        ${Object.keys(s.c).map((i) => `<div class="dm-row"><span style="flex:1">${P[i][0]}</span><button class="dm-btn o sm" data-a="q" data-v="${i}:-1">−</button><b>${s.c[i]}</b><button class="dm-btn o sm" data-a="q" data-v="${i}:1">+</button><b>${money(P[i][1] * s.c[i])}</b></div>`).join("") || '<span class="dm-m">Tap a product to add it</span>'}
        <div class="dm-row"><span>Total</span><b class="dm-big">${money(T)}</b></div>
        <div class="dm-add"><input name="cash" type="number" min="0" placeholder="Cash received" value="${inVal(s, "cash")}" data-enter="pay"><button class="dm-btn" data-a="pay"${T ? "" : " disabled"}>Charge</button></div>${dmErr(s)}`;
  }, { add: (v, s) => { s.c[v] = (s.c[v] || 0) + 1; },
    q: (v, s) => { const [i, d] = v.split(":"); s.c[i] += +d; if (s.c[i] <= 0) delete s.c[i]; },
    pay: (v, s) => { const t = tot(s), cash = parseFloat(s.in.cash); if (!t) return; if (!(cash >= t)) { s.err = "Cash received must cover the total."; return; } s.rc = { t, cash, l: Object.entries(s.c).map(([i, q]) => `${q} × ${P[i][0]}`) }; },
    new: (v, s) => { s.c = {}; s.rc = null; s.in = {}; } });
},
/* 9 Task Management */
(h) => {
  app(h, { f: "All", pr: "Medium", t: [["Finish OOP project", "High", 0], ["Review SQL joins", "Medium", 1], ["Push code to GitHub", "Low", 0]] }, (s) => {
    const d = s.t.filter((x) => x[2]).length, pc = s.t.length ? Math.round((d / s.t.length) * 100) : 0, C = { High: "bad", Medium: "wn", Low: "ok" };
    return `<span class="dm-m">${pc}% done · ${d} of ${s.t.length}</span><div class="dm-bar"><i style="width:${pc}%"></i></div>
      <div class="dm-tabs">${["All", "Active", "Done"].map((t) => `<button class="dm-btn o sm${s.f === t ? " on" : ""}" data-a="f" data-v="${t}">${t}</button>`).join("")}</div>
      ${s.t.map((x, i) => ({ x, i })).filter((o) => s.f === "All" || (s.f === "Done") === !!o.x[2]).map((o) => `<div class="dm-row"><button class="dm-btn o sm" data-a="c" data-v="${o.i}" aria-label="Toggle done">${o.x[2] ? "✓" : "○"}</button><span style="flex:1;${o.x[2] ? "text-decoration:line-through;opacity:.5" : ""}">${esc(o.x[0])}</span>${dmChip(o.x[1], C[o.x[1]])}<button class="dm-btn o sm" data-a="d" data-v="${o.i}" aria-label="Delete">✕</button></div>`).join("")}
      <div class="dm-add"><input name="t" placeholder="New task" value="${inVal(s, "t")}" data-enter="add"><button class="dm-btn o" data-a="p">${s.pr}</button><button class="dm-btn" data-a="add">Add</button></div>${dmErr(s)}`;
  }, { f: (v, s) => { s.f = v; }, c: (v, s) => { s.t[+v][2] ^= 1; }, d: (v, s) => { s.t.splice(+v, 1); },
    p: (v, s) => { s.pr = { High: "Medium", Medium: "Low", Low: "High" }[s.pr]; },
    add: (v, s) => { const t = s.in.t.trim(); if (!t) { s.err = "Type a task first."; return; } s.t.push([t, s.pr, 0]); s.in = {}; } });
}
];
function liveDemo(host) {
  host.innerHTML = '<div class="lv-stage" data-m=""></div>';
  setLiveMode("desktop", true);
}
/* Desktop / iPad / Mobile preview. Desktop fills the stage; iPad is a true 820px layout scaled into an iPad frame; Mobile is a true 390px+ viewport */
function setLiveMode(m, init) {
  const st = document.querySelector(".lv-stage"); if (!st) return;
  document.querySelectorAll(".pd3-bar .lv-seg button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.m === m)));
  if (!init && st.dataset.m === m) return;
  st.dataset.m = m; trioPick = m;
  const src = liveSrc(m);
  if (m === "tablet") st.innerHTML = `<div class="lv-pad"><div class="lv" data-w="820"><iframe title="Lakbay flight booking app, iPad layout" src="${src}" allow="fullscreen"></iframe></div><i class="lv-cam"></i></div>`;
  else if (m === "phone") st.innerHTML = `<div class="lv-phone"><i class="lv-isl"></i><iframe class="lv-main" title="Lakbay flight booking app, mobile layout" src="${src}" allow="fullscreen"></iframe></div>`;
  else st.innerHTML = `<iframe class="lv-main" title="Lakbay flight booking app" src="${src}" allow="fullscreen"></iframe>`;
}
const runDemo = (i) => (LOOK[i][0] === "live" ? liveDemo($("pd-demo")) : DEMOS[i]($("pd-demo")));

/* Project previews: a 3D device scene you can drag, plus a flat live demo */
function initProjects() {
  const dlg = $("project-dlg");
  const pd3 = $("pd3");
  const scene = $("pd3-scene");
  const rig = $("pd3-rig");
  const devEl = $("pd3-dev");
  const hint = $("pd3-hint");
  const n = CONFIG.projects.length;
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const fill = (key, fn) => dlg.querySelectorAll(`[data-f="${key}"]`).forEach(fn);

  let cur = 0, demoFor = -1, live = false, liveTimer = 0;

  /* ---- Rotation: drag or swipe to turn, hover to tilt, idle sway, eases back to front ---- */
  const pos = { x: 0, y: 0 }, tgt = { x: 0, y: 0 };
  let drag = null, hovering = false, amt = 0, raf = 0;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const calm = reducedMotion.matches;
    const idle = !drag && !hovering && !live && !calm;
    amt += ((idle ? 1 : 0) - amt) * 0.04;           // sway fades in and out smoothly
    const k = calm ? 1 : 0.1;
    pos.x += (tgt.x - pos.x) * k;
    pos.y += (tgt.y - pos.y) * k;
    const rx = pos.x + Math.sin(now / 2400) * 2 * amt;
    const ry = pos.y + Math.sin(now / 1800) * 6 * amt;
    rig.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
  }
  const startLoop = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const stopLoop = () => { cancelAnimationFrame(raf); raf = 0; };

  scene.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest("button, a")) return;   // never block the buttons
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, rx: tgt.x, ry: tgt.y, on: false };
  });
  scene.addEventListener("pointermove", (e) => {
    if (drag && e.pointerId === drag.id) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.on && Math.hypot(dx, dy) > 5) {
        drag.on = true;
        scene.setPointerCapture(e.pointerId);
        scene.classList.add("grab");
        hint.classList.add("gone");
      }
      if (drag.on) {
        tgt.y = clamp(drag.ry + dx * 0.35, -40, 40);
        tgt.x = clamp(drag.rx - dy * 0.25, -18, 18);
      }
      return;
    }
    if (e.pointerType === "mouse") {
      const r = scene.getBoundingClientRect();
      hovering = true;
      tgt.y = ((e.clientX - r.left) / r.width - 0.5) * 20;
      tgt.x = (0.5 - (e.clientY - r.top) / r.height) * 10;
    }
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null; hovering = false;
    scene.classList.remove("grab");
    tgt.x = 0; tgt.y = 0;                            // ease back to facing front
  };
  scene.addEventListener("pointerup", endDrag);
  scene.addEventListener("pointercancel", endDrag);
  scene.addEventListener("pointerleave", () => { if (!drag) { hovering = false; tgt.x = 0; tgt.y = 0; } });

  /* ---- 3D view <-> live demo ---- */
  /* The dialog grows from where it was (or from the card that was tapped) into the live app, while the 3D scene zooms toward the viewer */
  const EASE_OUT = "cubic-bezier(0.16, 1, 0.3, 1)";
  let dlgAnim = null;
  function growFrom(rect, after) {
    if (reducedMotion.matches || !rect) return;
    if (dlgAnim) dlgAnim.cancel();
    const dx = rect.left + rect.width / 2 - (after.left + after.width / 2), dy = rect.top + rect.height / 2 - (after.top + after.height / 2);
    const sx = Math.max(rect.width / after.width, 0.08), sy = Math.max(rect.height / after.height, 0.08);
    dlgAnim = dlg.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0, borderRadius: "32px" },
      { opacity: 1, offset: 0.22 },
      { transform: "none", opacity: 1, borderRadius: getComputedStyle(dlg).borderRadius }
    ], { duration: 780, easing: EASE_OUT });
    dlgAnim.onfinish = () => { dlgAnim = null; };
  }
  function setLive(on, fromRect) {
    const before = fromRect || dlg.getBoundingClientRect();
    live = on;
    pd3.classList.toggle("live", on);
    dlg.classList.toggle("is-live", on && LOOK[cur][0] === "live");
    if (!on) { dlg.classList.remove("max"); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
    clearTimeout(liveTimer);
    if (on) {
      tgt.x = 0; tgt.y = 0;                          // device turns to face front while it zooms away
      if (demoFor !== cur) { runDemo(cur); demoFor = cur; }
      liveTimer = setTimeout(stopLoop, 700);
      if (dlg.open && dlg.classList.contains("is-live")) growFrom(before, dlg.getBoundingClientRect());
    } else startLoop();
  }

  function show(i, dir) {
    cur = (i + n) % n;
    const p = CONFIG.projects[cur], [type, sceneName, brand] = LOOK[cur];
    $("pd-count").textContent = `${pad(cur)} / ${String(n).padStart(2, "0")}`;
    pd3.style.setProperty("--pa", brand);
    devEl.innerHTML = deviceHTML(type, sceneName, p.name);   // fresh device, so its entrance animation replays
    if (type === "live") { const w = devEl.querySelector(".trio-wrap"); trioFocus(w, trioPick); wakeTrio(w); }
    fill("kind", (e) => { e.textContent = DEVICE_NAME[type] + " interface"; });
    fill("title", (e) => { e.textContent = p.name; });
    fill("desc", (e) => { e.textContent = p.desc; });
    fill("tags", (e) => { e.innerHTML = p.tags.map((t) => `<span>${esc(t)}</span>`).join(""); });
    fill("link", (a) => { a.hidden = !p.link; if (p.link) a.href = p.link; });
    $("pd3-livetitle").textContent = p.name;
    const isLive = type === "live";
    pd3.classList.toggle("wide", isLive);
    pd3.classList.toggle("has-lv", isLive);
    $("pd3-hint").textContent = isLive ? (matchMedia("(pointer: coarse)").matches ? "Live app · pick a device, then use its screen" : "Live app · pick a device, use its screen, or drag empty space to rotate") : "Drag to rotate · interface preview, not a screenshot";
    dlg.querySelector(".pd3-note").textContent = isLive ? "Lakbay is a web app I built for this project. Airports, airlines and aircraft are real reference data; schedules, fares and seats are simulated. No real bookings." : "A web version of this idea running on sample data. It is not the Java program itself.";
    demoFor = -1;
    tgt.x = 0; tgt.y = 0;
    setLive(false);
    rig.classList.remove("go"); void rig.offsetWidth; rig.classList.add("go");   // replay the cards' entrance
    if (dir && !reducedMotion.matches) {
      scene.animate([{ opacity: 0, transform: `translateX(${dir * 40}px)` }, { opacity: 1, transform: "none" }],
        { duration: 420, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
    }
  }
  const open = (i, srcEl) => {
    const from = srcEl ? srcEl.getBoundingClientRect() : null;
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    show(i, 0);
    dlg.showModal();
    document.documentElement.classList.add("dlg-lock");
    if (LOOK[i][0] === "live") {
      dlg.classList.add("opening");                  // no 3D scene fade here: the window grows straight into the app
      setLive(true, from);
      setTimeout(() => dlg.classList.remove("opening"), 900);
    } else startLoop();
  };

  /* Closing mirrors opening: the dialog shrinks and fades, then really closes */
  let closing = false;
  function shut() {
    if (!dlg.open || closing) return;
    if (reducedMotion.matches) return dlg.close();
    closing = true;
    dlg.classList.add("closing");
    const a = dlg.animate([{ transform: "none", opacity: 1 }, { transform: "scale(0.94) translateY(14px)", opacity: 0 }], { duration: 260, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" });
    a.onfinish = () => { a.cancel(); closing = false; dlg.classList.remove("closing"); dlg.close(); };
  }

  $("pd-prev").addEventListener("click", () => show(cur - 1, -1));
  $("pd-next").addEventListener("click", () => show(cur + 1, 1));
  window.addEventListener("message", (e) => { if (e.data && e.data.type === "lakbay-esc" && dlg.open) shut(); });
  $("pd-close").addEventListener("click", shut);
  $("lv-close").addEventListener("click", shut);
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); shut(); });   // Esc
  const maxBtn = $("lv-max"), fsBtn = $("lv-fs");
  const setMax = (on) => { dlg.classList.toggle("max", on); maxBtn.setAttribute("aria-pressed", String(on)); maxBtn.setAttribute("aria-label", on ? "Restore preview size" : "Maximize preview"); maxBtn.lastElementChild.textContent = on ? "Restore" : "Maximize"; };
  maxBtn.addEventListener("click", () => setMax(!dlg.classList.contains("max")));
  if (dlg.requestFullscreen) {
    fsBtn.hidden = false;
    fsBtn.addEventListener("click", () => { if (document.fullscreenElement) document.exitFullscreen(); else dlg.requestFullscreen().catch(() => setMax(true)); });
    document.addEventListener("fullscreenchange", () => { const on = document.fullscreenElement === dlg; fsBtn.setAttribute("aria-pressed", String(on)); fsBtn.setAttribute("aria-label", on ? "Exit full screen" : "Enter full screen"); fsBtn.lastElementChild.textContent = on ? "Exit full screen" : "Full screen"; });
  }
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) return shut();
    const t = e.target.closest(".trio .hit, .trio-tabs button");
    if (t) return trioFocus(t.closest(".trio-wrap"), t.dataset.d);
    const sg = e.target.closest(".lv-seg button"); if (sg) { setLiveMode(sg.dataset.m); return; }
    if (e.target.closest("[data-demo]")) setLive(true);
  });
  dlg.addEventListener("keydown", (e) => {
    if (live) return;
    if (e.key === "ArrowLeft") show(cur - 1, -1);
    else if (e.key === "ArrowRight") show(cur + 1, 1);
  });
  dlg.addEventListener("close", () => { stopLoop(); devEl.innerHTML = ""; clearTimeout(liveTimer); document.documentElement.classList.remove("dlg-lock"); dlg.classList.remove("is-live", "max", "opening"); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); const lv = document.querySelector(".lv-stage iframe"); if (lv) lv.src = "about:blank"; });

  /* ---- Opening a preview from the flagship or the grid ---- */
  $("projects").addEventListener("click", (e) => {
    const c = e.target.closest(".card");
    if (!c || e.target.closest("a")) return;       // "View code" links keep their own behaviour
    open(Number(c.dataset.i), c.querySelector(".device, .bn") || c);
    if (e.target.closest(".try") && !live) setLive(true);   // "Try the demo" goes straight to the demo
  });

  /* A soft light follows the pointer, and the device tilts a little toward it */
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (finePointer && !reducedMotion.matches) {
    document.querySelectorAll("#project-grid .card").forEach((el) => {
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const x = e.clientX - r.left, y = e.clientY - r.top;
        el.style.setProperty("--mx", x + "px");
        el.style.setProperty("--my", y + "px");
        el.style.setProperty("--ry", ((x / r.width - 0.5) * 7).toFixed(2) + "deg");
        el.style.setProperty("--rx", ((0.5 - y / r.height) * 7).toFixed(2) + "deg");
      });
      el.addEventListener("pointerleave", () => {
        el.style.setProperty("--rx", "0deg");
        el.style.setProperty("--ry", "0deg");
      });
    });
  }

  /* The banner only animates while it is on screen */
  const seen = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("live", e.isIntersecting)), { rootMargin: "80px" });
  document.querySelectorAll(".card").forEach((c) => seen.observe(c));
}


/* ============ Start ============ */
renderContent();
initLoader();
initTheme();
initPortrait();
initNav();
initReveal();
initProgress();
initFilters();
initProjects();
initClock();
initCopyEmail();
initPalette();
initTypingTest();
initShortcuts();
document.addEventListener("visibilitychange", () => document.documentElement.classList.toggle("tab-hidden", document.hidden));
