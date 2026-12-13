// The manifest is generated at deploy time by pages/scripts/build_contemplations_manifest.py
// and lists the contemplations co-located in this directory, newest first,
// each with its body already rendered to HTML.
const contemplations = await fetch("manifest.json", { cache: "no-store" }).then((r) => {
  if (!r.ok) throw new Error(`manifest.json: ${r.status} ${r.statusText}`);
  return r.json();
});

const groupsEl = document.getElementById("groups");
const statusEl = document.getElementById("status");

// ---------- render ----------
const DATE_FMT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

function formatDate(iso) {
  // ISO "YYYY-MM-DD" parses as UTC; build the Date from parts so the label is timezone-safe.
  const [y, m, d] = iso.split("-").map(Number);
  return DATE_FMT.format(new Date(Date.UTC(y, m - 1, d))).replace(" ", "\u00a0");
}

// One card per contemplation: a toggle with the title and, underneath, the
// rendered markdown, shown in place when the toggle is pressed.
function renderContemplation(item) {
  const bodyId = `contemplation-${item.file}`;

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "contemplation-toggle";
  toggle.setAttribute("aria-controls", bodyId);
  toggle.setAttribute("aria-expanded", "false");
  toggle.textContent = item.title;
  const chevron = document.createElement("span");
  chevron.className = "chevron";
  chevron.setAttribute("aria-hidden", "true");
  chevron.textContent = "▸";
  toggle.appendChild(chevron);

  const body = document.createElement("div");
  body.className = "contemplation-body";
  body.id = bodyId;
  body.hidden = true;
  body.innerHTML = item.html;
  // Links open in a new tab, like the links everywhere else on the site.
  for (const link of body.querySelectorAll("a")) {
    link.target = "_blank";
    link.rel = "noopener";
  }

  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    body.hidden = !open;
    if (open) renderMath(body);
  });

  const card = document.createElement("article");
  card.className = "contemplation";
  card.append(toggle, body);
  return card;
}

function render() {
  groupsEl.innerHTML = "";

  // manifest is already newest-first; group consecutive entries that share a date
  const groups = [];
  for (const item of contemplations) {
    const last = groups[groups.length - 1];
    if (last && last.date === item.date) last.items.push(item);
    else groups.push({ date: item.date, items: [item] });
  }

  for (const group of groups) {
    const section = document.createElement("section");
    section.className = "group";

    const heading = document.createElement("h2");
    heading.textContent = `${formatDate(group.date)} · ${group.items.length}`;
    section.appendChild(heading);

    const list = document.createElement("div");
    list.className = "contemplations";
    for (const item of group.items) {
      list.appendChild(renderContemplation(item));
    }
    section.appendChild(list);
    groupsEl.appendChild(section);
  }

  statusEl.textContent = `${contemplations.length} contemplations`;
}

// ---------- math ----------
// "$…$" in a contemplation arrives as <span class="math"> (set at build
// time) and is typeset by KaTeX, lazy-loaded from a CDN the first time a
// contemplation with math is expanded, so no other contemplation pays for it.
// Should the load fail, the LaTeX simply stays on screen as written.
const KATEX = "https://cdn.jsdelivr.net/npm/katex@0.19.1/dist";

let katexModule = null;
function loadKatex() {
  if (!katexModule) {
    katexModule = (async () => {
      const stylesheet = document.createElement("link");
      stylesheet.rel = "stylesheet";
      stylesheet.href = `${KATEX}/katex.min.css`;
      document.head.appendChild(stylesheet);
      return (await import(`${KATEX}/katex.min.mjs`)).default;
    })();
  }
  return katexModule;
}

async function renderMath(container) {
  // KaTeX replaces the content of a span, so each one is typeset only once.
  const spans = [...container.querySelectorAll(".math")].filter((span) => !span.querySelector(".katex"));
  if (spans.length === 0) return;
  try {
    const katex = await loadKatex();
    for (const span of spans) {
      const display = span.classList.contains("math--display");
      // strip the delimiters: "$x$" -> "x", "$$x$$" -> "x"
      const tex = span.textContent.slice(display ? 2 : 1, display ? -2 : -1);
      katex.render(tex, span, { displayMode: display, throwOnError: false });
    }
  } catch (error) {
    console.error(error);
  }
}

render();
