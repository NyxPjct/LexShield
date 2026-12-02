import json
import logging
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from sqlalchemy import delete, or_, select, update

from .analysis import analyze
from .config import MAX_PAGES, OCR_LANG
from .db import DB, Document, LimitEvent, Page, Session, now, uid
from .languages import OCR_MODELS

LEASE_SECONDS = 180
MAX_ATTEMPTS = 2
LOG = logging.getLogger("lexshield.worker")


class ProcessingError(Exception):
    pass


def active():
    return or_(Document.expires_at.is_(None), Document.expires_at > now())


def eligible():
    return or_(
        Document.stage == "queued",
        Document.stage.in_(["extracting", "analyzing"]) & (Document.lease_until <= now()),
    )


def claim() -> Document | None:
    with DB.begin() as db:
        candidate = (
            select(Document.id)
            .where(eligible(), active(), Document.attempts < MAX_ATTEMPTS)
            .order_by(Document.created_at, Document.id)
            .limit(1)
        )
        claimed = db.execute(
            update(Document)
            .where(
                Document.id == candidate.scalar_subquery(),
                eligible(),
                active(),
                Document.attempts < MAX_ATTEMPTS,
            )
            .values(
                stage="extracting",
                attempts=Document.attempts + 1,
                lease=uid(),
                lease_until=now() + LEASE_SECONDS,
            )
            .returning(Document)
        ).scalar_one_or_none()
    return claimed


def claim_scope(job: Document):
    return (Document.id == job.id, Document.lease == job.lease, Document.lease_until > now(), active())


def extraction_path() -> str:
    if os.name != "nt":
        return os.defpath

    paths: list[str] = []
    if tesseract := os.getenv("LEXSHIELD_TESSERACT"):
        paths.append(str(Path(tesseract).parent))
    if windows := os.getenv("SYSTEMROOT"):
        paths.extend([str(Path(windows) / "System32"), windows])
    return os.pathsep.join(paths) or os.defpath


def extract(job: Document) -> tuple[list[dict], list[Page]]:
    with tempfile.TemporaryDirectory(prefix="lexshield-") as folder:
        path = Path(folder)
        source = path / "input"
        source.write_bytes(job.content)
        safe_env = {
            "PATH": extraction_path(),
            "MAX_DOCUMENT_PAGES": str(MAX_PAGES),
            "OCR_LANG": OCR_MODELS.get(job.language, OCR_LANG),
            "OMP_THREAD_LIMIT": "1",
            "TMPDIR": folder,
            "TMP": folder,
            "TEMP": folder,
        }
        for name in (
            "TESSDATA_PREFIX",
            "LEXSHIELD_TESSERACT",
            "LEXSHIELD_OCR_DIAGNOSTICS",
            "SYSTEMROOT",
            "WINDIR",
            "SystemDrive",
            "COMSPEC",
            "USERPROFILE",
            "LOCALAPPDATA",
            "APPDATA",
            "PROGRAMDATA",
        ):
            if value := os.getenv(name):
                safe_env[name] = value
        command = (
            [sys.executable, "extract"]
            if getattr(sys, "frozen", False)
            else [sys.executable, "-m", "app.extract"]
        )
        try:
            subprocess.run(
                [*command, str(source), folder, job.media_type],
                env=safe_env,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=75,
                check=True,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
        except subprocess.TimeoutExpired:
            raise ProcessingError("extraction_timeout") from None
        except subprocess.CalledProcessError:
            raise ProcessingError("invalid") from None
        if (path / "error").exists():
            raise ProcessingError((path / "error").read_text())
        if not (path / "pages.json").is_file():
            raise ProcessingError("invalid")
        pages = json.loads((path / "pages.json").read_text(encoding="utf-8"))
        records = []
        for page in pages:
            preview = path / f"{page['number']}.jpg"
            records.append(
                Page(
                    document_id=job.id,
                    number=page["number"],
                    text=page["text"],
                    method=page["method"],
                    quality=page["quality"],
                    preview=preview.read_bytes() if preview.is_file() else None,
                )
            )
        return pages, records


def tick() -> bool:
    job = claim()
    if job is None:
        return False
    try:
        pages, records = extract(job)
        with DB.begin() as db:
            changed = db.execute(
                update(Document)
                .where(*claim_scope(job))
                .values(stage="analyzing")
                .returning(Document.id)
            )
            if changed.scalar_one_or_none() is None:
                return True
        result = analyze(pages, job.use_ai, job.jurisdiction, job.category, job.language)
        with DB.begin() as db:
            changed = db.execute(
                update(Document)
                .where(*claim_scope(job))
                .values(
                    stage="complete",
                    content=b"",
                    result=result.model_dump(mode="json"),
                    lease=None,
                    lease_until=None,
                )
                .returning(Document.id)
            )
            if changed.scalar_one_or_none() is not None:
                db.add_all(records)
    except ProcessingError as error:
        fail(job, str(error))
    except Exception as error:  # noqa: BLE001 - job and worker recovery boundary
        LOG.error("processing_error document=%s kind=%s", job.id, type(error).__name__)
        fail(job, "processing_error", retry=True)
    return True


def fail(job: Document, code: str, retry: bool = False):
    retry = retry and job.attempts < MAX_ATTEMPTS
    content_update = {} if retry else {"content": b""}
    with DB.begin() as db:
        db.execute(
            update(Document)
            .where(*claim_scope(job))
            .values(
                stage="queued" if retry else "failed",
                error=None if retry else code,
                lease=None,
                lease_until=None,
                **content_update,
            )
        )


def cleanup():
    with DB.begin() as db:
        db.execute(delete(Document).where(Document.expires_at <= now()))
        db.execute(delete(Session).where(Session.expires_at <= now()))
        db.execute(delete(LimitEvent).where(LimitEvent.created_at <= now() - 3600))
        db.execute(
            update(Document)
            .where(eligible(), Document.attempts >= MAX_ATTEMPTS)
            .values(stage="failed", error="processing_error", content=b"", lease=None, lease_until=None)
        )


def main():
    logging.basicConfig(level=logging.INFO)
    last_cleanup = 0
    while True:
        try:
            if now() - last_cleanup > 60:
                cleanup()
                last_cleanup = now()
            if not tick():
                time.sleep(1)
        except Exception as error:  # noqa: BLE001 - job and worker recovery boundary
            LOG.error("worker_error kind=%s", type(error).__name__)
            time.sleep(5)


if __name__ == "__main__":
    main()
