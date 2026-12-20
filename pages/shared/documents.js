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

// ---------- address ----------
// The open documents are kept in the address, like the list of the todos page
// (?list=): one ?doc= per open document, so that a link can open a single
// document and a reload keeps the open ones.  A document is named after its
// file, without the extension, so that its link survives a reworded title; a
// name that matches no document is ignored.
const PARAM = "doc";

function linkName(item) {
  return item.file.replace(/\.md$/i, "");
}

const asked = new Set(new URLSearchParams(location.search).getAll(PARAM));
const opened = new Set(documents.map(linkName).filter((name) => asked.has(name)));

// Puts the open documents in the address, newest first, and leaves whatever
// else it carries alone; with none open, the address is the plain page.
function syncAddress() {
  const params = new URLSearchParams(location.search);
  params.delete(PARAM);
  for (const item of documents) {
    if (opened.has(linkName(item))) params.append(PARAM, linkName(item));
  }
  const query = params.toString();
  history.replaceState(null, "", `${query ? `?${query}` : location.pathname}${location.hash}`);
}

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

  // The first document on the page that is open, which is where a link arrives.
  let first = null;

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
      const name = linkName(item);
      const isOpen = opened.has(name);
      const card = createCard(`document-${item.file}`, document.createTextNode(item.title), item.html, {
        open: isOpen,
        // the address follows the toggle, so that it can be copied to share what is on screen
        onToggle: (value) => {
          if (value) opened.add(name);
          else opened.delete(name);
          syncAddress();
        },
      });
      if (isOpen && first === null) first = card;
      list.appendChild(card);
    }
    section.appendChild(list);
    groupsEl.appendChild(section);
  }

  // Like an anchor, a link puts the document it opens at the top of the
  // screen, but only when the page was navigated to: on a reload or a step
  // through history the browser restores the position it was left at.
  if (first && performance.getEntriesByType("navigation")[0].type === "navigate") first.scrollIntoView();

  statusEl.textContent = `${documents.length} ${noun}`;
}

render();
