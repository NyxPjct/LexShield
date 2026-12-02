"""Resolve Windows OCR imports against the distribution and documented redistributables."""

import os
import re
import shutil
import sys
from pathlib import Path

import pefile

stage = Path(sys.argv[1]).resolve()
system = Path(os.environ["WINDIR"]) / "System32"
program_files = Path(os.environ.get("ProgramFiles", "C:/Program Files"))
redist = sorted(program_files.glob("Microsoft Visual Studio/*/*/VC/Redist/MSVC/*/x64/*"), reverse=True)
redist.extend(sorted(program_files.glob("Microsoft Visual Studio/*/*/VC/Redist/MSVC/*/onecore/x64/*"),
                     reverse=True))
is_vc = re.compile(r"(concrt|mfc|mfcm|msvcp|vcruntime|vcomp|vcamp|atl)\d+.*\.dll$", re.IGNORECASE)
pending = [stage / "tesseract.exe"]
seen: set[str] = set()
missing: set[str] = set()
copied: set[str] = set()
while pending:
    target = pending.pop()
    name = target.name.lower()
    if name in seen:
        continue
    seen.add(name)
    with pefile.PE(str(target), fast_load=True) as binary:
        binary.parse_data_directories(
            directories=[
                pefile.DIRECTORY_ENTRY["IMAGE_DIRECTORY_ENTRY_IMPORT"],
                pefile.DIRECTORY_ENTRY["IMAGE_DIRECTORY_ENTRY_DELAY_IMPORT"],
            ]
        )
        imports = [
            item.dll.decode("ascii")
            for entry in ("DIRECTORY_ENTRY_IMPORT", "DIRECTORY_ENTRY_DELAY_IMPORT")
            for item in getattr(binary, entry, [])
        ]
    for dll in imports:
        if dll.lower() in seen or dll.lower().startswith(("api-ms-win-", "ext-ms-")):
            continue
        local = stage / dll
        if not local.is_file() and is_vc.fullmatch(dll):
            match = next((directory / dll for directory in redist if (directory / dll).is_file()), None)
            if match:
                shutil.copy2(match, local)
                copied.add(dll)
        if local.is_file():
            pending.append(local)
        elif not (system / dll).is_file():
            missing.add(dll)

summary = f"OCR dependency scan: copied={sorted(copied)} unresolved={sorted(missing)}\n"
Path(sys.argv[2]).write_text(summary, encoding="utf-8")
print(summary, end="")
if missing:
    raise SystemExit(1)
