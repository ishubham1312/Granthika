"""Acquisition: requests, vendors, orders and budget browsing."""
from __future__ import annotations

import datetime as _dt

from fastapi import APIRouter, Body, Depends, HTTPException, Query

from ..database import db, execute, fetchall, fetchone, scalar
from ..security import current_user

router = APIRouter(prefix="/api/acquisition", tags=["acquisition"])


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


REQUEST_EDIT = {
    "date": "a_r_date",
    "department": "a_r_dept_cd",
    "requestedBy": "a_r_nm",
    "status": "a_r_status",
    "title": "a_r_title",
    "author": "a_r_author",
    "publisher": "a_r_pub_cd",
    "budget": "a_r_budget_cd",
    "price": "a_r_price",
    "currency": "a_r_currency_cd",
    "edition": "a_r_edition",
    "year": "a_r_year",
    "isbn": "a_r_isbn",
    "requestCopies": "a_r_request_copy",
    "approvedCopies": "a_r_appr_copy",
    "approvedDate": "a_r_appr_dt",
    "approvedBy": "a_r_appr_by",
    "poNo": "a_r_po_no",
    "poDate": "a_r_po_dt",
    "remark": "a_r_remark",
    "supplier": "a_r_sup_cd",
}
REQUEST_DATES = {"a_r_date", "a_r_appr_dt", "a_r_po_dt", "a_r_rej_dt", "a_r_onappr_dt"}

ORDER_EDIT = {
    "supplier": "a_o_sup_cd",
    "poDate": "a_o_po_dt",
    "expectedDate": "a_o_exp_dt",
    "amount": "a_o_tot_rem",
    "status": "a_o_status",
    "supplierAddress1": "a_o_s_add1",
    "supplierAddress2": "a_o_s_add2",
    "supplierCity": "a_o_s_city",
    "supplierState": "a_o_s_state",
    "supplierCountry": "a_o_s_country",
    "supplierPin": "a_o_s_pin",
    "supplierEmail": "a_o_s_email",
    "poNoText": "a_o_po_no1",
}
ORDER_DATES = {"a_o_po_dt", "a_o_exp_dt", "a_o_last_rem"}

VENDOR_EDIT = {
    "code": "a_s_cd",
    "name": "a_s_name",
    "address1": "a_s_add1",
    "address2": "a_s_add2",
    "city": "a_s_city",
    "state": "a_s_state",
    "country": "a_s_country",
    "pin": "a_s_pin",
    "contactPerson": "a_s_cont_per",
    "email": "a_s_email",
    "phone": "a_s_phone",
    "fax": "a_s_fax",
    "status": "a_s_status",
    "remark": "a_s_remark",
}

BUDGET_EDIT = {
    "budgetHead": "budget_head",
    "year1": "a_b_year1",
    "year2": "a_b_year2",
    "openingBalance": "a_b_op_bal",
    "allotted": "a_b_amt",
    "expended": "a_b_exp_amt",
    "raised": "a_b_poraised_amt",
    "effectiveDate": "a_b_effective_date",
    "remarks": "a_b_remarks",
}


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


REQUEST_FIELDS = """
    r.a_r_no, r.a_r_date, r.a_r_dept_cd, r.a_r_nm, r.a_r_status,
    r.a_r_title, r.a_r_author, r.a_r_pub_cd, r.a_r_budget_cd,
    r.a_r_price, r.a_r_currency_cd, r.a_r_edition, r.a_r_year,
    r.a_r_isbn, r.a_r_request_copy, r.a_r_appr_copy, r.a_r_po_no,
    r.a_r_po_dt, r.a_r_appr_dt, r.a_r_appr_by, r.a_r_remark,
    s.a_status_dscr
"""


