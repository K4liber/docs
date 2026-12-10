// One page, parameterized by ?file=<stem>. Loads ./data/<stem>.json
// (generated at deploy time by pages/scripts/build_tables.py) and renders
// it as an HTML table with a per-column show/hide toolbar.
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

// Builds the table and returns the cells of each column so the toolbar can
// toggle them without re-querying the DOM.
function renderTable(data) {
  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const tbody = document.createElement("tbody");
  const headRow = document.createElement("tr");
  const columnCells = data.columns.map(() => []);

  data.columns.forEach((name, i) => {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = name;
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
    setStatus(`${data.count} rows · click a column button to hide it`);
    renderToolbar(data.columns, renderTable(data));
  } catch (error) {
    console.error(error);
    setStatus("table not found");
  }
}
