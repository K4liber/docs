#!/usr/bin/env python3
"""Fill the About page shell with the content of a markdown README.

The README's first level-one heading (``# Title``) becomes the page ``<title>``
and ``<h1>``.  Everything below it is converted to HTML and inserted into
``#content``.  Supported markdown: see ``markdown_to_html.py``.

The same heading fills the ``@title`` placeholder of the landing page shell,
so the browser tab names the site instead of saying "Home".

In the deployed site these shells are the ``_site/about`` copy and
``_site/index.html`` made by the ``cp -r pages/. _site/`` step, so the
committed shells stay templates and only the deployed copies are filled.
"""

from __future__ import annotations

import html
import sys
from pathlib import Path

from markdown_to_html import blocks, split_heading

TITLE_TOKEN = "<!-- @title -->"
CONTENT_TOKEN = "<!-- @content -->"


def read_shell(path: Path, tokens: tuple[str, ...]) -> str:
    """Return the page shell at ``path``, checking that it still has ``tokens``."""
    if not path.is_file():
        sys.exit(f"error: {path} not found (expected the copy of a pages shell)")
    page = path.read_text(encoding="utf-8")
    for token in tokens:
        if token not in page:
            sys.exit(f"error: {token} missing from {path} (already filled?)")
    return page


def main(argv: list[str]) -> int:
    if len(argv) != 4:
        sys.exit("usage: build_about.py README.md about-dir landing-index.html")
    readme, about_dir, landing = (Path(arg) for arg in argv[1:])
    if not readme.is_file():
        sys.exit(f"error: {readme} is not a file")
    try:
        lines = readme.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeDecodeError) as exc:
        sys.exit(f"error: cannot read {readme}: {exc}")
    title, body = split_heading(lines)
    if title is None:
        print("warning: no '# ' heading in README, using titles 'About' and 'Home'", file=sys.stderr)
    about_title = title or "About"
    landing_title = title or "Home"

    shell = about_dir / "index.html"
    about_page = read_shell(shell, (TITLE_TOKEN, CONTENT_TOKEN))
    # The landing page only has a title to fill.
    landing_page = read_shell(landing, (TITLE_TOKEN,))

    # Keep the generated blocks aligned with the placeholder in the shell.
    indent = about_page[: about_page.index(CONTENT_TOKEN)]
    indent = indent[indent.rfind("\n") + 1 :]
    content = ("\n" + indent).join(blocks(body))
    about_page = about_page.replace(TITLE_TOKEN, html.escape(about_title))
    about_page = about_page.replace(CONTENT_TOKEN, content)
    shell.write_text(about_page, encoding="utf-8")
    print(f'Wrote about page "{about_title}" to {shell}')

    landing_page = landing_page.replace(TITLE_TOKEN, html.escape(landing_title))
    landing.write_text(landing_page, encoding="utf-8")
    print(f'Wrote landing page title "{landing_title}" to {landing}')
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
