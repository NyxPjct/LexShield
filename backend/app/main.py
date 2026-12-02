import os
from secrets import compare_digest
from typing import Annotated

from fastapi import Cookie, FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.exception_handlers import http_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import defer
from starlette.exceptions import HTTPException as StarletteHTTPException

from .auth import COOKIE, CurrentUser, Database, digest, password_hash, start_session, verify_password
from .config import AI_ENABLED, COOKIE_SECURE, MAX_PAGES, MAX_UPLOAD, TEMP_HOURS
from .db import Document, LimitEvent, Page, Session, User, now
from .languages import DocumentLanguage
from .presentation import error_text, localized_document, request_locale
from .schemas import (
    Category,
    Credentials,
    DocumentList,
    DocumentView,
    Jurisdiction,
    Options,
    PageView,
    Profile,
    Register,
    TextDocument,
    Title,
)

app = FastAPI(
    title="LexShield AI",
    version="0.1.0",
    openapi_url="/api/v1/openapi.json",
    docs_url="/api/v1/docs",
    redoc_url=None,
)
API = "/api/v1"
DESKTOP_TOKEN = os.getenv("LEXSHIELD_DESKTOP_TOKEN", "")


def api_error(request: Request, detail: str, status_code: int) -> JSONResponse:
    return JSONResponse({"detail": error_text(request_locale(request), detail)}, status_code=status_code)


@app.exception_handler(StarletteHTTPException)
async def localized_http_error(request: Request, error: StarletteHTTPException) -> Response:
    if isinstance(error.detail, str):
        error = StarletteHTTPException(
            error.status_code, error_text(request_locale(request), error.detail), error.headers
        )
    return await http_exception_handler(request, error)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, _error: RequestValidationError) -> JSONResponse:
    return api_error(request, "Confira os campos, formatos e limites informados.", 422)


@app.middleware("http")
async def protect_requests(request: Request, call_next):
    if DESKTOP_TOKEN:
        token = request.headers.get("x-lexshield-desktop", "").encode()
        if not compare_digest(token, DESKTOP_TOKEN.encode()):
            return api_error(request, "Acesso restrito ao aplicativo local.", 403)
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        if request.headers.get("x-lexshield-request") != "1":
            return api_error(request, "Origem da solicitação inválida.", 403)
        if request.headers.get("transfer-encoding"):
            return api_error(request, "Envie um corpo com tamanho conhecido.", 411)
        length = request.headers.get("content-length")
        upload = request.url.path == f"{API}/documents"
        limit = MAX_UPLOAD + 64 * 1024 if upload else 650_000
        if length is None and request.method == "DELETE":
            length = "0"
        if length is None or not length.isascii() or not length.isdecimal() or len(length) > 12:
            return api_error(request, "Tamanho da solicitação obrigatório.", 411)
        if int(length) > limit:
            return api_error(request, "O envio excede o tamanho permitido.", 413)

    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


def limit(db: Database, bucket: str, maximum: int, period: int) -> None:
    count = db.scalar(
        select(func.count())
        .select_from(LimitEvent)
        .where(LimitEvent.bucket == bucket, LimitEvent.created_at >= now() - period)
    )
    if (count or 0) >= maximum:
        raise HTTPException(429, "Limite temporário atingido. Tente novamente mais tarde.")
    db.add(LimitEvent(bucket=bucket))
    db.commit()


@app.get(f"{API}/health")
def health(db: Database) -> dict[str, str]:
    db.execute(select(User.id).limit(1))
    return {"status": "ok"}


@app.get(f"{API}/capabilities")
def capabilities() -> dict:
    return {
        "ai_enabled": AI_ENABLED,
        "max_upload_mb": MAX_UPLOAD // 1024**2,
        "max_pages": MAX_PAGES,
        "temp_hours": TEMP_HOURS,
    }


@app.post(f"{API}/auth/register", status_code=201)
def register(body: Register, request: Request, response: Response, db: Database) -> Profile:
    limit(db, f"register:{request.client.host if request.client else '-'}", 12, 3600)
    user = User(email=body.email, name=body.name, password=password_hash(body.password))
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Já existe uma conta para este e-mail.") from None
    start_session(db, response, user)
    return Profile.model_validate(user)


@app.post(f"{API}/auth/login")
def login(body: Credentials, request: Request, response: Response, db: Database) -> Profile:
    limit(db, f"login:{request.client.host if request.client else '-'}", 30, 900)
    user = db.scalar(select(User).where(User.email == body.email))
    if not verify_password(body.password, user.password if user else None) or user is None:
        raise HTTPException(401, "E-mail ou senha inválidos.")
    start_session(db, response, user)
    return Profile.model_validate(user)


@app.post(f"{API}/auth/logout", status_code=204)
def logout(response: Response, db: Database, lex_session: Annotated[str | None, Cookie()] = None):
    if lex_session:
        db.execute(delete(Session).where(Session.digest == digest(lex_session)))
        db.commit()
    response.delete_cookie(COOKIE, secure=COOKIE_SECURE, httponly=True, samesite="lax")


@app.get(f"{API}/me")
def profile(user: CurrentUser) -> Profile:
    return Profile.model_validate(user)


def document_scope(owner: str):
    return (Document.owner_id == owner, (Document.expires_at.is_(None) | (Document.expires_at > now())))


def owned_document(db: Database, owner: str, doc_id: str) -> Document:
    doc = db.scalar(
        select(Document)
        .options(defer(Document.content))
        .where(Document.id == doc_id, *document_scope(owner))
    )
    if doc is None:
        raise HTTPException(404, "Documento indisponível.")
    return doc


