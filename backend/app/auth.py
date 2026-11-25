import hashlib
import hmac
import secrets
from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session as DBSession

from .config import COOKIE_SECURE
from .db import DB, Session, User, now

SESSION_SECONDS = 7 * 24 * 3600
COOKIE = "lex_session"


def db_session():
    with DB() as db:
        yield db


Database = Annotated[DBSession, Depends(db_session)]


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def password_hash(password: str, salt: str | None = None) -> str:
    salt = salt if salt is not None else secrets.token_hex(16)
    derived = hashlib.scrypt(
        password.encode(), salt=bytes.fromhex(salt), n=32768, r=8, p=1, maxmem=64 * 1024 * 1024
    )
    return f"{salt}:{derived.hex()}"


def verify_password(password: str, stored: str | None) -> bool:
    candidate = password_hash(password, stored.split(":")[0] if stored else "0" * 32)
    return hmac.compare_digest(candidate, stored or "")


def start_session(db: DBSession, response: Response, user: User) -> None:
    token = secrets.token_urlsafe(32)
    db.add(Session(digest=digest(token), owner_id=user.id, expires_at=now() + SESSION_SECONDS))
    db.commit()
    response.set_cookie(
        COOKIE,
        token,
        max_age=SESSION_SECONDS,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        path="/",
    )


def current_user(db: Database, lex_session: Annotated[str | None, Cookie()] = None) -> User:
    user = None
    if lex_session and len(lex_session) == 43:
        user = db.scalar(
            select(User)
            .join(Session, User.id == Session.owner_id)
            .where(Session.digest == digest(lex_session), Session.expires_at > now())
        )
    if user is None:
        raise HTTPException(401, "Entre na sua conta para continuar.")
    return user


CurrentUser = Annotated[User, Depends(current_user)]
