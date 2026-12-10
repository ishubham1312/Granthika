use chrono::{NaiveDate, NaiveDateTime, NaiveTime};
use serde_json::{Number, Value};

use crate::db::SqlParam;

/// Python ``row.get(key) or ""`` turned into text. Missing values and JSON
/// nulls become an empty string; numbers and booleans use Python's spelling.
pub fn text(row: &Value, key: &str) -> String {
    row.get(key).map(text_of).unwrap_or_default()
}

pub fn text_of(value: &Value) -> String {
    match value {
        Value::Null => String::new(),
        Value::String(text) => text.clone(),
        Value::Bool(true) => "True".to_string(),
        Value::Bool(false) => "False".to_string(),
        Value::Number(number) => number.to_string(),
        other => other.to_string(),
    }
}

/// ``row.get(key)`` with an empty string for null/missing.
pub fn text_or_empty(row: &Value, key: &str) -> String {
    text(row, key)
}

/// ``(row.get(key) or "").strip()``
pub fn stripped(row: &Value, key: &str) -> String {
    text(row, key).trim().to_string()
}

/// ``str(payload.get(key) or "").strip()``
pub fn body_text(body: &Value, key: &str) -> String {
    body.get(key).map(text_of).unwrap_or_default().trim().to_string()
}

pub fn opt_text(value: &Value) -> Option<String> {
    match value {
        Value::Null => None,
        other => Some(text_of(other)),
    }
}

pub fn field<'a>(body: &'a Value, key: &str) -> &'a Value {
    body.get(key).unwrap_or(&Value::Null)
}

/// Python ``int(...)`` for JSON scalars.
pub fn int_of(value: &Value) -> i64 {
    match value {
        Value::Number(number) => number
            .as_i64()
            .or_else(|| number.as_f64().map(|float| float as i64))
            .unwrap_or(0),
        Value::Bool(value) => i64::from(*value),
        Value::String(text) => text.trim().parse().unwrap_or(0),
        _ => 0,
    }
}

pub fn opt_int(value: &Value) -> Option<i64> {
    match value {
        Value::Null => None,
        Value::Number(number) => number
            .as_i64()
            .or_else(|| number.as_f64().map(|float| float as i64)),
        Value::String(text) => text.trim().parse().ok(),
        Value::Bool(value) => Some(i64::from(*value)),
        _ => None,
    }
}

/// Python ``float(...)`` for JSON scalars.
pub fn float_of(value: &Value) -> f64 {
    match value {
        Value::Number(number) => number.as_f64().unwrap_or(0.0),
        Value::Bool(value) => {
            if *value {
                1.0
            } else {
                0.0
            }
        }
        Value::String(text) => text.trim().parse().unwrap_or(0.0),
        _ => 0.0,
    }
}

pub fn opt_float(value: &Value) -> Option<f64> {
    match value {
        Value::Null => None,
        Value::Number(number) => number.as_f64(),
        Value::String(text) => text.trim().parse().ok(),
        Value::Bool(value) => Some(if *value { 1.0 } else { 0.0 }),
        _ => None,
    }
}

/// Python truthiness.
pub fn truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(value) => *value,
        Value::Number(number) => number.as_f64().map(|value| value != 0.0).unwrap_or(false),
        Value::String(text) => !text.is_empty(),
        Value::Array(items) => !items.is_empty(),
        Value::Object(map) => !map.is_empty(),
    }
}

pub fn json_int(value: i64) -> Value {
    Value::Number(Number::from(value))
}

pub fn json_float(value: f64) -> Value {
    Number::from_f64(value)
        .map(Value::Number)
        .unwrap_or(Value::Null)
}

/// Parses the date formats used by most Python routers
/// (`%Y-%m-%d`, `%d-%m-%Y`, `%d/%m/%Y`).
pub fn parse_date(value: &Value) -> Option<NaiveDateTime> {
    parse_with_formats(value, &["%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y"])
}

/// Catalogue additionally accepts `%Y/%m/%d`.
pub fn parse_date_catalog(value: &Value) -> Option<NaiveDateTime> {
    parse_with_formats(
        value,
        &["%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%Y/%m/%d"],
    )
}

pub fn parse_date_text(value: &str) -> Option<NaiveDateTime> {
    parse_with_formats(&Value::String(value.to_string()), &["%Y-%m-%d"])
}

/// Parses a value returned by the database layer (`YYYY-MM-DD HH:MM:SS[.ffffff]`
/// or a plain `YYYY-MM-DD` date).
pub fn parse_db_datetime(value: &Value) -> Option<NaiveDateTime> {
    let text = text_of(value);
    let text = text.trim();
    if text.is_empty() {
        return None;
    }
    for format in ["%Y-%m-%d %H:%M:%S%.f", "%Y-%m-%dT%H:%M:%S%.f", "%Y-%m-%d"] {
        if let Ok(value) = NaiveDateTime::parse_from_str(text, format) {
            return Some(value);
        }
    }
    NaiveDate::parse_from_str(text, "%Y-%m-%d")
        .ok()
        .map(|date| date.and_time(NaiveTime::MIN))
}

pub fn round2(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

fn parse_with_formats(value: &Value, formats: &[&str]) -> Option<NaiveDateTime> {
    let text = match value {
        Value::Null => return None,
        Value::String(text) => text.trim().to_string(),
        other => text_of(other),
    };
    if text.is_empty() {
        return None;
    }
    let short: String = text.chars().take(10).collect();
    for format in formats {
        if let Ok(date) = NaiveDate::parse_from_str(&short, format) {
            return Some(date.and_time(NaiveTime::MIN));
        }
    }
    None
}

/// SQL Server-safe representation of a Python datetime parameter.
pub fn param_datetime(value: NaiveDateTime) -> SqlParam {
    SqlParam::Str(value.format("%Y-%m-%d %H:%M:%S%.f").to_string())
}

pub fn param_date(value: NaiveDate) -> SqlParam {
    SqlParam::Str(value.format("%Y-%m-%d").to_string())
}

pub fn now_text() -> String {
    chrono::Local::now()
        .naive_local()
        .format("%Y-%m-%d %H:%M:%S%.f")
        .to_string()
}

pub fn today_text() -> String {
    chrono::Local::now().date_naive().format("%Y-%m-%d").to_string()
}

/// ``",".join("?" for _ in items)``
pub fn placeholders(count: usize) -> String {
    let mut out = String::new();
    for index in 0..count {
        if index > 0 {
            out.push(',');
        }
        out.push('?');
    }
    out
}

/// ``",".join(str(i) for i in values)`` for validated integer lists.
pub fn int_list(values: &[i64]) -> String {
    values
        .iter()
        .map(i64::to_string)
        .collect::<Vec<_>>()
        .join(",")
}

pub fn body_int(body: &Value, key: &str) -> i64 {
    int_of(field(body, key))
}

pub fn body_int_opt(body: &Value, key: &str) -> Option<i64> {
    opt_int(field(body, key))
}

pub fn body_float(body: &Value, key: &str) -> f64 {
    float_of(field(body, key))
}

pub fn body_float_opt(body: &Value, key: &str) -> Option<f64> {
    opt_float(field(body, key))
}
