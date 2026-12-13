#!/usr/bin/env python3
"""Fill the About page shell with the content of a markdown README.

The README's first level-one heading (``# Title``) becomes the page ``<title>``
and ``<h1>``.  Everything below it is converted to HTML and inserted into
``#content``.  Supported markdown: paragraphs, level 2+ ATX headings, flat
bullet and numbered lists, fenced code blocks, and inline links, emphasis and
code spans.

In the deployed site this script runs on ``_site/about``, which is the copy of
``pages/about`` made by the ``cp -r pages/. _site/`` step, so the committed
shell stays a template and only the deployed copy is filled.
"""

from __future__ import annotations

import html
import re
import sys
from pathlib import Path

TITLE_TOKEN = "<!-- @title -->"
CONTENT_TOKEN = "<!-- @content -->"

HEADING_RE = re.compile(r"(#{2,6})\s+(.*)")
BULLET_RE = re.compile(r"[-*+]\s+(.*)")
NUMBER_RE = re.compile(r"\d+[.)]\s+(.*)")
INLINE_RE = re.compile(
    r"`([^`]+)`"  # `code`
    r"|\[([^\]]+)\]\(([^)\s]+)\)"  # [text](url)
    r"|\*\*(.+?)\*\*"  # **bold**
    r"|\*(.+?)\*"  # *italic*
)


def inline(text: str) -> str:
    """Escape HTML and expand inline markdown in ``text``."""
    escaped = html.escape(text)

    def repl(match: re.Match[str]) -> str:
        code, link_text, url, bold, italic = match.groups()
        if code is not None:
            return f"<code>{code}</code>"
        if link_text is not None:
            return f'<a href="{url}">{link_text}</a>'
        if bold is not None:
            return f"<strong>{bold}</strong>"
        return f"<em>{italic}</em>"

    return INLINE_RE.sub(repl, escaped)


def blocks(lines: list[str]) -> list[str]:
    """Convert README body lines to a list of HTML block strings."""
    out: list[str] = []
    paragraph: list[str] = []
    list_kind: str | None = None
    items: list[str] = []
    code: list[str] | None = None

    def flush_paragraph() -> None:
        if paragraph:
            out.append(f"<p>{inline(' '.join(paragraph))}</p>")
            paragraph.clear()

    def flush_list() -> None:
        nonlocal list_kind
        if list_kind is not None:
            items_html = "".join(f"<li>{item}</li>" for item in items)
            out.append(f"<{list_kind}>{items_html}</{list_kind}>")
            items.clear()
            list_kind = None

    def flush_code() -> None:
        nonlocal code
        if code is not None:
            text = "\n".join(code)
            out.append(f"<pre><code>{html.escape(text)}</code></pre>")
            code = None

    for line in lines:
        if code is not None:
            if line.startswith("```"):
                flush_code()
            else:
                code.append(line)
        elif line.startswith("```"):
            flush_paragraph()
            flush_list()
            code = []
        elif not line.strip():
            flush_paragraph()
            flush_list()
        elif (heading := HEADING_RE.match(line)) is not None:
            flush_paragraph()
            flush_list()
            level = len(heading.group(1))
            out.append(f"<h{level}>{inline(heading.group(2).strip())}</h{level}>")
        else:
            bullet = BULLET_RE.match(line)
            number = None if bullet else NUMBER_RE.match(line)
            if bullet or number:
                flush_paragraph()
                kind = "ul" if bullet else "ol"
                if list_kind != kind:
                    flush_list()
                    list_kind = kind
                items.append(inline((bullet or number).group(1)))
            else:
                flush_list()
                paragraph.append(line.strip())
    flush_paragraph()
    flush_list()
    flush_code()
    return out


def split_title(lines: list[str]) -> tuple[str, list[str]]:
    """Return ``(title, body_lines)`` for README ``lines``.

    The first ``# `` heading outside a code fence is the title and is dropped
    from the body; without one the title falls back to ``About``.
    """
    fenced = False
    for index, line in enumerate(lines):
        if line.startswith("```"):
            fenced = not fenced
        elif not fenced and line.startswith("# "):
            title = line[2:].strip()
            if title:
                return title, lines[index + 1 :]
    print("warning: no '# ' heading in README, using title 'About'", file=sys.stderr)
    return "About", lines


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        sys.exit("usage: build_about.py README.md about-dir")
    readme = Path(argv[1])
    about_dir = Path(argv[2])
    if not readme.is_file():
        sys.exit(f"error: {readme} is not a file")
    shell = about_dir / "index.html"
    if not shell.is_file():
        sys.exit(f"error: {shell} not found (expected the copied pages/about shell)")
    try:
        lines = readme.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeDecodeError) as exc:
        sys.exit(f"error: cannot read {readme}: {exc}")
    page = shell.read_text(encoding="utf-8")
    for token in (TITLE_TOKEN, CONTENT_TOKEN):
        if token not in page:
            sys.exit(f"error: {token} missing from {shell} (already filled?)")
    title, body = split_title(lines)
    # Keep the generated blocks aligned with the placeholder in the shell.
    indent = page[: page.index(CONTENT_TOKEN)]
    indent = indent[indent.rfind("\n") + 1 :]
    content = ("\n" + indent).join(blocks(body))
    page = page.replace(TITLE_TOKEN, html.escape(title))
    page = page.replace(CONTENT_TOKEN, content)
    shell.write_text(page, encoding="utf-8")
    print(f'Wrote about page "{title}" to {shell}')
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
