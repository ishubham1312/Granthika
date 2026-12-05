use chrono::{Datelike, Duration, Local, NaiveDate, NaiveDateTime, NaiveTime, Timelike};
use serde::Deserialize;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};

use axum::extract::{Path, Query, State};
use axum::routing::{get, post};
use axum::{Json, Router};

use crate::auth::AuthUser;
use crate::db::{Conn, SqlParam};
use crate::error::{ApiError, ApiResult};
use crate::routes::common::{
    float_of, int_of, param_datetime, parse_db_datetime, placeholders, round2, text, text_of,
    truthy,
};
use crate::AppState;

const TITLE_SQL: &str = "(SELECT TOP 1 b.FValue FROM Biblidetails b \
     WHERE b.RecID = l.RecID AND b.Tag = '245' AND b.SbFld = 'a')";
const AUTHOR_SQL: &str = "(SELECT TOP 1 b.FValue FROM Biblidetails b \
     WHERE b.RecID = l.RecID AND b.Tag IN ('100','110','111','130') \
     AND b.SbFld = 'a' ORDER BY b.Tag)";

const CIRC_POLICY: crate::auth::PrivilegePolicy = crate::auth::PrivilegePolicy {
    read_ranges: &[(300, 399)],
    read_codes: &[],
    write_ranges: &[(300, 399)],
    write_codes: &[],
};

pub fn router(state: AppState) -> Router<AppState> {
    Router::new()
        .route("/api/circulation/item/{acc_no}", get(item))
        .route("/api/circulation/member/{code}", get(member))
        .route("/api/circulation/issue", post(issue))
        .route("/api/circulation/return", post(return_item))
        .route("/api/circulation/fine/{acc_no}", get(fine))
        .route("/api/circulation/renew", post(renew))
        .route("/api/circulation/issued", get(issued))
        .route("/api/circulation/overdue", get(overdue))
        .route("/api/circulation/dues/{mem_cd}", get(dues))
        .route_layer(axum::middleware::from_fn_with_state(
            (state, CIRC_POLICY),
            crate::auth::enforce_policy,
        ))
}

fn value_key(value: &Value) -> String {
    text_of(value)
}

fn param_of(value: Option<&Value>) -> SqlParam {
    match value {
        None | Some(Value::Null) => SqlParam::Null,
        Some(Value::Number(number)) => {
            if let Some(int) = number.as_i64() {
                SqlParam::Int(int)
            } else {
                SqlParam::Float(number.as_f64().unwrap_or(0.0))
            }
        }
        Some(Value::Bool(value)) => SqlParam::Bool(*value),
        Some(other) => SqlParam::Str(text_of(other)),
    }
}

fn int_or(value: Option<&Value>, default: i64) -> i64 {
    match value {
        None | Some(Value::Null) => default,
        Some(value) if truthy(value) => int_of(value),
        Some(_) => default,
    }
}

fn float_or(value: Option<&Value>, default: f64) -> f64 {
    match value {
        None | Some(Value::Null) => default,
        Some(value) if truthy(value) => float_of(value),
        Some(_) => default,
    }
}

fn now_zero() -> NaiveDateTime {
    let now = Local::now().naive_local();
    NaiveDateTime::new(now.date(), now.time().with_nanosecond(0).unwrap_or(now.time()))
}

async fn attach_titles(conn: &mut Conn, rows: &mut [Value]) -> ApiResult<()> {
    let mut rec_ids: Vec<i64> = Vec::new();
    for row in rows.iter() {
        if let Some(rec_id) = row.get("RecID") {
            if !rec_id.is_null() {
                let value = int_of(rec_id);
                if !rec_ids.contains(&value) {
                    rec_ids.push(value);
                }
            }
        }
    }
    let mut titles: HashMap<String, Value> = HashMap::new();
    let mut authors: HashMap<String, (String, Value)> = HashMap::new();
    if !rec_ids.is_empty() {
        let sql = format!(
            "SELECT RecID, Tag, FValue FROM Biblidetails \
             WHERE RecID IN ({}) AND SbFld = 'a' \
             AND Tag IN ('245','100','110','111','130') ORDER BY RecID, Tag",
            placeholders(rec_ids.len())
        );
        let params: Vec<SqlParam> = rec_ids.iter().map(|value| SqlParam::Int(*value)).collect();
        let fields = conn.query(&sql, &params).await?;
        for field in fields {
            let rec_id = value_key(field.get("RecID").unwrap_or(&Value::Null));
            let tag = text(&field, "Tag").trim().to_string();
            let field_value = field.get("FValue").cloned().unwrap_or(Value::Null);
            if tag == "245" {
                titles.entry(rec_id).or_insert(field_value);
            } else if ["100", "110", "111", "130"].contains(&tag.as_str()) {
                let replace = match authors.get(&rec_id) {
                    Some((current_tag, _)) => tag < *current_tag,
                    None => true,
                };
                if replace {
                    authors.insert(rec_id, (tag, field_value));
                }
            }
        }
    }
    for row in rows.iter_mut() {
        let rec_id = value_key(row.get("RecID").unwrap_or(&Value::Null));
        let title = titles.get(&rec_id).cloned().unwrap_or(Value::Null);
        let author = authors
            .get(&rec_id)
            .map(|(_, value)| value.clone())
            .unwrap_or(Value::Null);
        if let Some(object) = row.as_object_mut() {
            object.insert("title".to_string(), title);
            object.insert("author".to_string(), author);
        }
    }
    Ok(())
}

