use std::time::Duration;

use axum::extract::{Path, Query, State};
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::Local;
use serde::Deserialize;
use serde_json::{json, Value};

use crate::auth::AuthUser;
use crate::db::SqlParam;
use crate::error::{ApiError, ApiResult};
use crate::routes::common::{int_of, param_datetime, parse_date, placeholders, text_of, truthy};
use crate::AppState;

const TITLE_EDIT: &[(&str, &str)] = &[
    ("title", "s_title"),
    ("abbreviated", "s_abr_title"),
    ("acquisitionType", "s_ty_acqu"),
    ("bound", "s_bound"),
    ("annualIndex", "s_annual_idx"),
    ("direct", "s_direct"),
    ("university", "s_university"),
    ("inflibnet", "s_inflibnet"),
    ("requestCopies", "s_req_copy"),
    ("approvedCopies", "s_appr_copy"),
    ("pricePerIssue", "s_priceperissue"),
    ("conversionRate", "s_conv_rate"),
    ("issn", "s_issn"),
    ("coden", "s_coden"),
    ("classNo", "s_class_cd"),
    ("publisherCode", "s_pub_cd"),
    ("supplierCode", "s_sup_cd"),
    ("department", "s_dept_cd"),
    ("frequency", "s_freq_cd"),
    ("price", "s_price"),
    ("currency", "s_currency"),
    ("status", "s_status"),
    ("firstYear", "s_first_year"),
    ("edition", "s_edition"),
    ("publisherCity", "s_pub_city"),
    ("url", "s_url"),
    ("location", "s_location"),
    ("language", "s_lan_cd"),
    ("startDate", "s_st_dt"),
    ("endDate", "s_en_dt"),
    ("startVolume", "s_st_vol"),
    ("startIssue", "s_st_iss"),
    ("endVolume", "s_en_vol"),
    ("endIssue", "s_en_iss"),
    ("issuesPerVolume", "s_iss_per_vol"),
    ("leadTime", "s_leadtime"),
    ("mode", "s_mode"),
    ("budget", "s_buget_cd"),
    ("country", "s_country"),
    ("publisherCountry", "s_pub_country"),
    ("supplierCity", "s_sup_city"),
    ("supplierCountry", "s_sup_country"),
    ("code", "s_code"),
    ("orderNo", "s_order_no"),
    ("invoiceNo", "s_inv_no"),
    ("note", "s_note"),
];
const TITLE_DATES: &[&str] = &["s_first_year", "s_st_dt", "s_en_dt"];

const SUBSCRIPTION_EDIT: &[(&str, &str)] = &[
    ("orderDate", "s_order_dt"),
    ("type", "s_type"),
    ("cancelled", "s_cancel"),
    ("orderType", "s_order_type"),
    ("remark", "s_remark"),
    ("cancelDate", "s_cancel_dt"),
    ("supplier", "s_sup_cd"),
    ("supplierCity", "s_sup_city"),
    ("supplierCountry", "s_sup_country"),
    ("pubSup", "s_pubsup"),
    ("cancelRemark", "s_canremark"),
    ("invoiceStatus", "s_invstatus"),
    ("orderPrice", "s_order_price"),
];
const SUBSCRIPTION_DATES: &[&str] = &["s_order_dt", "s_cancel_dt"];

const REQUEST_EDIT: &[(&str, &str)] = &[
    ("date", "s_r_date"),
    ("department", "s_r_dept_cd"),
    ("requestedBy", "s_r_nm"),
    ("status", "s_r_status"),
    ("fromDate", "s_r_from_dt"),
    ("toDate", "s_r_to_dt"),
    ("title", "s_r_title"),
    ("publisher", "s_r_pub_cd"),
    ("supplier", "s_r_sup_cd"),
    ("budget", "s_r_budget_cd"),
    ("price", "s_r_price"),
    ("currency", "s_r_currency_cd"),
    ("conversionRate", "s_r_conv_rate"),
    ("discount", "s_r_discount"),
    ("postage", "s_r_post_amt"),
    ("approvedCopies", "s_r_appr_copy"),
    ("approvedDate", "s_r_appr_dt"),
    ("approvedBy", "s_r_appr_by"),
    ("remark", "s_r_remark"),
    ("publisherCity", "s_r_pub_city"),
    ("publisherCountry", "s_r_pub_country"),
    ("requestCopies", "s_r_req_copy"),
    ("issn", "s_r_issn"),
    ("frequency", "s_r_freq_cd"),
    ("subject", "s_r_sub_cd"),
    ("edition", "s_r_edition"),
];
const REQUEST_DATES: &[&str] = &["s_r_date", "s_r_from_dt", "s_r_to_dt", "s_r_appr_dt"];

const BINDING_EDIT: &[(&str, &str)] = &[
    ("bindingNo", "s_b_no"),
    ("binderCode", "s_b_binder_cd"),
    ("budget", "s_b_budget_cd"),
    ("price", "s_b_price"),
    ("setPrice", "s_b_set_price"),
    ("orderNo", "s_b_order_no"),
    ("sendDate", "s_b_send_dt"),
    ("expectedDate", "s_b_exp_dt"),
    ("receivedDate", "s_b_rcpt_dt"),
    ("bindingType", "s_b_bindtype"),
    ("accessionNo", "s_b_access_no"),
    ("remark", "s_b_remark"),
    ("location", "s_b_location"),
    ("startPage", "s_b_stpg"),
    ("endPage", "s_b_enpg"),
    ("classNo", "s_b_class_cd"),
    ("index", "s_b_index"),
];
const BINDING_DATES: &[&str] = &["s_b_send_dt", "s_b_exp_dt", "s_b_rcpt_dt", "s_b_access_dt"];

