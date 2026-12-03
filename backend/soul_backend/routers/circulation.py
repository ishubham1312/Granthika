"""Circulation: item/member lookup, issue, return, renewal and overdue lists."""
from __future__ import annotations

import datetime as dt
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from ..database import db, execute, fetchall, fetchone, scalar
from ..security import current_user

router = APIRouter(prefix="/api/circulation", tags=["circulation"])

TITLE_SQL = (
    "(SELECT TOP 1 b.FValue FROM Biblidetails b "
    " WHERE b.RecID = l.RecID AND b.Tag = '245' AND b.SbFld = 'a')"
)
AUTHOR_SQL = (
    "(SELECT TOP 1 b.FValue FROM Biblidetails b "
    " WHERE b.RecID = l.RecID AND b.Tag IN ('100','110','111','130') "
    " AND b.SbFld = 'a' ORDER BY b.Tag)"
)


def _attach_titles(conn, rows: list[dict]) -> None:
    """Fill title/author for a page of rows without scanning Biblidetails row by row."""
    rec_ids: list = []
    for row in rows:
        rec_id = row.get("RecID")
        if rec_id is not None and rec_id not in rec_ids:
            rec_ids.append(rec_id)
    titles: dict = {}
    authors: dict = {}
    if rec_ids:
        placeholders = ",".join("?" * len(rec_ids))
        fields = fetchall(
            conn,
            f"SELECT RecID, Tag, FValue FROM Biblidetails "
            f"WHERE RecID IN ({placeholders}) AND SbFld = 'a' "
            "AND Tag IN ('245','100','110','111','130') ORDER BY RecID, Tag",
            rec_ids,
        )
        for field in fields:
            rec_id = field.get("RecID")
            tag = str(field.get("Tag") or "").strip()
            if tag == "245":
                titles.setdefault(rec_id, field.get("FValue"))
            elif tag in ("100", "110", "111", "130"):
                current = authors.get(rec_id)
                if current is None or tag < current[0]:
                    authors[rec_id] = (tag, field.get("FValue"))
    for row in rows:
        rec_id = row.get("RecID")
        row["title"] = titles.get(rec_id)
        row["author"] = (authors.get(rec_id) or (None, None))[1]


class IssueBody(BaseModel):
    mem_cd: str = ""
    acc_no: str = ""


class ReturnBody(BaseModel):
    acc_no: str = ""
    pay_now: bool = True
    fine_amount: float | None = None
    remarks: str = ""


class RenewBody(BaseModel):
    acc_no: str = ""


def _member(conn, code: str) -> dict | None:
    return fetchone(
        conn,
        """
        SELECT TOP 1 m.mem_cd, m.mem_id, m.mem_firstnm, m.mem_midnm, m.mem_lstnm,
               m.mem_ctgry, m.mem_status, m.mem_effctupto, m.mem_entry_dt,
               m.no_due_tag, m.mem_maxdue_amt, m.mem_fine_amt, m.mem_email,
               m.mem_dept, m.mem_prmntphone, m.remarks,
               c.ctgry_desc, c.max_BookAllow, c.max_due
        FROM m_member m
        LEFT JOIN m_ctgry c ON c.ctgry_cd = m.mem_ctgry
        WHERE m.mem_cd = ? OR m.mem_id = ?
        ORDER BY CASE WHEN m.mem_cd = ? THEN 0 ELSE 1 END
        """,
        (code, code, code),
    )


def _privileges(conn, category: str) -> list[dict]:
    return fetchall(
        conn,
        """
        SELECT mcm.media_cd, lm.Description AS media,
               mcm.iss_period, mcm.max_allowed, mcm.max_reserve, mcm.res_period,
               mcm.fine_charges, mcm.fine_phase_1_prd, mcm.fine_phase_1_charge,
               mcm.fine_phase_2_prd, mcm.fine_phase_2_charge
        FROM m_ctgry_media mcm
        JOIN LibMaterials lm ON lm.Code = mcm.media_cd
        WHERE mcm.ctgry_cd = ?
        ORDER BY lm.Description
        """,
        (category,),
    )


def _issued_counts(conn, mem_cd: str) -> dict[str, int]:
    rows = fetchall(
        conn,
        "SELECT l.Material, COUNT(*) AS n FROM t_issue i "
        "JOIN Location l ON l.p852 = i.acc_no WHERE i.mem_cd = ? GROUP BY l.Material",
        (mem_cd,),
    )
    return {r["Material"]: int(r["n"]) for r in rows}


