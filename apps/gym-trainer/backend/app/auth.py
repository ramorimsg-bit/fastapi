"""Contas e login: cada pessoa tem a própria conta e só acessa os próprios dados."""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Depends, Header, HTTPException

from .storage import Store

SESSION_DAYS = 90
PBKDF2_ITERATIONS = 310_000


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), PBKDF2_ITERATIONS).hex()
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, iterations, salt, digest = stored.split("$")
    except ValueError:
        return False
    candidate = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), int(iterations)).hex()
    return hmac.compare_digest(candidate, digest)


def find_account(db: Store, email: str) -> dict | None:
    # O e-mail é a chave de busca (owner); a conta é um documento da coleção "accounts".
    found = db.list("accounts", email.lower())
    return found[0] if found else None


def create_account(db: Store, email: str, password: str) -> dict:
    data = {"email": email.lower(), "password_hash": hash_password(password),
            "created_at": datetime.now(timezone.utc).isoformat()}
    return db.insert("accounts", data, owner=email.lower(), sort_key=data["created_at"])


def open_session(db: Store, account_id: str) -> str:
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    db.put("sessions", {"id": token, "account_id": account_id, "created_at": now.isoformat(),
                        "expires_at": (now + timedelta(days=SESSION_DAYS)).isoformat()}, owner=account_id)
    return token


_store = Store()


def get_store() -> Store:
    return _store


def current_account(authorization: str | None = Header(default=None), db: Store = Depends(get_store)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Faça login para continuar")
    token = authorization.removeprefix("Bearer ").strip()
    session = db.get("sessions", token)
    if not session or datetime.fromisoformat(session["expires_at"]) < datetime.now(timezone.utc):
        raise HTTPException(401, "Sessão expirada. Faça login de novo")
    account = db.get("accounts", session["account_id"])
    if not account:
        raise HTTPException(401, "Conta não encontrada")
    return {**account, "token": token}
