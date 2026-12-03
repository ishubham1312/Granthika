"""Member search, profile and master data."""
from __future__ import annotations

import base64
import datetime as _dt
from typing import Any

from fastapi import APIRouter, Body, Depends, HTTPException, Query

from ..database import db, execute, fetchall, fetchone, scalar
from ..security import current_user

router = APIRouter(prefix="/api/members", tags=["members"])

BASE_FIELDS = """
    m.mem_cd, m.mem_firstnm, m.mem_midnm, m.mem_lstnm, m.mem_tag,
    m.mem_ctgry, m.mem_status, m.mem_inst, m.mem_dept, m.mem_degree,
    m.mem_year, m.mem_prmntadd1, m.mem_prmntadd2, m.mem_prmntcity,
    m.mem_prmntpin, m.mem_prmntphone, m.mem_tmpadd1, m.mem_tmpadd2,
    m.mem_tmpcity, m.mem_tmppin, m.mem_tmpphone, m.mem_email,
    m.mem_efctv_dt, m.mem_entry_dt, m.mem_effctupto, m.user_cd, m.mem_id,
    m.remarks, m.rcpt_dt, m.date_of_birth, m.no_due_tag, m.book_ctgry,
    m.Card_issude, m.mem_fine_amt, m.grentr_lastnm, m.grentr_firstnm,
    m.grentr_add1, m.grentr_city, m.grentr_pin, m.grentr_phone,
    m.grentr_email, m.grentr_mem_id, m.grentr_form_no, m.mem_auto_no,
    m.mem_graduationdt, m.mem_gender, m.mem_type, m.membership_amt,
    m.mem_maxdue_amt, m.mem_deposit, m.mem_hosteladress, m.mem_hostelroomno,
    c.ctgry_desc, c.max_BookAllow, c.ctgry_duration, f.Fclty_dept_dscr,
    b.Branch_name
"""


def member_name(row: dict) -> str:
    parts = [row.get("mem_firstnm"), row.get("mem_midnm"), row.get("mem_lstnm")]
    return " ".join(str(p).strip() for p in parts if p and str(p).strip())


def _like(value: str) -> str:
    return f"%{value.strip()}%"


@router.get("/masters")
def masters(user: dict = Depends(current_user)):
    with db() as conn:
        categories = fetchall(
            conn, "SELECT ctgry_cd, ctgry_desc, max_BookAllow, ctgry_duration, "
                  "ctgry_charges, ctgry_deposit, max_due FROM m_ctgry ORDER BY ctgry_desc")
        departments = fetchall(
            conn, "SELECT Fclty_dept_cd, Fclty_dept_dscr, Inst_cd FROM m_fcltydept "
                  "WHERE Fld_tag = 'D' ORDER BY Fclty_dept_dscr")
        institutes = fetchall(
            conn, "SELECT Fclty_dept_cd, Fclty_dept_dscr FROM m_fcltydept "
                  "WHERE Fld_tag = 'I' ORDER BY Fclty_dept_dscr")
        designations = fetchall(
            conn, "SELECT branch_cd, Branch_name FROM m_branchmaster ORDER BY Branch_name")
        branches = fetchall(
            conn, "SELECT Branch_cd, Fclty_cd, Branch_descr FROM m_branch ORDER BY Branch_descr")
    return {
        "categories": categories,
        "departments": departments,
        "institutes": institutes,
        "designations": designations,
        "branches": branches,
    }


MEMBER_EDIT_FIELDS = {
    "firstName": "mem_firstnm",
    "middleName": "mem_midnm",
    "lastName": "mem_lstnm",
    "tag": "mem_tag",
    "category": "mem_ctgry",
    "status": "mem_status",
    "institute": "mem_inst",
    "department": "mem_dept",
    "designation": "mem_degree",
    "year": "mem_year",
    "address1": "mem_prmntadd1",
    "address2": "mem_prmntadd2",
    "city": "mem_prmntcity",
    "pin": "mem_prmntpin",
    "phone": "mem_prmntphone",
    "tempAddress1": "mem_tmpadd1",
    "tempAddress2": "mem_tmpadd2",
    "tempCity": "mem_tmpcity",
    "tempPin": "mem_tmppin",
    "tempPhone": "mem_tmpphone",
    "email": "mem_email",
    "effectiveFrom": "mem_efctv_dt",
    "entryDate": "mem_entry_dt",
    "validUpto": "mem_effctupto",
    "memberId": "mem_id",
    "remarks": "remarks",
    "receiptDate": "rcpt_dt",
    "dateOfBirth": "date_of_birth",
    "noDue": "no_due_tag",
    "bookCategory": "book_ctgry",
    "cardIssued": "Card_issude",
    "fineAmount": "mem_fine_amt",
    "guardianLastName": "grentr_lastnm",
    "guardianFirstName": "grentr_firstnm",
    "guardianAddress": "grentr_add1",
    "guardianCity": "grentr_city",
    "guardianPin": "grentr_pin",
    "guardianPhone": "grentr_phone",
    "guardianEmail": "grentr_email",
    "guardianMemberId": "grentr_mem_id",
    "guardianFormNo": "grentr_form_no",
    "graduationDate": "mem_graduationdt",
    "gender": "mem_gender",
    "memberType": "mem_type",
    "membershipAmount": "membership_amt",
    "maxDueAmount": "mem_maxdue_amt",
    "deposit": "mem_deposit",
    "hostelAddress": "mem_hosteladress",
    "hostelRoom": "mem_hostelroomno",
}
DATE_MEMBER_FIELDS = {
    "mem_year", "mem_efctv_dt", "mem_entry_dt", "mem_effctupto", "rcpt_dt",
    "date_of_birth", "mem_graduationdt", "rcpt_no1_dt", "rcpt_no2_dt",
}


