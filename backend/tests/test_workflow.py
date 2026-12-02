import io
import shutil
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app import worker
from app.db import DB, Document, now
from app.main import app

PREFIX = "/api/v1"
HEADERS = {"X-LexShield-Request": "1"}
PDF_FIXTURE = Path(__file__).resolve().parents[2] / "apps/web/tests/fixtures/contrato-ficticio.pdf"
TEXT = "Cláusula fictícia: 📄 existe multa por cancelamento antecipado."


@pytest.fixture(scope="module", autouse=True)
def migrated_database():
    command.upgrade(Config("alembic.ini"), "head")


def account(name):
    client = TestClient(app, headers=HEADERS)
    assert (
        client.post(
            f"{PREFIX}/auth/register",
            json={
                "name": name,
                "email": f"{name}@example.test",
                "password": "ficticia-teste-123",
            },
        ).status_code
        == 201
    )
    return client


def pdf_bytes(
    password=None,
    clauses=(
        "Contrato ficticio de locacao para testes.",
        "Existe multa por cancelamento antecipado.",
    ),
):
    pdf = PdfWriter()
    for text in clauses:
        page = pdf.add_blank_page(width=400, height=500)
        font = DictionaryObject(
            {
                NameObject("/Type"): NameObject("/Font"),
                NameObject("/Subtype"): NameObject("/Type1"),
                NameObject("/BaseFont"): NameObject("/Helvetica"),
            }
        )
        page[NameObject("/Resources")] = DictionaryObject(
            {
                NameObject("/Font"): DictionaryObject({NameObject("/F1"): font}),
            }
        )
        stream = DecodedStreamObject()
        stream.set_data(f"BT /F1 14 Tf 30 440 Td ({text}) Tj ET".encode())
        # PDF streams must be indirect objects so that renderers can load them.
        page.replace_contents(stream)
    if password:
        pdf.encrypt(password)
    output = io.BytesIO()
    pdf.write(output)
    return output.getvalue()


def run_job(client, doc):
    assert doc["stage"] == "queued"
    assert worker.tick()
    response = client.get(f"{PREFIX}/documents/{doc['id']}")
    assert response.status_code == 200
    return response.json()


def test_pdf_evidence_isolation_and_deletion():
    a, b = account("ana"), account("bruno")
    uploaded = a.post(
        f"{PREFIX}/documents",
        data={
            "title": "Contrato fictício",
            "retain": "true",
            "category": "rental",
            "jurisdiction": "BR",
        },
        files={"file": ("fixture.pdf", PDF_FIXTURE.read_bytes(), "application/pdf")},
    )
    assert uploaded.status_code == 202
    doc = run_job(a, uploaded.json())
    assert doc["stage"] == "complete", doc["error"]
    assert doc["result"]["pages_analyzed"] == 2
    assert doc["result"]["ai_status"] == "not_requested"
    assert doc["language"] == "auto"
    cite = doc["result"]["findings"][0]["evidence"]
    assert cite["page"] == 2
    path = f"{PREFIX}/documents/{doc['id']}"
    page = a.get(f"{path}/pages/2").json()
    assert page["text"][cite["start"] : cite["end"]] == cite["quote"]
    preview = a.get(f"{path}/pages/2/preview")
    assert preview.status_code == 200
    assert preview.content.startswith(b"\xff\xd8")
    with Image.open(io.BytesIO(preview.content)) as rendered:
        assert rendered.convert("L").getextrema()[0] < 160, "The PDF preview is blank"
    for route in [path, f"{path}/pages/2", f"{path}/pages/2/preview"]:
        assert b.get(route).status_code == 404
    assert b.get(f"{PREFIX}/documents").json()["items"] == []
    assert b.delete(path).status_code == 404
    assert a.delete(path).status_code == 204
    assert a.get(f"{path}/pages/2").status_code == 404


def test_text_and_auth_controls():
    client = account("carla")
    assert (
        "HttpOnly"
        in client.post(
            f"{PREFIX}/auth/login",
            json={
                "email": "carla@example.test",
                "password": "ficticia-teste-123",
            },
        ).headers["set-cookie"]
    )
    anonymous = TestClient(app)
    assert anonymous.get(f"{PREFIX}/documents").status_code == 401
    assert (
        anonymous.post(f"{PREFIX}/documents/text", json={"title": "Teste", "text": TEXT}).status_code
        == 403
    )
    invalid = client.post(
        f"{PREFIX}/documents",
        data={"title": "Inválido"},
        files={"file": ("fixture.pdf", b"not a pdf", "application/pdf")},
    )
    assert invalid.status_code == 415
    unavailable = client.post(
        f"{PREFIX}/documents/text", json={"title": "Teste", "text": TEXT, "use_ai": True}
    )
    assert unavailable.status_code == 503
    created = client.post(f"{PREFIX}/documents/text", json={"title": "Teste", "text": TEXT}).json()
    doc = run_job(client, created)
    path = f"{PREFIX}/documents/{doc['id']}"
    assert doc["expires_at"] > doc["created_at"]
    assert doc["result"]["findings"][0]["evidence"]["quote"] == TEXT
    with DB.begin() as db:
        db.get_one(Document, doc["id"]).expires_at = now() - 1
    assert client.get(path).status_code == 404
    worker.cleanup()
    with DB() as db:
        assert db.get(Document, doc["id"]) is None
    assert client.post(f"{PREFIX}/auth/logout", json={}).status_code == 204
    assert client.get(f"{PREFIX}/me").status_code == 401


