use axum::extract::{Path, Query, State};
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::{Duration, Local, NaiveDateTime, NaiveTime};
use serde::Deserialize;
use serde_json::{json, Map, Value};

use crate::auth::AuthUser;
use crate::db::SqlParam;
use crate::error::{ApiError, ApiResult};
use crate::routes::common::{
    float_of, int_of, param_datetime, parse_date, text_of, truthy,
};
use crate::AppState;

const TITLE_SQL: &str = "(SELECT TOP 1 b.FValue FROM Biblidetails b \
     WHERE b.RecID = l.RecID AND b.Tag = '245' AND b.SbFld = 'a')";
const TITLE_SQL_LOC: &str = "(SELECT TOP 1 b.FValue FROM Biblidetails b \
     WHERE b.RecID = loc.RecID AND b.Tag = '245' AND b.SbFld = 'a')";
const AUTHOR_SQL_LOC: &str = "(SELECT TOP 1 b.FValue FROM Biblidetails b \
     WHERE b.RecID = loc.RecID AND b.Tag IN ('100','110','111','130') \
     AND b.SbFld = 'a' ORDER BY b.Tag)";

const REQUEST_FIELDS: &[(&str, &str)] = &[
    ("media", "media"),
    ("title", "title"),
    ("author1", "auth1"),
    ("author2", "auth2"),
    ("publisher", "publisher"),
    ("pubYear", "pub_year"),
    ("requestDate", "rqst_dt"),
    ("library", "lib_cd"),
    ("reminderDate", "reminder_dt"),
    ("status", "rqst_status"),
    ("arrivalDate", "arrival_dt"),
    ("issueDate", "issue_dt"),
    ("returnDate", "recieve_dt"),
    ("sendDate", "send_dt"),
];
const REQUEST_DATES: &[&str] =
    &["rqst_dt", "reminder_dt", "arrival_dt", "issue_dt", "recieve_dt", "send_dt"];
const REQUEST_REQUIRED: &[&str] = &["mem_cd", "media", "title", "auth1", "rqst_dt"];

const MAINTENANCE_STATUSES: &[(&str, &str)] = &[
    ("LO", "Lost"),
    ("BI", "Binding"),
    ("DA", "Damaged"),
    ("MI", "Missing"),
    ("WI", "Withdrawn"),
];

const CIRC_EXTRA_POLICY: crate::auth::PrivilegePolicy = crate::auth::PrivilegePolicy {
    read_ranges: &[(300, 399)],
    read_codes: &[],
    write_ranges: &[(300, 399)],
    write_codes: &[],
};

pub fn router(state: AppState) -> Router<AppState> {
    Router::new()
        .route("/api/circulation/ill/requests", get(ill_requests).post(create_ill_request))
        .route("/api/circulation/ill/stats", get(ill_stats))
        .route(
            "/api/circulation/ill/requests/{request_id}",
            get(ill_request)
                .put(update_ill_request)
                .delete(delete_ill_request),
        )
        .route(
            "/api/circulation/ill/libraries",
            get(ill_libraries).post(create_ill_library),
        )
        .route(
            "/api/circulation/ill/libraries/{lib_cd}",
            axum::routing::put(update_ill_library).delete(delete_ill_library),
        )
        .route(
            "/api/circulation/ill/restrictions",
            get(ill_restrictions).post(create_ill_restriction),
        )
        .route(
            "/api/circulation/ill/restrictions/{lib_cd}/{media}",
            axum::routing::put(update_ill_restriction).delete(delete_ill_restriction),
        )
        .route(
            "/api/circulation/ill/lending",
            get(ill_lending).post(create_ill_lending),
        )
        .route(
            "/api/circulation/ill/lending/{acc_no}/receive",
            post(receive_ill_lending),
        )
        .route(
            "/api/circulation/ill/lending/{acc_no}",
            axum::routing::delete(delete_ill_lending),
        )
        .route("/api/circulation/bookbank", get(bookbank))
        .route("/api/circulation/bookbank/stats", get(bookbank_stats))
        .route("/api/circulation/bookbank/returns", get(bookbank_returns))
        .route("/api/circulation/bookbank/issue", post(issue_bookbank))
        .route("/api/circulation/bookbank/return", post(return_bookbank))
        .route("/api/circulation/groups", get(groups))
        .route(
            "/api/circulation/groups/{group_id}/members",
            get(group_members).post(add_group_member),
        )
        .route(
            "/api/circulation/groups/{group_id}/members/{mem_cd}",
            axum::routing::delete(remove_group_member),
        )
        .route("/api/circulation/groups/{group_id}/issues", get(group_issues))
        .route(
            "/api/circulation/stock-verification",
            get(stock_verification).post(record_stock_verification),
        )
        .route(
            "/api/circulation/stock-verification/{acc_no}",
            axum::routing::delete(delete_stock_verification),
        )
        .route("/api/circulation/member-log", get(member_log))
        .route(
            "/api/circulation/book-transfers",
            get(book_transfers).post(create_book_transfer),
        )
        .route(
            "/api/circulation/book-transfers/return",
            post(return_book_transfer),
        )
        .route("/api/circulation/fines", get(fines).post(create_fine))
        .route(
            "/api/circulation/fines/{slip_no}",
            axum::routing::delete(delete_fine),
        )
        .route(
            "/api/circulation/maintenance/summary",
            get(maintenance_summary),
        )
        .route(
            "/api/circulation/maintenance/items",
            get(maintenance_items),
        )
        .route(
            "/api/circulation/maintenance/items/status",
            post(update_maintenance_status),
        )
        .route_layer(axum::middleware::from_fn_with_state(
            (state, CIRC_EXTRA_POLICY),
            crate::auth::enforce_policy,
        ))
}

fn param_of(value: &Value) -> SqlParam {
    match value {
        Value::Null => SqlParam::Null,
        Value::Bool(value) => SqlParam::Bool(*value),
        Value::Number(number) => {
            if let Some(int) = number.as_i64() {
                SqlParam::Int(int)
            } else {
                SqlParam::Float(number.as_f64().unwrap_or(0.0))
            }
        }
        Value::String(text) => SqlParam::Str(text.clone()),
        other => SqlParam::Str(text_of(other)),
    }
}

fn or_text(value: Option<&Value>, fallback: &str) -> String {
    match value {
        Some(value) if truthy(value) => text_of(value),
        _ => fallback.to_string(),
    }
}

fn today() -> NaiveDateTime {
    Local::now()
        .naive_local()
        .date()
        .and_time(NaiveTime::MIN)
}

fn date_param(value: Option<&Value>) -> SqlParam {
    let Some(value) = value else {
        return SqlParam::Null;
    };
    match parse_date(value) {
        Some(date) => param_datetime(date),
        None => SqlParam::Null,
    }
}

fn date_or(value: Option<&Value>, fallback: NaiveDateTime) -> SqlParam {
    match value {
        Some(value) => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => param_datetime(fallback),
        },
        None => param_datetime(fallback),
    }
}

fn parse_text_param(text: &str) -> SqlParam {
    match parse_date(&Value::String(text.to_string())) {
        Some(date) => param_datetime(date),
        None => SqlParam::Null,
    }
}

fn user_of(user: &Value) -> String {
    let value = user.get("U_Name").unwrap_or(&Value::Null);
    let text = if truthy(value) {
        text_of(value)
    } else {
        "SOUL".to_string()
    };
    text.chars().take(20).collect()
}

async fn request_row(
    conn: &mut crate::db::Conn,
    request_id: i64,
) -> ApiResult<Option<Value>> {
    conn.query_one(
        "SELECT CAST(r.request_id AS int) AS request_id, r.mem_cd, \
         m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, \
         r.media, mm.Description AS media_desc, r.title, r.auth1, r.auth2, \
         r.publisher, r.pub_year, r.rqst_dt, r.lib_cd, \
         LTRIM(RTRIM(l.lib_nm)) AS library, r.reminder_dt, r.rqst_status, \
         r.arrival_dt, r.recieve_user_code, r.issue_dt, r.issue_user_code, \
         r.recieve_dt, r.return_user_code, r.send_dt, r.send_user_code \
         FROM ill_rqstmst r \
         LEFT JOIN m_member m ON m.mem_cd = r.mem_cd \
         LEFT JOIN ill_libmst l ON LTRIM(RTRIM(l.lib_cd)) = LTRIM(RTRIM(r.lib_cd)) \
         LEFT JOIN LibMaterials mm ON mm.Code = r.media \
         WHERE r.request_id = ?",
        &[SqlParam::Int(request_id)],
    )
    .await
}

#[derive(Deserialize)]
struct ListQuery {
    #[serde(default)]
    q: String,
    #[serde(default)]
    status: String,
    page: Option<i64>,
    size: Option<i64>,
}

