"""Administration: users, groups, privileges and library information."""
from __future__ import annotations

import base64
import datetime as _dt

from fastapi import APIRouter, Body, Depends, HTTPException
from pydantic import BaseModel

from ..crypto import encrypt_password, password_matches
from ..database import db, execute, fetchall, fetchone, scalar
from ..security import clear_user_cache, current_user, require_privilege

router = APIRouter(prefix="/api/admin", tags=["admin"])


class UserBody(BaseModel):
    userId: int | None = None
    username: str = ""
    password: str = ""
    groupId: int | None = None
    libId: str = ""
    question: str = ""
    answer: str = ""
    email: str = ""
    phone: str = ""
    mobile: str = ""
    address: str = ""
    city: str = ""
    pin: str = ""
    state: str = ""
    country: str = ""
    comment: str = ""


class GroupBody(BaseModel):
    groupId: int | None = None
    groupName: str = ""
    privileges: list[str] = []


class LibraryBody(BaseModel):
    Lib_Nm: str = ""
    Uni_Nm: str = ""
    Librarian_nm: str = ""
    Addr1: str = ""
    Addr2: str = ""
    City: str = ""
    PIN: str = ""
    Phone: str = ""
    fax: str = ""
    email: str = ""
    LibraryID: str = ""
    Technical_Person_Name: str = ""
    Technical_Person_Division: str = ""
    Technical_Person_ContactNo: str = ""
    Technical_Person_Email: str = ""
    Library_Person_Name: str = ""
    Library_Person_Division: str = ""
    Library_Person_ContactNo: str = ""
    Library_Person_Email: str = ""


@router.get("/users")
def users(user: dict = Depends(require_privilege("900"))):
    with db() as conn:
        rows = fetchall(
            conn,
            "SELECT u.UserId, u.U_Name, u.GroupID, u.LibID, u.Email, u.Phone, u.Mobile, "
            "u.City, u.Question, g.GroupName FROM UserDetail u "
            "LEFT JOIN SGroup g ON g.GroupId = u.GroupID ORDER BY u.U_Name",
        )
    return {"items": rows}


@router.get("/users/{user_id}")
def user_detail(user_id: int, user: dict = Depends(require_privilege("900"))):
    with db() as conn:
        row = fetchone(
            conn,
            "SELECT u.UserId, u.U_Name, u.GroupID, u.LibID, u.Email, u.Phone, "
            "u.Mobile, u.Addr, u.City, u.Pin, u.State, u.Country, u.Comment, "
            "u.Question, u.Answer, g.GroupName FROM UserDetail u "
            "LEFT JOIN SGroup g ON g.GroupId = u.GroupID WHERE u.UserId = ?",
            (user_id,),
        )
    if not row:
        raise HTTPException(status_code=404, detail="User does not exist.")
    return row


@router.post("/users")
def save_user(body: UserBody, user: dict = Depends(require_privilege("900"))):
    username = body.username.strip()
    if not username:
        raise HTTPException(status_code=400, detail="Please enter user name.")
    with db() as conn:
        if body.userId:
            existing = fetchone(conn, "SELECT TOP 1 * FROM UserDetail WHERE UserId = ?", (body.userId,))
            if not existing:
                raise HTTPException(status_code=404, detail="User does not exist.")
            password = existing.get("U_Pass")
            if body.password.strip():
                if not password_matches(password or "", body.password) and body.password != existing.get("U_Pass"):
                    password = encrypt_password(body.password)
            execute(
                conn,
                "UPDATE UserDetail SET U_Name=?, U_Pass=?, GroupID=?, LibID=?, Question=?, "
                "Answer=?, Email=?, Phone=?, Mobile=?, Addr=?, City=?, Pin=?, State=?, "
                "Country=?, Comment=? WHERE UserId=?",
                (
                    username, password, body.groupId, body.libId, body.question,
                    body.answer, body.email, body.phone, body.mobile, body.address,
                    body.city, body.pin, body.state, body.country, body.comment,
                    body.userId,
                ),
            )
            user_id = body.userId
        else:
            if not body.password.strip():
                raise HTTPException(
                    status_code=400,
                    detail="Please enter the password, blank password will not be accepted.",
                )
            duplicate = fetchone(
                conn, "SELECT TOP 1 UserId FROM UserDetail WHERE U_Name = ?", (username,)
            )
            if duplicate:
                raise HTTPException(status_code=400, detail="User name already exists.")
            execute(
                conn,
                "INSERT INTO UserDetail (U_Pass,U_Name,Addr,City,Pin,State,Country,Phone,"
                "Extention,Mobile,Email,Comment,Question,Answer,GroupID,LibID) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    encrypt_password(body.password), username, body.address, body.city,
                    body.pin, body.state, body.country, body.phone, None, body.mobile,
                    body.email, body.comment, body.question, body.answer,
                    body.groupId, body.libId,
                ),
            )
            row = fetchone(
                conn, "SELECT TOP 1 UserId FROM UserDetail WHERE U_Name = ? ORDER BY UserId DESC", (username,)
            )
            user_id = row["UserId"] if row else None
        conn.commit()
    clear_user_cache()
    return {"ok": True, "message": "User saved successfully.", "userId": user_id}


