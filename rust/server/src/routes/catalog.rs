use std::collections::HashMap;
use std::time::Duration;

use axum::extract::{Path, Query, State};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::{json, Map, Value};

use crate::auth::AuthUser;
use crate::db::{Conn, SqlParam};
use crate::error::{ApiError, ApiResult};
use crate::routes::common::{
    int_of, param_datetime, parse_date_catalog, placeholders, text_of, truthy,
};
use crate::AppState;

const TITLE_SQL: &str = "(SELECT TOP 1 b.FValue FROM Biblidetails b \
     WHERE b.RecID = l.RecID AND b.Tag = '245' AND b.SbFld = 'a')";
const AUTHOR_SQL: &str = "(SELECT TOP 1 b.FValue FROM Biblidetails b \
     WHERE b.RecID = l.RecID AND b.Tag IN ('100','110','111','130') \
     AND b.SbFld = 'a' ORDER BY b.Tag)";
const ISBN_SQL: &str = "(SELECT TOP 1 b.FValue FROM Biblidetails b \
     WHERE b.RecID = l.RecID AND b.Tag = '020' AND b.SbFld = 'a')";
const PUBLISHER_SQL: &str = "(SELECT TOP 1 b.FValue FROM Biblidetails b \
     WHERE b.RecID = l.RecID AND b.Tag = '260' AND b.SbFld IN ('b','a') \
     ORDER BY b.SbFld)";

const CATALOG_POLICY: crate::auth::PrivilegePolicy = crate::auth::PrivilegePolicy {
    read_ranges: &[(200, 299), (930, 936)],
    read_codes: &[],
    write_ranges: &[(200, 299), (930, 936)],
    write_codes: &[],
};

pub fn router(state: AppState) -> Router<AppState> {
    let opac_routes = Router::new()
        .route("/api/catalog/search", get(search))
        .route(
            "/api/catalog/record/{rec_id}",
            get(record).put(update_record).delete(delete_record),
        )
        .route("/api/catalog/masters", get(masters));

    let catalog_protected = Router::new()
        .route("/api/catalog/record", post(create_record))
        .route("/api/catalog/lookup/{reference}", get(lookup))
        .route("/api/catalog/accession", post(create_accession))
        .route(
            "/api/catalog/accession/{acc_no}",
            get(accession).put(update_accession).delete(delete_accession),
        )
        .route("/api/catalog/accession-register", get(accession_register))
        .route(
            "/api/catalog/data-operation/templates",
            get(data_operation_templates),
        )
        .route(
            "/api/catalog/data-operation/templates/{kind}/{template_id}",
            get(data_operation_template_fields),
        )
        .route("/api/catalog/next-id", get(next_id))
        .route("/api/catalog/nav", get(navigate))
        .route("/api/catalog/in-process", get(in_process))
        .route("/api/catalog/bulk-replace", post(bulk_replace))
        .route("/api/catalog/export", get(export_records))
        .route("/api/catalog/import", post(import_records))
        .route_layer(axum::middleware::from_fn_with_state(
            (state, CATALOG_POLICY),
            crate::auth::enforce_policy,
        ));

    opac_routes.merge(catalog_protected)
}

