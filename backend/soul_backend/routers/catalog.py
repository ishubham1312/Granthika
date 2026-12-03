"""Catalogue search, bibliographic records and accession register."""
from __future__ import annotations

import datetime as _dt

from fastapi import APIRouter, Body, Depends, HTTPException, Query

from ..cache import get_or_set
from ..database import db, execute, fetchall, fetchone, scalar
from ..security import current_user

router = APIRouter(prefix="/api/catalog", tags=["catalog"])

TITLE_SQL = (
    "(SELECT TOP 1 b.FValue FROM Biblidetails b "
    " WHERE b.RecID = l.RecID AND b.Tag = '245' AND b.SbFld = 'a')"
)
AUTHOR_SQL = (
    "(SELECT TOP 1 b.FValue FROM Biblidetails b "
    " WHERE b.RecID = l.RecID AND b.Tag IN ('100','110','111','130') "
    " AND b.SbFld = 'a' ORDER BY b.Tag)"
)
ISBN_SQL = (
    "(SELECT TOP 1 b.FValue FROM Biblidetails b "
    " WHERE b.RecID = l.RecID AND b.Tag = '020' AND b.SbFld = 'a')"
)
PUBLISHER_SQL = (
    "(SELECT TOP 1 b.FValue FROM Biblidetails b "
    " WHERE b.RecID = l.RecID AND b.Tag = '260' AND b.SbFld IN ('b','a') "
    " ORDER BY b.SbFld)"
)


def like(value: str, prefix: bool = False) -> str:
    cleaned = value.strip().replace("[", "[[]").replace("%", "[%]").replace("_", "[_]")
    return f"{cleaned}%" if prefix else f"%{cleaned}%"


def _record_rows(conn, rec_ids: list[int], material: str | None = None) -> list[dict]:
    if not rec_ids:
        return []
    placeholders = ",".join("?" for _ in rec_ids)
    material_clause = "AND l.Material = ?" if material else ""
    params = list(rec_ids) + ([material] if material else [])
    rows = fetchall(
        conn,
        f"""
        SELECT l.RecID,
               MAX(t.title) AS title,
               MAX(t.author) AS author,
               MAX(t.publisher) AS publisher,
               MAX(t.isbn) AS isbn,
               COUNT(*) AS copies,
               SUM(CASE WHEN l.Status IN ('AV','AR') THEN 1 ELSE 0 END) AS available,
               MIN(l.Material) AS material
        FROM Location l
        OUTER APPLY (
            SELECT
                (SELECT TOP 1 b.FValue FROM Biblidetails b
                  WHERE b.RecID = l.RecID AND b.Tag = '245' AND b.SbFld = 'a') AS title,
                (SELECT TOP 1 b.FValue FROM Biblidetails b
                  WHERE b.RecID = l.RecID AND b.Tag IN ('100','110','111','130')
                    AND b.SbFld = 'a' ORDER BY b.Tag) AS author,
                (SELECT TOP 1 b.FValue FROM Biblidetails b
                  WHERE b.RecID = l.RecID AND b.Tag = '260' AND b.SbFld IN ('b','a')
                  ORDER BY b.SbFld) AS publisher,
                (SELECT TOP 1 b.FValue FROM Biblidetails b
                  WHERE b.RecID = l.RecID AND b.Tag = '020' AND b.SbFld = 'a') AS isbn
        ) t
        WHERE l.RecID IN ({placeholders}) {material_clause}
        GROUP BY l.RecID
        ORDER BY l.RecID
        """,
        params,
    )
    return rows