def _as_date(value):
    if value in (None, ""):
        return None
    if isinstance(value, (_dt.date, _dt.datetime)):
        return value
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y"):
        try:
            return _dt.datetime.strptime(str(value).strip()[:10], fmt)
        except ValueError:
            continue
    return None


def _member_values(payload: dict, insert: bool = False) -> tuple[list[str], list]:
    columns: list[str] = []
    values: list = []
    for key, column in MEMBER_EDIT_FIELDS.items():
        if key not in payload:
            continue
        value = payload.get(key)
        if column in DATE_MEMBER_FIELDS:
            value = _as_date(value)
        elif isinstance(value, str):
            value = value.strip()
        if value == "" and column in ("mem_ctgry", "mem_inst", "mem_dept", "mem_degree"):
            value = "00"
        columns.append(column)
        values.append(value)
    return columns, values


def _generate_member_code(conn) -> tuple[str, int]:
    auto = int(scalar(conn, "SELECT ISNULL(MAX(mem_auto_no),0) FROM m_member", default=0) or 0) + 1
    while True:
        code = f"M{auto:011d}"[:12]
        if not scalar(conn, "SELECT COUNT(*) FROM m_member WHERE mem_cd=?", (code,), 0):
            return code, auto
        auto += 1


@router.post("")
def create_member(payload: dict = Body(...), user: dict = Depends(current_user)):
    if not str(payload.get("firstName") or "").strip():
        raise HTTPException(status_code=400, detail="Please enter the member's first name.")
    if not str(payload.get("lastName") or "").strip():
        raise HTTPException(status_code=400, detail="Please enter the member's last name.")
    if not str(payload.get("category") or "").strip():
        raise HTTPException(status_code=400, detail="Please select the member category.")
    with db() as conn:
        code = str(payload.get("memCd") or "").strip()
        auto = None
        if not code:
            code, auto = _generate_member_code(conn)
        if scalar(conn, "SELECT COUNT(*) FROM m_member WHERE mem_cd=?", (code,), 0):
            raise HTTPException(status_code=409, detail="That member code is already in use.")
        columns, values = _member_values(payload, insert=True)
        today = _dt.datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
        defaults = {
            "mem_cd": code,
            "mem_firstnm": str(payload.get("firstName") or "").strip(),
            "mem_lstnm": str(payload.get("lastName") or "").strip(),
            "mem_ctgry": str(payload.get("category") or "00").strip()[:2] or "00",
            "mem_inst": str(payload.get("institute") or "00").strip()[:2] or "00",
            "mem_dept": str(payload.get("department") or "00").strip()[:2] or "00",
            "mem_degree": str(payload.get("designation") or "00").strip()[:2] or "00",
            "mem_efctv_dt": _as_date(payload.get("effectiveFrom")) or today,
            "mem_entry_dt": _as_date(payload.get("entryDate")) or today,
            "mem_effctupto": _as_date(payload.get("validUpto")) or (today + _dt.timedelta(days=365)),
            "user_cd": str(user.get("U_Name") or "SOUL")[:20],
            "mem_fine_amt": 0,
        }
        if auto is not None:
            defaults["mem_auto_no"] = auto
        required = [c for c in defaults if c not in columns]
        columns = required + columns
        values = [defaults[c] for c in required] + values
        execute(
            conn,
            f"INSERT INTO m_member ({', '.join(columns)}) VALUES ({', '.join('?' for _ in columns)})",
            values,
        )
        conn.commit()
    return detail(code, user)