async fn ill_requests(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<ListQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_parts: Vec<String> = vec!["1=1".to_string()];
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        let like = format!("%{q}%");
        where_parts.push(
            "(r.mem_cd LIKE ? OR r.title LIKE ? OR r.auth1 LIKE ? \
             OR LTRIM(RTRIM(l.lib_nm)) LIKE ? OR CAST(r.request_id AS varchar(20)) LIKE ?)"
                .to_string(),
        );
        for _ in 0..5 {
            params.push(SqlParam::Str(like.clone()));
        }
    }
    if !query.status.trim().is_empty() {
        where_parts.push("r.rqst_status = ?".to_string());
        params.push(SqlParam::Str(
            query.status.trim().chars().take(1).collect(),
        ));
    }
    let clause = where_parts.join(" AND ");
    let from_clause = "FROM ill_rqstmst r \
         LEFT JOIN m_member m ON m.mem_cd = r.mem_cd \
         LEFT JOIN ill_libmst l ON LTRIM(RTRIM(l.lib_cd)) = LTRIM(RTRIM(r.lib_cd)) \
         LEFT JOIN LibMaterials mm ON mm.Code = r.media ";
    let select_list = "SELECT CAST(r.request_id AS int) AS request_id, r.mem_cd, \
         m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, \
         r.media, mm.Description AS media_desc, r.title, r.auth1, r.auth2, \
         r.publisher, r.pub_year, r.rqst_dt, r.lib_cd, \
         LTRIM(RTRIM(l.lib_nm)) AS library, r.reminder_dt, r.rqst_status, \
         r.arrival_dt, r.issue_dt, r.recieve_dt, r.send_dt ";
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) {from_clause} WHERE {clause}"),
                &params,
                json!(0),
            )
            .await?,
    );
    let rows = conn
        .query(
            &format!(
                "{select_list} {from_clause} WHERE {clause} \
                 ORDER BY r.rqst_dt DESC, r.request_id DESC \
                 OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY"
            ),
            &params,
        )
        .await?;
    Ok(Json(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
    })))
}

async fn ill_stats(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let counts = conn
        .query(
            "SELECT ISNULL(rqst_status,'?') AS status, COUNT(*) AS total \
             FROM ill_rqstmst GROUP BY rqst_status",
            &[],
        )
        .await?;
    let mut by_status: Map<String, Value> = Map::new();
    for row in counts {
        let key = text_of(row.get("status").unwrap_or(&Value::Null))
            .trim()
            .to_string();
        by_status.insert(
            key,
            json!(int_of(row.get("total").unwrap_or(&Value::Null))),
        );
    }
    let status_count = |key: &str| -> i64 {
        by_status
            .get(key)
            .map(int_of)
            .unwrap_or(0)
    };
    let total: i64 = by_status.values().map(int_of).sum();
    let libraries = int_of(
        &conn
            .scalar_or("SELECT COUNT(*) FROM ill_libmst", &[], json!(0))
            .await?,
    );
    let lending = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM ill_extissue WHERE ISNULL(lend_book_status,'I')='I'",
                &[],
                json!(0),
            )
            .await?,
    );
    Ok(Json(json!({
        "total": total,
        "pending": status_count("P"),
        "arrived": status_count("A"),
        "issued": status_count("I"),
        "returned": status_count("R"),
        "sent": status_count("S"),
        "libraries": libraries,
        "lending": lending,
    })))
}

async fn ill_request(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(request_id): Path<i64>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let row = request_row(&mut conn, request_id)
        .await?
        .ok_or_else(|| ApiError::not_found("ILL request does not exist."))?;
    Ok(Json(row))
}

async fn create_ill_request(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let member_code = {
        let value = payload
            .get("memberCode")
            .filter(|value| truthy(value))
            .or_else(|| payload.get("mem_cd").filter(|value| truthy(value)));
        value.map(text_of).unwrap_or_default().trim().to_string()
    };
    let title = or_text(payload.get("title"), "").trim().to_string();
    if member_code.is_empty() {
        return Err(ApiError::bad_request(
            "Please select the requesting member.",
        ));
    }
    if title.is_empty() {
        return Err(ApiError::bad_request("Please enter the item title."));
    }
    let mut conn = state.db.conn().await?;
    let member = conn
        .query_one(
            "SELECT mem_cd FROM m_member WHERE mem_cd=? OR mem_id=?",
            &[
                SqlParam::Str(member_code.clone()),
                SqlParam::Str(member_code.clone()),
            ],
        )
        .await?;
    let Some(member) = member else {
        return Err(ApiError::not_found("Requesting member does not exist."));
    };
    let request_id = int_of(
        &conn
            .scalar_or(
                "SELECT ISNULL(MAX(request_id),0) FROM ill_rqstmst",
                &[],
                json!(0),
            )
            .await?,
    ) + 1;
    let media = {
        let value = or_text(payload.get("media"), "010");
        let value: String = value.trim().chars().take(3).collect();
        if value.is_empty() {
            "010".to_string()
        } else {
            value
        }
    };
    let status = {
        let value: String = or_text(payload.get("status"), "P")
            .trim()
            .chars()
            .take(1)
            .collect();
        if value.is_empty() {
            "P".to_string()
        } else {
            value
        }
    };
    let mut columns: Vec<String> = vec![
        "request_id".to_string(),
        "mem_cd".to_string(),
        "media".to_string(),
        "title".to_string(),
        "auth1".to_string(),
        "rqst_dt".to_string(),
        "rqst_status".to_string(),
    ];
    let mut values: Vec<SqlParam> = vec![
        SqlParam::Int(request_id),
        param_of(member.get("mem_cd").unwrap_or(&Value::Null)),
        SqlParam::Str(media),
        SqlParam::Str(title),
        SqlParam::Str(or_text(payload.get("author1"), "").trim().to_string()),
        date_or(payload.get("requestDate"), today()),
        SqlParam::Str(status),
    ];
    for (key, column) in REQUEST_FIELDS {
        if *key == "media" || *key == "title" {
            continue;
        }
        if columns.iter().any(|existing| existing == column) {
            continue;
        }
        if payload.get(*key).is_none() {
            continue;
        }
        if REQUEST_REQUIRED.contains(column) {
            continue;
        }
        let value = payload.get(*key).unwrap_or(&Value::Null);
        let param = if REQUEST_DATES.contains(column) {
            date_param(Some(value))
        } else {
            match value {
                Value::String(text) => SqlParam::Str(text.trim().to_string()),
                other => param_of(other),
            }
        };
        columns.push(column.to_string());
        values.push(param);
    }
    if truthy(payload.get("library").unwrap_or(&Value::Null)) {
        let lib: String = text_of(payload.get("library").unwrap_or(&Value::Null))
            .trim()
            .chars()
            .take(10)
            .collect();
        let exists = int_of(
            &conn
                .scalar_or(
                    "SELECT COUNT(*) FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?",
                    &[SqlParam::Str(lib)],
                    json!(0),
                )
                .await?,
        );
        if exists == 0 {
            return Err(ApiError::not_found(
                "The selected ILL partner library does not exist.",
            ));
        }
    }
    let column_sql = columns.join(", ");
    let placeholder_sql = crate::routes::common::placeholders(columns.len());
    conn.execute(
        &format!("INSERT INTO ill_rqstmst ({column_sql}) VALUES ({placeholder_sql})"),
        &values,
    )
    .await?;
    conn.commit().await?;
    let row = request_row(&mut conn, request_id).await?;
    Ok(Json(row.unwrap_or(Value::Null)))
}

async fn update_ill_request(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(request_id): Path<i64>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM ill_rqstmst WHERE request_id=?",
                &[SqlParam::Int(request_id)],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("ILL request does not exist."));
    }
    let mut columns: Vec<String> = Vec::new();
    let mut values: Vec<SqlParam> = Vec::new();
    for (key, column) in REQUEST_FIELDS {
        if payload.get(*key).is_none() {
            continue;
        }
        let value = payload.get(*key).unwrap_or(&Value::Null);
        let param = if REQUEST_DATES.contains(column) {
            date_param(Some(value))
        } else {
            match value {
                Value::String(text) => SqlParam::Str(text.trim().to_string()),
                other => param_of(other),
            }
        };
        columns.push(column.to_string());
        values.push(param);
    }
    if truthy(payload.get("library").unwrap_or(&Value::Null)) {
        let lib: String = text_of(payload.get("library").unwrap_or(&Value::Null))
            .trim()
            .chars()
            .take(10)
            .collect();
        let found = int_of(
            &conn
                .scalar_or(
                    "SELECT COUNT(*) FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?",
                    &[SqlParam::Str(lib)],
                    json!(0),
                )
                .await?,
        );
        if found == 0 {
            return Err(ApiError::not_found(
                "The selected ILL partner library does not exist.",
            ));
        }
    }
    let status: String = or_text(payload.get("status"), "")
        .trim()
        .to_uppercase()
        .chars()
        .take(1)
        .collect();
    let stamp = today();
    let user_name = user_of(&user);
    if status == "A" {
        if !columns.iter().any(|column| column == "arrival_dt") {
            columns.push("arrival_dt".to_string());
            values.push(date_or(payload.get("arrivalDate"), stamp));
        }
        columns.push("recieve_user_code".to_string());
        values.push(SqlParam::Str(user_name));
    } else if status == "I" {
        if !columns.iter().any(|column| column == "issue_dt") {
            columns.push("issue_dt".to_string());
            values.push(date_or(payload.get("issueDate"), stamp));
        }
        columns.push("issue_user_code".to_string());
        values.push(SqlParam::Str(user_name));
    } else if status == "R" {
        if !columns.iter().any(|column| column == "recieve_dt") {
            columns.push("recieve_dt".to_string());
            values.push(date_or(payload.get("returnDate"), stamp));
        }
        columns.push("return_user_code".to_string());
        values.push(SqlParam::Str(user_name));
    } else if status == "S" {
        if !columns.iter().any(|column| column == "send_dt") {
            columns.push("send_dt".to_string());
            values.push(date_or(payload.get("sendDate"), stamp));
        }
        columns.push("send_user_code".to_string());
        values.push(SqlParam::Str(user_name));
    }
    if !columns.is_empty() {
        let set_sql = columns
            .iter()
            .map(|column| format!("{column}=?"))
            .collect::<Vec<_>>()
            .join(", ");
        let mut params = values;
        params.push(SqlParam::Int(request_id));
        conn.execute(
            &format!("UPDATE ill_rqstmst SET {set_sql} WHERE request_id=?"),
            &params,
        )
        .await?;
        conn.commit().await?;
    }
    let row = request_row(&mut conn, request_id).await?;
    Ok(Json(row.unwrap_or(Value::Null)))
}