@router.get("/search")
def search(
    q: str = "",
    field: str = "title",
    limit: int = Query(50, ge=1, le=200),
    material: str = "",
    exact: bool = False,
    user: dict = Depends(current_user),
):
    q = q.strip()
    field = (field or "title").lower()
    if not q:
        return {"items": [], "count": 0}

    with db() as conn:
        material_clause = "AND l.Material = ?" if material.strip() else ""
        if field in ("accession", "acc_no", "accno"):
            rows = fetchall(
                conn,
                f"""
                SELECT TOP ({limit}) l.p852 AS acc_no, l.RecID, l.b852, l.a852, l.c852,
                       l.k852, l.m852, l.f852, l.Status, l.Material,
                       s.status_dscr AS status_dscr,
                       {TITLE_SQL} AS title, {AUTHOR_SQL} AS author
                FROM Location l
                LEFT JOIN m_bkstatus s ON s.bk_issue_stat = l.Status
                WHERE l.p852 {"=" if exact else "LIKE"} ? {material_clause}
                ORDER BY l.p852
                """,
                ([q] if exact else [like(q, prefix=True)]) + ([material] if material.strip() else []),
            )
            return {"items": rows, "count": len(rows), "field": "accession"}

        if field in ("isbn", "issn"):
            material_value = material.strip()
            material_join = ""
            params: list = []
            if material_value:
                material_join = " JOIN Location l ON l.RecID = b.RecID AND l.Material = ? "
                params.append(material_value)
            params.append(q if exact else like(q))
            rows = fetchall(
                conn,
                "SELECT DISTINCT TOP (?) b.RecID FROM Biblidetails b "
                f"{material_join}"
                "WHERE b.Tag IN ('020','022') AND b.SbFld = 'a' "
                f"AND b.FValue {'=' if exact else 'LIKE'} ?",
                tuple([limit] + params),
            )
            items = _record_rows(
                conn, [int(r["RecID"]) for r in rows], material_value or None
            )
            return {"items": items, "count": len(items), "field": field}

        if field in ("author", "authors"):
            tag_filter = "'100','110','111','130'"
        elif field in ("subject",):
            tag_filter = "'650','651','653'"
        elif field in ("publisher",):
            tag_filter = "'260','264'"
        else:
            tag_filter = "'245'"

        material_value = material.strip()
        material_clause = ""
        id_params: list = [q if exact else like(q)]
        if material_value:
            # Filter inside the id query so matches from other materials do not
            # consume the TOP window and hide valid results.
            material_clause = (
                " AND EXISTS (SELECT 1 FROM Location l "
                "WHERE l.RecID = b.RecID AND l.Material = ?)"
            )
            id_params.append(material_value)
        ids = fetchall(
            conn,
            f"SELECT DISTINCT TOP ({int(limit) * 4}) b.RecID FROM Biblidetails b "
            f"WHERE b.Tag IN ({tag_filter}) AND b.SbFld = 'a' "
            f"AND b.FValue {'=' if exact else 'LIKE'} ? "
            f"{material_clause} "
            "ORDER BY b.RecID",
            tuple(id_params),
        )
        rec_ids = [int(r["RecID"]) for r in ids][: limit * 4]
        items = _record_rows(conn, rec_ids, material_value or None)
        items = [r for r in items if r.get("title") or r.get("author")][:limit]
    return {"items": items, "count": len(items), "field": field}


