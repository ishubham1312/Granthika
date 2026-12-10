use axum::body::{to_bytes, Body};
use axum::http::{header, Method, Request, StatusCode};
use base64::Engine;
use hmac::{Hmac, Mac};
use serde_json::json;
use sha2::Sha256;
use tower::ServiceExt;

use granthika_server::auth::{
    check_rate_limit, clear_auth_failures, has_any_range, make_token, read_token,
    record_auth_failure, require_any_range, require_privilege, revoke_token,
};
use granthika_server::config::{
    config_file_path, load_saved_config_file, save_config_file, ConnectionMode, EncryptMode,
    Settings, SetupInput, StartupSettings,
};
use granthika_server::crypto::{
    answer_matches, encrypt_password, hash_answer, is_modern_hash, password_matches,
};
use granthika_server::{api_router, web_router, AppState};

fn test_state(configured: bool) -> AppState {
    let settings = Settings {
        mode: ConnectionMode::Server,
        server: "127.0.0.1".to_string(),
        port: 1433,
        explicit_port: Some(1433),
        instance: None,
        database: "library_db".to_string(),
        username: "db_user".to_string(),
        password: "not_used_in_offline_tests".to_string(),
        dsn: None,
        connection_string: None,
        encrypt: EncryptMode::Off,
        trust_cert: true,
    };
    AppState::from_startup(StartupSettings {
        settings,
        configured,
        source: if configured {
            "saved".to_string()
        } else {
            "default".to_string()
        },
        soul_detected: None,
    })
}

fn forge_legacy_soul_token(username: &str, secret: &[u8]) -> String {
    let b64 = base64::engine::general_purpose::URL_SAFE_NO_PAD;
    let payload = json!({
        "u": username,
        "iat": chrono::Utc::now().timestamp(),
        "exp": chrono::Utc::now().timestamp() + 3600,
    });
    let body = b64.encode(payload.to_string().as_bytes());
    let mut mac = Hmac::<Sha256>::new_from_slice(secret).unwrap();
    mac.update(body.as_bytes());
    let sig = b64.encode(mac.finalize().into_bytes());
    format!("{body}.{sig}")
}

#[test]
fn attack_no_hardcoded_secrets_or_legacy_passphrase_in_binaries_or_crypto() {
    // Plaintext / garbage ciphertexts must never match.
    assert!(!password_matches("Pas5pr@se", "Pas5pr@se"));
    assert!(!password_matches("v3f+0G0t1A==", "Admin"));
    assert!(!is_modern_hash("v3f+0G0t1A=="));

    // Legacy hardcoded token signing secret must not validate tokens.
    let forged = forge_legacy_soul_token("admin_user", b"soul3-clone-local");
    assert!(
        read_token(&forged).is_none(),
        "forged token with legacy hardcoded secret must be rejected"
    );
}