async fn delete_ill_request(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(request_id): Path<i64>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM ill_rqstmst WHERE request_id=?",
                &[SqlParam::Int(request_id)],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("ILL request does not exist."));
    }
    conn.execute(
        "DELETE FROM ill_rqstmst WHERE request_id=?",
        &[SqlParam::Int(request_id)],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("ILL request {request_id} deleted.")
    })))
}

#[derive(Deserialize)]
struct QQuery {
    #[serde(default)]
    q: String,
}

async fn ill_libraries(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<QQuery>,
) -> ApiResult<Json<Value>> {
    let mut sql = String::from(
        "SELECT LTRIM(RTRIM(lib_cd)) AS lib_cd, lib_nm, lib_add1, lib_add2, lib_city, \
         lib_pin, lib_phone, lib_fax, lib_email, librarian_nm, lib_cnt_prsn, \
         efct_dt_frm, efct_dt_to, agrmnt_ltr_no, remarks, \
         LTRIM(RTRIM(inst_dept_tag)) AS inst_dept_tag FROM ill_libmst",
    );
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        let like = format!("%{q}%");
        sql.push_str(
            " WHERE LTRIM(RTRIM(lib_cd)) LIKE ? OR lib_nm LIKE ? OR lib_city LIKE ? \
             OR lib_email LIKE ?",
        );
        for _ in 0..4 {
            params.push(SqlParam::Str(like.clone()));
        }
    }
    sql.push_str(" ORDER BY lib_nm");
    let mut conn = state.db.conn().await?;
    let rows = conn.query(&sql, &params).await?;
    let total = rows.len() as i64;
    Ok(Json(json!({ "items": rows, "total": total })))
}

async fn create_ill_library(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let lib_cd: String = {
        let value = payload
            .get("libCd")
            .filter(|value| truthy(value))
            .or_else(|| payload.get("lib_cd").filter(|value| truthy(value)));
        value.map(text_of).unwrap_or_default().trim().chars().take(10).collect()
    };
    let lib_nm = {
        let value = payload
            .get("libraryName")
            .filter(|value| truthy(value))
            .or_else(|| payload.get("lib_nm").filter(|value| truthy(value)));
        value.map(text_of).unwrap_or_default().trim().to_string()
    };
    let lib_add1 = {
        let value = payload
            .get("address1")
            .filter(|value| truthy(value))
            .or_else(|| payload.get("lib_add1").filter(|value| truthy(value)));
        value.map(text_of).unwrap_or_default().trim().to_string()
    };
    if lib_cd.is_empty() {
        return Err(ApiError::bad_request(
            "Please enter the partner library code.",
        ));
    }
    if lib_nm.is_empty() {
        return Err(ApiError::bad_request(
            "Please enter the partner library name.",
        ));
    }
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?",
                &[SqlParam::Str(lib_cd.clone())],
                json!(0),
            )
            .await?,
    );
    if exists != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "That partner library code is already in use.",
        ));
    }
    let effective_from = date_or(payload.get("effectiveFrom"), today());
    let effective_to = date_or(
        payload.get("effectiveTo"),
        today() + Duration::days(3650),
    );
    let institution_tag: String = or_text(payload.get("institutionTag"), "DL")
        .trim()
        .chars()
        .take(2)
        .collect();
    conn.execute(
        "INSERT INTO ill_libmst (lib_cd, lib_nm, lib_add1, lib_add2, lib_city, lib_pin, \
         lib_phone, lib_fax, lib_email, librarian_nm, lib_cnt_prsn, efct_dt_frm, efct_dt_to, \
         agrmnt_ltr_no, remarks, inst_dept_tag) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        &[
            SqlParam::Str(lib_cd.clone()),
            SqlParam::Str(lib_nm),
            SqlParam::Str(lib_add1),
            SqlParam::Str(or_text(payload.get("address2"), "").trim().to_string()),
            SqlParam::Str(or_text(payload.get("city"), "").trim().to_string()),
            SqlParam::Str(or_text(payload.get("pin"), "").trim().to_string()),
            SqlParam::Str(or_text(payload.get("phone"), "").trim().to_string()),
            SqlParam::Str(or_text(payload.get("fax"), "").trim().to_string()),
            SqlParam::Str(or_text(payload.get("email"), "").trim().to_string()),
            SqlParam::Str(or_text(payload.get("librarian"), "").trim().to_string()),
            SqlParam::Str(or_text(payload.get("contactPerson"), "").trim().to_string()),
            effective_from,
            effective_to,
            SqlParam::Str(or_text(payload.get("agreementNo"), "").trim().to_string()),
            SqlParam::Str(or_text(payload.get("remarks"), "").trim().to_string()),
            SqlParam::Str(institution_tag),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("ILL partner library {lib_cd} created.")
    })))
}

async fn update_ill_library(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(lib_cd): Path<String>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let code = lib_cd.trim().to_string();
    const MAPPING: &[(&str, &str)] = &[
        ("libraryName", "lib_nm"),
        ("address1", "lib_add1"),
        ("address2", "lib_add2"),
        ("city", "lib_city"),
        ("pin", "lib_pin"),
        ("phone", "lib_phone"),
        ("fax", "lib_fax"),
        ("email", "lib_email"),
        ("librarian", "librarian_nm"),
        ("contactPerson", "lib_cnt_prsn"),
        ("effectiveFrom", "efct_dt_frm"),
        ("effectiveTo", "efct_dt_to"),
        ("agreementNo", "agrmnt_ltr_no"),
        ("remarks", "remarks"),
        ("institutionTag", "inst_dept_tag"),
    ];
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?",
                &[SqlParam::Str(code.clone())],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("ILL partner library does not exist."));
    }
    let mut columns: Vec<String> = Vec::new();
    let mut values: Vec<SqlParam> = Vec::new();
    for (key, column) in MAPPING {
        let Some(value) = payload.get(*key) else {
            continue;
        };
        let param = if matches!(*column, "efct_dt_frm" | "efct_dt_to") {
            date_param(Some(value))
        } else {
            match value {
                Value::String(text) => SqlParam::Str(text.trim().to_string()),
                other => param_of(other),
            }
        };
        columns.push(column.to_string());
        values.push(param);
    }
    if !columns.is_empty() {
        let set_sql = columns
            .iter()
            .map(|column| format!("{column}=?"))
            .collect::<Vec<_>>()
            .join(", ");
        let mut params = values;
        params.push(SqlParam::Str(code.clone()));
        conn.execute(
            &format!(
                "UPDATE ill_libmst SET {set_sql} WHERE LTRIM(RTRIM(lib_cd))=?"
            ),
            &params,
        )
        .await?;
        conn.commit().await?;
    }
    Ok(Json(json!({
        "message": format!("ILL partner library {code} updated.")
    })))
}

async fn delete_ill_library(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(lib_cd): Path<String>,
) -> ApiResult<Json<Value>> {
    let code = lib_cd.trim().to_string();
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?",
                &[SqlParam::Str(code.clone())],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("ILL partner library does not exist."));
    }
    let used = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM ill_rqstmst WHERE LTRIM(RTRIM(lib_cd))=?",
                &[SqlParam::Str(code.clone())],
                json!(0),
            )
            .await?,
    );
    if used != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "This partner library is used by ILL requests and cannot be deleted.",
        ));
    }
    conn.execute(
        "DELETE FROM ill_librestrict WHERE LTRIM(RTRIM(lib_cd))=?",
        &[SqlParam::Str(code.clone())],
    )
    .await?;
    conn.execute(
        "DELETE FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?",
        &[SqlParam::Str(code.clone())],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("ILL partner library {code} deleted.")
    })))
}

#[derive(Deserialize)]
struct LibQuery {
    #[serde(default)]
    lib_cd: String,
}

async fn ill_restrictions(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<LibQuery>,
) -> ApiResult<Json<Value>> {
    let mut sql = String::from(
        "SELECT LTRIM(RTRIM(r.lib_cd)) AS lib_cd, LTRIM(RTRIM(r.lib_media_cd)) AS media_cd, \
         m.Description AS media, r.mx_allowed, r.fine_chrg, r.mx_days, \
         LTRIM(RTRIM(l.lib_nm)) AS library \
         FROM ill_librestrict r \
         LEFT JOIN ill_libmst l ON LTRIM(RTRIM(l.lib_cd)) = LTRIM(RTRIM(r.lib_cd)) \
         LEFT JOIN LibMaterials m ON m.Code = r.lib_media_cd",
    );
    let mut params: Vec<SqlParam> = Vec::new();
    if !query.lib_cd.trim().is_empty() {
        sql.push_str(" WHERE LTRIM(RTRIM(r.lib_cd))=?");
        params.push(SqlParam::Str(query.lib_cd.trim().to_string()));
    }
    sql.push_str(" ORDER BY l.lib_nm, m.Description");
    let mut conn = state.db.conn().await?;
    let rows = conn.query(&sql, &params).await?;
    let total = rows.len() as i64;
    Ok(Json(json!({ "items": rows, "total": total })))
}