const ITEM_EDIT: &[(&str, &str)] = &[
    ("name", "s_s_nm"),
    ("startDate", "s_st_dt"),
    ("startVolume", "s_st_vol"),
    ("startIssue", "s_st_iss"),
    ("endDate", "s_en_dt"),
    ("endVolume", "s_en_vol"),
    ("endIssue", "s_en_iss"),
    ("mode", "s_mode"),
    ("copies", "s_copy"),
    ("cancel", "s_cancel"),
    ("status", "s_status"),
    ("cancelDate", "s_cancel_dt"),
    ("requestNo", "s_req_no"),
    ("price", "s_price"),
];
const ITEM_DATES: &[&str] = &["s_st_dt", "s_en_dt", "s_cancel_dt"];

const SERIALS_POLICY: crate::auth::PrivilegePolicy = crate::auth::PrivilegePolicy {
    read_ranges: &[(400, 499), (950, 954)],
    read_codes: &["992"],
    write_ranges: &[(400, 499)],
    write_codes: &[],
};

pub fn router(state: AppState) -> Router<AppState> {
    Router::new()
        .route("/api/serials/titles", get(titles).post(create_title))
        .route(
            "/api/serials/titles/{rec_id}",
            get(title_detail).put(update_title).delete(delete_title),
        )
        .route(
            "/api/serials/subscriptions",
            get(subscriptions).post(create_subscription),
        )
        .route(
            "/api/serials/subscriptions/{order_no}",
            get(subscription_detail).put(update_subscription),
        )
        .route(
            "/api/serials/subscriptions/{order_no}/items",
            post(add_subscription_item),
        )
        .route(
            "/api/serials/subscriptions/{order_no}/items/{rec_id}",
            axum::routing::delete(remove_subscription_item),
        )
        .route(
            "/api/serials/suggestions",
            get(suggestions).post(create_suggestion),
        )
        .route(
            "/api/serials/suggestions/{request_no}",
            get(suggestion_detail)
                .put(update_suggestion)
                .delete(delete_suggestion),
        )
        .route("/api/serials/checkin", get(checkin).post(create_checkin))
        .route(
            "/api/serials/checkin/{srno}",
            axum::routing::put(update_checkin).delete(delete_checkin),
        )
        .route("/api/serials/bindings", get(bindings).post(create_binding))
        .route(
            "/api/serials/bindings/{srno}",
            axum::routing::put(update_binding).delete(delete_binding),
        )
        .route("/api/serials/billing", get(billing))
        .route(
            "/api/serials/billing/invoices",
            post(create_billing_invoice),
        )
        .route(
            "/api/serials/billing/payments",
            post(create_billing_payment),
        )
        .route("/api/serials/holdings", get(holdings))
        .route("/api/serials/suppliers", get(suppliers))
        .route("/api/serials/frequencies", get(frequencies))
        .route("/api/serials/stats", get(stats))
        .route_layer(axum::middleware::from_fn_with_state(
            (state, SERIALS_POLICY),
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

async fn title_detail_payload(state: &AppState, rec_id: &str) -> ApiResult<Value> {
    let mut conn = state.db.conn().await?;
    let mut row = conn
        .query_one(
            "SELECT s.*, f.s_f_nm AS frequency, d.a_s_name AS supplier \
             FROM s_mst s LEFT JOIN s_frequency f ON f.s_f_cd=s.s_freq_cd \
             LEFT JOIN s_supplier_detail d ON d.a_s_cd=s.s_sup_cd WHERE s.s_recid=?",
            &[SqlParam::Str(rec_id.to_string())],
        )
        .await?
        .ok_or_else(|| ApiError::not_found("Serial title does not exist."))?;
    let schedule = conn
        .query(
            "SELECT TOP 25 * FROM s_schedule WHERE s_s_recid=? ORDER BY s_s_srno DESC",
            &[SqlParam::Str(rec_id.to_string())],
        )
        .await?;
    if let Some(object) = row.as_object_mut() {
        object.insert("schedule".to_string(), Value::Array(schedule));
    }
    Ok(row)
}

async fn subscription_detail_payload(state: &AppState, order_no: &str) -> ApiResult<Value> {
    let mut conn = state.db.conn().await?;
    let mut row = conn
        .query_one(
            "SELECT s.*, d.a_s_name AS supplier FROM s_subscription s \
             LEFT JOIN s_supplier_detail d ON d.a_s_cd=s.s_sup_cd WHERE s.s_order_no=?",
            &[SqlParam::Str(order_no.to_string())],
        )
        .await?
        .ok_or_else(|| ApiError::not_found("Subscription does not exist."))?;
    let items = conn
        .query(
            "SELECT d.*, m.s_title FROM s_subdetail d LEFT JOIN s_mst m ON m.s_recid=d.s_recid \
             WHERE d.s_order_no=?",
            &[SqlParam::Str(order_no.to_string())],
        )
        .await?;
    if let Some(object) = row.as_object_mut() {
        object.insert("items".to_string(), Value::Array(items));
    }
    Ok(row)
}

async fn suggestion_detail_payload(state: &AppState, request_no: i64) -> ApiResult<Value> {
    let mut conn = state.db.conn().await?;
    conn.query_one(
        "SELECT * FROM s_request WHERE s_r_no=?",
        &[SqlParam::Int(request_no)],
    )
    .await?
    .ok_or_else(|| ApiError::not_found("Serial suggestion does not exist."))
}

#[derive(Deserialize)]
struct PageQuery {
    #[serde(default)]
    q: String,
    page: Option<i64>,
    size: Option<i64>,
}

async fn titles(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<PageQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_sql = String::new();
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        where_sql = "WHERE (s.s_title LIKE ? OR s.s_issn LIKE ? OR s.s_abr_title LIKE ? OR s.s_code LIKE ?)"
            .to_string();
        let like = format!("%{q}%");
        for _ in 0..4 {
            params.push(SqlParam::Str(like.clone()));
        }
    }
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) FROM s_mst s {where_sql}"),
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
                "SELECT s.s_recid, s.s_title, s.s_abr_title, s.s_issn, s.s_coden, \
                        s.s_class_cd, s.s_pub_cd, s.s_sup_cd, s.s_dept_cd, \
                        s.s_freq_cd, s.s_price, s.s_currency, s.s_status, \
                        s.s_first_year, s.s_edition, s.s_pub_city, s.s_url, \
                        f.s_f_nm AS frequency, \
                        d.a_s_name AS supplier \
                 FROM s_mst s \
                 LEFT JOIN s_frequency f ON f.s_f_cd = s.s_freq_cd \
                 LEFT JOIN s_supplier_detail d ON d.a_s_cd = s.s_sup_cd \
                 {where_sql} \
                 ORDER BY s.s_title \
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

async fn subscriptions(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<PageQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_sql = String::new();
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        where_sql = "WHERE (s.s_order_no LIKE ? OR s.s_sup_cd LIKE ? OR ISNULL(d.a_s_name,'') LIKE ?)"
            .to_string();
        let like = format!("%{q}%");
        for _ in 0..3 {
            params.push(SqlParam::Str(like.clone()));
        }
    }
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!(
                    "SELECT COUNT(*) FROM s_subscription s \
                     LEFT JOIN s_supplier_detail d ON d.a_s_cd = s.s_sup_cd {where_sql}"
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
                "SELECT s.s_order_no, s.s_order_dt, s.s_type, s.s_cancel, s.s_order_type, \
                        s.s_remark, s.s_sup_cd, s.s_order_price, s.s_invstatus, \
                        d.a_s_name AS supplier, \
                        (SELECT COUNT(*) FROM s_subdetail x WHERE x.s_order_no = s.s_order_no) AS items \
                 FROM s_subscription s \
                 LEFT JOIN s_supplier_detail d ON d.a_s_cd = s.s_sup_cd \
                 {where_sql} \
                 ORDER BY s.s_order_dt DESC \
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

async fn title_detail(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(rec_id): Path<String>,
) -> ApiResult<Json<Value>> {
    Ok(Json(title_detail_payload(&state, &rec_id).await?))
}

async fn create_title(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    if or_text(payload.get("title"), "").trim().is_empty() {
        return Err(ApiError::bad_request("Please enter the journal title."));
    }
    let mut conn = state.db.conn().await?;
    let mut rec_id = or_text(payload.get("recId"), "").trim().to_string();
    if rec_id.is_empty() {
        let maximum = int_of(
            &conn
                .scalar_or(
                    "SELECT ISNULL(MAX(TRY_CAST(SUBSTRING(s_recid,2,10) AS int)),0) \
                     FROM s_mst WHERE s_recid LIKE 'S%'",
                    &[],
                    json!(0),
                )
                .await?,
        );
        rec_id = format!("S{:04}", maximum + 1);
    }
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM s_mst WHERE s_recid=?",
                &[SqlParam::Str(rec_id.clone())],
                json!(0),
            )
            .await?,
    );
    if exists != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "That serial record id is already in use.",
        ));
    }
    let (mut columns, mut values) = values_of(&payload, TITLE_EDIT, TITLE_DATES);
    let title = or_text(payload.get("title"), "").trim().to_string();
    append_default(
        &mut columns,
        &mut values,
        "s_recid",
        SqlParam::Str(rec_id.clone()),
    );
    append_default(
        &mut columns,
        &mut values,
        "s_title",
        SqlParam::Str(title),
    );
    let column_sql = columns.join(", ");
    let placeholder_sql = placeholders(columns.len());
    conn.execute(
        &format!("INSERT INTO s_mst ({column_sql}) VALUES ({placeholder_sql})"),
        &values,
    )
    .await?;
    conn.commit().await?;
    drop(conn);
    Ok(Json(title_detail_payload(&state, &rec_id).await?))
}

