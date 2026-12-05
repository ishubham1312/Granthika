use std::collections::HashMap;

use axum::extract::{Path, Query, State};
use axum::routing::{get, post};
use axum::{Json, Router};
use base64::Engine;
use chrono::{Duration, Local, NaiveDateTime};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::auth::AuthUser;
use crate::db::SqlParam;
use crate::error::{ApiError, ApiResult};
use crate::routes::common::{
    body_text, float_of, int_of, param_datetime, parse_date, placeholders, text, text_of, truthy,
};
use crate::AppState;

const BASE_FIELDS: &str = r#"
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
"#;

const MEMBER_EDIT_FIELDS: &[(&str, &str)] = &[
    ("firstName", "mem_firstnm"),
    ("middleName", "mem_midnm"),
    ("lastName", "mem_lstnm"),
    ("tag", "mem_tag"),
    ("category", "mem_ctgry"),
    ("status", "mem_status"),
    ("institute", "mem_inst"),
    ("department", "mem_dept"),
    ("designation", "mem_degree"),
    ("year", "mem_year"),
    ("address1", "mem_prmntadd1"),
    ("address2", "mem_prmntadd2"),
    ("city", "mem_prmntcity"),
    ("pin", "mem_prmntpin"),
    ("phone", "mem_prmntphone"),
    ("tempAddress1", "mem_tmpadd1"),
    ("tempAddress2", "mem_tmpadd2"),
    ("tempCity", "mem_tmpcity"),
    ("tempPin", "mem_tmppin"),
    ("tempPhone", "mem_tmpphone"),
    ("email", "mem_email"),
    ("effectiveFrom", "mem_efctv_dt"),
    ("entryDate", "mem_entry_dt"),
    ("validUpto", "mem_effctupto"),
    ("memberId", "mem_id"),
    ("remarks", "remarks"),
    ("receiptDate", "rcpt_dt"),
    ("dateOfBirth", "date_of_birth"),
    ("noDue", "no_due_tag"),
    ("bookCategory", "book_ctgry"),
    ("cardIssued", "Card_issude"),
    ("fineAmount", "mem_fine_amt"),
    ("guardianLastName", "grentr_lastnm"),
    ("guardianFirstName", "grentr_firstnm"),
    ("guardianAddress", "grentr_add1"),
    ("guardianCity", "grentr_city"),
    ("guardianPin", "grentr_pin"),
    ("guardianPhone", "grentr_phone"),
    ("guardianEmail", "grentr_email"),
    ("guardianMemberId", "grentr_mem_id"),
    ("guardianFormNo", "grentr_form_no"),
    ("graduationDate", "mem_graduationdt"),
    ("gender", "mem_gender"),
    ("memberType", "mem_type"),
    ("membershipAmount", "membership_amt"),
    ("maxDueAmount", "mem_maxdue_amt"),
    ("deposit", "mem_deposit"),
    ("hostelAddress", "mem_hosteladress"),
    ("hostelRoom", "mem_hostelroomno"),
];

const DATE_MEMBER_FIELDS: &[&str] = &[
    "mem_year",
    "mem_efctv_dt",
    "mem_entry_dt",
    "mem_effctupto",
    "rcpt_dt",
    "date_of_birth",
    "mem_graduationdt",
    "rcpt_no1_dt",
    "rcpt_no2_dt",
];

const MEMBERS_POLICY: crate::auth::PrivilegePolicy = crate::auth::PrivilegePolicy {
    read_ranges: &[(300, 399), (940, 943), (960, 968)],
    read_codes: &["991", "993"],
    write_ranges: &[(300, 305), (940, 943)],
    write_codes: &[],
};

const MEMBER_DETAIL_POLICY: crate::auth::PrivilegePolicy = crate::auth::PrivilegePolicy {
    read_ranges: &[(300, 399), (940, 943)],
    read_codes: &[],
    write_ranges: &[(300, 305), (940, 943)],
    write_codes: &[],
};

