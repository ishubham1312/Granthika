"""Dashboard statistics - exact queries recovered from SOUL3 MainWindow/uc1."""
from __future__ import annotations

from fastapi import APIRouter, Depends

from ..database import db, fetchall, fetchone, scalar
from ..security import current_user
from .auth import get_library

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


def _chart_counts(conn, table: str, column: str) -> dict:
    row = fetchone(
        conn,
        f"""
        SELECT
            SUM(CASE WHEN [{column}] >= CAST(GETDATE() AS date) THEN 1 ELSE 0 END) AS today,
            SUM(CASE WHEN [{column}] >= DATEADD(DAY, -7, GETDATE()) THEN 1 ELSE 0 END) AS week,
            SUM(CASE WHEN [{column}] >= DATEADD(DAY, -30, GETDATE()) THEN 1 ELSE 0 END) AS month
        FROM [{table}]
        WHERE [{column}] >= DATEADD(DAY, -30, GETDATE())
          AND [{column}] <= DATEADD(DAY, 1, GETDATE())
        """,
    ) or {}
    return {
        "today": int(row.get("today") or 0),
        "week": int(row.get("week") or 0),
        "month": int(row.get("month") or 0),
    }


@router.get("")
def dashboard(user: dict = Depends(current_user)):
    with db() as conn:
        row = fetchone(
            conn,
            """
            SELECT
                (SELECT COUNT(*) FROM m_member) AS members,
                (SELECT COUNT(DISTINCT RecID) FROM Location) AS uniqueMaterial,
                (SELECT COUNT(*) FROM Location) AS multipleMaterial,
                (SELECT COUNT(*) FROM a_request WHERE a_r_status = 'A') AS pendingOrder,
                (SELECT COUNT(*) FROM a_request WHERE a_r_status = 'D') AS pendingReceived,
                (SELECT COUNT(*) FROM a_request WHERE a_r_status = 'I') AS pendingAccessioning,
                (SELECT COUNT(DISTINCT lib_nm) FROM ill_libmst WHERE lib_cd LIKE 'IL%') AS illIssued
            """,
        ) or {}
        counts = {
            "members": int(row.get("members") or 0),
            "uniqueMaterial": int(row.get("uniqueMaterial") or 0),
            "multipleMaterial": int(row.get("multipleMaterial") or 0),
            "pendingOrder": int(row.get("pendingOrder") or 0),
            "pendingReceived": int(row.get("pendingReceived") or 0),
            "pendingAccessioning": int(row.get("pendingAccessioning") or 0),
            "illIssued": int(row.get("illIssued") or 0),
        }

        last_accessions = fetchall(
            conn,
            "SELECT TOP 5 RecID, p852 FROM Location ORDER BY LastOperatedDT DESC, RecID DESC",
        )
        accessions = [str(r.get("p852") or "").strip() for r in last_accessions if r.get("p852")]

        books = _chart_counts(conn, "Location", "DateofAcq")
        issued = _chart_counts(conn, "t_issue", "iss_dt")
        members = _chart_counts(conn, "m_member", "mem_entry_dt")

        library = get_library(conn)

    charts = {}
    for period in ("today", "week", "month"):
        charts[period] = {
            "newBooks": books[period],
            "booksIssued": issued[period],
            "newMembers": members[period],
        }

    return {
        "counts": counts,
        "lastAccessions": accessions,
        "charts": charts,
        "library": library,
        "user": {"name": user["U_Name"], "group": user.get("GroupName") or ""},
        "version": "3.0.4",
        "edition": "Limited Edition",
    }
