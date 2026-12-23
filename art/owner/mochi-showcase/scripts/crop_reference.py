"""Cut the four turnaround angles out of the reference sheet, feathering only the crop edges.

    python scripts/crop_reference.py <folder with the sheet jpgs>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "../uploads")
OUT = Path(__file__).resolve().parent.parent / "public" / "reference"
STEM = "file_0000000075e482108645fd189a902153~%d.jpg"

# view: (sheet, crop box in sheet pixels)
CROPS = {
    "front": (5, (16, 60, 217, 324)),
    "side": (3, (150, 72, 288, 236)),
    "back": (3, (288, 72, 430, 236)),
    "three-quarter": (3, (436, 72, 588, 236)),
}
SCALE = 4

OUT.mkdir(parents=True, exist_ok=True)
for name, (sheet, box) in CROPS.items():
    im = Image.open(SRC / (STEM % sheet)).convert("RGB").crop(box)
    im = im.resize((im.width * SCALE, im.height * SCALE), Image.LANCZOS)
    h, w = im.height, im.width
    edge = lambda n: np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / (5 * SCALE), 0, 1)
    alpha = np.minimum.outer(edge(h), edge(w))
    if name == "front":  # drop the start of the "Head ~75-80%" label that overlaps the crop
        alpha[66 * SCALE : 96 * SCALE, 190 * SCALE :] = 0
    im.putalpha(Image.fromarray((alpha * 255).astype("uint8")))
    im.save(OUT / f"{name}.webp", quality=90)
    print(name, box, im.size)
