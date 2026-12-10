use axum::extract::{Path, Query, State};
use axum::routing::{get, post, put};
use axum::{Json, Router};
use chrono::{Datelike, Local};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::auth::AuthUser;
use crate::db::SqlParam;
use crate::error::{ApiError, ApiResult};
use crate::routes::common::{
    body_text, float_of, int_of, param_datetime, parse_date, placeholders, text_of, truthy,
};
use crate::AppState;

const REQUEST_EDIT: &[(&str, &str)] = &[
    ("date", "a_r_date"),
    ("department", "a_r_dept_cd"),
    ("requestedBy", "a_r_nm"),
    ("status", "a_r_status"),
    ("title", "a_r_title"),
    ("author", "a_r_author"),
    ("publisher", "a_r_pub_cd"),
    ("budget", "a_r_budget_cd"),
    ("price", "a_r_price"),
    ("currency", "a_r_currency_cd"),
    ("edition", "a_r_edition"),
    ("year", "a_r_year"),
    ("isbn", "a_r_isbn"),
    ("requestCopies", "a_r_request_copy"),
    ("approvedCopies", "a_r_appr_copy"),
    ("approvedDate", "a_r_appr_dt"),
    ("approvedBy", "a_r_appr_by"),
    ("poNo", "a_r_po_no"),
    ("poDate", "a_r_po_dt"),
    ("remark", "a_r_remark"),
    ("supplier", "a_r_sup_cd"),
];
const REQUEST_DATES: &[&str] = &["a_r_date", "a_r_appr_dt", "a_r_po_dt", "a_r_rej_dt", "a_r_onappr_dt"];

const ORDER_EDIT: &[(&str, &str)] = &[
    ("supplier", "a_o_sup_cd"),
    ("poDate", "a_o_po_dt"),
    ("expectedDate", "a_o_exp_dt"),
    ("amount", "a_o_tot_rem"),
    ("status", "a_o_status"),
    ("supplierAddress1", "a_o_s_add1"),
    ("supplierAddress2", "a_o_s_add2"),
    ("supplierCity", "a_o_s_city"),
    ("supplierState", "a_o_s_state"),
    ("supplierCountry", "a_o_s_country"),
    ("supplierPin", "a_o_s_pin"),
    ("supplierEmail", "a_o_s_email"),
    ("poNoText", "a_o_po_no1"),
];
const ORDER_DATES: &[&str] = &["a_o_po_dt", "a_o_exp_dt", "a_o_last_rem"];

const VENDOR_EDIT: &[(&str, &str)] = &[
    ("code", "a_s_cd"),
    ("name", "a_s_name"),
    ("address1", "a_s_add1"),
    ("address2", "a_s_add2"),
    ("city", "a_s_city"),
    ("state", "a_s_state"),
    ("country", "a_s_country"),
    ("pin", "a_s_pin"),
    ("contactPerson", "a_s_cont_per"),
    ("email", "a_s_email"),
    ("phone", "a_s_phone"),
    ("fax", "a_s_fax"),
    ("status", "a_s_status"),
    ("remark", "a_s_remark"),
];

const BUDGET_EDIT: &[(&str, &str)] = &[
    ("budgetHead", "budget_head"),
    ("year1", "a_b_year1"),
    ("year2", "a_b_year2"),
    ("openingBalance", "a_b_op_bal"),
    ("allotted", "a_b_amt"),
    ("expended", "a_b_exp_amt"),
    ("raised", "a_b_poraised_amt"),
    ("effectiveDate", "a_b_effective_date"),
    ("remarks", "a_b_remarks"),
];
const BUDGET_DATES: &[&str] = &["a_b_effective_date"];

const REQUEST_FIELDS: &str = "
    r.a_r_no, r.a_r_date, r.a_r_dept_cd, r.a_r_nm, r.a_r_status,
    r.a_r_title, r.a_r_author, r.a_r_pub_cd, r.a_r_budget_cd,
    r.a_r_price, r.a_r_currency_cd, r.a_r_edition, r.a_r_year,
    r.a_r_isbn, r.a_r_request_copy, r.a_r_appr_copy, r.a_r_po_no,
    r.a_r_po_dt, r.a_r_appr_dt, r.a_r_appr_by, r.a_r_remark,
    s.a_status_dscr
";

const ACQ_POLICY: crate::auth::PrivilegePolicy = crate::auth::PrivilegePolicy {
    read_ranges: &[(100, 199)],
    read_codes: &["920", "961", "962", "990"],
    write_ranges: &[(100, 199)],
    write_codes: &["920", "961"],
};

