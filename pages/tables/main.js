// One page, parameterized by ?file=<stem>. Loads ./data/<stem>.json
// (generated at deploy time by pages/scripts/build_tables.py) and renders
// it as an HTML table with a per-column show/hide toolbar and a pair of sort
// arrows in every header.
// The wide-table requirement is met two ways: the wrapper scrolls horizontally
// and any column can be toggled off to narrow the table to what matters.
//
// The quotes table additionally gets a semantic search bar: the browser runs
// a small sentence-transformer (transformers.js, lazy-loaded from a CDN) on
// the query and compares it with pre-computed embeddings of every quote
// (./data/quotes.embeddings.json, built by pages/scripts/build_embeddings.py).
// The cosine similarity becomes a regular "similarity" column, so it can be
// sorted with the same header arrows as any other column.

const $ = (id) => document.getElementById(id);

const statusEl = $("status");
const toolbarEl = $("toolbar");
const wrapEl = $("table-wrap");

const label = (name) => name.replace(/_/g, " ");
const setStatus = (message) => {
  statusEl.textContent = message;
};

// Cells are plain text, except that http(s) values become external links.
function cellNode(value) {
  const td = document.createElement("td");
  if (/^https?:\/\//.test(value)) {
    const a = document.createElement("a");
    a.href = value;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = value;
    td.appendChild(a);
  } else {
    td.textContent = value;
  }
  return td;
}

// ---- Sorting ---------------------------------------------------------------
// Values are typed one by one (not per column), because real columns mix
// kinds: "Start" holds "April 2020", "to consider" and "" side by side.
// Every recognised date shape becomes a number on one chronological scale
// (YYYYMMDD): 20260305, "March 2025" -> 20250300, 202603 -> 20260300 and a
// bare year 2026 -> 20260000.
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DATE8 = /^(\d{4})(\d{2})(\d{2})$/;
const MONTH_YEAR = /^([A-Za-z]+) (\d{4})$/;
const YEAR_MONTH = /^(\d{4})(\d{2})$/;
const YEAR = /^\d{4}$/;
const PERCENT = /^-?\d+(?:\.\d+)?%$/;
const NUMBER = /^-?\d+(?:\.\d+)?$/;

const DATE = 0;
const NUMERIC = 1;
const TEXT = 2;

function sortKey(value) {
  // Some cells carry stray line breaks or non-breaking spaces.
  const text = value.trim().replace(/\s+/g, " ");
  if (text === "") return { empty: true, type: TEXT, key: text };

  let match = DATE8.exec(text);
  if (match) return { empty: false, type: DATE, key: Number(text) };

  match = MONTH_YEAR.exec(text);
  if (match) {
    const month = MONTH_NAMES.findIndex((name) => name === match[1]);
    if (month !== -1) {
      return { empty: false, type: DATE, key: Number(match[2]) * 10000 + (month + 1) * 100 };
    }
  }

  match = YEAR_MONTH.exec(text);
  if (match && match[2] >= "01" && match[2] <= "12") {
    return { empty: false, type: DATE, key: Number(text) * 100 };
  }

  if (YEAR.test(text)) return { empty: false, type: DATE, key: Number(text) * 10000 };
  if (PERCENT.test(text) || NUMBER.test(text)) {
    return { empty: false, type: NUMERIC, key: parseFloat(text) };
  }
  return { empty: false, type: TEXT, key: text };
}

// numeric: true orders "item 2" before "item 10"; the plain comparison
// afterwards keeps ties deterministic.
function compareText(a, b) {
  return a.localeCompare(b, undefined, { numeric: true }) || (a < b ? -1 : a > b ? 1 : 0);
}

// The same skeleton is used for both directions: empty cells stay at the
// bottom, and dates come before numbers before text. The direction only
// reverses the order *within* a type, so the descending arrow on "Start"
// still shows the latest dates first instead of the "to read" markers.
// Ties keep the data order (Array#sort is stable).
function compareKeys(a, b, sign) {
  if (a.empty !== b.empty) return a.empty ? 1 : -1;
  if (a.type !== b.type) return a.type - b.type;
  if (a.type === TEXT) return compareText(a.key, b.key) * sign;
  return (a.key - b.key) * sign;
}

const SORT_DIRECTIONS = [
  { name: "ascending", arrow: "▲", sign: 1 },
  { name: "descending", arrow: "▼", sign: -1 },
];

