"""Package the native LexShield engine for the current platform."""

from pathlib import Path
from shutil import move, rmtree

from PyInstaller.__main__ import run

root = Path(__file__).resolve().parents[3]
backend = root / "backend"
stage = root / "apps" / "desktop" / "stage"
output = stage / ".build-engine"
work = stage / ".work-engine"
engine = stage / "backend"
rmtree(engine, ignore_errors=True)
run([
    "--name", "lexshield-engine", "--onedir", "--noconfirm", "--clean",
    "--distpath", str(output), "--workpath", str(work), "--specpath", str(stage),
    "--add-data", f"{backend / 'migrations'}:migrations",
    "--collect-all", "pypdfium2", "--collect-all", "pypdfium2_raw", "--collect-data", "certifi",
    "--recursive-copy-metadata", "fastapi", "--recursive-copy-metadata", "httpx",
    "--recursive-copy-metadata", "pypdfium2", "--copy-metadata", "pillow",
    "--copy-metadata", "pypdf", "--copy-metadata", "uvicorn", "--recursive-copy-metadata", "alembic",
    "--hidden-import", "sqlalchemy.dialects.sqlite.pysqlite",
    "--hidden-import", "uvicorn.loops.asyncio", "--hidden-import", "uvicorn.protocols.http.h11_impl",
    "--hidden-import", "uvicorn.lifespan.on", str(backend / "desktop_entry.py"),
])
move(output / "lexshield-engine", engine)
rmtree(output)
rmtree(work)
(stage / "lexshield-engine.spec").unlink()
