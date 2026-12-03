use axum::extract::State;
use axum::routing::get;
use axum::{Json, Router};
use serde_json::{json, Value};

use crate::auth::AuthUser;
use crate::error::ApiResult;
use crate::routes::auth::get_library;
use crate::AppState;

pub fn router() -> Router<AppState> {
    Router::new().route("/api/dashboard", get(dashboard))
}

async fn chart_counts(
    app: &AppState,
    table: &str,
    column: &str,
) -> ApiResult<(i64, i64, i64)> {
    let sql = format!(
        "SELECT \
            SUM(CASE WHEN [{column}] >= CAST(GETDATE() AS date) THEN 1 ELSE 0 END) AS today, \
            SUM(CASE WHEN [{column}] >= DATEADD(DAY, -7, GETDATE()) THEN 1 ELSE 0 END) AS week, \
            SUM(CASE WHEN [{column}] >= DATEADD(DAY, -30, GETDATE()) THEN 1 ELSE 0 END) AS month \
         FROM [{table}] \
         WHERE [{column}] >= DATEADD(DAY, -30, GETDATE()) \
           AND [{column}] <= DATEADD(DAY, 1, GETDATE())"
    );
    let row = app.db.query_one(&sql, &[]).await?.unwrap_or(Value::Null);
    let get = |key: &str| {
        row.get(key)
            .and_then(|value| value.as_i64().or_else(|| value.as_f64().map(|v| v as i64)))
            .unwrap_or(0)
    };
    Ok((get("today"), get("week"), get("month")))
}

async fn dashboard(State(state): State<AppState>, AuthUser(user): AuthUser) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let row = conn
        .query_one(
            "SELECT \
                (SELECT COUNT(*) FROM m_member) AS members, \
                (SELECT COUNT(DISTINCT RecID) FROM Location) AS uniqueMaterial, \
                (SELECT COUNT(*) FROM Location) AS multipleMaterial, \
                (SELECT COUNT(*) FROM a_request WHERE a_r_status = 'A') AS pendingOrder, \
                (SELECT COUNT(*) FROM a_request WHERE a_r_status = 'D') AS pendingReceived, \
                (SELECT COUNT(*) FROM a_request WHERE a_r_status = 'I') AS pendingAccessioning, \
                (SELECT COUNT(DISTINCT lib_nm) FROM ill_libmst WHERE lib_cd LIKE 'IL%') AS illIssued",
            &[],
        )
        .await?
        .unwrap_or(Value::Null);
    let get = |key: &str| {
        row.get(key)
            .and_then(|value| value.as_i64().or_else(|| value.as_f64().map(|v| v as i64)))
            .unwrap_or(0)
    };
    let counts = json!({
        "members": get("members"),
        "uniqueMaterial": get("uniqueMaterial"),
        "multipleMaterial": get("multipleMaterial"),
        "pendingOrder": get("pendingOrder"),
        "pendingReceived": get("pendingReceived"),
        "pendingAccessioning": get("pendingAccessioning"),
        "illIssued": get("illIssued")
    });

    let last_accessions = conn
        .query(
            "SELECT TOP 5 RecID, p852 FROM Location ORDER BY LastOperatedDT DESC, RecID DESC",
            &[],
        )
        .await?;
    let accessions: Vec<String> = last_accessions
        .iter()
        .filter_map(|row| row.get("p852").and_then(Value::as_str))
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .collect();

    let books = chart_counts(&state, "Location", "DateofAcq").await?;
    let issued = chart_counts(&state, "t_issue", "iss_dt").await?;
    let members = chart_counts(&state, "m_member", "mem_entry_dt").await?;
    let library = get_library(&mut conn).await?;
    drop(conn);

    let charts = json!({
        "today": {"newBooks": books.0, "booksIssued": issued.0, "newMembers": members.0},
        "week": {"newBooks": books.1, "booksIssued": issued.1, "newMembers": members.1},
        "month": {"newBooks": books.2, "booksIssued": issued.2, "newMembers": members.2}
    });

    Ok(Json(json!({
        "counts": counts,
        "lastAccessions": accessions,
        "charts": charts,
        "library": library,
        "user": {
            "name": user.get("U_Name").cloned().unwrap_or(Value::Null),
            "group": user.get("GroupName").cloned().unwrap_or_else(|| Value::String(String::new()))
        },
        "version": "3.0.4",
        "edition": "Limited Edition"
    })))
}
