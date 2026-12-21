pub mod auth;
pub mod cache;
pub mod config;
pub mod crypto;
pub mod db;
pub mod error;
pub mod routes;
pub mod state;

use std::path::Path;
use std::time::Duration;

use axum::extract::{DefaultBodyLimit, Request, State};
use axum::http::header::{AUTHORIZATION, CACHE_CONTROL, CONTENT_TYPE};
use axum::http::{HeaderValue, Method, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use serde_json::{json, Value};
use tower_http::compression::CompressionLayer;
use tower_http::cors::{AllowOrigin, CorsLayer};
use tower_http::services::{ServeDir, ServeFile};
use tower_http::trace::TraceLayer;

pub use config::Settings;
pub use state::AppState;

fn is_allowed_origin(origin: &str) -> bool {
    let lower = origin.trim().to_ascii_lowercase();
    if let Ok(extra) = std::env::var("GRANTHIKA_ALLOWED_ORIGINS") {
        if extra
            .split(',')
            .map(|item| item.trim().trim_end_matches('/').to_ascii_lowercase())
            .any(|allowed| !allowed.is_empty() && allowed == lower.trim_end_matches('/'))
        {
            return true;
        }
    }
    if matches!(
        lower.as_str(),
        "tauri://localhost" | "http://tauri.localhost" | "https://tauri.localhost"
    ) {
        return true;
    }
    let Some(rest) = lower
        .strip_prefix("http://")
        .or_else(|| lower.strip_prefix("https://"))
    else {
        return false;
    };
    let host_port = rest.split('/').next().unwrap_or("");
    let host = match host_port.split_once(':') {
        Some((h, port)) => {
            if port.is_empty() || !port.bytes().all(|b| b.is_ascii_digit()) {
                return false;
            }
            h
        }
        None => host_port,
    };
    matches!(host, "localhost" | "127.0.0.1" | "tauri.localhost")
}

fn shared_layers(router: Router<AppState>, state: AppState) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::predicate(|origin, _| {
            origin.to_str().map(is_allowed_origin).unwrap_or(false)
        }))
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([AUTHORIZATION, CONTENT_TYPE])
        .max_age(Duration::from_secs(3600));

    router
        .layer(middleware::from_fn_with_state(
            state.clone(),
            invalidate_cache,
        ))
        .layer(middleware::from_fn(security_headers))
        .layer(CompressionLayer::new())
        .layer(cors)
        .layer(DefaultBodyLimit::max(64 * 1024 * 1024))
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

pub fn api_router(state: AppState) -> Router {
    let router = Router::new()
        .route("/api/health", get(health))
        .merge(routes::router(state.clone()));
    shared_layers(router, state)
}

/// Router for hosted web deployments: serves both `/api/*` and the built
/// frontend SPA from `static_dir`, while returning JSON 404 for unknown API paths.
pub fn web_router(state: AppState, static_dir: &Path) -> Router {
    let index_path = static_dir.join("index.html");
    let static_service = ServeDir::new(static_dir).fallback(ServeFile::new(index_path));
    let router = Router::new()
        .route("/api/health", get(health))
        .merge(routes::router(state.clone()))
        .route("/api/{*rest}", axum::routing::any(api_not_found))
        .fallback_service(static_service);
    shared_layers(router, state)
}

async fn api_not_found() -> Response {
    (
        StatusCode::NOT_FOUND,
        Json(json!({"detail": "API endpoint not found"})),
    )
        .into_response()
}

async fn health() -> Json<Value> {
    Json(json!({"status": "ok", "version": "3.0.4"}))
}

async fn security_headers(request: Request, next: Next) -> Response {
    let path = request.uri().path().to_string();
    let mut response = next.run(request).await;
    let headers = response.headers_mut();
    headers.insert(
        "x-content-type-options",
        HeaderValue::from_static("nosniff"),
    );
    headers.insert("x-frame-options", HeaderValue::from_static("DENY"));
    headers.insert("referrer-policy", HeaderValue::from_static("no-referrer"));
    if path.starts_with("/assets/") {
        headers.insert(
            CACHE_CONTROL,
            HeaderValue::from_static("public, max-age=31536000, immutable"),
        );
    } else {
        headers.insert(CACHE_CONTROL, HeaderValue::from_static("no-store"));
    }
    response
}

async fn invalidate_cache(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Response {
    let method = request.method().clone();
    let response = next.run(request).await;
    if !matches!(method, Method::GET | Method::HEAD | Method::OPTIONS)
        && response.status().is_success()
    {
        state.cache.clear();
        auth::clear_user_cache(None);
    }
    let _ = StatusCode::OK;
    response
}
