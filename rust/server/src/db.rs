use std::borrow::Cow;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};

use base64::Engine;
use chrono::{NaiveDate, TimeDelta};
use futures_util::TryStreamExt;
use serde_json::{Map, Number, Value};
use tiberius::time::{Date, DateTime, DateTime2, DateTimeOffset, SmallDateTime, Time};
use tiberius::{
    AuthMethod, Client, ColumnData, Config, EncryptionLevel, Query, QueryItem, Row, SqlBrowser,
};
use tokio::net::TcpStream;
use tokio::sync::{OwnedSemaphorePermit, Semaphore};
use tokio_util::compat::TokioAsyncWriteCompatExt;

use crate::config::{EncryptMode, Settings};
use crate::error::{ApiError, ApiResult};

/// A database parameter. Values are bound as TDS parameters, never interpolated
/// into SQL.
#[derive(Clone, Debug)]
pub enum SqlParam {
    Null,
    Str(String),
    Int(i64),
    Float(f64),
    Bool(bool),
    /// Dates/times are bound as ISO strings and let SQL Server convert them,
    /// matching the parameter types pyodbc sends for the same values.
    Date(String),
    DateTime(String),
    Bytes(Vec<u8>),
}

impl SqlParam {
    fn to_column_data(self) -> ColumnData<'static> {
        match self {
            SqlParam::Null => ColumnData::String(None),
            SqlParam::Str(value) => ColumnData::String(Some(Cow::Owned(value))),
            SqlParam::Int(value) => ColumnData::I64(Some(value)),
            SqlParam::Float(value) => ColumnData::F64(Some(value)),
            SqlParam::Bool(value) => ColumnData::Bit(Some(value)),
            SqlParam::Date(value) | SqlParam::DateTime(value) => {
                ColumnData::String(Some(Cow::Owned(value)))
            }
            SqlParam::Bytes(value) => ColumnData::Binary(Some(Cow::Owned(value))),
        }
    }
}

pub fn param<T: Into<String>>(value: T) -> SqlParam {
    SqlParam::Str(value.into())
}

pub fn opt_str(value: Option<&Value>) -> SqlParam {
    match value.and_then(Value::as_str) {
        Some(text) => SqlParam::Str(text.to_string()),
        None => SqlParam::Null,
    }
}

pub fn int_param(value: Option<&Value>) -> SqlParam {
    match value.and_then(Value::as_i64) {
        Some(number) => SqlParam::Int(number),
        None => SqlParam::Null,
    }
}

fn build_tiberius_config(settings: &Settings) -> Config {
    let mut config = Config::new();
    config.host(&settings.server);
    if let Some(port) = settings.explicit_port {
        config.port(port);
    } else if let Some(instance) = &settings.instance {
        if !instance.trim().is_empty() {
            config.instance_name(instance);
        } else {
            config.port(settings.port);
        }
    } else {
        config.port(settings.port);
    }
    config.database(&settings.database);
    config.authentication(AuthMethod::sql_server(
        &settings.username,
        &settings.password,
    ));
    config.application_name("Granthika");
    if settings.trust_cert {
        config.trust_cert();
    }
    config.encryption(match settings.encrypt {
        EncryptMode::Off => EncryptionLevel::NotSupported,
        EncryptMode::Optional => EncryptionLevel::On,
        EncryptMode::Required => EncryptionLevel::Required,
    });
    config
}

const IDLE_TTL: Duration = Duration::from_secs(90);

struct PooledClient {
    client: Client<tokio_util::compat::Compat<TcpStream>>,
    idle_since: Instant,
}

struct Inner {
    config: RwLock<Config>,
    idle: std::sync::Mutex<Vec<PooledClient>>,
    epoch: AtomicU64,
    size: usize,
    permits: Arc<Semaphore>,
}

/// A small bounded pool of TDS connections.
#[derive(Clone)]
pub struct Db {
    inner: Arc<Inner>,
}