pub fn router(state: AppState) -> Router<AppState> {
    Router::new()
        .route("/api/acquisition/requests", get(requests).post(create_request))
        .route(
            "/api/acquisition/requests/{request_no}",
            get(request_detail).put(update_request),
        )
        .route("/api/acquisition/orders", get(orders).post(create_order))
        .route(
            "/api/acquisition/orders/{po_no}",
            get(order_detail).put(update_order),
        )
        .route("/api/acquisition/vendors", get(vendors).post(create_vendor))
        .route("/api/acquisition/vendors/{code}", put(update_vendor))
        .route("/api/acquisition/budgets", get(budgets).post(create_budget))
        .route("/api/acquisition/budgets/{code}", put(update_budget))
        .route("/api/acquisition/accessioning", get(accessioning))
        .route("/api/acquisition/invoices", get(invoices).post(create_invoice))
        .route("/api/acquisition/payments", post(create_payment))
        .route("/api/acquisition/stats", get(stats))
        .route_layer(axum::middleware::from_fn_with_state(
            (state, ACQ_POLICY),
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

/// ``payload.get(key) or fallback`` as a string, before ``.strip()``.
fn or_text(value: Option<&Value>, fallback: &str) -> String {
    match value {
        Some(value) if truthy(value) => text_of(value),
        _ => fallback.to_string(),
    }
}

/// Python ``int(value or default)``.
fn int_or(value: Option<&Value>, default: i64) -> i64 {
    match value {
        Some(value) if truthy(value) => int_of(value),
        _ => default,
    }
}

/// Python ``float(value or default)``.
fn float_or(value: Option<&Value>, default: f64) -> f64 {
    match value {
        Some(value) if truthy(value) => float_of(value),
        _ => default,
    }
}

fn values_of(
    payload: &Value,
    mapping: &[(&str, &str)],
    dates: &[&str],
) -> (Vec<String>, Vec<SqlParam>) {
    let mut columns = Vec::new();
    let mut values = Vec::new();
    for (key, column) in mapping {
        let Some(raw) = payload.get(*key) else {
            continue;
        };
        let param = if dates.contains(column) {
            match parse_date(raw) {
                Some(date) => param_datetime(date),
                None => SqlParam::Null,
            }
        } else {
            match raw {
                Value::String(text) => SqlParam::Str(text.trim().to_string()),
                other => param_of(other),
            }
        };
        columns.push(column.to_string());
        values.push(param);
    }
    (columns, values)
}

fn append_default(
    columns: &mut Vec<String>,
    values: &mut Vec<SqlParam>,
    column: &str,
    value: SqlParam,
) {
    if !columns.iter().any(|existing| existing == column) {
        columns.push(column.to_string());
        values.push(value);
    }
}

async fn request_detail_payload(state: &AppState, request_no: i64) -> ApiResult<Value> {
    let mut conn = state.db.conn().await?;
    conn.query_one(
        &format!(
            "SELECT {REQUEST_FIELDS} FROM a_request r \
             LEFT JOIN a_requeststatus s ON s.a_status_code = r.a_r_status \
             WHERE r.a_r_no = ?"
        ),
        &[SqlParam::Int(request_no)],
    )
    .await?
    .ok_or_else(|| ApiError::not_found("Acquisition request does not exist."))
}

async fn order_detail_payload(state: &AppState, po_no: i64) -> ApiResult<Value> {
    let mut conn = state.db.conn().await?;
    let mut row = conn
        .query_one(
            "SELECT o.*, s.a_s_name AS supplier FROM a_ordermaster o \
             LEFT JOIN a_supplier_detail s ON s.a_s_cd = o.a_o_sup_cd WHERE o.a_o_po_no=?",
            &[SqlParam::Int(po_no)],
        )
        .await?
        .ok_or_else(|| ApiError::not_found("Purchase order does not exist."))?;
    let items = conn
        .query(
            "SELECT d.a_r_no, d.a_o_price, d.a_o_ordered_copy, d.a_o_totalreceived_copy, \
             d.a_o_pending_copy, d.a_o_paid_copies, d.a_r_status, r.a_r_title, r.a_r_author \
             FROM a_order d LEFT JOIN a_request r ON r.a_r_no=d.a_r_no WHERE d.a_o_po_no=?",
            &[SqlParam::Int(po_no)],
        )
        .await?;
    if let Some(object) = row.as_object_mut() {
        object.insert("items".to_string(), Value::Array(items));
    }
    Ok(row)
}

async fn vendors_payload(state: &AppState, q: &str, page: i64, size: i64) -> ApiResult<Value> {
    let page = page.max(1);
    let size = size.clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_sql = String::new();
    let mut params: Vec<SqlParam> = Vec::new();
    let q = q.trim();
    if !q.is_empty() {
        where_sql = "WHERE (a_s_name LIKE ? OR a_s_cd LIKE ? OR ISNULL(a_s_city,'') LIKE ?)"
            .to_string();
        let like = format!("%{q}%");
        params = vec![
            SqlParam::Str(like.clone()),
            SqlParam::Str(like.clone()),
            SqlParam::Str(like),
        ];
    }
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) FROM a_supplier_detail {where_sql}"),
                &params,
                json!(0),
            )
            .await?,
    );
    let mut list_params = params;
    list_params.push(SqlParam::Int(offset));
    list_params.push(SqlParam::Int(size));
    let rows = conn
        .query(
            &format!(
                "SELECT a_s_cd, a_s_spl, a_s_status, a_s_name, a_s_add1, a_s_add2, \
                 a_s_city, a_s_state, a_s_country, a_s_pin, a_s_cont_per, \
                 a_s_email, a_s_phone, a_s_fax, a_s_remark \
                 FROM a_supplier_detail {where_sql} \
                 ORDER BY a_s_name \
                 OFFSET ? ROWS FETCH NEXT ? ROWS ONLY"
            ),
            &list_params,
        )
        .await?;
    Ok(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
    }))
}