@router.delete("/users/{user_id}")
def delete_user(user_id: int, user: dict = Depends(require_privilege("900"))):
    with db() as conn:
        row = fetchone(conn, "SELECT TOP 1 * FROM UserDetail WHERE UserId = ?", (user_id,))
        if not row:
            raise HTTPException(status_code=404, detail="User does not exist.")
        if str(row.get("U_Name") or "").lower() == "superuser":
            raise HTTPException(status_code=400, detail="SuperUser cannot be deleted.")
        execute(conn, "DELETE FROM UserDetail WHERE UserId = ?", (user_id,))
        conn.commit()
    clear_user_cache()
    return {"ok": True, "message": "User deleted successfully."}


@router.get("/groups")
def groups(user: dict = Depends(require_privilege("901"))):
    with db() as conn:
        rows = fetchall(
            conn,
            "SELECT g.GroupId, g.GroupName, g.PrivilegeList, "
            "(SELECT COUNT(*) FROM UserDetail u WHERE u.GroupID = g.GroupId) AS users "
            "FROM SGroup g ORDER BY g.GroupId",
        )
    for row in rows:
        row["Privileges"] = [p for p in (row.get("PrivilegeList") or "").split(":") if p]
    return {"items": rows}


@router.post("/groups")
def save_group(body: GroupBody, user: dict = Depends(require_privilege("901"))):
    name = body.groupName.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Please enter group name.")
    privilege_list = ":".join(dict.fromkeys(str(p) for p in body.privileges)) + ":"
    with db() as conn:
        if body.groupId:
            execute(
                conn,
                "UPDATE SGroup SET GroupName = ?, PrivilegeList = ? WHERE GroupId = ?",
                (name, privilege_list, body.groupId),
            )
            group_id = body.groupId
        else:
            execute(
                conn,
                "INSERT INTO SGroup (GroupName, PrivilegeList) VALUES (?, ?)",
                (name, privilege_list),
            )
            row = fetchone(conn, "SELECT MAX(GroupId) AS id FROM SGroup")
            group_id = row["id"] if row else None
        conn.commit()
    clear_user_cache()
    return {"ok": True, "message": "Group saved successfully.", "groupId": group_id}


@router.delete("/groups/{group_id}")
def delete_group(group_id: int, user: dict = Depends(require_privilege("901"))):
    with db() as conn:
        used = fetchone(conn, "SELECT COUNT(*) AS n FROM UserDetail WHERE GroupID = ?", (group_id,))
        if used and int(used["n"] or 0) > 0:
            raise HTTPException(status_code=400, detail="Group is assigned to users and cannot be deleted.")
        execute(conn, "DELETE FROM SGroup WHERE GroupId = ?", (group_id,))
        conn.commit()
    clear_user_cache()
    return {"ok": True, "message": "Group deleted successfully."}


@router.get("/privileges")
def privileges(user: dict = Depends(current_user)):
    with db() as conn:
        rows = fetchall(conn, "SELECT PrivilegeId, PrivilegeName FROM Privilege ORDER BY PrivilegeId")
    return {"items": rows}


@router.get("/library")
def library(user: dict = Depends(current_user)):
    with db() as conn:
        row = fetchone(conn, "SELECT TOP 1 * FROM m_libinfo")
    return row or {}


@router.put("/library")
def save_library(body: LibraryBody, user: dict = Depends(require_privilege("999"))):
    with db() as conn:
        execute(
            conn,
            "UPDATE m_libinfo SET Lib_Nm=?, Uni_Nm=?, Librarian_nm=?, Addr1=?, Addr2=?, "
            "City=?, PIN=?, Phone=?, fax=?, email=?, LibraryID=?, "
            "Technical_Person_Name=?, Technical_Person_Division=?, "
            "Technical_Person_ContactNo=?, Technical_Person_Email=?, "
            "Library_Person_Name=?, Library_Person_Division=?, "
            "Library_Person_ContactNo=?, Library_Person_Email=?",
            (
                body.Lib_Nm, body.Uni_Nm, body.Librarian_nm, body.Addr1, body.Addr2,
                body.City, body.PIN, body.Phone, body.fax, body.email, body.LibraryID,
                body.Technical_Person_Name, body.Technical_Person_Division,
                body.Technical_Person_ContactNo, body.Technical_Person_Email,
                body.Library_Person_Name, body.Library_Person_Division,
                body.Library_Person_ContactNo, body.Library_Person_Email,
            ),
        )
        conn.commit()
    return {"ok": True, "message": "Library information saved successfully."}


