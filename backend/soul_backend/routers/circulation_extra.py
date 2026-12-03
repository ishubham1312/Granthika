"""Circulation extras: ILL, book bank, groups, stock verification, transfers and fines."""
from __future__ import annotations

import datetime as _dt

from fastapi import APIRouter, Body, Depends, HTTPException, Query

from ..database import db, execute, fetchall, fetchone, scalar
from ..security import current_user

router = APIRouter(prefix="/api/circulation", tags=["circulation-extra"])

TITLE_SQL = (
    "(SELECT TOP 1 b.FValue FROM Biblidetails b "
    " WHERE b.RecID = l.RecID AND b.Tag = '245' AND b.SbFld = 'a')"
)
AUTHOR_SQL = (
    "(SELECT TOP 1 b.FValue FROM Biblidetails b "
    " WHERE b.RecID = l.RecID AND b.Tag IN ('100','110','111','130') "
    " AND b.SbFld = 'a' ORDER BY b.Tag)"
)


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


def _today() -> _dt.datetime:
    return _dt.datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)


def _user(user: dict) -> str:
    return str(user.get("U_Name") or "SOUL")[:20]


def _request_row(conn, request_id: int) -> dict | None:
    return fetchone(
        conn,
        "SELECT CAST(r.request_id AS int) AS request_id, r.mem_cd, "
        "m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, "
        "r.media, mm.Description AS media_desc, r.title, r.auth1, r.auth2, "
        "r.publisher, r.pub_year, r.rqst_dt, r.lib_cd, "
        "LTRIM(RTRIM(l.lib_nm)) AS library, r.reminder_dt, r.rqst_status, "
        "r.arrival_dt, r.recieve_user_code, r.issue_dt, r.issue_user_code, "
        "r.recieve_dt, r.return_user_code, r.send_dt, r.send_user_code "
        "FROM ill_rqstmst r "
        "LEFT JOIN m_member m ON m.mem_cd = r.mem_cd "
        "LEFT JOIN ill_libmst l ON LTRIM(RTRIM(l.lib_cd)) = LTRIM(RTRIM(r.lib_cd)) "
        "LEFT JOIN LibMaterials mm ON mm.Code = r.media "
        "WHERE r.request_id = ?",
        (request_id,),
    )


