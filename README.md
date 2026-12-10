# Granthika

Granthika is an open-source, high-performance library management system built with **Rust** (`axum` + `tokio` + `tiberius`), **React 18 + Material UI**, and **Tauri 2**. It runs both as a **hosted web application** and as a **lightweight native desktop app**, connecting directly to Microsoft SQL Server over native async TDS.

## Features

- **Full Library Workflow:** Acquisition, Catalogue (MARC21 editor & holdings), Circulation (issue, return, renew, reservations, fines), Serials Control, OPAC, and Administration.
- **Native Rust TDS Backend (`rust/server`):** Speaks SQL Server's native TDS protocol via `tiberius` with bounded connection pooling, parallel `tokio::try_join!` queries, SQL-side aggregations, and an in-memory TTL cache — no ODBC DSN or Python runtime required.
- **Web & Desktop Modes:**
  - **Web Server (`granthika`):** Serves both `/api/*` and the compiled React SPA (`frontend/dist`) from a single binary, or pairs a Vercel-hosted frontend with your Rust API server.
  - **Desktop App (`granthika-app`):** Tauri 2 + WebView2 shell with an embedded Rust server and frameless workspace tabs.
- **Security-First Design:** PBKDF2-HMAC-SHA256 password hashing, HMAC-SHA256 session tokens with revocation & rate limiting, Windows DPAPI (`dpapi-v2`) credential sealing, strict CORS allow-lists, and zero plaintext config on disk.
- **First-Run Setup Wizard:** Built-in UI to configure SQL Server host/instance, port, database, credentials, or connection strings on first launch.

## Architecture

| Component | Path | Purpose |
| --- | --- | --- |
| Rust API & Web Server | `rust/server` | `axum` REST API, `tiberius` TDS pool, static SPA hosting (`web_router`) |
| Desktop Shell | `rust/granthika-app` | Tauri 2 desktop wrapper embedding the UI and API |
| Web Frontend | `frontend/src` | React 18 + Material UI 5 client (light & dark themes) |

## Quick Start

### 1. Build the Frontend

```powershell
cd frontend
npm install
npm run build
cd ..
```

### 2. Run as a Web App

```powershell
# Using launcher
.\run-web.bat

# Or directly with Cargo
cargo run --release --manifest-path rust\Cargo.toml -p granthika-server --bin granthika
```

Open `http://localhost:8756` in your browser and complete the **Database Setup** wizard.

### 3. Run as a Desktop App (Windows)

```powershell
.\run.bat
```

## Deploying the Frontend to Vercel

1. Run `granthika` (`rust/server`) on your network/server where it can reach your SQL Server and expose it over HTTPS (for example via Cloudflare Tunnel or a reverse proxy).
2. Set `GRANTHIKA_ALLOWED_ORIGINS=https://<your-app>.vercel.app` and `SOUL_CLONE_SECRET=<strong-random-secret>` on the server.
3. Deploy `frontend/` to Vercel:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Environment Variable:** `VITE_API_BASE=https://<your-api-domain>`

`frontend/vercel.json` is included for SPA route rewrites.

## Environment Variables

| Variable | Description | Default |
| --- | --- | --- |
| `GRANTHIKA_HOST` / `HOST` | Bind address for web server | `0.0.0.0` |
| `PORT` / `GRANTHIKA_PORT` | HTTP port for web server | `8756` |
| `GRANTHIKA_STATIC_DIR` | Path to built frontend `dist` folder | Auto-detected |
| `GRANTHIKA_ALLOWED_ORIGINS` | Comma-separated extra CORS origins | `localhost` / `tauri.localhost` |
| `SOUL_CLONE_SECRET` | HMAC token signing secret | Random per boot |
| `SOUL_DB_SERVER` | Optional SQL Server host/instance override | Configured via Setup UI |
| `SOUL_DB_NAME` | Optional SQL database name override | Configured via Setup UI |
| `SOUL_DB_USER` | Optional SQL username override | Configured via Setup UI |
| `SOUL_DB_PASSWORD` | Optional SQL password override | Configured via Setup UI |

## Testing

```powershell
cargo test --manifest-path rust\Cargo.toml -p granthika-server
```

## License

[MIT](LICENSE)