def _record_payload(conn, rec_id: int) -> dict | None:
    """Load one bibliographic record, its copies and current issues."""
    fields = fetchall(
        conn,
        "SELECT TagSrNo, Tag, Ind, SbFldSrNo, SbFld, FValue FROM Biblidetails "
        "WHERE RecID = ? ORDER BY TagSrNo, SbFldSrNo, ISNULL(SbFld,'')",
        (rec_id,),
    )
    if not fields:
        return None
    copies = fetchall(
        conn,
        """
        SELECT l.p852 AS acc_no, l.RecID, l.Ind, l.t852, l.b852, l.a852, l.c852, l.k852,
               l.m852, l.f852, l.Status, l.Material, l.Price, l.Currency, l.DateofAcq,
               l.Supplier, l.InvoiceNo, l.InvoiceDate, l.Budget, l.Department,
               l.IssueRestricted, l.DeptAccn, l.UserName, l.LastOperatedDT,
               s.status_dscr AS status_dscr, lm.Description AS media
        FROM Location l
        LEFT JOIN m_bkstatus s ON s.bk_issue_stat = l.Status
        LEFT JOIN LibMaterials lm ON lm.Code = l.Material
        WHERE l.RecID = ?
        ORDER BY l.t852, l.p852
        """,
        (rec_id,),
    )
    issues = {
        r["acc_no"]: r
        for r in fetchall(
            conn,
            "SELECT i.acc_no, i.mem_cd, i.iss_dt, i.due_dt, "
            "m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member "
            "FROM t_issue i JOIN m_member m ON m.mem_cd = i.mem_cd "
            "WHERE i.acc_no IN (SELECT p852 FROM Location WHERE RecID = ?)",
            (rec_id,),
        )
    }

    grouped: dict[str, list[dict]] = {}
    for f in fields:
        grouped.setdefault(str(f["Tag"]), []).append(f)

    def first(tag: str, sub: str | None = None) -> str:
        for f in grouped.get(tag, []):
            if sub is None or f.get("SbFld") == sub:
                return str(f.get("FValue") or "").strip()
        return ""

    for copy in copies:
        copy["issuedTo"] = issues.get(copy["acc_no"])

    return {
        "recId": rec_id,
        "title": first("245", "a"),
        "subtitle": first("245", "b"),
        "statement": first("245", "c"),
        "author": first("100", "a") or first("110", "a") or first("111", "a"),
        "edition": first("250", "a"),
        "publisher": first("260", "b"),
        "place": first("260", "a"),
        "year": first("260", "c"),
        "isbn": first("020", "a"),
        "issn": first("022", "a"),
        "callNo": (copies[0].get("k852") if copies else "") or "",
        "fields": fields,
        "grouped": grouped,
        "copies": copies,
    }


@router.get("/record/{rec_id}")
def record(rec_id: int, user: dict = Depends(current_user)):
    with db() as conn:
        payload = _record_payload(conn, rec_id)
    if payload is None:
        raise HTTPException(status_code=404, detail="Record does not exist.")
    return payload


@router.get("/lookup/{reference}")
def lookup(reference: str, user: dict = Depends(current_user)):
    """Resolve a RecID or accession number and return the full record once.

    The bibliographic editor previously needed up to three sequential calls
    (record -> accession -> record) to open a copy.  This endpoint resolves the
    reference and loads the record on a single database connection.
    """
    ref = reference.strip()
    if not ref:
        raise HTTPException(status_code=404, detail="Please enter a record ID or accession number.")
    with db() as conn:
        rec_id: int | None = None
        accession_no = ""
        if ref.isdigit():
            candidate = int(ref)
            if scalar(
                conn,
                "SELECT COUNT(*) FROM Biblidetails WHERE RecID = ?",
                (candidate,),
                default=0,
            ):
                rec_id = candidate
        if rec_id is None:
            row = fetchone(
                conn,
                "SELECT TOP 1 RecID, p852 FROM Location WHERE p852 = ?",
                (ref,),
            )
            if row:
                rec_id = int(row["RecID"])
                accession_no = str(row.get("p852") or ref).strip()
        if rec_id is None:
            raise HTTPException(
                status_code=404,
                detail=f"No bibliographic record or accession number was found for {ref}.",
            )
        payload = _record_payload(conn, rec_id)
    if payload is None:
        raise HTTPException(status_code=404, detail="Record does not exist.")
    payload["accessionNo"] = accession_no
    return payload


@router.get("/accession/{acc_no}")
def accession(acc_no: str, user: dict = Depends(current_user)):
    with db() as conn:
        row = fetchone(
            conn,
            f"""
            SELECT l.*, s.status_dscr AS status_dscr, lm.Description AS media,
                   {TITLE_SQL} AS title, {AUTHOR_SQL} AS author,
                   {PUBLISHER_SQL} AS publisher, {ISBN_SQL} AS isbn
            FROM Location l
            LEFT JOIN m_bkstatus s ON s.bk_issue_stat = l.Status
            LEFT JOIN LibMaterials lm ON lm.Code = l.Material
            WHERE l.p852 = ?
            """,
            (acc_no.strip(),),
        )
        if not row:
            raise HTTPException(status_code=404, detail=f"Accession number ({acc_no}) does not exist.")
        issue = fetchone(
            conn,
            "SELECT i.*, m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, "
            "m.mem_id, c.ctgry_desc FROM t_issue i "
            "JOIN m_member m ON m.mem_cd = i.mem_cd "
            "LEFT JOIN m_ctgry c ON c.ctgry_cd = m.mem_ctgry "
            "WHERE i.acc_no = ?",
            (acc_no.strip(),),
        )
        history = fetchall(
            conn,
            "SELECT TOP 20 r.*, m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member "
            "FROM t_receive r LEFT JOIN m_member m ON m.mem_cd = r.mem_cd "
            "WHERE r.accn_no = ? ORDER BY r.recv_dt DESC",
            (acc_no.strip(),),
        )
        row["issue"] = issue
        row["history"] = history
    return row