// Builds the table and returns the cells of each column so the toolbar can
// toggle them without re-querying the DOM. Every header carries one sort
// arrow per direction; clicking one re-orders the existing row nodes (so the
// toolbar's cell references stay valid) and moves the sort marker to that
// column. The sort function and a way back to the data order are returned
// too, so the semantic search can drive the table like a header click does.
function renderTable(data) {
  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const tbody = document.createElement("tbody");
  const headRow = document.createElement("tr");
  const columnCells = data.columns.map(() => []);
  const trs = [];

  const sortBy = (column, direction) => {
    const keys = data.rows.map((row) => sortKey(row[column]));
    const order = keys.map((_, index) => index);
    order.sort((a, b) => compareKeys(keys[a], keys[b], direction.sign));
    for (const index of order) tbody.appendChild(trs[index]);

    data.columns.forEach((_, i) => {
      const th = headRow.children[i];
      if (i === column) th.setAttribute("aria-sort", direction.name);
      else th.removeAttribute("aria-sort");
      th.querySelectorAll(".sort").forEach((button) => {
        const active = i === column && button.dataset.sort === direction.name;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      });
    });
  };

  // Undoes any sorting: re-appends the rows in data order and clears the
  // sort marker.
  const restoreOrder = () => {
    for (const tr of trs) tbody.appendChild(tr);
    for (const th of headRow.children) {
      th.removeAttribute("aria-sort");
      th.querySelectorAll(".sort").forEach((button) => {
        button.classList.toggle("active", false);
        button.setAttribute("aria-pressed", "false");
      });
    }
  };

  data.columns.forEach((name, i) => {
    const th = document.createElement("th");
    th.scope = "col";
    th.appendChild(document.createTextNode(name));
    for (const direction of SORT_DIRECTIONS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "sort";
      button.dataset.sort = direction.name;
      button.textContent = direction.arrow;
      button.setAttribute("aria-pressed", "false");
      const description = `Sort by "${name}" ${direction.name}`;
      button.title = description;
      button.setAttribute("aria-label", description);
      button.addEventListener("click", () => sortBy(i, direction));
      th.appendChild(button);
    }
    headRow.appendChild(th);
    columnCells[i].push(th);
  });

  for (const row of data.rows) {
    const tr = document.createElement("tr");
    row.forEach((value, i) => {
      const td = cellNode(value);
      tr.appendChild(td);
      columnCells[i].push(td);
    });
    tbody.appendChild(tr);
    trs.push(tr);
  }

  thead.appendChild(headRow);
  table.append(thead, tbody);
  wrapEl.replaceChildren(table);
  return { columnCells, sortBy, restoreOrder };
}

function renderToolbar(columns, columnCells) {
  const shown = columns.map(() => true);
  const buttons = [];

  const update = () => {
    columns.forEach((_, i) => {
      for (const node of columnCells[i]) node.classList.toggle("hidden", !shown[i]);
      buttons[i].classList.toggle("active", shown[i]);
      buttons[i].setAttribute("aria-pressed", String(shown[i]));
    });
  };

  columns.forEach((name, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.title = `Show or hide "${name}"`;
    button.addEventListener("click", () => {
      shown[i] = !shown[i];
      update();
    });
    buttons.push(button);
    toolbarEl.appendChild(button);
  });

  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "reset";
  reset.textContent = "show all";
  reset.addEventListener("click", () => {
    shown.fill(true);
    update();
  });
  toolbarEl.appendChild(reset);

  update();
}

// ---- Semantic search (quotes table only) ----------------------------------
// Every quote was embedded at deploy time with all-MiniLM-L6-v2 (see
// pages/scripts/build_embeddings.py). The browser runs the same model on the
// query through transformers.js (lazy-loaded from a CDN, so no other table
// pays for it) and the cosine similarity becomes the value of a regular
// column: plain decimals, so the usual typing and sort arrows apply.
const SIMILARITY_COLUMN = "similarity";
const SEARCH_DEBOUNCE_MS = 250;

// Rows are matched to their embeddings by text rather than by position: the
// table and the embeddings file come from the same CSV but are built separately.
function normalizeQuote(text) {
  return text.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").replace(/\s+/g, " ");
}

// Embeddings are base64 little-endian float32 (384 values = 1536 bytes),
// already normalized to unit length, so cosine similarity is a dot product.
function decodeVector(base64) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return new Float32Array(bytes.buffer);
}