async fn update_title(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(rec_id): Path<String>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM s_mst WHERE s_recid=?",
                &[SqlParam::Str(rec_id.clone())],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("Serial title does not exist."));
    }
    let (columns, values) = values_of(&payload, TITLE_EDIT, TITLE_DATES);
    if !columns.is_empty() {
        let set_sql = columns
            .iter()
            .map(|column| format!("{column}=?"))
            .collect::<Vec<_>>()
            .join(", ");
        let mut params = values;
        params.push(SqlParam::Str(rec_id.clone()));
        conn.execute(
            &format!("UPDATE s_mst SET {set_sql} WHERE s_recid=?"),
            &params,
        )
        .await?;
        conn.commit().await?;
    }
    drop(conn);
    Ok(Json(title_detail_payload(&state, &rec_id).await?))
}

async fn delete_title(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(rec_id): Path<String>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let attached = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM s_subdetail WHERE s_recid=?",
                &[SqlParam::Str(rec_id.clone())],
                json!(0),
            )
            .await?,
    );
    if attached != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "This title is attached to a subscription.",
        ));
    }
    conn.execute(
        "DELETE FROM s_schedule WHERE s_s_recid=?",
        &[SqlParam::Str(rec_id.clone())],
    )
    .await?;
    conn.execute(
        "DELETE FROM s_mst WHERE s_recid=?",
        &[SqlParam::Str(rec_id.clone())],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Serial title {rec_id} deleted.")
    })))
}

