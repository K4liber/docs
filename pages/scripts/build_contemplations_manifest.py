#!/usr/bin/env python3
"""Build manifest.json for a directory of contemplation markdown files.

Each file is named ``YYYYMMDD_Title.md``.  The manifest lists every file
newest-first and is consumed by ``pages/contemplations/main.js``.

In the deployed site this script runs on ``_site/contemplations``, which also
holds the page's own ``index.html``, ``main.js``, ``style.css`` and a previous
``manifest.json``; non-markdown files are therefore skipped silently.
"""

from __future__ import annotations

import datetime
import json
import re
import sys
from pathlib import Path

NAME_RE = re.compile(r"^(\d{8})[_-](.+)\.md$", re.IGNORECASE)


def parse(path: Path) -> tuple[str, str] | None:
    """Return ``(iso_date, title)`` for ``path`` or ``None`` if misnamed."""
    match = NAME_RE.match(path.name)
    if match is None:
        return None
    digits, stem = match.groups()
    iso_date = f"{digits[:4]}-{digits[4:6]}-{digits[6:]}"
    try:
        datetime.date.fromisoformat(iso_date)
    except ValueError:
        return None
    try:
        first_line = path.read_text(encoding="utf-8").splitlines()[0]
    except (OSError, UnicodeDecodeError, IndexError):
        first_line = ""
    if first_line.startswith("# "):
        title = first_line[2:].strip()
    else:
        title = split_camel_case(stem)
    return iso_date, title


def split_camel_case(stem: str) -> str:
    """Turn ``FearOfDeath`` into ``Fear of death``."""
    words = re.findall(r"[A-Z]+(?![a-z])|[A-Z][a-z0-9]*|[a-z0-9]+", stem)
    if not words:
        return stem
    first, *rest = words
    return " ".join([first, *(word.lower() for word in rest)])


def build_manifest(directory: Path) -> list[dict[str, str]]:
    manifest: list[dict[str, str]] = []
    for path in sorted(directory.iterdir()):
        if not path.is_file() or path.suffix.lower() != ".md":
            continue
        parsed = parse(path)
        if parsed is None:
            print(
                f"warning: skipping {path.name} (expected YYYYMMDD_Title.md)",
                file=sys.stderr,
            )
            continue
        manifest.append({"file": path.name, "date": parsed[0], "title": parsed[1]})
    manifest.sort(key=lambda e: (e["date"], e["file"]), reverse=True)
    return manifest


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        sys.exit("usage: build_contemplations_manifest.py contemplation-dir")
    directory = Path(argv[1])
    if not directory.is_dir():
        sys.exit(f"error: {directory} is not a directory")
    manifest = build_manifest(directory)
    out = directory / "manifest.json"
    out.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(manifest)} entries to {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