async fn create_ill_restriction(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let lib: String = {
        let value = payload
            .get("libCd")
            .filter(|value| truthy(value))
            .or_else(|| payload.get("lib_cd").filter(|value| truthy(value)));
        value.map(text_of).unwrap_or_default().trim().chars().take(10).collect()
    };
    let media: String = {
        let value = payload
            .get("media")
            .filter(|value| truthy(value))
            .or_else(|| payload.get("media_cd").filter(|value| truthy(value)));
        value.map(text_of).unwrap_or_default().trim().chars().take(3).collect()
    };
    if lib.is_empty() || media.is_empty() {
        return Err(ApiError::bad_request(
            "Please select the partner library and material.",
        ));
    }
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?",
                &[SqlParam::Str(lib.clone())],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("ILL partner library does not exist."));
    }
    let duplicate = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM ill_librestrict \
                 WHERE LTRIM(RTRIM(lib_cd))=? AND LTRIM(RTRIM(lib_media_cd))=?",
                &[SqlParam::Str(lib.clone()), SqlParam::Str(media.clone())],
                json!(0),
            )
            .await?,
    );
    if duplicate != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "A restriction for this library and material already exists.",
        ));
    }
    conn.execute(
        "INSERT INTO ill_librestrict (lib_cd, lib_media_cd, mx_allowed, fine_chrg, mx_days) \
         VALUES (?,?,?,?,?)",
        &[
            SqlParam::Str(lib),
            SqlParam::Str(media),
            SqlParam::Int(int_of(payload.get("maxAllowed").unwrap_or(&Value::Null))),
            SqlParam::Float(float_of(payload.get("fine").unwrap_or(&Value::Null))),
            SqlParam::Int(int_of(payload.get("maxDays").unwrap_or(&Value::Null))),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": "ILL lending restriction created."
    })))
}

async fn update_ill_restriction(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path((lib_cd, media)): Path<(String, String)>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let code = lib_cd.trim().to_string();
    let media_code = media.trim().to_string();
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM ill_librestrict \
                 WHERE LTRIM(RTRIM(lib_cd))=? AND LTRIM(RTRIM(lib_media_cd))=?",
                &[
                    SqlParam::Str(code.clone()),
                    SqlParam::Str(media_code.clone()),
                ],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found(
            "ILL lending restriction does not exist.",
        ));
    }
    conn.execute(
        "UPDATE ill_librestrict SET mx_allowed=?, fine_chrg=?, mx_days=? \
         WHERE LTRIM(RTRIM(lib_cd))=? AND LTRIM(RTRIM(lib_media_cd))=?",
        &[
            SqlParam::Int(int_of(payload.get("maxAllowed").unwrap_or(&Value::Null))),
            SqlParam::Float(float_of(payload.get("fine").unwrap_or(&Value::Null))),
            SqlParam::Int(int_of(payload.get("maxDays").unwrap_or(&Value::Null))),
            SqlParam::Str(code),
            SqlParam::Str(media_code),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": "ILL lending restriction updated."
    })))
}

async fn delete_ill_restriction(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path((lib_cd, media)): Path<(String, String)>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    conn.execute(
        "DELETE FROM ill_librestrict \
         WHERE LTRIM(RTRIM(lib_cd))=? AND LTRIM(RTRIM(lib_media_cd))=?",
        &[
            SqlParam::Str(lib_cd.trim().to_string()),
            SqlParam::Str(media.trim().to_string()),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": "ILL lending restriction deleted."
    })))
}

async fn ill_lending(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<ListQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_parts: Vec<String> = vec!["1=1".to_string()];
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        let like = format!("%{q}%");
        where_parts.push(
            "(e.acc_no LIKE ? OR LTRIM(RTRIM(e.lib_cd)) LIKE ? OR l.lib_nm LIKE ? \
             OR e.rqst_ref LIKE ?)"
                .to_string(),
        );
        for _ in 0..4 {
            params.push(SqlParam::Str(like.clone()));
        }
    }
    if !query.status.trim().is_empty() {
        where_parts.push("ISNULL(e.lend_book_status,'I') = ?".to_string());
        params.push(SqlParam::Str(
            query.status.trim().chars().take(1).collect(),
        ));
    }
    let clause = where_parts.join(" AND ");
    let from_clause = "FROM ill_extissue e \
         LEFT JOIN ill_libmst l ON LTRIM(RTRIM(l.lib_cd)) = LTRIM(RTRIM(e.lib_cd)) \
         LEFT JOIN Location loc ON loc.p852 = e.acc_no";
    let select_list = format!(
        "SELECT LTRIM(RTRIM(e.lib_cd)) AS lib_cd, LTRIM(RTRIM(l.lib_nm)) AS library, \
         e.acc_no, e.rqst_dt, e.rqst_ref, e.send_dt, e.send_u_cd, e.recv_dt, \
         e.recv_u_cd, e.lend_book_status, \
         {TITLE_SQL_LOC} AS title, {AUTHOR_SQL_LOC} AS author"
    );
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) {from_clause} WHERE {clause}"),
                &params,
                json!(0),
            )
            .await?,
    );
    let rows = conn
        .query(
            &format!(
                "{select_list} {from_clause} WHERE {clause} \
                 ORDER BY e.send_dt DESC, e.acc_no \
                 OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY"
            ),
            &params,
        )
        .await?;
    Ok(Json(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
    })))
}

async fn create_ill_lending(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let lib: String = {
        let value = payload
            .get("library")
            .filter(|value| truthy(value))
            .or_else(|| payload.get("libCd").filter(|value| truthy(value)));
        value.map(text_of).unwrap_or_default().trim().chars().take(10).collect()
    };
    let acc_no = {
        let value = payload
            .get("accNo")
            .filter(|value| truthy(value))
            .or_else(|| payload.get("acc_no").filter(|value| truthy(value)));
        value.map(text_of).unwrap_or_default().trim().to_string()
    };
    if lib.is_empty() {
        return Err(ApiError::bad_request(
            "Please select the partner library.",
        ));
    }
    if acc_no.is_empty() {
        return Err(ApiError::bad_request(
            "Please enter the accession number being lent.",
        ));
    }
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM ill_libmst WHERE LTRIM(RTRIM(lib_cd))=?",
                &[SqlParam::Str(lib.clone())],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("ILL partner library does not exist."));
    }
    let copy = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM Location WHERE p852=?",
                &[SqlParam::Str(acc_no.clone())],
                json!(0),
            )
            .await?,
    );
    if copy == 0 {
        return Err(ApiError::not_found("Accession number does not exist."));
    }
    let outstanding = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM ill_extissue \
                 WHERE acc_no=? AND ISNULL(lend_book_status,'I')='I'",
                &[SqlParam::Str(acc_no.clone())],
                json!(0),
            )
            .await?,
    );
    if outstanding != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "That item is already on ILL loan.",
        ));
    }
    conn.execute(
        "INSERT INTO ill_extissue (lib_cd, acc_no, rqst_dt, rqst_ref, send_dt, send_u_cd, \
         lend_book_status) VALUES (?,?,?,?,?,?,'I')",
        &[
            SqlParam::Str(lib.clone()),
            SqlParam::Str(acc_no.clone()),
            date_or(payload.get("requestDate"), today()),
            SqlParam::Str(or_text(payload.get("reference"), "").trim().to_string()),
            date_or(payload.get("sendDate"), today()),
            SqlParam::Str(user_of(&user)),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Item {acc_no} sent to ILL partner {lib}.")
    })))
}

async fn receive_ill_lending(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(acc_no): Path<String>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let code = acc_no.trim().to_string();
    let mut conn = state.db.conn().await?;
    let row = conn
        .query_one(
            "SELECT TOP 1 * FROM ill_extissue \
             WHERE acc_no=? AND ISNULL(lend_book_status,'I')='I' \
             ORDER BY send_dt DESC",
            &[SqlParam::Str(code.clone())],
        )
        .await?;
    let Some(row) = row else {
        return Err(ApiError::not_found(
            "No outstanding ILL loan was found for that item.",
        ));
    };
    let received = date_or(payload.get("receivedDate"), today());
    conn.execute(
        "INSERT INTO ill_extissuedmp (lib_cd, acc_no, rqst_dt, send_dt, rqst_ref, send_u_cd, \
         recv_dt, recv_u_cd) VALUES (?,?,?,?,?,?,?,?)",
        &[
            param_of(row.get("lib_cd").unwrap_or(&Value::Null)),
            SqlParam::Str(code.clone()),
            param_of(row.get("rqst_dt").unwrap_or(&Value::Null)),
            param_of(row.get("send_dt").unwrap_or(&Value::Null)),
            param_of(row.get("rqst_ref").unwrap_or(&Value::Null)),
            param_of(row.get("send_u_cd").unwrap_or(&Value::Null)),
            received,
            SqlParam::Str(user_of(&user)),
        ],
    )
    .await?;
    conn.execute(
        "DELETE FROM ill_extissue WHERE acc_no=? AND lib_cd=?",
        &[
            SqlParam::Str(code.clone()),
            param_of(row.get("lib_cd").unwrap_or(&Value::Null)),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("ILL loan for item {code} received back.")
    })))
}