@router.get("/theme")
def theme(user: dict = Depends(current_user)):
    with db() as conn:
        row = fetchone(
            conn,
            "SELECT TOP 1 Language, [Header], SubHeader, Theme FROM ThemeSettings "
            "WHERE U_Name = ? ORDER BY U_Name",
            (user["U_Name"],),
        )
    return row or {"Language": "English", "Theme": "deeppurple"}


@router.put("/theme")
def save_theme(body: dict, user: dict = Depends(current_user)):
    with db() as conn:
        existing = fetchone(
            conn, "SELECT TOP 1 * FROM ThemeSettings WHERE U_Name = ?", (user["U_Name"],)
        )
        if existing:
            execute(
                conn,
                "UPDATE ThemeSettings SET Language=?, [Header]=?, SubHeader=?, Theme=? WHERE U_Name=?",
                (
                    body.get("Language", "English"), body.get("Header"), body.get("SubHeader"),
                    body.get("Theme", "deeppurple"), user["U_Name"],
                ),
            )
        else:
            execute(
                conn,
                "INSERT INTO ThemeSettings (Language, [Header], SubHeader, Theme, U_Name) VALUES (?,?,?,?,?)",
                (
                    body.get("Language", "English"), body.get("Header"), body.get("SubHeader"),
                    body.get("Theme", "deeppurple"), user["U_Name"],
                ),
            )
        conn.commit()
    # Theme and language are part of the cached user context.
    clear_user_cache(user["U_Name"])
    return {"ok": True}


def _field(name: str, label: str | None = None, kind: str = "text", required: bool = False):
    return {
        "name": name,
        "label": label or name.replace("_", " ").title(),
        "type": kind,
        "required": required,
    }


