use std::io::{Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::time::Duration;

use granthika_server::{api_router, AppState, Settings};

pub const DEFAULT_PORT: u16 = 8756;

fn health_ok(port: u16) -> bool {
    let address = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut stream) = TcpStream::connect_timeout(&address, Duration::from_millis(250)) else {
        return false;
    };
    stream.set_read_timeout(Some(Duration::from_millis(500))).ok();
    stream.set_write_timeout(Some(Duration::from_millis(500))).ok();
    if stream
        .write_all(b"GET /api/health HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n")
        .is_err()
    {
        return false;
    }
    let mut buffer = [0u8; 96];
    match stream.read(&mut buffer) {
        Ok(read) if read > 0 => {
            let reply = String::from_utf8_lossy(&buffer[..read]);
            reply.starts_with("HTTP/1.0 200") || reply.starts_with("HTTP/1.1 200")
        }
        _ => false,
    }
}

/// Starts the embedded Granthika API cleanly off the UI thread so window
/// creation begins immediately. Reuses an already healthy server on 8756,
/// otherwise binds 8756 (or an ephemeral loopback port).
pub fn start() -> u16 {
    let listener = match TcpListener::bind(("127.0.0.1", DEFAULT_PORT)) {
        Ok(listener) => listener,
        Err(_) => {
            if health_ok(DEFAULT_PORT) {
                return DEFAULT_PORT;
            }
            TcpListener::bind(("127.0.0.1", 0))
                .expect("unable to bind the local Granthika API port")
        }
    };
    listener.set_nonblocking(true).ok();
    let port = listener
        .local_addr()
        .map(|address| address.port())
        .unwrap_or(DEFAULT_PORT);

    std::thread::Builder::new()
        .name("granthika-api".to_string())
        .spawn(move || {
            let startup = Settings::load_startup();
            tracing::info!(
                server = %startup.settings.server,
                port = startup.settings.port,
                database = %startup.settings.database,
                configured = startup.configured,
                source = %startup.source,
                "Embedded Granthika API starting"
            );
            let configured = startup.configured;
            let state = AppState::from_startup(startup);
            let warm_db = state.db.clone();
            let app = api_router(state);

            let runtime = tokio::runtime::Builder::new_multi_thread()
                .worker_threads(2)
                .max_blocking_threads(4)
                .enable_all()
                .build()
                .expect("unable to start the Granthika async runtime");
            runtime.block_on(async move {
                if configured {
                    warm_db.warm(2);
                }
                let listener = tokio::net::TcpListener::from_std(listener)
                    .expect("unable to adopt the Granthika API listener");
                if let Err(error) = axum::serve(listener, app).await {
                    tracing::error!(%error, "Granthika API stopped");
                }
            });
        })
        .expect("unable to start the Granthika API thread");
    port
}