async fn member_row(conn: &mut Conn, code: &str) -> ApiResult<Option<Value>> {
    conn.query_one(
        "SELECT TOP 1 m.mem_cd, m.mem_id, m.mem_firstnm, m.mem_midnm, m.mem_lstnm, \
                m.mem_ctgry, m.mem_status, m.mem_effctupto, m.mem_entry_dt, \
                m.no_due_tag, m.mem_maxdue_amt, m.mem_fine_amt, m.mem_email, \
                m.mem_dept, m.mem_prmntphone, m.remarks, \
                c.ctgry_desc, c.max_BookAllow, c.max_due \
         FROM m_member m \
         LEFT JOIN m_ctgry c ON c.ctgry_cd = m.mem_ctgry \
         WHERE m.mem_cd = ? OR m.mem_id = ? \
         ORDER BY CASE WHEN m.mem_cd = ? THEN 0 ELSE 1 END",
        &[
            SqlParam::Str(code.to_string()),
            SqlParam::Str(code.to_string()),
            SqlParam::Str(code.to_string()),
        ],
    )
    .await
}

async fn privileges(conn: &mut Conn, category: Option<&Value>) -> ApiResult<Vec<Value>> {
    conn.query(
        "SELECT mcm.media_cd, lm.Description AS media, \
                mcm.iss_period, mcm.max_allowed, mcm.max_reserve, mcm.res_period, \
                mcm.fine_charges, mcm.fine_phase_1_prd, mcm.fine_phase_1_charge, \
                mcm.fine_phase_2_prd, mcm.fine_phase_2_charge \
         FROM m_ctgry_media mcm \
         JOIN LibMaterials lm ON lm.Code = mcm.media_cd \
         WHERE mcm.ctgry_cd = ? \
         ORDER BY lm.Description",
        &[param_of(category)],
    )
    .await
}

async fn issued_counts(conn: &mut Conn, mem_cd: &str) -> ApiResult<HashMap<String, i64>> {
    let rows = conn
        .query(
            "SELECT l.Material, COUNT(*) AS n FROM t_issue i \
             JOIN Location l ON l.p852 = i.acc_no WHERE i.mem_cd = ? GROUP BY l.Material",
            &[SqlParam::Str(mem_cd.to_string())],
        )
        .await?;
    Ok(rows
        .iter()
        .map(|row| {
            (
                text(row, "Material"),
                int_of(row.get("n").unwrap_or(&Value::Null)),
            )
        })
        .collect())
}

async fn item_row(conn: &mut Conn, acc_no: &str) -> ApiResult<Option<Value>> {
    conn.query_one(
        &format!(
            "SELECT l.*, s.status_dscr, lm.Description AS media, \
                    {TITLE_SQL} AS title, {AUTHOR_SQL} AS author \
             FROM Location l \
             LEFT JOIN m_bkstatus s ON s.bk_issue_stat = l.Status \
             LEFT JOIN LibMaterials lm ON lm.Code = l.Material \
             WHERE l.p852 = ?"
        ),
        &[SqlParam::Str(acc_no.to_string())],
    )
    .await
}

async fn next_due_date(
    conn: &mut Conn,
    category: Option<&Value>,
    media: Option<&Value>,
) -> ApiResult<NaiveDate> {
    let privilege = conn
        .query_one(
            "SELECT TOP 1 iss_period FROM m_ctgry_media WHERE ctgry_cd = ? AND media_cd = ?",
            &[param_of(category), param_of(media)],
        )
        .await?;
    let period = int_or(
        privilege
            .as_ref()
            .and_then(|row| row.get("iss_period")),
        0,
    );
    let mut due = Local::now().date_naive() + Duration::days(period);
    let weekoff_row = conn
        .query_one("SELECT TOP 1 WeekOffDay FROM m_weekoffDay", &[])
        .await?;
    let weekoff = int_or(
        weekoff_row.as_ref().and_then(|row| row.get("WeekOffDay")),
        -1,
    );
    let festivals: HashSet<String> = conn
        .query("SELECT festival_dt FROM m_calender", &[])
        .await?
        .iter()
        .map(|row| text(row, "festival_dt").chars().take(10).collect())
        .collect();
    while due.weekday().num_days_from_monday() as i64 == weekoff
        || festivals.contains(&due.format("%Y-%m-%d").to_string())
    {
        due += Duration::days(1);
        if due.weekday().num_days_from_monday() as i64 == weekoff {
            due += Duration::days(1);
        }
    }
    Ok(due)
}