async fn delete_ill_lending(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(acc_no): Path<String>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    conn.execute(
        "DELETE FROM ill_extissue WHERE acc_no=?",
        &[SqlParam::Str(acc_no.trim().to_string())],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("ILL loan for item {acc_no} removed.")
    })))
}

async fn bookbank(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<ListQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_parts: Vec<String> = vec!["1=1".to_string()];
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        let like = format!("%{q}%");
        where_parts.push(
            "(b.mem_cd LIKE ? OR b.acc_no LIKE ? OR m.mem_firstnm LIKE ? OR m.mem_lstnm LIKE ?)"
                .to_string(),
        );
        for _ in 0..4 {
            params.push(SqlParam::Str(like.clone()));
        }
    }
    let clause = where_parts.join(" AND ");
    let from_clause = "FROM t_bookbankissue b \
         LEFT JOIN m_member m ON m.mem_cd = b.mem_cd \
         LEFT JOIN Location loc_b ON loc_b.p852 = b.acc_no";
    let select_list = "SELECT b.mem_cd, m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, \
         b.acc_no, b.issue_dt, b.due_dt, b.accprice, b.user_cd, \
         loc_b.Material, loc_b.p852, \
         (SELECT TOP 1 bd.FValue FROM Biblidetails bd \
          WHERE bd.RecID = loc_b.RecID AND bd.Tag = '245' AND bd.SbFld = 'a') AS title ";
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) {from_clause} WHERE {clause}"),
                &params,
                json!(0),
            )
            .await?,
    );
    let rows = conn
        .query(
            &format!(
                "{select_list} {from_clause} WHERE {clause} \
                 ORDER BY b.issue_dt DESC OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY"
            ),
            &params,
        )
        .await?;
    Ok(Json(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
    })))
}

async fn bookbank_stats(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let active = int_of(
        &conn
            .scalar_or("SELECT COUNT(*) FROM t_bookbankissue", &[], json!(0))
            .await?,
    );
    let returned = int_of(
        &conn
            .scalar_or("SELECT COUNT(*) FROM t_bookbankreturn", &[], json!(0))
            .await?,
    );
    let members = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(DISTINCT mem_cd) FROM t_bookbankissue",
                &[],
                json!(0),
            )
            .await?,
    );
    Ok(Json(json!({
        "active": active,
        "returned": returned,
        "members": members,
    })))
}

async fn bookbank_returns(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<ListQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_parts: Vec<String> = vec!["1=1".to_string()];
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        let like = format!("%{q}%");
        where_parts.push("(r.mem_cd LIKE ? OR r.acc_no LIKE ?)".to_string());
        params.push(SqlParam::Str(like.clone()));
        params.push(SqlParam::Str(like));
    }
    let clause = where_parts.join(" AND ");
    let from_clause =
        "FROM t_bookbankreturn r LEFT JOIN m_member m ON m.mem_cd = r.mem_cd";
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) {from_clause} WHERE {clause}"),
                &params,
                json!(0),
            )
            .await?,
    );
    let rows = conn
        .query(
            &format!(
                "SELECT r.mem_cd, m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, \
                 r.acc_no, r.issue_date, r.return_date, r.user_id \
                 {from_clause} WHERE {clause} \
                 ORDER BY r.return_date DESC OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY"
            ),
            &params,
        )
        .await?;
    Ok(Json(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
    })))
}

async fn issue_bookbank(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let member_code = {
        let value = payload
            .get("memCd")
            .filter(|value| truthy(value))
            .or_else(|| payload.get("mem_cd").filter(|value| truthy(value)));
        value.map(text_of).unwrap_or_default().trim().to_string()
    };
    let acc_no = {
        let value = payload
            .get("accNo")
            .filter(|value| truthy(value))
            .or_else(|| payload.get("acc_no").filter(|value| truthy(value)));
        value.map(text_of).unwrap_or_default().trim().to_string()
    };
    if member_code.is_empty() || acc_no.is_empty() {
        return Err(ApiError::bad_request(
            "Please enter the member and accession number.",
        ));
    }
    let mut conn = state.db.conn().await?;
    let member = conn
        .query_one(
            "SELECT mem_cd FROM m_member WHERE mem_cd=? OR mem_id=?",
            &[
                SqlParam::Str(member_code.clone()),
                SqlParam::Str(member_code.clone()),
            ],
        )
        .await?;
    let Some(member) = member else {
        return Err(ApiError::not_found("Member does not exist."));
    };
    let copy = conn
        .query_one(
            "SELECT p852, Price FROM Location WHERE p852=?",
            &[SqlParam::Str(acc_no.clone())],
        )
        .await?;
    let Some(copy) = copy else {
        return Err(ApiError::not_found("Accession number does not exist."));
    };
    let already = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM t_bookbankissue WHERE acc_no=?",
                &[SqlParam::Str(acc_no.clone())],
                json!(0),
            )
            .await?,
    );
    if already != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "That item is already in the book bank register.",
        ));
    }
    conn.execute(
        "INSERT INTO t_bookbankissue (mem_cd, acc_no, issue_dt, accprice, due_dt, user_cd) \
         VALUES (?,?,?,?,?,?)",
        &[
            param_of(member.get("mem_cd").unwrap_or(&Value::Null)),
            SqlParam::Str(acc_no.clone()),
            param_datetime(today()),
            SqlParam::Float(float_of(copy.get("Price").unwrap_or(&Value::Null))),
            date_or(payload.get("dueDate"), today() + Duration::days(15)),
            SqlParam::Str(user_of(&user)),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Item {acc_no} issued from the book bank to {member_code}.")
    })))
}

async fn return_bookbank(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let acc_no = {
        let value = payload
            .get("accNo")
            .filter(|value| truthy(value))
            .or_else(|| payload.get("acc_no").filter(|value| truthy(value)));
        value.map(text_of).unwrap_or_default().trim().to_string()
    };
    if acc_no.is_empty() {
        return Err(ApiError::bad_request("Please enter the accession number."));
    }
    let mut conn = state.db.conn().await?;
    let row = conn
        .query_one(
            "SELECT TOP 1 * FROM t_bookbankissue WHERE acc_no=?",
            &[SqlParam::Str(acc_no.clone())],
        )
        .await?;
    let Some(row) = row else {
        return Err(ApiError::not_found(
            "That item is not in the book bank register.",
        ));
    };
    let returned = date_or(payload.get("returnDate"), today());
    conn.execute(
        "INSERT INTO t_bookbankreturn (mem_cd, acc_no, issue_date, return_date, user_id) \
         VALUES (?,?,?,?,?)",
        &[
            param_of(row.get("mem_cd").unwrap_or(&Value::Null)),
            SqlParam::Str(acc_no.clone()),
            param_of(row.get("issue_dt").unwrap_or(&Value::Null)),
            returned,
            SqlParam::Str(user_of(&user)),
        ],
    )
    .await?;
    conn.execute(
        "DELETE FROM t_bookbankissue WHERE acc_no=?",
        &[SqlParam::Str(acc_no.clone())],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Book bank item {acc_no} returned.")
    })))
}

async fn groups(State(state): State<AppState>, AuthUser(_user): AuthUser) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let rows = conn
        .query(
            "SELECT g.GroupId, g.GroupName, g.PrivilegeList, \
             (SELECT COUNT(*) FROM m_Group mg WHERE mg.GroupID = CAST(g.GroupId AS char(10))) AS member_count, \
             (SELECT COUNT(*) FROM t_group_Issue gi WHERE gi.GroupID = CAST(g.GroupId AS char(10))) AS issue_count \
             FROM SGroup g ORDER BY g.GroupName",
            &[],
        )
        .await?;
    let total = rows.len() as i64;
    Ok(Json(json!({ "items": rows, "total": total })))
}

async fn group_members(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(group_id): Path<i64>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM SGroup WHERE GroupId=?",
                &[SqlParam::Int(group_id)],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("Circulation group does not exist."));
    }
    let rows = conn
        .query(
            "SELECT mg.GroupID, mg.SrNo, mg.mem_cd, \
             m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, \
             m.mem_status, c.ctgry_desc \
             FROM m_Group mg \
             LEFT JOIN m_member m ON m.mem_cd = mg.mem_cd \
             LEFT JOIN m_ctgry c ON c.ctgry_cd = m.mem_ctgry \
             WHERE mg.GroupID = CAST(? AS char(10)) ORDER BY mg.SrNo",
            &[SqlParam::Int(group_id)],
        )
        .await?;
    let total = rows.len() as i64;
    Ok(Json(json!({ "items": rows, "total": total })))
}

