use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, RwLock};

use crate::auth;
use crate::cache::Cache;
use crate::config::{Settings, StartupSettings};
use crate::db::Db;

#[derive(Clone)]
pub struct AppState {
    pub db: Db,
    pub cache: Arc<Cache>,
    pub settings: Arc<RwLock<Settings>>,
    pub configured: Arc<AtomicBool>,
    pub source: Arc<RwLock<String>>,
    pub soul_defaults: Arc<RwLock<Option<Settings>>>,
}

impl AppState {
    pub fn new(settings: Settings) -> Self {
        let db = Db::new(&settings);
        Self {
            db,
            cache: Arc::new(Cache::new()),
            settings: Arc::new(RwLock::new(settings)),
            configured: Arc::new(AtomicBool::new(true)),
            source: Arc::new(RwLock::new("direct".to_string())),
            soul_defaults: Arc::new(RwLock::new(None)),
        }
    }

    pub fn from_startup(startup: StartupSettings) -> Self {
        let db = Db::new(&startup.settings);
        Self {
            db,
            cache: Arc::new(Cache::new()),
            settings: Arc::new(RwLock::new(startup.settings)),
            configured: Arc::new(AtomicBool::new(startup.configured)),
            source: Arc::new(RwLock::new(startup.source)),
            soul_defaults: Arc::new(RwLock::new(startup.soul_detected)),
        }
    }

    pub fn current_settings(&self) -> Settings {
        self.settings.read().unwrap().clone()
    }

    pub fn current_soul_defaults(&self) -> Option<Settings> {
        self.soul_defaults.read().unwrap().clone()
    }

    pub fn is_configured(&self) -> bool {
        self.configured.load(Ordering::SeqCst)
    }

    pub fn current_source(&self) -> String {
        self.source.read().unwrap().clone()
    }

    pub fn reconfigure(&self, next: Settings, source: &str) {
        self.db.reconfigure(&next);
        *self.settings.write().unwrap() = next;
        *self.source.write().unwrap() = source.to_string();
        // Zeroize and drop legacy registry defaults once configured.
        *self.soul_defaults.write().unwrap() = None;
        self.configured.store(true, Ordering::SeqCst);
        self.cache.clear();
        auth::clear_user_cache(None);
    }
}