fn like(value: &str, prefix: bool) -> String {
    let cleaned = value
        .trim()
        .replace('[', "[[]")
        .replace('%', "[%]")
        .replace('_', "[_]");
    if prefix {
        format!("{cleaned}%")
    } else {
        format!("%{cleaned}%")
    }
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

/// ``value or fallback`` as a string, before ``.strip()``.
fn or_text(value: Option<&Value>, fallback: &str) -> String {
    match value {
        Some(value) if truthy(value) => text_of(value),
        _ => fallback.to_string(),
    }
}

async fn record_rows(
    conn: &mut Conn,
    rec_ids: &[i64],
    material: Option<&str>,
) -> ApiResult<Vec<Value>> {
    if rec_ids.is_empty() {
        return Ok(Vec::new());
    }
    let material_clause = if material.is_some() {
        "AND l.Material = ?"
    } else {
        ""
    };
    let mut params: Vec<SqlParam> = rec_ids.iter().map(|value| SqlParam::Int(*value)).collect();
    if let Some(material) = material {
        params.push(SqlParam::Str(material.to_string()));
    }
    conn.query(
        &format!(
            "SELECT l.RecID, \
                    MAX(t.title) AS title, \
                    MAX(t.author) AS author, \
                    MAX(t.publisher) AS publisher, \
                    MAX(t.isbn) AS isbn, \
                    COUNT(*) AS copies, \
                    SUM(CASE WHEN l.Status IN ('AV','AR') THEN 1 ELSE 0 END) AS available, \
                    MIN(l.Material) AS material \
             FROM Location l \
             OUTER APPLY ( \
                 SELECT \
                     (SELECT TOP 1 b.FValue FROM Biblidetails b \
                       WHERE b.RecID = l.RecID AND b.Tag = '245' AND b.SbFld = 'a') AS title, \
                     (SELECT TOP 1 b.FValue FROM Biblidetails b \
                       WHERE b.RecID = l.RecID AND b.Tag IN ('100','110','111','130') \
                         AND b.SbFld = 'a' ORDER BY b.Tag) AS author, \
                     (SELECT TOP 1 b.FValue FROM Biblidetails b \
                       WHERE b.RecID = l.RecID AND b.Tag = '260' AND b.SbFld IN ('b','a') \
                       ORDER BY b.SbFld) AS publisher, \
                     (SELECT TOP 1 b.FValue FROM Biblidetails b \
                       WHERE b.RecID = l.RecID AND b.Tag = '020' AND b.SbFld = 'a') AS isbn \
             ) t \
             WHERE l.RecID IN ({}) {material_clause} \
             GROUP BY l.RecID \
             ORDER BY l.RecID",
            placeholders(rec_ids.len())
        ),
        &params,
    )
    .await
}

#[derive(Deserialize)]
struct SearchQuery {
    #[serde(default)]
    q: String,
    #[serde(default = "default_search_field")]
    field: String,
    limit: Option<i64>,
    #[serde(default)]
    material: String,
    #[serde(default)]
    exact: bool,
}

fn default_search_field() -> String {
    "title".to_string()
}

async fn search_payload(
    state: &AppState,
    q: &str,
    field: &str,
    limit: i64,
    material: &str,
    exact: bool,
) -> ApiResult<Value> {
    let q = q.trim().to_string();
    let field = if field.is_empty() {
        "title".to_string()
    } else {
        field.to_lowercase()
    };
    if q.is_empty() {
        return Ok(json!({ "items": [], "count": 0 }));
    }
    let limit = limit.max(1);
    let mut conn = state.db.conn().await?;
    let material_clause = if !material.trim().is_empty() {
        "AND l.Material = ?"
    } else {
        ""
    };
    if ["accession", "acc_no", "accno"].contains(&field.as_str()) {
        let comparison = if exact { "=" } else { "LIKE" };
        let mut params: Vec<SqlParam> = Vec::new();
        if exact {
            params.push(SqlParam::Str(q.clone()));
        } else {
            params.push(SqlParam::Str(like(&q, true)));
        }
        if !material.trim().is_empty() {
            params.push(SqlParam::Str(material.to_string()));
        }
        let rows = conn
            .query(
                &format!(
                    "SELECT TOP ({limit}) l.p852 AS acc_no, l.RecID, l.b852, l.a852, l.c852, \
                            l.k852, l.m852, l.f852, l.Status, l.Material, \
                            s.status_dscr AS status_dscr, \
                            {TITLE_SQL} AS title, {AUTHOR_SQL} AS author \
                     FROM Location l \
                     LEFT JOIN m_bkstatus s ON s.bk_issue_stat = l.Status \
                     WHERE l.p852 {comparison} ? {material_clause} \
                     ORDER BY l.p852"
                ),
                &params,
            )
            .await?;
        let count = rows.len() as i64;
        return Ok(json!({ "items": rows, "count": count, "field": "accession" }));
    }
    if field == "isbn" || field == "issn" {
        let material_value = material.trim().to_string();
        let mut material_join = String::new();
        let mut params: Vec<SqlParam> = Vec::new();
        if !material_value.is_empty() {
            material_join =
                " JOIN Location l ON l.RecID = b.RecID AND l.Material = ? ".to_string();
            params.push(SqlParam::Str(material_value.clone()));
        }
        if exact {
            params.push(SqlParam::Str(q.clone()));
        } else {
            params.push(SqlParam::Str(like(&q, false)));
        }
        let comparison = if exact { "=" } else { "LIKE" };
        let mut all_params: Vec<SqlParam> = Vec::new();
        all_params.push(SqlParam::Int(limit));
        all_params.extend(params);
        let rows = conn
            .query(
                &format!(
                    "SELECT DISTINCT TOP (?) b.RecID FROM Biblidetails b \
                     {material_join} \
                     WHERE b.Tag IN ('020','022') AND b.SbFld = 'a' \
                     AND b.FValue {comparison} ?"
                ),
                &all_params,
            )
            .await?;
        let rec_ids: Vec<i64> = rows
            .iter()
            .map(|row| int_of(row.get("RecID").unwrap_or(&Value::Null)))
            .collect();
        let material_filter = if material_value.is_empty() {
            None
        } else {
            Some(material_value.as_str())
        };
        let items = record_rows(&mut conn, &rec_ids, material_filter).await?;
        let count = items.len() as i64;
        return Ok(json!({ "items": items, "count": count, "field": field }));
    }
    let tag_filter = if field == "author" || field == "authors" {
        "'100','110','111','130'"
    } else if field == "subject" {
        "'650','651','653'"
    } else if field == "publisher" {
        "'260','264'"
    } else {
        "'245'"
    };
    let material_value = material.trim().to_string();
    let mut material_clause = String::new();
    let mut id_params: Vec<SqlParam> = Vec::new();
    if exact {
        id_params.push(SqlParam::Str(q.clone()));
    } else {
        id_params.push(SqlParam::Str(like(&q, false)));
    }
    if !material_value.is_empty() {
        material_clause = " AND EXISTS (SELECT 1 FROM Location l \
                            WHERE l.RecID = b.RecID AND l.Material = ?)"
            .to_string();
        id_params.push(SqlParam::Str(material_value.clone()));
    }
    let comparison = if exact { "=" } else { "LIKE" };
    let top = limit * 4;
    let ids = conn
        .query(
            &format!(
                "SELECT DISTINCT TOP ({top}) b.RecID FROM Biblidetails b \
                 WHERE b.Tag IN ({tag_filter}) AND b.SbFld = 'a' \
                 AND b.FValue {comparison} ? \
                 {material_clause} \
                 ORDER BY b.RecID"
            ),
            &id_params,
        )
        .await?;
    let rec_ids: Vec<i64> = ids
        .iter()
        .map(|row| int_of(row.get("RecID").unwrap_or(&Value::Null)))
        .take((limit * 4) as usize)
        .collect();
    let material_filter = if material_value.is_empty() {
        None
    } else {
        Some(material_value.as_str())
    };
    let rows = record_rows(&mut conn, &rec_ids, material_filter).await?;
    let items: Vec<Value> = rows
        .into_iter()
        .filter(|row| {
            truthy(row.get("title").unwrap_or(&Value::Null))
                || truthy(row.get("author").unwrap_or(&Value::Null))
        })
        .take(limit as usize)
        .collect();
    let count = items.len() as i64;
    Ok(json!({ "items": items, "count": count, "field": field }))
}

async fn search(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<SearchQuery>,
) -> ApiResult<Json<Value>> {
    let payload = search_payload(
        &state,
        &query.q,
        &query.field,
        query.limit.unwrap_or(50),
        &query.material,
        query.exact,
    )
    .await?;
    Ok(Json(payload))
}

fn first_field(grouped: &Map<String, Value>, tag: &str, sub: Option<&str>) -> String {
    if let Some(Value::Array(items)) = grouped.get(tag) {
        for field in items {
            let matches = match sub {
                None => true,
                Some(sub) => {
                    text_of(field.get("SbFld").unwrap_or(&Value::Null)) == sub
                }
            };
            if matches {
                return text_of(field.get("FValue").unwrap_or(&Value::Null))
                    .trim()
                    .to_string();
            }
        }
    }
    String::new()
}

async fn record_payload(conn: &mut Conn, rec_id: i64) -> ApiResult<Option<Value>> {
    let fields = conn
        .query(
            "SELECT TagSrNo, Tag, Ind, SbFldSrNo, SbFld, FValue FROM Biblidetails \
             WHERE RecID = ? ORDER BY TagSrNo, SbFldSrNo, ISNULL(SbFld,'')",
            &[SqlParam::Int(rec_id)],
        )
        .await?;
    if fields.is_empty() {
        return Ok(None);
    }
    let mut copies = conn
        .query(
            "SELECT l.p852 AS acc_no, l.RecID, l.Ind, l.t852, l.b852, l.a852, l.c852, l.k852, \
                    l.m852, l.f852, l.Status, l.Material, l.Price, l.Currency, l.DateofAcq, \
                    l.Supplier, l.InvoiceNo, l.InvoiceDate, l.Budget, l.Department, \
                    l.IssueRestricted, l.DeptAccn, l.UserName, l.LastOperatedDT, \
                    s.status_dscr AS status_dscr, lm.Description AS media \
             FROM Location l \
             LEFT JOIN m_bkstatus s ON s.bk_issue_stat = l.Status \
             LEFT JOIN LibMaterials lm ON lm.Code = l.Material \
             WHERE l.RecID = ? \
             ORDER BY l.t852, l.p852",
            &[SqlParam::Int(rec_id)],
        )
        .await?;
    let issue_rows = conn
        .query(
            "SELECT i.acc_no, i.mem_cd, i.iss_dt, i.due_dt, \
             m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member \
             FROM t_issue i JOIN m_member m ON m.mem_cd = i.mem_cd \
             WHERE i.acc_no IN (SELECT p852 FROM Location WHERE RecID = ?)",
            &[SqlParam::Int(rec_id)],
        )
        .await?;
    let mut issues: HashMap<String, Value> = HashMap::new();
    for row in issue_rows {
        let key = text_of(row.get("acc_no").unwrap_or(&Value::Null));
        issues.insert(key, row);
    }
    let mut grouped: Map<String, Value> = Map::new();
    for field in &fields {
        let tag = text_of(field.get("Tag").unwrap_or(&Value::Null));
        grouped
            .entry(tag)
            .or_insert_with(|| Value::Array(Vec::new()));
        if let Some(Value::Array(items)) = grouped.get_mut(&text_of(field.get("Tag").unwrap_or(&Value::Null))) {
            items.push(field.clone());
        }
    }
    for copy in copies.iter_mut() {
        let key = text_of(copy.get("acc_no").unwrap_or(&Value::Null));
        let issued = issues.get(&key).cloned().unwrap_or(Value::Null);
        if let Some(object) = copy.as_object_mut() {
            object.insert("issuedTo".to_string(), issued);
        }
    }
    let author = {
        let first = first_field(&grouped, "100", Some("a"));
        if !first.is_empty() {
            first
        } else {
            let first = first_field(&grouped, "110", Some("a"));
            if !first.is_empty() {
                first
            } else {
                first_field(&grouped, "111", Some("a"))
            }
        }
    };
    let call_no = copies
        .first()
        .and_then(|copy| copy.get("k852"))
        .filter(|value| truthy(value))
        .cloned()
        .unwrap_or_else(|| Value::String(String::new()));
    Ok(Some(json!({
        "recId": rec_id,
        "title": first_field(&grouped, "245", Some("a")),
        "subtitle": first_field(&grouped, "245", Some("b")),
        "statement": first_field(&grouped, "245", Some("c")),
        "author": author,
        "edition": first_field(&grouped, "250", Some("a")),
        "publisher": first_field(&grouped, "260", Some("b")),
        "place": first_field(&grouped, "260", Some("a")),
        "year": first_field(&grouped, "260", Some("c")),
        "isbn": first_field(&grouped, "020", Some("a")),
        "issn": first_field(&grouped, "022", Some("a")),
        "callNo": call_no,
        "fields": fields,
        "grouped": Value::Object(grouped),
        "copies": copies,
    })))
}

async fn record_payload_state(state: &AppState, rec_id: i64) -> ApiResult<Value> {
    let mut conn = state.db.conn().await?;
    record_payload(&mut conn, rec_id)
        .await?
        .ok_or_else(|| ApiError::not_found("Record does not exist."))
}

async fn record(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(rec_id): Path<i64>,
) -> ApiResult<Json<Value>> {
    Ok(Json(record_payload_state(&state, rec_id).await?))
}

async fn lookup(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(reference): Path<String>,
) -> ApiResult<Json<Value>> {
    let reference = reference.trim().to_string();
    if reference.is_empty() {
        return Err(ApiError::not_found(
            "Please enter a record ID or accession number.",
        ));
    }
    let mut conn = state.db.conn().await?;
    let mut rec_id: Option<i64> = None;
    let mut accession_no = String::new();
    let all_digits = !reference.is_empty()
        && reference.chars().all(|value| value.is_ascii_digit());
    if all_digits {
        let candidate: i64 = reference.parse().unwrap_or(0);
        let exists = int_of(
            &conn
                .scalar_or(
                    "SELECT COUNT(*) FROM Biblidetails WHERE RecID = ?",
                    &[SqlParam::Int(candidate)],
                    json!(0),
                )
                .await?,
        );
        if exists != 0 {
            rec_id = Some(candidate);
        }
    }
    if rec_id.is_none() {
        let row = conn
            .query_one(
                "SELECT TOP 1 RecID, p852 FROM Location WHERE p852 = ?",
                &[SqlParam::Str(reference.clone())],
            )
            .await?;
        if let Some(row) = row {
            rec_id = Some(int_of(row.get("RecID").unwrap_or(&Value::Null)));
            accession_no = {
                let value = row.get("p852").unwrap_or(&Value::Null);
                if truthy(value) {
                    text_of(value).trim().to_string()
                } else {
                    reference.clone()
                }
            };
        }
    }
    let Some(rec_id) = rec_id else {
        return Err(ApiError::not_found(format!(
            "No bibliographic record or accession number was found for {reference}."
        )));
    };
    let payload = record_payload(&mut conn, rec_id).await?;
    drop(conn);
    let Some(mut payload) = payload else {
        return Err(ApiError::not_found("Record does not exist."));
    };
    if let Some(object) = payload.as_object_mut() {
        object.insert(
            "accessionNo".to_string(),
            Value::String(accession_no),
        );
    }
    Ok(Json(payload))
}

async fn accession_payload(state: &AppState, acc_no: &str) -> ApiResult<Value> {
    let lookup_value = acc_no.trim().to_string();
    let mut conn = state.db.conn().await?;
    let mut row = conn
        .query_one(
            &format!(
                "SELECT l.*, s.status_dscr AS status_dscr, lm.Description AS media, \
                        {TITLE_SQL} AS title, {AUTHOR_SQL} AS author, \
                        {PUBLISHER_SQL} AS publisher, {ISBN_SQL} AS isbn \
                 FROM Location l \
                 LEFT JOIN m_bkstatus s ON s.bk_issue_stat = l.Status \
                 LEFT JOIN LibMaterials lm ON lm.Code = l.Material \
                 WHERE l.p852 = ?"
            ),
            &[SqlParam::Str(lookup_value.clone())],
        )
        .await?
        .ok_or_else(|| {
            ApiError::not_found(format!("Accession number ({acc_no}) does not exist."))
        })?;
    let issue = conn
        .query_one(
            "SELECT i.*, m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, \
             m.mem_id, c.ctgry_desc FROM t_issue i \
             JOIN m_member m ON m.mem_cd = i.mem_cd \
             LEFT JOIN m_ctgry c ON c.ctgry_cd = m.mem_ctgry \
             WHERE i.acc_no = ?",
            &[SqlParam::Str(lookup_value.clone())],
        )
        .await?;
    let history = conn
        .query(
            "SELECT TOP 20 r.*, m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member \
             FROM t_receive r LEFT JOIN m_member m ON m.mem_cd = r.mem_cd \
             WHERE r.accn_no = ? ORDER BY r.recv_dt DESC",
            &[SqlParam::Str(lookup_value)],
        )
        .await?;
    if let Some(object) = row.as_object_mut() {
        object.insert("issue".to_string(), issue.unwrap_or(Value::Null));
        object.insert("history".to_string(), Value::Array(history));
    }
    Ok(row)
}

async fn accession(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(acc_no): Path<String>,
) -> ApiResult<Json<Value>> {
    Ok(Json(accession_payload(&state, &acc_no).await?))
}

#[derive(Deserialize)]
struct RegisterQuery {
    from_date: Option<String>,
    to_date: Option<String>,
    #[serde(default)]
    q: String,
    page: Option<i64>,
    size: Option<i64>,
}

async fn accession_register(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<RegisterQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let mut where_parts: Vec<String> = Vec::new();
    let mut params: Vec<SqlParam> = Vec::new();
    let q = query.q.trim();
    if !q.is_empty() {
        where_parts.push(format!("(l.p852 LIKE ? OR {TITLE_SQL} LIKE ?)"));
        params.push(SqlParam::Str(like(q, true)));
        params.push(SqlParam::Str(like(q, false)));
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
                "SELECT l.p852 AS acc_no, l.RecID, l.b852, l.k852, l.m852, l.Status, \
                        l.DateofAcq, l.Price, l.Material, s.status_dscr, \
                        {TITLE_SQL} AS title, {AUTHOR_SQL} AS author \
                 FROM Location l \
                 LEFT JOIN m_bkstatus s ON s.bk_issue_stat = l.Status \
                 {clause} \
                 ORDER BY l.p852 \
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

async fn load_masters(state: &AppState) -> ApiResult<Value> {
    let mut conn = state.db.conn().await?;
    let materials = conn
        .query(
            "SELECT Code, Description FROM LibMaterials ORDER BY Description",
            &[],
        )
        .await?;
    let statuses = conn
        .query(
            "SELECT bk_issue_stat, status_dscr FROM m_bkstatus ORDER BY status_dscr",
            &[],
        )
        .await?;
    let has_collections = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM sys.tables WHERE name = 'accession_ctype'",
                &[],
                json!(0),
            )
            .await?,
    ) != 0;
    let collections = if has_collections {
        conn.query("SELECT * FROM accession_ctype ORDER BY collection_type", &[])
            .await?
    } else {
        Vec::new()
    };
    let leaders = conn
        .query(
            "SELECT ID, TName, TValue, ISNULL(IsDefault,'') AS IsDefault \
             FROM TPLLDR ORDER BY ID",
            &[],
        )
        .await?;
    let fixed_fields = conn
        .query(
            "SELECT ID, ISNULL(TPOFMTRL,'') AS TPOFMTRL, TName, TValue, \
             ISNULL(IsDefault,'') AS IsDefault FROM TPLFXFLD008 ORDER BY ID",
            &[],
        )
        .await?;
    let languages = conn
        .query(
            "SELECT Code, BibLanguage FROM LanguageMaster ORDER BY BibLanguage",
            &[],
        )
        .await?;
    let countries = conn
        .query(
            "SELECT Code, Country FROM CountryMaster ORDER BY Country",
            &[],
        )
        .await?;
    let departments = conn
        .query(
            "SELECT Fclty_dept_cd, Fclty_dept_dscr FROM m_fcltydept \
             ORDER BY Fclty_dept_dscr",
            &[],
        )
        .await?;
    let suppliers = conn
        .query(
            "SELECT a_s_cd, a_s_name FROM a_supplier_detail ORDER BY a_s_name",
            &[],
        )
        .await?;
    let budgets = conn
        .query(
            "SELECT budget_code, short_desc FROM b_heads ORDER BY short_desc",
            &[],
        )
        .await?;
    let currencies = conn
        .query("SELECT a_c_cd, a_c_nm FROM a_currency ORDER BY a_c_nm", &[])
        .await?;
    let coded_locations = conn
        .query("SELECT lib_cd, lib_nm FROM ill_libmst ORDER BY lib_nm", &[])
        .await?;
    let last_accession = conn
        .scalar_or(
            "SELECT TOP 1 p852 FROM Location ORDER BY RecID DESC",
            &[],
            json!(""),
        )
        .await?;
    Ok(json!({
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
    }))
}

async fn masters(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let value = state
        .cache
        .get_or_set("catalog:masters", Duration::from_secs(120), || {
            load_masters(&state)
        })
        .await?;
    Ok(Json(value))
}

async fn next_rec_id(conn: &mut Conn) -> ApiResult<i64> {
    Ok(int_of(
        &conn
            .scalar_or(
                "SELECT ISNULL(MAX(RecID),0) FROM Biblidetails",
                &[],
                json!(0),
            )
            .await?,
    ) + 1)
}

async fn save_fields(conn: &mut Conn, rec_id: i64, fields: &[Value]) -> ApiResult<()> {
    for field in fields {
        if !field.is_object() {
            continue;
        }
        let tag = or_text(field.get("tag"), "").trim().to_string();
        if tag.is_empty() {
            continue;
        }
        let sub: String = or_text(field.get("subfield"), "")
            .trim()
            .chars()
            .take(1)
            .collect();
        let value = field.get("value");
        let ind = field.get("ind");
        let existing = conn
            .query_one(
                "SELECT TagSrNo, SbFldSrNo FROM Biblidetails WHERE RecID=? AND Tag=? \
                 AND ISNULL(SbFld,'')=? ORDER BY TagSrNo, SbFldSrNo",
                &[
                    SqlParam::Int(rec_id),
                    SqlParam::Str(tag.clone()),
                    SqlParam::Str(sub.clone()),
                ],
            )
            .await?;
        if truthy(field.get("delete").unwrap_or(&Value::Null)) {
            if existing.is_some() {
                conn.execute(
                    "DELETE FROM Biblidetails WHERE RecID=? AND Tag=? AND ISNULL(SbFld,'')=?",
                    &[
                        SqlParam::Int(rec_id),
                        SqlParam::Str(tag),
                        SqlParam::Str(sub),
                    ],
                )
                .await?;
            }
            continue;
        }
        let Some(value) = value else {
            continue;
        };
        if value.is_null() {
            continue;
        }
        let text = text_of(value).trim().to_string();
        if let Some(existing) = existing {
            let ind_param = match ind {
                None | Some(Value::Null) => SqlParam::Null,
                Some(value) => SqlParam::Str(text_of(value)),
            };
            conn.execute(
                "UPDATE Biblidetails SET FValue=?, Ind=COALESCE(?, Ind) \
                 WHERE RecID=? AND Tag=? AND ISNULL(SbFld,'')=? AND TagSrNo=? AND SbFldSrNo=?",
                &[
                    SqlParam::Str(text),
                    ind_param,
                    SqlParam::Int(rec_id),
                    SqlParam::Str(tag),
                    SqlParam::Str(sub),
                    param_of(existing.get("TagSrNo").unwrap_or(&Value::Null)),
                    param_of(existing.get("SbFldSrNo").unwrap_or(&Value::Null)),
                ],
            )
            .await?;
        } else if !text.is_empty() {
            let tag_sr = int_of(
                &conn
                    .scalar_or(
                        "SELECT ISNULL(MAX(TagSrNo),0) FROM Biblidetails WHERE RecID=?",
                        &[SqlParam::Int(rec_id)],
                        json!(0),
                    )
                    .await?,
            ) + 1;
            let sub_sr = int_of(
                &conn
                    .scalar_or(
                        "SELECT ISNULL(MAX(SbFldSrNo),0) FROM Biblidetails WHERE RecID=? AND Tag=?",
                        &[SqlParam::Int(rec_id), SqlParam::Str(tag.clone())],
                        json!(0),
                    )
                    .await?,
            ) + 1;
            conn.execute(
                "INSERT INTO Biblidetails (RecID, TagSrNo, Tag, Ind, SbFldSrNo, SbFld, FValue) \
                 VALUES (?, ?, ?, ?, ?, ?, ?)",
                &[
                    SqlParam::Int(rec_id),
                    SqlParam::Int(tag_sr),
                    SqlParam::Str(tag),
                    SqlParam::Str(or_text(ind, "")),
                    SqlParam::Int(sub_sr),
                    SqlParam::Str(sub),
                    SqlParam::Str(text),
                ],
            )
            .await?;
        }
    }
    Ok(())
}

const COPY_FIELDS: &[(&str, &str)] = &[
    ("status", "Status"),
    ("material", "Material"),
    ("copyNo", "t852"),
    ("collection", "b852"),
    ("location", "a852"),
    ("shelving", "c852"),
    ("codedLocation", "f852"),
    ("callNo", "k852"),
    ("bookNo", "m852"),
    ("price", "Price"),
    ("dateAcquired", "DateofAcq"),
    ("supplier", "Supplier"),
    ("invoiceNo", "InvoiceNo"),
    ("invoiceDate", "InvoiceDate"),
    ("budget", "Budget"),
    ("department", "Department"),
    ("issueRestricted", "IssueRestricted"),
    ("currency", "Currency"),
    ("deptAccn", "DeptAccn"),
];
const DATE_COPY_FIELDS: &[&str] = &["DateofAcq", "InvoiceDate"];

fn indicator_of(copy: &Value) -> String {
    let ind1 = or_text(copy.get("ind1"), " ");
    let ind2 = or_text(copy.get("ind2"), " ");
    let first = ind1.chars().next().unwrap_or(' ');
    let second = ind2.chars().next().unwrap_or(' ');
    format!("{first}{second}")
}

fn copy_param(copy: &Value, key: &str, column: &str) -> SqlParam {
    let Some(value) = copy.get(key) else {
        return SqlParam::Null;
    };
    if DATE_COPY_FIELDS.contains(&column) {
        match parse_date_catalog(value) {
            Some(date) => param_datetime(date),
            None => SqlParam::Null,
        }
    } else {
        match value {
            Value::String(text) => SqlParam::Str(text.trim().to_string()),
            other => param_of(other),
        }
    }
}

async fn save_copy(
    conn: &mut Conn,
    rec_id: i64,
    copy: &Value,
    acc_no: Option<&str>,
) -> ApiResult<String> {
    let mut number = String::new();
    if let Some(acc_no) = acc_no {
        if !acc_no.is_empty() {
            number = acc_no.to_string();
        }
    }
    if number.is_empty() {
        if let Some(value) = copy.get("accNo") {
            if truthy(value) {
                number = text_of(value);
            }
        }
    }
    if number.is_empty() {
        if let Some(value) = copy.get("p852") {
            if truthy(value) {
                number = text_of(value);
            }
        }
    }
    let number = number.trim().to_string();
    if number.is_empty() {
        return Err(ApiError::bad_request("Please enter the accession number."));
    }
    let existing = conn
        .query_one(
            "SELECT p852 FROM Location WHERE p852=?",
            &[SqlParam::Str(number.clone())],
        )
        .await?;
    let mut values: Vec<SqlParam> = Vec::new();
    let mut sets: Vec<String> = Vec::new();
    if copy.get("ind1").is_some() || copy.get("ind2").is_some() {
        sets.push("Ind=?".to_string());
        values.push(SqlParam::Str(indicator_of(copy)));
    }
    for (key, column) in COPY_FIELDS {
        if copy.get(*key).is_none() {
            continue;
        }
        sets.push(format!("{column}=?"));
        values.push(copy_param(copy, key, column));
    }
    if existing.is_some() {
        if !sets.is_empty() {
            let set_sql = sets.join(", ");
            let mut params = values;
            params.push(SqlParam::Str(number.clone()));
            conn.execute(
                &format!("UPDATE Location SET {set_sql} WHERE p852=?"),
                &params,
            )
            .await?;
        }
    } else {
        let copy_no = copy
            .get("copyNo")
            .filter(|value| truthy(value))
            .map(int_of)
            .unwrap_or(0);
        let t852 = if copy_no != 0 {
            copy_no
        } else {
            int_of(
                &conn
                    .scalar_or(
                        "SELECT ISNULL(MAX(t852),0) FROM Location",
                        &[],
                        json!(0),
                    )
                    .await?,
            ) + 1
        };
        let indicator = if copy.get("ind1").is_some() || copy.get("ind2").is_some() {
            indicator_of(copy)
        } else {
            String::new()
        };
        let status = copy
            .get("status")
            .filter(|value| truthy(value))
            .cloned()
            .unwrap_or_else(|| Value::String("AV".to_string()));
        let material = copy
            .get("material")
            .filter(|value| truthy(value))
            .cloned()
            .unwrap_or_else(|| Value::String("010".to_string()));
        let mut columns: Vec<String> = vec![
            "RecID".to_string(),
            "Ind".to_string(),
            "t852".to_string(),
            "p852".to_string(),
            "Status".to_string(),
            "Material".to_string(),
        ];
        let mut params: Vec<SqlParam> = vec![
            SqlParam::Int(rec_id),
            SqlParam::Str(indicator),
            SqlParam::Int(t852),
            SqlParam::Str(number.clone()),
            param_of(&status),
            param_of(&material),
        ];
        for (key, column) in COPY_FIELDS {
            if copy.get(*key).is_none()
                || matches!(*column, "Status" | "Material" | "t852")
            {
                continue;
            }
            columns.push(column.to_string());
            params.push(copy_param(copy, key, column));
        }
        let column_sql = columns.join(", ");
        let placeholder_sql = placeholders(columns.len());
        conn.execute(
            &format!("INSERT INTO Location ({column_sql}) VALUES ({placeholder_sql})"),
            &params,
        )
        .await?;
    }
    Ok(number)
}

#[derive(Deserialize)]
struct TemplatesQuery {
    #[serde(default = "default_template_kind")]
    kind: String,
}

fn default_template_kind() -> String {
    "bibli".to_string()
}

async fn data_operation_templates(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<TemplatesQuery>,
) -> ApiResult<Json<Value>> {
    let authority = query.kind.trim().to_lowercase() == "authority";
    let scope = if authority { "authority" } else { "bibli" };
    let table = if authority {
        "AuthorityTemplateMain"
    } else {
        "BibliTemplateMain"
    };
    let key = format!("catalog:dataop:templates:{scope}");
    let value = state
        .cache
        .get_or_set(&key, Duration::from_secs(60), || async {
            let mut conn = state.db.conn().await?;
            let rows = conn
                .query(
                    &format!(
                        "SELECT TemplateID, TemplateName, IsDefault, Remark FROM [{table}] \
                         ORDER BY TemplateName"
                    ),
                    &[],
                )
                .await?;
            Ok(json!({ "items": rows }))
        })
        .await?;
    Ok(Json(value))
}

async fn data_operation_template_fields(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path((kind, template_id)): Path<(String, String)>,
) -> ApiResult<Json<Value>> {
    let authority = kind.trim().to_lowercase() == "authority";
    let scope = if authority { "authority" } else { "bibli" };
    let table = if authority {
        "AuthorityTemplate"
    } else {
        "BibliTemplate"
    };
    let key = format!("catalog:dataop:fields:{scope}:{template_id}");
    let value = state
        .cache
        .get_or_set(&key, Duration::from_secs(300), || async {
            let mut conn = state.db.conn().await?;
            let rows = conn
                .query(
                    &format!(
                        "SELECT SRNo, Tag, Subfield, Description FROM [{table}] \
                         WHERE TemplateID = ? ORDER BY SRNo"
                    ),
                    &[SqlParam::Str(template_id.clone())],
                )
                .await?;
            Ok(json!({ "items": rows }))
        })
        .await?;
    Ok(Json(value))
}

async fn next_id(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    Ok(Json(json!({ "recId": next_rec_id(&mut conn).await? })))
}

#[derive(Deserialize)]
struct NavQuery {
    rec_id: Option<i64>,
    #[serde(default = "default_direction")]
    direction: String,
}

fn default_direction() -> String {
    "next".to_string()
}

async fn navigate(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<NavQuery>,
) -> ApiResult<Json<Value>> {
    let rec_id = query.rec_id.unwrap_or(0);
    let mut conn = state.db.conn().await?;
    let value = if query.direction == "first" {
        conn.scalar("SELECT MIN(RecID) FROM Biblidetails", &[])
            .await?
    } else if query.direction == "last" {
        conn.scalar("SELECT MAX(RecID) FROM Biblidetails", &[])
            .await?
    } else if query.direction == "prev" {
        conn.scalar(
            "SELECT MAX(RecID) FROM Biblidetails WHERE RecID < ?",
            &[SqlParam::Int(rec_id)],
        )
        .await?
    } else {
        conn.scalar(
            "SELECT MIN(RecID) FROM Biblidetails WHERE RecID > ?",
            &[SqlParam::Int(rec_id)],
        )
        .await?
    };
    let value = match value {
        Some(value) if !value.is_null() => json!(int_of(&value)),
        _ => Value::Null,
    };
    Ok(Json(json!({ "recId": value })))
}

#[derive(Deserialize)]
struct InProcessQuery {
    #[serde(default)]
    title: String,
    #[serde(default)]
    acc_no: String,
    from_date: Option<String>,
    to_date: Option<String>,
    limit: Option<i64>,
}

async fn in_process(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<InProcessQuery>,
) -> ApiResult<Json<Value>> {
    let limit = query.limit.unwrap_or(250).clamp(1, 500);
    let mut where_parts: Vec<String> = Vec::new();
    let mut params: Vec<SqlParam> = Vec::new();
    let title = query.title.trim();
    if !title.is_empty() {
        where_parts.push(format!("{TITLE_SQL} LIKE ?"));
        params.push(SqlParam::Str(like(title, false)));
    }
    let acc_no = query.acc_no.trim();
    if !acc_no.is_empty() {
        where_parts.push("l.p852 LIKE ?".to_string());
        params.push(SqlParam::Str(like(acc_no, true)));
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
    let rows = conn
        .query(
            &format!(
                "SELECT TOP ({limit}) l.RecID, l.p852 AS acc_no, l.DateofAcq, \
                        l.Status, l.Material, s.status_dscr, \
                        {TITLE_SQL} AS title, {AUTHOR_SQL} AS author \
                 FROM Location l \
                 LEFT JOIN m_bkstatus s ON s.bk_issue_stat = l.Status \
                 {clause} \
                 ORDER BY l.DateofAcq DESC, l.p852 DESC"
            ),
            &params,
        )
        .await?;
    let mut items: Vec<Value> = Vec::new();
    let mut index: HashMap<i64, usize> = HashMap::new();
    for row in rows {
        let rec_id = int_of(row.get("RecID").unwrap_or(&Value::Null));
        let position = match index.get(&rec_id) {
            Some(position) => *position,
            None => {
                let item = json!({
                    "RecID": rec_id,
                    "title": row.get("title").cloned().unwrap_or(Value::Null),
                    "author": row.get("author").cloned().unwrap_or(Value::Null),
                    "acc_no": row.get("acc_no").cloned().unwrap_or(Value::Null),
                    "accNos": [],
                    "copies": 0,
                    "DateofAcq": row.get("DateofAcq").cloned().unwrap_or(Value::Null),
                    "status_dscr": row.get("status_dscr").cloned().unwrap_or(Value::Null),
                });
                items.push(item);
                let position = items.len() - 1;
                index.insert(rec_id, position);
                position
            }
        };
        let item = &mut items[position];
        if let Some(object) = item.as_object_mut() {
            let copies = object
                .get("copies")
                .and_then(Value::as_i64)
                .unwrap_or(0)
                + 1;
            object.insert("copies".to_string(), json!(copies));
            let acc_value = row.get("acc_no").cloned().unwrap_or(Value::Null);
            if let Some(Value::Array(acc_nos)) = object.get_mut("accNos") {
                if acc_nos.len() < 8 {
                    acc_nos.push(acc_value);
                }
            }
            let date_value = row.get("DateofAcq").cloned().unwrap_or(Value::Null);
            if truthy(&date_value) {
                let current = object.get("DateofAcq").cloned().unwrap_or(Value::Null);
                if !truthy(&current) || text_of(&date_value) > text_of(&current) {
                    object.insert("DateofAcq".to_string(), date_value);
                }
            }
        }
    }
    let count = items.len() as i64;
    Ok(Json(json!({ "items": items, "count": count })))
}

async fn create_record(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let fields = match payload.get("fields") {
        Some(Value::Array(fields)) => fields.clone(),
        _ => Vec::new(),
    };
    let has_title = fields.iter().any(|field| {
        text_of(field.get("tag").unwrap_or(&Value::Null)) == "245"
            && !text_of(field.get("value").unwrap_or(&Value::Null))
                .trim()
                .is_empty()
    });
    if !has_title {
        return Err(ApiError::bad_request(
            "Please enter the title (MARC 245 $a).",
        ));
    }
    let mut conn = state.db.conn().await?;
    let rec_id = next_rec_id(&mut conn).await?;
    save_fields(&mut conn, rec_id, &fields).await?;
    if let Some(copy) = payload.get("copy") {
        if truthy(copy) {
            save_copy(&mut conn, rec_id, copy, None).await?;
        }
    }
    conn.commit().await?;
    drop(conn);
    Ok(Json(record_payload_state(&state, rec_id).await?))
}

async fn update_record(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(rec_id): Path<i64>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    crate::auth::require_any_range(&user, &[(200, 299), (930, 936)], &[])?;
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM Biblidetails WHERE RecID=?",
                &[SqlParam::Int(rec_id)],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("Record does not exist."));
    }
    let fields = match payload.get("fields") {
        Some(Value::Array(fields)) => fields.clone(),
        _ => Vec::new(),
    };
    save_fields(&mut conn, rec_id, &fields).await?;
    if let Some(copy) = payload.get("copy") {
        if truthy(copy) {
            let acc_no = payload
                .get("accNo")
                .filter(|value| !value.is_null())
                .map(text_of);
            save_copy(&mut conn, rec_id, copy, acc_no.as_deref()).await?;
        }
    }
    conn.commit().await?;
    drop(conn);
    Ok(Json(record_payload_state(&state, rec_id).await?))
}