pub fn router(state: AppState) -> Router<AppState> {
    let list_routes = Router::new()
        .route("/api/members/masters", get(masters))
        .route("/api/members/search", get(search))
        .route("/api/members", post(create_member))
        .route_layer(axum::middleware::from_fn_with_state(
            (state.clone(), MEMBERS_POLICY),
            crate::auth::enforce_policy,
        ));

    let detail_routes = Router::new()
        .route(
            "/api/members/{code}",
            get(detail).put(update_member).delete(delete_member),
        )
        .route_layer(axum::middleware::from_fn_with_state(
            (state, MEMBER_DETAIL_POLICY),
            crate::auth::enforce_policy,
        ));

    list_routes.merge(detail_routes)
}

fn member_name(row: &Value) -> String {
    let mut parts = Vec::new();
    for key in ["mem_firstnm", "mem_midnm", "mem_lstnm"] {
        let value = text(row, key);
        let value = value.trim();
        if !value.is_empty() {
            parts.push(value.to_string());
        }
    }
    parts.join(" ")
}

fn like(value: &str) -> String {
    format!("%{}%", value.trim())
}

fn as_date(value: &Value) -> Option<NaiveDateTime> {
    parse_date(value)
}

fn member_values(payload: &Value) -> (Vec<String>, Vec<SqlParam>) {
    let mut columns = Vec::new();
    let mut values = Vec::new();
    for (key, column) in MEMBER_EDIT_FIELDS {
        if !payload.get(*key).is_some() {
            continue;
        }
        let raw = payload.get(*key).unwrap_or(&Value::Null);
        let param = if DATE_MEMBER_FIELDS.contains(column) {
            match as_date(raw) {
                Some(date) => param_datetime(date),
                None => SqlParam::Null,
            }
        } else {
            match raw {
                Value::String(text) => {
                    let text = text.trim();
                    if text.is_empty()
                        && matches!(
                            *column,
                            "mem_ctgry" | "mem_inst" | "mem_dept" | "mem_degree"
                        )
                    {
                        SqlParam::Str("00".to_string())
                    } else {
                        SqlParam::Str(text.to_string())
                    }
                }
                Value::Null => SqlParam::Null,
                Value::Bool(value) => SqlParam::Bool(*value),
                Value::Number(number) => {
                    if let Some(int) = number.as_i64() {
                        SqlParam::Int(int)
                    } else {
                        SqlParam::Float(number.as_f64().unwrap_or(0.0))
                    }
                }
                other => SqlParam::Str(other.to_string()),
            }
        };
        columns.push(column.to_string());
        values.push(param);
    }
    (columns, values)
}

async fn generate_member_code(conn: &mut crate::db::Conn) -> ApiResult<(String, i64)> {
    let mut auto = int_of(
        &conn
            .scalar_or(
                "SELECT ISNULL(MAX(mem_auto_no),0) FROM m_member",
                &[],
                json!(0),
            )
            .await?,
    ) + 1;
    loop {
        let mut code = format!("M{auto:011}");
        if code.len() > 12 {
            code.truncate(12);
        }
        let exists = int_of(
            &conn
                .scalar_or(
                    "SELECT COUNT(*) FROM m_member WHERE mem_cd=?",
                    &[SqlParam::Str(code.clone())],
                    json!(0),
                )
                .await?,
        );
        if exists == 0 {
            return Ok((code, auto));
        }
        auto += 1;
    }
}