async fn subscription_detail(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(order_no): Path<String>,
) -> ApiResult<Json<Value>> {
    Ok(Json(
        subscription_detail_payload(&state, &order_no).await?,
    ))
}

async fn create_subscription(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let mut order_no = or_text(payload.get("orderNo"), "").trim().to_string();
    if order_no.is_empty() {
        let maximum = int_of(
            &conn
                .scalar_or(
                    "SELECT COUNT(*) FROM s_subscription",
                    &[],
                    json!(0),
                )
                .await?,
        ) + 1;
        order_no = format!("SUB/{maximum:05}");
    }
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM s_subscription WHERE s_order_no=?",
                &[SqlParam::Str(order_no.clone())],
                json!(0),
            )
            .await?,
    );
    if exists != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "That subscription order number is already in use.",
        ));
    }
    let (mut columns, mut values) = values_of(&payload, SUBSCRIPTION_EDIT, SUBSCRIPTION_DATES);
    let order_date = match payload.get("orderDate") {
        Some(value) => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => param_datetime(Local::now().naive_local()),
        },
        None => param_datetime(Local::now().naive_local()),
    };
    let cancel = {
        let value = or_text(payload.get("cancelled"), "N");
        let value = value.trim().to_string();
        if value.is_empty() {
            "N".to_string()
        } else {
            value
        }
    };
    let order_type = {
        let value = or_text(payload.get("orderType"), "F");
        let value = value.trim().to_string();
        if value.is_empty() {
            "F".to_string()
        } else {
            value
        }
    };
    let invoice_status = {
        let value = or_text(payload.get("invoiceStatus"), "N");
        let value = value.trim().to_string();
        if value.is_empty() {
            "N".to_string()
        } else {
            value
        }
    };
    append_default(
        &mut columns,
        &mut values,
        "s_order_no",
        SqlParam::Str(order_no.clone()),
    );
    append_default(&mut columns, &mut values, "s_order_dt", order_date);
    append_default(
        &mut columns,
        &mut values,
        "s_cancel",
        SqlParam::Str(cancel),
    );
    append_default(
        &mut columns,
        &mut values,
        "s_order_type",
        SqlParam::Str(order_type),
    );
    append_default(
        &mut columns,
        &mut values,
        "s_invstatus",
        SqlParam::Str(invoice_status),
    );
    let column_sql = columns.join(", ");
    let placeholder_sql = placeholders(columns.len());
    conn.execute(
        &format!("INSERT INTO s_subscription ({column_sql}) VALUES ({placeholder_sql})"),
        &values,
    )
    .await?;
    conn.commit().await?;
    drop(conn);
    Ok(Json(
        subscription_detail_payload(&state, &order_no).await?,
    ))
}

async fn update_subscription(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(order_no): Path<String>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM s_subscription WHERE s_order_no=?",
                &[SqlParam::Str(order_no.clone())],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("Subscription does not exist."));
    }
    let (columns, values) = values_of(&payload, SUBSCRIPTION_EDIT, SUBSCRIPTION_DATES);
    if !columns.is_empty() {
        let set_sql = columns
            .iter()
            .map(|column| format!("{column}=?"))
            .collect::<Vec<_>>()
            .join(", ");
        let mut params = values;
        params.push(SqlParam::Str(order_no.clone()));
        conn.execute(
            &format!("UPDATE s_subscription SET {set_sql} WHERE s_order_no=?"),
            &params,
        )
        .await?;
        conn.commit().await?;
    }
    drop(conn);
    Ok(Json(
        subscription_detail_payload(&state, &order_no).await?,
    ))
}