@router.get("/accession-register")
def accession_register(
    from_date: str | None = None,
    to_date: str | None = None,
    q: str = "",
    page: int = Query(1, ge=1),
    size: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    where = []
    params: list = []
    if q.strip():
        where.append("(l.p852 LIKE ? OR " + TITLE_SQL + " LIKE ?)")
        params.extend([like(q, prefix=True), like(q)])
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
            SELECT l.p852 AS acc_no, l.RecID, l.b852, l.k852, l.m852, l.Status,
                   l.DateofAcq, l.Price, l.Material, s.status_dscr,
                   {TITLE_SQL} AS title, {AUTHOR_SQL} AS author
            FROM Location l
            LEFT JOIN m_bkstatus s ON s.bk_issue_stat = l.Status
            {clause}
            ORDER BY l.p852
            OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
            """,
            params + [offset, size],
        )
    return {"items": rows, "total": total, "page": page, "size": size}


def _load_masters() -> dict:
    with db() as conn:
        materials = fetchall(conn, "SELECT Code, Description FROM LibMaterials ORDER BY Description")
        statuses = fetchall(conn, "SELECT bk_issue_stat, status_dscr FROM m_bkstatus ORDER BY status_dscr")
        collections = fetchall(conn, "SELECT * FROM accession_ctype ORDER BY collection_type") if scalar(
            conn, "SELECT COUNT(*) FROM sys.tables WHERE name = 'accession_ctype'", default=0
        ) else []
        leaders = fetchall(
            conn,
            "SELECT ID, TName, TValue, ISNULL(IsDefault,'') AS IsDefault "
            "FROM TPLLDR ORDER BY ID",
        )
        fixed_fields = fetchall(
            conn,
            "SELECT ID, ISNULL(TPOFMTRL,'') AS TPOFMTRL, TName, TValue, "
            "ISNULL(IsDefault,'') AS IsDefault FROM TPLFXFLD008 ORDER BY ID",
        )
        languages = fetchall(
            conn, "SELECT Code, BibLanguage FROM LanguageMaster ORDER BY BibLanguage"
        )
        countries = fetchall(conn, "SELECT Code, Country FROM CountryMaster ORDER BY Country")
        departments = fetchall(
            conn,
            "SELECT Fclty_dept_cd, Fclty_dept_dscr FROM m_fcltydept "
            "ORDER BY Fclty_dept_dscr",
        )
        suppliers = fetchall(
            conn,
            "SELECT a_s_cd, a_s_name FROM a_supplier_detail ORDER BY a_s_name",
        )
        budgets = fetchall(
            conn,
            "SELECT budget_code, short_desc FROM b_heads ORDER BY short_desc",
        )
        currencies = fetchall(
            conn, "SELECT a_c_cd, a_c_nm FROM a_currency ORDER BY a_c_nm"
        )
        coded_locations = fetchall(
            conn, "SELECT lib_cd, lib_nm FROM ill_libmst ORDER BY lib_nm"
        )
        last_accession = scalar(
            conn,
            "SELECT TOP 1 p852 FROM Location ORDER BY RecID DESC",
            default="",
        )
    return {
        "materials": materials,
        "statuses": statuses,
        "collections": collections,
        "leaders": leaders,
        "fixedFields": fixed_fields,
        "languages": languages,
        "countries": countries,
        "departments": departments,
        "suppliers": suppliers,
        "budgets": budgets,
        "currencies": currencies,
        "codedLocations": coded_locations,
        "lastAccession": last_accession,
    }


@router.get("/masters")
def masters(user: dict = Depends(current_user)):
    # Dropdown/reference data is stable for the duration of a cataloguing
    # session.  Writes clear this cache immediately, and the short TTL keeps
    # changes made by another SOUL client from lingering.
    return get_or_set("catalog:masters", 120.0, _load_masters)


# --------------------------------------------------------------------------
# Bibliographic editor
# --------------------------------------------------------------------------

def _next_rec_id(conn) -> int:
    return int(scalar(conn, "SELECT ISNULL(MAX(RecID),0) FROM Biblidetails", default=0) or 0) + 1


def _as_date(value):
    if value in (None, ""):
        return None
    if isinstance(value, (_dt.date, _dt.datetime)):
        return value
    text = str(value).strip()
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%Y/%m/%d"):
        try:
            return _dt.datetime.strptime(text[:10], fmt)
        except ValueError:
            continue
    return None


def _save_fields(conn, rec_id: int, fields: list[dict]) -> None:
    for field in fields or []:
        tag = str(field.get("tag") or "").strip()
        if not tag:
            continue
        sub = str(field.get("subfield") or "").strip()[:1]
        value = field.get("value")
        ind = field.get("ind")
        existing = fetchone(
            conn,
            "SELECT TagSrNo, SbFldSrNo FROM Biblidetails WHERE RecID=? AND Tag=? "
            "AND ISNULL(SbFld,'')=? ORDER BY TagSrNo, SbFldSrNo",
            (rec_id, tag, sub),
        )
        if field.get("delete"):
            if existing:
                execute(
                    conn,
                    "DELETE FROM Biblidetails WHERE RecID=? AND Tag=? AND ISNULL(SbFld,'')=?",
                    (rec_id, tag, sub),
                )
            continue
        if value is None:
            continue
        text = str(value).strip()
        if existing:
            execute(
                conn,
                "UPDATE Biblidetails SET FValue=?, Ind=COALESCE(?, Ind) "
                "WHERE RecID=? AND Tag=? AND ISNULL(SbFld,'')=? AND TagSrNo=? AND SbFldSrNo=?",
                (
                    text,
                    str(ind) if ind is not None else None,
                    rec_id,
                    tag,
                    sub,
                    existing["TagSrNo"],
                    existing["SbFldSrNo"],
                ),
            )
        elif text:
            tag_sr = int(
                scalar(
                    conn,
                    "SELECT ISNULL(MAX(TagSrNo),0) FROM Biblidetails WHERE RecID=?",
                    (rec_id,),
                    default=0,
                )
                or 0
            ) + 1
            sub_sr = int(
                scalar(
                    conn,
                    "SELECT ISNULL(MAX(SbFldSrNo),0) FROM Biblidetails WHERE RecID=? AND Tag=?",
                    (rec_id, tag),
                    default=0,
                )
                or 0
            ) + 1
            execute(
                conn,
                "INSERT INTO Biblidetails (RecID, TagSrNo, Tag, Ind, SbFldSrNo, SbFld, FValue) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                (rec_id, tag_sr, tag, str(ind or ""), sub_sr, sub, text),
            )


COPY_FIELDS = {
    "status": "Status",
    "material": "Material",
    "copyNo": "t852",
    "collection": "b852",
    "location": "a852",
    "shelving": "c852",
    "codedLocation": "f852",
    "callNo": "k852",
    "bookNo": "m852",
    "price": "Price",
    "dateAcquired": "DateofAcq",
    "supplier": "Supplier",
    "invoiceNo": "InvoiceNo",
    "invoiceDate": "InvoiceDate",
    "budget": "Budget",
    "department": "Department",
    "issueRestricted": "IssueRestricted",
    "currency": "Currency",
    "deptAccn": "DeptAccn",
}

DATE_COPY_FIELDS = {"DateofAcq", "InvoiceDate"}


def _save_copy(conn, rec_id: int, copy: dict, acc_no: str | None = None) -> str:
    number = str(acc_no or copy.get("accNo") or copy.get("p852") or "").strip()
    if not number:
        raise HTTPException(status_code=400, detail="Please enter the accession number.")
    existing = fetchone(conn, "SELECT p852 FROM Location WHERE p852=?", (number,))
    values = []
    sets = []
    if "ind1" in copy or "ind2" in copy:
        indicator = f"{str(copy.get('ind1') or ' ')[:1]}{str(copy.get('ind2') or ' ')[:1]}"
        sets.append("Ind=?")
        values.append(indicator)
    for key, column in COPY_FIELDS.items():
        if key not in copy:
            continue
        value = copy.get(key)
        if column in DATE_COPY_FIELDS:
            value = _as_date(value)
        elif isinstance(value, str):
            value = value.strip()
        sets.append(f"{column}=?")
        values.append(value)
    if existing:
        if sets:
            execute(conn, f"UPDATE Location SET {', '.join(sets)} WHERE p852=?", values + [number])
    else:
        t852 = int(copy.get("copyNo") or 0) or (
            int(scalar(conn, "SELECT ISNULL(MAX(t852),0) FROM Location", default=0) or 0) + 1
        )
        columns = ["RecID", "Ind", "t852", "p852", "Status", "Material"]
        if "ind1" in copy or "ind2" in copy:
            indicator = f"{str(copy.get('ind1') or ' ')[:1]}{str(copy.get('ind2') or ' ')[:1]}"
        else:
            indicator = ""
        params = [rec_id, indicator, t852, number, copy.get("status") or "AV", copy.get("material") or "010"]
        for key, column in COPY_FIELDS.items():
            if key not in copy or column in ("Status", "Material", "t852"):
                continue
            value = copy.get(key)
            if column in DATE_COPY_FIELDS:
                value = _as_date(value)
            elif isinstance(value, str):
                value = value.strip()
            columns.append(column)
            params.append(value)
        execute(
            conn,
            f"INSERT INTO Location ({', '.join(columns)}) VALUES ({', '.join('?' for _ in columns)})",
            params,
        )
    return number


@router.get("/data-operation/templates")
def data_operation_templates(
    kind: str = "bibli",
    user: dict = Depends(current_user),
):
    scope = "authority" if kind.strip().lower() == "authority" else "bibli"
    table = "AuthorityTemplateMain" if scope == "authority" else "BibliTemplateMain"

    def load():
        with db() as conn:
            rows = fetchall(
                conn,
                f"SELECT TemplateID, TemplateName, IsDefault, Remark FROM [{table}] ORDER BY TemplateName",
            )
        return {"items": rows}

    return get_or_set(f"catalog:dataop:templates:{scope}", 60.0, load)


@router.get("/data-operation/templates/{kind}/{template_id}")
def data_operation_template_fields(
    kind: str,
    template_id: str,
    user: dict = Depends(current_user),
):
    scope = "authority" if kind.strip().lower() == "authority" else "bibli"
    table = "AuthorityTemplate" if scope == "authority" else "BibliTemplate"

    def load():
        with db() as conn:
            rows = fetchall(
                conn,
                f"SELECT SRNo, Tag, Subfield, Description FROM [{table}] "
                "WHERE TemplateID = ? ORDER BY SRNo",
                (template_id,),
            )
        return {"items": rows}

    return get_or_set(f"catalog:dataop:fields:{scope}:{template_id}", 300.0, load)


@router.get("/next-id")
def next_id(user: dict = Depends(current_user)):
    with db() as conn:
        return {"recId": _next_rec_id(conn)}


@router.get("/nav")
def navigate(
    rec_id: int = 0,
    direction: str = "next",
    user: dict = Depends(current_user),
):
    with db() as conn:
        if direction == "first":
            value = scalar(conn, "SELECT MIN(RecID) FROM Biblidetails", default=None)
        elif direction == "last":
            value = scalar(conn, "SELECT MAX(RecID) FROM Biblidetails", default=None)
        elif direction == "prev":
            value = scalar(
                conn,
                "SELECT MAX(RecID) FROM Biblidetails WHERE RecID < ?",
                (rec_id,),
                None,
            )
        else:
            value = scalar(
                conn,
                "SELECT MIN(RecID) FROM Biblidetails WHERE RecID > ?",
                (rec_id,),
                None,
            )
    return {"recId": int(value) if value is not None else None}


@router.get("/in-process")
def in_process(
    title: str = "",
    acc_no: str = "",
    from_date: str | None = None,
    to_date: str | None = None,
    limit: int = Query(250, ge=1, le=500),
    user: dict = Depends(current_user),
):
    where = []
    params: list = []
    if title.strip():
        where.append(TITLE_SQL + " LIKE ?")
        params.append(like(title))
    if acc_no.strip():
        where.append("l.p852 LIKE ?")
        params.append(like(acc_no, prefix=True))
    if from_date:
        where.append("l.DateofAcq >= ?")
        params.append(from_date)
    if to_date:
        where.append("l.DateofAcq <= ?")
        params.append(to_date)
    clause = ("WHERE " + " AND ".join(where)) if where else ""
    with db() as conn:
        rows = fetchall(
            conn,
            f"""
            SELECT TOP ({int(limit)}) l.RecID, l.p852 AS acc_no, l.DateofAcq,
                   l.Status, l.Material, s.status_dscr,
                   {TITLE_SQL} AS title, {AUTHOR_SQL} AS author
            FROM Location l
            LEFT JOIN m_bkstatus s ON s.bk_issue_stat = l.Status
            {clause}
            ORDER BY l.DateofAcq DESC, l.p852 DESC
            """,
            params,
        )
    grouped: dict[int, dict] = {}
    for row in rows:
        rec_id = int(row["RecID"])
        item = grouped.get(rec_id)
        if not item:
            item = {
                "RecID": rec_id,
                "title": row.get("title"),
                "author": row.get("author"),
                "acc_no": row.get("acc_no"),
                "accNos": [],
                "copies": 0,
                "DateofAcq": row.get("DateofAcq"),
                "status_dscr": row.get("status_dscr"),
            }
            grouped[rec_id] = item
        item["copies"] += 1
        if len(item["accNos"]) < 8:
            item["accNos"].append(row.get("acc_no"))
        if row.get("DateofAcq") and (not item.get("DateofAcq") or str(row["DateofAcq"]) > str(item["DateofAcq"])):
            item["DateofAcq"] = row.get("DateofAcq")
    items = list(grouped.values())
    return {"items": items, "count": len(items)}


@router.post("/record")
def create_record(payload: dict = Body(...), user: dict = Depends(current_user)):
    fields = payload.get("fields") or []
    if not any(str(f.get("tag") or "") == "245" and str(f.get("value") or "").strip() for f in fields):
        raise HTTPException(status_code=400, detail="Please enter the title (MARC 245 $a).")
    with db() as conn:
        rec_id = _next_rec_id(conn)
        _save_fields(conn, rec_id, fields)
        if payload.get("copy"):
            _save_copy(conn, rec_id, payload["copy"])
        conn.commit()
    return record(rec_id, user)


@router.put("/record/{rec_id}")
def update_record(rec_id: int, payload: dict = Body(...), user: dict = Depends(current_user)):
    with db() as conn:
        exists = scalar(conn, "SELECT COUNT(*) FROM Biblidetails WHERE RecID=?", (rec_id,), 0)
        if not exists:
            raise HTTPException(status_code=404, detail="Record does not exist.")
        _save_fields(conn, rec_id, payload.get("fields") or [])
        if payload.get("copy"):
            _save_copy(conn, rec_id, payload["copy"], payload.get("accNo"))
        conn.commit()
    return record(rec_id, user)


@router.delete("/record/{rec_id}")
def delete_record(rec_id: int, user: dict = Depends(current_user)):
    with db() as conn:
        copies = int(scalar(conn, "SELECT COUNT(*) FROM Location WHERE RecID=?", (rec_id,), 0) or 0)
        if copies:
            raise HTTPException(
                status_code=409,
                detail="This title still has accession copies. Delete the copies first.",
            )
        execute(conn, "DELETE FROM Biblidetails WHERE RecID=?", (rec_id,))
        conn.commit()
    return {"message": f"Bibliographic record {rec_id} deleted."}


@router.post("/accession")
def create_accession(payload: dict = Body(...), user: dict = Depends(current_user)):
    try:
        rec_id = int(payload.get("recId") or 0)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Please select a bibliographic record.")
    if not rec_id:
        raise HTTPException(status_code=400, detail="Please select a bibliographic record.")
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM Biblidetails WHERE RecID=?", (rec_id,), 0):
            raise HTTPException(status_code=404, detail="Bibliographic record does not exist.")
        number = _save_copy(conn, rec_id, payload)
        conn.commit()
    return accession(number, user)


@router.put("/accession/{acc_no}")
def update_accession(acc_no: str, payload: dict = Body(...), user: dict = Depends(current_user)):
    acc_no = acc_no.strip()
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM Location WHERE p852=?", (acc_no,), 0):
            raise HTTPException(status_code=404, detail="Accession number does not exist.")
        _save_copy(conn, 0, payload, acc_no)
        conn.commit()
    return accession(acc_no, user)


@router.delete("/accession/{acc_no}")
def delete_accession(acc_no: str, user: dict = Depends(current_user)):
    acc_no = acc_no.strip()
    with db() as conn:
        if scalar(conn, "SELECT COUNT(*) FROM t_issue WHERE acc_no=?", (acc_no,), 0):
            raise HTTPException(status_code=409, detail="This copy is issued and cannot be deleted.")
        execute(conn, "DELETE FROM Location WHERE p852=?", (acc_no,))
        conn.commit()
    return {"message": f"Accession copy {acc_no} deleted."}


@router.post("/bulk-replace")
def bulk_replace(payload: dict = Body(...), user: dict = Depends(current_user)):
    tag = str(payload.get("tag") or "").strip()
    sub = str(payload.get("subfield") or "").strip()[:1]
    find = str(payload.get("find") or "")
    replace = str(payload.get("replace") or "")
    if not tag or not find:
        raise HTTPException(status_code=400, detail="Please enter the MARC tag and the text to find.")
    if not payload.get("confirm"):
        raise HTTPException(status_code=400, detail="Please confirm the global replacement.")
    with db() as conn:
        affected = execute(
            conn,
            "UPDATE Biblidetails SET FValue=REPLACE(FValue, ?, ?) "
            "WHERE Tag=? AND SbFld=? AND FValue LIKE ?",
            (find, replace, tag, sub, f"%{find}%"),
        )
        conn.commit()
    return {"message": f"{affected} MARC field(s) updated.", "affected": affected}


@router.get("/export")
def export_records(
    q: str = "",
    field: str = "title",
    limit: int = Query(100, ge=1, le=500),
    user: dict = Depends(current_user),
):
    result = search(q=q, field=field, limit=limit, user=user)
    ids = [int(item["RecID"]) for item in result.get("items", [])]
    if not ids:
        return {"items": []}
    with db() as conn:
        placeholders = ",".join("?" for _ in ids)
        fields = fetchall(
            conn,
            f"SELECT RecID, Tag, Ind, SbFld, FValue FROM Biblidetails "
            f"WHERE RecID IN ({placeholders}) ORDER BY RecID, TagSrNo, SbFldSrNo",
            ids,
        )
    grouped: dict[int, list] = {}
    for row in fields:
        grouped.setdefault(int(row["RecID"]), []).append(row)
    return {
        "items": [
            {"RecID": rec_id, "fields": grouped.get(rec_id, [])}
            for rec_id in ids
        ]
    }


@router.post("/import")
def import_records(payload: dict = Body(...), user: dict = Depends(current_user)):
    records = payload.get("records") or []
    if not records:
        raise HTTPException(status_code=400, detail="No records were found in the file.")
    saved = []
    with db() as conn:
        for item in records:
            fields = item.get("fields") or []
            if not fields:
                continue
            rec_id = _next_rec_id(conn)
            _save_fields(conn, rec_id, fields)
            saved.append(rec_id)
        conn.commit()
    return {"message": f"{len(saved)} record(s) imported.", "recIds": saved}