#[test]
fn attack_token_tampering_expiration_size_and_revocation() {
    let tok = make_token("alice", 300);
    assert!(read_token(&tok).is_some());

    // 1. Payload swap attack keeping original signature
    let (_, sig) = tok.split_once('.').unwrap();
    let admin_body = base64::engine::general_purpose::URL_SAFE_NO_PAD
        .encode(br#"{"u":"admin_user","exp":9999999999}"#);
    assert!(read_token(&format!("{admin_body}.{sig}")).is_none());

    // 2. Signature stripped / none-alg attack
    let (body, _) = tok.split_once('.').unwrap();
    assert!(read_token(&format!("{body}.")).is_none());
    assert!(read_token(body).is_none());

    // 3. Expired token attack
    let expired = make_token("alice", -60);
    assert!(read_token(&expired).is_none());

    // 4. Oversized token DoS attempt
    let huge = format!("{}.{}", "a".repeat(2500), "b".repeat(64));
    assert!(read_token(&huge).is_none());

    // 5. Token replay after logout revocation
    revoke_token(&tok);
    assert!(
        read_token(&tok).is_none(),
        "revoked token must not verify after logout"
    );
}

#[test]
fn attack_password_hardening_case_sensitivity_and_empty_answer() {
    let hash = encrypt_password("Str0ng!Pass");
    assert!(is_modern_hash(&hash));
    assert!(hash.len() <= 50, "must fit UserDetail.U_Pass nvarchar(50)");
    assert!(password_matches(&hash, "Str0ng!Pass"));
    assert!(
        !password_matches(&hash, "str0ng!pass"),
        "password check must remain strictly case-sensitive"
    );
    assert!(!password_matches(&hash, &"x".repeat(200)));

    let ans_hash = hash_answer("Blue Mountain");
    assert!(answer_matches(&ans_hash, "blue mountain"));
    assert!(!answer_matches("", ""));
    assert!(!answer_matches(&ans_hash, ""));
}

#[test]
fn attack_privilege_escalation_blocked() {
    let low_user = json!({"U_Name": "clerk", "Privileges": ["100", "200"]});
    assert!(require_privilege(&low_user, "100").is_ok());
    assert!(require_privilege(&low_user, "900").is_err());
    assert!(require_privilege(&low_user, "999").is_err());

    // Catalogue-only user must ONLY access Catalogue (200-299), never Acquisition/Circulation/Serials/Admin.
    let catalogue_only = json!({"U_Name": "cataloguer", "Privileges": ["200", "201", "210", "230"]});
    assert!(has_any_range(&catalogue_only, &[(200, 299), (930, 936)], &[]));
    assert!(require_any_range(&catalogue_only, &[(100, 199)], &["920", "961", "962", "990"]).is_err());
    assert!(require_any_range(&catalogue_only, &[(300, 399)], &[]).is_err());
    assert!(require_any_range(&catalogue_only, &[(300, 399), (940, 943)], &[]).is_err());
    assert!(require_any_range(&catalogue_only, &[(400, 499), (950, 954)], &["992"]).is_err());
    assert!(require_any_range(&catalogue_only, &[(900, 999)], &[]).is_err());

    // OPAC-only empty privileges cannot access any staff management module.
    let opac_user = json!({"U_Name": "opac", "Privileges": []});
    assert!(require_any_range(&opac_user, &[(100, 199)], &[]).is_err());
    assert!(require_any_range(&opac_user, &[(200, 299)], &[]).is_err());
    assert!(require_any_range(&opac_user, &[(300, 399)], &[]).is_err());
    assert!(require_any_range(&opac_user, &[(400, 499)], &[]).is_err());
    assert!(require_any_range(&opac_user, &[(900, 999)], &[]).is_err());

    let super_user = json!({"U_Name": "admin_user", "Privileges": ["999"]});
    assert!(require_privilege(&super_user, "900").is_ok());
    assert!(require_privilege(&super_user, "999").is_ok());
    assert!(require_any_range(&super_user, &[(100, 199)], &[]).is_ok());
    assert!(require_any_range(&super_user, &[(300, 399)], &[]).is_ok());
}

#[test]
fn attack_bruteforce_rate_limit_enforced() {
    clear_auth_failures("login", "victim");
    for _ in 0..5 {
        assert!(check_rate_limit("login", "victim").is_ok());
        record_auth_failure("login", "victim");
    }
    let blocked = check_rate_limit("login", "VICTIM");
    assert!(blocked.is_err());
    assert_eq!(
        blocked.unwrap_err().status,
        StatusCode::TOO_MANY_REQUESTS
    );
    clear_auth_failures("login", "victim");
    assert!(check_rate_limit("login", "victim").is_ok());
}

#[test]
fn attack_crlf_and_null_injection_in_setup_input_blocked() {
    let base = Settings {
        mode: ConnectionMode::Server,
        server: "127.0.0.1".to_string(),
        port: 1433,
        explicit_port: Some(1433),
        instance: None,
        database: "library_db".to_string(),
        username: "db_user".to_string(),
        password: "secret".to_string(),
        dsn: None,
        connection_string: None,
        encrypt: EncryptMode::Off,
        trust_cert: true,
    };
    let malicious = SetupInput {
        mode: ConnectionMode::Server,
        server: "10.0.0.1\r\nPwd=injected".to_string(),
        port: Some(1433),
        instance: None,
        database: "library_db".to_string(),
        username: "db_user".to_string(),
        password: "pw".to_string(),
        keep_existing_password: false,
        use_detected_password: false,
        dsn: None,
        connection_string: None,
        encrypt: EncryptMode::Off,
        trust_cert: true,
    };
    assert!(Settings::from_setup_input(&malicious, &base, None).is_err());
}

#[cfg(windows)]
#[test]
fn attack_dpapi_seals_credentials_on_disk() {
    let temp_dir = std::env::temp_dir().join(format!(
        "granthika_sec_test_{}",
        chrono::Utc::now().timestamp_nanos_opt().unwrap_or(1)
    ));
    std::fs::create_dir_all(&temp_dir).unwrap();
    let prev_appdata = std::env::var_os("APPDATA");
    std::env::set_var("APPDATA", &temp_dir);

    let secret_pw = "SuperSecretSqlPwd!99";
    let secret_cs = "Server=10.1.1.1;Database=library_db;Uid=db_user;Pwd=CsSecret!88;";
    let settings = Settings {
        mode: ConnectionMode::ConnectionString,
        server: "10.1.1.1".to_string(),
        port: 1433,
        explicit_port: Some(1433),
        instance: None,
        database: "library_db".to_string(),
        username: "db_user".to_string(),
        password: secret_pw.to_string(),
        dsn: None,
        connection_string: Some(secret_cs.to_string()),
        encrypt: EncryptMode::Required,
        trust_cert: false,
    };
    save_config_file(&settings).unwrap();
    let on_disk = std::fs::read_to_string(config_file_path()).unwrap();
    assert!(!on_disk.contains(secret_pw), "plaintext SQL password leaked to disk");
    assert!(!on_disk.contains("CsSecret!88"), "plaintext CS password leaked to disk");
    assert!(!on_disk.contains("10.1.1.1"), "plaintext server IP leaked to disk");
    assert!(!on_disk.contains("library_db"), "plaintext database name leaked to disk");
    assert!(!on_disk.contains("connection_string"), "raw connection string key leaked to disk");
    assert!(on_disk.contains("dpapi-v2"), "DPAPI v2 full-envelope marker missing on disk");

    let loaded = load_saved_config_file().expect("must unseal DPAPI config");
    assert_eq!(loaded.server, "10.1.1.1");
    assert_eq!(loaded.database, "library_db");
    assert_eq!(loaded.username, "db_user");
    assert_eq!(loaded.password, secret_pw);
    assert!(loaded.connection_string.is_none(), "raw connection string must not be retained");

    if let Some(prev) = prev_appdata {
        std::env::set_var("APPDATA", prev);
    } else {
        std::env::remove_var("APPDATA");
    }
    let _ = std::fs::remove_dir_all(&temp_dir);
}

#[tokio::test]
async fn attack_http_endpoints_unauthenticated_forged_cors_and_headers() {
    let app = api_router(test_state(true));

    // 1. Protected routes AND configured setup/status redact/reject unauthenticated callers
    let setup_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/setup/status")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(setup_res.status(), StatusCode::OK);
    let setup_bytes = to_bytes(setup_res.into_body(), 64 * 1024).await.unwrap();
    let setup_json: serde_json::Value = serde_json::from_slice(&setup_bytes).unwrap();
    assert_eq!(setup_json["configured"], serde_json::Value::Bool(true));
    assert!(setup_json["config"].is_null(), "/api/setup/status must not leak DB config unauthenticated");
    assert_eq!(setup_json["dsns"], serde_json::json!([]), "/api/setup/status must not leak ODBC DSNs unauthenticated");

    for path in [
        "/api/dashboard",
        "/api/admin/users",
        "/api/members/search",
        "/api/catalog/search?q=test",
    ] {
        let res = app
            .clone()
            .oneshot(Request::builder().uri(path).body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::UNAUTHORIZED, "{path} must require auth");

        let forged = forge_legacy_soul_token("admin_user", b"soul3-clone-local");
        let res_forged = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri(path)
                    .header(header::AUTHORIZATION, format!("Bearer {forged}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(
            res_forged.status(),
            StatusCode::UNAUTHORIZED,
            "{path} must reject legacy forged token"
        );
    }

    // 2. Evil external origins must NOT receive CORS Allow-Origin
    for bad_origin in [
        "https://evil.example",
        "http://localhost.evil.com",
        "http://127.0.0.1.attacker.io",
        "null",
    ] {
        let res = app
            .clone()
            .oneshot(
                Request::builder()
                    .method(Method::OPTIONS)
                    .uri("/api/health")
                    .header(header::ORIGIN, bad_origin)
                    .header(header::ACCESS_CONTROL_REQUEST_METHOD, "POST")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        let acao = res.headers().get(header::ACCESS_CONTROL_ALLOW_ORIGIN);
        assert!(
            acao.is_none(),
            "origin {bad_origin} unexpectedly allowed by CORS: {acao:?}"
        );
    }

    // 3. Trusted Tauri / localhost origin allowed + security headers present
    let res_ok = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/health")
                .header(header::ORIGIN, "http://tauri.localhost")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res_ok.status(), StatusCode::OK);
    assert_eq!(
        res_ok
            .headers()
            .get(header::ACCESS_CONTROL_ALLOW_ORIGIN)
            .and_then(|v| v.to_str().ok()),
        Some("http://tauri.localhost")
    );
    assert_eq!(
        res_ok
            .headers()
            .get("x-content-type-options")
            .and_then(|v| v.to_str().ok()),
        Some("nosniff")
    );
    assert_eq!(
        res_ok
            .headers()
            .get("x-frame-options")
            .and_then(|v| v.to_str().ok()),
        Some("DENY")
    );

    // 4. Logout endpoint revokes active token immediately
    let tok = make_token("tester", 300);
    assert!(read_token(&tok).is_some());
    let logout_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/auth/logout")
                .header(header::AUTHORIZATION, format!("Bearer {tok}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(logout_res.status(), StatusCode::OK);
    assert!(read_token(&tok).is_none());

    // 5. Empty reset-password answer rejected with 400
    let reset_res = app
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/auth/reset-password")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    r#"{"username":"admin_user","answer":"","new_password":"pwned"}"#,
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(reset_res.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn web_router_serves_spa_and_isolates_unknown_api_routes() {
    let temp_dir = std::env::temp_dir().join(format!(
        "granthika_web_test_{}",
        chrono::Utc::now().timestamp_nanos_opt().unwrap_or(1)
    ));
    std::fs::create_dir_all(temp_dir.join("assets")).unwrap();
    std::fs::write(temp_dir.join("index.html"), "<html><body>Granthika</body></html>").unwrap();
    std::fs::write(temp_dir.join("assets").join("app.js"), "console.log(1);").unwrap();

    let app = web_router(test_state(true), &temp_dir);

    let root_res = app
        .clone()
        .oneshot(Request::builder().uri("/").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(root_res.status(), StatusCode::OK);
    assert_eq!(
        root_res
            .headers()
            .get(header::CACHE_CONTROL)
            .and_then(|v| v.to_str().ok()),
        Some("no-store")
    );

    let spa_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/circulation/issue")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(spa_res.status(), StatusCode::OK);

    let asset_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/assets/app.js")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(asset_res.status(), StatusCode::OK);
    assert_eq!(
        asset_res
            .headers()
            .get(header::CACHE_CONTROL)
            .and_then(|v| v.to_str().ok()),
        Some("public, max-age=31536000, immutable")
    );

    let api_missing = app
        .oneshot(
            Request::builder()
                .uri("/api/does-not-exist")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(api_missing.status(), StatusCode::NOT_FOUND);

    let _ = std::fs::remove_dir_all(&temp_dir);
}