def _item(conn, acc_no: str) -> dict | None:
    return fetchone(
        conn,
        f"""
        SELECT l.*, s.status_dscr, lm.Description AS media,
               {TITLE_SQL} AS title, {AUTHOR_SQL} AS author
        FROM Location l
        LEFT JOIN m_bkstatus s ON s.bk_issue_stat = l.Status
        LEFT JOIN LibMaterials lm ON lm.Code = l.Material
        WHERE l.p852 = ?
        """,
        (acc_no,),
    )


def _next_due_date(conn, category: str, media: str) -> dt.date:
    privilege = fetchone(
        conn,
        "SELECT TOP 1 iss_period FROM m_ctgry_media WHERE ctgry_cd = ? AND media_cd = ?",
        (category, media),
    )
    period = int((privilege or {}).get("iss_period") or 0)
    due = dt.date.today() + dt.timedelta(days=period)
    weekoff_row = fetchone(conn, "SELECT TOP 1 WeekOffDay FROM m_weekoffDay")
    weekoff = int((weekoff_row or {}).get("WeekOffDay") or -1)
    festivals = {
        str(r["festival_dt"])[:10]
        for r in fetchall(conn, "SELECT festival_dt FROM m_calender")
    }
    while due.weekday() == weekoff or due.isoformat() in festivals:
        due += dt.timedelta(days=1)
        if due.weekday() == weekoff:
            due += dt.timedelta(days=1)
    return due


def _fine(conn, mem_cd: str, acc_no: str) -> dict:
    issue = fetchone(conn, "SELECT TOP 1 * FROM t_issue WHERE acc_no = ?", (acc_no,))
    if not issue:
        return {"days": 0, "amount": 0.0, "issued": None, "due": None}
    member = fetchone(conn, "SELECT mem_ctgry FROM m_member WHERE mem_cd = ?", (mem_cd,))
    item = fetchone(conn, "SELECT Material FROM Location WHERE p852 = ?", (acc_no,))
    privilege = fetchone(
        conn,
        "SELECT TOP 1 * FROM m_ctgry_media WHERE ctgry_cd = ? AND media_cd = ?",
        ((member or {}).get("mem_ctgry"), (item or {}).get("Material")),
    ) or {}
    due = issue["due_dt"]
    if isinstance(due, str):
        due = dt.datetime.fromisoformat(due)
    days = max(0, (dt.date.today() - due.date()).days)
    if days == 0:
        amount = 0.0
    else:
        p1 = int(privilege.get("fine_phase_1_prd") or 0)
        c1 = float(privilege.get("fine_phase_1_charge") or 0)
        p2 = int(privilege.get("fine_phase_2_prd") or 0)
        c2 = float(privilege.get("fine_phase_2_charge") or 0)
        flat = float(privilege.get("fine_charges") or 0)
        stage1 = min(days, p1) if p1 else days
        amount = stage1 * c1
        remaining = days - stage1
        if remaining > 0:
            stage2 = min(remaining, p2) if p2 else remaining
            amount += stage2 * c2
            if remaining > stage2:
                amount += flat
    return {
        "days": days,
        "amount": round(amount, 2),
        "issued": issue["iss_dt"],
        "due": issue["due_dt"],
        "privilege": privilege,
    }


@router.get("/item/{acc_no}")
def item(acc_no: str, user: dict = Depends(current_user)):
    with db() as conn:
        row = _item(conn, acc_no.strip())
        if not row:
            raise HTTPException(status_code=404, detail=f"Accession number ({acc_no}) does not exist.")
        row["issue"] = fetchone(conn, "SELECT * FROM t_issue WHERE acc_no = ?", (acc_no.strip(),))
        row["reservations"] = fetchall(
            conn,
            "SELECT mem_cd, hold_dt, sr_no FROM t_reserve WHERE record_no = ? ORDER BY sr_no",
            (row["RecID"],),
        )
        row["copyCount"] = int(
            scalar(conn, "SELECT COUNT(*) FROM Location WHERE RecID = ?", (row["RecID"],), 0) or 0
        )
    return row


