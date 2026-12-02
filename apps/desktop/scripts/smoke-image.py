"""Generate a fictitious raster contract for the installer smoke test."""

import os
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

font = Path(os.environ["WINDIR"]) / "Fonts" / "arial.ttf" if os.name == "nt" else "DejaVuSans.ttf"
image = Image.new("RGB", (1600, 400), "white")
ImageDraw.Draw(image).text(
    (65, 110), "Cláusula fictícia: multa por rescisão antecipada.",
    fill="black", font=ImageFont.truetype(font, 54),
)
image.save(sys.argv[1])
