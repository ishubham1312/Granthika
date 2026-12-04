# Granthika

Granthika is a modern desktop rewrite of the **SOUL 3.0** library management client built with **Rust**, **Tauri 2**, and **React + Material UI**. It keeps full compatibility with live `SOUL30New1` SQL Server databases, user credentials, password encryption, and module workflows while replacing the legacy desktop stack with a fast native executable and a redesigned, minimal UI.

## What's New

- **Rust + Tauri 2 + React Architecture**
  - **UI:** React + Material UI (`frontend/dist`) rendered inside the system Microsoft Edge WebView2 runtime
  - **Desktop shell:** Native Tauri 2 host (`rust/granthika-app`) with frameless window management and minimal system overhead
  - **Embedded API server:** Multi-threaded Rust (`axum` + `tokio`) backend (`rust/server`) talking directly to SQL Server over native async TDS (`tiberius`) — no Python, Node.js, Electron, or external ODBC runtime required for direct SQL connections
- **Modern UI & Workflow Redesign**
  - Frameless title bar with Chrome-style drag-and-reorder module tabs and clean minimize/maximize/close window controls
  - Collapsible sidebar navigation rail with light and dark theme support
  - Redesigned KPI dashboard with live SQL metrics across Acquisition, Catalogue, Circulation, Serials, OPAC, and Administration
  - Clean tables, icons, password fields, and consistent form dialogs across all SOUL modules
  - Built-in **Database Setup** wizard supporting SQL Server / Named Instance / IP, Windows ODBC DSN, and raw ADO.NET / ODBC connection strings (with optional SOUL 3.0 registry auto-detection)

## Benchmarks & Footprint

### Architecture vs. Legacy SOUL 3.0 & Electron Prototype

| Dimension | Legacy SOUL 3.0 | Electron + Python Reference | Granthika (Rust + Tauri + React) |
| --- | --- | --- | --- |
| UI Stack | WinForms / .NET Framework desktop | Bundled Chromium + Node.js + React | System WebView2 + React + Material UI |
| Backend Runtime | .NET / COM / ODBC client libraries | Python / FastAPI + `pyodbc` + local HTTP | Native compiled Rust (`axum`) + async TDS (`tiberius`) |
| Distribution Size | Full .NET + Crystal Reports + ODBC setup | Bundled Chromium + Python venv + packages | **20.82 MB** single release `.exe` |
| Cold API Readiness | Heavy runtime & module initialization | Python interpreter + FastAPI import startup | **64.68–89.42 ms** cold start to `/api/health` |
| Concurrency Model | Blocking desktop UI / ODBC threads | GIL-bound Python worker / sync ODBC driver | Async non-blocking Tokio thread pool |

### Measured Release Benchmarks

Measured directly on Windows x64 against a live remote `SOUL30New1` SQL Server instance (`10.105.160.9,1433`) using the compiled release artifacts in `rust/target/release/`:

| Metric | Measured Result |
| --- | --- |
| Desktop binary (`granthika-app.exe`, embedded UI + Rust server) | **20.82 MB** |
| Standalone server binary (`granthika.exe`) | **11.13 MB** |
| Frontend bundle total (`frontend/dist`) | **3.00 MB** |
| Server cold start to HTTP `/api/health` ready | **64.68 ms** |
| Native Rust server resident memory (RSS) | **11.54 MB** |
| Host process private memory (`granthika-app.exe`, from verification sweep) | **6.9 MB** *(+ 174.8 MB shared WebView2 = 181.7 MB total)* |
| `GET /api/health` (15-run median) | **2.84 ms** *(min 1.48 ms)* |
| `GET /api/setup/status` (15-run median) | **2.95 ms** *(min 1.66 ms)* |
| `GET /api/auth/library` live SQL Server query (15-run median) | **13.19 ms** *(min 2.27 ms)* |
| 20 concurrent live SQL `/api/auth/library` requests | **33.91 ms** total *(20/20 HTTP 200)* |

> Note: Granthika does not bundle or execute the legacy SOUL 3.0 `.NET` binary directly for timing; legacy comparisons above reflect architectural runtime differences, while all latency, size, and memory figures are directly observed from compiled Granthika binaries on this workspace.

## Requirements

- Windows 10/11 x64 with Microsoft Edge WebView2 runtime (built into Windows 11 and modern Windows 10)
- Network access to the SOUL 3.0 SQL Server instance (`SOUL30New1` or compatible schema)
- To build from source: Rust toolchain (`stable-x86_64-pc-windows-gnu` or MSVC) and Tauri CLI 2.x

## Configuration

Granthika checks configuration in this order at startup:

1. Environment overrides (`SOUL_DB_SERVER`, `SOUL_DB_NAME`, `SOUL_DB_USER`, `SOUL_DB_PASSWORD`, `SOUL_DB_DSN`, `SOUL_DB_CONNECTION_STRING`)
2. Local saved setup file (`%APPDATA%\Granthika\db-config.json`), written by the in-app Database Setup wizard
3. Windows SOUL 3.0 registry keys (`HKCU\Software\VB and VBA Program Settings\SOUL`)

| Variable | Purpose |
| --- | --- |
| `SOUL_DB_SERVER` | SQL Server host/instance, e.g. `10.105.160.9,1433` or `.\SQLEXPRESS` |
| `SOUL_DB_NAME` | Database name, default `SOUL30New1` |
| `SOUL_DB_USER` | SQL login username |
| `SOUL_DB_PASSWORD` | SQL password |
| `SOUL_DB_DSN` | Windows ODBC DSN name (optional) |
| `SOUL_DB_CONNECTION_STRING` | Raw ADO.NET or ODBC connection string (optional) |
| `SOUL_CLONE_SECRET` | Token signing secret; default `soul3-clone-local` |
| `SOUL_BACKEND_PORT` | Local API port; default `8756` |

## Run & Build

From the repository root:

```powershell
# Launch prebuilt release/debug desktop app (or run cargo if not built yet)
.\run.bat

# Build release desktop executable (outputs rust\target\release\granthika-app.exe)
cargo build --manifest-path rust\Cargo.toml --release -p granthika-app

# Run in dev mode
cargo run --manifest-path rust\Cargo.toml -p granthika-app
```

Package Windows installer (NSIS):

```powershell
cd rust\granthika-app
npx @tauri-apps/cli@2 build
```

Output installer: `rust\target\release\bundle\nsis\Granthika_1.0.0_x64-setup.exe`.

## Layout

| Path | Purpose |
| --- | --- |
| `rust/server` | Native `axum` API server, `tiberius` SQL pool, setup/auth/module routers |
| `rust/granthika-app` | Tauri 2 shell, frameless window modes, `window.soul` bridge, embedded server |
| `frontend/dist` | Canonical prebuilt React + Material UI bundle embedded in `granthika-app.exe` |
| `frontend/src` | React UI source reference |
| `backend` | Original Python/FastAPI backend kept as behavioral parity reference |

## Verification

Database verification against live production `SOUL30New1` was strictly **read-only**:

- **GET endpoint parity:** 94 of 101 sampled endpoints returned byte-identical JSON to the Python reference, with the remaining 7 matching row sets and totals (differing only in SQL Server tie order).
- **SQL & transaction parity:** Query logic, status codes, and transaction boundaries verified router by router (`cargo test --manifest-path rust\Cargo.toml -p granthika-server` passes all config unit tests).
- **Detailed evidence:** See [`docs/GRANTHIKA_VERIFICATION.md`](docs/GRANTHIKA_VERIFICATION.md).