@router.get("/member/{code}")
def member(code: str, user: dict = Depends(current_user)):
    with db() as conn:
        row = _member(conn, code.strip())
        if not row:
            raise HTTPException(status_code=404, detail=f"Member code/id ({code}) does not exists.")
        row["name"] = " ".join(
            str(p).strip() for p in (row.get("mem_firstnm"), row.get("mem_midnm"), row.get("mem_lstnm")) if p
        )
        privileges = _privileges(conn, row.get("mem_ctgry"))
        counts = _issued_counts(conn, row["mem_cd"])
        for p in privileges:
            p["currentIssued"] = counts.get(p["media_cd"], 0)
        row["privileges"] = privileges
        row["issued"] = fetchall(
            conn,
            f"""
            SELECT i.acc_no, i.iss_dt, i.due_dt, l.Status, l.RecID,
                   {TITLE_SQL} AS title, {AUTHOR_SQL} AS author
            FROM t_issue i
            LEFT JOIN Location l ON l.p852 = i.acc_no
            WHERE i.mem_cd = ?
            ORDER BY i.due_dt
            """,
            (row["mem_cd"],),
        )
        row["issuedCount"] = len(row["issued"])
        row["dueAmount"] = float(
            scalar(conn, "SELECT SUM(due_amt) FROM t_memdue WHERE mem_cd = ?", (row["mem_cd"],), 0) or 0
        )
        row["reservations"] = fetchall(
            conn,
            "SELECT * FROM t_reserve WHERE mem_cd = ? ORDER BY sr_no",
            (row["mem_cd"],),
        )
    return row


@router.post("/issue")
def issue(body: IssueBody, user: dict = Depends(current_user)):
    mem_cd = body.mem_cd.strip()
    acc_no = body.acc_no.strip()
    if not mem_cd:
        raise HTTPException(status_code=400, detail="Please enter member code.")
    if not acc_no:
        raise HTTPException(status_code=400, detail="Please enter accession number.")

    with db() as conn:
        member = _member(conn, mem_cd)
        if not member:
            raise HTTPException(status_code=404, detail=f"Member code/id ({mem_cd}) does not exists.")

        # Exact validation order used by TransactionMenu.member_status_cardexp_check.
        remarks = str(member.get("remarks") or "").strip()
        if str(member.get("mem_status") or "").upper() == "S":
            if remarks:
                raise HTTPException(
                    status_code=400,
                    detail=f"Member is suspended due to '{remarks}',you can not issue item(s) to this member.",
                )
            raise HTTPException(
                status_code=400,
                detail="Member is suspended, you can not issue item(s) to this member.",
            )
        valid_upto = str(member.get("mem_effctupto") or "")[:10]
        if valid_upto:
            try:
                valid_date = dt.date.fromisoformat(valid_upto)
            except ValueError:
                valid_date = dt.date.max
            if valid_date < dt.date.today():
                raise HTTPException(status_code=400, detail="Membership of this member is expire.")

        due_amount = float(
            scalar(conn, "SELECT SUM(due_amt) FROM t_memdue WHERE mem_cd = ?", (member["mem_cd"],), 0) or 0
        )
        max_due = float(member.get("mem_maxdue_amt") or 0)
        if due_amount > max_due and max_due != 0:
            raise HTTPException(
                status_code=400,
                detail="Due amount of this member exceed maximum allowed due.",
            )
        if str(member.get("no_due_tag") or "").upper() == "Y":
            raise HTTPException(status_code=400, detail="Member has no due certificate.")

        item_row = _item(conn, acc_no)
        if not item_row:
            raise HTTPException(status_code=404, detail=f"Accession number ({acc_no}) does not exist.")
        if str(item_row.get("Status")) not in ("AV", "AR"):
            raise HTTPException(
                status_code=400,
                detail=f"Book is not available for issue (status: {item_row.get('status_dscr') or item_row.get('Status')}).",
            )
        existing = fetchone(conn, "SELECT TOP 1 * FROM t_issue WHERE acc_no = ?", (acc_no,))
        if existing:
            raise HTTPException(status_code=400, detail="This item is already issued.")

        privileges = _privileges(conn, member.get("mem_ctgry"))
        privilege = next(
            (p for p in privileges if p.get("media_cd") == item_row.get("Material")), None
        )
        if not privilege:
            raise HTTPException(status_code=400, detail="Member privileges not found for this media.")
        counts = _issued_counts(conn, member["mem_cd"])
        if int(counts.get(item_row.get("Material"), 0)) >= int(privilege.get("max_allowed") or 0):
            raise HTTPException(
                status_code=400,
                detail="You can not issue items which exeeds the maximum items defined in category.",
            )
        max_books = int(member.get("max_BookAllow") or 0)
        total_issued = sum(counts.values())
        if max_books and total_issued >= max_books:
            raise HTTPException(
                status_code=400,
                detail="You can not issue items which exeeds the maximum items defined in category.",
            )

        due = _next_due_date(conn, member["mem_ctgry"], item_row["Material"])
        now = dt.datetime.now().replace(microsecond=0)
        execute(
            conn,
            "INSERT INTO t_issue (mem_cd, acc_no, iss_dt, user_cd, due_dt) VALUES (?,?,?,?,?)",
            (member["mem_cd"], acc_no, now, user["U_Name"], dt.datetime.combine(due, dt.time())),
        )
        execute(conn, "DELETE FROM t_reserve WHERE mem_cd = ?", (member["mem_cd"],))
        remaining = int(
            scalar(conn, "SELECT COUNT(*) FROM t_reserve WHERE record_no = ?", (item_row["RecID"],), 0) or 0
        )
        execute(
            conn,
            "UPDATE Location SET status = ? WHERE p852 = ?",
            ("IR" if remaining else "IS", acc_no),
        )
        conn.commit()

    return {
        "ok": True,
        "message": "Item issued successfully.",
        "dueDate": due.isoformat(),
        "member": member["mem_cd"],
        "accNo": acc_no,
    }


