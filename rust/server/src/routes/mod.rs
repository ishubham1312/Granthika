pub mod acquisition;
pub mod admin;
pub mod auth;
pub mod catalog;
pub mod circulation;
pub mod circulation_extra;
pub mod common;
pub mod dashboard;
pub mod members;
pub mod serials;
pub mod setup;

use axum::Router;

use crate::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .merge(auth::router())
        .merge(dashboard::router())
        .merge(members::router())
        .merge(catalog::router())
        .merge(circulation::router())
        .merge(circulation_extra::router())
        .merge(acquisition::router())
        .merge(serials::router())
        .merge(admin::router())
        .merge(setup::router())
}
