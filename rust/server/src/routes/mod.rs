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

pub fn router(state: AppState) -> Router<AppState> {
    Router::new()
        .merge(auth::router())
        .merge(dashboard::router())
        .merge(members::router(state.clone()))
        .merge(catalog::router(state.clone()))
        .merge(circulation::router(state.clone()))
        .merge(circulation_extra::router(state.clone()))
        .merge(acquisition::router(state.clone()))
        .merge(serials::router(state.clone()))
        .merge(admin::router(state))
        .merge(setup::router())
}