async fn fine_calc(conn: &mut Conn, mem_cd: &str, acc_no: &str) -> ApiResult<Value> {
    let Some(issue) = conn
        .query_one(
            "SELECT TOP 1 * FROM t_issue WHERE acc_no = ?",
            &[SqlParam::Str(acc_no.to_string())],
        )
        .await?
    else {
        return Ok(json!({"days": 0, "amount": 0.0, "issued": null, "due": null}));
    };
    let member = conn
        .query_one(
            "SELECT mem_ctgry FROM m_member WHERE mem_cd = ?",
            &[SqlParam::Str(mem_cd.to_string())],
        )
        .await?;
    let item = conn
        .query_one(
            "SELECT Material FROM Location WHERE p852 = ?",
            &[SqlParam::Str(acc_no.to_string())],
        )
        .await?;
    let privilege = conn
        .query_one(
            "SELECT TOP 1 * FROM m_ctgry_media WHERE ctgry_cd = ? AND media_cd = ?",
            &[
                param_of(member.as_ref().and_then(|row| row.get("mem_ctgry"))),
                param_of(item.as_ref().and_then(|row| row.get("Material"))),
            ],
        )
        .await?
        .unwrap_or(Value::Object(Map::new()));
    let due = parse_db_datetime(issue.get("due_dt").unwrap_or(&Value::Null))
        .unwrap_or_else(|| Local::now().naive_local());
    let days = (Local::now().date_naive() - due.date()).num_days().max(0);
    let amount = if days == 0 {
        0.0
    } else {
        let p1 = int_or(privilege.get("fine_phase_1_prd"), 0);
        let c1 = float_or(privilege.get("fine_phase_1_charge"), 0.0);
        let p2 = int_or(privilege.get("fine_phase_2_prd"), 0);
        let c2 = float_or(privilege.get("fine_phase_2_charge"), 0.0);
        let flat = float_or(privilege.get("fine_charges"), 0.0);
        let stage1 = if p1 != 0 { days.min(p1) } else { days };
        let mut amount = stage1 as f64 * c1;
        let remaining = days - stage1;
        if remaining > 0 {
            let stage2 = if p2 != 0 { remaining.min(p2) } else { remaining };
            amount += stage2 as f64 * c2;
            if remaining > stage2 {
                amount += flat;
            }
        }
        amount
    };
    Ok(json!({
        "days": days,
        "amount": round2(amount),
        "issued": issue.get("iss_dt").cloned().unwrap_or(Value::Null),
        "due": issue.get("due_dt").cloned().unwrap_or(Value::Null),
        "privilege": privilege,
    }))
}

async fn item(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(acc_no): Path<String>,
) -> ApiResult<Json<Value>> {
    let acc_no = acc_no.trim().to_string();
    let mut conn = state.db.conn().await?;
    let Some(mut row) = item_row(&mut conn, &acc_no).await? else {
        return Err(ApiError::not_found(format!(
            "Accession number ({acc_no}) does not exist."
        )));
    };
    let issue = conn
        .query_one(
            "SELECT * FROM t_issue WHERE acc_no = ?",
            &[SqlParam::Str(acc_no.clone())],
        )
        .await?;
    let rec_id = row.get("RecID").cloned().unwrap_or(Value::Null);
    let reservations = conn
        .query(
            "SELECT mem_cd, hold_dt, sr_no FROM t_reserve WHERE record_no = ? ORDER BY sr_no",
            &[param_of(Some(&rec_id))],
        )
        .await?;
    let copy_count = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM Location WHERE RecID = ?",
                &[param_of(Some(&rec_id))],
                json!(0),
            )
            .await?,
    );
    if let Some(object) = row.as_object_mut() {
        object.insert("issue".to_string(), issue.unwrap_or(Value::Null));
        object.insert("reservations".to_string(), Value::Array(reservations));
        object.insert("copyCount".to_string(), json!(copy_count));
    }
    Ok(Json(row))
}