async fn add_group_member(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(group_id): Path<i64>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let member_code = {
        let value = payload
            .get("memCd")
            .filter(|value| truthy(value))
            .or_else(|| payload.get("mem_cd").filter(|value| truthy(value)));
        value.map(text_of).unwrap_or_default().trim().to_string()
    };
    if member_code.is_empty() {
        return Err(ApiError::bad_request("Please enter the member code."));
    }
    let mut conn = state.db.conn().await?;
    let group = conn
        .query_one(
            "SELECT GroupId, GroupName FROM SGroup WHERE GroupId=?",
            &[SqlParam::Int(group_id)],
        )
        .await?;
    let Some(group) = group else {
        return Err(ApiError::not_found("Circulation group does not exist."));
    };
    let member = conn
        .query_one(
            "SELECT mem_cd FROM m_member WHERE mem_cd=? OR mem_id=?",
            &[
                SqlParam::Str(member_code.clone()),
                SqlParam::Str(member_code.clone()),
            ],
        )
        .await?;
    let Some(member) = member else {
        return Err(ApiError::not_found("Member does not exist."));
    };
    let member_cd = text_of(member.get("mem_cd").unwrap_or(&Value::Null));
    let group_key = group_id.to_string();
    let duplicate = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM m_Group WHERE GroupID = CAST(? AS char(10)) AND mem_cd=?",
                &[SqlParam::Str(group_key.clone()), SqlParam::Str(member_cd.clone())],
                json!(0),
            )
            .await?,
    );
    if duplicate != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "That member is already part of this group.",
        ));
    }
    let next_no = int_of(
        &conn
            .scalar_or(
                "SELECT ISNULL(MAX(SrNo),0) FROM m_Group WHERE GroupID = CAST(? AS char(10))",
                &[SqlParam::Str(group_key.clone())],
                json!(0),
            )
            .await?,
    ) + 1;
    let group_name: String = text_of(group.get("GroupName").unwrap_or(&Value::Null))
        .chars()
        .take(50)
        .collect();
    conn.execute(
        "INSERT INTO m_Group (GroupID, GroupName, SrNo, mem_cd) VALUES (?,?,?,?)",
        &[
            SqlParam::Str(group_key),
            SqlParam::Str(group_name),
            SqlParam::Int(next_no),
            SqlParam::Str(member_cd.clone()),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Member {member_cd} added to the circulation group.")
    })))
}

async fn remove_group_member(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path((group_id, mem_cd)): Path<(i64, String)>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    conn.execute(
        "DELETE FROM m_Group WHERE GroupID = CAST(? AS char(10)) AND mem_cd=?",
        &[
            SqlParam::Str(group_id.to_string()),
            SqlParam::Str(mem_cd.trim().to_string()),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Member {mem_cd} removed from the circulation group.")
    })))
}

async fn group_issues(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(group_id): Path<i64>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let rows = conn
        .query(
            &format!(
                "SELECT gi.GroupID, gi.acc_no, gi.iss_dt, gi.due_dt, \
                 l.RecID, l.Status, l.Material, {TITLE_SQL} AS title \
                 FROM t_group_Issue gi LEFT JOIN Location l ON l.p852 = gi.acc_no \
                 WHERE gi.GroupID = CAST(? AS char(10)) ORDER BY gi.iss_dt DESC"
            ),
            &[SqlParam::Int(group_id)],
        )
        .await?;
    let total = rows.len() as i64;
    Ok(Json(json!({ "items": rows, "total": total })))
}

async fn stock_verification(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<QQuery>,
) -> ApiResult<Json<Value>> {
    let mut sql = format!(
        "SELECT sv.acc_no, sv.Found_location, sv.Original_location, \
         LTRIM(RTRIM(sv.Status)) AS Status, sv.Found, sv.Found_dt, \
         loc.RecID, loc.Material, {TITLE_SQL_LOC} AS title \
         FROM t_stockVarification sv LEFT JOIN Location loc ON loc.p852 = sv.acc_no"
    );
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        sql.push_str(" WHERE sv.acc_no LIKE ?");
        params.push(SqlParam::Str(format!("%{q}%")));
    }
    sql.push_str(" ORDER BY sv.Found_dt DESC");
    let mut conn = state.db.conn().await?;
    let rows = conn.query(&sql, &params).await?;
    let total = rows.len() as i64;
    Ok(Json(json!({ "items": rows, "total": total })))
}

async fn record_stock_verification(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let acc_no = {
        let value = payload
            .get("accNo")
            .filter(|value| truthy(value))
            .or_else(|| payload.get("acc_no").filter(|value| truthy(value)));
        value.map(text_of).unwrap_or_default().trim().to_string()
    };
    if acc_no.is_empty() {
        return Err(ApiError::bad_request("Please enter the accession number."));
    }
    let mut conn = state.db.conn().await?;
    let copy = conn
        .query_one(
            "SELECT p852, b852 FROM Location WHERE p852=?",
            &[SqlParam::Str(acc_no.clone())],
        )
        .await?;
    let Some(copy) = copy else {
        return Err(ApiError::not_found("Accession number does not exist."));
    };
    conn.execute(
        "DELETE FROM t_stockVarification WHERE acc_no=?",
        &[SqlParam::Str(acc_no.clone())],
    )
    .await?;
    let status: String = or_text(payload.get("status"), "Found")
        .trim()
        .chars()
        .take(50)
        .collect();
    let found: String = or_text(payload.get("found"), "Y")
        .trim()
        .chars()
        .take(1)
        .collect();
    conn.execute(
        "INSERT INTO t_stockVarification (acc_no, Found_location, Original_location, Status, \
         Found, Found_dt) VALUES (?,?,?,?,?,?)",
        &[
            SqlParam::Str(acc_no.clone()),
            SqlParam::Str(
                or_text(payload.get("foundLocation"), "")
                    .trim()
                    .to_string(),
            ),
            SqlParam::Str(
                text_of(copy.get("b852").unwrap_or(&Value::Null))
                    .trim()
                    .to_string(),
            ),
            SqlParam::Str(status),
            SqlParam::Str(found),
            param_datetime(today()),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Stock verification for {acc_no} recorded.")
    })))
}

async fn delete_stock_verification(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(acc_no): Path<String>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    conn.execute(
        "DELETE FROM t_stockVarification WHERE acc_no=?",
        &[SqlParam::Str(acc_no.trim().to_string())],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Stock verification for {acc_no} removed.")
    })))
}

async fn member_log(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<ListQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_parts: Vec<String> = vec!["1=1".to_string()];
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        let like = format!("%{q}%");
        where_parts.push(
            "(lg.mem_cd LIKE ? OR m.mem_firstnm LIKE ? OR m.mem_lstnm LIKE ? OR lg.Location LIKE ?)"
                .to_string(),
        );
        for _ in 0..4 {
            params.push(SqlParam::Str(like.clone()));
        }
    }
    let clause = where_parts.join(" AND ");
    let from_clause = "FROM t_memlog lg LEFT JOIN m_member m ON m.mem_cd = lg.mem_cd";
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) {from_clause} WHERE {clause}"),
                &params,
                json!(0),
            )
            .await?,
    );
    let rows = conn
        .query(
            &format!(
                "SELECT lg.LogID, lg.mem_cd, \
                 m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, \
                 lg.Login_time, lg.Logout_time, lg.Location \
                 {from_clause} WHERE {clause} \
                 ORDER BY lg.Login_time DESC OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY"
            ),
            &params,
        )
        .await?;
    Ok(Json(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
    })))
}

async fn book_transfers(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<ListQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_parts: Vec<String> = vec!["1=1".to_string()];
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        let like = format!("%{q}%");
        where_parts.push(
            "(bt.acc_no LIKE ? OR bt.source_lib LIKE ? OR bt.dest_lib LIKE ?)".to_string(),
        );
        for _ in 0..3 {
            params.push(SqlParam::Str(like.clone()));
        }
    }
    let clause = where_parts.join(" AND ");
    let from_clause =
        "FROM t_book_transfer bt LEFT JOIN Location loc ON loc.p852 = bt.acc_no";
    let select_list = format!(
        "SELECT bt.source_lib, bt.dest_lib, bt.acc_no, bt.user_cd, bt.transfer_Dt, \
         LTRIM(RTRIM(bt.Status)) AS Status, bt.return_dt, loc.RecID, loc.Material, \
         {TITLE_SQL_LOC} AS title"
    );
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) {from_clause} WHERE {clause}"),
                &params,
                json!(0),
            )
            .await?,
    );
    let rows = conn
        .query(
            &format!(
                "{select_list} {from_clause} WHERE {clause} \
                 ORDER BY bt.transfer_Dt DESC OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY"
            ),
            &params,
        )
        .await?;
    Ok(Json(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
    })))
}

async fn create_book_transfer(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let acc_no = body_alt(&payload, "accNo", "acc_no").trim().to_string();
    let source = body_alt(&payload, "sourceLib", "source_lib")
        .trim()
        .to_string();
    let dest = body_alt(&payload, "destLib", "dest_lib")
        .trim()
        .to_string();
    if acc_no.is_empty() || source.is_empty() || dest.is_empty() {
        return Err(ApiError::bad_request(
            "Please enter the accession number and both libraries.",
        ));
    }
    let mut conn = state.db.conn().await?;
    let copy = conn
        .query_one(
            "SELECT p852, Status, f852 FROM Location WHERE p852=?",
            &[SqlParam::Str(acc_no.clone())],
        )
        .await?;
    let Some(copy) = copy else {
        return Err(ApiError::not_found("Accession number does not exist."));
    };
    let status = text_of(copy.get("Status").unwrap_or(&Value::Null))
        .trim()
        .to_uppercase();
    if status != "AV" {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "Only available items can be transferred.",
        ));
    }
    conn.execute(
        "INSERT INTO t_book_transfer (source_lib, dest_lib, acc_no, user_cd, transfer_Dt, Status) \
         VALUES (?,?,?,?,?,'T')",
        &[
            SqlParam::Str(source.clone()),
            SqlParam::Str(dest.clone()),
            SqlParam::Str(acc_no.clone()),
            SqlParam::Str(user_of(&user)),
            param_datetime(today()),
        ],
    )
    .await?;
    conn.execute(
        "UPDATE Location SET f852=? WHERE p852=?",
        &[SqlParam::Str(dest.clone()), SqlParam::Str(acc_no.clone())],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Item {acc_no} transferred from {source} to {dest}.")
    })))
}