#[derive(Deserialize)]
struct RequestsQuery {
    #[serde(default)]
    status: String,
    #[serde(default)]
    q: String,
    page: Option<i64>,
    size: Option<i64>,
}

async fn requests(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<RequestsQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let mut where_parts: Vec<String> = Vec::new();
    let mut params: Vec<SqlParam> = Vec::new();
    let status = query.status.trim();
    if !status.is_empty() {
        where_parts.push("r.a_r_status = ?".to_string());
        params.push(SqlParam::Str(status.to_string()));
    }
    let q = query.q.trim();
    if !q.is_empty() {
        where_parts.push(
            "(r.a_r_title LIKE ? OR r.a_r_author LIKE ? OR r.a_r_nm LIKE ? \
             OR CAST(r.a_r_no AS varchar(20)) LIKE ? OR ISNULL(r.a_r_isbn,'') LIKE ?)"
                .to_string(),
        );
        let like = format!("%{q}%");
        for _ in 0..5 {
            params.push(SqlParam::Str(like.clone()));
        }
    }
    let clause = if where_parts.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", where_parts.join(" AND "))
    };
    let offset = (page - 1) * size;
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) FROM a_request r {clause}"),
                &params,
                json!(0),
            )
            .await?,
    );
    let mut list_params = params;
    list_params.push(SqlParam::Int(offset));
    list_params.push(SqlParam::Int(size));
    let rows = conn
        .query(
            &format!(
                "SELECT {REQUEST_FIELDS} \
                 FROM a_request r \
                 LEFT JOIN a_requeststatus s ON s.a_status_code = r.a_r_status \
                 {clause} \
                 ORDER BY r.a_r_date DESC, r.a_r_no DESC \
                 OFFSET ? ROWS FETCH NEXT ? ROWS ONLY"
            ),
            &list_params,
        )
        .await?;
    let summary = conn
        .query(
            "SELECT r.a_r_status, s.a_status_dscr, COUNT(*) AS total \
             FROM a_request r LEFT JOIN a_requeststatus s ON s.a_status_code = r.a_r_status \
             GROUP BY r.a_r_status, s.a_status_dscr ORDER BY r.a_r_status",
            &[],
        )
        .await?;
    Ok(Json(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
        "summary": summary,
    })))
}

#[derive(Deserialize)]
struct OrdersQuery {
    #[serde(default)]
    q: String,
    page: Option<i64>,
    size: Option<i64>,
}

async fn orders(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<OrdersQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(50).clamp(1, 200);
    let offset = (page - 1) * size;
    let mut where_sql = String::new();
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        where_sql = "WHERE (o.a_o_po_no LIKE ? OR o.a_o_sup_cd LIKE ? OR ISNULL(s.a_s_name,'') LIKE ?)"
            .to_string();
        let like = format!("%{q}%");
        params = vec![
            SqlParam::Str(like.clone()),
            SqlParam::Str(like.clone()),
            SqlParam::Str(like),
        ];
    }
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!(
                    "SELECT COUNT(*) FROM a_ordermaster o \
                     LEFT JOIN a_supplier_detail s ON s.a_s_cd = o.a_o_sup_cd {where_sql}"
                ),
                &params,
                json!(0),
            )
            .await?,
    );
    let mut list_params = params;
    list_params.push(SqlParam::Int(offset));
    list_params.push(SqlParam::Int(size));
    let rows = conn
        .query(
            &format!(
                "SELECT o.a_o_po_no, o.a_o_sup_cd, o.a_o_po_dt, o.a_o_exp_dt, \
                        o.a_o_tot_rem, o.a_o_last_rem, o.a_o_status, \
                        s.a_s_name AS supplier, \
                        (SELECT COUNT(*) FROM a_order d WHERE d.a_o_po_no = o.a_o_po_no) AS items, \
                        (SELECT ISNULL(SUM(d.a_o_ordered_copy),0) FROM a_order d \
                          WHERE d.a_o_po_no = o.a_o_po_no) AS orderedCopies, \
                        (SELECT ISNULL(SUM(d.a_o_totalreceived_copy),0) FROM a_order d \
                          WHERE d.a_o_po_no = o.a_o_po_no) AS receivedCopies \
                 FROM a_ordermaster o \
                 LEFT JOIN a_supplier_detail s ON s.a_s_cd = o.a_o_sup_cd \
                 {where_sql} \
                 ORDER BY o.a_o_po_dt DESC \
                 OFFSET ? ROWS FETCH NEXT ? ROWS ONLY"
            ),
            &list_params,
        )
        .await?;
    Ok(Json(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
    })))
}

