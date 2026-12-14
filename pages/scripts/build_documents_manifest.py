#!/usr/bin/env python3
"""Build manifest.json for a directory of markdown documents.

Each file is named ``YYYYMMDD_Title.md`` for a document dated to a day, or
``YYYYMM-YYYYMM_title.md`` for one that spans months, ``xxx`` standing in for
the end while it is still running.  The manifest lists every file
newest-first, a period by where it ends and one still running before them
all, with its body already rendered to HTML, and is consumed by
``pages/shared/documents.js``, which expands a document in place.

In the deployed site this script runs on ``_site/<section>``, which also
holds the page's own ``index.html``; non-markdown files are therefore
skipped silently.
"""

from __future__ import annotations

import datetime
import json
import re
import sys
from pathlib import Path

from markdown_to_html import blocks, split_heading

NAME_RE = re.compile(
    r"^(?P<start>\d{6}(?:\d{2})?)"  # 20261213, or 202001 when a period follows
    r"(?:-(?P<end>\d{6}|xxx))?"  # -202104, or -xxx while still running
    r"[_-](?P<stem>.+)\.md$",
    re.IGNORECASE,
)


def to_iso(digits: str) -> str:
    """Turn ``20261213`` into ``2026-12-13`` and ``202001`` into ``2020-01``.

    Raises ``ValueError`` if they are not a date, a month being judged by its
    first day.
    """
    iso = f"{digits[:4]}-{digits[4:6]}-{digits[6:] or '01'}"
    datetime.date.fromisoformat(iso)
    return iso if digits[6:] else iso[:-3]


def parse(path: Path) -> dict[str, str | None] | None:
    """Return the manifest entry for ``path`` or ``None`` if misnamed.

    The title is the file's first ``# `` heading, as on GitHub; without one it
    falls back to the camel-case split of the file name.
    """
    match = NAME_RE.match(path.name)
    if match is None:
        return None
    start, end, stem = match["start"], match["end"], match["stem"]
    try:
        iso_date = to_iso(start)
        iso_end = to_iso(end) if end and end.lower() != "xxx" else None
    except ValueError:
        return None
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeDecodeError):
        lines = []
    title, body = split_heading(lines)
    if title is None:
        title = split_camel_case(stem)
    entry = {"file": path.name, "date": iso_date, "title": title, "html": "\n".join(blocks(body))}
    # only a document that spans months has an end, None while it is still running
    if end is not None:
        entry["end"] = iso_end
    return entry


def split_camel_case(stem: str) -> str:
    """Turn ``FearOfDeath`` into ``Fear of death``."""
    words = re.findall(r"[A-Z]+(?![a-z])|[A-Z][a-z0-9]*|[a-z0-9]+", stem)
    if not words:
        return stem
    first, *rest = words
    return " ".join([first, *(word.lower() for word in rest)])


def build_manifest(directory: Path) -> list[dict[str, str | None]]:
    manifest: list[dict[str, str | None]] = []
    for path in sorted(directory.iterdir()):
        if not path.is_file() or path.suffix.lower() != ".md":
            continue
        entry = parse(path)
        if entry is None:
            print(
                f"warning: skipping {path.name} (expected YYYYMMDD_Title.md or YYYYMM-YYYYMM_title.md)",
                file=sys.stderr,
            )
            continue
        manifest.append(entry)
    # newest first: a period by where it ends, one that is still running before them all
    manifest.sort(key=lambda e: (e.get("end") is None, e.get("end") or "", e["date"], e["file"]), reverse=True)
    return manifest


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        sys.exit("usage: build_documents_manifest.py documents-dir")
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
