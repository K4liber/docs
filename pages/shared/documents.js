// The manifest is generated at deploy time by pages/scripts/build_documents_manifest.py
// and lists the markdown documents of the section the page is deployed in,
// newest first, each with its body already rendered to HTML.
const documents = await fetch("manifest.json", { cache: "no-store" }).then((r) => {
  if (!r.ok) throw new Error(`manifest.json: ${r.status} ${r.statusText}`);
  return r.json();
});

const groupsEl = document.getElementById("groups");
const statusEl = document.getElementById("status");
// What the page calls its documents in the status line, e.g. "3 jobs"; its shell sets it as <main data-noun>.
const noun = document.querySelector("main").dataset.noun;

// ---------- render ----------
const DATE_FMT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const MONTH_FMT = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" });

function formatDate(iso) {
  // ISO "YYYY-MM-DD" parses as UTC; build the Date from parts so the label is timezone-safe.
  const [y, m, d] = iso.split("-").map(Number);
  return DATE_FMT.format(new Date(Date.UTC(y, m - 1, d))).replace(" ", "\u00a0");
}

function formatMonth(iso) {
  // same for "YYYY-MM", dated to its first day
  const [y, m] = iso.split("-").map(Number);
  return MONTH_FMT.format(new Date(Date.UTC(y, m - 1, 1))).replace(" ", "\u00a0");
}

// A document is dated to a day, "13 Dec 2026", or spans months, "Jan 2020 –
// Apr 2021", the end being open while it is still running: "Apr 2024 – present".
function formatWhen(item) {
  if (item.end === undefined) return formatDate(item.date);
  const end = item.end === null ? "present" : formatMonth(item.end);
  return `${formatMonth(item.date)} – ${end}`;
}

// One card per document: a toggle with the title and, underneath, the
// rendered markdown, shown in place when the toggle is pressed.
function renderDocument(item) {
  const bodyId = `document-${item.file}`;

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "document-toggle";
  toggle.setAttribute("aria-controls", bodyId);
  toggle.setAttribute("aria-expanded", "false");
  toggle.textContent = item.title;
  const chevron = document.createElement("span");
  chevron.className = "chevron";
  chevron.setAttribute("aria-hidden", "true");
  chevron.textContent = "▸";
  toggle.appendChild(chevron);

  const body = document.createElement("div");
  body.className = "document-body";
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
  card.className = "document";
  card.append(toggle, body);
  return card;
}

function render() {
  groupsEl.innerHTML = "";

  // manifest is already newest-first; group consecutive entries that share a date
  const groups = [];
  for (const item of documents) {
    const when = formatWhen(item);
    const last = groups[groups.length - 1];
    if (last && last.when === when) last.items.push(item);
    else groups.push({ when, items: [item] });
  }

  for (const group of groups) {
    const section = document.createElement("section");
    section.className = "group";

    const heading = document.createElement("h2");
    heading.textContent = `${group.when} · ${group.items.length}`;
    section.appendChild(heading);

    const list = document.createElement("div");
    list.className = "documents";
    for (const item of group.items) {
      list.appendChild(renderDocument(item));
    }
    section.appendChild(list);
    groupsEl.appendChild(section);
  }

  statusEl.textContent = `${documents.length} ${noun}`;
}

// ---------- math ----------
// "$…$" in a document arrives as <span class="math"> (set at build time) and
// is typeset by KaTeX, lazy-loaded from a CDN the first time a document with
// math is expanded, so no other document pays for it.  Should the load fail,
// the LaTeX simply stays on screen as written.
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
