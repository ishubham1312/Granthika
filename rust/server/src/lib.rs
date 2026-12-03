pub mod auth;
pub mod cache;
pub mod config;
pub mod crypto;
pub mod db;
pub mod error;
pub mod routes;
pub mod state;

use std::time::Duration;

use axum::extract::{DefaultBodyLimit, Request, State};
use axum::http::{Method, StatusCode};
use axum::middleware::{self, Next};
use axum::response::Response;
use axum::routing::get;
use axum::{Json, Router};
use serde_json::{json, Value};
use tower_http::compression::CompressionLayer;
use tower_http::cors::CorsLayer;
use tower_http::trace::TraceLayer;

pub use config::Settings;
pub use state::AppState;

pub fn api_router(state: AppState) -> Router {
    Router::new()
        .route("/api/health", get(health))
        .merge(routes::router())
        .layer(middleware::from_fn_with_state(
            state.clone(),
            invalidate_cache,
        ))
        .layer(CompressionLayer::new())
        .layer(
            CorsLayer::very_permissive()
                .max_age(Duration::from_secs(86_400)),
        )
        .layer(DefaultBodyLimit::max(64 * 1024 * 1024))
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

async fn health() -> Json<Value> {
    Json(json!({"status": "ok", "version": "3.0.4"}))
}

async fn invalidate_cache(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Response {
    let method = request.method().clone();
    let response = next.run(request).await;
    if !matches!(
        method,
        Method::GET | Method::HEAD | Method::OPTIONS
    ) && response.status().is_success()
    {
        state.cache.clear();
        auth::clear_user_cache(None);
    }
    let _ = StatusCode::OK;
    response
}
