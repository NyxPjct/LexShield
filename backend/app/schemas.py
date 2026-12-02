import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from .languages import DocumentLanguage

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Category = Literal["general", "rental", "service", "credit", "privacy"]
Jurisdiction = Literal["unknown", "BR", "other"]


class Credentials(BaseModel):
    email: Annotated[str, StringConstraints(strip_whitespace=True, max_length=254)]
    password: Annotated[str, StringConstraints(min_length=1, max_length=128)]

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        value = value.casefold()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("E-mail inválido")
        return value


class Register(Credentials):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    password: Annotated[str, StringConstraints(min_length=12, max_length=128)]


class Profile(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    email: str


class Options(BaseModel):
    title: Title
    retain: bool = False
    category: Category = "general"
    jurisdiction: Jurisdiction = "unknown"
    language: DocumentLanguage = "auto"
    use_ai: bool = False


class TextDocument(Options):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100_000)]


class Evidence(BaseModel):
    page: int
    quote: str
    start: int
    end: int


class Source(BaseModel):
    id: str
    title: str
    authority: str
    jurisdiction: Literal["BR"]
    url: str
    excerpt: str
    category: Category
    captured_at: str
    content_sha256: str


class Finding(BaseModel):
    id: str
    category: str
    severity: Literal["info", "moderate"]
    title: str
    explanation: str
    questions: list[str]
    evidence: Evidence
    sources: list[Source] = Field(default_factory=list)


class Result(BaseModel):
    schema_version: str = "1.0"
    rule_version: str
    model_version: str | None = None
    ai_status: Literal["not_requested", "succeeded", "failed", "input_limit"]
    summary: str
    findings: list[Finding]
    pages_received: int
    pages_analyzed: int
    warnings: list[str]
    status: Literal["partial", "inconclusive"]
    overall_risk: Literal["inconclusive"] = "inconclusive"


class DocumentView(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    title: str
    media_type: str
    created_at: int
    expires_at: int | None
    stage: Literal["queued", "extracting", "analyzing", "complete", "failed", "cancelled"]
    error: str | None
    category: Category
    jurisdiction: Jurisdiction
    language: DocumentLanguage
    result: Result | None


class DocumentList(BaseModel):
    items: list[DocumentView]
    has_more: bool


class PageView(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    number: int
    text: str
    method: str
    quality: float | None
    has_preview: bool