MASTER_DEFS: dict[str, dict] = {
    "countries": {
        "label": "Countries",
        "table": "CountryMaster",
        "keys": ["Code"],
        "fields": [_field("Code", "Code", required=True), _field("Country", "Country", required=True)],
    },
    "currencies": {
        "label": "Currency",
        "table": "a_currency",
        "keys": ["a_c_cd"],
        "fields": [
            _field("a_c_cd", "Currency Code", required=True),
            _field("a_c_nm", "Currency Name", required=True),
            _field("a_c_rate", "Exchange Rate", "number", required=True),
            _field("a_c_country", "Country"),
            _field("a_c_dt", "Effective Date", "date"),
        ],
    },
    "languages": {
        "label": "Languages",
        "table": "LanguageMaster",
        "keys": ["Code"],
        "fields": [_field("Code", "Code", required=True), _field("BibLanguage", "Language", required=True)],
    },
    "subjects": {
        "label": "Subjects",
        "table": "bk_subject",
        "keys": ["bk_subject"],
        "fields": [
            _field("bk_subject", "Subject", required=True),
            _field("bk_classno", "Class Number", required=True),
        ],
    },
    "materials": {
        "label": "Physical Media",
        "table": "LibMaterials",
        "keys": ["Code"],
        "fields": [_field("Code", "Code", required=True), _field("Description", "Description", required=True)],
    },
    "classifications": {
        "label": "Classification Schemes",
        "table": "ClassificationScheme",
        "keys": ["ClsfnScheme"],
        "fields": [_field("ClsfnScheme", "Scheme Code", required=True)],
    },
    "frequencies": {
        "label": "Frequencies",
        "table": "s_frequency",
        "keys": ["s_f_cd"],
        "fields": [
            _field("s_f_cd", "Code", required=True),
            _field("s_f_nm", "Frequency", required=True),
            _field("s_f_dd", "Days", "number"),
            _field("s_f_mm", "Months", "number"),
            _field("s_f_yy", "Years", "number"),
            _field("s_f_iss", "Issues / Year", "number"),
            _field("s_f_dmy", "Day/Month/Year", "flag"),
        ],
    },
    "deliverymodes": {
        "label": "Delivery Modes",
        "table": "s_mode",
        "keys": ["s_mode_cd"],
        "fields": [
            _field("s_mode_cd", "Code", required=True),
            _field("s_mode_desc", "Delivery Mode", required=True),
        ],
    },
    "editions": {
        "label": "Editions",
        "table": "s_edition",
        "keys": ["s_ed_type"],
        "fields": [
            _field("s_ed_type", "Edition Code", required=True),
            _field("s_ed_name", "Edition Name", required=True),
        ],
    },
    "membertypes": {
        "label": "Member Types",
        "table": "m_type",
        "keys": ["MemberType"],
        "fields": [
            _field("MemberType", "Member Type", required=True),
            _field("MaximumMoney", "Maximum Fine", "number", required=True),
            _field("MaximumBooks", "Maximum Books", "number", required=True),
            _field("EndDate", "End Date", "date", required=True),
        ],
    },
    "weekoff": {
        "label": "Weekly Calendar",
        "table": "m_weekoffDay",
        "keys": ["WeekOffDay"],
        "fields": [_field("WeekOffDay", "Week Off Day", required=True)],
    },
    "serialvendors": {
        "label": "Serial Vendors",
        "table": "s_supplier",
        "keys": ["a_s_cd"],
        "fields": [
            _field("a_s_cd", "Vendor Code", required=True),
            _field("a_s_nm", "Vendor Name", required=True),
            _field("a_s_type", "Vendor Type", "flag"),
        ],
    },
    "vendors": {
        "label": "Vendors",
        "table": "a_supplier_detail",
        "keys": ["a_s_cd"],
        "fields": [
            _field("a_s_cd", "Vendor Code", required=True),
            _field("a_s_name", "Vendor Name", required=True),
            _field("a_s_status", "Status"),
            _field("a_s_add1", "Address Line 1"),
            _field("a_s_add2", "Address Line 2"),
            _field("a_s_city", "City"),
            _field("a_s_country", "Country"),
            _field("a_s_pin", "PIN"),
            _field("a_s_cont_per", "Contact Person"),
            _field("a_s_email", "Email"),
            _field("a_s_phone", "Phone"),
            _field("a_s_fax", "Fax"),
            _field("a_s_remark", "Remarks", "textarea"),
        ],
    },
    "emailtemplates": {
        "label": "Email Templates",
        "table": "Email_Master",
        "keys": ["EID"],
        "fields": [
            _field("EID", "Template ID", "int", required=True),
            _field("Status", "Status", required=True),
            _field("Message", "Message", "textarea", required=True),
            _field("Isemailenable", "Email Enabled", "flag"),
        ],
    },
    "letterformats": {
        "label": "Letter Formats",
        "table": "letter_formats",
        "keys": ["letter_name"],
        "fields": [
            _field("letter_name", "Letter Name", required=True),
            _field("letter_fullname", "Description"),
            _field("subject", "Subject"),
            _field("letter_format", "Letter Format", "textarea"),
        ],
    },
    "budgets": {
        "label": "Budget Heads",
        "table": "a_budget",
        "keys": ["a_b_budget_code"],
        "fields": [
            _field("a_b_budget_code", "Budget Code", "int", required=True),
            _field("a_group_id", "Group ID", "number", required=True),
            _field("a_b_year1", "From Year", required=True),
            _field("a_b_year2", "To Year", required=True),
            _field("budget_head", "Budget Head", required=True),
            _field("a_b_op_bal", "Opening Balance", "number"),
            _field("a_b_amt", "Allocated Amount", "number"),
            _field("a_b_poraised_amt", "Raised Amount", "number"),
            _field("a_b_exp_amt", "Expenditure", "number"),
            _field("a_b_effective_date", "Effective Date", "date"),
            _field("a_b_remarks", "Remarks", "textarea"),
        ],
    },
    "budgettransfers": {
        "label": "Budget Transfers",
        "table": "a_budget_transaction",
        "keys": ["a_b_transid"],
        "fields": [
            _field("a_b_transid", "Transfer ID", required=True),
            _field("a_b_sourcecode", "Source Budget Code", "number"),
            _field("a_b_destcode", "Destination Budget Code", "number"),
            _field("a_b_fyear1", "Financial Year From"),
            _field("a_b_fyear2", "Financial Year To"),
            _field("a_b_fyear3", "Budget Year From"),
            _field("a_b_fyear4", "Budget Year To"),
            _field("a_b_transamt", "Transfer Amount", "number"),
            _field("a_b_transdate", "Transfer Date", "date"),
            _field("a_b_remarks", "Remarks", "textarea"),
        ],
    },
    "leader": {
        "label": "Leader and Fixed Fields",
        "table": "Last_LeaderFixedField",
        "keys": ["Leader"],
        "fields": [
            _field("Leader", "Leader", required=True),
            _field("BibliFixedField", "Bibliographic Fixed Field"),
            _field("AuthorityFixedField", "Authority Fixed Field"),
        ],
    },
    "dataentrytemplates": {
        "label": "Data Entry Templates",
        "table": "BibliTemplateMain",
        "keys": ["TemplateID"],
        "fields": [
            _field("TemplateID", "Template ID", required=True),
            _field("TemplateName", "Template Name", required=True),
            _field("IsDefault", "Default"),
            _field("Remark", "Remark", "textarea"),
        ],
    },
    "reporttemplates": {
        "label": "Report Templates",
        "table": "ReportTemplateMain",
        "keys": ["TempID"],
        "fields": [
            _field("TempID", "Template ID", "int", required=True),
            _field("ReportTempName", "Template Name", required=True),
            _field("IsDefault", "Default"),
            _field("Height", "Height"),
            _field("Width", "Width"),
            _field("Remark", "Remark", "textarea"),
        ],
    },
    "cardtemplates": {
        "label": "Membership Card Templates",
        "table": "MemCardTemplateMain",
        "keys": ["mTempID"],
        "fields": [
            _field("mTempID", "Template ID", "int", required=True),
            _field("mTempName", "Template Name", required=True),
            _field("mIsDefault", "Default"),
            _field("mHeight", "Height"),
            _field("mWidth", "Width"),
            _field("mInstruction", "Instruction", "textarea"),
            _field("mRemark", "Remark", "textarea"),
        ],
    },
    "categories": {
        "label": "Member Categories",
        "table": "m_ctgry",
        "keys": ["ctgry_cd"],
        "fields": [
            _field("ctgry_cd", "Category Code", required=True),
            _field("ctgry_desc", "Category", required=True),
            _field("ctgry_duration", "Loan Duration (Days)", "int", required=True),
            _field("ctgry_charges", "Charges", "number", required=True),
            _field("max_due", "Maximum Due", "number", required=True),
            _field("ctgry_deposit", "Deposit", "number"),
            _field("ctgry_end_dt", "End Date", "date"),
            _field("max_BookAllow", "Maximum Books", "int"),
        ],
    },
    "collections": {
        "label": "Collection Types",
        "table": "accession_ctype",
        "keys": ["cid"],
        "fields": [
            _field("cid", "Collection ID", required=True),
            _field("collection_type", "Collection Type", required=True),
            _field("prefix", "Accession Prefix", required=True),
            _field("lastaccno", "Last Accession Number"),
            _field("totallength", "Accession Length", "number"),
        ],
    },
}