async fn member(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(code): Path<String>,
) -> ApiResult<Json<Value>> {
    let code = code.trim().to_string();
    let mut conn = state.db.conn().await?;
    let Some(mut row) = member_row(&mut conn, &code).await? else {
        return Err(ApiError::not_found(format!(
            "Member code/id ({code}) does not exists."
        )));
    };
    let name = ["mem_firstnm", "mem_midnm", "mem_lstnm"]
        .iter()
        .filter_map(|key| {
            let value = text(&row, key);
            let value = value.trim().to_string();
            if value.is_empty() {
                None
            } else {
                Some(value)
            }
        })
        .collect::<Vec<_>>()
        .join(" ");
    let mem_cd = text(&row, "mem_cd");
    let category = row.get("mem_ctgry").cloned().unwrap_or(Value::Null);
    let mut privileges = privileges(&mut conn, Some(&category)).await?;
    let counts = issued_counts(&mut conn, &mem_cd).await?;
    for privilege in privileges.iter_mut() {
        let media_cd = text(privilege, "media_cd");
        if let Some(object) = privilege.as_object_mut() {
            object.insert(
                "currentIssued".to_string(),
                json!(counts.get(&media_cd).copied().unwrap_or(0)),
            );
        }
    }
    let issued = conn
        .query(
            &format!(
                "SELECT i.acc_no, i.iss_dt, i.due_dt, l.Status, l.RecID, \
                        {TITLE_SQL} AS title, {AUTHOR_SQL} AS author \
                 FROM t_issue i \
                 LEFT JOIN Location l ON l.p852 = i.acc_no \
                 WHERE i.mem_cd = ? \
                 ORDER BY i.due_dt"
            ),
            &[SqlParam::Str(mem_cd.clone())],
        )
        .await?;
    let issued_count = issued.len() as i64;
    let due_amount = float_of(
        &conn
            .scalar_or(
                "SELECT SUM(due_amt) FROM t_memdue WHERE mem_cd = ?",
                &[SqlParam::Str(mem_cd.clone())],
                json!(0),
            )
            .await?,
    );
    let reservations = conn
        .query(
            "SELECT * FROM t_reserve WHERE mem_cd = ? ORDER BY sr_no",
            &[SqlParam::Str(mem_cd.clone())],
        )
        .await?;
    if let Some(object) = row.as_object_mut() {
        object.insert("name".to_string(), Value::String(name));
        object.insert("privileges".to_string(), Value::Array(privileges));
        object.insert("issued".to_string(), Value::Array(issued));
        object.insert("issuedCount".to_string(), json!(issued_count));
        object.insert("dueAmount".to_string(), json!(due_amount));
        object.insert("reservations".to_string(), Value::Array(reservations));
    }
    Ok(Json(row))
}

