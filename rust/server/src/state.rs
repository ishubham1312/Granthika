use std::sync::Arc;

use crate::cache::Cache;
use crate::config::Settings;
use crate::db::Db;

#[derive(Clone)]
pub struct AppState {
    pub db: Db,
    pub cache: Arc<Cache>,
    pub settings: Arc<Settings>,
}

impl AppState {
    pub fn new(settings: Settings) -> Self {
        let db = Db::new(&settings);
        Self {
            db,
            cache: Arc::new(Cache::new()),
            settings: Arc::new(settings),
        }
    }
}
