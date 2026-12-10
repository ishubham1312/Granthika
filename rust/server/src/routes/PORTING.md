# Router porting guide (Python → Rust)

The Granthika backend must behave exactly like `backend/soul_backend`.
Each porting task owns **one** file in `rust/server/src/routes/` and must not
edit any other file. Registering routes is already done in `routes/mod.rs`;
replace the stub's `router()` body with the real routes.

## Read first

1. The complete Python router you are porting.
2. `backend/soul_backend/database.py` (`_clean`, fetch helpers, transactions).
3. `backend/soul_backend/security.py` (auth + privileges).
4. `rust/server/src/db.rs` (pool, `SqlParam`, `Conn`).
5. `rust/server/src/auth.rs`, `error.rs`, `routes/common.rs`.

## Response rules

* FastAPI returns dicts/lists directly as JSON. Use
  `Result<Json<Value>, ApiError>` and build the same shape with `serde_json::json!`
  / `Value`.
* JSON numbers from SQL decimals are floats; `COUNT`/`SUM(int)` are integers.
  The DB layer already converts values exactly like `database._clean`.
* Error messages, HTTP status codes and success payloads must be identical.
  Use `ApiError::bad_request`, `unauthorized`, `forbidden`, `not_found`,
  `ApiError::new(StatusCode::CONFLICT, "...")`, `internal`.
* FastAPI serializes `None` as `null`; preserve that with `Value::Null`/`json!(null)`.

## SQL and parameters

* Keep the Python SQL text verbatim, including `?` placeholders. `Conn::query`,
  `Conn::scalar` and `Conn::execute` automatically rewrite `?` to `@P1`, `@P2`…
  Bind parameters positionally in the same order as the Python tuple/list.
* `SqlParam` variants: `Null`, `Str`, `Int(i64)`, `Float(f64)`, `Bool`, `Bytes`.
  Dates/times can be sent as strings using `common::param_datetime` /
  `common::param_date`; SQL Server converts them exactly like pyodbc did.
* `fetchall(conn, sql, params)` → `conn.query(sql, &params).await?`
* `fetchone(conn, sql, params)` → `conn.query_one(sql, &params).await?`
* `scalar(conn, sql, params, default)` → `conn.scalar_or(sql, &params, json!(default)).await?`
  (plain `conn.scalar` returns `Option<Value>` when no default was used).
* `execute(conn, sql, params)` → `conn.execute(sql, &params).await?`
* `next_value(conn, sql, params, start)` → `conn.next_value(sql, &params, start).await?`
* Dynamic `IN (...)` lists: build placeholders with `common::placeholders(n)`
  and bind the list values; never interpolate user strings.
* Identifiers/column names come from fixed Python dicts, so interpolating them
  into the SQL is fine; values always stay bound.

## Transactions

`Conn` mirrors pyodbc `autocommit=False`: `execute()` starts an implicit
transaction; it is persisted only by `conn.commit().await?` and rolled back if
the handler returns without committing. Put `commit()` at exactly the same
places as Python. Do not commit routes that Python does not commit.

## Auth / privileges

Python: `user: dict = Depends(current_user)`.
Rust: add `AuthUser(user): AuthUser` to the handler arguments.

Python: `Depends(require_privilege("900"))`.
Rust: take `AuthUser(user): AuthUser` and call
`crate::auth::require_privilege(&user, "900")?;` before doing work.
The privilege error message/status must stay the same.

## Extractors (axum 0.8)

* Path: `.route("/api/x/{id}", get(handler))`, handler `Path(id): Path<i64>`
  (or `Path<String>`). Route params are written `{id}`, never `:id`.
* Query: `Query<T>` where `T: Deserialize` with `#[serde(default)]` fields.
  Python query parameter names must match exactly (including snake_case).
* Body: `Json<Value>` for Python `payload: dict = Body(...)`.
  For Pydantic `BaseModel` bodies, define a `#[derive(Deserialize)]` struct
  with the same field names and defaults. Optional fields default to `None`;
  string defaults use `#[serde(default)]`. Pydantic accepts omitted optional
  values; keep that behavior.
* Extractor order: `State`, `AuthUser`, `Path`/`Query`, then `Json` last.

## Python helpers

`routes/common.rs` provides the equivalents used across routers:
`text`, `stripped`, `body_text`, `opt_text`, `int_of`, `opt_int`, `float_of`,
`opt_float`, `truthy`, `parse_date`, `parse_date_catalog`, `param_datetime`,
`param_date`, `now_text`, `today_text`, `placeholders`, `int_list`.
Port any remaining per-router helpers (`_values`, `_like`, `_record_payload`,
`_fine`, `_next_due_date`, …) verbatim inside the router file.

## Python semantics to preserve

* `.strip()` on strings before validation/insert.
* `int(x or 0)` / `float(x or 0)` on possibly-null JSON values.
* `payload.get(k) or default` treats `""`, `0`, `False`, `None` as absent;
  `common::truthy` helps.
* Date parsing uses `str(value).strip()[:10]` with the formats listed in the
  Python helper (`%Y-%m-%d`, `%d-%m-%Y`, `%d/%m/%Y`, catalogue also `%Y/%m/%d`).
* Code that stores `datetime.now()` must store local time with the same
  precision. `common::now_text()` returns `YYYY-MM-DD HH:MM:SS[.ffffff]`.
* Python `json` output preserves insertion order only cosmetically; field names
  and values matter, not key order.
* `?` placeholders and `TOP`/pagination limits from Python must be preserved.

## Serials path converters

Python declares `{order_no:path}` for subscription routes because order numbers
can contain `/`. The React client always calls these with
`encodeURIComponent(id)`, so a normal axum `{order_no}` segment receives the
decoded value correctly. Use `{order_no}` in axum and keep `Path<String>`.

## Do not

* Do not run write/HTTP requests against the live SQL Server. The database is
  read-only for verification. Compiling and reading data is fine.
* Do not edit shared files (`db.rs`, `auth.rs`, `routes/mod.rs`, …).
* Do not rename routes, drop validation, or “simplify” logic.

## Compile

Run `cargo check --manifest-path rust\Cargo.toml -p granthika-server`.
Other agents may be writing sibling router files concurrently, so fix only
errors whose path is your own file; report remaining shared-file conflicts.
