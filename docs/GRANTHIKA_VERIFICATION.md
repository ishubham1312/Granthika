# Granthika verification record

Date: 3 December 2026
Database: `SOUL30New1` on `10.105.160.9,1433`
Policy: **read-only verification against the live database**

This document records how the Rust/Tauri rewrite was checked against the Python
backend and the shipped React UI. It deliberately does not reproduce credentials,
token secrets, password ciphertext, or production data beyond aggregate counts.

## 1. Database safety

- No `INSERT`, `UPDATE`, or `DELETE` was executed against the live database during
  verification.
- Read endpoints were sampled with authenticated GET requests and compared with the
  Python reference.
- Write endpoints were reviewed side by side with the Python routers; none were
  submitted successfully against the live database.
- The UI runtime sweep recorded every network request it generated: only `GET` and
  CORS `OPTIONS` methods appeared.

## 2. API parity

### GET response comparison

- 101 endpoints sampled against both backends.
- 94 responses were exactly identical (body, field names, types, totals).
- 7 responses differed only in the order of rows tied on the SQL `ORDER BY` key.
  Row sets and aggregate totals were identical. SQL Server does not guarantee a
  stable order for tied rows, and the Python backend itself produces different tie
  orders across repeated calls.

A second, broader sweep over parameter variants produced 51 exact matches and 5
ordering-only differences; each was reproduced as nondeterministic in the Python
backend.

### SQL, messages, and transactions

- Every router was checked against `backend/soul_backend/routers/*.py`:
  `auth`, `dashboard`, `members`, `circulation`, `acquisition`, `catalog`,
  `serials`, `circulation_extra`, and `admin`.
- SQL text, `?` parameter order, `TOP`/pagination limits, validation messages,
  HTTP status codes, and success payloads were compared.
- Transaction boundaries match pyodbc `autocommit=False`: a write opens an implicit
  transaction, only an explicit commit persists it, and an open transaction is
  rolled back by closing the connection.
- A static cross-check of SQL strings and user-facing messages found no mismatches
  beyond one false positive caused by Python's `dict.fromkeys`.

## 3. Authentication compatibility

- The Rust implementation reproduces the Python token payload, HMAC-SHA256
  signature, Base64url encoding, and expiry handling.
- The legacy SOUL password encryption path is preserved so existing credentials work
  without resets.
- A valid SuperUser token was accepted by both backends; the same token was used for
  the automated runtime UI checks.
- A real SuperUser credential from the project test workbook was submitted through
  the login form. It authenticated successfully, issued a token, and opened the
  maximized main shell. The credential itself is not recorded in this document.
- An invalid username/password submitted through the login form returned the exact
  Python message `Please verify user name or password.` and kept the login screen.

## 4. Desktop shell behavior

The Tauri shell was driven through the Chrome DevTools Protocol
(`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222`) and real Win32
mouse input.

| Check | Result |
| --- | --- |
| Initial window | 380 × 580 login geometry, frameless, full-bleed webview with no OS frame, title `Login Form` after login mode |
| Main mode | Sized to 1200 × 760 and maximized, matching the Electron handler |
| Maximize state | Maximize button changes to Restore; restore returns to 1200 × 760 |
| Titlebar drag | Real mouse drag moved the restored window exactly 100 × 40 px |
| Titlebar controls | Theme, minimize, maximize/restore, and close visible and functional |
| Theme toggle | Light/dark backgrounds switch; logo swaps between `Light.png` and `dark.png` |
| Interactive login | Real SOUL credential accepted through the form; token issued; main shell opened maximized |
| Minimize | Actual Win32 window reported iconic; restored and responsive |
| Logout | Confirmation dialog, token cleared, window returns to 380 × 580 login screen |
| Close button | Process exits and port 8756 is released |
| Exit dialog | Title/buttons present; exit action terminated the process and released the port |

### Read-only UI network sweeps

| Sweep | Requests |
| --- | --- |
| Main sidebar modules | 6 `GET` + 3 `OPTIONS`, no writes |
| Every module tab/sub-tab | 32 `GET` + 7 `OPTIONS` across 20 endpoints, no writes |
| Every Administration section and sub-tab | 51 `GET` + 41 `OPTIONS`, no writes |
| Installed production build, full sweep | 188 `GET` + 89 `OPTIONS` across 73 API endpoints, no writes |

The Administration sweep covered User Settings, System Settings, Acquisition Master,
Catalogue Master, Circulation Master, Serials Master, General Master, and Check for
Updates. All module screens rendered against live data.

## 5. Branding and UI fidelity

- The shipped `frontend/dist` bundle is the canonical UI; it was not rebuilt.
- Only application-level strings were changed: login brand, titlebar, boot screen,
  sidebar label, help title, copyright, exit wording, page title, and window titles.
- In-app SOUL form labels, report names, and messages were intentionally left intact.
- Two theme-aware logo rules were appended to the compiled CSS so the Granthika mark
  replaces the old application image without touching component layout.
