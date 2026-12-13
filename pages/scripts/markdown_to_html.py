"""Minimal markdown-to-HTML converter shared by the site's build scripts.

``split_heading`` cuts a document at its first level-one heading and
``blocks`` turns the lines below it into HTML.  Supported markdown:
paragraphs, level 2+ ATX headings, flat bullet and numbered lists, fenced
code blocks, and inline links, bare URLs, emphasis, code spans and math.

Raw HTML is always escaped.  Math (``$…$`` and ``$$…$$``) is not converted
here: it is only lifted out of the markdown untouched, as
``<span class="math">`` (``math--display`` for ``$$…$$``), for KaTeX to typeset
in the browser.
"""

from __future__ import annotations

import html
import re

HEADING_RE = re.compile(r"(#{2,6})\s+(.*)")
BULLET_RE = re.compile(r"[-*+]\s+(.*)")
NUMBER_RE = re.compile(r"\d+[.)]\s+(.*)")
# The opening dollar of "$x$" must not be escaped or doubled and must touch
# the formula; the closing one must touch it too and not run into a digit, so
# "$5 and $10" stays plain text.
INLINE_RE = re.compile(
    r"`(?P<code>[^`]+)`"  # `code`; first, so nothing inside is touched
    r"|(?<![\$\\])\$\$(?P<display>.+?)(?<!\$)\$\$(?!\$)"  # $$display math$$
    r"|(?<![\$\\])\$(?![\s\$])(?P<math>[^$\n]+?)(?<![\s\\])\$(?![\d\$])"  # $inline math$
    r"|\[(?P<text>[^\]]+)\]\((?P<url>[^)\s]+)\)"  # [text](url)
    r"|(?P<bare>https?://\S+)"  # https://example.com
    r"|\*\*(?P<bold>.+?)\*\*"  # **bold**
    r"|\*(?P<italic>.+?)\*"  # *italic*
)


def split_url(url: str) -> tuple[str, str]:
    """Return ``(url, rest)`` with trailing sentence punctuation split off.

    A closing parenthesis is split off too unless it closes one that belongs
    to the URL: "https://en.wikipedia.org/wiki/A_(b)" keeps its bracket,
    "(see https://example.com)" loses the final one.
    """
    end = len(url)
    while end and (
        url[end - 1] in ".,;:!?"
        or (url[end - 1] == ")" and url.count(")", 0, end) > url.count("(", 0, end))
    ):
        end -= 1
    return url[:end], url[end:]


def expand(escaped: str) -> str:
    """Expand inline markdown in ``escaped``, which is already HTML-escaped."""

    def repl(match: re.Match[str]) -> str:
        kind = match.lastgroup
        text = match[kind]
        if kind == "code":
            return f"<code>{text}</code>"
        if kind == "display":
            return f'<span class="math math--display">$${text}$$</span>'
        if kind == "math":
            return f'<span class="math">${text}$</span>'
        if kind == "url":
            return f'<a href="{text}">{match["text"]}</a>'
        if kind == "bare":
            href, rest = split_url(text)
            return f'<a href="{href}">{href}</a>{rest}'
        # emphasis is expanded again, so it can hold math, code or a link
        if kind == "bold":
            return f"<strong>{expand(text)}</strong>"
        return f"<em>{expand(text)}</em>"

    return INLINE_RE.sub(repl, escaped)


def inline(text: str) -> str:
    """Escape HTML and expand inline markdown in ``text``."""
    return expand(html.escape(text))


def blocks(lines: list[str]) -> list[str]:
    """Convert markdown body lines to a list of HTML block strings."""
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


def split_heading(lines: list[str]) -> tuple[str | None, list[str]]:
    """Return ``(title, body_lines)`` for markdown ``lines``.

    The first ``# `` heading outside a code fence is the title and the lines
    below it are the body.  Without such a heading the title is ``None`` and
    the body is every line.
    """
    fenced = False
    for index, line in enumerate(lines):
        if line.startswith("```"):
            fenced = not fenced
        elif not fenced and line.startswith("# "):
            title = line[2:].strip()
            if title:
                return title, lines[index + 1 :]
    return None, lines
