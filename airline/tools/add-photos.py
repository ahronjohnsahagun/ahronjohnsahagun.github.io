#!/usr/bin/env python3
"""Add checked photos:  python3 tools/add-photos.py <folder>
Name each file after its slot (paris.jpg, tokyo-2.png ...; see PHOTOS.md).
Look at every photo full size first: this script cannot detect people."""
import hashlib, json, pathlib, re, sys
from PIL import Image, ImageOps

root = pathlib.Path(__file__).resolve().parent.parent
data = root / "js/data"
dests = re.findall(r'\{ id: "(\w+)"', (data / "destinations.js").read_text())
slots = set(dests) | set(re.findall(r'id: "(\w+-\d)"', (data / "spots.js").read_text())) | {"hero"} | {d + "-culture" for d in dests} | set(re.findall(r'slot: "([\w-]+)"', (data / "guides.js").read_text()))

manifest = (data / "photos.js").read_text()
entries = json.loads(re.search(r"/\*start\*/(.*)/\*end\*/", manifest, re.S).group(1))
(root / "img/dest").mkdir(parents=True, exist_ok=True)
seen = {hashlib.sha256((root / e["src"]).read_bytes()).hexdigest(): k for k, e in entries.items()}

for f in sorted(pathlib.Path(sys.argv[1]).iterdir()):
    slot = f.stem.lower()
    if f.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
        continue
    if slot not in slots:
        print(f"skipped {f.name}: no slot called '{slot}'"); continue
    im = ImageOps.exif_transpose(Image.open(f)).convert("RGB")
    im.thumbnail((2000, 2000))
    out = root / f"img/dest/{slot}.jpg"
    tmp = out.with_suffix(".tmp")
    im.save(tmp, "JPEG", quality=82, optimize=True, progressive=True)
    digest = hashlib.sha256(tmp.read_bytes()).hexdigest()
    if seen.get(digest, slot) != slot:
        print(f"skipped {f.name}: same picture as '{seen[digest]}'"); tmp.unlink(); continue
    tmp.replace(out); seen[digest] = slot
    entries[slot] = {"src": f"img/dest/{slot}.jpg", "pos": entries.get(slot, {}).get("pos", "center")}
    print(f"added {slot} ({im.width}x{im.height})" + ("  - small, may look soft" if max(im.size) < 1400 else ""))

body = json.dumps(entries, indent=2, sort_keys=True)
(data / "photos.js").write_text(re.sub(r"/\*start\*/.*/\*end\*/", lambda _: f"/*start*/{body}/*end*/", manifest, flags=re.S))
print(f"{len(entries)}/{len(slots)} slots filled")
