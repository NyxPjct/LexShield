import os

from sqlalchemy import URL

from .languages import DEFAULT_OCR_MODELS


def database_url() -> str | URL:
    if local_db := os.getenv("LEXSHIELD_LOCAL_DB"):
        return URL.create("sqlite", database=local_db)
    if url := os.getenv("DATABASE_URL"):
        return url
    if host := os.getenv("DB_HOST"):
        return URL.create(
            "postgresql+psycopg",
            username="lexshield",
            password=os.environ["DB_PASSWORD"],
            host=host,
            database="lexshield",
        )
    return "sqlite:///./lexshield.db"


DATABASE_URL = database_url()
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"
MAX_UPLOAD = int(os.getenv("MAX_UPLOAD_MB", "25")) * 1024**2
MAX_PAGES = int(os.getenv("MAX_DOCUMENT_PAGES", "50"))
TEMP_HOURS = int(os.getenv("TEMP_DOCUMENT_TTL_HOURS", "24"))
OCR_LANG = os.getenv("OCR_LANG", DEFAULT_OCR_MODELS)
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4.1-mini")
OPENAI_KEY = os.getenv("OPENAI_API_KEY", "")
AI_ENABLED = os.getenv("AI_ENABLED", str(bool(OPENAI_KEY))).lower() == "true"
MAX_TEXT = 100_000
