"""Authentication and account endpoints mirroring SOUL's login flow."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ..crypto import encrypt_password, password_matches
from ..database import db, execute, fetchone
from ..security import current_user, make_token, user_context

router = APIRouter(prefix="/api/auth", tags=["auth"])

BLANK_PASSWORD = "Please enter the password, blank password will not be accepted."
BLANK_USERNAME = "Please enter user name."
BAD_LOGIN = "Please verify user name or password."


class LoginBody(BaseModel):
    username: str = ""
    password: str = ""


class ChangePasswordBody(BaseModel):
    current_password: str = ""
    new_password: str = ""


class ResetBody(BaseModel):
    username: str = ""
    answer: str = ""
    new_password: str = ""


def get_library(conn) -> dict:
    row = fetchone(
        conn,
        "SELECT TOP 1 Lib_Nm, Uni_Nm, Librarian_nm, Addr1, Addr2, City, PIN, "
        "Phone, fax, email, LibraryID, Technical_Person_Name, "
        "Technical_Person_Division, Technical_Person_ContactNo, Technical_Person_Email, "
        "Library_Person_Name, Library_Person_Division, Library_Person_ContactNo, "
        "Library_Person_Email FROM m_libinfo",
    ) or {}
    name = (row.get("Lib_Nm") or "").strip()
    uni = (row.get("Uni_Nm") or "").strip()
    addr1 = (row.get("Addr1") or "").strip()
    addr2 = (row.get("Addr2") or "").strip()
    city = (row.get("City") or "").strip()
    pin = (row.get("PIN") or "").strip()
    address_parts = [p for p in (addr1, addr2) if p]
    citypin_str = f"{city} - {pin}" if (city and pin) else (city or pin)
    return {
        "name": name,
        "university": uni,
        "librarian": (row.get("Librarian_nm") or "").strip(),
        "address": ", ".join(address_parts),
        "addr1": addr1,
        "addr2": addr2,
        "city": city,
        "pin": pin,
        "citypin": citypin_str,
        "phone": row.get("Phone") or "",
        "fax": row.get("fax") or "",
        "email": row.get("email") or "",
        "libraryId": row.get("LibraryID") or "",
        "technicalPerson": {
            "name": row.get("Technical_Person_Name") or "",
            "division": row.get("Technical_Person_Division") or "",
            "contact": row.get("Technical_Person_ContactNo") or "",
            "email": row.get("Technical_Person_Email") or "",
        },
        "libraryPerson": {
            "name": row.get("Library_Person_Name") or "",
            "division": row.get("Library_Person_Division") or "",
            "contact": row.get("Library_Person_ContactNo") or "",
            "email": row.get("Library_Person_Email") or "",
        },
    }


@router.get("/library")
def public_library():
    with db() as conn:
        return get_library(conn)


@router.post("/login")
def login(body: LoginBody):
    username = body.username.strip()
    if not username:
        raise HTTPException(status_code=400, detail=BLANK_USERNAME)
    password = body.password.strip()
    if not password:
        raise HTTPException(status_code=400, detail=BLANK_PASSWORD)

    with db() as conn:
        row = fetchone(
            conn,
            "SELECT TOP 1 UserId, U_Name, U_Pass, GroupID FROM UserDetail "
            "WHERE U_Name = ? ORDER BY UserId",
            (username,),
        )
        if not row or not password_matches(row.get("U_Pass") or "", password):
            raise HTTPException(status_code=401, detail=BAD_LOGIN)
        user = user_context(row["U_Name"])
        if not user:
            raise HTTPException(status_code=401, detail=BAD_LOGIN)
        library = get_library(conn)

    return {"token": make_token(row["U_Name"]), "user": user, "library": library}


@router.get("/me")
def me(user: dict = Depends(current_user)):
    with db() as conn:
        library = get_library(conn)
    return {"user": user, "library": library}


@router.post("/change-password")
def change_password(body: ChangePasswordBody, user: dict = Depends(current_user)):
    new_password = body.new_password.strip()
    if not new_password:
        raise HTTPException(status_code=400, detail="Please enter the new password.")
    if not body.current_password.strip():
        raise HTTPException(status_code=400, detail="Please enter the current password.")

    with db() as conn:
        row = fetchone(
            conn,
            "SELECT TOP 1 UserId, U_Pass FROM UserDetail WHERE U_Name = ? ORDER BY UserId",
            (user["U_Name"],),
        )
        if not row:
            raise HTTPException(status_code=404, detail="User does not exist.")
        if not password_matches(row.get("U_Pass") or "", body.current_password):
            raise HTTPException(status_code=400, detail="Current password is not correct.")
        execute(
            conn,
            "UPDATE UserDetail SET U_Pass = ? WHERE UserId = ?",
            (encrypt_password(new_password), row["UserId"]),
        )
        conn.commit()
    return {"ok": True, "message": "Password changed successfully!!!"}


@router.get("/question")
def security_question(username: str):
    with db() as conn:
        row = fetchone(
            conn,
            "SELECT TOP 1 U_Name, Question FROM UserDetail WHERE U_Name = ? ORDER BY UserId",
            (username.strip(),),
        )
    if not row:
        raise HTTPException(status_code=404, detail="Please verify user name.")
    return {"username": row.get("U_Name"), "question": (row.get("Question") or "").strip()}


@router.post("/reset-password")
def reset_password(body: ResetBody):
    username = body.username.strip()
    new_password = body.new_password.strip()
    if not username:
        raise HTTPException(status_code=400, detail=BLANK_USERNAME)
    if not new_password:
        raise HTTPException(status_code=400, detail="Please enter the password, blank password will not be accepted.")
    with db() as conn:
        row = fetchone(
            conn,
            "SELECT TOP 1 UserId, Answer FROM UserDetail WHERE U_Name = ? ORDER BY UserId",
            (username,),
        )
        if not row:
            raise HTTPException(status_code=404, detail="Please verify user name.")
        stored = (row.get("Answer") or "").strip().casefold()
        if stored != body.answer.strip().casefold():
            raise HTTPException(status_code=400, detail="You have provided wrong answer.")
        execute(
            conn,
            "UPDATE UserDetail SET U_Pass = ? WHERE UserId = ?",
            (encrypt_password(new_password), row["UserId"]),
        )
        conn.commit()
    return {"ok": True, "message": "Password changed successfully!!!"}
