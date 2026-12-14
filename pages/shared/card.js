// An expandable card, shared by the pages that list markdown documents: a
// toggle with the title and, underneath, the rendered markdown, shown in place
// when the toggle is pressed.  A card without a body is just its title.
//
// "$…$" in a body arrives as <span class="math"> (set at build time) and is
// typeset by KaTeX, lazy-loaded from a CDN the first time a card with math is
// expanded, so no other card pays for it.  Should the load fail, the LaTeX
// simply stays on screen as written.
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

// ``title`` is one node, so that the toggle keeps exactly two parts: it and the chevron.
export function createCard(id, title, html) {
  const card = document.createElement("article");
  card.className = "document";

  if (!html) {
    const heading = document.createElement("div");
    heading.className = "document-title";
    heading.appendChild(title);
    card.appendChild(heading);
    return card;
  }

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "document-toggle";
  toggle.setAttribute("aria-controls", id);
  toggle.setAttribute("aria-expanded", "false");
  toggle.appendChild(title);
  const chevron = document.createElement("span");
  chevron.className = "chevron";
  chevron.setAttribute("aria-hidden", "true");
  chevron.textContent = "▸";
  toggle.appendChild(chevron);

  const body = document.createElement("div");
  body.className = "document-body";
  body.id = id;
  body.hidden = true;
  body.innerHTML = html;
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

  card.append(toggle, body);
  return card;
}
