"""Generate a fictitious raster contract for the installer smoke test."""

import os
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

font = Path(os.environ["WINDIR"]) / "Fonts" / "arial.ttf" if os.name == "nt" else "DejaVuSans.ttf"
text = {
    "pt": "Cláusula fictícia: multa por rescisão antecipada.",
    "en": "A termination fee applies to this contract.",
}[sys.argv[2] if len(sys.argv) > 2 else "pt"]
image = Image.new("RGB", (1600, 400), "white")
ImageDraw.Draw(image).text(
    (65, 110), text,
    fill="black", font=ImageFont.truetype(font, 54),
)
image.save(sys.argv[1])