fn body_alt(payload: &Value, first: &str, second: &str) -> String {
    let value = payload
        .get(first)
        .filter(|value| truthy(value))
        .or_else(|| payload.get(second).filter(|value| truthy(value)));
    value.map(text_of).unwrap_or_default()
}

async fn return_book_transfer(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let acc_no = body_alt(&payload, "accNo", "acc_no").trim().to_string();
    let source = body_alt(&payload, "sourceLib", "source_lib")
        .trim()
        .to_string();
    let dest = body_alt(&payload, "destLib", "dest_lib")
        .trim()
        .to_string();
    if acc_no.is_empty() {
        return Err(ApiError::bad_request("Please enter the accession number."));
    }
    let mut conn = state.db.conn().await?;
    let row = conn
        .query_one(
            "SELECT TOP 1 * FROM t_book_transfer \
             WHERE acc_no=? AND LTRIM(RTRIM(Status))='T' AND return_dt IS NULL \
             ORDER BY transfer_Dt DESC",
            &[SqlParam::Str(acc_no.clone())],
        )
        .await?;
    let Some(row) = row else {
        return Err(ApiError::not_found(
            "No outstanding transfer was found for that item.",
        ));
    };
    let source_value = if source.is_empty() {
        row.get("source_lib").cloned().unwrap_or(Value::Null)
    } else {
        Value::String(source.clone())
    };
    let dest_value = if dest.is_empty() {
        row.get("dest_lib").cloned().unwrap_or(Value::Null)
    } else {
        Value::String(dest.clone())
    };
    conn.execute(
        "UPDATE t_book_transfer SET source_lib=?, dest_lib=?, user_cd=?, Status='R', return_dt=? \
         WHERE acc_no=? AND LTRIM(RTRIM(Status))='T' AND return_dt IS NULL",
        &[
            param_of(&source_value),
            param_of(&dest_value),
            SqlParam::Str(user_of(&user)),
            param_datetime(today()),
            SqlParam::Str(acc_no.clone()),
        ],
    )
    .await?;
    conn.execute(
        "UPDATE Location SET f852=? WHERE p852=?",
        &[param_of(&source_value), SqlParam::Str(acc_no.clone())],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Transfer for item {acc_no} marked returned.")
    })))
}

#[derive(Deserialize)]
struct FinesQuery {
    #[serde(default)]
    q: String,
    #[serde(default)]
    from_date: String,
    #[serde(default)]
    to_date: String,
    page: Option<i64>,
    size: Option<i64>,
}

async fn fines(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<FinesQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_parts: Vec<String> = vec!["1=1".to_string()];
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        let like = format!("%{q}%");
        where_parts.push(
            "(f.slip_no LIKE ? OR f.mem_cd LIKE ? OR f.accn_no LIKE ? \
             OR m.mem_firstnm LIKE ? OR m.mem_lstnm LIKE ?)"
                .to_string(),
        );
        for _ in 0..5 {
            params.push(SqlParam::Str(like.clone()));
        }
    }
    if !query.from_date.trim().is_empty() {
        where_parts.push("f.slip_dt >= ?".to_string());
        params.push(parse_text_param(&query.from_date));
    }
    if !query.to_date.trim().is_empty() {
        where_parts.push("f.slip_dt < DATEADD(day, 1, ?)".to_string());
        params.push(parse_text_param(&query.to_date));
    }
    let clause = where_parts.join(" AND ");
    let from_clause = "FROM t_memfine f LEFT JOIN m_member m ON m.mem_cd = f.mem_cd";
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) {from_clause} WHERE {clause}"),
                &params,
                json!(0),
            )
            .await?,
    );
    let rows = conn
        .query(
            &format!(
                "SELECT LTRIM(RTRIM(f.slip_no)) AS slip_no, f.fine_desc, f.slip_dt, f.mem_cd, \
                 m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, f.accn_no, \
                 f.iss_dt, f.ret_dt, f.fine_amt, LTRIM(RTRIM(f.user_cd)) AS user_cd \
                 {from_clause} WHERE {clause} \
                 ORDER BY f.slip_dt DESC, f.slip_no DESC \
                 OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY"
            ),
            &params,
        )
        .await?;
    Ok(Json(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
    })))
}

async fn create_fine(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let member_code = body_alt(&payload, "memCd", "mem_cd").trim().to_string();
    if member_code.is_empty() {
        return Err(ApiError::bad_request("Please enter the member code."));
    }
    let mut conn = state.db.conn().await?;
    let member = conn
        .query_one(
            "SELECT mem_cd FROM m_member WHERE mem_cd=? OR mem_id=?",
            &[
                SqlParam::Str(member_code.clone()),
                SqlParam::Str(member_code.clone()),
            ],
        )
        .await?;
    let Some(member) = member else {
        return Err(ApiError::not_found("Member does not exist."));
    };
    let row = conn
        .query_one(
            "SELECT MAX(TRY_CAST(slip_no AS INT)) AS max_no FROM t_memfine",
            &[],
        )
        .await?;
    let mut next_no = row
        .as_ref()
        .map(|row| int_of(row.get("max_no").unwrap_or(&Value::Null)))
        .unwrap_or(0)
        + 1;
    loop {
        let exists = int_of(
            &conn
                .scalar_or(
                    "SELECT COUNT(*) FROM t_memfine WHERE LTRIM(RTRIM(slip_no))=?",
                    &[SqlParam::Str(next_no.to_string())],
                    json!(0),
                )
                .await?,
        );
        if exists == 0 {
            break;
        }
        next_no += 1;
    }
    let member_cd = text_of(member.get("mem_cd").unwrap_or(&Value::Null));
    let description: String = {
        let value = or_text(payload.get("description"), "MANUAL FINE");
        value.trim().chars().take(80).collect()
    };
    conn.execute(
        "INSERT INTO t_memfine (slip_no, fine_desc, slip_dt, mem_cd, accn_no, iss_dt, ret_dt, \
         fine_amt, user_cd) VALUES (?,?,?,?,?,?,?,?,?)",
        &[
            SqlParam::Str(next_no.to_string()),
            SqlParam::Str(description),
            date_or(payload.get("slipDate"), today()),
            SqlParam::Str(member_cd.clone()),
            SqlParam::Str(
                or_text(payload.get("accNo"), "")
                    .trim()
                    .to_string(),
            ),
            date_param(payload.get("issueDate")),
            date_param(payload.get("returnDate")),
            SqlParam::Float(float_of(payload.get("amount").unwrap_or(&Value::Null))),
            SqlParam::Str(user_of(&user)),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Fine slip {next_no} recorded for member {member_cd}.")
    })))
}

async fn delete_fine(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(slip_no): Path<String>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM t_memfine WHERE LTRIM(RTRIM(slip_no))=?",
                &[SqlParam::Str(slip_no.trim().to_string())],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("Fine slip does not exist."));
    }
    conn.execute(
        "DELETE FROM t_memfine WHERE LTRIM(RTRIM(slip_no))=?",
        &[SqlParam::Str(slip_no.trim().to_string())],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Fine slip {slip_no} deleted.")
    })))
}

async fn maintenance_summary(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let rows = conn
        .query(
            "SELECT LTRIM(RTRIM(Status)) AS status, COUNT(*) AS total \
             FROM Location WHERE LTRIM(RTRIM(Status)) IN ('LO','BI','DA','MI','WI') \
             GROUP BY Status",
            &[],
        )
        .await?;
    let mut counts: Map<String, Value> = Map::new();
    for row in rows {
        let key = text_of(row.get("status").unwrap_or(&Value::Null))
            .trim()
            .to_string();
        counts.insert(
            key,
            json!(int_of(row.get("total").unwrap_or(&Value::Null))),
        );
    }
    let mut items: Vec<Value> = Vec::new();
    let mut total = 0i64;
    for (code, label) in MAINTENANCE_STATUSES {
        let value = counts.get(*code).map(int_of).unwrap_or(0);
        total += value;
        items.push(json!({
            "status": code,
            "label": label,
            "total": value,
        }));
    }
    Ok(Json(json!({ "items": items, "total": total })))
}

#[derive(Deserialize)]
struct MaintenanceQuery {
    #[serde(default = "default_maintenance_status")]
    status: String,
    #[serde(default)]
    q: String,
    page: Option<i64>,
    size: Option<i64>,
}

fn default_maintenance_status() -> String {
    "LO".to_string()
}

