"""Generate quotes.embeddings.json for the quotes table (pages/tables).

Run:  python pages/scripts/build_embeddings.py
Outputs: pages/tables/data/quotes.embeddings.json  {quote, author, vector}[]
         vector = base64-encoded little-endian float32[384] (normalized)
"""
import base64
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CSV_PATH = ROOT / "resources" / "quotes.csv"
# Dotted name so the tables page never lists it as a table (it only loads ?file=<stem>).
OUT_PATH = Path(__file__).resolve().parents[1] / "tables" / "data" / "quotes.embeddings.json"
MODEL = "sentence-transformers/all-MiniLM-L6-v2"


def embed(texts: list[str]) -> list[str]:
    from sentence_transformers import SentenceTransformer

    model = SentenceTransformer(MODEL)
    vectors = model.encode(texts, normalize_embeddings=True).astype("<f4")
    return [base64.b64encode(v.tobytes()).decode("ascii") for v in vectors]


def main() -> None:
    rows = []
    with open(CSV_PATH, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            quote = row["quote"].strip().strip('"')
            author = row["author"].strip()
            if quote:
                rows.append({"quote": quote, "author": author})

    vectors = embed([f'{r["quote"]} — {r["author"]}' for r in rows])
    data = [{**r, "vector": v} for r, v in zip(rows, vectors, strict=True)]
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)  # CI runs this before build_tables.py
    OUT_PATH.write_text(json.dumps(data), encoding="utf-8")
    print(f"Wrote {len(data)} embeddings to {OUT_PATH}")


if __name__ == "__main__":
    main()