def _master(name: str) -> dict:
    definition = MASTER_DEFS.get(name)
    if not definition:
        raise HTTPException(status_code=404, detail="Unknown master table.")
    return definition


def _master_date(value):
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


def _master_value(field: dict, value):
    if value in (None, ""):
        return None
    if field["type"] == "int":
        return int(float(value))
    if field["type"] == "number":
        return float(value)
    if field["type"] == "date":
        return _master_date(value)
    return str(value).strip()


@router.get("/masters")
def master_definitions(user: dict = Depends(current_user)):
    items = []
    for name, definition in MASTER_DEFS.items():
        items.append(
            {
                "name": name,
                "label": definition["label"],
                "keys": definition["keys"],
                "fields": definition["fields"],
            }
        )
    return {"items": items}


@router.get("/masters/{name}")
def master_rows(
    name: str,
    q: str = "",
    page: int = 1,
    size: int = 100,
    user: dict = Depends(current_user),
):
    definition = _master(name)
    table = definition["table"]
    fields = definition["fields"]
    page = max(1, page)
    size = max(1, min(size, 500))
    offset = (page - 1) * size
    select_list = ", ".join(f"[{field['name']}]" for field in fields)
    where = ""
    params: list = []
    if q.strip():
        like = f"%{q.strip()}%"
        text_fields = [field["name"] for field in fields if field["type"] in ("text", "flag", "textarea")]
        if text_fields:
            where = " WHERE " + " OR ".join(f"[{column}] LIKE ?" for column in text_fields)
            params = [like] * len(text_fields)
    order_field = definition["keys"][0]
    with db() as conn:
        total = int(
            scalar(conn, f"SELECT COUNT(*) FROM [{table}]{where}", params, 0) or 0
        )
        rows = fetchall(
            conn,
            f"SELECT {select_list} FROM [{table}]{where} "
            f"ORDER BY [{order_field}] OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY",
            params,
        )
    return {"items": rows, "total": total, "page": page, "size": size}


