"""Serials control: titles, subscriptions, suppliers and check-in browsing."""
from __future__ import annotations

import datetime as _dt

from fastapi import APIRouter, Body, Depends, HTTPException, Query

from ..database import db, execute, fetchall, fetchone, scalar
from ..cache import get_or_set
from ..security import current_user

router = APIRouter(prefix="/api/serials", tags=["serials"])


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


TITLE_EDIT = {
    "title": "s_title",
    "abbreviated": "s_abr_title",
    "acquisitionType": "s_ty_acqu",
    "bound": "s_bound",
    "annualIndex": "s_annual_idx",
    "direct": "s_direct",
    "university": "s_university",
    "inflibnet": "s_inflibnet",
    "requestCopies": "s_req_copy",
    "approvedCopies": "s_appr_copy",
    "pricePerIssue": "s_priceperissue",
    "conversionRate": "s_conv_rate",
    "issn": "s_issn",
    "coden": "s_coden",
    "classNo": "s_class_cd",
    "publisherCode": "s_pub_cd",
    "supplierCode": "s_sup_cd",
    "department": "s_dept_cd",
    "frequency": "s_freq_cd",
    "price": "s_price",
    "currency": "s_currency",
    "status": "s_status",
    "firstYear": "s_first_year",
    "edition": "s_edition",
    "publisherCity": "s_pub_city",
    "url": "s_url",
    "location": "s_location",
    "language": "s_lan_cd",
    "startDate": "s_st_dt",
    "endDate": "s_en_dt",
    "startVolume": "s_st_vol",
    "startIssue": "s_st_iss",
    "endVolume": "s_en_vol",
    "endIssue": "s_en_iss",
    "issuesPerVolume": "s_iss_per_vol",
    "leadTime": "s_leadtime",
    "mode": "s_mode",
    "budget": "s_buget_cd",
    "country": "s_country",
    "publisherCountry": "s_pub_country",
    "supplierCity": "s_sup_city",
    "supplierCountry": "s_sup_country",
    "code": "s_code",
    "orderNo": "s_order_no",
    "invoiceNo": "s_inv_no",
    "note": "s_note",
}
TITLE_DATES = {"s_first_year", "s_st_dt", "s_en_dt"}

SUBSCRIPTION_EDIT = {
    "orderDate": "s_order_dt",
    "type": "s_type",
    "cancelled": "s_cancel",
    "orderType": "s_order_type",
    "remark": "s_remark",
    "cancelDate": "s_cancel_dt",
    "supplier": "s_sup_cd",
    "supplierCity": "s_sup_city",
    "supplierCountry": "s_sup_country",
    "pubSup": "s_pubsup",
    "cancelRemark": "s_canremark",
    "invoiceStatus": "s_invstatus",
    "orderPrice": "s_order_price",
}
SUBSCRIPTION_DATES = {"s_order_dt", "s_cancel_dt"}

REQUEST_EDIT = {
    "date": "s_r_date",
    "department": "s_r_dept_cd",
    "requestedBy": "s_r_nm",
    "status": "s_r_status",
    "fromDate": "s_r_from_dt",
    "toDate": "s_r_to_dt",
    "title": "s_r_title",
    "publisher": "s_r_pub_cd",
    "supplier": "s_r_sup_cd",
    "budget": "s_r_budget_cd",
    "price": "s_r_price",
    "currency": "s_r_currency_cd",
    "conversionRate": "s_r_conv_rate",
    "discount": "s_r_discount",
    "postage": "s_r_post_amt",
    "approvedCopies": "s_r_appr_copy",
    "approvedDate": "s_r_appr_dt",
    "approvedBy": "s_r_appr_by",
    "remark": "s_r_remark",
    "publisherCity": "s_r_pub_city",
    "publisherCountry": "s_r_pub_country",
    "requestCopies": "s_r_req_copy",
    "issn": "s_r_issn",
    "frequency": "s_r_freq_cd",
    "subject": "s_r_sub_cd",
    "edition": "s_r_edition",
}
REQUEST_DATES = {"s_r_date", "s_r_from_dt", "s_r_to_dt", "s_r_appr_dt"}