#[derive(Deserialize)]
struct VendorsQuery {
    #[serde(default)]
    q: String,
    page: Option<i64>,
    size: Option<i64>,
}

async fn vendors(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<VendorsQuery>,
) -> ApiResult<Json<Value>> {
    let payload = vendors_payload(
        &state,
        &query.q,
        query.page.unwrap_or(1),
        query.size.unwrap_or(100),
    )
    .await?;
    Ok(Json(payload))
}

async fn budgets(State(state): State<AppState>, AuthUser(_user): AuthUser) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let rows = conn
        .query(
            "SELECT a_b_budget_code, budget_head, a_b_year1, a_b_year2, a_b_op_bal, \
             a_b_amt, a_b_exp_amt, a_b_poraised_amt, a_b_effective_date, a_b_remarks \
             FROM a_budget ORDER BY a_b_year1 DESC, budget_head",
            &[],
        )
        .await?;
    Ok(Json(json!({ "items": rows })))
}

async fn request_detail(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(request_no): Path<i64>,
) -> ApiResult<Json<Value>> {
    Ok(Json(request_detail_payload(&state, request_no).await?))
}

async fn create_request(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    if body_text(&payload, "title").is_empty() {
        return Err(ApiError::bad_request("Please enter the title."));
    }
    let mut conn = state.db.conn().await?;
    let number = int_of(
        &conn
            .scalar_or(
                "SELECT ISNULL(MAX(a_r_no),0) FROM a_request",
                &[],
                json!(0),
            )
            .await?,
    ) + 1;
    let (mut columns, mut values) = values_of(&payload, REQUEST_EDIT, REQUEST_DATES);
    let request_date = match payload.get("date") {
        Some(value) => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => param_datetime(Local::now().naive_local()),
        },
        None => param_datetime(Local::now().naive_local()),
    };
    let department = {
        let value = or_text(payload.get("department"), " ");
        let value = value.trim().to_string();
        if value.is_empty() {
            " ".to_string()
        } else {
            value
        }
    };
    let status = {
        let value = or_text(payload.get("status"), "N");
        let value = value.trim().to_string();
        if value.is_empty() {
            "N".to_string()
        } else {
            value
        }
    };
    let title = or_text(payload.get("title"), "").trim().to_string();
    append_default(&mut columns, &mut values, "a_r_no", SqlParam::Int(number));
    append_default(&mut columns, &mut values, "a_r_date", request_date);
    append_default(
        &mut columns,
        &mut values,
        "a_r_dept_cd",
        SqlParam::Str(department),
    );
    append_default(
        &mut columns,
        &mut values,
        "a_r_status",
        SqlParam::Str(status),
    );
    append_default(
        &mut columns,
        &mut values,
        "a_r_title",
        SqlParam::Str(title),
    );
    let column_sql = columns.join(", ");
    let placeholder_sql = placeholders(columns.len());
    conn.execute(
        &format!("INSERT INTO a_request ({column_sql}) VALUES ({placeholder_sql})"),
        &values,
    )
    .await?;
    conn.commit().await?;
    drop(conn);
    Ok(Json(request_detail_payload(&state, number).await?))
}

async fn update_request(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(request_no): Path<i64>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM a_request WHERE a_r_no=?",
                &[SqlParam::Int(request_no)],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("Acquisition request does not exist."));
    }
    let (columns, values) = values_of(&payload, REQUEST_EDIT, REQUEST_DATES);
    if !columns.is_empty() {
        let set_sql = columns
            .iter()
            .map(|column| format!("{column}=?"))
            .collect::<Vec<_>>()
            .join(", ");
        let mut params = values;
        params.push(SqlParam::Int(request_no));
        conn.execute(
            &format!("UPDATE a_request SET {set_sql} WHERE a_r_no=?"),
            &params,
        )
        .await?;
        conn.commit().await?;
    }
    drop(conn);
    Ok(Json(request_detail_payload(&state, request_no).await?))
}

