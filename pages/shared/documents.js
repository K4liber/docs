// The manifest is generated at deploy time by pages/scripts/build_documents_manifest.py
// and lists the markdown documents of the section the page is deployed in,
// newest first, each with its body already rendered to HTML.
import { createCard } from "./card.js";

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
    // A lone document needs no count; only a date shared by several documents says how many.
    heading.textContent = group.items.length > 1 ? `${group.when} · ${group.items.length}` : group.when;
    section.appendChild(heading);

    const list = document.createElement("div");
    list.className = "documents";
    for (const item of group.items) {
      list.appendChild(createCard(`document-${item.file}`, document.createTextNode(item.title), item.html));
    }
    section.appendChild(list);
    groupsEl.appendChild(section);
  }

  statusEl.textContent = `${documents.length} ${noun}`;
}

render();