@router.post("/masters/{name}")
def master_create(name: str, payload: dict, user: dict = Depends(require_privilege("900"))):
    definition = _master(name)
    fields = definition["fields"]
    values: dict = {}
    for field in fields:
        if field["name"] in payload:
            values[field["name"]] = _master_value(field, payload.get(field["name"]))
    for key in definition["keys"]:
        if values.get(key) in (None, ""):
            raise HTTPException(status_code=400, detail="Please fill all required fields.")
    for field in fields:
        if field.get("required") and values.get(field["name"]) in (None, ""):
            raise HTTPException(status_code=400, detail=f"Please enter {field['label']}.")
    if name == "categories":
        values.setdefault("last_operdt", _dt.datetime.now())
        values.setdefault("user_cd", str(user.get("U_Name") or "SOUL")[:50])
    if name == "collections":
        values.setdefault("totallength", 0)
    columns = list(values.keys())
    try:
        with db() as conn:
            execute(
                conn,
                f"INSERT INTO [{definition['table']}] "
                f"({', '.join(f'[{column}]' for column in columns)}) "
                f"VALUES ({', '.join('?' for _ in columns)})",
                [values[column] for column in columns],
            )
            conn.commit()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Unable to save the record: {exc}") from exc
    return {"message": f"{definition['label']} record created."}


@router.put("/masters/{name}/{key}")
def master_update(
    name: str,
    key: str,
    payload: dict,
    user: dict = Depends(require_privilege("900")),
):
    definition = _master(name)
    fields = {field["name"]: field for field in definition["fields"]}
    key_values = key.split("~")
    if len(key_values) != len(definition["keys"]):
        raise HTTPException(status_code=400, detail="Invalid master record key.")
    assignments: list[str] = []
    params: list = []
    for column, value in payload.items():
        field = fields.get(column)
        if not field or column in definition["keys"]:
            continue
        assignments.append(f"[{column}]=?")
        params.append(_master_value(field, value))
    if not assignments:
        return {"message": "No changes supplied."}
    where = " AND ".join(f"LTRIM(RTRIM([{column}]))=?" for column in definition["keys"])
    params.extend(key_values)
    with db() as conn:
        execute(
            conn,
            f"UPDATE [{definition['table']}] SET {', '.join(assignments)} WHERE {where}",
            params,
        )
        conn.commit()
    return {"message": f"{definition['label']} record updated."}


@router.delete("/masters/{name}/{key}")
def master_delete(name: str, key: str, user: dict = Depends(require_privilege("900"))):
    definition = _master(name)
    key_values = key.split("~")
    if len(key_values) != len(definition["keys"]):
        raise HTTPException(status_code=400, detail="Invalid master record key.")
    where = " AND ".join(f"LTRIM(RTRIM([{column}]))=?" for column in definition["keys"])
    with db() as conn:
        execute(conn, f"DELETE FROM [{definition['table']}] WHERE {where}", key_values)
        conn.commit()
    return {"message": f"{definition['label']} record deleted."}


# ---------------------------------------------------------------------------
# System settings (read-only)
# ---------------------------------------------------------------------------

@router.get("/settings/labels")
def label_settings(user: dict = Depends(current_user)):
    with db() as conn:
        rows = fetchall(
            conn,
            "SELECT LableName, PageHeight, PageWidth, TopMargin, BottomMargin, "
            "RightMargin, LeftMargin, NoOfColumns, ColumnSpace, NoOfRows, RowSpace "
            "FROM m_lablespects ORDER BY LableName",
        )
    return {"items": rows}


@router.get("/settings/letter-numbers")
def letter_number_settings(user: dict = Depends(current_user)):
    with db() as conn:
        rows = fetchall(
            conn,
            "SELECT Name, Prefix, IsActive FROM AutoGenerate "
            "WHERE Name NOT LIKE '%No' ORDER BY Name",
        )
    return {"items": rows}


@router.get("/settings/binding-types")
def binding_type_settings(user: dict = Depends(current_user)):
    with db() as conn:
        rows = fetchall(
            conn,
            "SELECT s_bind_cd AS code, s_bind_desc AS name "
            "FROM s_bindpara ORDER BY s_bind_cd",
        )
    return {"items": rows}


@router.get("/settings/backup-info")
def backup_info(user: dict = Depends(current_user)):
    with db() as conn:
        row = fetchone(conn, "SELECT @@SERVERNAME AS server, DB_NAME() AS [database]")
    return row or {}


@router.get("/settings/index-info")
def index_info(user: dict = Depends(current_user)):
    with db() as conn:
        row = fetchone(
            conn,
            "SELECT DB_NAME() AS [database], "
            "(SELECT COUNT(*) FROM sys.tables) AS [tables], "
            "(SELECT COUNT(*) FROM sys.indexes i "
            " JOIN sys.tables t ON t.object_id = i.object_id) AS [indexes]",
        )
    return row or {}