@router.post("/return")
def return_item(body: ReturnBody, user: dict = Depends(current_user)):
    acc_no = body.acc_no.strip()
    if not acc_no:
        raise HTTPException(status_code=400, detail="Please enter accession number.")

    with db() as conn:
        issue_row = fetchone(conn, "SELECT TOP 1 * FROM t_issue WHERE acc_no = ?", (acc_no,))
        if not issue_row:
            raise HTTPException(status_code=404, detail="This item is not issued.")
        item_row = _item(conn, acc_no)
        if not item_row:
            raise HTTPException(status_code=404, detail=f"Accession number ({acc_no}) does not exist.")

        fine = _fine(conn, issue_row["mem_cd"], acc_no)
        amount = body.fine_amount if body.fine_amount is not None else fine["amount"]
        now = dt.datetime.now().replace(microsecond=0)

        slip_no = _next_slip(conn)
        execute(
            conn,
            "INSERT INTO t_receive (mem_cd,accn_no,iss_dt,iss_user_cd,recv_dt,recv_user_cd,slip_no,recv_status) "
            "VALUES (?,?,?,?,?,?,?,?)",
            (
                issue_row["mem_cd"], acc_no, issue_row["iss_dt"], issue_row["user_cd"],
                now, user["U_Name"], slip_no, "R",
            ),
        )
        execute(conn, "DELETE FROM t_issue WHERE acc_no = ?", (acc_no,))
        remaining = int(
            scalar(conn, "SELECT COUNT(*) FROM t_reserve WHERE record_no = ?", (item_row["RecID"],), 0) or 0
        )
        execute(
            conn,
            "UPDATE Location SET status = ? WHERE p852 = ?",
            ("AR" if remaining else "AV", acc_no),
        )

        if amount > 0:
            if body.pay_now:
                rcpt_no = _next_receipt(conn)
                execute(
                    conn,
                    "INSERT INTO t_memrcpt (slip_no,fine_desc,slip_dt,mem_cd,rcpt_no,rcpt_dt,"
                    "rcpt_amt,chq_drft_no,Bank_br,user_cd) VALUES (?,?,?,?,?,?,?,?,?,?)",
                    (
                        slip_no, "OVERDUE", now, issue_row["mem_cd"], rcpt_no, now,
                        amount, None, None, user["U_Name"],
                    ),
                )
                execute(
                    conn,
                    "INSERT INTO t_memfine (slip_no,fine_desc,slip_dt,mem_cd,accn_no,iss_dt,ret_dt,"
                    "fine_amt,user_cd) VALUES (?,?,?,?,?,?,?,?,?)",
                    (
                        slip_no, "OVERDUE", now, issue_row["mem_cd"], acc_no,
                        issue_row["iss_dt"], now, amount, user["U_Name"],
                    ),
                )
            else:
                execute(
                    conn,
                    "INSERT INTO t_memdue (slip_no,mem_cd,slip_dt,lst_rcpt_no,lst_rcpt_dt,due_amt) "
                    "VALUES (?,?,?,?,?,?)",
                    (slip_no, issue_row["mem_cd"], now, None, None, amount),
                )
        conn.commit()

    return {
        "ok": True,
        "message": "Item received successfully.",
        "slipNo": slip_no.strip(),
        "fineDays": fine["days"],
        "fineAmount": amount,
        "paid": bool(body.pay_now and amount > 0),
    }