async fn order_detail(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(po_no): Path<i64>,
) -> ApiResult<Json<Value>> {
    Ok(Json(order_detail_payload(&state, po_no).await?))
}

async fn create_order(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    if body_text(&payload, "supplier").is_empty() {
        return Err(ApiError::bad_request("Please select a vendor."));
    }
    let mut conn = state.db.conn().await?;
    let po_no = int_of(
        &conn
            .scalar_or(
                "SELECT ISNULL(MAX(a_o_po_no),0) FROM a_ordermaster",
                &[],
                json!(0),
            )
            .await?,
    ) + 1;
    let (mut columns, mut values) = values_of(&payload, ORDER_EDIT, ORDER_DATES);
    let supplier = body_text(&payload, "supplier");
    let po_date = match payload.get("poDate") {
        Some(value) => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => param_datetime(Local::now().naive_local()),
        },
        None => param_datetime(Local::now().naive_local()),
    };
    let status = {
        let value = or_text(payload.get("status"), "N");
        let value = value.trim().to_string();
        if value.is_empty() {
            "N".to_string()
        } else {
            value
        }
    };
    append_default(&mut columns, &mut values, "a_o_po_no", SqlParam::Int(po_no));
    append_default(
        &mut columns,
        &mut values,
        "a_o_sup_cd",
        SqlParam::Str(supplier),
    );
    append_default(&mut columns, &mut values, "a_o_po_dt", po_date);
    append_default(
        &mut columns,
        &mut values,
        "a_o_status",
        SqlParam::Str(status),
    );
    let column_sql = columns.join(", ");
    let placeholder_sql = placeholders(columns.len());
    conn.execute(
        &format!("INSERT INTO a_ordermaster ({column_sql}) VALUES ({placeholder_sql})"),
        &values,
    )
    .await?;
    if let Some(Value::Array(items)) = payload.get("items") {
        for item in items {
            let request_no = int_or(item.get("requestNo"), 0);
            let price = float_or(item.get("price"), 0.0);
            let copies = int_or(item.get("copies"), 1);
            conn.execute(
                "INSERT INTO a_order (a_r_no, a_o_po_no, a_o_price, a_o_ordered_copy, \
                 a_o_totalreceived_copy, a_o_pending_copy, a_o_paid_copies, a_r_status) \
                 VALUES (?, ?, ?, ?, 0, ?, 0, ?)",
                &[
                    SqlParam::Int(request_no),
                    SqlParam::Int(po_no),
                    SqlParam::Float(price),
                    SqlParam::Int(copies),
                    SqlParam::Int(copies),
                    SqlParam::Str("O".to_string()),
                ],
            )
            .await?;
        }
    }
    conn.commit().await?;
    drop(conn);
    Ok(Json(order_detail_payload(&state, po_no).await?))
}

async fn update_order(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(po_no): Path<i64>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM a_ordermaster WHERE a_o_po_no=?",
                &[SqlParam::Int(po_no)],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("Purchase order does not exist."));
    }
    let (columns, values) = values_of(&payload, ORDER_EDIT, ORDER_DATES);
    if !columns.is_empty() {
        let set_sql = columns
            .iter()
            .map(|column| format!("{column}=?"))
            .collect::<Vec<_>>()
            .join(", ");
        let mut params = values;
        params.push(SqlParam::Int(po_no));
        conn.execute(
            &format!("UPDATE a_ordermaster SET {set_sql} WHERE a_o_po_no=?"),
            &params,
        )
        .await?;
    }
    if let Some(Value::Array(items)) = payload.get("items") {
        for item in items {
            let request_no = int_or(item.get("requestNo"), 0);
            let price = float_or(item.get("price"), 0.0);
            let copies = int_or(item.get("copies"), 1);
            let existing = conn
                .query_one(
                    "SELECT COUNT(*) AS total FROM a_order WHERE a_o_po_no=? AND a_r_no=?",
                    &[SqlParam::Int(po_no), SqlParam::Int(request_no)],
                )
                .await?;
            let found = existing
                .as_ref()
                .map(|row| int_of(row.get("total").unwrap_or(&Value::Null)))
                .unwrap_or(0);
            if found != 0 {
                conn.execute(
                    "UPDATE a_order SET a_o_price=?, a_o_ordered_copy=?, a_o_pending_copy=? \
                     WHERE a_o_po_no=? AND a_r_no=?",
                    &[
                        SqlParam::Float(price),
                        SqlParam::Int(copies),
                        SqlParam::Int(copies),
                        SqlParam::Int(po_no),
                        SqlParam::Int(request_no),
                    ],
                )
                .await?;
            } else {
                conn.execute(
                    "INSERT INTO a_order (a_r_no, a_o_po_no, a_o_price, a_o_ordered_copy, \
                     a_o_totalreceived_copy, a_o_pending_copy, a_o_paid_copies, a_r_status) \
                     VALUES (?, ?, ?, ?, 0, ?, 0, 'O')",
                    &[
                        SqlParam::Int(request_no),
                        SqlParam::Int(po_no),
                        SqlParam::Float(price),
                        SqlParam::Int(copies),
                        SqlParam::Int(copies),
                    ],
                )
                .await?;
            }
        }
    }
    conn.commit().await?;
    drop(conn);
    Ok(Json(order_detail_payload(&state, po_no).await?))
}

