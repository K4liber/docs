// The manifest is generated at deploy time by pages/scripts/build_board_manifest.py
// from todos/board.md: the board's columns, each with its todos, their bodies
// already rendered to HTML.
import { createCard } from "../shared/card.js";

const statusEl = document.getElementById("status");
const toolbarEl = document.getElementById("toolbar");
const boardEl = document.getElementById("board");

let board = null;
try {
  const response = await fetch("manifest.json", { cache: "no-store" });
  if (!response.ok) throw new Error(`manifest.json: ${response.status} ${response.statusText}`);
  board = await response.json();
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

// A button per column, filled with the column's colour while the column is
// shown, like the column buttons of the tables.
function renderToolbar(columns, sections) {
  const shown = columns.map(() => true);
  const buttons = [];

  const update = () => {
    columns.forEach((_, i) => {
      sections[i].classList.toggle("hidden", !shown[i]);
      buttons[i].classList.toggle("active", shown[i]);
      buttons[i].setAttribute("aria-pressed", String(shown[i]));
    });
  };

  columns.forEach((column, i) => {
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

if (board) {
  const sections = board.columns.map(renderColumn);
  boardEl.append(...sections);
  renderToolbar(board.columns, sections);
  const todos = board.columns.reduce((sum, column) => sum + column.tasks.length, 0);
  statusEl.textContent = `${todos} todos · click a column button to hide it · click a todo to expand it`;
}
