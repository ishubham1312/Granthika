use axum::extract::State;
use axum::http::HeaderMap;
use axum::routing::{get, post};
use axum::{Json, Router};
use serde_json::{json, Value};

use crate::auth;
use crate::config::{list_odbc_dsns, save_config_file, Settings, SetupInput};
use crate::db::Db;
use crate::error::{ApiError, ApiResult};
use crate::routes::auth::get_library;
use crate::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/setup/status", get(setup_status))
        .route("/api/setup/test", post(test_connection))
        .route("/api/setup/databases", post(list_databases))
        .route("/api/setup/save", post(save_connection))
}

async fn setup_status(State(state): State<AppState>, headers: HeaderMap) -> ApiResult<Json<Value>> {
    let configured = state.is_configured();
    let is_admin = match auth::authenticate(&state, &headers).await {
        Ok(user) => auth::require_privilege(&user, "999").is_ok(),
        Err(_) => false,
    };

    // Once configured, never expose server IP, username, DSNs, or registry defaults
    // to unauthenticated callers.
    if configured && !is_admin {
        return Ok(Json(json!({
            "configured": true,
            "source": "saved",
            "config": Value::Null,
            "soulDetected": { "found": false },
            "dsns": [],
        })));
    }

    let settings = state.current_settings();
    let expose_dsns = is_admin
        || std::env::var("GRANTHIKA_EXPOSE_LOCAL_DSNS")
            .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
            .unwrap_or(false);
    let dsns = if expose_dsns {
        list_odbc_dsns()
    } else {
        Vec::new()
    };
    let soul_guard = state.current_soul_defaults();
    let soul_detected = match &soul_guard {
        Some(soul) => {
            let mut val = serde_json::to_value(soul.to_public()).unwrap_or(Value::Null);
            if let Value::Object(ref mut map) = val {
                map.insert("found".to_string(), Value::Bool(true));
            }
            val
        }
        None => json!({ "found": false }),
    };

    Ok(Json(json!({
        "configured": configured,
        "source": state.current_source(),
        "config": settings.to_public(),
        "soulDetected": soul_detected,
        "dsns": dsns,
    })))
}

fn resolve_input(state: &AppState, input: &SetupInput) -> ApiResult<Settings> {
    let current = state.current_settings();
    let soul = state.current_soul_defaults();
    Settings::from_setup_input(input, &current, soul.as_ref())
        .map_err(ApiError::bad_request)
}

async fn ensure_setup_authorized(state: &AppState, headers: &HeaderMap) -> ApiResult<()> {
    if !state.is_configured() {
        return Ok(());
    }
    if let Ok(user) = auth::authenticate(state, headers).await {
        return auth::require_privilege(&user, "999");
    }
    // Allow recovery setup if the currently saved DB is unreachable (cannot log in yet).
    if state.db.ping().await.is_err() {
        return Ok(());
    }
    let user = auth::authenticate(state, headers).await?;
    auth::require_privilege(&user, "999")
}

async fn probe_settings(settings: &Settings) -> ApiResult<(String, String, bool)> {
    let probe = Db::new_ephemeral(settings);
    let mut conn = probe.conn().await?;
    let info = conn
        .query_one(
            "SELECT @@VERSION AS version, DB_NAME() AS db_name",
            &[],
        )
        .await?
        .unwrap_or(Value::Null);
    let version = info
        .get("version")
        .and_then(Value::as_str)
        .unwrap_or("")
        .lines()
        .next()
        .unwrap_or("SQL Server")
        .trim()
        .to_string();
    let db_name = info
        .get("db_name")
        .and_then(Value::as_str)
        .unwrap_or(&settings.database)
        .trim()
        .to_string();

    let table_count = conn
        .scalar(
            "SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME IN ('UserDetail', 'm_libinfo')",
            &[],
        )
        .await?
        .and_then(|v| v.as_i64())
        .unwrap_or(0);

    Ok((version, db_name, table_count >= 1))
}

async fn test_connection(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<SetupInput>,
) -> ApiResult<Json<Value>> {
    ensure_setup_authorized(&state, &headers).await?;
    let settings = resolve_input(&state, &input)?;
    let (sql_version, db_name, is_soul_db) = probe_settings(&settings).await?;

    let message = if is_soul_db {
        format!("Connected to \"{db_name}\" — SOUL database verified.")
    } else {
        format!(
            "Connected to \"{db_name}\", but SOUL tables (UserDetail) were not found in this database."
        )
    };

    Ok(Json(json!({
        "ok": true,
        "server": settings.server,
        "database": db_name,
        "sqlVersion": sql_version,
        "isSoulDatabase": is_soul_db,
        "message": message,
    })))
}

async fn list_databases(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(mut input): Json<SetupInput>,
) -> ApiResult<Json<Value>> {
    ensure_setup_authorized(&state, &headers).await?;
    if input.database.trim().is_empty() {
        input.database = "master".to_string();
    }
    let mut settings = resolve_input(&state, &input)?;
    settings.database = "master".to_string();

    let probe = Db::new_ephemeral(&settings);
    let mut conn = probe.conn().await?;
    let rows = conn
        .query(
            "SELECT name FROM sys.databases \
             WHERE state = 0 AND HAS_DBACCESS(name) = 1 \
               AND name NOT IN ('master', 'tempdb', 'model', 'msdb') \
             ORDER BY name",
            &[],
        )
        .await?;

    let mut databases: Vec<String> = rows
        .into_iter()
        .filter_map(|row| row.get("name").and_then(Value::as_str).map(|s| s.trim().to_string()))
        .filter(|name| !name.is_empty())
        .collect();

    if databases.is_empty() {
        let fallback = conn
            .query(
                "SELECT name FROM sys.databases WHERE state = 0 AND HAS_DBACCESS(name) = 1 ORDER BY name",
                &[],
            )
            .await?;
        databases = fallback
            .into_iter()
            .filter_map(|row| row.get("name").and_then(Value::as_str).map(|s| s.trim().to_string()))
            .filter(|name| !name.is_empty())
            .collect();
    }

    Ok(Json(json!({ "databases": databases })))
}

async fn save_connection(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<SetupInput>,
) -> ApiResult<Json<Value>> {
    ensure_setup_authorized(&state, &headers).await?;
    let settings = resolve_input(&state, &input)?;
    let (_, db_name, is_soul_db) = probe_settings(&settings).await?;
    if !is_soul_db {
        return Err(ApiError::bad_request(format!(
            "Connected to \"{db_name}\", but SOUL tables (UserDetail) were not found. Please select a valid SOUL 3.0 database."
        )));
    }

    save_config_file(&settings).map_err(ApiError::internal)?;
    state.reconfigure(settings.clone(), "saved");

    let library = match state.db.conn().await {
        Ok(mut conn) => get_library(&mut conn).await.ok(),
        Err(_) => None,
    };

    Ok(Json(json!({
        "ok": true,
        "configured": true,
        "config": settings.to_public(),
        "library": library,
        "message": format!("Connected to \"{db_name}\"."),
    })))
}