async fn delete_record(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(rec_id): Path<i64>,
) -> ApiResult<Json<Value>> {
    crate::auth::require_any_range(&user, &[(200, 299)], &["936"])?;
    let mut conn = state.db.conn().await?;
    let copies = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM Location WHERE RecID=?",
                &[SqlParam::Int(rec_id)],
                json!(0),
            )
            .await?,
    );
    if copies != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "This title still has accession copies. Delete the copies first.",
        ));
    }
    conn.execute(
        "DELETE FROM Biblidetails WHERE RecID=?",
        &[SqlParam::Int(rec_id)],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Bibliographic record {rec_id} deleted.")
    })))
}

async fn create_accession(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let rec_id = int_of(payload.get("recId").unwrap_or(&Value::Null));
    if rec_id == 0 {
        return Err(ApiError::bad_request(
            "Please select a bibliographic record.",
        ));
    }
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM Biblidetails WHERE RecID=?",
                &[SqlParam::Int(rec_id)],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found(
            "Bibliographic record does not exist.",
        ));
    }
    let number = save_copy(&mut conn, rec_id, &payload, None).await?;
    conn.commit().await?;
    drop(conn);
    Ok(Json(accession_payload(&state, &number).await?))
}

async fn update_accession(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(acc_no): Path<String>,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let acc_no = acc_no.trim().to_string();
    let mut conn = state.db.conn().await?;
    let exists = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM Location WHERE p852=?",
                &[SqlParam::Str(acc_no.clone())],
                json!(0),
            )
            .await?,
    );
    if exists == 0 {
        return Err(ApiError::not_found("Accession number does not exist."));
    }
    save_copy(&mut conn, 0, &payload, Some(&acc_no)).await?;
    conn.commit().await?;
    drop(conn);
    Ok(Json(accession_payload(&state, &acc_no).await?))
}