async fn masters(State(state): State<AppState>, AuthUser(_user): AuthUser) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let categories = conn
        .query(
            "SELECT ctgry_cd, ctgry_desc, max_BookAllow, ctgry_duration, \
             ctgry_charges, ctgry_deposit, max_due FROM m_ctgry ORDER BY ctgry_desc",
            &[],
        )
        .await?;
    let departments = conn
        .query(
            "SELECT Fclty_dept_cd, Fclty_dept_dscr, Inst_cd FROM m_fcltydept \
             WHERE Fld_tag = 'D' ORDER BY Fclty_dept_dscr",
            &[],
        )
        .await?;
    let institutes = conn
        .query(
            "SELECT Fclty_dept_cd, Fclty_dept_dscr FROM m_fcltydept \
             WHERE Fld_tag = 'I' ORDER BY Fclty_dept_dscr",
            &[],
        )
        .await?;
    let designations = conn
        .query(
            "SELECT branch_cd, Branch_name FROM m_branchmaster ORDER BY Branch_name",
            &[],
        )
        .await?;
    let branches = conn
        .query(
            "SELECT Branch_cd, Fclty_cd, Branch_descr FROM m_branch ORDER BY Branch_descr",
            &[],
        )
        .await?;
    Ok(Json(json!({
        "categories": categories,
        "departments": departments,
        "institutes": institutes,
        "designations": designations,
        "branches": branches,
    })))
}

async fn detail_payload(state: &AppState, code: &str) -> ApiResult<Value> {
    let code = code.trim();
    let mut conn = state.db.conn().await?;
    let sql = format!(
        "SELECT {BASE_FIELDS} FROM m_member m \
         LEFT JOIN m_ctgry c ON c.ctgry_cd = m.mem_ctgry \
         LEFT JOIN m_fcltydept f ON f.fclty_dept_cd = m.mem_dept \
         LEFT JOIN m_branchmaster b ON b.branch_cd = m.mem_degree \
         WHERE m.mem_cd = ? OR m.mem_id = ? \
         ORDER BY CASE WHEN m.mem_cd = ? THEN 0 ELSE 1 END"
    );
    let row = conn
        .query_one(
            &sql,
            &[
                SqlParam::Str(code.to_string()),
                SqlParam::Str(code.to_string()),
                SqlParam::Str(code.to_string()),
            ],
        )
        .await?
        .ok_or_else(|| ApiError::not_found(format!("Member code/id ({code}) does not exists.")))?;
    let mut row = row;
    let member_code = text(&row, "mem_cd");
    let member_category = row.get("mem_ctgry").cloned().unwrap_or(Value::Null);
    let display_name = member_name(&row);
    let status_label = if text(&row, "mem_status").to_uppercase() == "A" {
        "Active".to_string()
    } else {
        "Suspended".to_string()
    };
    let object = row.as_object_mut().expect("row object");
    object.insert("name".to_string(), Value::String(display_name));
    object.insert("statusLabel".to_string(), Value::String(status_label));

    let photo = conn
        .query_one(
            "SELECT member_photo FROM mem_photo WHERE mem_cd = ?",
            &[SqlParam::Str(member_code.clone())],
        )
        .await?;
    if let Some(photo) = photo {
        if let Some(encoded) = photo.get("member_photo").filter(|value| truthy(value)) {
            let encoded = text_of(encoded);
            match base64::engine::general_purpose::STANDARD.decode(encoded.trim()) {
                Ok(raw) => {
                    object.insert(
                        "photo".to_string(),
                        Value::String(format!(
                            "data:image/jpeg;base64,{}",
                            base64::engine::general_purpose::STANDARD.encode(raw)
                        )),
                    );
                }
                Err(_) => {
                    object.insert("photo".to_string(), Value::Null);
                }
            }
        }
    }

    let issues = conn
        .query(
            "SELECT i.acc_no, i.iss_dt, i.due_dt, i.user_cd, \
                    l.Status, l.RecID, l.b852 AS collect_no, l.k852 AS class_no, \
                    l.m852 AS book_no, l.Material, \
                    (SELECT TOP 1 b.FValue FROM Biblidetails b \
                       WHERE b.RecID = l.RecID AND b.Tag = '245' AND b.SbFld = 'a') AS title, \
                    (SELECT TOP 1 b.FValue FROM Biblidetails b \
                       WHERE b.RecID = l.RecID AND b.Tag IN ('100','110','111','130') \
                         AND b.SbFld = 'a' ORDER BY b.Tag) AS author \
             FROM t_issue i \
             LEFT JOIN Location l ON l.p852 = i.acc_no \
             WHERE i.mem_cd = ? \
             ORDER BY i.due_dt",
            &[SqlParam::Str(member_code.clone())],
        )
        .await?;
    object.insert("issues".to_string(), Value::Array(issues));

    let due = conn
        .scalar_or(
            "SELECT SUM(due_amt) FROM t_memdue WHERE mem_cd = ?",
            &[SqlParam::Str(member_code.clone())],
            json!(0),
        )
        .await?;
    object.insert("dueAmount".to_string(), json!(float_of(&due)));

    let fine = conn
        .scalar_or(
            "SELECT SUM(fine_amt) FROM t_memfine WHERE mem_cd = ?",
            &[SqlParam::Str(member_code.clone())],
            json!(0),
        )
        .await?;
    object.insert("fineTotal".to_string(), json!(float_of(&fine)));

    let reservations = conn
        .query(
            "SELECT mem_cd, record_no, resv_dt, hold_dt, sr_no FROM t_reserve \
             WHERE mem_cd = ? ORDER BY sr_no",
            &[SqlParam::Str(member_code.clone())],
        )
        .await?;
    object.insert("reservations".to_string(), Value::Array(reservations));

    let privileges = conn
        .query(
            "SELECT lm.Description AS media, mcm.iss_period, mcm.max_allowed, mcm.max_reserve, \
                    mcm.res_period, mcm.fine_charges, mcm.fine_phase_1_prd, mcm.fine_phase_1_charge, \
                    mcm.fine_phase_2_prd, mcm.fine_phase_2_charge \
             FROM m_ctgry_media mcm JOIN LibMaterials lm ON lm.Code = mcm.media_cd \
             WHERE mcm.ctgry_cd = ? ORDER BY lm.Description",
            &[match &member_category {
                Value::String(value) => SqlParam::Str(value.clone()),
                Value::Number(number) => SqlParam::Str(number.to_string()),
                _ => SqlParam::Null,
            }],
        )
        .await?;
    let counts = conn
        .query(
            "SELECT l.Material, COUNT(*) AS issued FROM t_issue i \
             JOIN Location l ON l.p852 = i.acc_no WHERE i.mem_cd = ? GROUP BY l.Material",
            &[SqlParam::Str(member_code.clone())],
        )
        .await?;
    let media_rows = conn
        .query("SELECT Code, Description FROM LibMaterials", &[])
        .await?;
    let media: HashMap<String, String> = media_rows
        .iter()
        .map(|row| (text(row, "Code"), text(row, "Description")))
        .collect();
    let issued_by: HashMap<String, i64> = counts
        .iter()
        .map(|row| (text(row, "Material"), int_of(row.get("issued").unwrap_or(&Value::Null))))
        .collect();
    let mut privileges = privileges;
    for item in privileges.iter_mut() {
        let media_name = text(item, "media");
        let total: i64 = issued_by
            .iter()
            .filter(|(code_key, _)| {
                media
                    .get(*code_key)
                    .map(|value| value == &media_name)
                    .unwrap_or(false)
            })
            .map(|(_, value)| *value)
            .sum();
        if let Some(object) = item.as_object_mut() {
            object.insert("currentIssued".to_string(), json!(total));
        }
    }
    object.insert("privileges".to_string(), Value::Array(privileges));
    Ok(row)
}

