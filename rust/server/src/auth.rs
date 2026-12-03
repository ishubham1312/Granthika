use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Duration;

use axum::extract::FromRequestParts;
use axum::http::request::Parts;
use axum::http::HeaderMap;
use base64::Engine;
use hmac::{Hmac, Mac};
use once_cell::sync::Lazy;
use serde_json::{json, Map, Value};
use sha2::Sha256;

use crate::db::SqlParam;
use crate::error::{ApiError, ApiResult};
use crate::AppState;

const DEFAULT_SECRET: &str = "soul3-clone-local";
const TTL_SECONDS: i64 = 60 * 60 * 12;

fn secret() -> Vec<u8> {
    std::env::var("SOUL_CLONE_SECRET")
        .unwrap_or_else(|_| DEFAULT_SECRET.to_string())
        .into_bytes()
}

fn b64(data: &[u8]) -> String {
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(data)
}

fn unb64(data: &str) -> Option<Vec<u8>> {
    base64::engine::general_purpose::URL_SAFE_NO_PAD
        .decode(data)
        .ok()
}

pub fn make_token(username: &str, ttl: i64) -> String {
    let exp = chrono::Utc::now().timestamp() + if ttl == 0 { TTL_SECONDS } else { ttl };
    let payload = json!({"u": username, "exp": exp});
    let body = b64(payload.to_string().as_bytes());
    let mut mac = Hmac::<Sha256>::new_from_slice(&secret()).expect("hmac key");
    mac.update(body.as_bytes());
    let sig = b64(&mac.finalize().into_bytes());
    format!("{body}.{sig}")
}

pub fn read_token(token: &str) -> Option<Value> {
    let (body, sig) = token.split_once('.')?;
    let mut mac = Hmac::<Sha256>::new_from_slice(&secret()).ok()?;
    mac.update(body.as_bytes());
    let expected = b64(&mac.finalize().into_bytes());
    if sig != expected {
        return None;
    }
    let payload: Value = serde_json::from_slice(&unb64(body)?).ok()?;
    let exp = payload.get("exp")?.as_i64().unwrap_or(0);
    if exp < chrono::Utc::now().timestamp() {
        return None;
    }
    Some(payload)
}

static CONTEXT_CACHE: Lazy<Mutex<HashMap<String, (std::time::Instant, Value)>>> =
    Lazy::new(|| Mutex::new(HashMap::new()));

pub fn clear_user_cache(username: Option<&str>) {
    let mut cache = CONTEXT_CACHE.lock().unwrap();
    if let Some(username) = username {
        cache.remove(username);
    } else {
        cache.clear();
    }
}

pub async fn user_context(state: &AppState, username: &str) -> ApiResult<Option<Value>> {
    {
        let cache = CONTEXT_CACHE.lock().unwrap();
        if let Some((at, value)) = cache.get(username) {
            if at.elapsed() < Duration::from_secs(30) {
                return Ok(Some(value.clone()));
            }
        }
    }

    let mut conn = state.db.conn().await?;
    let Some(mut row) = conn
        .query_one(
            "SELECT TOP 1 u.UserId, u.U_Name, u.GroupID, u.LibID, g.GroupName, g.PrivilegeList \
             FROM UserDetail u LEFT JOIN SGroup g ON g.GroupId = u.GroupID \
             WHERE u.U_Name = @P1 ORDER BY u.UserId",
            &[SqlParam::Str(username.to_string())],
        )
        .await?
    else {
        return Ok(None);
    };
    let theme = conn
        .query_one(
            "SELECT TOP 1 Language, [Header], SubHeader, Theme FROM ThemeSettings \
             WHERE U_Name = @P1 COLLATE SQL_Latin1_General_CP1_CI_AS ORDER BY U_Name",
            &[SqlParam::Str(username.to_string())],
        )
        .await?
        .unwrap_or(Value::Object(Map::new()));

    let Some(object) = row.as_object_mut() else {
        return Ok(None);
    };
    let priv_text = object
        .get("PrivilegeList")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim();
    let privileges: Vec<Value> = priv_text
        .split(':')
        .filter(|part| !part.trim().is_empty())
        .map(|part| Value::String(part.to_string()))
        .collect();
    object.insert("Privileges".to_string(), Value::Array(privileges));
    object.insert(
        "Theme".to_string(),
        theme
            .get("Theme")
            .cloned()
            .unwrap_or_else(|| Value::String("deeppurple".to_string())),
    );
    object.insert(
        "Language".to_string(),
        theme
            .get("Language")
            .cloned()
            .unwrap_or_else(|| Value::String("English".to_string())),
    );
    object.insert(
        "Header".to_string(),
        theme.get("Header").cloned().unwrap_or(Value::Null),
    );
    object.insert(
        "SubHeader".to_string(),
        theme.get("SubHeader").cloned().unwrap_or(Value::Null),
    );
    object.remove("PrivilegeList");

    CONTEXT_CACHE
        .lock()
        .unwrap()
        .insert(username.to_string(), (std::time::Instant::now(), row.clone()));
    Ok(Some(row))
}

pub fn token_from_headers(headers: &HeaderMap) -> Option<String> {
    let header = headers.get("authorization")?.to_str().ok()?;
    if !header.to_lowercase().starts_with("bearer ") {
        return None;
    }
    Some(header[7..].trim().to_string())
}

pub async fn authenticate(state: &AppState, headers: &HeaderMap) -> ApiResult<Value> {
    let token = token_from_headers(headers)
        .ok_or_else(|| ApiError::unauthorized("Session expired. Please log in again."))?;
    let payload = read_token(&token)
        .ok_or_else(|| ApiError::unauthorized("Session expired. Please log in again."))?;
    let username = payload
        .get("u")
        .and_then(Value::as_str)
        .ok_or_else(|| ApiError::unauthorized("Session expired. Please log in again."))?;
    user_context(state, username)
        .await?
        .ok_or_else(|| ApiError::unauthorized("User no longer exists."))
}

pub fn require_privilege(user: &Value, code: &str) -> ApiResult<()> {
    let allowed = user
        .get("Privileges")
        .and_then(Value::as_array)
        .map(|items| {
            items.iter().any(|item| {
                item.as_str()
                    .map(|value| value == "999" || value == code)
                    .unwrap_or(false)
            })
        })
        .unwrap_or(false);
    if allowed {
        Ok(())
    } else {
        Err(ApiError::forbidden(
            "You do not have permission for this operation.",
        ))
    }
}

pub struct AuthUser(pub Value);

impl FromRequestParts<AppState> for AuthUser {
    type Rejection = ApiError;

    fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> impl std::future::Future<Output = Result<Self, Self::Rejection>> + Send {
        let state = state.clone();
        let headers = parts.headers.clone();
        async move { Ok(AuthUser(authenticate(&state, &headers).await?)) }
    }
}