async fn delete_accession(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(acc_no): Path<String>,
) -> ApiResult<Json<Value>> {
    let acc_no = acc_no.trim().to_string();
    let mut conn = state.db.conn().await?;
    let issued = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM t_issue WHERE acc_no=?",
                &[SqlParam::Str(acc_no.clone())],
                json!(0),
            )
            .await?,
    );
    if issued != 0 {
        return Err(ApiError::new(
            axum::http::StatusCode::CONFLICT,
            "This copy is issued and cannot be deleted.",
        ));
    }
    conn.execute(
        "DELETE FROM Location WHERE p852=?",
        &[SqlParam::Str(acc_no.clone())],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("Accession copy {acc_no} deleted.")
    })))
}

async fn bulk_replace(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let tag = or_text(payload.get("tag"), "").trim().to_string();
    let sub: String = or_text(payload.get("subfield"), "")
        .trim()
        .chars()
        .take(1)
        .collect();
    let find = or_text(payload.get("find"), "");
    let replace = or_text(payload.get("replace"), "");
    if tag.is_empty() || find.is_empty() {
        return Err(ApiError::bad_request(
            "Please enter the MARC tag and the text to find.",
        ));
    }
    if !truthy(payload.get("confirm").unwrap_or(&Value::Null)) {
        return Err(ApiError::bad_request(
            "Please confirm the global replacement.",
        ));
    }
    let mut conn = state.db.conn().await?;
    let affected = conn
        .execute(
            "UPDATE Biblidetails SET FValue=REPLACE(FValue, ?, ?) \
             WHERE Tag=? AND SbFld=? AND FValue LIKE ?",
            &[
                SqlParam::Str(find.clone()),
                SqlParam::Str(replace),
                SqlParam::Str(tag),
                SqlParam::Str(sub),
                SqlParam::Str(format!("%{find}%")),
            ],
        )
        .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("{affected} MARC field(s) updated."),
        "affected": affected,
    })))
}

