import { decodeVector, dotProduct, loadExtractor } from "../shared/semantic-search.js";

// The manifest is generated at deploy time by pages/scripts/build_memes_manifest.py
// and lists the memes co-located in this directory, newest first.
const memes = await fetch("manifest.json", { cache: "no-store" }).then((r) => {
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

function render(results) {
  groupsEl.innerHTML = "";

  // manifest is already newest-first; group consecutive entries that share a date
  const groups = results ? [{ items: results }] : [];
  for (const item of results ? [] : memes) {
    const last = groups[groups.length - 1];
    if (last && last.date === item.date) last.items.push(item);
    else groups.push({ date: item.date, items: [item] });
  }

  for (const group of groups) {
    const section = document.createElement("section");
    section.className = "group";

    const heading = document.createElement("h2");
    heading.textContent = results ? "Best matches first" : `${formatDate(group.date)} · ${group.items.length}`;
    section.appendChild(heading);

    const list = document.createElement("div");
    list.className = "memes";
    for (const item of group.items) {
      const link = document.createElement("a");
      link.href = item.file;
      link.target = "_blank";
      link.rel = "noopener";
      const img = document.createElement("img");
      img.src = item.file;
      img.alt = item.description || `Meme from ${formatDate(item.date)}`;
      img.loading = "lazy";
      img.decoding = "async";
      link.appendChild(img);
      list.appendChild(link);
    }
    section.appendChild(list);
    groupsEl.appendChild(section);
  }

  statusEl.textContent = `${memes.length} memes`;
}

render();

const search = document.getElementById("search");
let extractorPromise;
let timer;
let run = 0;

async function rank(query, current) {
  const phrase = query.toLowerCase().replace(/\s+/g, " ");
  const matches = memes.filter((item) => item.content.includes(phrase));
  render(matches);
  statusEl.textContent = `${matches.length} text matches · loading semantic search…`;
  try {
    extractorPromise ??= loadExtractor();
    const extractor = await extractorPromise;
    if (current !== run) return;
    const { data } = await extractor(query, { pooling: "mean", normalize: true });
    if (current !== run) return;
    const ranked = memes.map((item) => ({
      item,
      score: dotProduct(item.vector, data) + (item.content.includes(phrase) ? 0.35 : 0),
    }));
    ranked.sort((a, b) => b.score - a.score);
    render(ranked.map(({ item }) => item));
    statusEl.textContent = `${memes.length} memes ranked by text and meaning`;
  } catch (error) {
    console.error(error);
    if (current !== run) return;
    extractorPromise = null;
    statusEl.textContent = `${matches.length} text matches · semantic search unavailable`;
  }
}

try {
  const response = await fetch("memes.embeddings.json", { cache: "no-store" });
  if (!response.ok) throw new Error(`Search index: HTTP ${response.status}`);
  const index = new Map((await response.json()).map((entry) => [entry.file, entry]));
  for (const item of memes) {
    const entry = index.get(item.file);
    if (!entry) throw new Error(`Missing index entry for ${item.file}`);
    item.description = entry.description;
    item.content = `${entry.text} ${entry.description}`.toLowerCase();
    item.vector = decodeVector(entry.vector);
  }
  search.disabled = false;
  search.addEventListener("input", () => {
    clearTimeout(timer);
    const current = ++run;
    const query = search.value.trim();
    if (!query) render();
    else timer = setTimeout(() => rank(query, current), 250);
  });
} catch (error) {
  console.error(error);
  statusEl.textContent = `${memes.length} memes · search index unavailable`;
}
