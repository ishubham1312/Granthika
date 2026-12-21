# Granthika

Granthika is a native Windows rewrite of the SOUL 3.0 library client. It keeps the
existing React/Material UI and the live `SOUL30New1` SQL Server database, but replaces
Electron and Python with a single Tauri 2 / WebView2 application and an embedded Rust
API server.

- **UI:** the prebuilt React + Material UI bundle in `frontend/dist` (pixel-identical,
  app-level branding updated to Granthika)
- **Desktop shell:** Tauri 2 + Microsoft Edge WebView2 (`rust/granthika-app`)
- **API server:** Rust + axum, embedded in the desktop process (`rust/server`)
- **Database:** SQL Server through `tiberius`, using the same instance, database,
  SQL login, and SOUL registry settings as the installed client
- **Authentication:** the existing SOUL token format and password encryption are
  preserved, so current SOUL usernames and passwords keep working

The result is one executable with no Python, no Node.js, and no bundled Chromium.
It uses the WebView2 runtime already present on Windows and a native multi-threaded
Rust server, which keeps startup fast. The tradeoff is higher memory use than the
legacy WPF client: WebView2 hosts a Chromium runtime in separate processes. Measured
figures are in the [SOUL comparison](docs/GRANTHIKA_VS_SOUL_3.0.md).

## Requirements

- Windows 10/11 x64 with the Microsoft Edge WebView2 runtime
- Network access to the SQL Server instance used by SOUL
- To build: Rust (GNU or MSVC Windows target) and Tauri CLI 2.x
- Node.js is only needed if you intentionally rebuild the React bundle

## Configuration

At startup the server reads `HKCU\Software\VB and VBA Program Settings\SOUL`, then
applies the same environment overrides the Python backend accepted:

| Variable | Purpose |
| --- | --- |
| `SOUL_DB_SERVER` | SQL Server host/instance, for example `10.105.160.9,1433` |
| `SOUL_DB_NAME` | Database name, default `SOUL30New1` |
| `SOUL_DB_USER` | SQL login |
| `SOUL_DB_PASSWORD` | SQL password |
| `SOUL_DB_DRIVER` | ODBC driver name (kept for compatibility) |
| `SOUL_DB_DSN` | Optional DSN |
| `SOUL_CLONE_SECRET` | Token signing secret; default `soul3-clone-local` |
| `SOUL_BACKEND_PORT` | Local API port, default `8756` |

`GRANTHIKA_DEV_TOKEN` is a development-only hook that injects a session token at
startup for read-only UI testing. Do not set it in production.

## Run

From the repository root:

```powershell
cargo run --manifest-path rust\Cargo.toml -p granthika-app
```

The app starts its own API on `127.0.0.1:8756`. If a healthy Granthika/SOUL API is
already listening there, it is reused; otherwise an ephemeral loopback port is
selected.

## Build

```powershell
cargo build --manifest-path rust\Cargo.toml --release -p granthika-app
```

The executable is written to `rust\target\release\granthika-app.exe`.

## Package for Windows

Install the Tauri CLI once (or use `npx`):

```powershell
npm install --global @tauri-apps/cli@2
```

Then, from the desktop package directory:

```powershell
cd rust\granthika-app
tauri build
```

Alternatively:

```powershell
cd rust\granthika-app
npx @tauri-apps/cli@2 build
```

The NSIS installer is written to
`rust\target\release\bundle\nsis\Granthika_1.0.0_x64-setup.exe`. It installs per user
to `%LOCALAPPDATA%\Granthika` and adds a Start Menu shortcut. The desktop package
embeds `frontend/dist` at compile time, so rebuild after changing the UI. The produced
installer is unsigned, so Windows SmartScreen may warn on first run.

## Layout

| Path | Purpose |
| --- | --- |
| `rust/server` | axum API, tiberius connection pool, Python-compatible JSON, auth, routers |
| `rust/granthika-app` | Tauri shell, window modes, `window.soul` bridge, embedded server |
| `frontend/dist` | canonical prebuilt UI used by the desktop app |
| `frontend/src` | React source retained for reference; see the caveat below |
| `frontend/electron` | original Electron shell, kept as behavioral reference |
| `backend` | original Python/FastAPI backend, kept as behavioral reference |
| `frontend/scripts/patch_dist_branding.py` | repeatable app-branding patch for the prebuilt UI |

The Tauri shell reproduces the Electron window contract: a 380 × 580 fixed login
window, a 1200 × 760 main window that is then maximized, frameless custom titlebar,
theme/minimize/maximize/close controls, manual titlebar dragging, and the
`window.soul` preload API.

## Verification

Database work during verification was **read-only**: no insert, update, or delete was
executed against the live database. Read endpoints were compared with the Python
backend and the UI was exercised only through navigation, search, and rendering.

- GET parity: 94 of 101 sampled endpoints returned byte-identical JSON; the remaining
  7 differ only in SQL Server tie order, with identical row sets and totals. A broader
  variant sweep produced the same conclusion.
- SQL text, validation messages, status codes, and transaction boundaries were checked
  router by router against the Python reference.
- Write handlers were reviewed by code inspection only; no successful write was sent
  to the live database.
- Runtime UI checks covered a real-credential login through the form, logout, the
  authentication error path, theme and logo switching, titlebar dragging,
  minimize/restore, maximize/restore, close, and the exit dialog.
- A full UI navigation sweep recorded only `GET` and CORS `OPTIONS` requests — zero
  `POST`, `PUT`, `PATCH`, or `DELETE`.

Detailed evidence and residual risks are in
[`docs/GRANTHIKA_VERIFICATION.md`](docs/GRANTHIKA_VERIFICATION.md).

## Comparison with SOUL 3.0.4

A measured comparison against the installed SOUL 3.0.4 client is in
[`docs/GRANTHIKA_VS_SOUL_3.0.md`](docs/GRANTHIKA_VS_SOUL_3.0.md), with DOCX and PDF
versions alongside. It covers launch and login benchmarks, memory, install footprint,
reliability, and the security defect fixed in the login path — including the issues
Granthika does **not** claim to fix.

## Known caveats

- **The prebuilt `frontend/dist` is canonical.** The React source tree was damaged by
  an earlier formatter pass (collapsed comments and statements in `theme.js`,
  `styles.css`, and other files), so `npm run build` does not currently succeed.
  App-level branding is applied surgically to the prebuilt bundle with
  `frontend/scripts/patch_dist_branding.py`. Repairing the source is a separate task.
- In-app SOUL form labels, report names, and messages are intentionally left unchanged;
  only application-level names, logos, window titles, and copyright lines were renamed.
- The GNU Windows toolchain emits a harmless
  `.rsrc merge failure: multiple non-default manifests` linker warning. The produced
  executable runs, and its icon and version resource were verified.
- The installer is not code-signed, so Windows SmartScreen may warn on first launch.
- The UI requests Google Fonts; offline machines fall back to the bundled/system fonts.
- `GRANTHIKA_DEV_TOKEN` bypasses the login form for testing. Never enable it in a
  distributed build.