def test_cancel_and_encrypted_pdf():
    client = account("diego")
    queued = client.post(f"{PREFIX}/documents/text", json={"title": "Cancelar", "text": TEXT}).json()
    path = f"{PREFIX}/documents/{queued['id']}"
    assert client.post(f"{path}/cancel", json={}).status_code == 204
    assert not worker.tick()
    assert client.get(path).json()["stage"] == "cancelled"
    protected = client.post(
        f"{PREFIX}/documents",
        data={"title": "Protegido"},
        files={"file": ("fixture.pdf", pdf_bytes("ficticia"), "application/pdf")},
    ).json()
    assert run_job(client, protected)["error"] == "password"


def test_international_pdf():
    client = account("international")
    clause = "A termination fee of 50 USD applies under this agreement."
    response = client.post(
        f"{PREFIX}/documents",
        data={"title": "Sample contract", "language": "en", "jurisdiction": "other"},
        files={"file": ("contract.pdf", pdf_bytes(clauses=[clause]), "application/pdf")},
    )
    assert response.status_code == 202
    doc = run_job(client, response.json())
    assert doc["language"] == "en"
    assert doc["jurisdiction"] == "other"
    assert doc["stage"] == "complete"
    finding = next(f for f in doc["result"]["findings"] if f["category"] == "penalty")
    assert finding["title"] == "Multa ou penalidade"
    assert finding["evidence"]["quote"] == clause
    localized = client.get(
        f"{PREFIX}/documents/{doc['id']}", headers={"X-LexShield-Locale": "en"}
    ).json()
    translated = next(f for f in localized["result"]["findings"] if f["category"] == "penalty")
    assert translated["title"] == "Penalty or fee"
    assert translated["evidence"] == finding["evidence"]
    assert "The highlighted excerpts cover" in localized["result"]["summary"]
    assert client.get(f"{PREFIX}/documents/{doc['id']}").json() == doc
    history = client.get(f"{PREFIX}/documents", headers={"X-LexShield-Locale": "en"}).json()
    assert history["items"][0] == localized

    anonymous = TestClient(app, headers={"X-LexShield-Locale": "en"})
    response = anonymous.get(f"{PREFIX}/me")
    assert response.status_code == 401
    assert response.json()["detail"] == "Sign in to continue."


@pytest.mark.parametrize(
    ("format_name", "mime", "language", "clause", "keyword"),
    [
        ("PNG", "image/png", "pt", "Contrato ficticio: multa.", "multa"),
        (
            "PDF",
            "application/pdf",
            "en",
            "A termination fee applies to this contract.",
            "termination fee",
        ),
    ],
)
def test_raster_ocr(monkeypatch, format_name, mime, language, clause, keyword):
    if not shutil.which("tesseract"):
        pytest.skip("Tesseract indisponível")
    monkeypatch.setattr(worker, "OCR_LANG", "missing_test_language")
    image = Image.new("RGB", (1000, 250), "white")
    try:
        font = ImageFont.truetype("DejaVuSans.ttf", 42)
    except OSError:
        pytest.skip("Fonte DejaVu indisponível")
    ImageDraw.Draw(image).text((30, 65), clause, fill="black", font=font)
    output = io.BytesIO()
    image.save(output, format=format_name)
    client = account(f"elisa-{format_name.lower()}")
    created = client.post(
        f"{PREFIX}/documents",
        data={"title": "Digitalizado", "language": language},
        files={"file": (f"fixture.{format_name.lower()}", output.getvalue(), mime)},
    ).json()
    doc = run_job(client, created)
    assert doc["stage"] == "complete"
    assert doc["result"]["pages_analyzed"] == 1
    page = client.get(f"{PREFIX}/documents/{doc['id']}/pages/1").json()
    assert page["method"] == "ocr"
    assert keyword in page["text"].lower()
    assert any(f["category"] == "penalty" for f in doc["result"]["findings"])