async fn add_subscription_item(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(order_no): Path<String>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let rec_id = or_text(payload.get("recId"), "").trim().to_string();
    if rec_id.is_empty() {
        return Err(ApiError::bad_request("Please select the serial title."));
    }
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM s_subscription WHERE s_order_no=?",
                &[SqlParam::Str(order_no.clone())],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("Subscription does not exist."));
    }
    let title = conn
        .query_one(
            "SELECT s_title FROM s_mst WHERE s_recid=?",
            &[SqlParam::Str(rec_id.clone())],
        )
        .await?;
    let Some(title) = title else {
        return Err(ApiError::not_found("Serial title does not exist."));
    };
    let duplicate = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM s_subdetail WHERE s_order_no=? AND s_recid=?",
                &[SqlParam::Str(order_no.clone()), SqlParam::Str(rec_id.clone())],
                json!(0),
            )
            .await?,
    );
    if duplicate != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "That title is already part of this subscription.",
        ));
    }
    let (mut columns, mut values) = values_of(&payload, ITEM_EDIT, ITEM_DATES);
    let name = {
        let raw = if truthy(payload.get("name").unwrap_or(&Value::Null)) {
            text_of(payload.get("name").unwrap_or(&Value::Null))
        } else if truthy(title.get("s_title").unwrap_or(&Value::Null)) {
            text_of(title.get("s_title").unwrap_or(&Value::Null))
        } else {
            String::new()
        };
        raw.trim().to_string()
    };
    let copies = match payload.get("copies") {
        Some(value) if truthy(value) => int_of(value),
        _ => 1,
    };
    let cancel = {
        let value = or_text(payload.get("cancel"), "N");
        let value = value.trim().to_string();
        if value.is_empty() {
            "N".to_string()
        } else {
            value
        }
    };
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
        "s_order_no",
        SqlParam::Str(order_no.clone()),
    );
    append_default(
        &mut columns,
        &mut values,
        "s_recid",
        SqlParam::Str(rec_id.clone()),
    );
    append_default(
        &mut columns,
        &mut values,
        "s_s_nm",
        SqlParam::Str(name),
    );
    append_default(&mut columns, &mut values, "s_copy", SqlParam::Int(copies));
    append_default(
        &mut columns,
        &mut values,
        "s_cancel",
        SqlParam::Str(cancel),
    );
    append_default(
        &mut columns,
        &mut values,
        "s_status",
        SqlParam::Str(status),
    );
    let column_sql = columns.join(", ");
    let placeholder_sql = placeholders(columns.len());
    conn.execute(
        &format!("INSERT INTO s_subdetail ({column_sql}) VALUES ({placeholder_sql})"),
        &values,
    )
    .await?;
    conn.commit().await?;
    drop(conn);
    Ok(Json(
        subscription_detail_payload(&state, &order_no).await?,
    ))
}

async fn remove_subscription_item(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path((order_no, rec_id)): Path<(String, String)>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    conn.execute(
        "DELETE FROM s_subdetail WHERE s_order_no=? AND s_recid=?",
        &[SqlParam::Str(order_no.clone()), SqlParam::Str(rec_id)],
    )
    .await?;
    conn.commit().await?;
    drop(conn);
    Ok(Json(
        subscription_detail_payload(&state, &order_no).await?,
    ))
}

async fn suggestions(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<PageQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_sql = String::new();
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        where_sql =
            "WHERE (r.s_r_title LIKE ? OR r.s_r_no LIKE ? OR ISNULL(r.s_r_issn,'') LIKE ?)"
                .to_string();
        let like = format!("%{q}%");
        for _ in 0..3 {
            params.push(SqlParam::Str(like.clone()));
        }
    }
    let mut conn = state.db.conn().await?;
    let total = int_of(
        &conn
            .scalar_or(
                &format!("SELECT COUNT(*) FROM s_request r {where_sql}"),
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
                "SELECT r.*, d.a_s_name AS supplier FROM s_request r \
                 LEFT JOIN s_supplier_detail d ON d.a_s_cd=r.s_r_sup_cd {where_sql} \
                 ORDER BY r.s_r_date DESC, r.s_r_no DESC \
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

async fn suggestion_detail(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(request_no): Path<i64>,
) -> ApiResult<Json<Value>> {
    Ok(Json(
        suggestion_detail_payload(&state, request_no).await?,
    ))
}

async fn create_suggestion(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    if or_text(payload.get("title"), "").trim().is_empty() {
        return Err(ApiError::bad_request("Please enter the journal title."));
    }
    let mut conn = state.db.conn().await?;
    let number = int_of(
        &conn
            .scalar_or(
                "SELECT ISNULL(MAX(s_r_no),0) FROM s_request",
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
    let title = or_text(payload.get("title"), "").trim().to_string();
    append_default(&mut columns, &mut values, "s_r_no", SqlParam::Int(number));
    append_default(&mut columns, &mut values, "s_r_date", request_date);
    append_default(
        &mut columns,
        &mut values,
        "s_r_title",
        SqlParam::Str(title),
    );
    let column_sql = columns.join(", ");
    let placeholder_sql = placeholders(columns.len());
    conn.execute(
        &format!("INSERT INTO s_request ({column_sql}) VALUES ({placeholder_sql})"),
        &values,
    )
    .await?;
    conn.commit().await?;
    drop(conn);
    Ok(Json(suggestion_detail_payload(&state, number).await?))
}

async fn update_suggestion(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(request_no): Path<i64>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM s_request WHERE s_r_no=?",
                &[SqlParam::Int(request_no)],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("Serial suggestion does not exist."));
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
            &format!("UPDATE s_request SET {set_sql} WHERE s_r_no=?"),
            &params,
        )
        .await?;
        conn.commit().await?;
    }
    drop(conn);
    Ok(Json(suggestion_detail_payload(&state, request_no).await?))
}

async fn delete_suggestion(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(request_no): Path<i64>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    conn.execute(
        "DELETE FROM s_request WHERE s_r_no=?",
        &[SqlParam::Int(request_no)],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Serial suggestion {request_no} deleted.")
    })))
}