- The executable icon and version resource were extracted and checked after the GNU
  link: icon present, `ProductName=Granthika`, `FileVersion=1.0.0`.

## 6. Build and packaging

- Host toolchain: Rust 1.100.1, `x86_64-pc-windows-gnu`, WinLibs POSIX UCRT.
- Tauri 2 / WebView2 builds and links successfully.
- The GNU linker prints
  `.rsrc merge failure: multiple non-default manifests`; the resulting executable
  launches normally, carries the Granthika icon, and has correct version metadata.
- Release profile: `opt-level = 2`, thin LTO, stripped symbols.
- Packaging is performed with Tauri CLI 2.13.0 and NSIS 3.13 in current-user mode.

### Dark mode login window frame fix (3 December 2026)

- Tauri renders an undecorated WebView2 window with a native shadow on Windows, which
  paints a 1px white border around the full-bleed webview; the DWM window border color
  attribute was not sufficient to recolor it.
- The Webview window builder now disables the native shadow (`shadow(false)`) and sets the
  initial window background (`background_color`) to `#111725`, the same background the
  legacy Electron window used.
- A pre-paint bootstrap was added to the shipped `frontend/dist/index.html` that applies the
  persisted `soul.colorMode` from `localStorage` (falling back to
  `prefers-color-scheme`) before the first React render, and removes the temporary
  background once the app applies its own theme.
- Verified on the rebuilt release and the reinstalled NSIS build: the 380 x 580 login
  window matches the webview client rect exactly (no OS frame), the dark theme renders with
  no white frame, and startup frames start with the saved dark background.

### Produced artifacts

| Artifact | Details |
| --- | --- |
| `rust\target\release\granthika-app.exe` | 19,081,728 bytes, SHA-256 `1082E7632FC1F4DE303A7DBF8D1778A1A37F9E1DCAE75E33DF6C0C5609D505AD`, embedded UI, `ProductName=Granthika`, `FileVersion=1.0.0` |
| `rust\target\release\bundle\nsis\Granthika_1.0.0_x64-setup.exe` | 6,184,139 bytes (5.90 MiB), SHA-256 `563C1D7F8293C84F5AA5DCC3A657E2AF0BD9AE352B0A5687E6C5C7AA49EF6B8F`, not digitally signed |

### Installer verification

- Silent current-user install (`/S`) exited with code 0.
- Files were installed to `%LOCALAPPDATA%\Granthika`; the Start Menu shortcut
  `Granthika.lnk` targets `granthika-app.exe` and uses the application icon.
- The installed executable carried `ProductName=Granthika`, `FileVersion=1.0.0`,
  `CompanyName=Granthika`, and the Granthika copyright.
- The installed production build started maximized with the `Granthika` title, loaded
  its embedded `frontend/dist` assets, showed the correct theme-aware logo, and
  returned HTTP 200 from `/api/health` against `SOUL30New1`.
- The full read-only sweep was rerun against this installed build: 188 `GET` requests
  and 89 CORS preflights across 73 API endpoints, with zero write requests.
- The close button terminated the process and released port 8756.
- Silent uninstall removed the installation directory and the Start Menu shortcut.
  The WebView2 profile directory `%LOCALAPPDATA%\in.granthika.desktop` remains, which
  is expected browser user data.

### Runtime footprint

Measured on the development machine with the production build signed in:

| Metric | Result |
| --- | --- |
| Cold start to healthy API | 0.82 s |
| `granthika-app.exe` private memory | 6.9 MB |
| WebView2 processes (6) private memory | 174.8 MB |
| Total private memory | 181.7 MB |
| Total working set (shared pages included) | ~390 MB |

These are single-run observations, not a benchmark; WebView2 memory varies with the
screen, theme, and data displayed.

## 7. Residual risks and limitations

1. **The React source is not rebuildable.** An earlier formatter pass corrupted
   comments/statements in `frontend/src/theme.js`, `styles.css`, and other files.
   The canonical UI is the prebuilt `frontend/dist`, patched by
   `frontend/scripts/patch_dist_branding.py`. Repairing the source remains a
   separate task.
2. **Write endpoints were not executed against production data.** They were compared
   line by line with the Python implementation, but live write verification would
   violate the read-only policy.
3. **One real account was used for interactive login testing.** A SuperUser
   credential authenticated through the form; other group/role accounts share the same
   authentication path but were not individually re-tested.
4. **Port reuse is health-based.** The embedded server reuses an existing service on
   port 8756 only when `/api/health` returns HTTP 200. If an unrelated service
   returns the same health shape, it could be reused; running the app alone avoids
   this.
5. **The installer is unsigned.** Windows SmartScreen may warn on first run.
6. **The UI loads Google Fonts over the network.** Offline machines fall back to
   system fonts; layout remains usable.
