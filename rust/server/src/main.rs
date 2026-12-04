use granthika_server::{api_router, AppState, Settings};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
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
    let app = api_router(state);
    let port: u16 = std::env::var("SOUL_BACKEND_PORT")
        .ok()
        .and_then(|value| value.parse().ok())
        .unwrap_or(8756);
    let listener = tokio::net::TcpListener::bind(("127.0.0.1", port)).await?;
    tracing::info!("Granthika API listening on http://127.0.0.1:{port}");
    axum::serve(listener, app).await?;
    Ok(())
}
