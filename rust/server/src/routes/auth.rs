use axum::extract::{Query, State};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::{json, Map, Value};

use crate::auth::{self, AuthUser};
use crate::crypto::{encrypt_password, password_matches};
use crate::db::{Conn, SqlParam};
use crate::error::{ApiError, ApiResult};
use crate::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/auth/library", get(public_library))
        .route("/api/auth/login", post(login))
        .route("/api/auth/me", post(me).get(me))
        .route("/api/auth/change-password", post(change_password))
        .route("/api/auth/question", get(security_question))
        .route("/api/auth/reset-password", post(reset_password))
}

#[derive(Deserialize)]
pub struct LoginBody {
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
}

#[derive(Deserialize)]
pub struct ChangePasswordBody {
    #[serde(default)]
    pub current_password: String,
    #[serde(default)]
    pub new_password: String,
}

#[derive(Deserialize)]
pub struct ResetBody {
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub answer: String,
    #[serde(default)]
    pub new_password: String,
}

#[derive(Deserialize)]
pub struct QuestionQuery {
    #[serde(default)]
    pub username: String,
}

fn text(row: &Value, key: &str) -> String {
    row.get(key)
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string()
}

pub async fn get_library(conn: &mut Conn) -> ApiResult<Value> {
    let row = conn
        .query_one(
            "SELECT TOP 1 Lib_Nm, Uni_Nm, Librarian_nm, Addr1, Addr2, City, PIN, \
             Phone, fax, email, LibraryID, Technical_Person_Name, \
             Technical_Person_Division, Technical_Person_ContactNo, Technical_Person_Email, \
             Library_Person_Name, Library_Person_Division, Library_Person_ContactNo, \
             Library_Person_Email FROM m_libinfo",
            &[],
        )
        .await?
        .unwrap_or(Value::Object(Map::new()));
    let name = text(&row, "Lib_Nm").trim().to_string();
    let university = text(&row, "Uni_Nm").trim().to_string();
    let addr1 = text(&row, "Addr1").trim().to_string();
    let addr2 = text(&row, "Addr2").trim().to_string();
    let city = text(&row, "City").trim().to_string();
    let pin = text(&row, "PIN").trim().to_string();
    let address_parts: Vec<&str> = [addr1.as_str(), addr2.as_str()]
        .into_iter()
        .filter(|part| !part.is_empty())
        .collect();
    let citypin = if !city.is_empty() && !pin.is_empty() {
        format!("{city} - {pin}")
    } else if !city.is_empty() {
        city.clone()
    } else {
        pin.clone()
    };
    Ok(json!({
        "name": name,
        "university": university,
        "librarian": text(&row, "Librarian_nm").trim(),
        "address": address_parts.join(", "),
        "addr1": addr1,
        "addr2": addr2,
        "city": city,
        "pin": pin,
        "citypin": citypin,
        "phone": row.get("Phone").cloned().unwrap_or_else(|| Value::String(String::new())),
        "fax": row.get("fax").cloned().unwrap_or_else(|| Value::String(String::new())),
        "email": row.get("email").cloned().unwrap_or_else(|| Value::String(String::new())),
        "libraryId": row.get("LibraryID").cloned().unwrap_or_else(|| Value::String(String::new())),
        "technicalPerson": {
            "name": text(&row, "Technical_Person_Name"),
            "division": text(&row, "Technical_Person_Division"),
            "contact": text(&row, "Technical_Person_ContactNo"),
            "email": text(&row, "Technical_Person_Email")
        },
        "libraryPerson": {
            "name": text(&row, "Library_Person_Name"),
            "division": text(&row, "Library_Person_Division"),
            "contact": text(&row, "Library_Person_ContactNo"),
            "email": text(&row, "Library_Person_Email")
        }
    }))
}

async fn public_library(State(state): State<AppState>) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    Ok(Json(get_library(&mut conn).await?))
}