#[derive(Deserialize)]
struct CheckinQuery {
    #[serde(default)]
    q: String,
    #[serde(default)]
    status: String,
    page: Option<i64>,
    size: Option<i64>,
}

async fn checkin(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<CheckinQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_parts: Vec<String> = Vec::new();
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        where_parts.push(
            "(s.s_s_recid LIKE ? OR m.s_title LIKE ? OR s.s_s_vol LIKE ? OR s.s_s_iss LIKE ?)"
                .to_string(),
        );
        let like = format!("%{q}%");
        for _ in 0..4 {
            params.push(SqlParam::Str(like.clone()));
        }
    }
    if !query.status.trim().is_empty() {
        where_parts.push("s.s_s_status = ?".to_string());
        params.push(SqlParam::Str(query.status.clone()));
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
                &format!(
                    "SELECT COUNT(*) FROM s_schedule s \
                     LEFT JOIN s_mst m ON m.s_recid=s.s_s_recid {clause}"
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
                "SELECT s.*, m.s_title FROM s_schedule s \
                 LEFT JOIN s_mst m ON m.s_recid=s.s_s_recid \
                 {clause} ORDER BY s.s_s_exp_dt DESC, s.s_s_srno DESC \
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

async fn create_checkin(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let rec_id = or_text(payload.get("recId"), "").trim().to_string();
    if rec_id.is_empty() {
        return Err(ApiError::bad_request("Please select the serial title."));
    }
    let mut conn = state.db.conn().await?;
    let srno = int_of(
        &conn
            .scalar_or(
                "SELECT ISNULL(MAX(s_s_srno),0) FROM s_schedule",
                &[],
                json!(0),
            )
            .await?,
    ) + 1;
    let published = match payload.get("publishedDate") {
        Some(value) => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => SqlParam::Null,
        },
        None => SqlParam::Null,
    };
    let expected = match payload.get("expectedDate") {
        Some(value) => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => SqlParam::Null,
        },
        None => SqlParam::Null,
    };
    let received = match payload.get("receivedDate") {
        Some(value) => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => SqlParam::Null,
        },
        None => SqlParam::Null,
    };
    let price = match payload.get("price") {
        None | Some(Value::Null) => SqlParam::Null,
        Some(Value::String(text)) if text.is_empty() => SqlParam::Null,
        Some(value) => param_of(value),
    };
    conn.execute(
        "INSERT INTO s_schedule (s_s_srno, s_s_recid, s_s_vol, s_s_iss, s_s_pub_dt, \
         s_s_exp_dt, s_s_status, s_s_rcpt_dt, s_s_remark, s_s_priceperissue) \
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        &[
            SqlParam::Int(srno),
            SqlParam::Str(rec_id),
            SqlParam::Str(or_text(payload.get("volume"), "")),
            SqlParam::Str(or_text(payload.get("issue"), "")),
            published,
            expected,
            SqlParam::Str(or_text(payload.get("status"), "Expected")),
            received,
            SqlParam::Str(or_text(payload.get("remark"), "")),
            price,
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "srNo": srno,
        "message": "Issue added to the check-in schedule.",
    })))
}

async fn update_checkin(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(srno): Path<i64>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    const MAPPING: &[(&str, &str)] = &[
        ("status", "s_s_status"),
        ("receivedDate", "s_s_rcpt_dt"),
        ("expectedDate", "s_s_exp_dt"),
        ("remark", "s_s_remark"),
        ("volume", "s_s_vol"),
        ("issue", "s_s_iss"),
        ("price", "s_s_priceperissue"),
    ];
    let (columns, values) =
        values_of(&payload, MAPPING, &["s_s_rcpt_dt", "s_s_exp_dt"]);
    if columns.is_empty() {
        return Ok(Json(json!({ "message": "Nothing to update." })));
    }
    let mut conn = state.db.conn().await?;
    let set_sql = columns
        .iter()
        .map(|column| format!("{column}=?"))
        .collect::<Vec<_>>()
        .join(", ");
    let mut params = values;
    params.push(SqlParam::Int(srno));
    conn.execute(
        &format!("UPDATE s_schedule SET {set_sql} WHERE s_s_srno=?"),
        &params,
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({ "message": "Check-in record updated." })))
}

async fn delete_checkin(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(srno): Path<i64>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    conn.execute(
        "DELETE FROM s_schedule WHERE s_s_srno=?",
        &[SqlParam::Int(srno)],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Check-in issue {srno} deleted.")
    })))
}

#[derive(Deserialize)]
struct QQuery {
    #[serde(default)]
    q: String,
}

async fn bindings(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<QQuery>,
) -> ApiResult<Json<Value>> {
    let mut where_sql = String::new();
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        where_sql =
            "WHERE b.s_b_no LIKE ? OR b.s_b_order_no LIKE ? OR b.s_b_access_no LIKE ?"
                .to_string();
        let like = format!("%{q}%");
        for _ in 0..3 {
            params.push(SqlParam::Str(like.clone()));
        }
    }
    let mut conn = state.db.conn().await?;
    let rows = conn
        .query(
            &format!(
                "SELECT b.*, d.a_s_name AS binder FROM s_binding b \
                 LEFT JOIN s_supplier_detail d ON d.a_s_cd=b.s_b_binder_cd {where_sql} \
                 ORDER BY b.s_b_send_dt DESC, b.s_b_sr_no DESC"
            ),
            &params,
        )
        .await?;
    Ok(Json(json!({ "items": rows })))
}

