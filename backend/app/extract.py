"""Process boundary for parsing untrusted files. Run with python -m app.extract."""

import csv
import io
import json
import os
import subprocess
import sys
import tempfile
import warnings
from pathlib import Path

import pypdfium2 as pdfium
from PIL import Image, ImageOps
from pypdf import PdfReader

from .config import MAX_PAGES, OCR_LANG

Image.MAX_IMAGE_PIXELS = 20_000_000
warnings.simplefilter("error", Image.DecompressionBombWarning)


class ExtractionError(Exception):
    pass


def ocr(image: Image.Image) -> tuple[str, str, float | None]:
    image = image.convert("RGB")
    image.thumbnail((2400, 2400))
    try:
        with tempfile.TemporaryDirectory(prefix="ocr-") as directory:
            raster = Path(directory) / "page.png"
            result = Path(directory) / "result"
            image.save(raster)
            command = [
                os.getenv("LEXSHIELD_TESSERACT", "tesseract"),
                str(raster),
                str(result),
                "-l",
                OCR_LANG,
                "-c",
                "tessedit_create_tsv=1",
            ]
            if tessdata := os.getenv("TESSDATA_PREFIX"):
                command.extend(["--tessdata-dir", tessdata])
            # A frozen engine changes the DLL search path for Windows children.
            # Restore the normal loader search for the separate Tesseract bundle.
            if os.name == "nt" and getattr(sys, "frozen", False):
                import ctypes

                if not ctypes.windll.kernel32.SetDllDirectoryW(None):
                    return "", "ocr_unavailable", None
                try:
                    run_tesseract(command)
                finally:
                    ctypes.windll.kernel32.SetDllDirectoryW(sys._MEIPASS)
            else:
                run_tesseract(command)
            output = result.with_suffix(".tsv").read_text(encoding="utf-8")
    except (OSError, subprocess.SubprocessError, UnicodeError) as error:
        if diagnostics := os.getenv("LEXSHIELD_OCR_DIAGNOSTICS"):
            executable = Path(os.getenv("LEXSHIELD_TESSERACT", "tesseract"))
            tessdata_path = Path(os.getenv("TESSDATA_PREFIX", ""))
            has_models = all(
                (tessdata_path / f"{lang}.traineddata").is_file() for lang in OCR_LANG.split("+")
            )
            Path(diagnostics).write_text(
                f"OCR error={type(error).__name__} returncode={getattr(error, 'returncode', None)} "
                f"winerror={getattr(error, 'winerror', None)} exe={executable.is_file()} "
                f"models={has_models}\n",
                encoding="utf-8",
            )
        return "", "ocr_unavailable", None
    words = [
        row
        for row in csv.DictReader(io.StringIO(output), delimiter="\t")
        if row.get("level") == "5" and row.get("text") and row["text"].strip()
    ]
    if not words:
        return "", "ocr", None
    lines: dict[tuple[str, ...], list[str]] = {}
    confidence = []
    for word in words:
        key = tuple(word[field] for field in ("block_num", "par_num", "line_num"))
        lines.setdefault(key, []).append(word["text"])
        confidence.append(float(word["conf"]))
    return (
        "\n".join(" ".join(line) for line in lines.values()),
        "ocr",
        round(max(0, sum(confidence) / len(confidence)) / 100, 2),
    )


def run_tesseract(command: list[str]) -> None:
    subprocess.run(
        command,
        stdin=subprocess.DEVNULL,
        capture_output=True,
        check=True,
        timeout=16,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )


def record(
    output: Path,
    number: int,
    text: str,
    method: str,
    quality: float | None,
    image: Image.Image | None,
    truncated: bool = False,
) -> dict:
    if image is not None:
        image = image.convert("RGB")
        image.thumbnail((1050, 1400))
        image.save(output / f"{number}.jpg", quality=78)
    return {
        "number": number,
        "text": text[:100_000],
        "method": method,
        "quality": quality,
        "truncated": truncated or len(text) > 100_000,
    }


def extract_pdf(source: Path, output: Path) -> list[dict]:
    reader = PdfReader(source)
    if reader.is_encrypted:
        raise ExtractionError("password")
    count = len(reader.pages)
    if not count:
        raise ExtractionError("empty")
    if count > MAX_PAGES:
        raise ExtractionError("pages_limit")

    pages = []
    with pdfium.PdfDocument(source) as pdf:
        for index, page in enumerate(reader.pages):
            text = page.extract_text() or ""
            raster = pdf[index]
            try:
                width, height = raster.get_size()
                if width <= 0 or height <= 0:
                    raise ExtractionError("invalid")
                needs_ocr = len(text.strip()) < 25
                bitmap = raster.render(scale=min(3, (2100 if needs_ocr else 1300) / max(width, height)))
                try:
                    image = bitmap.to_pil().copy()
                finally:
                    bitmap.close()
            finally:
                raster.close()
            method, quality = "pdf", None
            if needs_ocr:
                ocr_text, method, quality = ocr(image)
                if ocr_text:
                    text = ocr_text
                elif text.strip():
                    method, quality = "pdf_sparse", None
            pages.append(record(output, index + 1, text, method, quality, image))
    return pages


def main() -> None:
    source, output = map(Path, sys.argv[1:3])
    mime = sys.argv[3]
    if os.name != "nt":
        import resource

        resource.setrlimit(resource.RLIMIT_AS, (768 * 1024**2, 768 * 1024**2))
        resource.setrlimit(resource.RLIMIT_CPU, (45, 46))
        resource.setrlimit(resource.RLIMIT_FSIZE, (32 * 1024**2, 32 * 1024**2))
    try:
        if mime == "text/plain":
            pages = [record(output, 1, source.read_text(encoding="utf-8"), "text", None, None)]
        elif mime == "application/pdf":
            pages = extract_pdf(source, output)
        else:
            with Image.open(source, formats=["PNG", "JPEG"]) as original:
                image = ImageOps.exif_transpose(original)
                text, method, quality = ocr(image)
                pages = [record(output, 1, text, method, quality, image)]
        (output / "pages.json").write_text(json.dumps(pages), encoding="utf-8")
    except ExtractionError as error:
        (output / "error").write_text(str(error))
    except Exception:  # noqa: BLE001 - isolate parser failures
        (output / "error").write_text("invalid")


if __name__ == "__main__":
    main()
