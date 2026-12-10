"""Generate one JSON file per CSV in resources/ for the tables site.

Run:  python pages/scripts/build_tables.py
Outputs: pages/tables/data/<csv-stem>.json  {"name", "columns", "count", "rows"}[]
         rows = list of row arrays (cell order matches "columns")

Every *.csv in resources/ becomes a table, so a new CSV only needs to be
dropped in and linked from pages/index.html. Cells are kept verbatim
(embedded newlines included); the csv module handles quoting and CRLF.
"""

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CSV_DIR = ROOT / "resources"
OUT_DIR = Path(__file__).resolve().parents[1] / "tables" / "data"


def read_table(path: Path) -> dict:
    """Return {"name", "columns", "count", "rows"} for one CSV file."""
    with open(path, newline="", encoding="utf-8") as f:
        reader = csv.reader(f)
        try:
            columns = next(reader)
        except StopIteration:
            columns = []
        rows = [row for row in reader if any(cell.strip() for cell in row)]
    return {
        "name": path.stem,
        "columns": columns,
        "count": len(rows),
        "rows": rows,
    }


def main() -> None:
    csv_paths = sorted(CSV_DIR.glob("*.csv"))
    if not csv_paths:
        raise SystemExit(f"error: no CSV files found in {CSV_DIR}")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for path in csv_paths:
        table = read_table(path)
        out = OUT_DIR / f"{path.stem}.json"
        out.write_text(json.dumps(table, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"Wrote {table['count']:>4} rows x {len(table['columns'])} cols to {out}")


if __name__ == "__main__":
    main()