async fn create_vendor(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let code = body_text(&payload, "code");
    if code.is_empty() {
        return Err(ApiError::bad_request("Please enter the vendor code."));
    }
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM a_supplier_detail WHERE a_s_cd=?",
                &[SqlParam::Str(code.clone())],
                json!(0),
            )
            .await?,
    );
    if exists != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "That vendor code is already in use.",
        ));
    }
    let (mut columns, mut values) = values_of(&payload, VENDOR_EDIT, &[]);
    let status = {
        let value = or_text(payload.get("status"), "A");
        let value = value.trim().to_string();
        if value.is_empty() {
            "A".to_string()
        } else {
            value
        }
    };
    append_default(
        &mut columns,
        &mut values,
        "a_s_cd",
        SqlParam::Str(code.clone()),
    );
    append_default(
        &mut columns,
        &mut values,
        "a_s_status",
        SqlParam::Str(status),
    );
    let column_sql = columns.join(", ");
    let placeholder_sql = placeholders(columns.len());
    conn.execute(
        &format!("INSERT INTO a_supplier_detail ({column_sql}) VALUES ({placeholder_sql})"),
        &values,
    )
    .await?;
    conn.commit().await?;
    drop(conn);
    let payload = vendors_payload(&state, &code, 1, 10).await?;
    let item = payload
        .get("items")
        .and_then(Value::as_array)
        .and_then(|items| items.first())
        .cloned()
        .ok_or_else(|| ApiError::internal("Vendor does not exist."))?;
    Ok(Json(item))
}

async fn update_vendor(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(code): Path<String>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let code = code.trim().to_string();
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM a_supplier_detail WHERE a_s_cd=?",
                &[SqlParam::Str(code.clone())],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("Vendor does not exist."));
    }
    let (mut columns, mut values) = values_of(&payload, VENDOR_EDIT, &[]);
    if let Some(index) = columns.iter().position(|column| column == "code") {
        columns.remove(index);
        values.remove(0);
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
            &format!("UPDATE a_supplier_detail SET {set_sql} WHERE a_s_cd=?"),
            &params,
        )
        .await?;
        conn.commit().await?;
    }
    drop(conn);
    let payload = vendors_payload(&state, &code, 1, 10).await?;
    let item = payload
        .get("items")
        .and_then(Value::as_array)
        .and_then(|items| items.first())
        .cloned()
        .ok_or_else(|| ApiError::not_found("Vendor does not exist."))?;
    Ok(Json(item))
}

async fn create_budget(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let code = int_of(
        &conn
            .scalar_or(
                "SELECT ISNULL(MAX(a_b_budget_code),0) FROM a_budget",
                &[],
                json!(0),
            )
            .await?,
    ) + 1;
    let now = Local::now();
    let (mut columns, mut values) = values_of(&payload, BUDGET_EDIT, BUDGET_DATES);
    let year1 = or_text(payload.get("year1"), &now.year().to_string())
        .trim()
        .to_string();
    let year2 = or_text(payload.get("year2"), &(now.year() + 1).to_string())
        .trim()
        .to_string();
    let budget_head = {
        let value = or_text(payload.get("budgetHead"), "General");
        let value = value.trim().to_string();
        if value.is_empty() {
            "General".to_string()
        } else {
            value
        }
    };
    append_default(
        &mut columns,
        &mut values,
        "a_b_budget_code",
        SqlParam::Int(code),
    );
    append_default(
        &mut columns,
        &mut values,
        "a_group_id",
        SqlParam::Int(int_of(payload.get("groupId").unwrap_or(&Value::Null))),
    );
    append_default(
        &mut columns,
        &mut values,
        "a_b_year1",
        SqlParam::Str(year1),
    );
    append_default(
        &mut columns,
        &mut values,
        "a_b_year2",
        SqlParam::Str(year2),
    );
    append_default(
        &mut columns,
        &mut values,
        "budget_head",
        SqlParam::Str(budget_head),
    );
    let column_sql = columns.join(", ");
    let placeholder_sql = placeholders(columns.len());
    conn.execute(
        &format!("INSERT INTO a_budget ({column_sql}) VALUES ({placeholder_sql})"),
        &values,
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "budgetCode": code,
        "message": format!("Budget {code} created."),
    })))
}