async fn create_member(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    if body_text(&payload, "firstName").is_empty() {
        return Err(ApiError::bad_request("Please enter the member's first name."));
    }
    if body_text(&payload, "lastName").is_empty() {
        return Err(ApiError::bad_request("Please enter the member's last name."));
    }
    if body_text(&payload, "category").is_empty() {
        return Err(ApiError::bad_request("Please select the member category."));
    }
    let mut conn = state.db.conn().await?;
    let mut code = body_text(&payload, "memCd");
    let mut auto = None;
    if code.is_empty() {
        let (generated, number) = generate_member_code(&mut conn).await?;
        code = generated;
        auto = Some(number);
    }
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM m_member WHERE mem_cd=?",
                &[SqlParam::Str(code.clone())],
                json!(0),
            )
            .await?,
    );
    if exists != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "That member code is already in use.",
        ));
    }
    let (mut columns, mut values) = member_values(&payload);
    let today = Local::now()
        .naive_local()
        .date()
        .and_hms_opt(0, 0, 0)
        .unwrap();
    let first = body_text(&payload, "firstName");
    let last = body_text(&payload, "lastName");
    let category = {
        let value: String = body_text(&payload, "category");
        let value = if value.is_empty() { "00".to_string() } else { value };
        let value: String = value.chars().take(2).collect();
        if value.is_empty() { "00".to_string() } else { value }
    };
    let mut defaults: Vec<(&str, SqlParam)> = Vec::new();
    defaults.push(("mem_cd", SqlParam::Str(code.clone())));
    defaults.push(("mem_firstnm", SqlParam::Str(first)));
    defaults.push(("mem_lstnm", SqlParam::Str(last)));
    defaults.push(("mem_ctgry", SqlParam::Str(category)));
    let truncate_two = |key: &str, fallback: &str| -> SqlParam {
        let value = body_text(&payload, key);
        let value = if value.is_empty() { fallback.to_string() } else { value };
        let value: String = value.chars().take(2).collect();
        SqlParam::Str(if value.is_empty() { fallback.to_string() } else { value })
    };
    defaults.push(("mem_inst", truncate_two("institute", "00")));
    defaults.push(("mem_dept", truncate_two("department", "00")));
    defaults.push(("mem_degree", truncate_two("designation", "00")));
    defaults.push((
        "mem_efctv_dt",
        match as_date(payload.get("effectiveFrom").unwrap_or(&Value::Null)) {
            Some(date) => param_datetime(date),
            None => param_datetime(today),
        },
    ));
    defaults.push((
        "mem_entry_dt",
        match as_date(payload.get("entryDate").unwrap_or(&Value::Null)) {
            Some(date) => param_datetime(date),
            None => param_datetime(today),
        },
    ));
    defaults.push((
        "mem_effctupto",
        match as_date(payload.get("validUpto").unwrap_or(&Value::Null)) {
            Some(date) => param_datetime(date),
            None => param_datetime(today + Duration::days(365)),
        },
    ));
    let user_name: String = text(&user, "U_Name").chars().take(20).collect();
    defaults.push((
        "user_cd",
        SqlParam::Str(if user_name.is_empty() {
            "SOUL".to_string()
        } else {
            user_name
        }),
    ));
    defaults.push(("mem_fine_amt", SqlParam::Int(0)));
    if let Some(auto) = auto {
        defaults.push(("mem_auto_no", SqlParam::Int(auto)));
    }
    let mut required: Vec<(&str, SqlParam)> = Vec::new();
    for (column, value) in defaults {
        if !columns.iter().any(|existing| existing == column) {
            required.push((column, value));
        }
    }
    let required_columns: Vec<String> = required.iter().map(|(c, _)| c.to_string()).collect();
    let required_values: Vec<SqlParam> = required.into_iter().map(|(_, v)| v).collect();
    columns = required_columns.into_iter().chain(columns).collect();
    let mut all_values = required_values;
    all_values.append(&mut values);
    let column_sql = columns.join(", ");
    let placeholder_sql = placeholders(columns.len());
    conn.execute(
        &format!("INSERT INTO m_member ({column_sql}) VALUES ({placeholder_sql})"),
        &all_values,
    )
    .await?;
    conn.commit().await?;
    drop(conn);
    let result = detail_payload(&state, &code).await?;
    Ok(Json(result))
}