async fn maintenance_items(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<MaintenanceQuery>,
) -> ApiResult<Json<Value>> {
    let code = {
        let value = query.status.trim().to_uppercase();
        if value.is_empty() {
            "LO".to_string()
        } else {
            value
        }
    };
    if code != "ALL" && !MAINTENANCE_STATUSES.iter().any(|(status, _)| *status == code) {
        return Err(ApiError::bad_request("Unknown maintenance status."));
    }
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_parts: Vec<String> = Vec::new();
    let mut params: Vec<SqlParam> = Vec::new();
    if code == "ALL" {
        where_parts.push("LTRIM(RTRIM(l.Status)) IN ('LO','BI','DA','MI','WI')".to_string());
    } else {
        where_parts.push("LTRIM(RTRIM(l.Status)) = ?".to_string());
        params.push(SqlParam::Str(code.clone()));
    }
    let q = query.q.trim();
    if !q.is_empty() {
        let like = format!("%{q}%");
        where_parts.push(
            "(l.p852 LIKE ? OR l.RecID LIKE ? OR m.mem_firstnm LIKE ? \
             OR m.mem_lstnm LIKE ? OR l.k852 LIKE ?)"
                .to_string(),
        );
        for _ in 0..5 {
            params.push(SqlParam::Str(like.clone()));
        }
    }
    let clause = where_parts.join(" AND ");
    let from_clause = "FROM Location l \
         LEFT JOIN m_bkstatus bs ON LTRIM(RTRIM(bs.bk_issue_stat)) = LTRIM(RTRIM(l.Status)) \
         LEFT JOIN t_issue ti ON ti.acc_no = l.p852 \
         LEFT JOIN m_member m ON m.mem_cd = ti.mem_cd \
         OUTER APPLY (SELECT TOP 1 x.* FROM t_lost x WHERE x.acc_no = l.p852 \
                      ORDER BY x.rep_dt DESC) lo \
         OUTER APPLY (SELECT TOP 1 y.* FROM t_missing y WHERE y.bk_accno = l.p852 \
                      ORDER BY y.missing_date DESC) mi";
    let select_list = "SELECT l.p852 AS acc_no, l.RecID, LTRIM(RTRIM(l.Status)) AS status, \
         bs.status_dscr AS status_dscr, l.k852, l.m852, l.b852, l.Material, \
         l.Price, l.DateofAcq, ti.mem_cd AS issued_to, \
         m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS issued_member, \
         ti.iss_dt, ti.due_dt, lo.reason, lo.rep_dt, lo.rep_responsible, \
         lo.replace_book, lo.amount_recover, mi.missing_date, mi.found_date, \
         mi.remark AS missing_remark, \
         (SELECT TOP 1 b.FValue FROM Biblidetails b \
          WHERE b.RecID = l.RecID AND b.Tag = '245' AND b.SbFld = 'a') AS title, \
         (SELECT TOP 1 b.FValue FROM Biblidetails b \
          WHERE b.RecID = l.RecID AND b.Tag IN ('100','110','111','130') \
          AND b.SbFld = 'a' ORDER BY b.Tag) AS author";
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) {from_clause} WHERE {clause}"),
                &params,
                json!(0),
            )
            .await?,
    );
    let rows = conn
        .query(
            &format!(
                "{select_list} {from_clause} WHERE {clause} \
                 ORDER BY l.p852 OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY"
            ),
            &params,
        )
        .await?;
    let label = if code == "ALL" {
        "All".to_string()
    } else {
        MAINTENANCE_STATUSES
            .iter()
            .find(|(status, _)| *status == code)
            .map(|(_, label)| label.to_string())
            .unwrap_or_default()
    };
    Ok(Json(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
        "status": code,
        "label": label,
    })))
}

async fn update_maintenance_status(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let acc_no = body_alt(&payload, "accNo", "acc_no").trim().to_string();
    let target = or_text(payload.get("status"), "").trim().to_uppercase();
    if acc_no.is_empty() {
        return Err(ApiError::bad_request("Please enter the accession number."));
    }
    let valid = target == "AV"
        || MAINTENANCE_STATUSES.iter().any(|(status, _)| *status == target);
    if !valid {
        return Err(ApiError::bad_request("Unknown maintenance status."));
    }
    let mut conn = state.db.conn().await?;
    let copy = conn
        .query_one(
            "SELECT TOP 1 p852, RecID, LTRIM(RTRIM(Status)) AS Status \
             FROM Location WHERE p852=?",
            &[SqlParam::Str(acc_no.clone())],
        )
        .await?;
    let Some(copy) = copy else {
        return Err(ApiError::not_found("Accession number does not exist."));
    };
    let current = text_of(copy.get("Status").unwrap_or(&Value::Null))
        .trim()
        .to_uppercase();
    let now = today();
    let user_name = user_of(&user);
    if target == current {
        return Ok(Json(json!({
            "message": format!("Item {acc_no} is already marked {target}.")
        })));
    }
    let issued_states = ["IS", "AR", "IR", "ON", "OP", "GR", "IL"];
    if target == "LO" {
        if !issued_states.contains(&current.as_str()) {
            return Err(ApiError::new(
                axum::http::StatusCode::CONFLICT,
                "Only an issued or reserved item can be marked lost.",
            ));
        }
        let issue = conn
            .query_one(
                "SELECT TOP 1 mem_cd FROM t_issue WHERE acc_no=?",
                &[SqlParam::Str(acc_no.clone())],
            )
            .await?;
        let member: String = issue
            .as_ref()
            .and_then(|row| row.get("mem_cd"))
            .map(text_of)
            .unwrap_or_default()
            .trim()
            .chars()
            .take(12)
            .collect();
        let existing = int_of(
            &conn
                .scalar_or(
                    "SELECT COUNT(*) FROM t_lost WHERE acc_no=? \
                     AND ISNULL(replace_book,'N')='N' AND ISNULL(amount_recover,'N')='N'",
                    &[SqlParam::Str(acc_no.clone())],
                    json!(0),
                )
                .await?,
        );
        if existing == 0 {
            conn.execute(
                "INSERT INTO t_lost (mem_cd, acc_no, reason, rep_dt, rep_responsible, \
                 replace_book, amount_recover) VALUES (?,?,?,?,?,'N','N')",
                &[
                    SqlParam::Str(member),
                    SqlParam::Str(acc_no.clone()),
                    SqlParam::Str("LO".to_string()),
                    param_datetime(now),
                    SqlParam::Str(user_name),
                ],
            )
            .await?;
        }
        conn.execute(
            "DELETE FROM t_issue WHERE acc_no=?",
            &[SqlParam::Str(acc_no.clone())],
        )
        .await?;
        if let Some(rec_id) = copy.get("RecID") {
            if !rec_id.is_null() {
                conn.execute(
                    "DELETE FROM t_reserve WHERE record_no=?",
                    &[param_of(rec_id)],
                )
                .await?;
            }
        }
    } else if target == "MI" {
        let existing = int_of(
            &conn
                .scalar_or(
                    "SELECT COUNT(*) FROM t_missing WHERE bk_accno=? AND found_date IS NULL",
                    &[SqlParam::Str(acc_no.clone())],
                    json!(0),
                )
                .await?,
        );
        if existing == 0 {
            let member: String = or_text(payload.get("memberCode"), "")
                .trim()
                .chars()
                .take(12)
                .collect();
            let member_param = if member.is_empty() {
                SqlParam::Null
            } else {
                SqlParam::Str(member)
            };
            conn.execute(
                "INSERT INTO t_missing (missing_date, bk_accno, mem_cd_miss_rep, user_cd, \
                 issue_stat) VALUES (?,?,?,?,'MI')",
                &[
                    date_or(payload.get("reportedDate"), now),
                    SqlParam::Str(acc_no.clone()),
                    member_param,
                    SqlParam::Str(user_name.clone()),
                ],
            )
            .await?;
        }
    } else if target == "AV" {
        if issued_states.contains(&current.as_str()) {
            return Err(ApiError::new(
                axum::http::StatusCode::CONFLICT,
                "This item is issued and must be received before its status can be restored.",
            ));
        }
        if current == "LO" {
            conn.execute(
                "UPDATE t_lost SET replace_book='Y' WHERE acc_no=? \
                 AND ISNULL(replace_book,'N')='N' AND ISNULL(amount_recover,'N')='N'",
                &[SqlParam::Str(acc_no.clone())],
            )
            .await?;
        } else if current == "MI" {
            conn.execute(
                "UPDATE t_missing SET found_date=? WHERE bk_accno=? AND found_date IS NULL",
                &[param_datetime(now), SqlParam::Str(acc_no.clone())],
            )
            .await?;
        }
    }
    if truthy(payload.get("remark").unwrap_or(&Value::Null)) {
        let remark: String = text_of(payload.get("remark").unwrap_or(&Value::Null))
            .trim()
            .chars()
            .take(100)
            .collect();
        conn.execute(
            "UPDATE t_missing SET remark=? WHERE bk_accno=? AND found_date IS NULL",
            &[SqlParam::Str(remark), SqlParam::Str(acc_no.clone())],
        )
        .await?;
    }
    conn.execute(
        "UPDATE Location SET Status=? WHERE p852=?",
        &[SqlParam::Str(target.clone()), SqlParam::Str(acc_no.clone())],
    )
    .await?;
    conn.commit().await?;
    let label = if target == "AV" {
        "Available".to_string()
    } else {
        MAINTENANCE_STATUSES
            .iter()
            .find(|(status, _)| *status == target)
            .map(|(_, label)| label.to_string())
            .unwrap_or_default()
    };
    Ok(Json(json!({
        "message": format!("Item {acc_no} status changed to {label}."),
        "accNo": acc_no,
        "status": target,
    })))
}