BINDING_EDIT = {
    "bindingNo": "s_b_no",
    "binderCode": "s_b_binder_cd",
    "budget": "s_b_budget_cd",
    "price": "s_b_price",
    "setPrice": "s_b_set_price",
    "orderNo": "s_b_order_no",
    "sendDate": "s_b_send_dt",
    "expectedDate": "s_b_exp_dt",
    "receivedDate": "s_b_rcpt_dt",
    "bindingType": "s_b_bindtype",
    "accessionNo": "s_b_access_no",
    "remark": "s_b_remark",
    "location": "s_b_location",
    "startPage": "s_b_stpg",
    "endPage": "s_b_enpg",
    "classNo": "s_b_class_cd",
    "index": "s_b_index",
}
BINDING_DATES = {"s_b_send_dt", "s_b_exp_dt", "s_b_rcpt_dt", "s_b_access_dt"}


def _values(payload: dict, mapping: dict, dates: set[str]) -> tuple[list[str], list]:
    columns = []
    values = []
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
    return columns, values



@router.get("/titles")
def titles(
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    where = []
    params: list = []
    if q.strip():
        where.append(
            "(s.s_title LIKE ? OR s.s_issn LIKE ? OR s.s_abr_title LIKE ? OR s.s_code LIKE ?)"
        )
        params = [f"%{q}%"] * 4
    clause = ("WHERE " + " AND ".join(where)) if where else ""
    offset = (page - 1) * size
    with db() as conn:
        total = int(scalar(conn, f"SELECT COUNT(*) FROM s_mst s {clause}", params, 0) or 0)
        rows = fetchall(
            conn,
            f"""
            SELECT s.s_recid, s.s_title, s.s_abr_title, s.s_issn, s.s_coden,
                   s.s_class_cd, s.s_pub_cd, s.s_sup_cd, s.s_dept_cd,
                   s.s_freq_cd, s.s_price, s.s_currency, s.s_status,
                   s.s_first_year, s.s_edition, s.s_pub_city, s.s_url,
                   f.s_f_nm AS frequency,
                   d.a_s_name AS supplier
            FROM s_mst s
            LEFT JOIN s_frequency f ON f.s_f_cd = s.s_freq_cd
            LEFT JOIN s_supplier_detail d ON d.a_s_cd = s.s_sup_cd
            {clause}
            ORDER BY s.s_title
            OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
            """,
            params + [offset, size],
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.get("/subscriptions")
def subscriptions(
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    where = []
    params: list = []
    if q.strip():
        where.append("(s.s_order_no LIKE ? OR s.s_sup_cd LIKE ? OR ISNULL(d.a_s_name,'') LIKE ?)")
        params = [f"%{q}%"] * 3
    clause = ("WHERE " + " AND ".join(where)) if where else ""
    offset = (page - 1) * size
    with db() as conn:
        total = int(
            scalar(
                conn,
                f"SELECT COUNT(*) FROM s_subscription s "
                f"LEFT JOIN s_supplier_detail d ON d.a_s_cd = s.s_sup_cd {clause}",
                params,
                0,
            )
            or 0
        )
        rows = fetchall(
            conn,
            f"""
            SELECT s.s_order_no, s.s_order_dt, s.s_type, s.s_cancel, s.s_order_type,
                   s.s_remark, s.s_sup_cd, s.s_order_price, s.s_invstatus,
                   d.a_s_name AS supplier,
                   (SELECT COUNT(*) FROM s_subdetail x WHERE x.s_order_no = s.s_order_no) AS items
            FROM s_subscription s
            LEFT JOIN s_supplier_detail d ON d.a_s_cd = s.s_sup_cd
            {clause}
            ORDER BY s.s_order_dt DESC
            OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
            """,
            params + [offset, size],
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.get("/titles/{rec_id}")
def title_detail(rec_id: str, user: dict = Depends(current_user)):
    with db() as conn:
        row = fetchone(
            conn,
            "SELECT s.*, f.s_f_nm AS frequency, d.a_s_name AS supplier "
            "FROM s_mst s LEFT JOIN s_frequency f ON f.s_f_cd=s.s_freq_cd "
            "LEFT JOIN s_supplier_detail d ON d.a_s_cd=s.s_sup_cd WHERE s.s_recid=?",
            (rec_id,),
        )
        if not row:
            raise HTTPException(status_code=404, detail="Serial title does not exist.")
        row["schedule"] = fetchall(
            conn,
            "SELECT TOP 25 * FROM s_schedule WHERE s_s_recid=? ORDER BY s_s_srno DESC",
            (rec_id,),
        )
    return row


@router.post("/titles")
def create_title(payload: dict = Body(...), user: dict = Depends(current_user)):
    if not str(payload.get("title") or "").strip():
        raise HTTPException(status_code=400, detail="Please enter the journal title.")
    with db() as conn:
        rec_id = str(payload.get("recId") or "").strip()
        if not rec_id:
            maximum = int(
                scalar(
                    conn,
                    "SELECT ISNULL(MAX(TRY_CAST(SUBSTRING(s_recid,2,10) AS int)),0) "
                    "FROM s_mst WHERE s_recid LIKE 'S%'",
                    default=0,
                )
                or 0
            )
            rec_id = f"S{maximum + 1:04d}"
        if scalar(conn, "SELECT COUNT(*) FROM s_mst WHERE s_recid=?", (rec_id,), 0):
            raise HTTPException(status_code=409, detail="That serial record id is already in use.")
        columns, values = _values(payload, TITLE_EDIT, TITLE_DATES)
        defaults = {
            "s_recid": rec_id,
            "s_title": str(payload.get("title") or "").strip(),
        }
        for column, value in defaults.items():
            if column not in columns:
                columns.append(column)
                values.append(value)
        execute(
            conn,
            f"INSERT INTO s_mst ({', '.join(columns)}) VALUES ({', '.join('?' for _ in columns)})",
            values,
        )
        conn.commit()
    return title_detail(rec_id, user)


@router.put("/titles/{rec_id}")
def update_title(rec_id: str, payload: dict = Body(...), user: dict = Depends(current_user)):
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM s_mst WHERE s_recid=?", (rec_id,), 0):
            raise HTTPException(status_code=404, detail="Serial title does not exist.")
        columns, values = _values(payload, TITLE_EDIT, TITLE_DATES)
        if columns:
            execute(
                conn,
                f"UPDATE s_mst SET {', '.join(f'{column}=?' for column in columns)} WHERE s_recid=?",
                values + [rec_id],
            )
            conn.commit()
    return title_detail(rec_id, user)


@router.delete("/titles/{rec_id}")
def delete_title(rec_id: str, user: dict = Depends(current_user)):
    with db() as conn:
        if scalar(conn, "SELECT COUNT(*) FROM s_subdetail WHERE s_recid=?", (rec_id,), 0):
            raise HTTPException(status_code=409, detail="This title is attached to a subscription.")
        execute(conn, "DELETE FROM s_schedule WHERE s_s_recid=?", (rec_id,))
        execute(conn, "DELETE FROM s_mst WHERE s_recid=?", (rec_id,))
        conn.commit()
    return {"message": f"Serial title {rec_id} deleted."}


@router.get("/subscriptions/{order_no:path}")
def subscription_detail(order_no: str, user: dict = Depends(current_user)):
    with db() as conn:
        row = fetchone(
            conn,
            "SELECT s.*, d.a_s_name AS supplier FROM s_subscription s "
            "LEFT JOIN s_supplier_detail d ON d.a_s_cd=s.s_sup_cd WHERE s.s_order_no=?",
            (order_no,),
        )
        if not row:
            raise HTTPException(status_code=404, detail="Subscription does not exist.")
        row["items"] = fetchall(
            conn,
            "SELECT d.*, m.s_title FROM s_subdetail d LEFT JOIN s_mst m ON m.s_recid=d.s_recid "
            "WHERE d.s_order_no=?",
            (order_no,),
        )
    return row


@router.post("/subscriptions")
def create_subscription(payload: dict = Body(...), user: dict = Depends(current_user)):
    with db() as conn:
        order_no = str(payload.get("orderNo") or "").strip()
        if not order_no:
            maximum = int(scalar(conn, "SELECT COUNT(*) FROM s_subscription", default=0) or 0) + 1
            order_no = f"SUB/{maximum:05d}"
        if scalar(conn, "SELECT COUNT(*) FROM s_subscription WHERE s_order_no=?", (order_no,), 0):
            raise HTTPException(status_code=409, detail="That subscription order number is already in use.")
        columns, values = _values(payload, SUBSCRIPTION_EDIT, SUBSCRIPTION_DATES)
        defaults = {
            "s_order_no": order_no,
            "s_order_dt": _as_date(payload.get("orderDate")) or _dt.datetime.now(),
            "s_cancel": str(payload.get("cancelled") or "N").strip() or "N",
            "s_order_type": str(payload.get("orderType") or "F").strip() or "F",
            "s_invstatus": str(payload.get("invoiceStatus") or "N").strip() or "N",
        }
        for column, value in defaults.items():
            if column not in columns:
                columns.append(column)
                values.append(value)
        execute(
            conn,
            f"INSERT INTO s_subscription ({', '.join(columns)}) VALUES ({', '.join('?' for _ in columns)})",
            values,
        )
        conn.commit()
    return subscription_detail(order_no, user)


@router.put("/subscriptions/{order_no:path}")
def update_subscription(order_no: str, payload: dict = Body(...), user: dict = Depends(current_user)):
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM s_subscription WHERE s_order_no=?", (order_no,), 0):
            raise HTTPException(status_code=404, detail="Subscription does not exist.")
        columns, values = _values(payload, SUBSCRIPTION_EDIT, SUBSCRIPTION_DATES)
        if columns:
            execute(
                conn,
                f"UPDATE s_subscription SET {', '.join(f'{column}=?' for column in columns)} WHERE s_order_no=?",
                values + [order_no],
            )
            conn.commit()
    return subscription_detail(order_no, user)


ITEM_EDIT = {
    "name": "s_s_nm",
    "startDate": "s_st_dt",
    "startVolume": "s_st_vol",
    "startIssue": "s_st_iss",
    "endDate": "s_en_dt",
    "endVolume": "s_en_vol",
    "endIssue": "s_en_iss",
    "mode": "s_mode",
    "copies": "s_copy",
    "cancel": "s_cancel",
    "status": "s_status",
    "cancelDate": "s_cancel_dt",
    "requestNo": "s_req_no",
    "price": "s_price",
}
ITEM_DATES = {"s_st_dt", "s_en_dt", "s_cancel_dt"}


@router.post("/subscriptions/{order_no:path}/items")
def add_subscription_item(
    order_no: str, payload: dict = Body(...), user: dict = Depends(current_user)
):
    rec_id = str(payload.get("recId") or "").strip()
    if not rec_id:
        raise HTTPException(status_code=400, detail="Please select the serial title.")
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM s_subscription WHERE s_order_no=?", (order_no,), 0):
            raise HTTPException(status_code=404, detail="Subscription does not exist.")
        title = fetchone(conn, "SELECT s_title FROM s_mst WHERE s_recid=?", (rec_id,))
        if not title:
            raise HTTPException(status_code=404, detail="Serial title does not exist.")
        if scalar(
            conn,
            "SELECT COUNT(*) FROM s_subdetail WHERE s_order_no=? AND s_recid=?",
            (order_no, rec_id),
            0,
        ):
            raise HTTPException(status_code=409, detail="That title is already part of this subscription.")
        columns, values = _values(payload, ITEM_EDIT, ITEM_DATES)
        defaults = {
            "s_order_no": order_no,
            "s_recid": rec_id,
            "s_s_nm": str(payload.get("name") or title.get("s_title") or "").strip(),
            "s_copy": int(payload.get("copies") or 1),
            "s_cancel": str(payload.get("cancel") or "N").strip() or "N",
            "s_status": str(payload.get("status") or "A").strip() or "A",
        }
        for column, value in defaults.items():
            if column not in columns:
                columns.append(column)
                values.append(value)
        execute(
            conn,
            f"INSERT INTO s_subdetail ({', '.join(columns)}) VALUES ({', '.join('?' for _ in columns)})",
            values,
        )
        conn.commit()
    return subscription_detail(order_no, user)


@router.delete("/subscriptions/{order_no:path}/items/{rec_id}")
def remove_subscription_item(
    order_no: str, rec_id: str, user: dict = Depends(current_user)
):
    with db() as conn:
        execute(
            conn,
            "DELETE FROM s_subdetail WHERE s_order_no=? AND s_recid=?",
            (order_no, rec_id),
        )
        conn.commit()
    return subscription_detail(order_no, user)



@router.get("/suggestions")
def suggestions(
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    where = []
    params: list = []
    if q.strip():
        where.append("(r.s_r_title LIKE ? OR r.s_r_no LIKE ? OR ISNULL(r.s_r_issn,'') LIKE ?)")
        params.extend([f"%{q}%"] * 3)
    clause = ("WHERE " + " AND ".join(where)) if where else ""
    offset = (page - 1) * size
    with db() as conn:
        total = int(scalar(conn, f"SELECT COUNT(*) FROM s_request r {clause}", params, 0) or 0)
        rows = fetchall(
            conn,
            f"SELECT r.*, d.a_s_name AS supplier FROM s_request r "
            f"LEFT JOIN s_supplier_detail d ON d.a_s_cd=r.s_r_sup_cd {clause} "
            "ORDER BY r.s_r_date DESC, r.s_r_no DESC "
            "OFFSET ? ROWS FETCH NEXT ? ROWS ONLY",
            params + [offset, size],
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.get("/suggestions/{request_no}")
def suggestion_detail(request_no: int, user: dict = Depends(current_user)):
    with db() as conn:
        row = fetchone(conn, "SELECT * FROM s_request WHERE s_r_no=?", (request_no,))
    if not row:
        raise HTTPException(status_code=404, detail="Serial suggestion does not exist.")
    return row


@router.post("/suggestions")
def create_suggestion(payload: dict = Body(...), user: dict = Depends(current_user)):
    if not str(payload.get("title") or "").strip():
        raise HTTPException(status_code=400, detail="Please enter the journal title.")
    with db() as conn:
        number = int(scalar(conn, "SELECT ISNULL(MAX(s_r_no),0) FROM s_request", default=0) or 0) + 1
        columns, values = _values(payload, REQUEST_EDIT, REQUEST_DATES)
        defaults = {
            "s_r_no": number,
            "s_r_date": _as_date(payload.get("date")) or _dt.datetime.now(),
            "s_r_title": str(payload.get("title") or "").strip(),
        }
        for column, value in defaults.items():
            if column not in columns:
                columns.append(column)
                values.append(value)
        execute(
            conn,
            f"INSERT INTO s_request ({', '.join(columns)}) VALUES ({', '.join('?' for _ in columns)})",
            values,
        )
        conn.commit()
    return suggestion_detail(number, user)


@router.put("/suggestions/{request_no}")
def update_suggestion(request_no: int, payload: dict = Body(...), user: dict = Depends(current_user)):
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM s_request WHERE s_r_no=?", (request_no,), 0):
            raise HTTPException(status_code=404, detail="Serial suggestion does not exist.")
        columns, values = _values(payload, REQUEST_EDIT, REQUEST_DATES)
        if columns:
            execute(
                conn,
                f"UPDATE s_request SET {', '.join(f'{column}=?' for column in columns)} WHERE s_r_no=?",
                values + [request_no],
            )
            conn.commit()
    return suggestion_detail(request_no, user)


@router.delete("/suggestions/{request_no}")
def delete_suggestion(request_no: int, user: dict = Depends(current_user)):
    with db() as conn:
        execute(conn, "DELETE FROM s_request WHERE s_r_no=?", (request_no,))
        conn.commit()
    return {"message": f"Serial suggestion {request_no} deleted."}


@router.get("/checkin")
def checkin(
    q: str = "",
    status: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    where = []
    params: list = []
    if q.strip():
        where.append("(s.s_s_recid LIKE ? OR m.s_title LIKE ? OR s.s_s_vol LIKE ? OR s.s_s_iss LIKE ?)")
        params.extend([f"%{q}%"] * 4)
    if status.strip():
        where.append("s.s_s_status = ?")
        params.append(status)
    clause = ("WHERE " + " AND ".join(where)) if where else ""
    offset = (page - 1) * size
    with db() as conn:
        total = int(
            scalar(
                conn,
                f"SELECT COUNT(*) FROM s_schedule s LEFT JOIN s_mst m ON m.s_recid=s.s_s_recid {clause}",
                params,
                0,
            )
            or 0
        )
        rows = fetchall(
            conn,
            f"SELECT s.*, m.s_title FROM s_schedule s LEFT JOIN s_mst m ON m.s_recid=s.s_s_recid "
            f"{clause} ORDER BY s.s_s_exp_dt DESC, s.s_s_srno DESC "
            "OFFSET ? ROWS FETCH NEXT ? ROWS ONLY",
            params + [offset, size],
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.post("/checkin")
def create_checkin(payload: dict = Body(...), user: dict = Depends(current_user)):
    rec_id = str(payload.get("recId") or "").strip()
    if not rec_id:
        raise HTTPException(status_code=400, detail="Please select the serial title.")
    with db() as conn:
        srno = int(scalar(conn, "SELECT ISNULL(MAX(s_s_srno),0) FROM s_schedule", default=0) or 0) + 1
        execute(
            conn,
            "INSERT INTO s_schedule (s_s_srno, s_s_recid, s_s_vol, s_s_iss, s_s_pub_dt, "
            "s_s_exp_dt, s_s_status, s_s_rcpt_dt, s_s_remark, s_s_priceperissue) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                srno, rec_id, str(payload.get("volume") or ""), str(payload.get("issue") or ""),
                _as_date(payload.get("publishedDate")), _as_date(payload.get("expectedDate")),
                str(payload.get("status") or "Expected"), _as_date(payload.get("receivedDate")),
                str(payload.get("remark") or ""),
                payload.get("price") if payload.get("price") not in (None, "") else None,
            ),
        )
        conn.commit()
    return {"srNo": srno, "message": "Issue added to the check-in schedule."}


@router.put("/checkin/{srno}")
def update_checkin(srno: int, payload: dict = Body(...), user: dict = Depends(current_user)):
    mapping = {
        "status": "s_s_status",
        "receivedDate": "s_s_rcpt_dt",
        "expectedDate": "s_s_exp_dt",
        "remark": "s_s_remark",
        "volume": "s_s_vol",
        "issue": "s_s_iss",
        "price": "s_s_priceperissue",
    }
    columns, values = _values(payload, mapping, {"s_s_rcpt_dt", "s_s_exp_dt"})
    if not columns:
        return {"message": "Nothing to update."}
    with db() as conn:
        execute(
            conn,
            f"UPDATE s_schedule SET {', '.join(f'{column}=?' for column in columns)} WHERE s_s_srno=?",
            values + [srno],
        )
        conn.commit()
    return {"message": "Check-in record updated."}


@router.delete("/checkin/{srno}")
def delete_checkin(srno: int, user: dict = Depends(current_user)):
    with db() as conn:
        execute(conn, "DELETE FROM s_schedule WHERE s_s_srno=?", (srno,))
        conn.commit()
    return {"message": f"Check-in issue {srno} deleted."}


@router.get("/bindings")
def bindings(q: str = "", user: dict = Depends(current_user)):
    where = ""
    params: list = []
    if q.strip():
        where = "WHERE b.s_b_no LIKE ? OR b.s_b_order_no LIKE ? OR b.s_b_access_no LIKE ?"
        params = [f"%{q}%"] * 3
    with db() as conn:
        rows = fetchall(
            conn,
            f"SELECT b.*, d.a_s_name AS binder FROM s_binding b "
            f"LEFT JOIN s_supplier_detail d ON d.a_s_cd=b.s_b_binder_cd {where} "
            "ORDER BY b.s_b_send_dt DESC, b.s_b_sr_no DESC",
            params,
        )
    return {"items": rows}


@router.post("/bindings")
def create_binding(payload: dict = Body(...), user: dict = Depends(current_user)):
    if not str(payload.get("bindingNo") or "").strip():
        raise HTTPException(status_code=400, detail="Please enter the binding number.")
    with db() as conn:
        srno = int(scalar(conn, "SELECT ISNULL(MAX(s_b_sr_no),0) FROM s_binding", default=0) or 0) + 1
        columns, values = _values(payload, BINDING_EDIT, BINDING_DATES)
        defaults = {
            "s_b_sr_no": srno,
            "s_b_no": str(payload.get("bindingNo") or "").strip(),
        }
        for column, value in defaults.items():
            if column not in columns:
                columns.append(column)
                values.append(value)
        execute(
            conn,
            f"INSERT INTO s_binding ({', '.join(columns)}) VALUES ({', '.join('?' for _ in columns)})",
            values,
        )
        conn.commit()
    return {"bindingNo": payload.get("bindingNo"), "message": "Binding record created."}


@router.put("/bindings/{srno}")
def update_binding(srno: int, payload: dict = Body(...), user: dict = Depends(current_user)):
    columns, values = _values(payload, BINDING_EDIT, BINDING_DATES)
    if not columns:
        return {"message": "Nothing to update."}
    with db() as conn:
        execute(
            conn,
            f"UPDATE s_binding SET {', '.join(f'{column}=?' for column in columns)} WHERE s_b_sr_no=?",
            values + [srno],
        )
        conn.commit()
    return {"message": "Binding record updated."}


@router.delete("/bindings/{srno}")
def delete_binding(srno: int, user: dict = Depends(current_user)):
    with db() as conn:
        execute(conn, "DELETE FROM s_binding WHERE s_b_sr_no=?", (srno,))
        conn.commit()
    return {"message": f"Binding record {srno} deleted."}


@router.get("/billing")
def billing(user: dict = Depends(current_user)):
    with db() as conn:
        invoices = fetchall(conn, "SELECT * FROM s_sub_inv ORDER BY s_inv_dt DESC")
        payments = fetchall(conn, "SELECT * FROM s_sub_payment ORDER BY s_pay_dt DESC")
    return {"invoices": invoices, "payments": payments}


@router.post("/billing/invoices")
def create_billing_invoice(payload: dict = Body(...), user: dict = Depends(current_user)):
    invoice_no = str(payload.get("invoiceNo") or "").strip()
    if not invoice_no:
        raise HTTPException(status_code=400, detail="Please enter the invoice number.")
    with db() as conn:
        invoice_id = int(scalar(conn, "SELECT ISNULL(MAX(s_inv_id),0) FROM s_sub_inv", default=0) or 0) + 1
        net = float(payload.get("netAmount") or 0)
        execute(
            conn,
            "INSERT INTO s_sub_inv (s_inv_id, s_inv_no, s_inv_dt, s_inv_party, s_inv_rcpt_dt, "
            "s_inv_orderno, s_inv_currency, s_inv_conv_rate, s_inv_net, s_inv_net_rs, "
            "s_inv_remark, s_inv_status, s_inv_amount, s_inv_remain) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                invoice_id,
                invoice_no,
                _as_date(payload.get("invoiceDate")) or _dt.datetime.now(),
                str(payload.get("party") or "").strip(),
                _as_date(payload.get("receiptDate")),
                str(payload.get("orderNo") or "").strip(),
                str(payload.get("currency") or "INR").strip(),
                float(payload.get("conversionRate") or 1),
                net,
                net,
                str(payload.get("remark") or "").strip(),
                str(payload.get("status") or "N").strip(),
                net,
                net,
            ),
        )
        conn.commit()
    return {"invoiceId": invoice_id, "message": f"Serial invoice {invoice_no} recorded."}


@router.post("/billing/payments")
def create_billing_payment(payload: dict = Body(...), user: dict = Depends(current_user)):
    invoice_no = str(payload.get("invoiceNo") or "").strip()
    amount = payload.get("amount")
    if not invoice_no:
        raise HTTPException(status_code=400, detail="Please enter the invoice number.")
    if amount in (None, ""):
        raise HTTPException(status_code=400, detail="Please enter the payment amount.")
    with db() as conn:
        pay_no = str(payload.get("paymentNo") or "").strip()
        if not pay_no:
            maximum = int(scalar(conn, "SELECT COUNT(*) FROM s_sub_payment", default=0) or 0) + 1
            pay_no = f"SPAY/{maximum:05d}"
        execute(
            conn,
            "INSERT INTO s_sub_payment (s_pay_no, s_pay_dt, s_pay_invno, s_pay_amt, s_pay_bank, "
            "s_pay_branch, s_pay_mode, s_pay_modeno, s_pay_remark, s_pay_cheque_dt, s_pay_status) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                pay_no,
                _as_date(payload.get("paymentDate")) or _dt.datetime.now(),
                invoice_no,
                float(amount),
                str(payload.get("bank") or "").strip(),
                str(payload.get("branch") or "").strip(),
                str(payload.get("mode") or "Cheque").strip(),
                str(payload.get("modeNo") or "").strip(),
                str(payload.get("remark") or "").strip(),
                _as_date(payload.get("chequeDate")),
                str(payload.get("status") or "N").strip(),
            ),
        )
        execute(
            conn,
            "UPDATE s_sub_inv SET s_inv_remain = CASE "
            "WHEN ISNULL(s_inv_remain,0) > ? THEN ISNULL(s_inv_remain,0) - ? ELSE 0 END "
            "WHERE s_inv_no=?",
            (float(amount), float(amount), invoice_no),
        )
        conn.commit()
    return {"paymentNo": pay_no, "message": f"Serial payment {pay_no} recorded."}


@router.get("/holdings")
def holdings(q: str = "", user: dict = Depends(current_user)):
    where = ""
    params: list = []
    if q.strip():
        where = "WHERE m.s_title LIKE ? OR h.s_recid LIKE ?"
        params = [f"%{q}%", f"%{q}%"]
    with db() as conn:
        rows = fetchall(
            conn,
            "SELECT h.s_recid, h.s_hasdetail, h.s_lackdetail, h.s_remark, "
            "h.s_missing, h.s_available, m.s_title, m.s_issn "
            "FROM s_hist_hold h LEFT JOIN s_mst m ON m.s_recid=h.s_recid "
            f"{where} ORDER BY m.s_title",
            params,
        )
    return {"items": rows}


@router.get("/suppliers")
def suppliers(user: dict = Depends(current_user)):
    def load():
        with db() as conn:
            rows = fetchall(conn, "SELECT a_s_type, a_s_cd, a_s_nm FROM s_supplier ORDER BY a_s_nm")
        return {"items": rows}

    return get_or_set("serials:suppliers", 120.0, load)


@router.get("/frequencies")
def frequencies(user: dict = Depends(current_user)):
    def load():
        with db() as conn:
            rows = fetchall(conn, "SELECT * FROM s_frequency ORDER BY s_f_nm")
        return {"items": rows}

    return get_or_set("serials:frequencies", 120.0, load)


@router.get("/stats")
def stats(user: dict = Depends(current_user)):
    with db() as conn:
        counts = {
            "titles": int(scalar(conn, "SELECT COUNT(*) FROM s_mst", default=0) or 0),
            "subscriptions": int(scalar(conn, "SELECT COUNT(*) FROM s_subscription", default=0) or 0),
            "active": int(scalar(conn, "SELECT COUNT(*) FROM s_subscription WHERE ISNULL(s_cancel,'N') <> 'Y'", default=0) or 0),
            "suppliers": int(scalar(conn, "SELECT COUNT(*) FROM s_supplier", default=0) or 0),
        }
    return counts