@router.get("/ill/requests")
def ill_requests(
    q: str = "",
    status: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    offset = (page - 1) * size
    where = ["1=1"]
    params: list = []
    if q.strip():
        like = f"%{q.strip()}%"
        where.append(
            "(r.mem_cd LIKE ? OR r.title LIKE ? OR r.auth1 LIKE ? "
            "OR LTRIM(RTRIM(l.lib_nm)) LIKE ? OR CAST(r.request_id AS varchar(20)) LIKE ?)"
        )
        params.extend([like] * 5)
    if status.strip():
        where.append("r.rqst_status = ?")
        params.append(status.strip()[:1])
    clause = " AND ".join(where)
    from_clause = (
        "FROM ill_rqstmst r "
        "LEFT JOIN m_member m ON m.mem_cd = r.mem_cd "
        "LEFT JOIN ill_libmst l ON LTRIM(RTRIM(l.lib_cd)) = LTRIM(RTRIM(r.lib_cd)) "
        "LEFT JOIN LibMaterials mm ON mm.Code = r.media "
    )
    select_list = (
        "SELECT CAST(r.request_id AS int) AS request_id, r.mem_cd, "
        "m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, "
        "r.media, mm.Description AS media_desc, r.title, r.auth1, r.auth2, "
        "r.publisher, r.pub_year, r.rqst_dt, r.lib_cd, "
        "LTRIM(RTRIM(l.lib_nm)) AS library, r.reminder_dt, r.rqst_status, "
        "r.arrival_dt, r.issue_dt, r.recieve_dt, r.send_dt "
    )
    with db() as conn:
        total = int(scalar(conn, f"SELECT COUNT(*) {from_clause} WHERE {clause}", params, 0) or 0)
        rows = fetchall(
            conn,
            f"{select_list} {from_clause} WHERE {clause} "
            f"ORDER BY r.rqst_dt DESC, r.request_id DESC "
            f"OFFSET {int(offset)} ROWS FETCH NEXT {int(size)} ROWS ONLY",
            params,
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.get("/ill/stats")
def ill_stats(user: dict = Depends(current_user)):
    with db() as conn:
        counts = fetchall(
            conn,
            "SELECT ISNULL(rqst_status,'?') AS status, COUNT(*) AS total "
            "FROM ill_rqstmst GROUP BY rqst_status",
        )
        by_status = {str(row["status"]).strip(): int(row["total"]) for row in counts}
        return {
            "total": sum(by_status.values()),
            "pending": by_status.get("P", 0),
            "arrived": by_status.get("A", 0),
            "issued": by_status.get("I", 0),
            "returned": by_status.get("R", 0),
            "sent": by_status.get("S", 0),
            "libraries": int(scalar(conn, "SELECT COUNT(*) FROM ill_libmst", default=0) or 0),
            "lending": int(
                scalar(
                    conn,
                    "SELECT COUNT(*) FROM ill_extissue WHERE ISNULL(lend_book_status,'I')='I'",
                    default=0,
                )
                or 0
            ),
        }


@router.get("/ill/requests/{request_id}")
def ill_request(request_id: int, user: dict = Depends(current_user)):
    with db() as conn:
        row = _request_row(conn, request_id)
    if not row:
        raise HTTPException(status_code=404, detail="ILL request does not exist.")
    return row


REQUEST_FIELDS = {
    "media": "media",
    "title": "title",
    "author1": "auth1",
    "author2": "auth2",
    "publisher": "publisher",
    "pubYear": "pub_year",
    "requestDate": "rqst_dt",
    "library": "lib_cd",
    "reminderDate": "reminder_dt",
    "status": "rqst_status",
    "arrivalDate": "arrival_dt",
    "issueDate": "issue_dt",
    "returnDate": "recieve_dt",
    "sendDate": "send_dt",
}
REQUEST_DATES = {"rqst_dt", "reminder_dt", "arrival_dt", "issue_dt", "recieve_dt", "send_dt"}
REQUEST_REQUIRED = {"mem_cd", "media", "title", "auth1", "rqst_dt"}


@router.post("/ill/requests")
def create_ill_request(payload: dict = Body(...), user: dict = Depends(current_user)):
    member_code = str(payload.get("memberCode") or payload.get("mem_cd") or "").strip()
    title = str(payload.get("title") or "").strip()
    if not member_code:
        raise HTTPException(status_code=400, detail="Please select the requesting member.")
    if not title:
        raise HTTPException(status_code=400, detail="Please enter the item title.")
    with db() as conn:
        member = fetchone(conn, "SELECT mem_cd FROM m_member WHERE mem_cd=? OR mem_id=?", (member_code, member_code))
        if not member:
            raise HTTPException(status_code=404, detail="Requesting member does not exist.")
        request_id = int(scalar(conn, "SELECT ISNULL(MAX(request_id),0) FROM ill_rqstmst", default=0) or 0) + 1
        columns = ["request_id", "mem_cd", "media", "title", "auth1", "rqst_dt", "rqst_status"]
        values = [
            request_id,
            member["mem_cd"],
            str(payload.get("media") or "010").strip()[:3] or "010",
            title,
            str(payload.get("author1") or "").strip(),
            _as_date(payload.get("requestDate")) or _today(),
            str(payload.get("status") or "P").strip()[:1] or "P",
        ]
        for key, column in REQUEST_FIELDS.items():
            if key in ("media", "title") or column in columns or key not in payload:
                continue
            if column in REQUEST_REQUIRED:
                continue
            value = payload.get(key)
            if column in REQUEST_DATES:
                value = _as_date(value)
            elif isinstance(value, str):
                value = value.strip()
            columns.append(column)
            values.append(value)
        if payload.get("library"):
            lib = str(payload.get("library")).strip()[:10]
            if not scalar(conn, "SELECT COUNT(*) FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?", (lib,), 0):
                raise HTTPException(status_code=404, detail="The selected ILL partner library does not exist.")
        execute(
            conn,
            f"INSERT INTO ill_rqstmst ({', '.join(columns)}) VALUES ({', '.join('?' for _ in columns)})",
            values,
        )
        conn.commit()
        row = _request_row(conn, request_id)
    return row


@router.put("/ill/requests/{request_id}")
def update_ill_request(
    request_id: int, payload: dict = Body(...), user: dict = Depends(current_user)
):
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM ill_rqstmst WHERE request_id=?", (request_id,), 0):
            raise HTTPException(status_code=404, detail="ILL request does not exist.")
        columns: list[str] = []
        values: list = []
        for key, column in REQUEST_FIELDS.items():
            if key not in payload:
                continue
            value = payload.get(key)
            if column in REQUEST_DATES:
                value = _as_date(value)
            elif isinstance(value, str):
                value = value.strip()
            columns.append(column)
            values.append(value)
        if payload.get("library"):
            lib = str(payload.get("library")).strip()[:10]
            if not scalar(conn, "SELECT COUNT(*) FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?", (lib,), 0):
                raise HTTPException(status_code=404, detail="The selected ILL partner library does not exist.")
        status = str(payload.get("status") or "").strip().upper()[:1]
        stamp = _today()
        if status == "A":
            if "arrival_dt" not in columns:
                columns.append("arrival_dt")
                values.append(_as_date(payload.get("arrivalDate")) or stamp)
            columns.append("recieve_user_code")
            values.append(_user(user))
        elif status == "I":
            if "issue_dt" not in columns:
                columns.append("issue_dt")
                values.append(_as_date(payload.get("issueDate")) or stamp)
            columns.append("issue_user_code")
            values.append(_user(user))
        elif status == "R":
            if "recieve_dt" not in columns:
                columns.append("recieve_dt")
                values.append(_as_date(payload.get("returnDate")) or stamp)
            columns.append("return_user_code")
            values.append(_user(user))
        elif status == "S":
            if "send_dt" not in columns:
                columns.append("send_dt")
                values.append(_as_date(payload.get("sendDate")) or stamp)
            columns.append("send_user_code")
            values.append(_user(user))
        if columns:
            execute(
                conn,
                f"UPDATE ill_rqstmst SET {', '.join(f'{column}=?' for column in columns)} WHERE request_id=?",
                values + [request_id],
            )
            conn.commit()
        row = _request_row(conn, request_id)
    return row


@router.delete("/ill/requests/{request_id}")
def delete_ill_request(request_id: int, user: dict = Depends(current_user)):
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM ill_rqstmst WHERE request_id=?", (request_id,), 0):
            raise HTTPException(status_code=404, detail="ILL request does not exist.")
        execute(conn, "DELETE FROM ill_rqstmst WHERE request_id=?", (request_id,))
        conn.commit()
    return {"message": f"ILL request {request_id} deleted."}


@router.get("/ill/libraries")
def ill_libraries(q: str = "", user: dict = Depends(current_user)):
    sql = (
        "SELECT LTRIM(RTRIM(lib_cd)) AS lib_cd, lib_nm, lib_add1, lib_add2, lib_city, "
        "lib_pin, lib_phone, lib_fax, lib_email, librarian_nm, lib_cnt_prsn, "
        "efct_dt_frm, efct_dt_to, agrmnt_ltr_no, remarks, LTRIM(RTRIM(inst_dept_tag)) AS inst_dept_tag "
        "FROM ill_libmst"
    )
    params: list = []
    if q.strip():
        like = f"%{q.strip()}%"
        sql += (
            " WHERE LTRIM(RTRIM(lib_cd)) LIKE ? OR lib_nm LIKE ? OR lib_city LIKE ? "
            "OR lib_email LIKE ?"
        )
        params.extend([like] * 4)
    sql += " ORDER BY lib_nm"
    with db() as conn:
        rows = fetchall(conn, sql, params)
    return {"items": rows, "total": len(rows)}


@router.post("/ill/libraries")
def create_ill_library(payload: dict = Body(...), user: dict = Depends(current_user)):
    lib_cd = str(payload.get("libCd") or payload.get("lib_cd") or "").strip()[:10]
    lib_nm = str(payload.get("libraryName") or payload.get("lib_nm") or "").strip()
    lib_add1 = str(payload.get("address1") or payload.get("lib_add1") or "").strip()
    if not lib_cd:
        raise HTTPException(status_code=400, detail="Please enter the partner library code.")
    if not lib_nm:
        raise HTTPException(status_code=400, detail="Please enter the partner library name.")
    with db() as conn:
        if scalar(conn, "SELECT COUNT(*) FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?", (lib_cd,), 0):
            raise HTTPException(status_code=409, detail="That partner library code is already in use.")
        execute(
            conn,
            "INSERT INTO ill_libmst (lib_cd, lib_nm, lib_add1, lib_add2, lib_city, lib_pin, "
            "lib_phone, lib_fax, lib_email, librarian_nm, lib_cnt_prsn, efct_dt_frm, efct_dt_to, "
            "agrmnt_ltr_no, remarks, inst_dept_tag) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                lib_cd,
                lib_nm,
                lib_add1,
                str(payload.get("address2") or "").strip(),
                str(payload.get("city") or "").strip(),
                str(payload.get("pin") or "").strip(),
                str(payload.get("phone") or "").strip(),
                str(payload.get("fax") or "").strip(),
                str(payload.get("email") or "").strip(),
                str(payload.get("librarian") or "").strip(),
                str(payload.get("contactPerson") or "").strip(),
                _as_date(payload.get("effectiveFrom")) or _today(),
                _as_date(payload.get("effectiveTo")) or (_today() + _dt.timedelta(days=3650)),
                str(payload.get("agreementNo") or "").strip(),
                str(payload.get("remarks") or "").strip(),
                str(payload.get("institutionTag") or "DL").strip()[:2],
            ),
        )
        conn.commit()
    return {"message": f"ILL partner library {lib_cd} created."}


@router.put("/ill/libraries/{lib_cd}")
def update_ill_library(lib_cd: str, payload: dict = Body(...), user: dict = Depends(current_user)):
    code = lib_cd.strip()
    mapping = {
        "libraryName": "lib_nm",
        "address1": "lib_add1",
        "address2": "lib_add2",
        "city": "lib_city",
        "pin": "lib_pin",
        "phone": "lib_phone",
        "fax": "lib_fax",
        "email": "lib_email",
        "librarian": "librarian_nm",
        "contactPerson": "lib_cnt_prsn",
        "effectiveFrom": "efct_dt_frm",
        "effectiveTo": "efct_dt_to",
        "agreementNo": "agrmnt_ltr_no",
        "remarks": "remarks",
        "institutionTag": "inst_dept_tag",
    }
    dates = {"efct_dt_frm", "efct_dt_to"}
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?", (code,), 0):
            raise HTTPException(status_code=404, detail="ILL partner library does not exist.")
        columns: list[str] = []
        values: list = []
        for key, column in mapping.items():
            if key not in payload:
                continue
            value = payload.get(key)
            if column in dates:
                value = _as_date(value)
            elif isinstance(value, str):
                value = value.strip()
            columns.append(column)
            values.append(value)
        if columns:
            execute(
                conn,
                f"UPDATE ill_libmst SET {', '.join(f'{column}=?' for column in columns)} "
                "WHERE LTRIM(RTRIM(lib_cd))=?",
                values + [code],
            )
            conn.commit()
    return {"message": f"ILL partner library {code} updated."}


@router.delete("/ill/libraries/{lib_cd}")
def delete_ill_library(lib_cd: str, user: dict = Depends(current_user)):
    code = lib_cd.strip()
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?", (code,), 0):
            raise HTTPException(status_code=404, detail="ILL partner library does not exist.")
        if scalar(
            conn,
            "SELECT COUNT(*) FROM ill_rqstmst WHERE LTRIM(RTRIM(lib_cd))=?",
            (code,),
            0,
        ):
            raise HTTPException(
                status_code=409,
                detail="This partner library is used by ILL requests and cannot be deleted.",
            )
        execute(conn, "DELETE FROM ill_librestrict WHERE LTRIM(RTRIM(lib_cd))=?", (code,))
        execute(conn, "DELETE FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?", (code,))
        conn.commit()
    return {"message": f"ILL partner library {code} deleted."}


@router.get("/ill/restrictions")
def ill_restrictions(lib_cd: str = "", user: dict = Depends(current_user)):
    sql = (
        "SELECT LTRIM(RTRIM(r.lib_cd)) AS lib_cd, LTRIM(RTRIM(r.lib_media_cd)) AS media_cd, "
        "m.Description AS media, r.mx_allowed, r.fine_chrg, r.mx_days, "
        "LTRIM(RTRIM(l.lib_nm)) AS library "
        "FROM ill_librestrict r "
        "LEFT JOIN ill_libmst l ON LTRIM(RTRIM(l.lib_cd)) = LTRIM(RTRIM(r.lib_cd)) "
        "LEFT JOIN LibMaterials m ON m.Code = r.lib_media_cd"
    )
    params: list = []
    if lib_cd.strip():
        sql += " WHERE LTRIM(RTRIM(r.lib_cd))=?"
        params.append(lib_cd.strip())
    sql += " ORDER BY l.lib_nm, m.Description"
    with db() as conn:
        rows = fetchall(conn, sql, params)
    return {"items": rows, "total": len(rows)}


@router.post("/ill/restrictions")
def create_ill_restriction(payload: dict = Body(...), user: dict = Depends(current_user)):
    lib = str(payload.get("libCd") or payload.get("lib_cd") or "").strip()[:10]
    media = str(payload.get("media") or payload.get("media_cd") or "").strip()[:3]
    if not lib or not media:
        raise HTTPException(status_code=400, detail="Please select the partner library and material.")
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?", (lib,), 0):
            raise HTTPException(status_code=404, detail="ILL partner library does not exist.")
        if scalar(
            conn,
            "SELECT COUNT(*) FROM ill_librestrict WHERE LTRIM(RTRIM(lib_cd))=? AND LTRIM(RTRIM(lib_media_cd))=?",
            (lib, media),
            0,
        ):
            raise HTTPException(status_code=409, detail="A restriction for this library and material already exists.")
        execute(
            conn,
            "INSERT INTO ill_librestrict (lib_cd, lib_media_cd, mx_allowed, fine_chrg, mx_days) "
            "VALUES (?,?,?,?,?)",
            (
                lib,
                media,
                int(payload.get("maxAllowed") or 0),
                float(payload.get("fine") or 0),
                int(payload.get("maxDays") or 0),
            ),
        )
        conn.commit()
    return {"message": "ILL lending restriction created."}


@router.put("/ill/restrictions/{lib_cd}/{media}")
def update_ill_restriction(
    lib_cd: str, media: str, payload: dict = Body(...), user: dict = Depends(current_user)
):
    code = lib_cd.strip()
    media_code = media.strip()
    with db() as conn:
        if not scalar(
            conn,
            "SELECT COUNT(*) FROM ill_librestrict WHERE LTRIM(RTRIM(lib_cd))=? AND LTRIM(RTRIM(lib_media_cd))=?",
            (code, media_code),
            0,
        ):
            raise HTTPException(status_code=404, detail="ILL lending restriction does not exist.")
        execute(
            conn,
            "UPDATE ill_librestrict SET mx_allowed=?, fine_chrg=?, mx_days=? "
            "WHERE LTRIM(RTRIM(lib_cd))=? AND LTRIM(RTRIM(lib_media_cd))=?",
            (
                int(payload.get("maxAllowed") or 0),
                float(payload.get("fine") or 0),
                int(payload.get("maxDays") or 0),
                code,
                media_code,
            ),
        )
        conn.commit()
    return {"message": "ILL lending restriction updated."}


@router.delete("/ill/restrictions/{lib_cd}/{media}")
def delete_ill_restriction(lib_cd: str, media: str, user: dict = Depends(current_user)):
    with db() as conn:
        execute(
            conn,
            "DELETE FROM ill_librestrict WHERE LTRIM(RTRIM(lib_cd))=? AND LTRIM(RTRIM(lib_media_cd))=?",
            (lib_cd.strip(), media.strip()),
        )
        conn.commit()
    return {"message": "ILL lending restriction deleted."}


@router.get("/ill/lending")
def ill_lending(
    q: str = "",
    status: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    offset = (page - 1) * size
    where = ["1=1"]
    params: list = []
    if q.strip():
        like = f"%{q.strip()}%"
        where.append(
            "(e.acc_no LIKE ? OR LTRIM(RTRIM(e.lib_cd)) LIKE ? OR l.lib_nm LIKE ? "
            "OR e.rqst_ref LIKE ?)"
        )
        params.extend([like] * 4)
    if status.strip():
        where.append("ISNULL(e.lend_book_status,'I') = ?")
        params.append(status.strip()[:1])
    clause = " AND ".join(where)
    from_clause = (
        "FROM ill_extissue e "
        "LEFT JOIN ill_libmst l ON LTRIM(RTRIM(l.lib_cd)) = LTRIM(RTRIM(e.lib_cd)) "
        "LEFT JOIN Location loc ON loc.p852 = e.acc_no"
    )
    select_list = (
        "SELECT LTRIM(RTRIM(e.lib_cd)) AS lib_cd, LTRIM(RTRIM(l.lib_nm)) AS library, "
        "e.acc_no, e.rqst_dt, e.rqst_ref, e.send_dt, e.send_u_cd, e.recv_dt, "
        "e.recv_u_cd, e.lend_book_status, "
        f"{TITLE_SQL.replace(' l.RecID', ' loc.RecID')} AS title, "
        f"{AUTHOR_SQL.replace(' l.RecID', ' loc.RecID')} AS author "
    )
    with db() as conn:
        total = int(scalar(conn, f"SELECT COUNT(*) {from_clause} WHERE {clause}", params, 0) or 0)
        rows = fetchall(
            conn,
            f"{select_list} {from_clause} WHERE {clause} "
            f"ORDER BY e.send_dt DESC, e.acc_no OFFSET {int(offset)} ROWS "
            f"FETCH NEXT {int(size)} ROWS ONLY",
            params,
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.post("/ill/lending")
def create_ill_lending(payload: dict = Body(...), user: dict = Depends(current_user)):
    lib = str(payload.get("library") or payload.get("libCd") or "").strip()[:10]
    acc_no = str(payload.get("accNo") or payload.get("acc_no") or "").strip()
    if not lib:
        raise HTTPException(status_code=400, detail="Please select the partner library.")
    if not acc_no:
        raise HTTPException(status_code=400, detail="Please enter the accession number being lent.")
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?", (lib,), 0):
            raise HTTPException(status_code=404, detail="ILL partner library does not exist.")
        if not scalar(conn, "SELECT COUNT(*) FROM Location WHERE p852=?", (acc_no,), 0):
            raise HTTPException(status_code=404, detail="Accession number does not exist.")
        if scalar(
            conn,
            "SELECT COUNT(*) FROM ill_extissue WHERE acc_no=? AND ISNULL(lend_book_status,'I')='I'",
            (acc_no,),
            0,
        ):
            raise HTTPException(status_code=409, detail="That item is already on ILL loan.")
        execute(
            conn,
            "INSERT INTO ill_extissue (lib_cd, acc_no, rqst_dt, rqst_ref, send_dt, send_u_cd, "
            "lend_book_status) VALUES (?,?,?,?,?,?,'I')",
            (
                lib,
                acc_no,
                _as_date(payload.get("requestDate")) or _today(),
                str(payload.get("reference") or "").strip(),
                _as_date(payload.get("sendDate")) or _today(),
                _user(user),
            ),
        )
        conn.commit()
    return {"message": f"Item {acc_no} sent to ILL partner {lib}."}


@router.post("/ill/lending/{acc_no}/receive")
def receive_ill_lending(acc_no: str, payload: dict = Body(...), user: dict = Depends(current_user)):
    code = acc_no.strip()
    with db() as conn:
        row = fetchone(
            conn,
            "SELECT TOP 1 * FROM ill_extissue WHERE acc_no=? AND ISNULL(lend_book_status,'I')='I' "
            "ORDER BY send_dt DESC",
            (code,),
        )
        if not row:
            raise HTTPException(status_code=404, detail="No outstanding ILL loan was found for that item.")
        received = _as_date(payload.get("receivedDate")) or _today()
        execute(
            conn,
            "INSERT INTO ill_extissuedmp (lib_cd, acc_no, rqst_dt, send_dt, rqst_ref, send_u_cd, "
            "recv_dt, recv_u_cd) VALUES (?,?,?,?,?,?,?,?)",
            (
                row.get("lib_cd"),
                code,
                row.get("rqst_dt"),
                row.get("send_dt"),
                row.get("rqst_ref"),
                row.get("send_u_cd"),
                received,
                _user(user),
            ),
        )
        execute(
            conn,
            "DELETE FROM ill_extissue WHERE acc_no=? AND lib_cd=?",
            (code, row.get("lib_cd")),
        )
        conn.commit()
    return {"message": f"ILL loan for item {code} received back."}


@router.delete("/ill/lending/{acc_no}")
def delete_ill_lending(acc_no: str, user: dict = Depends(current_user)):
    with db() as conn:
        execute(conn, "DELETE FROM ill_extissue WHERE acc_no=?", (acc_no.strip(),))
        conn.commit()
    return {"message": f"ILL loan for item {acc_no} removed."}


@router.get("/bookbank")
def bookbank(
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    offset = (page - 1) * size
    where = ["1=1"]
    params: list = []
    if q.strip():
        like = f"%{q.strip()}%"
        where.append(
            "(b.mem_cd LIKE ? OR b.acc_no LIKE ? OR m.mem_firstnm LIKE ? OR m.mem_lstnm LIKE ?)"
        )
        params.extend([like] * 4)
    clause = " AND ".join(where)
    from_clause = (
        "FROM t_bookbankissue b "
        "LEFT JOIN m_member m ON m.mem_cd = b.mem_cd "
        "LEFT JOIN Location loc_b ON loc_b.p852 = b.acc_no"
    )
    select_list = (
        "SELECT b.mem_cd, m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, "
        "b.acc_no, b.issue_dt, b.due_dt, b.accprice, b.user_cd, "
        "loc_b.Material, loc_b.p852, "
        "(SELECT TOP 1 bd.FValue FROM Biblidetails bd "
        " WHERE bd.RecID = loc_b.RecID AND bd.Tag = '245' AND bd.SbFld = 'a') AS title "
    )
    with db() as conn:
        total = int(scalar(conn, f"SELECT COUNT(*) {from_clause} WHERE {clause}", params, 0) or 0)
        rows = fetchall(
            conn,
            f"{select_list} {from_clause} WHERE {clause} "
            f"ORDER BY b.issue_dt DESC OFFSET {int(offset)} ROWS FETCH NEXT {int(size)} ROWS ONLY",
            params,
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.get("/bookbank/stats")
def bookbank_stats(user: dict = Depends(current_user)):
    with db() as conn:
        return {
            "active": int(scalar(conn, "SELECT COUNT(*) FROM t_bookbankissue", default=0) or 0),
            "returned": int(scalar(conn, "SELECT COUNT(*) FROM t_bookbankreturn", default=0) or 0),
            "members": int(
                scalar(conn, "SELECT COUNT(DISTINCT mem_cd) FROM t_bookbankissue", default=0) or 0
            ),
        }


@router.get("/bookbank/returns")
def bookbank_returns(
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    offset = (page - 1) * size
    where = ["1=1"]
    params: list = []
    if q.strip():
        like = f"%{q.strip()}%"
        where.append("(r.mem_cd LIKE ? OR r.acc_no LIKE ?)")
        params.extend([like, like])
    clause = " AND ".join(where)
    from_clause = (
        "FROM t_bookbankreturn r LEFT JOIN m_member m ON m.mem_cd = r.mem_cd"
    )
    with db() as conn:
        total = int(scalar(conn, f"SELECT COUNT(*) {from_clause} WHERE {clause}", params, 0) or 0)
        rows = fetchall(
            conn,
            "SELECT r.mem_cd, m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, "
            "r.acc_no, r.issue_date, r.return_date, r.user_id "
            f"{from_clause} WHERE {clause} "
            f"ORDER BY r.return_date DESC OFFSET {int(offset)} ROWS FETCH NEXT {int(size)} ROWS ONLY",
            params,
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.post("/bookbank/issue")
def issue_bookbank(payload: dict = Body(...), user: dict = Depends(current_user)):
    member_code = str(payload.get("memCd") or payload.get("mem_cd") or "").strip()
    acc_no = str(payload.get("accNo") or payload.get("acc_no") or "").strip()
    if not member_code or not acc_no:
        raise HTTPException(status_code=400, detail="Please enter the member and accession number.")
    with db() as conn:
        member = fetchone(conn, "SELECT mem_cd FROM m_member WHERE mem_cd=? OR mem_id=?", (member_code, member_code))
        if not member:
            raise HTTPException(status_code=404, detail="Member does not exist.")
        copy = fetchone(conn, "SELECT p852, Price FROM Location WHERE p852=?", (acc_no,))
        if not copy:
            raise HTTPException(status_code=404, detail="Accession number does not exist.")
        if scalar(conn, "SELECT COUNT(*) FROM t_bookbankissue WHERE acc_no=?", (acc_no,), 0):
            raise HTTPException(status_code=409, detail="That item is already in the book bank register.")
        execute(
            conn,
            "INSERT INTO t_bookbankissue (mem_cd, acc_no, issue_dt, accprice, due_dt, user_cd) "
            "VALUES (?,?,?,?,?,?)",
            (
                member["mem_cd"],
                acc_no,
                _today(),
                float(copy.get("Price") or 0),
                _as_date(payload.get("dueDate")) or (_today() + _dt.timedelta(days=15)),
                _user(user),
            ),
        )
        conn.commit()
    return {"message": f"Item {acc_no} issued from the book bank to {member_code}."}


@router.post("/bookbank/return")
def return_bookbank(payload: dict = Body(...), user: dict = Depends(current_user)):
    acc_no = str(payload.get("accNo") or payload.get("acc_no") or "").strip()
    if not acc_no:
        raise HTTPException(status_code=400, detail="Please enter the accession number.")
    with db() as conn:
        row = fetchone(conn, "SELECT TOP 1 * FROM t_bookbankissue WHERE acc_no=?", (acc_no,))
        if not row:
            raise HTTPException(status_code=404, detail="That item is not in the book bank register.")
        returned = _as_date(payload.get("returnDate")) or _today()
        execute(
            conn,
            "INSERT INTO t_bookbankreturn (mem_cd, acc_no, issue_date, return_date, user_id) "
            "VALUES (?,?,?,?,?)",
            (row.get("mem_cd"), acc_no, row.get("issue_dt"), returned, _user(user)),
        )
        execute(conn, "DELETE FROM t_bookbankissue WHERE acc_no=?", (acc_no,))
        conn.commit()
    return {"message": f"Book bank item {acc_no} returned."}


@router.get("/groups")
def groups(user: dict = Depends(current_user)):
    with db() as conn:
        rows = fetchall(
            conn,
            "SELECT g.GroupId, g.GroupName, g.PrivilegeList, "
            "(SELECT COUNT(*) FROM m_Group mg WHERE mg.GroupID = CAST(g.GroupId AS char(10))) AS member_count, "
            "(SELECT COUNT(*) FROM t_group_Issue gi WHERE gi.GroupID = CAST(g.GroupId AS char(10))) AS issue_count "
            "FROM SGroup g ORDER BY g.GroupName",
        )
    return {"items": rows, "total": len(rows)}


@router.get("/groups/{group_id}/members")
def group_members(group_id: int, user: dict = Depends(current_user)):
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM SGroup WHERE GroupId=?", (group_id,), 0):
            raise HTTPException(status_code=404, detail="Circulation group does not exist.")
        rows = fetchall(
            conn,
            "SELECT mg.GroupID, mg.SrNo, mg.mem_cd, "
            "m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, "
            "m.mem_status, c.ctgry_desc "
            "FROM m_Group mg "
            "LEFT JOIN m_member m ON m.mem_cd = mg.mem_cd "
            "LEFT JOIN m_ctgry c ON c.ctgry_cd = m.mem_ctgry "
            "WHERE mg.GroupID = CAST(? AS char(10)) ORDER BY mg.SrNo",
            (group_id,),
        )
    return {"items": rows, "total": len(rows)}


@router.post("/groups/{group_id}/members")
def add_group_member(
    group_id: int, payload: dict = Body(...), user: dict = Depends(current_user)
):
    member_code = str(payload.get("memCd") or payload.get("mem_cd") or "").strip()
    if not member_code:
        raise HTTPException(status_code=400, detail="Please enter the member code.")
    with db() as conn:
        group = fetchone(conn, "SELECT GroupId, GroupName FROM SGroup WHERE GroupId=?", (group_id,))
        if not group:
            raise HTTPException(status_code=404, detail="Circulation group does not exist.")
        member = fetchone(conn, "SELECT mem_cd FROM m_member WHERE mem_cd=? OR mem_id=?", (member_code, member_code))
        if not member:
            raise HTTPException(status_code=404, detail="Member does not exist.")
        group_key = str(group_id)
        if scalar(
            conn,
            "SELECT COUNT(*) FROM m_Group WHERE GroupID = CAST(? AS char(10)) AND mem_cd=?",
            (group_key, member["mem_cd"]),
            0,
        ):
            raise HTTPException(status_code=409, detail="That member is already part of this group.")
        next_no = int(
            scalar(
                conn,
                "SELECT ISNULL(MAX(SrNo),0) FROM m_Group WHERE GroupID = CAST(? AS char(10))",
                (group_key,),
                default=0,
            )
            or 0
        ) + 1
        execute(
            conn,
            "INSERT INTO m_Group (GroupID, GroupName, SrNo, mem_cd) VALUES (?,?,?,?)",
            (group_key, str(group.get("GroupName") or "")[:50], next_no, member["mem_cd"]),
        )
        conn.commit()
    return {"message": f"Member {member['mem_cd']} added to the circulation group."}


@router.delete("/groups/{group_id}/members/{mem_cd}")
def remove_group_member(group_id: int, mem_cd: str, user: dict = Depends(current_user)):
    with db() as conn:
        execute(
            conn,
            "DELETE FROM m_Group WHERE GroupID = CAST(? AS char(10)) AND mem_cd=?",
            (str(group_id), mem_cd.strip()),
        )
        conn.commit()
    return {"message": f"Member {mem_cd} removed from the circulation group."}


@router.get("/groups/{group_id}/issues")
def group_issues(group_id: int, user: dict = Depends(current_user)):
    with db() as conn:
        rows = fetchall(
            conn,
            "SELECT gi.GroupID, gi.acc_no, gi.iss_dt, gi.due_dt, "
            "l.RecID, l.Status, l.Material, "
            f"{TITLE_SQL} AS title "
            "FROM t_group_Issue gi LEFT JOIN Location l ON l.p852 = gi.acc_no "
            "WHERE gi.GroupID = CAST(? AS char(10)) ORDER BY gi.iss_dt DESC",
            (group_id,),
        )
    return {"items": rows, "total": len(rows)}


@router.get("/stock-verification")
def stock_verification(q: str = "", user: dict = Depends(current_user)):
    sql = (
        "SELECT sv.acc_no, sv.Found_location, sv.Original_location, "
        "LTRIM(RTRIM(sv.Status)) AS Status, sv.Found, sv.Found_dt, "
        "loc.RecID, loc.Material, "
        f"{TITLE_SQL.replace(' l.RecID', ' loc.RecID')} AS title "
        "FROM t_stockVarification sv LEFT JOIN Location loc ON loc.p852 = sv.acc_no"
    )
    params: list = []
    if q.strip():
        sql += " WHERE sv.acc_no LIKE ?"
        params.append(f"%{q.strip()}%")
    sql += " ORDER BY sv.Found_dt DESC"
    with db() as conn:
        rows = fetchall(conn, sql, params)
    return {"items": rows, "total": len(rows)}


@router.post("/stock-verification")
def record_stock_verification(payload: dict = Body(...), user: dict = Depends(current_user)):
    acc_no = str(payload.get("accNo") or payload.get("acc_no") or "").strip()
    if not acc_no:
        raise HTTPException(status_code=400, detail="Please enter the accession number.")
    with db() as conn:
        copy = fetchone(conn, "SELECT p852, b852 FROM Location WHERE p852=?", (acc_no,))
        if not copy:
            raise HTTPException(status_code=404, detail="Accession number does not exist.")
        execute(conn, "DELETE FROM t_stockVarification WHERE acc_no=?", (acc_no,))
        execute(
            conn,
            "INSERT INTO t_stockVarification (acc_no, Found_location, Original_location, Status, "
            "Found, Found_dt) VALUES (?,?,?,?,?,?)",
            (
                acc_no,
                str(payload.get("foundLocation") or "").strip(),
                str(copy.get("b852") or "").strip(),
                str(payload.get("status") or "Found").strip()[:50],
                str(payload.get("found") or "Y").strip()[:1],
                _today(),
            ),
        )
        conn.commit()
    return {"message": f"Stock verification for {acc_no} recorded."}


@router.delete("/stock-verification/{acc_no}")
def delete_stock_verification(acc_no: str, user: dict = Depends(current_user)):
    with db() as conn:
        execute(conn, "DELETE FROM t_stockVarification WHERE acc_no=?", (acc_no.strip(),))
        conn.commit()
    return {"message": f"Stock verification for {acc_no} removed."}


@router.get("/member-log")
def member_log(
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    offset = (page - 1) * size
    where = ["1=1"]
    params: list = []
    if q.strip():
        like = f"%{q.strip()}%"
        where.append("(lg.mem_cd LIKE ? OR m.mem_firstnm LIKE ? OR m.mem_lstnm LIKE ? OR lg.Location LIKE ?)")
        params.extend([like] * 4)
    clause = " AND ".join(where)
    from_clause = (
        "FROM t_memlog lg LEFT JOIN m_member m ON m.mem_cd = lg.mem_cd"
    )
    with db() as conn:
        total = int(scalar(conn, f"SELECT COUNT(*) {from_clause} WHERE {clause}", params, 0) or 0)
        rows = fetchall(
            conn,
            "SELECT lg.LogID, lg.mem_cd, m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, "
            "lg.Login_time, lg.Logout_time, lg.Location "
            f"{from_clause} WHERE {clause} "
            f"ORDER BY lg.Login_time DESC OFFSET {int(offset)} ROWS FETCH NEXT {int(size)} ROWS ONLY",
            params,
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.get("/book-transfers")
def book_transfers(
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    offset = (page - 1) * size
    where = ["1=1"]
    params: list = []
    if q.strip():
        like = f"%{q.strip()}%"
        where.append("(bt.acc_no LIKE ? OR bt.source_lib LIKE ? OR bt.dest_lib LIKE ?)")
        params.extend([like] * 3)
    clause = " AND ".join(where)
    from_clause = (
        "FROM t_book_transfer bt LEFT JOIN Location loc ON loc.p852 = bt.acc_no"
    )
    select_list = (
        "SELECT bt.source_lib, bt.dest_lib, bt.acc_no, bt.user_cd, bt.transfer_Dt, "
        "LTRIM(RTRIM(bt.Status)) AS Status, bt.return_dt, loc.RecID, loc.Material, "
        f"{TITLE_SQL.replace(' l.RecID', ' loc.RecID')} AS title "
    )
    with db() as conn:
        total = int(scalar(conn, f"SELECT COUNT(*) {from_clause} WHERE {clause}", params, 0) or 0)
        rows = fetchall(
            conn,
            f"{select_list} {from_clause} WHERE {clause} "
            f"ORDER BY bt.transfer_Dt DESC OFFSET {int(offset)} ROWS FETCH NEXT {int(size)} ROWS ONLY",
            params,
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.post("/book-transfers")
def create_book_transfer(payload: dict = Body(...), user: dict = Depends(current_user)):
    acc_no = str(payload.get("accNo") or payload.get("acc_no") or "").strip()
    source = str(payload.get("sourceLib") or payload.get("source_lib") or "").strip()
    dest = str(payload.get("destLib") or payload.get("dest_lib") or "").strip()
    if not acc_no or not source or not dest:
        raise HTTPException(status_code=400, detail="Please enter the accession number and both libraries.")
    with db() as conn:
        copy = fetchone(conn, "SELECT p852, Status, f852 FROM Location WHERE p852=?", (acc_no,))
        if not copy:
            raise HTTPException(status_code=404, detail="Accession number does not exist.")
        if str(copy.get("Status") or "").strip().upper() != "AV":
            raise HTTPException(status_code=409, detail="Only available items can be transferred.")
        execute(
            conn,
            "INSERT INTO t_book_transfer (source_lib, dest_lib, acc_no, user_cd, transfer_Dt, Status) "
            "VALUES (?,?,?,?,?,'T')",
            (source, dest, acc_no, _user(user), _today()),
        )
        execute(conn, "UPDATE Location SET f852=? WHERE p852=?", (dest, acc_no))
        conn.commit()
    return {"message": f"Item {acc_no} transferred from {source} to {dest}."}


@router.post("/book-transfers/return")
def return_book_transfer(payload: dict = Body(...), user: dict = Depends(current_user)):
    acc_no = str(payload.get("accNo") or payload.get("acc_no") or "").strip()
    source = str(payload.get("sourceLib") or payload.get("source_lib") or "").strip()
    dest = str(payload.get("destLib") or payload.get("dest_lib") or "").strip()
    if not acc_no:
        raise HTTPException(status_code=400, detail="Please enter the accession number.")
    with db() as conn:
        row = fetchone(
            conn,
            "SELECT TOP 1 * FROM t_book_transfer WHERE acc_no=? AND LTRIM(RTRIM(Status))='T' "
            "AND return_dt IS NULL ORDER BY transfer_Dt DESC",
            (acc_no,),
        )
        if not row:
            raise HTTPException(status_code=404, detail="No outstanding transfer was found for that item.")
        execute(
            conn,
            "UPDATE t_book_transfer SET source_lib=?, dest_lib=?, user_cd=?, Status='R', return_dt=? "
            "WHERE acc_no=? AND LTRIM(RTRIM(Status))='T' AND return_dt IS NULL",
            (
                source or row.get("source_lib"),
                dest or row.get("dest_lib"),
                _user(user),
                _today(),
                acc_no,
            ),
        )
        execute(conn, "UPDATE Location SET f852=? WHERE p852=?", (source or row.get("source_lib"), acc_no))
        conn.commit()
    return {"message": f"Transfer for item {acc_no} marked returned."}


@router.get("/fines")
def fines(
    q: str = "",
    from_date: str = "",
    to_date: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    offset = (page - 1) * size
    where = ["1=1"]
    params: list = []
    if q.strip():
        like = f"%{q.strip()}%"
        where.append(
            "(f.slip_no LIKE ? OR f.mem_cd LIKE ? OR f.accn_no LIKE ? "
            "OR m.mem_firstnm LIKE ? OR m.mem_lstnm LIKE ?)"
        )
        params.extend([like] * 5)
    if from_date.strip():
        where.append("f.slip_dt >= ?")
        params.append(_as_date(from_date))
    if to_date.strip():
        where.append("f.slip_dt < DATEADD(day, 1, ?)")
        params.append(_as_date(to_date))
    clause = " AND ".join(where)
    from_clause = "FROM t_memfine f LEFT JOIN m_member m ON m.mem_cd = f.mem_cd"
    with db() as conn:
        total = int(scalar(conn, f"SELECT COUNT(*) {from_clause} WHERE {clause}", params, 0) or 0)
        rows = fetchall(
            conn,
            "SELECT LTRIM(RTRIM(f.slip_no)) AS slip_no, f.fine_desc, f.slip_dt, f.mem_cd, "
            "m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, f.accn_no, "
            "f.iss_dt, f.ret_dt, f.fine_amt, LTRIM(RTRIM(f.user_cd)) AS user_cd "
            f"{from_clause} WHERE {clause} "
            f"ORDER BY f.slip_dt DESC, f.slip_no DESC OFFSET {int(offset)} ROWS "
            f"FETCH NEXT {int(size)} ROWS ONLY",
            params,
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.post("/fines")
def create_fine(payload: dict = Body(...), user: dict = Depends(current_user)):
    member_code = str(payload.get("memCd") or payload.get("mem_cd") or "").strip()
    if not member_code:
        raise HTTPException(status_code=400, detail="Please enter the member code.")
    with db() as conn:
        member = fetchone(conn, "SELECT mem_cd FROM m_member WHERE mem_cd=? OR mem_id=?", (member_code, member_code))
        if not member:
            raise HTTPException(status_code=404, detail="Member does not exist.")
        row = fetchone(
            conn,
            "SELECT MAX(TRY_CAST(slip_no AS INT)) AS max_no FROM t_memfine",
        )
        next_no = int((row or {}).get("max_no") or 0) + 1
        while scalar(conn, "SELECT COUNT(*) FROM t_memfine WHERE LTRIM(RTRIM(slip_no))=?", (str(next_no),), 0):
            next_no += 1
        execute(
            conn,
            "INSERT INTO t_memfine (slip_no, fine_desc, slip_dt, mem_cd, accn_no, iss_dt, ret_dt, "
            "fine_amt, user_cd) VALUES (?,?,?,?,?,?,?,?,?)",
            (
                str(next_no),
                str(payload.get("description") or "MANUAL FINE").strip()[:80],
                _as_date(payload.get("slipDate")) or _today(),
                member["mem_cd"],
                str(payload.get("accNo") or "").strip(),
                _as_date(payload.get("issueDate")),
                _as_date(payload.get("returnDate")),
                float(payload.get("amount") or 0),
                _user(user),
            ),
        )
        conn.commit()
    return {"message": f"Fine slip {next_no} recorded for member {member['mem_cd']}."}


@router.delete("/fines/{slip_no}")
def delete_fine(slip_no: str, user: dict = Depends(current_user)):
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM t_memfine WHERE LTRIM(RTRIM(slip_no))=?", (slip_no.strip(),), 0):
            raise HTTPException(status_code=404, detail="Fine slip does not exist.")
        execute(conn, "DELETE FROM t_memfine WHERE LTRIM(RTRIM(slip_no))=?", (slip_no.strip(),))
        conn.commit()
    return {"message": f"Fine slip {slip_no} deleted."}


MAINTENANCE_STATUSES = {
    "LO": "Lost",
    "BI": "Binding",
    "DA": "Damaged",
    "MI": "Missing",
    "WI": "Withdrawn",
}
MAINTENANCE_ALL = tuple(MAINTENANCE_STATUSES)
MAINTENANCE_TARGETS = set(MAINTENANCE_STATUSES) | {"AV"}


@router.get("/maintenance/summary")
def maintenance_summary(user: dict = Depends(current_user)):
    with db() as conn:
        rows = fetchall(
            conn,
            "SELECT LTRIM(RTRIM(Status)) AS status, COUNT(*) AS total "
            "FROM Location WHERE LTRIM(RTRIM(Status)) IN ('LO','BI','DA','MI','WI') "
            "GROUP BY Status",
        )
    counts = {str(row["status"]).strip(): int(row["total"]) for row in rows}
    items = [
        {
            "status": code,
            "label": label,
            "total": counts.get(code, 0),
        }
        for code, label in MAINTENANCE_STATUSES.items()
    ]
    return {
        "items": items,
        "total": sum(item["total"] for item in items),
    }


@router.get("/maintenance/items")
def maintenance_items(
    status: str = "LO",
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    code = status.strip().upper() or "LO"
    if code != "ALL" and code not in MAINTENANCE_STATUSES:
        raise HTTPException(status_code=400, detail="Unknown maintenance status.")
    offset = (page - 1) * size
    where: list[str] = []
    params: list = []
    if code == "ALL":
        where.append("LTRIM(RTRIM(l.Status)) IN ('LO','BI','DA','MI','WI')")
    else:
        where.append("LTRIM(RTRIM(l.Status)) = ?")
        params.append(code)
    if q.strip():
        like = f"%{q.strip()}%"
        where.append(
            "(l.p852 LIKE ? OR l.RecID LIKE ? OR m.mem_firstnm LIKE ? "
            "OR m.mem_lstnm LIKE ? OR l.k852 LIKE ?)"
        )
        params.extend([like] * 5)
    clause = " AND ".join(where)
    from_clause = (
        "FROM Location l "
        "LEFT JOIN m_bkstatus bs ON LTRIM(RTRIM(bs.bk_issue_stat)) = LTRIM(RTRIM(l.Status)) "
        "LEFT JOIN t_issue ti ON ti.acc_no = l.p852 "
        "LEFT JOIN m_member m ON m.mem_cd = ti.mem_cd "
        "OUTER APPLY (SELECT TOP 1 x.* FROM t_lost x WHERE x.acc_no = l.p852 "
        "             ORDER BY x.rep_dt DESC) lo "
        "OUTER APPLY (SELECT TOP 1 y.* FROM t_missing y WHERE y.bk_accno = l.p852 "
        "             ORDER BY y.missing_date DESC) mi"
    )
    select_list = (
        "SELECT l.p852 AS acc_no, l.RecID, LTRIM(RTRIM(l.Status)) AS status, "
        "bs.status_dscr AS status_dscr, l.k852, l.m852, l.b852, l.Material, "
        "l.Price, l.DateofAcq, ti.mem_cd AS issued_to, "
        "m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS issued_member, "
        "ti.iss_dt, ti.due_dt, lo.reason, lo.rep_dt, lo.rep_responsible, "
        "lo.replace_book, lo.amount_recover, mi.missing_date, mi.found_date, "
        "mi.remark AS missing_remark, "
        "(SELECT TOP 1 b.FValue FROM Biblidetails b "
        " WHERE b.RecID = l.RecID AND b.Tag = '245' AND b.SbFld = 'a') AS title, "
        "(SELECT TOP 1 b.FValue FROM Biblidetails b "
        " WHERE b.RecID = l.RecID AND b.Tag IN ('100','110','111','130') "
        " AND b.SbFld = 'a' ORDER BY b.Tag) AS author "
    )
    with db() as conn:
        total = int(scalar(conn, f"SELECT COUNT(*) {from_clause} WHERE {clause}", params, 0) or 0)
        rows = fetchall(
            conn,
            f"{select_list} {from_clause} WHERE {clause} "
            f"ORDER BY l.p852 OFFSET {int(offset)} ROWS FETCH NEXT {int(size)} ROWS ONLY",
            params,
        )
    return {
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
        "status": code,
        "label": "All" if code == "ALL" else MAINTENANCE_STATUSES[code],
    }


@router.post("/maintenance/items/status")
def update_maintenance_status(payload: dict = Body(...), user: dict = Depends(current_user)):
    acc_no = str(payload.get("accNo") or payload.get("acc_no") or "").strip()
    target = str(payload.get("status") or "").strip().upper()
    if not acc_no:
        raise HTTPException(status_code=400, detail="Please enter the accession number.")
    if target not in MAINTENANCE_TARGETS:
        raise HTTPException(status_code=400, detail="Unknown maintenance status.")
    with db() as conn:
        copy = fetchone(
            conn,
            "SELECT TOP 1 p852, RecID, LTRIM(RTRIM(Status)) AS Status FROM Location WHERE p852=?",
            (acc_no,),
        )
        if not copy:
            raise HTTPException(status_code=404, detail="Accession number does not exist.")
        current = str(copy.get("Status") or "").strip().upper()
        now = _today()
        if target == current:
            return {"message": f"Item {acc_no} is already marked {target}."}
        if target == "LO":
            if current not in ("IS", "AR", "IR", "ON", "OP", "GR", "IL"):
                raise HTTPException(
                    status_code=409,
                    detail="Only an issued or reserved item can be marked lost.",
                )
            issue = fetchone(conn, "SELECT TOP 1 mem_cd FROM t_issue WHERE acc_no=?", (acc_no,))
            member = str((issue or {}).get("mem_cd") or "").strip()[:12]
            if not scalar(
                conn,
                "SELECT COUNT(*) FROM t_lost WHERE acc_no=? "
                "AND ISNULL(replace_book,'N')='N' AND ISNULL(amount_recover,'N')='N'",
                (acc_no,),
                0,
            ):
                execute(
                    conn,
                    "INSERT INTO t_lost (mem_cd, acc_no, reason, rep_dt, rep_responsible, "
                    "replace_book, amount_recover) VALUES (?,?,?,?,?,'N','N')",
                    (member, acc_no, "LO", now, _user(user)),
                )
            execute(conn, "DELETE FROM t_issue WHERE acc_no=?", (acc_no,))
            if copy.get("RecID") is not None:
                execute(conn, "DELETE FROM t_reserve WHERE record_no=?", (copy.get("RecID"),))
        elif target == "MI":
            if not scalar(
                conn,
                "SELECT COUNT(*) FROM t_missing WHERE bk_accno=? AND found_date IS NULL",
                (acc_no,),
                0,
            ):
                execute(
                    conn,
                    "INSERT INTO t_missing (missing_date, bk_accno, mem_cd_miss_rep, user_cd, "
                    "issue_stat) VALUES (?,?,?,?,'MI')",
                    (
                        _as_date(payload.get("reportedDate")) or now,
                        acc_no,
                        str(payload.get("memberCode") or "").strip()[:12] or None,
                        _user(user),
                    ),
                )
        elif target == "AV":
            if current in ("IS", "AR", "IR", "ON", "OP", "GR", "IL"):
                raise HTTPException(
                    status_code=409,
                    detail="This item is issued and must be received before its status can be restored.",
                )
            if current == "LO":
                execute(
                    conn,
                    "UPDATE t_lost SET replace_book='Y' WHERE acc_no=? "
                    "AND ISNULL(replace_book,'N')='N' AND ISNULL(amount_recover,'N')='N'",
                    (acc_no,),
                )
            elif current == "MI":
                execute(
                    conn,
                    "UPDATE t_missing SET found_date=? WHERE bk_accno=? AND found_date IS NULL",
                    (now, acc_no),
                )
        if payload.get("remark"):
            execute(
                conn,
                "UPDATE t_missing SET remark=? WHERE bk_accno=? AND found_date IS NULL",
                (str(payload.get("remark")).strip()[:100], acc_no),
            )
        execute(conn, "UPDATE Location SET Status=? WHERE p852=?", (target, acc_no))
        conn.commit()
    label = "Available" if target == "AV" else MAINTENANCE_STATUSES[target]
    return {"message": f"Item {acc_no} status changed to {label}.", "accNo": acc_no, "status": target}