def _next_slip(conn) -> str:
    year = str(dt.date.today().year)[-2:]
    current = scalar(
        conn,
        "SELECT MAX(slip_no) FROM t_memfine WHERE slip_no LIKE ?",
        (year + "%",),
    )
    number = 0
    if current:
        try:
            number = int(str(current).strip()[2:])
        except ValueError:
            number = 0
    return f"{year}{number + 1:05d}"


def _next_receipt(conn) -> str:
    year = str(dt.date.today().year)[-2:]
    current = scalar(
        conn,
        "SELECT MAX(rcpt_no) FROM t_memrcpt WHERE rcpt_no LIKE ?",
        (year + "%",),
    )
    number = 0
    if current:
        try:
            number = int(str(current).strip()[2:])
        except ValueError:
            number = 0
    return f"{year}{number + 1:05d}"


@router.get("/fine/{acc_no}")
def fine(acc_no: str, user: dict = Depends(current_user)):
    with db() as conn:
        issue_row = fetchone(conn, "SELECT TOP 1 * FROM t_issue WHERE acc_no = ?", (acc_no.strip(),))
        if not issue_row:
            raise HTTPException(status_code=404, detail="This item is not issued.")
        result = _fine(conn, issue_row["mem_cd"], acc_no.strip())
        result["mem_cd"] = issue_row["mem_cd"]
        return result


@router.post("/renew")
def renew(body: RenewBody, user: dict = Depends(current_user)):
    acc_no = body.acc_no.strip()
    with db() as conn:
        issue_row = fetchone(conn, "SELECT TOP 1 * FROM t_issue WHERE acc_no = ?", (acc_no,))
        if not issue_row:
            raise HTTPException(status_code=404, detail="This item is not issued.")
        item_row = _item(conn, acc_no)
        member = _member(conn, issue_row["mem_cd"])
        if not member:
            raise HTTPException(status_code=404, detail="Member details not found.")
        valid_upto = str(member.get("mem_effctupto") or "")[:10]
        expired = False
        if valid_upto:
            try:
                expired = dt.date.fromisoformat(valid_upto) <= dt.date.today()
            except ValueError:
                expired = False
        if expired or str(member.get("mem_status") or "").upper() == "S":
            raise HTTPException(
                status_code=400,
                detail="Membership is suspended or expired, book can not be renewed to this member.",
            )
        due_date = issue_row["due_dt"]
        if isinstance(due_date, str):
            due_date = dt.datetime.fromisoformat(due_date)
        if due_date.date() < dt.date.today():
            raise HTTPException(status_code=400, detail="Member has overdue, you can not renew book.")
        due = _next_due_date(conn, member["mem_ctgry"], item_row["Material"])
        execute(
            conn,
            "UPDATE t_issue SET due_dt = ? WHERE acc_no = ?",
            (dt.datetime.combine(due, dt.time()), acc_no),
        )
        execute(
            conn,
            "INSERT INTO t_renewlog (mem_cd,accn_no,prev_iss_dt,prev_due_dt,iss_user_cd,"
            "current_due_dt,renew_dt,renew_user_cd,reissue_count) VALUES (?,?,?,?,?,?,?,?,?)",
            (
                issue_row["mem_cd"], acc_no, issue_row["iss_dt"], issue_row["due_dt"],
                issue_row["user_cd"], dt.datetime.combine(due, dt.time()),
                dt.datetime.now().replace(microsecond=0), user["U_Name"], 1,
            ),
        )
        conn.commit()
    return {"ok": True, "message": "Item renewed successfully.", "dueDate": due.isoformat()}


