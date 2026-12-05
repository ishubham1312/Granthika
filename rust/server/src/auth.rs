use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use axum::extract::{FromRequestParts, Request, State};
use axum::http::request::Parts;
use axum::http::{HeaderMap, Method};
use axum::middleware::Next;
use axum::response::Response;
use base64::Engine;
use hmac::{Hmac, Mac};
use once_cell::sync::{Lazy, OnceCell};
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};

use crate::crypto;
use crate::db::SqlParam;
use crate::error::{ApiError, ApiResult};
use crate::AppState;

const TTL_SECONDS: i64 = 60 * 60 * 12;
const MAX_TOKEN_LEN: usize = 2048;
const MAX_FAILED_ATTEMPTS: usize = 5;
const RATE_WINDOW: Duration = Duration::from_secs(300);
const MAX_RATE_KEYS: usize = 1024;
const MAX_REVOKED_TOKENS: usize = 4096;

static RUNTIME_KEY: OnceCell<[u8; 32]> = OnceCell::new();

fn secret_key() -> [u8; 32] {
    if let Ok(raw) = std::env::var("SOUL_CLONE_SECRET") {
        let trimmed = raw.trim();
        if !trimmed.is_empty() {
            let digest = Sha256::digest(trimmed.as_bytes());
            let mut key = [0u8; 32];
            key.copy_from_slice(&digest);
            return key;
        }
    }
    *RUNTIME_KEY.get_or_init(crypto::random_bytes::<32>)
}

fn b64(data: &[u8]) -> String {
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(data)
}

fn unb64(data: &str) -> Option<Vec<u8>> {
    base64::engine::general_purpose::URL_SAFE_NO_PAD
        .decode(data)
        .ok()
}

static REVOKED_JTIS: Lazy<Mutex<HashMap<String, i64>>> = Lazy::new(|| Mutex::new(HashMap::new()));
static FAILED_ATTEMPTS: Lazy<Mutex<HashMap<String, Vec<Instant>>>> =
    Lazy::new(|| Mutex::new(HashMap::new()));

pub fn make_token(username: &str, ttl: i64) -> String {
    let now = chrono::Utc::now().timestamp();
    let exp = now + if ttl == 0 { TTL_SECONDS } else { ttl };
    let jti = b64(&crypto::random_bytes::<16>());
    let payload = json!({"u": username, "iat": now, "exp": exp, "jti": jti});
    let body = b64(payload.to_string().as_bytes());
    let key = secret_key();
    let mut mac = Hmac::<Sha256>::new_from_slice(&key).expect("hmac key");
    mac.update(body.as_bytes());
    let sig = b64(&mac.finalize().into_bytes());
    format!("{body}.{sig}")
}

pub fn read_token(token: &str) -> Option<Value> {
    if token.is_empty() || token.len() > MAX_TOKEN_LEN {
        return None;
    }
    let (body, sig) = token.split_once('.')?;
    if body.is_empty() || sig.is_empty() || sig.contains('.') {
        return None;
    }
    let sig_bytes = unb64(sig)?;
    let key = secret_key();
    let mut mac = Hmac::<Sha256>::new_from_slice(&key).ok()?;
    mac.update(body.as_bytes());
    mac.verify_slice(&sig_bytes).ok()?;

    let payload: Value = serde_json::from_slice(&unb64(body)?).ok()?;
    let now = chrono::Utc::now().timestamp();
    let username = payload.get("u")?.as_str()?.trim();
    if username.is_empty() {
        return None;
    }
    let exp = payload.get("exp")?.as_i64()?;
    if exp < now {
        return None;
    }
    if let Some(iat) = payload.get("iat").and_then(Value::as_i64) {
        if iat > now + 60 {
            return None;
        }
    }
    if let Some(jti) = payload.get("jti").and_then(Value::as_str) {
        let mut revoked = REVOKED_JTIS.lock().unwrap();
        revoked.retain(|_, exp_ts| *exp_ts >= now);
        if revoked.contains_key(jti) {
            return None;
        }
    }
    Some(payload)
}

pub fn revoke_token(token: &str) {
    let Some(payload) = read_token(token) else {
        return;
    };
    let Some(jti) = payload.get("jti").and_then(Value::as_str) else {
        return;
    };
    let exp = payload
        .get("exp")
        .and_then(Value::as_i64)
        .unwrap_or_else(|| chrono::Utc::now().timestamp() + TTL_SECONDS);
    let now = chrono::Utc::now().timestamp();
    let mut revoked = REVOKED_JTIS.lock().unwrap();
    if revoked.len() >= MAX_REVOKED_TOKENS {
        revoked.retain(|_, ts| *ts >= now);
    }
    revoked.insert(jti.to_string(), exp);
}

