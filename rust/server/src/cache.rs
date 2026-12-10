use std::collections::HashMap;
use std::future::Future;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde_json::Value;

use crate::error::ApiResult;

const MAX_ENTRIES: usize = 256;

/// Small TTL cache for stable reference data, mirroring backend/cache.py.
pub struct Cache {
    store: Mutex<HashMap<String, (Instant, Value)>>,
}

impl Default for Cache {
    fn default() -> Self {
        Self::new()
    }
}

impl Cache {
    pub fn new() -> Self {
        Self {
            store: Mutex::new(HashMap::new()),
        }
    }

    pub fn get(&self, key: &str) -> Option<Value> {
        let mut store = self.store.lock().unwrap();
        match store.get(key) {
            Some((expires, value)) if *expires > Instant::now() => Some(value.clone()),
            Some(_) => {
                store.remove(key);
                None
            }
            None => None,
        }
    }

    pub fn set(&self, key: &str, value: Value, ttl: Duration) {
        if ttl.is_zero() {
            return;
        }
        let mut store = self.store.lock().unwrap();
        if store.len() >= MAX_ENTRIES {
            let now = Instant::now();
            store.retain(|_, (expires, _)| *expires > now);
            if store.len() >= MAX_ENTRIES {
                if let Some(key) = store.keys().next().cloned() {
                    store.remove(&key);
                }
            }
        }
        store.insert(key.to_string(), (Instant::now() + ttl, value));
    }

    pub fn clear(&self) {
        self.store.lock().unwrap().clear();
    }

    pub async fn get_or_set<F, Fut>(&self, key: &str, ttl: Duration, loader: F) -> ApiResult<Value>
    where
        F: FnOnce() -> Fut,
        Fut: Future<Output = ApiResult<Value>>,
    {
        if let Some(value) = self.get(key) {
            return Ok(value);
        }
        let value = loader().await?;
        self.set(key, value.clone(), ttl);
        Ok(value)
    }
}