async fn create_binding(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    if or_text(payload.get("bindingNo"), "").trim().is_empty() {
        return Err(ApiError::bad_request("Please enter the binding number."));
    }
    let mut conn = state.db.conn().await?;
    let srno = int_of(
        &conn
            .scalar_or(
                "SELECT ISNULL(MAX(s_b_sr_no),0) FROM s_binding",
                &[],
                json!(0),
            )
            .await?,
    ) + 1;
    let (mut columns, mut values) = values_of(&payload, BINDING_EDIT, BINDING_DATES);
    let binding_no = or_text(payload.get("bindingNo"), "").trim().to_string();
    append_default(
        &mut columns,
        &mut values,
        "s_b_sr_no",
        SqlParam::Int(srno),
    );
    append_default(
        &mut columns,
        &mut values,
        "s_b_no",
        SqlParam::Str(binding_no),
    );
    let column_sql = columns.join(", ");
    let placeholder_sql = placeholders(columns.len());
    conn.execute(
        &format!("INSERT INTO s_binding ({column_sql}) VALUES ({placeholder_sql})"),
        &values,
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "bindingNo": payload.get("bindingNo").cloned().unwrap_or(Value::Null),
        "message": "Binding record created.",
    })))
}

async fn update_binding(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(srno): Path<i64>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let (columns, values) = values_of(&payload, BINDING_EDIT, BINDING_DATES);
    if columns.is_empty() {
        return Ok(Json(json!({ "message": "Nothing to update." })));
    }
    let mut conn = state.db.conn().await?;
    let set_sql = columns
        .iter()
        .map(|column| format!("{column}=?"))
        .collect::<Vec<_>>()
        .join(", ");
    let mut params = values;
    params.push(SqlParam::Int(srno));
    conn.execute(
        &format!("UPDATE s_binding SET {set_sql} WHERE s_b_sr_no=?"),
        &params,
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({ "message": "Binding record updated." })))
}

async fn delete_binding(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(srno): Path<i64>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    conn.execute(
        "DELETE FROM s_binding WHERE s_b_sr_no=?",
        &[SqlParam::Int(srno)],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Binding record {srno} deleted.")
    })))
}

async fn billing(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let invoices = conn
        .query("SELECT * FROM s_sub_inv ORDER BY s_inv_dt DESC", &[])
        .await?;
    let payments = conn
        .query("SELECT * FROM s_sub_payment ORDER BY s_pay_dt DESC", &[])
        .await?;
    Ok(Json(json!({
        "invoices": invoices,
        "payments": payments,
    })))
}

async fn create_billing_invoice(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let invoice_no = or_text(payload.get("invoiceNo"), "").trim().to_string();
    if invoice_no.is_empty() {
        return Err(ApiError::bad_request("Please enter the invoice number."));
    }
    let mut conn = state.db.conn().await?;
    let invoice_id = int_of(
        &conn
            .scalar_or(
                "SELECT ISNULL(MAX(s_inv_id),0) FROM s_sub_inv",
                &[],
                json!(0),
            )
            .await?,
    ) + 1;
    let net = match payload.get("netAmount") {
        Some(value) if truthy(value) => crate::routes::common::float_of(value),
        _ => 0.0,
    };
    let invoice_date = match payload.get("invoiceDate") {
        Some(value) => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => param_datetime(Local::now().naive_local()),
        },
        None => param_datetime(Local::now().naive_local()),
    };
    let receipt_date = match payload.get("receiptDate") {
        Some(value) => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => SqlParam::Null,
        },
        None => SqlParam::Null,
    };
    let conversion_rate = match payload.get("conversionRate") {
        Some(value) if truthy(value) => crate::routes::common::float_of(value),
        _ => 1.0,
    };
    conn.execute(
        "INSERT INTO s_sub_inv (s_inv_id, s_inv_no, s_inv_dt, s_inv_party, s_inv_rcpt_dt, \
         s_inv_orderno, s_inv_currency, s_inv_conv_rate, s_inv_net, s_inv_net_rs, \
         s_inv_remark, s_inv_status, s_inv_amount, s_inv_remain) \
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        &[
            SqlParam::Int(invoice_id),
            SqlParam::Str(invoice_no.clone()),
            invoice_date,
            SqlParam::Str(or_text(payload.get("party"), "").trim().to_string()),
            receipt_date,
            SqlParam::Str(or_text(payload.get("orderNo"), "").trim().to_string()),
            SqlParam::Str(or_text(payload.get("currency"), "INR").trim().to_string()),
            SqlParam::Float(conversion_rate),
            SqlParam::Float(net),
            SqlParam::Float(net),
            SqlParam::Str(or_text(payload.get("remark"), "").trim().to_string()),
            SqlParam::Str(or_text(payload.get("status"), "N").trim().to_string()),
            SqlParam::Float(net),
            SqlParam::Float(net),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "invoiceId": invoice_id,
        "message": format!("Serial invoice {invoice_no} recorded."),
    })))
}