async fn login(
    State(state): State<AppState>,
    Json(body): Json<LoginBody>,
) -> ApiResult<Json<Value>> {
    let username = body.username.trim().to_string();
    if username.is_empty() {
        return Err(ApiError::bad_request("Please enter user name."));
    }
    let password = body.password.trim().to_string();
    if password.is_empty() {
        return Err(ApiError::bad_request(
            "Please enter the password, blank password will not be accepted.",
        ));
    }

    let mut conn = state.db.conn().await?;
    let row = conn
        .query_one(
            "SELECT TOP 1 UserId, U_Name, U_Pass, GroupID FROM UserDetail \
             WHERE U_Name = @P1 ORDER BY UserId",
            &[SqlParam::Str(username)],
        )
        .await?;
    let Some(row) = row else {
        return Err(ApiError::unauthorized("Please verify user name or password."));
    };
    let stored = text(&row, "U_Pass");
    if !password_matches(&stored, &password) {
        return Err(ApiError::unauthorized("Please verify user name or password."));
    }
    let login_name = text(&row, "U_Name");
    drop(conn);
    let Some(user) = auth::user_context(&state, &login_name).await? else {
        return Err(ApiError::unauthorized("Please verify user name or password."));
    };
    let mut conn = state.db.conn().await?;
    let library = get_library(&mut conn).await?;
    Ok(Json(json!({
        "token": auth::make_token(&login_name, 0),
        "user": user,
        "library": library
    })))
}

async fn me(State(state): State<AppState>, AuthUser(user): AuthUser) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let library = get_library(&mut conn).await?;
    Ok(Json(json!({"user": user, "library": library})))
}

async fn change_password(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(body): Json<ChangePasswordBody>,
) -> ApiResult<Json<Value>> {
    let new_password = body.new_password.trim().to_string();
    if new_password.is_empty() {
        return Err(ApiError::bad_request("Please enter the new password."));
    }
    if body.current_password.trim().is_empty() {
        return Err(ApiError::bad_request("Please enter the current password."));
    }
    let username = text(&user, "U_Name");
    let mut conn = state.db.conn().await?;
    let row = conn
        .query_one(
            "SELECT TOP 1 UserId, U_Pass FROM UserDetail WHERE U_Name = @P1 ORDER BY UserId",
            &[SqlParam::Str(username)],
        )
        .await?
        .ok_or_else(|| ApiError::not_found("User does not exist."))?;
    if !password_matches(&text(&row, "U_Pass"), &body.current_password) {
        return Err(ApiError::bad_request("Current password is not correct."));
    }
    conn.execute(
        "UPDATE UserDetail SET U_Pass = @P1 WHERE UserId = @P2",
        &[
            SqlParam::Str(encrypt_password(&new_password)),
            SqlParam::Int(row.get("UserId").and_then(Value::as_i64).unwrap_or(0)),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(
        json!({"ok": true, "message": "Password changed successfully!!!"}),
    ))
}

async fn security_question(
    State(state): State<AppState>,
    Query(query): Query<QuestionQuery>,
) -> ApiResult<Json<Value>> {
    let mut conn = state.db.conn().await?;
    let row = conn
        .query_one(
            "SELECT TOP 1 U_Name, Question FROM UserDetail WHERE U_Name = @P1 ORDER BY UserId",
            &[SqlParam::Str(query.username.trim().to_string())],
        )
        .await?
        .ok_or_else(|| ApiError::not_found("Please verify user name."))?;
    Ok(Json(json!({
        "username": row.get("U_Name").cloned().unwrap_or(Value::Null),
        "question": text(&row, "Question").trim()
    })))
}

async fn reset_password(
    State(state): State<AppState>,
    Json(body): Json<ResetBody>,
) -> ApiResult<Json<Value>> {
    let username = body.username.trim().to_string();
    let new_password = body.new_password.trim().to_string();
    if username.is_empty() {
        return Err(ApiError::bad_request("Please enter user name."));
    }
    if new_password.is_empty() {
        return Err(ApiError::bad_request(
            "Please enter the password, blank password will not be accepted.",
        ));
    }
    let mut conn = state.db.conn().await?;
    let row = conn
        .query_one(
            "SELECT TOP 1 UserId, Answer FROM UserDetail WHERE U_Name = @P1 ORDER BY UserId",
            &[SqlParam::Str(username)],
        )
        .await?
        .ok_or_else(|| ApiError::not_found("Please verify user name."))?;
    let stored = text(&row, "Answer").trim().to_lowercase();
    if stored != body.answer.trim().to_lowercase() {
        return Err(ApiError::bad_request("You have provided wrong answer."));
    }
    conn.execute(
        "UPDATE UserDetail SET U_Pass = @P1 WHERE UserId = @P2",
        &[
            SqlParam::Str(encrypt_password(&new_password)),
            SqlParam::Int(row.get("UserId").and_then(Value::as_i64).unwrap_or(0)),
        ],
    )
    .await?;
    conn.commit().await?;
    Ok(Json(
        json!({"ok": true, "message": "Password changed successfully!!!"}),
    ))
}