async fn update_budget(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(code): Path<i64>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM a_budget WHERE a_b_budget_code=?",
                &[SqlParam::Int(code)],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("Budget does not exist."));
    }
    let (columns, values) = values_of(&payload, BUDGET_EDIT, BUDGET_DATES);
    if !columns.is_empty() {
        let set_sql = columns
            .iter()
            .map(|column| format!("{column}=?"))
            .collect::<Vec<_>>()
            .join(", ");
        let mut params = values;
        params.push(SqlParam::Int(code));
        conn.execute(
            &format!("UPDATE a_budget SET {set_sql} WHERE a_b_budget_code=?"),
            &params,
        )
        .await?;
        conn.commit().await?;
    }
    Ok(Json(json!({
        "budgetCode": code,
        "message": format!("Budget {code} updated."),
    })))
}

#[derive(Deserialize)]
struct AccessioningQuery {
    #[serde(default)]
    q: String,
    from_date: Option<String>,
    to_date: Option<String>,
    page: Option<i64>,
    size: Option<i64>,
}

async fn accessioning(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<AccessioningQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_parts: Vec<String> = Vec::new();
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        where_parts.push(
            "(l.p852 LIKE ? OR \
             (SELECT TOP 1 b.FValue FROM Biblidetails b WHERE b.RecID=l.RecID AND b.Tag='245' AND b.SbFld='a') \
             LIKE ?)"
                .to_string(),
        );
        let like = format!("%{q}%");
        params.push(SqlParam::Str(like.clone()));
        params.push(SqlParam::Str(like));
    }
    if let Some(from_date) = &query.from_date {
        if !from_date.is_empty() {
            where_parts.push("l.DateofAcq >= ?".to_string());
            params.push(SqlParam::Str(from_date.clone()));
        }
    }
    if let Some(to_date) = &query.to_date {
        if !to_date.is_empty() {
            where_parts.push("l.DateofAcq <= ?".to_string());
            params.push(SqlParam::Str(to_date.clone()));
        }
    }
    let clause = if where_parts.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", where_parts.join(" AND "))
    };
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) FROM Location l {clause}"),
                &params,
                json!(0),
            )
            .await?,
    );
    let mut list_params = params;
    list_params.push(SqlParam::Int(offset));
    list_params.push(SqlParam::Int(size));
    let rows = conn
        .query(
            &format!(
                "SELECT l.p852 AS acc_no, l.RecID, l.k852, l.m852, l.a852, l.b852, l.c852, \
                        l.Status, l.Material, l.Price, l.DateofAcq, l.Supplier, l.InvoiceNo, \
                        l.InvoiceDate, l.Budget, l.Department, \
                        (SELECT TOP 1 b.FValue FROM Biblidetails b \
                          WHERE b.RecID=l.RecID AND b.Tag='245' AND b.SbFld='a') AS title \
                 FROM Location l {clause} \
                 ORDER BY l.DateofAcq DESC, l.p852 DESC \
                 OFFSET ? ROWS FETCH NEXT ? ROWS ONLY"
            ),
            &list_params,
        )
        .await?;
    Ok(Json(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
    })))
}

async fn invoices(State(state): State<AppState>, AuthUser(_user): AuthUser) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let rows = conn
        .query(
            "SELECT Supplier, InvoiceNo, InvoiceDate, COUNT(*) AS copies, \
             SUM(TRY_CAST(Price AS money)) AS amount \
             FROM Location WHERE ISNULL(InvoiceNo,'') <> '' \
             GROUP BY Supplier, InvoiceNo, InvoiceDate ORDER BY InvoiceDate DESC",
            &[],
        )
        .await?;
    let payments = conn
        .query(
            "SELECT a_p_pay_id, a_p_ref_no, a_p_amount, a_p_cheque_no, a_p_cheque_dt, \
             a_p_bank, a_p_branch, a_p_pay_type FROM a_payment ORDER BY a_p_cheque_dt DESC",
            &[],
        )
        .await?;
    Ok(Json(json!({ "items": rows, "payments": payments })))
}