async fn create_billing_payment(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let invoice_no = or_text(payload.get("invoiceNo"), "").trim().to_string();
    if invoice_no.is_empty() {
        return Err(ApiError::bad_request("Please enter the invoice number."));
    }
    let amount = payload.get("amount").cloned().unwrap_or(Value::Null);
    let missing = amount.is_null() || matches!(&amount, Value::String(text) if text.is_empty());
    if missing {
        return Err(ApiError::bad_request("Please enter the payment amount."));
    }
    let mut conn = state.db.conn().await?;
    let mut pay_no = or_text(payload.get("paymentNo"), "").trim().to_string();
    if pay_no.is_empty() {
        let maximum = int_of(
            &conn
                .scalar_or(
                    "SELECT COUNT(*) FROM s_sub_payment",
                    &[],
                    json!(0),
                )
                .await?,
        ) + 1;
        pay_no = format!("SPAY/{maximum:05}");
    }
    let payment_date = match payload.get("paymentDate") {
        Some(value) => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => param_datetime(Local::now().naive_local()),
        },
        None => param_datetime(Local::now().naive_local()),
    };
    let cheque_date = match payload.get("chequeDate") {
        Some(value) => match parse_date(value) {
            Some(date) => param_datetime(date),
            None => SqlParam::Null,
        },
        None => SqlParam::Null,
    };
    let amount_value = crate::routes::common::float_of(&amount);
    conn.execute(
        "INSERT INTO s_sub_payment (s_pay_no, s_pay_dt, s_pay_invno, s_pay_amt, s_pay_bank, \
         s_pay_branch, s_pay_mode, s_pay_modeno, s_pay_remark, s_pay_cheque_dt, s_pay_status) \
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        &[
            SqlParam::Str(pay_no.clone()),
            payment_date,
            SqlParam::Str(invoice_no.clone()),
            SqlParam::Float(amount_value),
            SqlParam::Str(or_text(payload.get("bank"), "").trim().to_string()),
            SqlParam::Str(or_text(payload.get("branch"), "").trim().to_string()),
            SqlParam::Str(or_text(payload.get("mode"), "Cheque").trim().to_string()),
            SqlParam::Str(or_text(payload.get("modeNo"), "").trim().to_string()),
            SqlParam::Str(or_text(payload.get("remark"), "").trim().to_string()),
            cheque_date,
            SqlParam::Str(or_text(payload.get("status"), "N").trim().to_string()),
        ],
    )
    .await?;
    conn.execute(
        "UPDATE s_sub_inv SET s_inv_remain = CASE \
         WHEN ISNULL(s_inv_remain,0) > ? THEN ISNULL(s_inv_remain,0) - ? ELSE 0 END \
         WHERE s_inv_no=?",
        &[
            SqlParam::Float(amount_value),
            SqlParam::Float(amount_value),
            SqlParam::Str(invoice_no),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "paymentNo": pay_no,
        "message": format!("Serial payment {pay_no} recorded."),
    })))
}

async fn holdings(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<QQuery>,
) -> ApiResult<Json<Value>> {
    let mut where_sql = String::new();
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        where_sql = "WHERE m.s_title LIKE ? OR h.s_recid LIKE ?".to_string();
        let like = format!("%{q}%");
        params.push(SqlParam::Str(like.clone()));
        params.push(SqlParam::Str(like));
    }
    let mut conn = state.db.conn().await?;
    let rows = conn
        .query(
            &format!(
                "SELECT h.s_recid, h.s_hasdetail, h.s_lackdetail, h.s_remark, \
                        h.s_missing, h.s_available, m.s_title, m.s_issn \
                 FROM s_hist_hold h LEFT JOIN s_mst m ON m.s_recid=h.s_recid \
                 {where_sql} ORDER BY m.s_title"
            ),
            &params,
        )
        .await?;
    Ok(Json(json!({ "items": rows })))
}

async fn suppliers(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let value = state
        .cache
        .get_or_set("serials:suppliers", Duration::from_secs(120), || async {
            let mut conn = state.db.conn().await?;
            let rows = conn
                .query(
                    "SELECT a_s_type, a_s_cd, a_s_nm FROM s_supplier ORDER BY a_s_nm",
                    &[],
                )
                .await?;
            Ok(json!({ "items": rows }))
        })
        .await?;
    Ok(Json(value))
}

async fn frequencies(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let value = state
        .cache
        .get_or_set("serials:frequencies", Duration::from_secs(120), || async {
            let mut conn = state.db.conn().await?;
            let rows = conn
                .query("SELECT * FROM s_frequency ORDER BY s_f_nm", &[])
                .await?;
            Ok(json!({ "items": rows }))
        })
        .await?;
    Ok(Json(value))
}

async fn stats(State(state): State<AppState>, AuthUser(_user): AuthUser) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let mut counts = Vec::new();
    for (key, sql) in [
        ("titles", "SELECT COUNT(*) FROM s_mst"),
        ("subscriptions", "SELECT COUNT(*) FROM s_subscription"),
        (
            "active",
            "SELECT COUNT(*) FROM s_subscription WHERE ISNULL(s_cancel,'N') <> 'Y'",
        ),
        ("suppliers", "SELECT COUNT(*) FROM s_supplier"),
    ] {
        counts.push((key, int_of(&conn.scalar_or(sql, &[], json!(0)).await?)));
    }
    let mut object = serde_json::Map::new();
    for (key, value) in counts {
        object.insert(key.to_string(), json!(value));
    }
    Ok(Json(Value::Object(object)))
}