async fn issue(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let mem_cd = text_of(payload.get("mem_cd").unwrap_or(&Value::Null))
        .trim()
        .to_string();
    let acc_no = text_of(payload.get("acc_no").unwrap_or(&Value::Null))
        .trim()
        .to_string();
    if mem_cd.is_empty() {
        return Err(ApiError::bad_request("Please enter member code."));
    }
    if acc_no.is_empty() {
        return Err(ApiError::bad_request("Please enter accession number."));
    }
    let mut conn = state.db.conn().await?;
    let Some(member) = member_row(&mut conn, &mem_cd).await? else {
        return Err(ApiError::not_found(format!(
            "Member code/id ({mem_cd}) does not exists."
        )));
    };
    let remarks = text(&member, "remarks").trim().to_string();
    if text(&member, "mem_status").to_uppercase() == "S" {
        if !remarks.is_empty() {
            return Err(ApiError::bad_request(format!(
                "Member is suspended due to '{remarks}',you can not issue item(s) to this member."
            )));
        }
        return Err(ApiError::bad_request(
            "Member is suspended, you can not issue item(s) to this member.",
        ));
    }
    let valid_upto: String = text_of(member.get("mem_effctupto").unwrap_or(&Value::Null))
        .chars()
        .take(10)
        .collect();
    if !valid_upto.is_empty() {
        let valid_date = NaiveDate::parse_from_str(&valid_upto, "%Y-%m-%d")
            .unwrap_or(NaiveDate::MAX);
        if valid_date < Local::now().date_naive() {
            return Err(ApiError::bad_request(
                "Membership of this member is expire.",
            ));
        }
    }
    let member_code = text(&member, "mem_cd");
    let due_amount = float_of(
        &conn
            .scalar_or(
                "SELECT SUM(due_amt) FROM t_memdue WHERE mem_cd = ?",
                &[SqlParam::Str(member_code.clone())],
                json!(0),
            )
            .await?,
    );
    let max_due = float_or(member.get("mem_maxdue_amt"), 0.0);
    if due_amount > max_due && max_due != 0.0 {
        return Err(ApiError::bad_request(
            "Due amount of this member exceed maximum allowed due.",
        ));
    }
    if text(&member, "no_due_tag").to_uppercase() == "Y" {
        return Err(ApiError::bad_request("Member has no due certificate."));
    }
    let Some(item) = item_row(&mut conn, &acc_no).await? else {
        return Err(ApiError::not_found(format!(
            "Accession number ({acc_no}) does not exist."
        )));
    };
    let status = text(&item, "Status");
    if !matches!(status.as_str(), "AV" | "AR") {
        let status_label = {
            let description = text(&item, "status_dscr");
            if description.is_empty() {
                status.clone()
            } else {
                description
            }
        };
        return Err(ApiError::bad_request(format!(
            "Book is not available for issue (status: {status_label})."
        )));
    }
    let existing = conn
        .query_one(
            "SELECT TOP 1 * FROM t_issue WHERE acc_no = ?",
            &[SqlParam::Str(acc_no.clone())],
        )
        .await?;
    if existing.is_some() {
        return Err(ApiError::bad_request("This item is already issued."));
    }
    let category = member.get("mem_ctgry").cloned().unwrap_or(Value::Null);
    let privileges = privileges(&mut conn, Some(&category)).await?;
    let material = text(&item, "Material");
    let Some(privilege) = privileges
        .iter()
        .find(|privilege| text(privilege, "media_cd") == material)
    else {
        return Err(ApiError::bad_request(
            "Member privileges not found for this media.",
        ));
    };
    let counts = issued_counts(&mut conn, &member_code).await?;
    if counts.get(&material).copied().unwrap_or(0) >= int_or(privilege.get("max_allowed"), 0) {
        return Err(ApiError::bad_request(
            "You can not issue items which exeeds the maximum items defined in category.",
        ));
    }
    let max_books = int_or(member.get("max_BookAllow"), 0);
    let total_issued: i64 = counts.values().sum();
    if max_books != 0 && total_issued >= max_books {
        return Err(ApiError::bad_request(
            "You can not issue items which exeeds the maximum items defined in category.",
        ));
    }
    let due = next_due_date(
        &mut conn,
        member.get("mem_ctgry"),
        item.get("Material"),
    )
    .await?;
    let now = now_zero();
    let user_name = text(&user, "U_Name");
    conn.execute(
        "INSERT INTO t_issue (mem_cd, acc_no, iss_dt, user_cd, due_dt) VALUES (?,?,?,?,?)",
        &[
            SqlParam::Str(member_code.clone()),
            SqlParam::Str(acc_no.clone()),
            param_datetime(now),
            SqlParam::Str(user_name),
            param_datetime(due.and_time(NaiveTime::MIN)),
        ],
    )
    .await?;
    conn.execute(
        "DELETE FROM t_reserve WHERE mem_cd = ?",
        &[SqlParam::Str(member_code.clone())],
    )
    .await?;
    let rec_id = item.get("RecID").cloned().unwrap_or(Value::Null);
    let remaining = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM t_reserve WHERE record_no = ?",
                &[param_of(Some(&rec_id))],
                json!(0),
            )
            .await?,
    );
    conn.execute(
        "UPDATE Location SET status = ? WHERE p852 = ?",
        &[
            SqlParam::Str(if remaining != 0 { "IR" } else { "IS" }.to_string()),
            SqlParam::Str(acc_no.clone()),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "ok": true,
        "message": "Item issued successfully.",
        "dueDate": due.format("%Y-%m-%d").to_string(),
        "member": member_code,
        "accNo": acc_no,
    })))
}

