// One page, parameterized by ?file=<stem>. Loads ./data/<stem>.json
// (generated at deploy time by pages/scripts/build_tables.py) and renders
// it as an HTML table with a per-column show/hide toolbar and a pair of sort
// arrows in every header.
// The wide-table requirement is met two ways: the wrapper scrolls horizontally
// and any column can be toggled off to narrow the table to what matters.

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
// column.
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
  return columnCells;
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
    setStatus(`${data.count} rows · click a column button to hide it · click a header arrow to sort`);
    renderToolbar(data.columns, renderTable(data));
  } catch (error) {
    console.error(error);
    setStatus("table not found");
  }
}