pub fn check_rate_limit(bucket: &str, key: &str) -> ApiResult<()> {
    let norm = format!("{bucket}:{}", key.trim().to_lowercase());
    let now = Instant::now();
    let mut store = FAILED_ATTEMPTS.lock().unwrap();
    if let Some(times) = store.get_mut(&norm) {
        times.retain(|t| now.duration_since(*t) < RATE_WINDOW);
        if times.len() >= MAX_FAILED_ATTEMPTS {
            return Err(ApiError::new(
                axum::http::StatusCode::TOO_MANY_REQUESTS,
                "Too many failed attempts. Please wait a few minutes and try again.",
            ));
        }
    }
    Ok(())
}

pub fn record_auth_failure(bucket: &str, key: &str) {
    let norm = format!("{bucket}:{}", key.trim().to_lowercase());
    let now = Instant::now();
    let mut store = FAILED_ATTEMPTS.lock().unwrap();
    if store.len() >= MAX_RATE_KEYS {
        store.retain(|_, times| {
            times.retain(|t| now.duration_since(*t) < RATE_WINDOW);
            !times.is_empty()
        });
        if store.len() >= MAX_RATE_KEYS {
            if let Some(first) = store.keys().next().cloned() {
                store.remove(&first);
            }
        }
    }
    let entry = store.entry(norm).or_default();
    entry.retain(|t| now.duration_since(*t) < RATE_WINDOW);
    entry.push(now);
}

pub fn clear_auth_failures(bucket: &str, key: &str) {
    let norm = format!("{bucket}:{}", key.trim().to_lowercase());
    FAILED_ATTEMPTS.lock().unwrap().remove(&norm);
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
    if header.len() < 8 || !header[..7].eq_ignore_ascii_case("bearer ") {
        return None;
    }
    let token = header[7..].trim();
    if token.is_empty() {
        return None;
    }
    Some(token.to_string())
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

pub fn has_privilege(user: &Value, code: &str) -> bool {
    user.get("Privileges")
        .and_then(Value::as_array)
        .map(|items| {
            items.iter().any(|item| {
                item.as_str()
                    .map(|value| value == "999" || value == code)
                    .unwrap_or(false)
            })
        })
        .unwrap_or(false)
}

pub fn has_any_range(user: &Value, ranges: &[(u32, u32)], extra_codes: &[&str]) -> bool {
    let Some(items) = user.get("Privileges").and_then(Value::as_array) else {
        return false;
    };
    items.iter().any(|item| {
        let Some(code) = item.as_str().map(str::trim) else {
            return false;
        };
        if code == "999" || extra_codes.contains(&code) {
            return true;
        }
        if let Ok(num) = code.parse::<u32>() {
            ranges.iter().any(|(lo, hi)| num >= *lo && num <= *hi)
        } else {
            false
        }
    })
}

pub fn require_privilege(user: &Value, code: &str) -> ApiResult<()> {
    if has_privilege(user, code) {
        Ok(())
    } else {
        Err(ApiError::forbidden(
            "You do not have permission for this operation.",
        ))
    }
}

pub fn require_any_privilege(user: &Value, codes: &[&str]) -> ApiResult<()> {
    if has_any_range(user, &[], codes) {
        Ok(())
    } else {
        Err(ApiError::forbidden(
            "You do not have permission for this operation.",
        ))
    }
}

pub fn require_any_range(
    user: &Value,
    ranges: &[(u32, u32)],
    extra_codes: &[&str],
) -> ApiResult<()> {
    if has_any_range(user, ranges, extra_codes) {
        Ok(())
    } else {
        Err(ApiError::forbidden(
            "You do not have permission to access this module.",
        ))
    }
}

#[derive(Clone, Copy)]
pub struct PrivilegePolicy {
    pub read_ranges: &'static [(u32, u32)],
    pub read_codes: &'static [&'static str],
    pub write_ranges: &'static [(u32, u32)],
    pub write_codes: &'static [&'static str],
}

pub async fn enforce_policy(
    State((state, policy)): State<(AppState, PrivilegePolicy)>,
    request: Request,
    next: Next,
) -> Result<Response, ApiError> {
    if request.method() == Method::OPTIONS {
        return Ok(next.run(request).await);
    }
    let user = authenticate(&state, request.headers()).await?;
    if matches!(*request.method(), Method::GET | Method::HEAD) {
        require_any_range(&user, policy.read_ranges, policy.read_codes)?;
    } else {
        require_any_range(&user, policy.write_ranges, policy.write_codes)?;
    }
    Ok(next.run(request).await)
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