async fn return_item(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let acc_no = text_of(payload.get("acc_no").unwrap_or(&Value::Null))
        .trim()
        .to_string();
    if acc_no.is_empty() {
        return Err(ApiError::bad_request("Please enter accession number."));
    }
    let pay_now = payload
        .get("pay_now")
        .and_then(Value::as_bool)
        .unwrap_or(true);
    let fine_amount = payload.get("fine_amount").and_then(|value| {
        if value.is_null() {
            None
        } else {
            Some(float_of(value))
        }
    });
    let mut conn = state.db.conn().await?;
    let Some(issue_row) = conn
        .query_one(
            "SELECT TOP 1 * FROM t_issue WHERE acc_no = ?",
            &[SqlParam::Str(acc_no.clone())],
        )
        .await?
    else {
        return Err(ApiError::not_found("This item is not issued."));
    };
    let Some(item) = item_row(&mut conn, &acc_no).await? else {
        return Err(ApiError::not_found(format!(
            "Accession number ({acc_no}) does not exist."
        )));
    };
    let mem_cd = text(&issue_row, "mem_cd");
    let fine = fine_calc(&mut conn, &mem_cd, &acc_no).await?;
    let amount = fine_amount.unwrap_or_else(|| float_of(fine.get("amount").unwrap_or(&Value::Null)));
    let now = now_zero();
    let slip_no = next_slip(&mut conn).await?;
    let user_name = text(&user, "U_Name");
    conn.execute(
        "INSERT INTO t_receive (mem_cd,accn_no,iss_dt,iss_user_cd,recv_dt,recv_user_cd,slip_no,recv_status) \
         VALUES (?,?,?,?,?,?,?,?)",
        &[
            param_of(Some(&Value::String(mem_cd.clone()))),
            SqlParam::Str(acc_no.clone()),
            param_of(issue_row.get("iss_dt")),
            param_of(issue_row.get("user_cd")),
            param_datetime(now),
            SqlParam::Str(user_name.clone()),
            SqlParam::Str(slip_no.clone()),
            SqlParam::Str("R".to_string()),
        ],
    )
    .await?;
    conn.execute(
        "DELETE FROM t_issue WHERE acc_no = ?",
        &[SqlParam::Str(acc_no.clone())],
    )
    .await?;
    let rec_id = item.get("RecID").cloned().unwrap_or(Value::Null);
    let remaining = int_of(
        &conn
            .scalar_or(
                "SELECT COUNT(*) FROM t_reserve WHERE record_no = ?",
                &[param_of(Some(&rec_id))],
                json!(0),
            )
            .await?,
    );
    conn.execute(
        "UPDATE Location SET status = ? WHERE p852 = ?",
        &[
            SqlParam::Str(if remaining != 0 { "AR" } else { "AV" }.to_string()),
            SqlParam::Str(acc_no.clone()),
        ],
    )
    .await?;
    if amount > 0.0 {
        if pay_now {
            let rcpt_no = next_receipt(&mut conn).await?;
            conn.execute(
                "INSERT INTO t_memrcpt (slip_no,fine_desc,slip_dt,mem_cd,rcpt_no,rcpt_dt,\
                 rcpt_amt,chq_drft_no,Bank_br,user_cd) VALUES (?,?,?,?,?,?,?,?,?,?)",
                &[
                    SqlParam::Str(slip_no.clone()),
                    SqlParam::Str("OVERDUE".to_string()),
                    param_datetime(now),
                    SqlParam::Str(mem_cd.clone()),
                    SqlParam::Str(rcpt_no),
                    param_datetime(now),
                    SqlParam::Float(amount),
                    SqlParam::Null,
                    SqlParam::Null,
                    SqlParam::Str(user_name.clone()),
                ],
            )
            .await?;
            conn.execute(
                "INSERT INTO t_memfine (slip_no,fine_desc,slip_dt,mem_cd,accn_no,iss_dt,ret_dt,\
                 fine_amt,user_cd) VALUES (?,?,?,?,?,?,?,?,?)",
                &[
                    SqlParam::Str(slip_no.clone()),
                    SqlParam::Str("OVERDUE".to_string()),
                    param_datetime(now),
                    SqlParam::Str(mem_cd.clone()),
                    SqlParam::Str(acc_no.clone()),
                    param_of(issue_row.get("iss_dt")),
                    param_datetime(now),
                    SqlParam::Float(amount),
                    SqlParam::Str(user_name),
                ],
            )
            .await?;
        } else {
            conn.execute(
                "INSERT INTO t_memdue (slip_no,mem_cd,slip_dt,lst_rcpt_no,lst_rcpt_dt,due_amt) \
                 VALUES (?,?,?,?,?,?)",
                &[
                    SqlParam::Str(slip_no.clone()),
                    SqlParam::Str(mem_cd.clone()),
                    param_datetime(now),
                    SqlParam::Null,
                    SqlParam::Null,
                    SqlParam::Float(amount),
                ],
            )
            .await?;
        }
    }
    conn.commit().await?;
    Ok(Json(json!({
        "ok": true,
        "message": "Item received successfully.",
        "slipNo": slip_no.trim(),
        "fineDays": fine.get("days").cloned().unwrap_or(json!(0)),
        "fineAmount": amount,
        "paid": pay_now && amount > 0.0,
    })))
}

async fn next_slip(conn: &mut Conn) -> ApiResult<String> {
    let year: String = Local::now()
        .date_naive()
        .format("%Y")
        .to_string()
        .chars()
        .skip(2)
        .collect();
    let current = conn
        .scalar_or(
            "SELECT MAX(slip_no) FROM t_memfine WHERE slip_no LIKE ?",
            &[SqlParam::Str(format!("{year}%"))],
            Value::Null,
        )
        .await?;
    let number = if truthy(&current) {
        text_of(&current)
            .trim()
            .chars()
            .skip(2)
            .collect::<String>()
            .parse::<i64>()
            .unwrap_or(0)
    } else {
        0
    };
    Ok(format!("{year}{:05}", number + 1))
}

async fn next_receipt(conn: &mut Conn) -> ApiResult<String> {
    let year: String = Local::now()
        .date_naive()
        .format("%Y")
        .to_string()
        .chars()
        .skip(2)
        .collect();
    let current = conn
        .scalar_or(
            "SELECT MAX(rcpt_no) FROM t_memrcpt WHERE rcpt_no LIKE ?",
            &[SqlParam::Str(format!("{year}%"))],
            Value::Null,
        )
        .await?;
    let number = if truthy(&current) {
        text_of(&current)
            .trim()
            .chars()
            .skip(2)
            .collect::<String>()
            .parse::<i64>()
            .unwrap_or(0)
    } else {
        0
    };
    Ok(format!("{year}{:05}", number + 1))
}