async fn create_payment(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let amount = payload.get("amount").cloned().unwrap_or(Value::Null);
    let missing_amount = amount.is_null()
        || matches!(&amount, Value::String(text) if text.is_empty());
    if missing_amount {
        return Err(ApiError::bad_request("Please enter the payment amount."));
    }
    let cheque_no = body_text(&payload, "chequeNo");
    if cheque_no.is_empty() {
        return Err(ApiError::bad_request(
            "Please enter the cheque / reference number.",
        ));
    }
    let mut conn = state.db.conn().await?;
    let pay_id = int_of(
        &conn
            .scalar_or(
                "SELECT ISNULL(MAX(a_p_pay_id),0) FROM a_payment",
                &[],
                json!(0),
            )
            .await?,
    ) + 1;
    let cheque_date = match payload.get("chequeDate") {
        Some(value) => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => param_datetime(Local::now().naive_local()),
        },
        None => param_datetime(Local::now().naive_local()),
    };
    let pay_type = {
        let value = or_text(payload.get("payType"), "Cheque");
        value.trim().to_string()
    };
    conn.execute(
        "INSERT INTO a_payment (a_p_pay_id, a_p_ref_no, a_p_amount, a_p_cheque_no, \
         a_p_cheque_dt, a_p_branch, a_p_pay_type, a_p_bank, a_p_bk_charges) \
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        &[
            SqlParam::Int(pay_id),
            SqlParam::Str(body_text(&payload, "refNo")),
            SqlParam::Float(float_of(&amount)),
            SqlParam::Str(cheque_no),
            cheque_date,
            SqlParam::Str(body_text(&payload, "branch")),
            SqlParam::Str(pay_type),
            SqlParam::Str(body_text(&payload, "bank")),
            SqlParam::Float(float_or(payload.get("bankCharges"), 0.0)),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "payId": pay_id,
        "message": format!("Payment {pay_id} recorded."),
    })))
}

async fn create_invoice(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let invoice_no = body_text(&payload, "invoiceNo");
    if invoice_no.is_empty() {
        return Err(ApiError::bad_request("Please enter the invoice number."));
    }
    let po_no = int_of(payload.get("poNo").unwrap_or(&Value::Null));
    if po_no == 0 {
        return Err(ApiError::bad_request(
            "Please enter the purchase order number.",
        ));
    }
    let mut conn = state.db.conn().await?;
    let invoice_id = int_of(
        &conn
            .scalar_or(
                "SELECT ISNULL(MAX(a_i_id),0) FROM a_invoice",
                &[],
                json!(0),
            )
            .await?,
    ) + 1;
    let net = float_or(payload.get("netAmount"), 0.0);
    let misc = float_or(payload.get("misc"), 0.0);
    let invoice_date = match payload.get("invoiceDate") {
        Some(value) => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => param_datetime(Local::now().naive_local()),
        },
        None => param_datetime(Local::now().naive_local()),
    };
    let process_date = match payload.get("processDate") {
        Some(value) => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => SqlParam::Null,
        },
        None => SqlParam::Null,
    };
    conn.execute(
        "INSERT INTO a_invoice (a_i_id, a_i_no, a_i_ref_no, a_i_dt, a_i_proc_dt, \
         a_i_netamount, a_i_misc, a_i_total, a_i_po_no, a_i_pay_type, a_i_pay_note, a_i_misc_budget) \
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        &[
            SqlParam::Int(invoice_id),
            SqlParam::Str(invoice_no.clone()),
            SqlParam::Str(body_text(&payload, "refNo")),
            invoice_date,
            process_date,
            SqlParam::Float(net),
            SqlParam::Float(misc),
            SqlParam::Float(net + misc),
            SqlParam::Int(po_no),
            SqlParam::Str(body_text(&payload, "payType")),
            SqlParam::Str(body_text(&payload, "note")),
            SqlParam::Str(body_text(&payload, "miscBudget")),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "invoiceId": invoice_id,
        "message": format!("Invoice {invoice_no} recorded."),
    })))
}

async fn stats(State(state): State<AppState>, AuthUser(_user): AuthUser) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let mut counts = Vec::new();
    for (key, sql) in [
        ("requests", "SELECT COUNT(*) FROM a_request"),
        (
            "approved",
            "SELECT COUNT(*) FROM a_request WHERE a_r_status='A'",
        ),
        (
            "ordered",
            "SELECT COUNT(*) FROM a_request WHERE a_r_status='D'",
        ),
        (
            "received",
            "SELECT COUNT(*) FROM a_request WHERE a_r_status='I'",
        ),
        ("vendors", "SELECT COUNT(*) FROM a_supplier_detail"),
        ("orders", "SELECT COUNT(*) FROM a_ordermaster"),
    ] {
        let value = int_of(&conn.scalar_or(sql, &[], json!(0)).await?);
        counts.push((key, value));
    }
    let mut object = serde_json::Map::new();
    for (key, value) in counts {
        object.insert(key.to_string(), json!(value));
    }
    Ok(Json(Value::Object(object)))
}