function dotProduct(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

// Appends the (still empty) similarity column to the data before rendering,
// and reveals the search bar that will fill it.
function addSimilarityColumn(data) {
  $("search-row").hidden = false;
  data.columns.push(SIMILARITY_COLUMN);
  data.rows.forEach((row) => row.push(""));
}

// Loads the embeddings and the model, then ranks the table on every query.
// Failures only disable the search: the table itself is already on screen.
async function startSemanticSearch(data, { columnCells, sortBy, restoreOrder }) {
  const searchEl = $("search");
  const modelStatusEl = $("model-status");
  const quoteIndex = data.columns.indexOf("quote");
  const simIndex = data.columns.indexOf(SIMILARITY_COLUMN);
  // cells[0] is the <th>, so row r lives at cells[r + 1].
  const cells = columnCells[simIndex];

  try {
    const [embeddingsResponse, { pipeline, env }] = await Promise.all([
      fetch("./data/quotes.embeddings.json", { cache: "no-store" }),
      import("https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2"),
    ]);
    if (!embeddingsResponse.ok) throw new Error(`HTTP ${embeddingsResponse.status}`);
    const embeddings = await embeddingsResponse.json();
    const vectors = new Map();
    for (const entry of embeddings) {
      vectors.set(normalizeQuote(entry.quote), decodeVector(entry.vector));
    }

    // transformers.js would otherwise look for ./models/ first and log 404s.
    env.allowLocalModels = false;
    const extractor = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
      quantized: true,
    });

    const rowVectors = data.rows.map((row) => vectors.get(normalizeQuote(row[quoteIndex])) || null);
    const matched = rowVectors.filter(Boolean).length;
    const ready = () => {
      const missing = rowVectors.length - matched;
      modelStatusEl.textContent = missing
        ? `${matched} of ${rowVectors.length} quotes ready`
        : `${matched} quotes ready`;
    };

    searchEl.disabled = false;
    ready();
    searchEl.focus();

    const clearScores = () => {
      data.rows.forEach((row, r) => {
        row[simIndex] = "";
        cells[r + 1].textContent = "";
      });
      restoreOrder();
    };

    let timer = null;
    let run = 0;
    const search = async () => {
      const query = searchEl.value.trim();
      const current = ++run;
      if (query === "") {
        clearScores();
        ready();
        return;
      }
      modelStatusEl.textContent = "searching…";
      try {
        const output = await extractor(query, { pooling: "mean", normalize: true });
        if (current !== run) return; // a newer query superseded this one
        const queryVector = output.data;
        // Pure semantic cosine. The former standalone quotes page blended in
        // a keyword score; that was dropped on purpose so the column shows
        // one interpretable number.
        data.rows.forEach((row, r) => {
          const vector = rowVectors[r];
          const score = vector ? dotProduct(vector, queryVector).toFixed(4) : "";
          row[simIndex] = score;
          cells[r + 1].textContent = score;
        });
        sortBy(simIndex, SORT_DIRECTIONS[1]);
        ready();
      } catch (error) {
        console.error(error);
        modelStatusEl.textContent = "search failed";
      }
    };

    searchEl.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(search, SEARCH_DEBOUNCE_MS);
    });
  } catch (error) {
    console.error(error);
    modelStatusEl.textContent = "search unavailable";
  }
}

const file = new URLSearchParams(location.search).get("file");

if (!file) {
  setStatus("no table specified");
} else if (!/^[\w-]+$/.test(file)) {
  setStatus("table not found");
} else {
  try {
    const response = await fetch(`./data/${file}.json`, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    document.title = label(data.name);
    $("title").textContent = label(data.name);

    // Only the quotes table has semantic search. Its column is appended
    // before rendering so the header arrows and the toolbar come for free.
    const semantic = file === "quotes" && data.columns.includes("quote");
    if (semantic) addSimilarityColumn(data);

    setStatus(
      `${data.count} rows · click a column button to hide it · click a header arrow to sort` +
        (semantic ? " · type in the search box to rank by meaning" : ""),
    );

    const { columnCells, sortBy, restoreOrder } = renderTable(data);
    renderToolbar(data.columns, columnCells);

    if (semantic) startSemanticSearch(data, { columnCells, sortBy, restoreOrder });
  } catch (error) {
    console.error(error);
    setStatus("table not found");
  }
}