async fn fine(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(acc_no): Path<String>,
) -> ApiResult<Json<Value>> {
    let acc_no = acc_no.trim().to_string();
    let mut conn = state.db.conn().await?;
    let issue = conn
        .query_one(
            "SELECT TOP 1 * FROM t_issue WHERE acc_no = ?",
            &[SqlParam::Str(acc_no.clone())],
        )
        .await?;
    let Some(issue) = issue else {
        return Err(ApiError::not_found("This item is not issued."));
    };
    let mem_cd = text(&issue, "mem_cd");
    let mut result = fine_calc(&mut conn, &mem_cd, &acc_no).await?;
    if let Some(object) = result.as_object_mut() {
        object.insert("mem_cd".to_string(), Value::String(mem_cd));
    }
    Ok(Json(result))
}

async fn renew(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(payload): Json<Value>,
) -> ApiResult<Json<Value>> {
    let acc_no = text_of(payload.get("acc_no").unwrap_or(&Value::Null))
        .trim()
        .to_string();
    let mut conn = state.db.conn().await?;
    let Some(issue_row) = conn
        .query_one(
            "SELECT TOP 1 * FROM t_issue WHERE acc_no = ?",
            &[SqlParam::Str(acc_no.clone())],
        )
        .await?
    else {
        return Err(ApiError::not_found("This item is not issued."));
    };
    let item = item_row(&mut conn, &acc_no).await?.ok_or_else(|| {
        ApiError::internal("Accession number details could not be loaded.")
    })?;
    let mem_cd = text(&issue_row, "mem_cd");
    let Some(member) = member_row(&mut conn, &mem_cd).await? else {
        return Err(ApiError::not_found("Member details not found."));
    };
    let valid_upto: String = text_of(member.get("mem_effctupto").unwrap_or(&Value::Null))
        .chars()
        .take(10)
        .collect();
    let mut expired = false;
    if !valid_upto.is_empty() {
        if let Ok(valid_date) = NaiveDate::parse_from_str(&valid_upto, "%Y-%m-%d") {
            expired = valid_date <= Local::now().date_naive();
        }
    }
    if expired || text(&member, "mem_status").to_uppercase() == "S" {
        return Err(ApiError::bad_request(
            "Membership is suspended or expired, book can not be renewed to this member.",
        ));
    }
    let due_date =
        parse_db_datetime(issue_row.get("due_dt").unwrap_or(&Value::Null))
            .unwrap_or_else(|| Local::now().naive_local());
    if due_date.date() < Local::now().date_naive() {
        return Err(ApiError::bad_request(
            "Member has overdue, you can not renew book.",
        ));
    }
    let due = next_due_date(
        &mut conn,
        member.get("mem_ctgry"),
        item.get("Material"),
    )
    .await?;
    let due_dt = due.and_time(NaiveTime::MIN);
    conn.execute(
        "UPDATE t_issue SET due_dt = ? WHERE acc_no = ?",
        &[param_datetime(due_dt), SqlParam::Str(acc_no.clone())],
    )
    .await?;
    conn.execute(
        "INSERT INTO t_renewlog (mem_cd,accn_no,prev_iss_dt,prev_due_dt,iss_user_cd,\
         current_due_dt,renew_dt,renew_user_cd,reissue_count) VALUES (?,?,?,?,?,?,?,?,?)",
        &[
            SqlParam::Str(mem_cd),
            SqlParam::Str(acc_no.clone()),
            param_of(issue_row.get("iss_dt")),
            param_of(issue_row.get("due_dt")),
            param_of(issue_row.get("user_cd")),
            param_datetime(due_dt),
            param_datetime(now_zero()),
            SqlParam::Str(text(&user, "U_Name")),
            SqlParam::Int(1),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(json!({
        "ok": true,
        "message": "Item renewed successfully.",
        "dueDate": due.format("%Y-%m-%d").to_string(),
    })))
}

#[derive(Deserialize)]
struct PageQuery {
    #[serde(default)]
    q: String,
    page: Option<i64>,
    size: Option<i64>,
}

async fn issued(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<PageQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(50).clamp(1, 200);
    let offset = (page - 1) * size;
    let name_filter =
        "(i.acc_no LIKE ? OR i.mem_cd LIKE ? OR m.mem_firstnm LIKE ? OR m.mem_lstnm LIKE ?)";
    let title_filter =
        "l.RecID IN (SELECT RecID FROM Biblidetails WHERE Tag='245' AND FValue LIKE ?)";
    let from_clause = "FROM t_issue i \
         JOIN m_member m ON m.mem_cd = i.mem_cd \
         LEFT JOIN m_ctgry c ON c.ctgry_cd = m.mem_ctgry \
         LEFT JOIN Location l ON l.p852 = i.acc_no";
    let select_list = "SELECT i.mem_cd, i.acc_no, i.iss_dt, i.due_dt, i.user_cd, \
         m.mem_id, m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, \
         c.ctgry_desc, l.RecID, l.Status";
    let text_query = query.q.trim();
    let (total_sql, rows_sql, params) = if !text_query.is_empty() {
        let like = format!("%{text_query}%");
        let params = vec![SqlParam::Str(like); 5];
        let total_sql = format!(
            "SELECT COUNT(*) FROM (SELECT i.acc_no {from_clause} WHERE {name_filter} \
             UNION SELECT i.acc_no {from_clause} WHERE {title_filter}) x"
        );
        let rows_sql = format!(
            "{select_list} {from_clause} WHERE {name_filter} \
             UNION {select_list} {from_clause} WHERE {title_filter} \
             ORDER BY iss_dt DESC OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY"
        );
        (total_sql, rows_sql, params)
    } else {
        (
            format!("SELECT COUNT(*) {from_clause}"),
            format!(
                "{select_list} {from_clause} \
                 ORDER BY i.iss_dt DESC OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY"
            ),
            Vec::new(),
        )
    };
    let mut conn = state.db.conn().await?;
    let total = int_of(&conn.scalar_or(&total_sql, &params, json!(0)).await?);
    let mut rows = conn.query(&rows_sql, &params).await?;
    attach_titles(&mut conn, &mut rows).await?;
    Ok(Json(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
    })))
}