impl Db {
    pub fn new(settings: &Settings) -> Self {
        let config = build_tiberius_config(settings);
        let size = std::env::var("GRANTHIKA_DB_POOL_SIZE")
            .ok()
            .and_then(|v| v.parse::<usize>().ok())
            .unwrap_or(8)
            .max(1);
        Self {
            inner: Arc::new(Inner {
                config: RwLock::new(config),
                idle: std::sync::Mutex::new(Vec::new()),
                epoch: AtomicU64::new(1),
                size,
                permits: Arc::new(Semaphore::new(size)),
            }),
        }
    }

    pub fn new_ephemeral(settings: &Settings) -> Self {
        Self {
            inner: Arc::new(Inner {
                config: RwLock::new(build_tiberius_config(settings)),
                idle: std::sync::Mutex::new(Vec::new()),
                epoch: AtomicU64::new(1),
                size: 1,
                permits: Arc::new(Semaphore::new(1)),
            }),
        }
    }

    pub fn reconfigure(&self, settings: &Settings) {
        let next = build_tiberius_config(settings);
        *self.inner.config.write().unwrap() = next;
        self.inner.epoch.fetch_add(1, Ordering::SeqCst);
        self.inner.idle.lock().unwrap().clear();
    }

    pub fn config_snapshot(&self) -> Config {
        self.inner.config.read().unwrap().clone()
    }

    pub async fn conn(&self) -> ApiResult<Conn> {
        let permit = self
            .inner
            .permits
            .clone()
            .acquire_owned()
            .await
            .map_err(|_| ApiError::internal("Database pool is closed."))?;
        let epoch = self.inner.epoch.load(Ordering::SeqCst);
        let pooled = {
            let mut idle = self.inner.idle.lock().unwrap();
            let mut candidate = None;
            while let Some(entry) = idle.pop() {
                if entry.idle_since.elapsed() < IDLE_TTL {
                    candidate = Some(entry.client);
                    break;
                }
            }
            candidate
        };
        if let Some(client) = pooled {
            return Ok(Conn {
                db: self.clone(),
                client: Some(client),
                permit,
                epoch,
                in_tx: false,
                reusable: true,
                from_pool: true,
            });
        }
        let client = self.connect_client().await?;
        let epoch = self.inner.epoch.load(Ordering::SeqCst);
        Ok(Conn {
            db: self.clone(),
            client: Some(client),
            permit,
            epoch,
            in_tx: false,
            reusable: true,
            from_pool: false,
        })
    }

    /// Pre-warm up to `count` idle database connections in the background so
    /// the first interactive queries avoid cold TCP/TDS handshake latency.
    pub fn warm(&self, count: usize) {
        let target = count.min(self.inner.size);
        if target == 0 {
            return;
        }
        let db = self.clone();
        tokio::spawn(async move {
            for _ in 0..target {
                if db.inner.idle.lock().unwrap().len() >= target {
                    break;
                }
                let Ok(permit) = db.inner.permits.clone().try_acquire_owned() else {
                    break;
                };
                let epoch = db.inner.epoch.load(Ordering::SeqCst);
                match db.connect_client().await {
                    Ok(client) => {
                        if epoch == db.inner.epoch.load(Ordering::SeqCst) {
                            let mut idle = db.inner.idle.lock().unwrap();
                            if idle.len() < db.inner.size {
                                idle.push(PooledClient {
                                    client,
                                    idle_since: Instant::now(),
                                });
                            }
                        }
                        drop(permit);
                    }
                    Err(_) => break,
                }
            }
        });
    }

    async fn connect_client(&self) -> ApiResult<Client<tokio_util::compat::Compat<TcpStream>>> {
        let config = self.config_snapshot();
        let tcp = tokio::time::timeout(Duration::from_secs(6), TcpStream::connect_named(&config))
            .await
            .map_err(|_| {
                ApiError::internal(format!(
                    "Timed out reaching SQL Server at {}.",
                    config.get_addr()
                ))
            })?
            .map_err(|error| ApiError::internal(format!("Cannot reach SQL Server: {error}")))?;
        tcp.set_nodelay(true).ok();
        tokio::time::timeout(Duration::from_secs(6), Client::connect(config, tcp.compat_write()))
            .await
            .map_err(|_| ApiError::internal("Timed out authenticating with SQL Server."))?
            .map_err(|error| ApiError::internal(format!("SQL Server login failed: {error}")))
    }

