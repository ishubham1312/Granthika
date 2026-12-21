use std::path::PathBuf;

use granthika_server::{api_router, crypto, db::SqlParam, web_router, AppState, Settings};

fn find_static_dir() -> Option<PathBuf> {
    if let Ok(custom) = std::env::var("GRANTHIKA_STATIC_DIR") {
        let path = PathBuf::from(custom.trim());
        if path.join("index.html").is_file() {
            return Some(path);
        }
    }
    let mut candidates = Vec::new();
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("dist"));
            candidates.push(dir.join("frontend").join("dist"));
            candidates.push(dir.join("..").join("..").join("frontend").join("dist"));
            candidates.push(dir.join("..").join("..").join("..").join("frontend").join("dist"));
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join("frontend").join("dist"));
        candidates.push(cwd.join("dist"));
        candidates.push(cwd.join("..").join("frontend").join("dist"));
    }
    candidates
        .into_iter()
        .find(|path| path.join("index.html").is_file())
}

async fn run_set_password(username: &str) -> Result<(), Box<dyn std::error::Error>> {
    let uname = username.trim();
    if uname.is_empty() {
        return Err("Username cannot be empty.".into());
    }
    eprint!("Enter new password for {uname}: ");
    let mut password = String::new();
    std::io::stdin().read_line(&mut password)?;
    let password = password.trim();
    if password.is_empty() || password.len() > crypto::MAX_SECRET_LEN {
        return Err("Password must be 1..=128 characters.".into());
    }
    let startup = Settings::load_startup();
    let state = AppState::from_startup(startup);
    let hash = crypto::encrypt_password(password);
    let mut conn = state.db.conn().await?;
    let affected = conn
        .execute(
            "UPDATE UserDetail SET U_Pass = @P1 WHERE U_Name = @P2",
            &[SqlParam::Str(hash), SqlParam::Str(uname.to_string())],
        )
        .await?;
    conn.commit().await?;
    if affected == 0 {
        return Err(format!("User '{uname}' not found in UserDetail.").into());
    }
    println!("Updated password hash for '{uname}' ({affected} row(s)).");
    Ok(())
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = std::env::args().skip(1);
    if let Some(flag) = args.next() {
        if flag == "--set-password" {
            let target = args
                .next()
                .ok_or("Usage: granthika --set-password <username>")?;
            return run_set_password(&target).await;
        }
    }

    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "granthika_server=info,tower_http=warn".into()),
        )
        .init();

    let startup = Settings::load_startup();
    tracing::info!(
        server = %startup.settings.server,
        port = startup.settings.port,
        database = %startup.settings.database,
        configured = startup.configured,
        source = %startup.source,
        "Granthika database configuration"
    );
    let configured = startup.configured;
    let state = AppState::from_startup(startup);
    if configured {
        state.db.warm(2);
    }
    let static_dir = find_static_dir();
    let app = match &static_dir {
        Some(dir) => {
            tracing::info!(static_dir = %dir.display(), "Serving Granthika web frontend");
            web_router(state, dir)
        }
        None => {
            tracing::warn!("No frontend dist directory found (set GRANTHIKA_STATIC_DIR); serving API only");
            api_router(state)
        }
    };
    let host = std::env::var("GRANTHIKA_HOST")
        .or_else(|_| std::env::var("HOST"))
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| "0.0.0.0".to_string());
    let port: u16 = std::env::var("PORT")
        .or_else(|_| std::env::var("GRANTHIKA_PORT"))
        .or_else(|_| std::env::var("SOUL_BACKEND_PORT"))
        .ok()
        .and_then(|value| value.parse().ok())
        .unwrap_or(8756);
    let listener = tokio::net::TcpListener::bind((host.as_str(), port)).await?;
    tracing::info!("Granthika web server listening on http://{host}:{port}");
    if host == "0.0.0.0" {
        tracing::info!("Open in browser: http://localhost:{port}");
    }
    axum::serve(listener, app).await?;
    Ok(())
}