async fn overdue(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Query(query): Query<PageQuery>,
) -> ApiResult<Json<Value>> {
    let page = query.page.unwrap_or(1).max(1);
    let size = query.size.unwrap_or(100).clamp(1, 500);
    let offset = (page - 1) * size;
    let overdue_filter = "i.due_dt < CAST(GETDATE() AS date)";
    let name_filter =
        "(i.acc_no LIKE ? OR i.mem_cd LIKE ? OR m.mem_firstnm LIKE ? OR m.mem_lstnm LIKE ?)";
    let title_filter =
        "l.RecID IN (SELECT RecID FROM Biblidetails WHERE Tag='245' AND FValue LIKE ?)";
    let from_clause = "FROM t_issue i \
         JOIN m_member m ON m.mem_cd = i.mem_cd \
         LEFT JOIN m_ctgry c ON c.ctgry_cd = m.mem_ctgry \
         LEFT JOIN Location l ON l.p852 = i.acc_no";
    let select_list = "SELECT i.mem_cd, i.acc_no, i.iss_dt, i.due_dt, \
         DATEDIFF(DAY, i.due_dt, GETDATE()) AS overdue_days, \
         m.mem_id, m.mem_firstnm + ' ' + ISNULL(m.mem_lstnm,'') AS member, \
         m.mem_email, c.ctgry_desc, l.RecID";
    let text_query = query.q.trim();
    let (total_sql, rows_sql, params) = if !text_query.is_empty() {
        let like = format!("%{text_query}%");
        let params = vec![SqlParam::Str(like); 5];
        let total_sql = format!(
            "SELECT COUNT(*) FROM (SELECT i.acc_no {from_clause} \
             WHERE {overdue_filter} AND {name_filter} \
             UNION SELECT i.acc_no {from_clause} \
             WHERE {overdue_filter} AND {title_filter}) x"
        );
        let rows_sql = format!(
            "{select_list} {from_clause} WHERE {overdue_filter} AND {name_filter} \
             UNION {select_list} {from_clause} WHERE {overdue_filter} AND {title_filter} \
             ORDER BY due_dt OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY"
        );
        (total_sql, rows_sql, params)
    } else {
        (
            format!("SELECT COUNT(*) {from_clause} WHERE {overdue_filter}"),
            format!(
                "{select_list} {from_clause} WHERE {overdue_filter} \
                 ORDER BY i.due_dt OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY"
            ),
            Vec::new(),
        )
    };
    let mut conn = state.db.conn().await?;
    let total = int_of(&conn.scalar_or(&total_sql, &params, json!(0)).await?);
    let mut rows = conn.query(&rows_sql, &params).await?;
    attach_titles(&mut conn, &mut rows).await?;
    Ok(Json(json!({
        "items": rows,
        "total": total,
        "page": page,
        "size": size,
    })))
}

async fn dues(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Path(mem_cd): Path<String>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let rows = conn
        .query(
            "SELECT * FROM t_memdue WHERE mem_cd = ? AND due_amt > 0 ORDER BY slip_dt",
            &[SqlParam::Str(mem_cd.clone())],
        )
        .await?;
    let fines = conn
        .query(
            "SELECT TOP 50 * FROM t_memfine WHERE mem_cd = ? ORDER BY slip_dt DESC",
            &[SqlParam::Str(mem_cd)],
        )
        .await?;
    let total: f64 = rows
        .iter()
        .map(|row| float_of(row.get("due_amt").unwrap_or(&Value::Null)))
        .sum();
    Ok(Json(json!({
        "dues": rows,
        "fines": fines,
        "total": total,
    })))
}