    /// Convenience: run a SELECT and return rows as JSON objects.
    /// Automatically retries once on a fresh socket if a pooled idle socket failed.
    pub async fn query(&self, sql: &str, params: &[SqlParam]) -> ApiResult<Vec<Value>> {
        let mut conn = self.conn().await?;
        let from_pool = conn.from_pool;
        match conn.query_raw(sql, params).await {
            Ok(rows) => Ok(rows),
            Err(err) if from_pool && is_transient_transport_error(&err) => {
                conn.reusable = false;
                drop(conn);
                let mut fresh = self.conn_fresh().await?;
                fresh.query(sql, params).await
            }
            Err(err) => {
                conn.reusable = false;
                Err(err.into())
            }
        }
    }

    async fn conn_fresh(&self) -> ApiResult<Conn> {
        let permit = self
            .inner
            .permits
            .clone()
            .acquire_owned()
            .await
            .map_err(|_| ApiError::internal("Database pool is closed."))?;
        let client = self.connect_client().await?;
        let epoch = self.inner.epoch.load(Ordering::SeqCst);
        Ok(Conn {
            db: self.clone(),
            client: Some(client),
            permit,
            epoch,
            in_tx: false,
            reusable: true,
            from_pool: false,
        })
    }

    pub async fn query_one(&self, sql: &str, params: &[SqlParam]) -> ApiResult<Option<Value>> {
        Ok(self.query(sql, params).await?.into_iter().next())
    }

    pub async fn scalar(&self, sql: &str, params: &[SqlParam]) -> ApiResult<Option<Value>> {
        let rows = self.query(sql, params).await?;
        let Some(Value::Object(object)) = rows.into_iter().next() else {
            return Ok(None);
        };
        Ok(object.into_values().next())
    }

    /// Convenience write: the connection's implicit transaction is committed.
    pub async fn execute(&self, sql: &str, params: &[SqlParam]) -> ApiResult<u64> {
        let mut conn = self.conn().await?;
        let affected = conn.execute(sql, params).await?;
        conn.commit().await?;
        Ok(affected)
    }

    pub async fn ping(&self) -> ApiResult<Option<Value>> {
        self.scalar("SELECT 1", &[]).await
    }
}

pub struct Conn {
    db: Db,
    client: Option<Client<tokio_util::compat::Compat<TcpStream>>>,
    permit: OwnedSemaphorePermit,
    epoch: u64,
    /// Matches pyodbc's `autocommit=False` session: the first write opens an
    /// implicit transaction that only a successful `commit` persists. A
    /// connection dropped with an open transaction is closed (rolled back)
    /// instead of being returned to the pool.
    in_tx: bool,
    reusable: bool,
    from_pool: bool,
}

fn is_transient_transport_error(err: &tiberius::error::Error) -> bool {
    matches!(err, tiberius::error::Error::Io { .. })
}

impl Conn {
    pub fn client(&mut self) -> &mut Client<tokio_util::compat::Compat<TcpStream>> {
        self.client.as_mut().expect("connection already taken")
    }

    async fn query_raw(
        &mut self,
        sql: &str,
        params: &[SqlParam],
    ) -> Result<Vec<Value>, tiberius::error::Error> {
        let query = build_query(sql, params);
        let mut stream = query.query(self.client()).await?;
        let mut rows = Vec::new();
        while let Some(item) = stream.try_next().await? {
            if let QueryItem::Row(row) = item {
                rows.push(row_to_json(row));
            }
        }
        Ok(rows)
    }

    pub async fn query(&mut self, sql: &str, params: &[SqlParam]) -> ApiResult<Vec<Value>> {
        match self.query_raw(sql, params).await {
            Ok(rows) => Ok(rows),
            Err(err) => {
                self.reusable = false;
                Err(err.into())
            }
        }
    }