@router.put("/{code}")
def update_member(code: str, payload: dict = Body(...), user: dict = Depends(current_user)):
    code = code.strip()
    with db() as conn:
        row = fetchone(conn, "SELECT mem_cd FROM m_member WHERE mem_cd=? OR mem_id=?", (code, code))
        if not row:
            raise HTTPException(status_code=404, detail=f"Member code/id ({code}) does not exists.")
        member_code = row["mem_cd"]
        columns, values = _member_values(payload)
        if not columns:
            return detail(member_code, user)
        execute(
            conn,
            f"UPDATE m_member SET {', '.join(f'{column}=?' for column in columns)} WHERE mem_cd=?",
            values + [member_code],
        )
        conn.commit()
    return detail(member_code, user)


@router.delete("/{code}")
def delete_member(code: str, user: dict = Depends(current_user)):
    code = code.strip()
    with db() as conn:
        row = fetchone(conn, "SELECT mem_cd FROM m_member WHERE mem_cd=? OR mem_id=?", (code, code))
        if not row:
            raise HTTPException(status_code=404, detail=f"Member code/id ({code}) does not exists.")
        member_code = row["mem_cd"]
        if scalar(conn, "SELECT COUNT(*) FROM t_issue WHERE mem_cd=?", (member_code,), 0):
            raise HTTPException(status_code=409, detail="This member has issued items and cannot be deleted.")
        if scalar(conn, "SELECT COUNT(*) FROM t_reserve WHERE mem_cd=?", (member_code,), 0):
            raise HTTPException(status_code=409, detail="This member has reservations and cannot be deleted.")
        execute(conn, "DELETE FROM mem_photo WHERE mem_cd=?", (member_code,))
        execute(conn, "DELETE FROM m_member WHERE mem_cd=?", (member_code,))
        conn.commit()
    return {"message": f"Member {member_code} deleted."}


@router.get("/search")
def search(
    q: str = "",
    field: str = "name",
    from_date: str | None = None,
    to_date: str | None = None,
    category: str = "",
    institute: str = "",
    department: str = "",
    designation: str = "",
    page: int = Query(1, ge=1),
    size: int | None = Query(None, ge=1, le=300),
    limit: int = Query(100, ge=1, le=300),
    user: dict = Depends(current_user),
):
    q = q.strip()
    field = (field or "name").lower()
    extra: list[str] = []
    extra_params: list[Any] = []
    for column, value in (
        ("ctgry_desc", (category or "").strip()),
        ("Fclty_dept_dscr", (institute or "").strip()),
        ("Expr1", (department or "").strip()),
        ("Branch_Name", (designation or "").strip()),
    ):
        if value:
            extra.append(f"{column} = ?")
            extra_params.append(value)

    rows: list[dict[str, Any]] = []
    with db() as conn:
        base = (
            "SELECT mem_cd, mem_firstnm + ' ' + ISNULL(mem_lstnm,'') AS MemberName, "
            "Fclty_dept_dscr AS Institute, Expr1 AS Dept, ctgry_desc AS Category, "
            "Branch_Name AS Designation, mem_id, mem_status, mem_entry_dt "
            "FROM vmember "
        )
        order = "MemberName"
        if field in ("entrydate", "entry_date", "date"):
            if not from_date or not to_date:
                raise HTTPException(status_code=400, detail="Please select member entry dates.")
            condition = "mem_entry_dt BETWEEN ? AND ?"
            params: list[Any] = [from_date, to_date]
            order = "mem_entry_dt DESC"
        elif field == "code":
            condition = "mem_cd LIKE ?"
            params = [q + "%"]
            order = "mem_cd"
        elif field in ("memberid", "member_id", "id"):
            condition = "mem_id LIKE ?"
            params = [q + "%"]
            order = "mem_id"
        elif field == "name":
            compact = q.replace(" ", "")
            condition = (
                "mem_firstnm + ISNULL(mem_lstnm,'') LIKE ? "
                "OR mem_lstnm + ISNULL(mem_firstnm,'') LIKE ? "
                "OR mem_firstnm + ' ' + ISNULL(mem_lstnm,'') LIKE ?"
            )
            params = [_like(compact), _like(compact), _like(q)]
        elif field == "department":
            condition = "Fclty_dept_dscr LIKE ? OR Expr1 LIKE ?"
            params = [_like(q), _like(q)]
        elif field == "designation":
            condition = "Branch_Name LIKE ?"
            params = [_like(q)]
        elif field == "category":
            condition = "ctgry_desc LIKE ?"
            params = [_like(q)]
        else:
            condition = (
                "mem_firstnm + ' ' + ISNULL(mem_lstnm,'') LIKE ? "
                "OR mem_cd LIKE ? OR mem_id LIKE ?"
            )
            params = [_like(q), q + "%", q + "%"]
        filters = []
        all_params = []
        if q or field in ("entrydate", "entry_date", "date"):
            filters.append(f"({condition})")
            all_params.extend(params)
        filters.extend(extra)
        all_params.extend(extra_params)
        where_sql = ("WHERE " + " AND ".join(filters)) if filters else ""
        take = int(size or limit)
        offset = (page - 1) * take
        total = int(
            scalar(conn, f"SELECT COUNT(*) FROM vmember {where_sql}", all_params, 0) or 0
        )
        rows = fetchall(
            conn,
            base
            + where_sql
            + f" ORDER BY {order} OFFSET ? ROWS FETCH NEXT ? ROWS ONLY",
            all_params + [offset, take],
        )
    for row in rows:
        row["statusLabel"] = "Active" if str(row.get("mem_status") or "").upper() == "A" else "Suspended"
    return {
        "items": rows,
        "count": total,
        "hasMore": offset + len(rows) < total,
        "page": page,
        "size": take,
    }