@router.get("/requests")
def requests(
    status: str = "",
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    where = []
    params: list = []
    if status.strip():
        where.append("r.a_r_status = ?")
        params.append(status.strip())
    if q.strip():
        where.append(
            "(r.a_r_title LIKE ? OR r.a_r_author LIKE ? OR r.a_r_nm LIKE ? "
            "OR CAST(r.a_r_no AS varchar(20)) LIKE ? OR ISNULL(r.a_r_isbn,'') LIKE ?)"
        )
        params.extend([f"%{q}%"] * 5)
    clause = ("WHERE " + " AND ".join(where)) if where else ""
    offset = (page - 1) * size
    with db() as conn:
        total = int(scalar(conn, f"SELECT COUNT(*) FROM a_request r {clause}", params, 0) or 0)
        rows = fetchall(
            conn,
            f"""
            SELECT {REQUEST_FIELDS}
            FROM a_request r
            LEFT JOIN a_requeststatus s ON s.a_status_code = r.a_r_status
            {clause}
            ORDER BY r.a_r_date DESC, r.a_r_no DESC
            OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
            """,
            params + [offset, size],
        )
        summary = fetchall(
            conn,
            "SELECT r.a_r_status, s.a_status_dscr, COUNT(*) AS total "
            "FROM a_request r LEFT JOIN a_requeststatus s ON s.a_status_code = r.a_r_status "
            "GROUP BY r.a_r_status, s.a_status_dscr ORDER BY r.a_r_status",
        )
    return {"items": rows, "total": total, "page": page, "size": size, "summary": summary}


@router.get("/orders")
def orders(
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(50, ge=1, le=200),
    user: dict = Depends(current_user),
):
    where = []
    params: list = []
    if q.strip():
        where.append("(o.a_o_po_no LIKE ? OR o.a_o_sup_cd LIKE ? OR ISNULL(s.a_s_name,'') LIKE ?)")
        params = [f"%{q}%"] * 3
    clause = ("WHERE " + " AND ".join(where)) if where else ""
    offset = (page - 1) * size
    with db() as conn:
        total = int(
            scalar(
                conn,
                f"SELECT COUNT(*) FROM a_ordermaster o "
                f"LEFT JOIN a_supplier_detail s ON s.a_s_cd = o.a_o_sup_cd {clause}",
                params,
                0,
            )
            or 0
        )
        rows = fetchall(
            conn,
            f"""
            SELECT o.a_o_po_no, o.a_o_sup_cd, o.a_o_po_dt, o.a_o_exp_dt,
                   o.a_o_tot_rem, o.a_o_last_rem, o.a_o_status,
                   s.a_s_name AS supplier,
                   (SELECT COUNT(*) FROM a_order d WHERE d.a_o_po_no = o.a_o_po_no) AS items,
                   (SELECT ISNULL(SUM(d.a_o_ordered_copy),0) FROM a_order d
                     WHERE d.a_o_po_no = o.a_o_po_no) AS orderedCopies,
                   (SELECT ISNULL(SUM(d.a_o_totalreceived_copy),0) FROM a_order d
                     WHERE d.a_o_po_no = o.a_o_po_no) AS receivedCopies
            FROM a_ordermaster o
            LEFT JOIN a_supplier_detail s ON s.a_s_cd = o.a_o_sup_cd
            {clause}
            ORDER BY o.a_o_po_dt DESC
            OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
            """,
            params + [offset, size],
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.get("/vendors")
def vendors(
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    where = []
    params: list = []
    if q.strip():
        where.append("(a_s_name LIKE ? OR a_s_cd LIKE ? OR ISNULL(a_s_city,'') LIKE ?)")
        params = [f"%{q}%"] * 3
    clause = ("WHERE " + " AND ".join(where)) if where else ""
    offset = (page - 1) * size
    with db() as conn:
        total = int(scalar(conn, f"SELECT COUNT(*) FROM a_supplier_detail {clause}", params, 0) or 0)
        rows = fetchall(
            conn,
            f"""
            SELECT a_s_cd, a_s_spl, a_s_status, a_s_name, a_s_add1, a_s_add2,
                   a_s_city, a_s_state, a_s_country, a_s_pin, a_s_cont_per,
                   a_s_email, a_s_phone, a_s_fax, a_s_remark
            FROM a_supplier_detail {clause}
            ORDER BY a_s_name
            OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
            """,
            params + [offset, size],
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.get("/budgets")
def budgets(user: dict = Depends(current_user)):
    with db() as conn:
        rows = fetchall(
            conn,
            "SELECT a_b_budget_code, budget_head, a_b_year1, a_b_year2, a_b_op_bal, "
            "a_b_amt, a_b_exp_amt, a_b_poraised_amt, a_b_effective_date, a_b_remarks "
            "FROM a_budget ORDER BY a_b_year1 DESC, budget_head",
        )
    return {"items": rows}


@router.get("/requests/{request_no}")
def request_detail(request_no: int, user: dict = Depends(current_user)):
    with db() as conn:
        row = fetchone(
            conn,
            f"SELECT {REQUEST_FIELDS} FROM a_request r "
            "LEFT JOIN a_requeststatus s ON s.a_status_code = r.a_r_status "
            "WHERE r.a_r_no = ?",
            (request_no,),
        )
    if not row:
        raise HTTPException(status_code=404, detail="Acquisition request does not exist.")
    return row


@router.post("/requests")
def create_request(payload: dict = Body(...), user: dict = Depends(current_user)):
    if not str(payload.get("title") or "").strip():
        raise HTTPException(status_code=400, detail="Please enter the title.")
    with db() as conn:
        number = int(scalar(conn, "SELECT ISNULL(MAX(a_r_no),0) FROM a_request", default=0) or 0) + 1
        columns, values = _values(payload, REQUEST_EDIT, REQUEST_DATES)
        defaults = {
            "a_r_no": number,
            "a_r_date": _as_date(payload.get("date")) or _dt.datetime.now(),
            "a_r_dept_cd": str(payload.get("department") or " ").strip() or " ",
            "a_r_status": str(payload.get("status") or "N").strip() or "N",
            "a_r_title": str(payload.get("title") or "").strip(),
        }
        for column, value in defaults.items():
            if column not in columns:
                columns.append(column)
                values.append(value)
        execute(
            conn,
            f"INSERT INTO a_request ({', '.join(columns)}) VALUES ({', '.join('?' for _ in columns)})",
            values,
        )
        conn.commit()
    return request_detail(number, user)


@router.put("/requests/{request_no}")
def update_request(request_no: int, payload: dict = Body(...), user: dict = Depends(current_user)):
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM a_request WHERE a_r_no=?", (request_no,), 0):
            raise HTTPException(status_code=404, detail="Acquisition request does not exist.")
        columns, values = _values(payload, REQUEST_EDIT, REQUEST_DATES)
        if columns:
            execute(
                conn,
                f"UPDATE a_request SET {', '.join(f'{column}=?' for column in columns)} WHERE a_r_no=?",
                values + [request_no],
            )
            conn.commit()
    return request_detail(request_no, user)


@router.get("/orders/{po_no}")
def order_detail(po_no: int, user: dict = Depends(current_user)):
    with db() as conn:
        row = fetchone(
            conn,
            "SELECT o.*, s.a_s_name AS supplier FROM a_ordermaster o "
            "LEFT JOIN a_supplier_detail s ON s.a_s_cd = o.a_o_sup_cd WHERE o.a_o_po_no=?",
            (po_no,),
        )
        if not row:
            raise HTTPException(status_code=404, detail="Purchase order does not exist.")
        row["items"] = fetchall(
            conn,
            "SELECT d.a_r_no, d.a_o_price, d.a_o_ordered_copy, d.a_o_totalreceived_copy, "
            "d.a_o_pending_copy, d.a_o_paid_copies, d.a_r_status, r.a_r_title, r.a_r_author "
            "FROM a_order d LEFT JOIN a_request r ON r.a_r_no=d.a_r_no WHERE d.a_o_po_no=?",
            (po_no,),
        )
    return row


@router.post("/orders")
def create_order(payload: dict = Body(...), user: dict = Depends(current_user)):
    if not str(payload.get("supplier") or "").strip():
        raise HTTPException(status_code=400, detail="Please select a vendor.")
    with db() as conn:
        po_no = int(scalar(conn, "SELECT ISNULL(MAX(a_o_po_no),0) FROM a_ordermaster", default=0) or 0) + 1
        columns, values = _values(payload, ORDER_EDIT, ORDER_DATES)
        defaults = {
            "a_o_po_no": po_no,
            "a_o_sup_cd": str(payload.get("supplier") or "").strip(),
            "a_o_po_dt": _as_date(payload.get("poDate")) or _dt.datetime.now(),
            "a_o_status": str(payload.get("status") or "N").strip() or "N",
        }
        for column, value in defaults.items():
            if column not in columns:
                columns.append(column)
                values.append(value)
        execute(
            conn,
            f"INSERT INTO a_ordermaster ({', '.join(columns)}) VALUES ({', '.join('?' for _ in columns)})",
            values,
        )
        for item in payload.get("items") or []:
            request_no = int(item.get("requestNo") or 0)
            price = float(item.get("price") or 0)
            copies = int(item.get("copies") or 1)
            execute(
                conn,
                "INSERT INTO a_order (a_r_no, a_o_po_no, a_o_price, a_o_ordered_copy, "
                "a_o_totalreceived_copy, a_o_pending_copy, a_o_paid_copies, a_r_status) "
                "VALUES (?, ?, ?, ?, 0, ?, 0, ?)",
                (request_no, po_no, price, copies, copies, "O"),
            )
        conn.commit()
    return order_detail(po_no, user)


@router.put("/orders/{po_no}")
def update_order(po_no: int, payload: dict = Body(...), user: dict = Depends(current_user)):
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM a_ordermaster WHERE a_o_po_no=?", (po_no,), 0):
            raise HTTPException(status_code=404, detail="Purchase order does not exist.")
        columns, values = _values(payload, ORDER_EDIT, ORDER_DATES)
        if columns:
            execute(
                conn,
                f"UPDATE a_ordermaster SET {', '.join(f'{column}=?' for column in columns)} WHERE a_o_po_no=?",
                values + [po_no],
            )
        for item in payload.get("items") or []:
            request_no = int(item.get("requestNo") or 0)
            existing = fetchone(
                conn,
                "SELECT COUNT(*) AS total FROM a_order WHERE a_o_po_no=? AND a_r_no=?",
                (po_no, request_no),
            )
            if existing and int(existing["total"]):
                execute(
                    conn,
                    "UPDATE a_order SET a_o_price=?, a_o_ordered_copy=?, a_o_pending_copy=? "
                    "WHERE a_o_po_no=? AND a_r_no=?",
                    (float(item.get("price") or 0), int(item.get("copies") or 1),
                     int(item.get("copies") or 1), po_no, request_no),
                )
            else:
                execute(
                    conn,
                    "INSERT INTO a_order (a_r_no, a_o_po_no, a_o_price, a_o_ordered_copy, "
                    "a_o_totalreceived_copy, a_o_pending_copy, a_o_paid_copies, a_r_status) "
                    "VALUES (?, ?, ?, ?, 0, ?, 0, 'O')",
                    (request_no, po_no, float(item.get("price") or 0),
                     int(item.get("copies") or 1), int(item.get("copies") or 1)),
                )
        conn.commit()
    return order_detail(po_no, user)


@router.post("/vendors")
def create_vendor(payload: dict = Body(...), user: dict = Depends(current_user)):
    code = str(payload.get("code") or "").strip()
    if not code:
        raise HTTPException(status_code=400, detail="Please enter the vendor code.")
    with db() as conn:
        if scalar(conn, "SELECT COUNT(*) FROM a_supplier_detail WHERE a_s_cd=?", (code,), 0):
            raise HTTPException(status_code=409, detail="That vendor code is already in use.")
        columns, values = _values(payload, VENDOR_EDIT, set())
        defaults = {"a_s_cd": code, "a_s_status": str(payload.get("status") or "A").strip() or "A"}
        for column, value in defaults.items():
            if column not in columns:
                columns.append(column)
                values.append(value)
        execute(
            conn,
            f"INSERT INTO a_supplier_detail ({', '.join(columns)}) VALUES ({', '.join('?' for _ in columns)})",
            values,
        )
        conn.commit()
    return vendors(q=code, page=1, size=10, user=user)["items"][0]


@router.put("/vendors/{code}")
def update_vendor(code: str, payload: dict = Body(...), user: dict = Depends(current_user)):
    code = code.strip()
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM a_supplier_detail WHERE a_s_cd=?", (code,), 0):
            raise HTTPException(status_code=404, detail="Vendor does not exist.")
        columns, values = _values(payload, VENDOR_EDIT, set())
        if "code" in columns:
            columns.remove("code")
            values.pop(0)
        if columns:
            execute(
                conn,
                f"UPDATE a_supplier_detail SET {', '.join(f'{column}=?' for column in columns)} WHERE a_s_cd=?",
                values + [code],
            )
            conn.commit()
    rows = vendors(q=code, page=1, size=10, user=user)["items"]
    if not rows:
        raise HTTPException(status_code=404, detail="Vendor does not exist.")
    return rows[0]


@router.post("/budgets")
def create_budget(payload: dict = Body(...), user: dict = Depends(current_user)):
    with db() as conn:
        code = int(scalar(conn, "SELECT ISNULL(MAX(a_b_budget_code),0) FROM a_budget", default=0) or 0) + 1
        now = _dt.datetime.now()
        columns, values = _values(payload, BUDGET_EDIT, {"a_b_effective_date"})
        defaults = {
            "a_b_budget_code": code,
            "a_group_id": int(payload.get("groupId") or 0),
            "a_b_year1": str(payload.get("year1") or now.year).strip(),
            "a_b_year2": str(payload.get("year2") or now.year + 1).strip(),
            "budget_head": str(payload.get("budgetHead") or "General").strip() or "General",
        }
        for column, value in defaults.items():
            if column not in columns:
                columns.append(column)
                values.append(value)
        execute(
            conn,
            f"INSERT INTO a_budget ({', '.join(columns)}) VALUES ({', '.join('?' for _ in columns)})",
            values,
        )
        conn.commit()
    return {"budgetCode": code, "message": f"Budget {code} created."}


@router.put("/budgets/{code}")
def update_budget(code: int, payload: dict = Body(...), user: dict = Depends(current_user)):
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM a_budget WHERE a_b_budget_code=?", (code,), 0):
            raise HTTPException(status_code=404, detail="Budget does not exist.")
        columns, values = _values(payload, BUDGET_EDIT, {"a_b_effective_date"})
        if columns:
            execute(
                conn,
                f"UPDATE a_budget SET {', '.join(f'{column}=?' for column in columns)} WHERE a_b_budget_code=?",
                values + [code],
            )
            conn.commit()
    return {"budgetCode": code, "message": f"Budget {code} updated."}


@router.get("/accessioning")
def accessioning(
    q: str = "",
    from_date: str | None = None,
    to_date: str | None = None,
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    where = []
    params: list = []
    if q.strip():
        where.append("(l.p852 LIKE ? OR " + (
            "(SELECT TOP 1 b.FValue FROM Biblidetails b WHERE b.RecID=l.RecID AND b.Tag='245' AND b.SbFld='a')"
        ) + " LIKE ?)")
        params.extend([f"%{q}%", f"%{q}%"])
    if from_date:
        where.append("l.DateofAcq >= ?")
        params.append(from_date)
    if to_date:
        where.append("l.DateofAcq <= ?")
        params.append(to_date)
    clause = ("WHERE " + " AND ".join(where)) if where else ""
    offset = (page - 1) * size
    with db() as conn:
        total = int(scalar(conn, f"SELECT COUNT(*) FROM Location l {clause}", params, 0) or 0)
        rows = fetchall(
            conn,
            f"""
            SELECT l.p852 AS acc_no, l.RecID, l.k852, l.m852, l.a852, l.b852, l.c852,
                   l.Status, l.Material, l.Price, l.DateofAcq, l.Supplier, l.InvoiceNo,
                   l.InvoiceDate, l.Budget, l.Department,
                   (SELECT TOP 1 b.FValue FROM Biblidetails b
                     WHERE b.RecID=l.RecID AND b.Tag='245' AND b.SbFld='a') AS title
            FROM Location l {clause}
            ORDER BY l.DateofAcq DESC, l.p852 DESC
            OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
            """,
            params + [offset, size],
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.get("/invoices")
def invoices(user: dict = Depends(current_user)):
    with db() as conn:
        rows = fetchall(
            conn,
            "SELECT Supplier, InvoiceNo, InvoiceDate, COUNT(*) AS copies, "
            "SUM(TRY_CAST(Price AS money)) AS amount "
            "FROM Location WHERE ISNULL(InvoiceNo,'') <> '' "
            "GROUP BY Supplier, InvoiceNo, InvoiceDate ORDER BY InvoiceDate DESC",
        )
        payments = fetchall(
            conn,
            "SELECT a_p_pay_id, a_p_ref_no, a_p_amount, a_p_cheque_no, a_p_cheque_dt, "
            "a_p_bank, a_p_branch, a_p_pay_type FROM a_payment ORDER BY a_p_cheque_dt DESC",
        )
    return {"items": rows, "payments": payments}


@router.post("/payments")
def create_payment(payload: dict = Body(...), user: dict = Depends(current_user)):
    amount = payload.get("amount")
    if amount in (None, ""):
        raise HTTPException(status_code=400, detail="Please enter the payment amount.")
    cheque_no = str(payload.get("chequeNo") or "").strip()
    if not cheque_no:
        raise HTTPException(status_code=400, detail="Please enter the cheque / reference number.")
    with db() as conn:
        pay_id = int(scalar(conn, "SELECT ISNULL(MAX(a_p_pay_id),0) FROM a_payment", default=0) or 0) + 1
        execute(
            conn,
            "INSERT INTO a_payment (a_p_pay_id, a_p_ref_no, a_p_amount, a_p_cheque_no, "
            "a_p_cheque_dt, a_p_branch, a_p_pay_type, a_p_bank, a_p_bk_charges) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                pay_id,
                str(payload.get("refNo") or "").strip(),
                float(amount),
                cheque_no,
                _as_date(payload.get("chequeDate")) or _dt.datetime.now(),
                str(payload.get("branch") or "").strip(),
                str(payload.get("payType") or "Cheque").strip(),
                str(payload.get("bank") or "").strip(),
                float(payload.get("bankCharges") or 0),
            ),
        )
        conn.commit()
    return {"payId": pay_id, "message": f"Payment {pay_id} recorded."}


@router.post("/invoices")
def create_invoice(payload: dict = Body(...), user: dict = Depends(current_user)):
    invoice_no = str(payload.get("invoiceNo") or "").strip()
    if not invoice_no:
        raise HTTPException(status_code=400, detail="Please enter the invoice number.")
    try:
        po_no = int(payload.get("poNo") or 0)
    except (TypeError, ValueError):
        po_no = 0
    if not po_no:
        raise HTTPException(status_code=400, detail="Please enter the purchase order number.")
    with db() as conn:
        invoice_id = int(scalar(conn, "SELECT ISNULL(MAX(a_i_id),0) FROM a_invoice", default=0) or 0) + 1
        net = float(payload.get("netAmount") or 0)
        misc = float(payload.get("misc") or 0)
        execute(
            conn,
            "INSERT INTO a_invoice (a_i_id, a_i_no, a_i_ref_no, a_i_dt, a_i_proc_dt, "
            "a_i_netamount, a_i_misc, a_i_total, a_i_po_no, a_i_pay_type, a_i_pay_note, a_i_misc_budget) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                invoice_id,
                invoice_no,
                str(payload.get("refNo") or "").strip(),
                _as_date(payload.get("invoiceDate")) or _dt.datetime.now(),
                _as_date(payload.get("processDate")),
                net,
                misc,
                net + misc,
                po_no,
                str(payload.get("payType") or "").strip(),
                str(payload.get("note") or "").strip(),
                str(payload.get("miscBudget") or "").strip(),
            ),
        )
        conn.commit()
    return {"invoiceId": invoice_id, "message": f"Invoice {invoice_no} recorded."}


@router.get("/stats")
def stats(user: dict = Depends(current_user)):
    with db() as conn:
        counts = {
            "requests": int(scalar(conn, "SELECT COUNT(*) FROM a_request", default=0) or 0),
            "approved": int(scalar(conn, "SELECT COUNT(*) FROM a_request WHERE a_r_status='A'", default=0) or 0),
            "ordered": int(scalar(conn, "SELECT COUNT(*) FROM a_request WHERE a_r_status='D'", default=0) or 0),
            "received": int(scalar(conn, "SELECT COUNT(*) FROM a_request WHERE a_r_status='I'", default=0) or 0),
            "vendors": int(scalar(conn, "SELECT COUNT(*) FROM a_supplier_detail", default=0) or 0),
            "orders": int(scalar(conn, "SELECT COUNT(*) FROM a_ordermaster", default=0) or 0),
        }
    return counts
