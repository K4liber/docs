"""Generate manifest.json for the memes page.

Run:  python pages/scripts/build_memes_manifest.py _site/memes
Outputs: <dir>/manifest.json  [{"file": "20261208-01.jpeg", "date": "2026-12-08"}[]

Images are named YYYYMMDD-NN.ext. The manifest is newest-first
(latest date, then highest NN) so the page shows the most recent memes on top.
Files that don't match the naming scheme are skipped with a warning.
"""

import json
import re
import sys
from pathlib import Path

IMAGE_EXTENSIONS = {".jpeg", ".jpg", ".png", ".webp", ".gif"}
NAME_RE = re.compile(r"^(\d{8})-(\d+)\.(\w+)$", re.IGNORECASE)


def parse(path: Path):
    """Return (date_iso, seq, ext) for a meme file, or None if the name doesn't match."""
    m = NAME_RE.match(path.name)
    if not m:
        return None
    yyyymmdd, seq, _ = m.groups()
    return f"{yyyymmdd[:4]}-{yyyymmdd[4:6]}-{yyyymmdd[6:]}", int(seq), path.suffix.lower()


def build_manifest(directory: Path) -> list[dict]:
    entries = []
    for path in sorted(directory.iterdir()):
        if not path.is_file() or path.suffix.lower() not in IMAGE_EXTENSIONS:
            continue
        parsed = parse(path)
        if parsed is None:
            print(f"warning: skipping {path.name} (expected YYYYMMDD-NN.ext)", file=sys.stderr)
            continue
        date_iso, seq, _ext = parsed
        entries.append({"file": path.name, "date": date_iso, "seq": seq})
    # newest first: latest date, then highest sequence number
    entries.sort(key=lambda e: (e["date"], e["seq"]), reverse=True)
    return entries


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit("usage: build_memes_manifest.py <image-dir>")
    directory = Path(sys.argv[1])
    if not directory.is_dir():
        sys.exit(f"error: {directory} is not a directory")

    entries = build_manifest(directory)
    manifest = [{"file": e["file"], "date": e["date"]} for e in entries]
    out = directory / "manifest.json"
    out.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(manifest)} entries to {out}")


if __name__ == "__main__":
    main()