async fn update_member(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(code): Path<String>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let code = code.trim().to_string();
    let mut conn = state.db.conn().await?;
    let row = conn
        .query_one(
            "SELECT mem_cd FROM m_member WHERE mem_cd=? OR mem_id=?",
            &[SqlParam::Str(code.clone()), SqlParam::Str(code.clone())],
        )
        .await?
        .ok_or_else(|| ApiError::not_found(format!("Member code/id ({code}) does not exists.")))?;
    let member_code = text(&row, "mem_cd");
    let (columns, values) = member_values(&payload);
    if columns.is_empty() {
        drop(conn);
        let result = detail_payload(&state, &member_code).await?;
        return Ok(Json(result));
    }
    let set_sql = columns
        .iter()
        .map(|column| format!("{column}=?"))
        .collect::<Vec<_>>()
        .join(", ");
    let mut params = values;
    params.push(SqlParam::Str(member_code.clone()));
    conn.execute(
        &format!("UPDATE m_member SET {set_sql} WHERE mem_cd=?"),
        &params,
    )
    .await?;
    conn.commit().await?;
    drop(conn);
    let result = detail_payload(&state, &member_code).await?;
    Ok(Json(result))
}

async fn delete_member(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(code): Path<String>,
) -> ApiResult<Json<Value>> {
    crate::auth::require_privilege(&user, "302")?;
    let code = code.trim().to_string();
    let mut conn = state.db.conn().await?;
    let row = conn
        .query_one(
            "SELECT mem_cd FROM m_member WHERE mem_cd=? OR mem_id=?",
            &[SqlParam::Str(code.clone()), SqlParam::Str(code.clone())],
        )
        .await?
        .ok_or_else(|| ApiError::not_found(format!("Member code/id ({code}) does not exists.")))?;
    let member_code = text(&row, "mem_cd");
    let issued = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM t_issue WHERE mem_cd=?",
                &[SqlParam::Str(member_code.clone())],
                json!(0),
            )
            .await?,
    );
    if issued != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "This member has issued items and cannot be deleted.",
        ));
    }
    let reserved = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM t_reserve WHERE mem_cd=?",
                &[SqlParam::Str(member_code.clone())],
                json!(0),
            )
            .await?,
    );
    if reserved != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "This member has reservations and cannot be deleted.",
        ));
    }
    conn.execute(
        "DELETE FROM mem_photo WHERE mem_cd=?",
        &[SqlParam::Str(member_code.clone())],
    )
    .await?;
    conn.execute(
        "DELETE FROM m_member WHERE mem_cd=?",
        &[SqlParam::Str(member_code.clone())],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Member {member_code} deleted.")
    })))
}