# ---------------------------------------------------------------------------
# Report images
# ---------------------------------------------------------------------------

@router.get("/images")
def images(user: dict = Depends(current_user)):
    with db() as conn:
        rows = fetchall(
            conn,
            "SELECT ID, IName, Description, FilePath, "
            "DATALENGTH(ImageData) AS ImageSize FROM ReportImage ORDER BY ID",
        )
    return {"items": rows}


@router.post("/images")
def upload_image(payload: dict = Body(...), user: dict = Depends(require_privilege("900"))):
    name = str(payload.get("name") or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="Please enter an image name.")
    data = str(payload.get("data") or "")
    if not data:
        raise HTTPException(status_code=400, detail="Please choose an image file.")
    if "," in data:
        data = data.split(",", 1)[1]
    try:
        blob = base64.b64decode(data)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="The image data is not valid.") from exc
    if len(blob) > 8 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="The image must be smaller than 8 MB.")
    with db() as conn:
        next_id = int(
            scalar(conn, "SELECT ISNULL(MAX(ID),0) FROM ReportImage", default=0) or 0
        ) + 1
        execute(
            conn,
            "INSERT INTO ReportImage (ID, IName, Description, FilePath, ImageData) "
            "VALUES (?,?,?,?,?)",
            (
                next_id,
                name[:255],
                str(payload.get("description") or "")[:200],
                str(payload.get("filePath") or "")[:255],
                blob,
            ),
        )
        conn.commit()
    return {"message": f"Image '{name}' uploaded.", "id": next_id}


@router.delete("/images/{image_id}")
def delete_image(image_id: int, user: dict = Depends(require_privilege("900"))):
    with db() as conn:
        if not scalar(conn, "SELECT COUNT(*) FROM ReportImage WHERE ID=?", (image_id,), 0):
            raise HTTPException(status_code=404, detail="Image does not exist.")
        execute(conn, "DELETE FROM ReportImage WHERE ID=?", (image_id,))
        conn.commit()
    return {"message": "Image deleted."}


# ---------------------------------------------------------------------------
# Reset circulation transactions
# ---------------------------------------------------------------------------

RESET_STATUSES = "'IS','IR','ON','OP','GR','IL'"


def _refresh_location_index(conn, rec_ids) -> None:
    """Mirror SOUL's update_loc_trigger for every refreshed copy.

    The installed trigger only records one RecID per statement (and inserts NULL when a
    statement affects no rows), so multi-copy resets must add the remaining index rows.
    """
    seen: set[int] = set()
    for value in rec_ids:
        if value is None:
            continue
        rec_id = int(value)
        if rec_id in seen:
            continue
        seen.add(rec_id)
        execute(conn, "INSERT INTO Update_Index (RecID) VALUES (?)", (rec_id,))


@router.get("/reset/summary")
def reset_summary(user: dict = Depends(require_privilege("999"))):
    with db() as conn:
        issues = int(scalar(conn, "SELECT COUNT(*) FROM t_issue", default=0) or 0)
        reservations = int(scalar(conn, "SELECT COUNT(*) FROM t_reserve", default=0) or 0)
        fines = int(scalar(conn, "SELECT COUNT(*) FROM t_memfine", default=0) or 0)
        dues = int(scalar(conn, "SELECT COUNT(*) FROM t_memdue", default=0) or 0)
    return {"issues": issues, "reservations": reservations, "fines": fines, "dues": dues}


@router.post("/reset/all")
def reset_all(payload: dict = Body(...), user: dict = Depends(require_privilege("999"))):
    if str(payload.get("confirm") or "").strip().upper() != "RESET ALL":
        raise HTTPException(status_code=400, detail="Type RESET ALL to confirm this operation.")
    with db() as conn:
        issue_rows = fetchall(
            conn,
            f"SELECT l.RecID FROM Location l WHERE LTRIM(RTRIM(l.Status)) IN ({RESET_STATUSES}) "
            "AND l.p852 IN (SELECT acc_no FROM t_issue)",
        )
        if issue_rows:
            execute(
                conn,
                f"UPDATE Location SET Status='AV' WHERE LTRIM(RTRIM(Status)) IN ({RESET_STATUSES}) "
                "AND p852 IN (SELECT acc_no FROM t_issue)",
            )
            _refresh_location_index(conn, [row.get("RecID") for row in issue_rows])
        execute(conn, "DELETE FROM t_issue")
        reservation_rows = fetchall(
            conn,
            "SELECT l.RecID FROM Location l WHERE LTRIM(RTRIM(l.Status))='IR' "
            "AND l.RecID IN (SELECT record_no FROM t_reserve)",
        )
        if reservation_rows:
            execute(
                conn,
                "UPDATE Location SET Status='AV' WHERE LTRIM(RTRIM(Status))='IR' "
                "AND RecID IN (SELECT record_no FROM t_reserve)",
            )
            _refresh_location_index(conn, [row.get("RecID") for row in reservation_rows])
        execute(conn, "DELETE FROM t_reserve")
        conn.commit()
    return {"message": "All circulation issues and reservations were reset."}


