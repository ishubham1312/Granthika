from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time

from fastapi import Depends, HTTPException, Request

from .database import db, fetchone

_SECRET = os.getenv("SOUL_CLONE_SECRET", "soul3-clone-local").encode()
_TTL = 60 * 60 * 12


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def _unb64(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


def make_token(username: str, ttl: int = _TTL) -> str:
    payload = {"u": username, "exp": int(time.time()) + ttl}
    body = _b64(json.dumps(payload, separators=(",", ":")).encode())
    sig = _b64(hmac.new(_SECRET, body.encode(), hashlib.sha256).digest())
    return f"{body}.{sig}"


def read_token(token: str) -> dict | None:
    try:
        body, sig = token.split(".", 1)
        expected = _b64(hmac.new(_SECRET, body.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, expected):
            return None
        payload = json.loads(_unb64(body))
        if int(payload.get("exp", 0)) < time.time():
            return None
        return payload
    except Exception:
        return None


# user_context() is needed by every authenticated request, and each call opens
# its own connection for two lookups. A short-lived cache removes that extra
# connection and pair of queries from every API call; user and group changes
# clear it immediately.
_CONTEXT_TTL = 30
_context_cache: dict[str, tuple[float, dict]] = {}


def clear_user_cache(username: str | None = None) -> None:
    if username:
        _context_cache.pop(username, None)
    else:
        _context_cache.clear()


def user_context(username: str) -> dict | None:
    """Load the same information the WPF app keeps in mdlSOUL."""
    cached = _context_cache.get(username)
    if cached and (time.monotonic() - cached[0]) < _CONTEXT_TTL:
        return dict(cached[1])
    with db() as conn:
        row = fetchone(
            conn,
            "SELECT TOP 1 u.UserId, u.U_Name, u.GroupID, u.LibID, g.GroupName, g.PrivilegeList "
            "FROM UserDetail u LEFT JOIN SGroup g ON g.GroupId = u.GroupID "
            "WHERE u.U_Name = ? ORDER BY u.UserId",
            (username,),
        )
        if not row:
            return None
        theme = fetchone(
            conn,
            "SELECT TOP 1 Language, [Header], SubHeader, Theme FROM ThemeSettings "
            "WHERE U_Name = ? COLLATE SQL_Latin1_General_CP1_CI_AS ORDER BY U_Name",
            (username,),
        ) or {}
    priv_text = (row.get("PrivilegeList") or "").strip()
    privileges = [p for p in priv_text.split(":") if p.strip()]
    row["Privileges"] = privileges
    row["Theme"] = theme.get("Theme") or "deeppurple"
    row["Language"] = theme.get("Language") or "English"
    row["Header"] = theme.get("Header")
    row["SubHeader"] = theme.get("SubHeader")
    row.pop("PrivilegeList", None)
    _context_cache[username] = (time.monotonic(), dict(row))
    return row


def current_user(request: Request) -> dict:
    header = request.headers.get("authorization", "")
    token = header[7:].strip() if header.lower().startswith("bearer ") else ""
    payload = read_token(token) if token else None
    if not payload:
        raise HTTPException(status_code=401, detail="Session expired. Please log in again.")
    user = user_context(payload["u"])
    if not user:
        raise HTTPException(status_code=401, detail="User no longer exists.")
    return user


def require_privilege(code: str):
    def dependency(user: dict = Depends(current_user)) -> dict:
        privs = user.get("Privileges") or []
        if "999" in privs or code in privs:
            return user
        raise HTTPException(status_code=403, detail="You do not have permission for this operation.")
    return dependency