#[derive(Deserialize)]
struct ExportQuery {
    #[serde(default)]
    q: String,
    #[serde(default = "default_search_field")]
    field: String,
    limit: Option<i64>,
}

async fn export_records(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<ExportQuery>,
) -> ApiResult<Json<Value>> {
    let result = search_payload(
        &state,
        &query.q,
        &query.field,
        query.limit.unwrap_or(100),
        "",
        false,
    )
    .await?;
    let ids: Vec<i64> = result
        .get("items")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .map(|item| int_of(item.get("RecID").unwrap_or(&Value::Null)))
                .collect()
        })
        .unwrap_or_default();
    if ids.is_empty() {
        return Ok(Json(json!({ "items": [] })));
    }
    let mut conn = state.db.conn().await?;
    let params: Vec<SqlParam> = ids.iter().map(|value| SqlParam::Int(*value)).collect();
    let fields = conn
        .query(
            &format!(
                "SELECT RecID, Tag, Ind, SbFld, FValue FROM Biblidetails \
                 WHERE RecID IN ({}) ORDER BY RecID, TagSrNo, SbFldSrNo",
                placeholders(ids.len())
            ),
            &params,
        )
        .await?;
    let mut grouped: HashMap<i64, Vec<Value>> = HashMap::new();
    for row in fields {
        let rec_id = int_of(row.get("RecID").unwrap_or(&Value::Null));
        grouped.entry(rec_id).or_default().push(row);
    }
    let items: Vec<Value> = ids
        .iter()
        .map(|rec_id| {
            json!({
                "RecID": rec_id,
                "fields": grouped.get(rec_id).cloned().unwrap_or_default(),
            })
        })
        .collect();
    Ok(Json(json!({ "items": items })))
}

async fn import_records(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let records = match payload.get("records") {
        Some(Value::Array(records)) => records.clone(),
        _ => Vec::new(),
    };
    if records.is_empty() {
        return Err(ApiError::bad_request(
            "No records were found in the file.",
        ));
    }
    let mut saved: Vec<i64> = Vec::new();
    let mut conn = state.db.conn().await?;
    for item in records {
        let fields = match item.get("fields") {
            Some(Value::Array(fields)) => fields.clone(),
            _ => Vec::new(),
        };
        if fields.is_empty() {
            continue;
        }
        let rec_id = next_rec_id(&mut conn).await?;
        save_fields(&mut conn, rec_id, &fields).await?;
        saved.push(rec_id);
    }
    conn.commit().await?;
    Ok(Json(json!({
        "message": format!("{} record(s) imported.", saved.len()),
        "recIds": saved,
    })))
}