@router.get("/reset/member/{code}")
def member_reset_preview(code: str, user: dict = Depends(require_privilege("900"))):
    code = code.strip()
    with db() as conn:
        member = fetchone(
            conn,
            "SELECT mem_cd, mem_firstnm, mem_lstnm, mem_id FROM m_member "
            "WHERE mem_cd=? OR mem_id=?",
            (code, code),
        )
        if not member:
            raise HTTPException(status_code=404, detail="Member does not exist.")
        member_code = member["mem_cd"]
        issues = fetchall(
            conn, "SELECT acc_no, iss_dt, due_dt FROM t_issue WHERE mem_cd=?", (member_code,)
        )
        reservations = fetchall(
            conn, "SELECT record_no, hold_dt FROM t_reserve WHERE mem_cd=?", (member_code,)
        )
        fines = int(
            scalar(conn, "SELECT COUNT(*) FROM t_memfine WHERE mem_cd=?", (member_code,), 0) or 0
        )
        dues = int(
            scalar(conn, "SELECT COUNT(*) FROM t_memdue WHERE mem_cd=?", (member_code,), 0) or 0
        )
    return {
        "member": member,
        "issues": issues,
        "reservations": reservations,
        "fines": fines,
        "dues": dues,
    }


@router.post("/reset/member/{code}")
def member_reset(
    code: str, payload: dict = Body(...), user: dict = Depends(require_privilege("900"))
):
    if str(payload.get("confirm") or "").strip().upper() != "RESET":
        raise HTTPException(status_code=400, detail="Type RESET to confirm this operation.")
    code = code.strip()
    with db() as conn:
        member = fetchone(
            conn,
            "SELECT mem_cd FROM m_member WHERE mem_cd=? OR mem_id=?",
            (code, code),
        )
        if not member:
            raise HTTPException(status_code=404, detail="Member does not exist.")
        member_code = member["mem_cd"]
        issue_count = int(
            scalar(conn, "SELECT COUNT(*) FROM t_issue WHERE mem_cd=?", (member_code,), 0) or 0
        )
        issue_rows = fetchall(
            conn,
            f"SELECT l.RecID FROM Location l WHERE LTRIM(RTRIM(l.Status)) IN ({RESET_STATUSES}) "
            "AND l.p852 IN (SELECT acc_no FROM t_issue WHERE mem_cd=?)",
            (member_code,),
        )
        if issue_rows:
            execute(
                conn,
                f"UPDATE Location SET Status='AV' WHERE LTRIM(RTRIM(Status)) IN ({RESET_STATUSES}) "
                "AND p852 IN (SELECT acc_no FROM t_issue WHERE mem_cd=?)",
                (member_code,),
            )
            _refresh_location_index(conn, [row.get("RecID") for row in issue_rows])
        execute(conn, "DELETE FROM t_issue WHERE mem_cd=?", (member_code,))
        reservation_count = int(
            scalar(conn, "SELECT COUNT(*) FROM t_reserve WHERE mem_cd=?", (member_code,), 0) or 0
        )
        reservation_rows = fetchall(
            conn,
            "SELECT l.RecID FROM Location l WHERE LTRIM(RTRIM(l.Status))='IR' "
            "AND l.RecID IN (SELECT record_no FROM t_reserve WHERE mem_cd=?)",
            (member_code,),
        )
        if reservation_rows:
            execute(
                conn,
                "UPDATE Location SET Status='AV' WHERE LTRIM(RTRIM(Status))='IR' "
                "AND RecID IN (SELECT record_no FROM t_reserve WHERE mem_cd=?)",
                (member_code,),
            )
            _refresh_location_index(conn, [row.get("RecID") for row in reservation_rows])
        execute(conn, "DELETE FROM t_reserve WHERE mem_cd=?", (member_code,))
        execute(conn, "DELETE FROM t_memdue WHERE mem_cd=?", (member_code,))
        conn.commit()
    return {
        "message": (
            f"Transactions reset for {member_code}: {issue_count} issue(s), "
            f"{reservation_count} reservation(s)."
        )
    }