@router.get("/{code}")
def detail(code: str, user: dict = Depends(current_user)):
    code = code.strip()
    with db() as conn:
        row = fetchone(
            conn,
            f"SELECT {BASE_FIELDS} FROM m_member m "
            "LEFT JOIN m_ctgry c ON c.ctgry_cd = m.mem_ctgry "
            "LEFT JOIN m_fcltydept f ON f.fclty_dept_cd = m.mem_dept "
            "LEFT JOIN m_branchmaster b ON b.branch_cd = m.mem_degree "
            "WHERE m.mem_cd = ? OR m.mem_id = ? ORDER BY CASE WHEN m.mem_cd = ? THEN 0 ELSE 1 END",
            (code, code, code),
        )
        if not row:
            raise HTTPException(status_code=404, detail=f"Member code/id ({code}) does not exists.")
        member_code = row["mem_cd"]
        row["name"] = member_name(row)
        row["statusLabel"] = "Active" if str(row.get("mem_status") or "").upper() == "A" else "Suspended"

        photo = fetchone(conn, "SELECT member_photo FROM mem_photo WHERE mem_cd = ?", (member_code,))
        if photo and photo.get("member_photo"):
            try:
                raw = base64.b64decode(photo["member_photo"])
                row["photo"] = "data:image/jpeg;base64," + base64.b64encode(raw).decode("ascii")
            except Exception:
                row["photo"] = None

        issues = fetchall(
            conn,
            """
            SELECT i.acc_no, i.iss_dt, i.due_dt, i.user_cd,
                   l.Status, l.RecID, l.b852 AS collect_no, l.k852 AS class_no,
                   l.m852 AS book_no, l.Material,
                   (SELECT TOP 1 b.FValue FROM Biblidetails b
                      WHERE b.RecID = l.RecID AND b.Tag = '245' AND b.SbFld = 'a') AS title,
                   (SELECT TOP 1 b.FValue FROM Biblidetails b
                      WHERE b.RecID = l.RecID AND b.Tag IN ('100','110','111','130')
                        AND b.SbFld = 'a' ORDER BY b.Tag) AS author
            FROM t_issue i
            LEFT JOIN Location l ON l.p852 = i.acc_no
            WHERE i.mem_cd = ?
            ORDER BY i.due_dt
            """,
            (member_code,),
        )
        row["issues"] = issues
        row["dueAmount"] = float(
            scalar(conn, "SELECT SUM(due_amt) FROM t_memdue WHERE mem_cd = ?", (member_code,), 0) or 0
        )
        row["fineTotal"] = float(
            scalar(conn, "SELECT SUM(fine_amt) FROM t_memfine WHERE mem_cd = ?", (member_code,), 0) or 0
        )
        row["reservations"] = fetchall(
            conn,
            "SELECT mem_cd, record_no, resv_dt, hold_dt, sr_no FROM t_reserve WHERE mem_cd = ? ORDER BY sr_no",
            (member_code,),
        )
        privileges = fetchall(
            conn,
            "SELECT lm.Description AS media, mcm.iss_period, mcm.max_allowed, mcm.max_reserve, "
            "mcm.res_period, mcm.fine_charges, mcm.fine_phase_1_prd, mcm.fine_phase_1_charge, "
            "mcm.fine_phase_2_prd, mcm.fine_phase_2_charge "
            "FROM m_ctgry_media mcm JOIN LibMaterials lm ON lm.Code = mcm.media_cd "
            "WHERE mcm.ctgry_cd = ? ORDER BY lm.Description",
            (row.get("mem_ctgry"),),
        )
        counts = fetchall(
            conn,
            "SELECT l.Material, COUNT(*) AS issued FROM t_issue i "
            "JOIN Location l ON l.p852 = i.acc_no WHERE i.mem_cd = ? GROUP BY l.Material",
            (member_code,),
        )
        media = {r["Code"]: r["Description"] for r in fetchall(conn, "SELECT Code, Description FROM LibMaterials")}
        issued_by = {r["Material"]: int(r["issued"]) for r in counts}
        for p in privileges:
            p["currentIssued"] = sum(
                v for code_key, v in issued_by.items() if media.get(code_key) == p["media"]
            )
        row["privileges"] = privileges
    return row