#[derive(Deserialize)]
struct SearchQuery {
    #[serde(default)]
    q: String,
    #[serde(default = "default_field")]
    field: String,
    from_date: Option<String>,
    to_date: Option<String>,
    #[serde(default)]
    category: String,
    #[serde(default)]
    institute: String,
    #[serde(default)]
    department: String,
    #[serde(default)]
    designation: String,
    page: Option<i64>,
    size: Option<i64>,
    limit: Option<i64>,
}

fn default_field() -> String {
    "name".to_string()
}

async fn search(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<SearchQuery>,
) -> ApiResult<Json<Value>> {
    let q = query.q.trim().to_string();
    let field = if query.field.is_empty() {
        "name".to_string()
    } else {
        query.field.to_lowercase()
    };
    let mut extra: Vec<String> = Vec::new();
    let mut extra_params: Vec<SqlParam> = Vec::new();
    for (column, value) in [
        ("ctgry_desc", query.category.trim()),
        ("Fclty_dept_dscr", query.institute.trim()),
        ("Expr1", query.department.trim()),
        ("Branch_Name", query.designation.trim()),
    ] {
        if !value.is_empty() {
            extra.push(format!("{column} = ?"));
            extra_params.push(SqlParam::Str(value.to_string()));
        }
    }

    let mut conn = state.db.conn().await?;
    let base = "SELECT mem_cd, mem_firstnm + ' ' + ISNULL(mem_lstnm,'') AS MemberName, \
                Fclty_dept_dscr AS Institute, Expr1 AS Dept, ctgry_desc AS Category, \
                Branch_Name AS Designation, mem_id, mem_status, mem_entry_dt \
                FROM vmember ";
    let mut order = "MemberName".to_string();
    let condition: String;
    let params: Vec<SqlParam>;
    if ["entrydate", "entry_date", "date"].contains(&field.as_str()) {
        let (Some(from), Some(to)) = (&query.from_date, &query.to_date) else {
            return Err(ApiError::bad_request("Please select member entry dates."));
        };
        condition = "mem_entry_dt BETWEEN ? AND ?".to_string();
        params = vec![
            SqlParam::Str(from.clone()),
            SqlParam::Str(to.clone()),
        ];
        order = "mem_entry_dt DESC".to_string();
    } else if field == "code" {
        condition = "mem_cd LIKE ?".to_string();
        params = vec![SqlParam::Str(format!("{q}%"))];
        order = "mem_cd".to_string();
    } else if ["memberid", "member_id", "id"].contains(&field.as_str()) {
        condition = "mem_id LIKE ?".to_string();
        params = vec![SqlParam::Str(format!("{q}%"))];
        order = "mem_id".to_string();
    } else if field == "name" {
        let compact = q.replace(' ', "");
        condition = "mem_firstnm + ISNULL(mem_lstnm,'') LIKE ? \
                     OR mem_lstnm + ISNULL(mem_firstnm,'') LIKE ? \
                     OR mem_firstnm + ' ' + ISNULL(mem_lstnm,'') LIKE ?"
            .to_string();
        params = vec![
            SqlParam::Str(like(&compact)),
            SqlParam::Str(like(&compact)),
            SqlParam::Str(like(&q)),
        ];
    } else if field == "department" {
        condition = "Fclty_dept_dscr LIKE ? OR Expr1 LIKE ?".to_string();
        params = vec![SqlParam::Str(like(&q)), SqlParam::Str(like(&q))];
    } else if field == "designation" {
        condition = "Branch_Name LIKE ?".to_string();
        params = vec![SqlParam::Str(like(&q))];
    } else if field == "category" {
        condition = "ctgry_desc LIKE ?".to_string();
        params = vec![SqlParam::Str(like(&q))];
    } else {
        condition = "mem_firstnm + ' ' + ISNULL(mem_lstnm,'') LIKE ? \
                     OR mem_cd LIKE ? OR mem_id LIKE ?"
            .to_string();
        params = vec![
            SqlParam::Str(like(&q)),
            SqlParam::Str(format!("{q}%")),
            SqlParam::Str(format!("{q}%")),
        ];
    }
    let mut filters: Vec<String> = Vec::new();
    let mut all_params: Vec<SqlParam> = Vec::new();
    if !q.is_empty() || ["entrydate", "entry_date", "date"].contains(&field.as_str()) {
        filters.push(format!("({condition})"));
        all_params.extend(params);
    }
    filters.extend(extra);
    all_params.extend(extra_params);
    let where_sql = if filters.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", filters.join(" AND "))
    };
    let take = query.size.or(query.limit).unwrap_or(100).clamp(1, 300);
    let page = query.page.unwrap_or(1).max(1);
    let offset = (page - 1) * take;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) FROM vmember {where_sql}"),
                &all_params,
                json!(0),
            )
            .await?,
    );
    let mut list_params = all_params;
    list_params.push(SqlParam::Int(offset));
    list_params.push(SqlParam::Int(take));
    let mut rows = conn
        .query(
            &format!(
                "{base}{where_sql} ORDER BY {order} OFFSET ? ROWS FETCH NEXT ? ROWS ONLY"
            ),
            &list_params,
        )
        .await?;
    for row in rows.iter_mut() {
        let status = text(row, "mem_status");
        if let Some(object) = row.as_object_mut() {
            object.insert(
                "statusLabel".to_string(),
                Value::String(if status.to_uppercase() == "A" {
                    "Active".to_string()
                } else {
                    "Suspended".to_string()
                }),
            );
        }
    }
    let has_more = (offset + rows.len() as i64) < total;
    Ok(Json(json!({
        "items": rows,
        "count": total,
        "hasMore": has_more,
        "page": page,
        "size": take,
    })))
}

async fn detail(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(code): Path<String>,
) -> ApiResult<Json<Value>> {
    Ok(Json(detail_payload(&state, &code).await?))
}
