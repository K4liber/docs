#!/usr/bin/env python3
"""Build manifest.json for the todos page from a board markdown file.

``board.md`` is a stack of level-two sections, one per column, each holding
level-three headings, one per todo::

    ## IN PROGRESS

    ### 25. Buy presents for Christmas 2026 (up to ~50 PLN each)

    - [x] Choose and buy a present for my brother

    https://example.com/the-present

A todo is numbered and may carry tags in leading square brackets.  Its body
is description paragraphs and a checklist; a paragraph that follows a
checklist item belongs to that item.  The manifest lists the columns in
``COLUMNS`` order, each with its todos in file order and their bodies already
rendered to HTML, and is consumed by ``pages/todos/main.js``.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from markdown_to_html import blocks, inline

BOARD = "board.md"
# The order the board shows its columns in, whatever order the file lists them in.
COLUMNS = ("BACKLOG", "IN PROGRESS", "DONE", "ABANDONED")

COLUMN_RE = re.compile(r"^##\s+(.+?)\s*$")
TODO_RE = re.compile(r"^###\s+(.+?)\s*$")
TASK_RE = re.compile(r"^[-*+]\s+\[(?P<mark>[ xX])\]\s+(?P<text>.*)$")
LEADING_RE = re.compile(r"(?:(?P<id>\d+)\.\s+)?(?P<tags>(?:\[[^\]]+\]\s*)*)(?P<title>.*)")


def slug(name: str) -> str:
    """Turn ``IN PROGRESS`` into ``in-progress``, the class that colours the column."""
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def parse_todo(heading: str) -> tuple[str | None, list[str], str]:
    """Split ``26. [20261124] Decide about …`` into its number, tags and title."""
    match = LEADING_RE.match(heading)
    assert match is not None  # the pattern matches any text
    tags = match["tags"]
    return match["id"], re.findall(r"\[([^\]]+)\]", tags), match["title"].strip() or heading


def render_body(lines: list[str]) -> str:
    """Render a todo's body to HTML: its description, then its checklist."""
    description: list[str] = []
    # (done, text, note lines): the lines after an item, up to the next one, are its note
    items: list[tuple[bool, str, list[str]]] = []
    fenced = False
    for line in lines:
        if line.startswith("```"):
            fenced = not fenced
        task = None if fenced else TASK_RE.match(line)
        if task:
            items.append((task["mark"] != " ", task["text"], []))
        elif items:
            if line.strip() or items[-1][2]:
                items[-1][2].append(line)
        else:
            description.append(line)

    out = blocks(description)
    if items:
        out.append('<ul class="tasks">')
        for done, text, note in items:
            out.append(
                '<li class="task task--{}"><input type="checkbox" disabled{}>'
                '<span class="task-text">{}</span>'.format(
                    "done" if done else "todo", " checked" if done else "", inline(text)
                )
            )
            if any(line.strip() for line in note):
                out.append(f'<div class="task-note">{"".join(blocks(note))}</div>')
            out.append("</li>")
        out.append("</ul>")
    return "\n".join(out)


def parse_board(lines: list[str]) -> list[dict]:
    """Return the board's columns, each with its todos, as they follow in the file."""
    columns: list[dict] = []
    todo: dict | None = None
    fenced = False
    for line in lines:
        if line.startswith("```"):
            fenced = not fenced
        column = None if fenced else COLUMN_RE.match(line)
        item = None if fenced else TODO_RE.match(line)
        if column:
            todo = None
            columns.append({"name": column[1], "slug": slug(column[1]), "tasks": []})
        elif item and columns:
            number, tags, title = parse_todo(item[1])
            todo = {"id": number, "tags": tags, "title": title, "lines": []}
            columns[-1]["tasks"].append(todo)
        elif todo is not None:
            todo["lines"].append(line)

    for column in columns:
        for todo in column["tasks"]:
            body_lines = todo.pop("lines")
            todo["html"] = render_body(body_lines)
    return columns


def build_manifest(lines: list[str]) -> dict:
    columns = parse_board(lines)
    # the known columns in their usual order, any other one after them in file order
    order = {name: index for index, name in enumerate(COLUMNS)}
    columns.sort(key=lambda column: order.get(column["name"].upper(), len(order)))
    return {"columns": columns}


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        sys.exit("usage: build_board_manifest.py todos-dir")
    directory = Path(argv[1])
    board = directory / BOARD
    if not board.is_file():
        sys.exit(f"error: {board} not found")
    try:
        lines = board.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeDecodeError) as exc:
        sys.exit(f"error: cannot read {board}: {exc}")
    manifest = build_manifest(lines)
    out = directory / "manifest.json"
    out.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    todos = sum(len(column["tasks"]) for column in manifest["columns"])
    print(f"Wrote {todos} todos in {len(manifest['columns'])} columns to {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