@router.get("/issued")
def issued(
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(50, ge=1, le=200),
    user: dict = Depends(current_user),
):
    offset = (page - 1) * size
    name_filter = (
        "(i.acc_no LIKE ? OR i.mem_cd LIKE ? OR m.mem_firstnm LIKE ? OR m.mem_lstnm LIKE ?)"
    )
    title_filter = "l.RecID IN (SELECT RecID FROM Biblidetails WHERE Tag='245' AND FValue LIKE ?)"
    from_clause = (
        "FROM t_issue i "
        "JOIN m_member m ON m.mem_cd = i.mem_cd "
        "LEFT JOIN m_ctgry c ON c.ctgry_cd = m.mem_ctgry "
        "LEFT JOIN Location l ON l.p852 = i.acc_no"
    )
    select_list = (
        "SELECT i.mem_cd, i.acc_no, i.iss_dt, i.due_dt, i.user_cd, "
        "m.mem_id, m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, "
        "c.ctgry_desc, l.RecID, l.Status"
    )
    if q.strip():
        like = f"%{q}%"
        params = [like] * 5
        total_sql = (
            "SELECT COUNT(*) FROM ("
            f"SELECT i.acc_no {from_clause} WHERE {name_filter} "
            "UNION "
            f"SELECT i.acc_no {from_clause} WHERE {title_filter}"
            ") x"
        )
        rows_sql = (
            f"{select_list} {from_clause} WHERE {name_filter} "
            "UNION "
            f"{select_list} {from_clause} WHERE {title_filter} "
            f"ORDER BY iss_dt DESC OFFSET {int(offset)} ROWS FETCH NEXT {int(size)} ROWS ONLY"
        )
        row_params = params
    else:
        params = []
        total_sql = f"SELECT COUNT(*) {from_clause}"
        rows_sql = (
            f"{select_list} {from_clause} "
            f"ORDER BY i.iss_dt DESC OFFSET {int(offset)} ROWS FETCH NEXT {int(size)} ROWS ONLY"
        )
        row_params = []
    with db() as conn:
        total = int(scalar(conn, total_sql, params, 0) or 0)
        rows = fetchall(conn, rows_sql, row_params)
        _attach_titles(conn, rows)
    return {"items": rows, "total": total, "page": page, "size": size}


@router.get("/overdue")
def overdue(
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    offset = (page - 1) * size
    overdue_filter = "i.due_dt < CAST(GETDATE() AS date)"
    name_filter = (
        "(i.acc_no LIKE ? OR i.mem_cd LIKE ? OR m.mem_firstnm LIKE ? OR m.mem_lstnm LIKE ?)"
    )
    title_filter = "l.RecID IN (SELECT RecID FROM Biblidetails WHERE Tag='245' AND FValue LIKE ?)"
    from_clause = (
        "FROM t_issue i "
        "JOIN m_member m ON m.mem_cd = i.mem_cd "
        "LEFT JOIN m_ctgry c ON c.ctgry_cd = m.mem_ctgry "
        "LEFT JOIN Location l ON l.p852 = i.acc_no"
    )
    select_list = (
        "SELECT i.mem_cd, i.acc_no, i.iss_dt, i.due_dt, "
        "DATEDIFF(DAY, i.due_dt, GETDATE()) AS overdue_days, "
        "m.mem_id, m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, "
        "m.mem_email, c.ctgry_desc, l.RecID"
    )
    if q.strip():
        like = f"%{q}%"
        params = [like] * 5
        total_sql = (
            "SELECT COUNT(*) FROM ("
            f"SELECT i.acc_no {from_clause} WHERE {overdue_filter} AND {name_filter} "
            "UNION "
            f"SELECT i.acc_no {from_clause} WHERE {overdue_filter} AND {title_filter}"
            ") x"
        )
        rows_sql = (
            f"{select_list} {from_clause} WHERE {overdue_filter} AND {name_filter} "
            "UNION "
            f"{select_list} {from_clause} WHERE {overdue_filter} AND {title_filter} "
            f"ORDER BY due_dt OFFSET {int(offset)} ROWS FETCH NEXT {int(size)} ROWS ONLY"
        )
        row_params = params
    else:
        params = []
        total_sql = f"SELECT COUNT(*) {from_clause} WHERE {overdue_filter}"
        rows_sql = (
            f"{select_list} {from_clause} WHERE {overdue_filter} "
            f"ORDER BY i.due_dt OFFSET {int(offset)} ROWS FETCH NEXT {int(size)} ROWS ONLY"
        )
        row_params = []
    with db() as conn:
        total = int(scalar(conn, total_sql, params, 0) or 0)
        rows = fetchall(conn, rows_sql, row_params)
        _attach_titles(conn, rows)
    return {"items": rows, "total": total, "page": page, "size": size}


@router.get("/dues/{mem_cd}")
def dues(mem_cd: str, user: dict = Depends(current_user)):
    with db() as conn:
        rows = fetchall(
            conn,
            "SELECT * FROM t_memdue WHERE mem_cd = ? AND due_amt > 0 ORDER BY slip_dt",
            (mem_cd,),
        )
        fines = fetchall(
            conn,
            "SELECT TOP 50 * FROM t_memfine WHERE mem_cd = ? ORDER BY slip_dt DESC",
            (mem_cd,),
        )
    return {"dues": rows, "fines": fines, "total": sum(float(r.get("due_amt") or 0) for r in rows)}
