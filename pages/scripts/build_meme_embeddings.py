"""Build the Pages search index after build_memes_manifest.py, reusing cached image hashes."""

import hashlib
import io
import json
import subprocess
from pathlib import Path

from build_embeddings import ROOT, embed

VISION_MODEL = "HuggingFaceTB/SmolVLM-500M-Instruct"


def describe(paths: list[Path]) -> list[dict]:
    import torch
    from PIL import Image, ImageOps
    from transformers import AutoModelForImageTextToText, AutoProcessor

    processor = AutoProcessor.from_pretrained(VISION_MODEL)
    model = AutoModelForImageTextToText.from_pretrained(
        VISION_MODEL, use_safetensors=True, attn_implementation="eager"
    ).eval()
    prompt = processor.apply_chat_template(
        [{"role": "user", "content": [
            {"type": "image"},
            {"type": "text", "text": "Describe the scene and the reaction or joke in this meme in two short English sentences."},
        ]}],
        add_generation_prompt=True,
        tokenize=False,
    )
    rows = []
    for path in paths:
        print(f"Indexing {path.name}", flush=True)
        with Image.open(path) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
        png = io.BytesIO()
        image.save(png, format="PNG")
        text = subprocess.run(
            ["tesseract", "stdin", "stdout", "-l", "eng+pol", "--psm", "11"],
            input=png.getvalue(),
            stdout=subprocess.PIPE, check=True, timeout=60,
        ).stdout.decode("utf-8")
        inputs = processor(text=prompt, images=[image], return_tensors="pt")
        with torch.inference_mode():
            tokens = model.generate(**inputs, max_new_tokens=80, do_sample=False)
        caption = processor.decode(tokens[0, inputs.input_ids.shape[1]:], skip_special_tokens=True)
        if not caption.strip():
            raise ValueError(f"Empty caption for {path.name}")
        rows.append({"description": caption.strip(), "text": " ".join(text.split())})
    return rows


def build(directory: Path, cache: Path) -> None:
    manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
    previous = json.loads(cache.read_text(encoding="utf-8")) if cache.exists() else {}
    hashes = {}
    missing = {}
    for item in manifest:
        path = directory / item["file"]
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        hashes[path.name] = digest
        if digest not in previous:
            missing[digest] = path

    if missing:
        rows = describe(list(missing.values()))
        vectors = embed([f'{row["description"]} {row["text"]}' for row in rows])
        for digest, row, vector in zip(missing, rows, vectors, strict=True):
            previous[digest] = {**row, "vector": vector}

    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps({key: previous[key] for key in hashes.values()}), encoding="utf-8")
    index = [{"file": name, **previous[key]} for name, key in hashes.items()]
    (directory / "memes.embeddings.json").write_text(json.dumps(index), encoding="utf-8")
    print(f"Indexed {len(index)} memes ({len(missing)} new images)")


if __name__ == "__main__":
    build(ROOT / "_site" / "memes", ROOT / ".meme-cache" / "index.json")
