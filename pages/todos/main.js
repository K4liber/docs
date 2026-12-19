// The manifest is generated at deploy time by pages/scripts/build_board_manifest.py
// from the markdown files in todos/: each list (board.md, roadmap.md) with its
// columns, each with its todos, their bodies already rendered to HTML.
import { createCard } from "../shared/card.js";

const statusEl = document.getElementById("status");
const listsEl = document.getElementById("lists");
const toolbarEl = document.getElementById("toolbar");
const boardEl = document.getElementById("board");

let manifest = null;
try {
  const response = await fetch("manifest.json", { cache: "no-store" });
  if (!response.ok) throw new Error(`manifest.json: ${response.status} ${response.statusText}`);
  manifest = await response.json();
} catch (error) {
  console.error(error);
  statusEl.textContent = "board not found";
}

// ---------- render ----------
// One tile per todo: the number and tags from its heading, then the title and,
// underneath, the description and the sub-tasks, shown in place when it is clicked.
function renderTodo(todo, column, index) {
  const title = document.createElement("span");
  title.className = "todo-title";
  // the parts are separated by spaces, so that the tile is read as "25. Buy presents …"
  if (todo.id !== null) {
    const number = document.createElement("span");
    number.className = "todo-id";
    number.textContent = `${todo.id}.`;
    title.append(number, " ");
  }
  for (const tag of todo.tags) {
    const chip = document.createElement("span");
    chip.className = "tag";
    chip.textContent = tag;
    title.append(chip, " ");
  }
  title.appendChild(document.createTextNode(todo.title));
  // todos are numbered across the whole board; one without a number goes by its column and place
  const id = todo.id === null ? `todo-${column.slug}-${index}` : `todo-${todo.id}`;
  return createCard(id, title, todo.html);
}

// One column of the board: its name and how many todos it holds, then the tiles.
function renderColumn(column) {
  const name = document.createElement("h2");
  name.className = "column-name";
  name.textContent = column.name;
  const count = document.createElement("span");
  count.className = "column-count";
  count.textContent = column.tasks.length;
  const header = document.createElement("header");
  header.className = "column-header";
  header.append(name, count);

  const list = document.createElement("div");
  list.className = "documents";
  column.tasks.forEach((todo, index) => list.appendChild(renderTodo(todo, column, index)));

  const section = document.createElement("section");
  section.className = `column column--${column.slug}`;
  section.append(header, list);
  return section;
}

// The columns hidden in a list stay hidden while the reader looks at another one.
const shownColumns = new Map();

// A button per column of the list on screen, filled with the column's colour
// while the column is shown, like the column buttons of the tables.
function renderToolbar(list, sections) {
  const shown = shownColumns.get(list.name) ?? list.columns.map(() => true);
  shownColumns.set(list.name, shown);
  const buttons = [];

  const update = () => {
    list.columns.forEach((_, i) => {
      sections[i].classList.toggle("hidden", !shown[i]);
      buttons[i].classList.toggle("active", shown[i]);
      buttons[i].setAttribute("aria-pressed", String(shown[i]));
    });
  };

  toolbarEl.replaceChildren();
  list.columns.forEach((column, i) => {
    const button = document.createElement("button");
    button.type = "button";
    // the column's class is where its colour comes from
    button.className = `column--${column.slug}`;
    button.textContent = column.name;
    button.title = `Show or hide "${column.name}"`;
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

if (manifest) {
  // Puts a list on screen: its columns, the column buttons for them and its count.
  function show(list) {
    const sections = list.columns.map(renderColumn);
    boardEl.replaceChildren(...sections);
    renderToolbar(list, sections);
    const todos = list.columns.reduce((sum, column) => sum + column.tasks.length, 0);
    statusEl.textContent = `${todos} todos · click a column button to hide it · click a todo to expand it`;
    listButtons.forEach((button, i) => {
      const active = manifest.lists[i] === list;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    // The list is kept in the address, like the table of the tables page (?file=),
    // so that a link can open the roadmap and a reload stays on it.
    history.replaceState(null, "", list === manifest.lists[0] ? location.pathname : `?list=${list.name}`);
  }

  // A button per list, marked as the one on screen.
  const listButtons = manifest.lists.map((list) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = list.name;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => show(list));
    listsEl.appendChild(button);
    return button;
  });

  // the first list, the board, unless the address asks for another one
  const asked = new URLSearchParams(location.search).get("list");
  show(manifest.lists.find((list) => list.name === asked) || manifest.lists[0]);
}