    pub async fn query_one(&mut self, sql: &str, params: &[SqlParam]) -> ApiResult<Option<Value>> {
        Ok(self.query(sql, params).await?.into_iter().next())
    }

    pub async fn scalar(&mut self, sql: &str, params: &[SqlParam]) -> ApiResult<Option<Value>> {
        let rows = self.query(sql, params).await?;
        let Some(Value::Object(object)) = rows.into_iter().next() else {
            return Ok(None);
        };
        Ok(object.into_values().next())
    }

    /// Mirrors `scalar(conn, sql, params, default)`: a NULL or missing value
    /// yields the supplied default.
    pub async fn scalar_or(
        &mut self,
        sql: &str,
        params: &[SqlParam],
        default: Value,
    ) -> ApiResult<Value> {
        Ok(self
            .scalar(sql, params)
            .await?
            .filter(|value| !value.is_null())
            .unwrap_or(default))
    }

    pub async fn execute(&mut self, sql: &str, params: &[SqlParam]) -> ApiResult<u64> {
        if !self.in_tx {
            self.raw_execute("BEGIN TRANSACTION").await?;
            self.in_tx = true;
        }
        let query = build_query(sql, params);
        match query.execute(self.client()).await {
            Ok(res) => Ok(res.total()),
            Err(err) => {
                self.reusable = false;
                Err(err.into())
            }
        }
    }

    async fn raw_execute(&mut self, sql: &str) -> ApiResult<u64> {
        let query = Query::new(sql.to_string());
        match query.execute(self.client()).await {
            Ok(res) => Ok(res.total()),
            Err(err) => {
                self.reusable = false;
                Err(err.into())
            }
        }
    }

    pub async fn execute_many(&mut self, statements: &[(&str, Vec<SqlParam>)]) -> ApiResult<()> {
        for (sql, params) in statements {
            self.execute(sql, params).await?;
        }
        Ok(())
    }

    pub async fn begin(&mut self) -> ApiResult<()> {
        if !self.in_tx {
            self.raw_execute("BEGIN TRANSACTION").await?;
            self.in_tx = true;
        }
        Ok(())
    }

    pub async fn commit(&mut self) -> ApiResult<()> {
        if self.in_tx {
            self.raw_execute("COMMIT TRANSACTION").await?;
            self.in_tx = false;
        }
        Ok(())
    }

    pub async fn rollback(&mut self) -> ApiResult<()> {
        if self.in_tx {
            self.raw_execute("IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION").await?;
            self.in_tx = false;
        }
        Ok(())
    }

    pub async fn next_value(
        &mut self,
        sql: &str,
        params: &[SqlParam],
        start: i64,
    ) -> ApiResult<i64> {
        let value = self.scalar(sql, params).await?;
        Ok(value
            .and_then(|v| v.as_i64().or_else(|| v.as_f64().map(|f| f as i64)))
            .map(|v| v + 1)
            .unwrap_or(start))
    }
}

/// Build a TDS query from Python-style `?` placeholders. The original backend
/// passes every SQL string through pyodbc, so router ports can keep their SQL
/// text verbatim.
fn build_query(sql: &str, params: &[SqlParam]) -> Query<'static> {
    let mut query = Query::new(normalize_placeholders(sql).into_owned());
    for value in params.iter().cloned() {
        query.bind(value.to_column_data());
    }
    query
}