def media_type(content: bytes) -> str:
    if content.startswith(b"%PDF-"):
        return "application/pdf"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    raise HTTPException(415, "Envie um PDF, PNG ou JPEG válido.")


def check_submission(db: Database, user: User, options: Options) -> None:
    if options.use_ai and not AI_ENABLED:
        raise HTTPException(503, "A integração com IA está indisponível.")
    limit(db, f"upload:{user.id}", 20, 3600)


def save(db: Database, user: User, options: Options, content: bytes, mime: str) -> DocumentView:
    import hashlib

    doc = Document(
        owner_id=user.id,
        title=options.title,
        media_type=mime,
        content=content,
        sha256=hashlib.sha256(content).hexdigest(),
        use_ai=options.use_ai,
        category=options.category,
        jurisdiction=options.jurisdiction,
        language=options.language,
        expires_at=None if options.retain else now() + TEMP_HOURS * 3600,
    )
    db.add(doc)
    db.commit()
    return DocumentView.model_validate(doc)


@app.post(f"{API}/documents", status_code=202)
def upload(
    db: Database,
    user: CurrentUser,
    file: Annotated[UploadFile, File()],
    title: Annotated[Title, Form()],
    retain: Annotated[bool, Form()] = False,
    category: Annotated[Category, Form()] = "general",
    jurisdiction: Annotated[Jurisdiction, Form()] = "unknown",
    language: Annotated[DocumentLanguage, Form()] = "auto",
    use_ai: Annotated[bool, Form()] = False,
) -> DocumentView:
    options = Options(
        title=title,
        retain=retain,
        category=category,
        jurisdiction=jurisdiction,
        language=language,
        use_ai=use_ai,
    )
    check_submission(db, user, options)
    content = file.file.read(MAX_UPLOAD + 1)
    if len(content) > MAX_UPLOAD:
        raise HTTPException(413, "O arquivo excede o tamanho permitido.")
    if not content:
        raise HTTPException(422, "O arquivo está vazio.")
    mime = media_type(content)
    if file.content_type not in {mime, "application/octet-stream", None}:
        raise HTTPException(415, "O formato informado difere do conteúdo do arquivo.")
    return save(db, user, options, content, mime)


@app.post(f"{API}/documents/text", status_code=202)
def submit_text(body: TextDocument, db: Database, user: CurrentUser) -> DocumentView:
    check_submission(db, user, body)
    return save(db, user, body, body.text.encode(), "text/plain")


@app.get(f"{API}/documents")
def list_documents(
    request: Request,
    db: Database,
    user: CurrentUser,
    offset: Annotated[int, Query(ge=0)] = 0,
    q: Annotated[str, Query(max_length=160)] = "",
) -> DocumentList:
    statement = select(Document).options(defer(Document.content)).where(*document_scope(user.id))
    if q.strip():
        statement = statement.where(Document.title.icontains(q.strip(), autoescape=True))
    docs = list(
        db.scalars(
            statement.order_by(Document.created_at.desc(), Document.id.desc()).offset(offset).limit(16)
        )
    )
    return DocumentList(
        items=[
            localized_document(DocumentView.model_validate(doc), request_locale(request))
            for doc in docs[:15]
        ],
        has_more=len(docs) > 15,
    )


@app.get(f"{API}/documents/{{doc_id}}")
def get_document(doc_id: str, request: Request, db: Database, user: CurrentUser) -> DocumentView:
    return localized_document(
        DocumentView.model_validate(owned_document(db, user.id, doc_id)), request_locale(request)
    )


@app.get(f"{API}/documents/{{doc_id}}/pages/{{number}}")
def get_page(doc_id: str, number: int, db: Database, user: CurrentUser) -> PageView:
    page = db.execute(
        select(Page.number, Page.text, Page.method, Page.quality, Page.preview.is_not(None))
        .join(Document, Document.id == Page.document_id)
        .where(Document.id == doc_id, Page.number == number, *document_scope(user.id))
    ).first()
    if page is None:
        raise HTTPException(404, "Página indisponível.")
    return PageView(number=page[0], text=page[1], method=page[2], quality=page[3], has_preview=page[4])


@app.get(f"{API}/documents/{{doc_id}}/pages/{{number}}/preview")
def page_preview(doc_id: str, number: int, db: Database, user: CurrentUser) -> Response:
    preview = db.scalar(
        select(Page.preview)
        .join(Document, Document.id == Page.document_id)
        .where(Document.id == doc_id, Page.number == number, *document_scope(user.id))
    )
    if preview is None:
        raise HTTPException(404, "Prévia indisponível.")
    return Response(preview, media_type="image/jpeg")


@app.post(f"{API}/documents/{{doc_id}}/cancel", status_code=204)
def cancel(doc_id: str, db: Database, user: CurrentUser):
    owned_document(db, user.id, doc_id)
    changed = db.execute(
        update(Document)
        .where(
            Document.id == doc_id,
            *document_scope(user.id),
            Document.stage.in_(["queued", "extracting", "analyzing"]),
        )
        .values(stage="cancelled", lease=None, lease_until=None, content=b"")
        .returning(Document.id)
    )
    if changed.scalar_one_or_none() is None:
        raise HTTPException(409, "O documento já saiu da fila de processamento.")
    db.commit()


@app.delete(f"{API}/documents/{{doc_id}}", status_code=204)
def remove(doc_id: str, db: Database, user: CurrentUser):
    removed = db.execute(
        delete(Document).where(Document.id == doc_id, *document_scope(user.id)).returning(Document.id)
    )
    if removed.scalar_one_or_none() is None:
        raise HTTPException(404, "Documento indisponível.")
    db.commit()