fn normalize_placeholders(sql: &str) -> Cow<'_, str> {
    if !sql.contains('?') {
        return Cow::Borrowed(sql);
    }
    let chars: Vec<char> = sql.chars().collect();
    let mut out = String::with_capacity(sql.len() + 16);
    let mut index = 0usize;
    let mut param = 0usize;
    let mut in_string = false;
    let mut in_bracket = false;
    let mut in_line_comment = false;
    let mut in_block_comment = false;
    while index < chars.len() {
        let ch = chars[index];
        let next = chars.get(index + 1).copied();
        if in_line_comment {
            out.push(ch);
            if ch == '\n' {
                in_line_comment = false;
            }
            index += 1;
            continue;
        }
        if in_block_comment {
            out.push(ch);
            if ch == '*' && next == Some('/') {
                out.push('/');
                index += 2;
                in_block_comment = false;
                continue;
            }
            index += 1;
            continue;
        }
        if in_string {
            out.push(ch);
            if ch == '\'' {
                if next == Some('\'') {
                    out.push('\'');
                    index += 2;
                    continue;
                }
                in_string = false;
            }
            index += 1;
            continue;
        }
        if in_bracket {
            out.push(ch);
            if ch == ']' {
                in_bracket = false;
            }
            index += 1;
            continue;
        }
        match ch {
            '\'' => {
                in_string = true;
                out.push(ch);
            }
            '[' => {
                in_bracket = true;
                out.push(ch);
            }
            '-' if next == Some('-') => {
                in_line_comment = true;
                out.push(ch);
                out.push('-');
                index += 2;
                continue;
            }
            '/' if next == Some('*') => {
                in_block_comment = true;
                out.push(ch);
                out.push('*');
                index += 2;
                continue;
            }
            '?' => {
                param += 1;
                out.push_str(&format!("@P{param}"));
            }
            _ => out.push(ch),
        }
        index += 1;
    }
    Cow::Owned(out)
}

impl Drop for Conn {
    fn drop(&mut self) {
        if !self.reusable || self.in_tx || self.epoch != self.db.inner.epoch.load(Ordering::SeqCst)
        {
            // Closing the TCP connection makes SQL Server roll back the open
            // transaction, or discards broken/stale connections.
            self.client.take();
            return;
        }
        if let Some(client) = self.client.take() {
            let mut idle = self.db.inner.idle.lock().unwrap();
            if idle.len() < self.db.inner.size {
                idle.push(PooledClient {
                    client,
                    idle_since: Instant::now(),
                });
            }
        }
        // The permit is released when this struct is dropped.
        let _ = &self.permit;
    }
}

pub fn row_to_json(row: Row) -> Value {
    let mut object = Map::new();
    for (column, data) in row.cells() {
        object.insert(column.name().to_string(), column_to_json(data));
    }
    Value::Object(object)
}

fn number(value: impl Into<Number>) -> Value {
    Value::Number(value.into())
}

fn column_to_json(data: &ColumnData<'_>) -> Value {
    match data {
        ColumnData::U8(value) => value.map(number).unwrap_or(Value::Null),
        ColumnData::I16(value) => value.map(number).unwrap_or(Value::Null),
        ColumnData::I32(value) => value.map(number).unwrap_or(Value::Null),
        ColumnData::I64(value) => value.map(number).unwrap_or(Value::Null),
        ColumnData::F32(value) => value
            .and_then(|value| Number::from_f64(value as f64))
            .map(Value::Number)
            .unwrap_or(Value::Null),
        ColumnData::F64(value) => value
            .and_then(Number::from_f64)
            .map(Value::Number)
            .unwrap_or(Value::Null),
        ColumnData::Bit(value) => value.map(Value::Bool).unwrap_or(Value::Null),
        ColumnData::String(value) => value
            .as_ref()
            .map(|text| Value::String(text.to_string()))
            .unwrap_or(Value::Null),
        ColumnData::Guid(value) => value
            .map(|guid| Value::String(guid.to_string()))
            .unwrap_or(Value::Null),
        ColumnData::Binary(value) => value
            .as_ref()
            .map(|bytes| {
                Value::String(base64::engine::general_purpose::STANDARD.encode(bytes.as_ref()))
            })
            .unwrap_or(Value::Null),
        ColumnData::Numeric(value) => value
            .map(|numeric| {
                let scale = numeric.scale() as i32;
                let float = numeric.value() as f64 / 10f64.powi(scale);
                Number::from_f64(float)
                    .map(Value::Number)
                    .unwrap_or(Value::Null)
            })
            .unwrap_or(Value::Null),
        ColumnData::Xml(value) => value
            .as_ref()
            .map(|xml| Value::String(xml.as_ref().to_string()))
            .unwrap_or(Value::Null),
        ColumnData::DateTime(value) => value
            .map(format_datetime)
            .map(Value::String)
            .unwrap_or(Value::Null),
        ColumnData::SmallDateTime(value) => value
            .map(format_smalldatetime)
            .map(Value::String)
            .unwrap_or(Value::Null),
        ColumnData::Time(value) => value
            .map(format_time)
            .map(Value::String)
            .unwrap_or(Value::Null),
        ColumnData::Date(value) => value
            .map(format_date)
            .map(Value::String)
            .unwrap_or(Value::Null),
        ColumnData::DateTime2(value) => value
            .map(format_datetime2)
            .map(Value::String)
            .unwrap_or(Value::Null),
        ColumnData::DateTimeOffset(value) => value
            .map(format_datetimeoffset)
            .map(Value::String)
            .unwrap_or(Value::Null),
    }
}

fn format_date(value: Date) -> String {
    let base = NaiveDate::from_ymd_opt(1, 1, 1).unwrap();
    base.checked_add_signed(TimeDelta::days(value.days() as i64))
        .map(|date| date.format("%Y-%m-%d").to_string())
        .unwrap_or_default()
}

fn format_time(value: Time) -> String {
    let nanos = (value.increments() as f64 / 10f64.powi(value.scale() as i32) * 1e9) as i64;
    format_clock(nanos, 0)
}

fn format_datetime(value: DateTime) -> String {
    let base = NaiveDate::from_ymd_opt(1900, 1, 1).unwrap();
    let date = base
        .checked_add_signed(TimeDelta::days(value.days() as i64))
        .unwrap_or(base);
    let nanos = (value.seconds_fragments() as i64) * 1_000_000_000 / 300;
    format!("{} {}", date.format("%Y-%m-%d"), clock_text(nanos))
}

fn format_smalldatetime(value: SmallDateTime) -> String {
    let base = NaiveDate::from_ymd_opt(1900, 1, 1).unwrap();
    let date = base
        .checked_add_signed(TimeDelta::days(value.days() as i64))
        .unwrap_or(base);
    let seconds = value.seconds_fragments() as i64 * 60;
    format!(
        "{} {:02}:{:02}:00",
        date.format("%Y-%m-%d"),
        seconds / 3600,
        (seconds % 3600) / 60
    )
}

fn format_datetime2(value: DateTime2) -> String {
    let date = format_date(value.date());
    let nanos = (value.time().increments() as f64 / 10f64.powi(value.time().scale() as i32)
        * 1e9) as i64;
    format!("{date} {}", clock_text(nanos))
}

fn format_datetimeoffset(value: DateTimeOffset) -> String {
    let date = format_date(value.datetime2().date());
    let nanos = (value.datetime2().time().increments() as f64
        / 10f64.powi(value.datetime2().time().scale() as i32)
        * 1e9) as i64;
    let offset = value.offset();
    let sign = if offset < 0 { '-' } else { '+' };
    let minutes = offset.unsigned_abs();
    format!(
        "{date} {}{sign}{:02}:{:02}",
        clock_text(nanos),
        minutes / 60,
        minutes % 60
    )
}

fn clock_text(nanos: i64) -> String {
    let total_seconds = nanos / 1_000_000_000;
    let micros = (nanos % 1_000_000_000) / 1_000;
    let hours = total_seconds / 3600;
    let minutes = (total_seconds % 3600) / 60;
    let seconds = total_seconds % 60;
    if micros == 0 {
        format!("{hours:02}:{minutes:02}:{seconds:02}")
    } else {
        format!("{hours:02}:{minutes:02}:{seconds:02}.{micros:06}")
    }
}

fn format_clock(nanos: i64, offset_seconds: i64) -> String {
    let _ = offset_seconds;
    clock_text(nanos)
}
