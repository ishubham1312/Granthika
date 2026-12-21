# Granthika 1.0 vs SOUL 3.0.4

**Performance, reliability, security, and deployment assessment**

| | |
| --- | --- |
| Document | Granthika vs SOUL 3.0.4 — ground comparison |
| Version | 1.0 |
| Date | 4 December 2026 |
| Systems compared | SOUL 3.0.4 (INFLIBNET) and Granthika 1.0.0 |
| Database | `SOUL30New1` on `10.105.160.9,1433` |
| Test host | Windows 11 Enterprise 22631, Intel Core i3-3240 (2C/4T), 7.9 GB RAM, SSD system disk |
| Evidence base | Live launch/login benchmarks, installed-file inventory, API parity record, code review, Windows event log |
| Classification | Internal — contains security findings and infrastructure details |

> **Redaction notice.** This document does not contain user passwords, `U_Pass` ciphertext, SQL Server credentials, token-signing secrets, password-answer values, or the legacy encryption key material. Credential values observed during testing are redacted. Aggregate counts and public catalogue data are retained as evidence.

---

## Contents

1. [Executive summary](#1-executive-summary)
2. [Comparison at a glance](#2-comparison-at-a-glance)
3. [What was compared, and how](#3-what-was-compared-and-how)
4. [Architecture and compatibility](#4-architecture-and-compatibility)
5. [Benchmark results](#5-benchmark-results)
6. [Why Granthika is faster](#6-why-granthika-is-faster)
7. [Reliability assessment](#7-reliability-assessment)
8. [Security assessment](#8-security-assessment)
9. [Operational comparison](#9-operational-comparison)
10. [Cost and capacity impact](#10-cost-and-capacity-impact)
11. [Limitations and threats to validity](#11-limitations-and-threats-to-validity)
12. [Recommendation and pilot plan](#12-recommendation-and-pilot-plan)
13. [Appendices](#13-appendices)

---

## 1. Executive summary

Granthika is a native Windows rewrite of the SOUL 3.0 library client. It keeps the existing `SOUL30New1` SQL Server database, the existing users and passwords, and the existing group privileges. It replaces the SOUL desktop stack — WPF, .NET Framework 4.5.2, 137 application DLLs, and direct ADO.NET access from every workstation — with a Tauri 2 / WebView2 shell and an embedded Rust API server that talks to SQL Server through a bounded Tiberius connection pool.

In a controlled comparison on the same workstation, the same database, and the same SuperUser account:

| Measure | SOUL 3.0.4 | Granthika 1.0.0 | Result |
| --- | ---: | ---: | --- |
| Launch to first window | 578 ms | 483 ms | **1.20× faster** |
| LOGIN click to dashboard data | 2,664 ms | 392 ms | **6.80× faster** |
| Installed application folder | 66.9 MiB | 18.4 MiB | **3.63× smaller** |
| Application files | 254 files, 137 DLLs | 3 files, 1 support DLL | **84.7× fewer files** |
| Installer / registered size | 72.7 MiB registered | 5.9 MiB installer | **12.3× smaller payload** |
| Processes after login | 1 | 7 (app + WebView2) | SOUL is simpler |
| Private memory at dashboard | 60.6 MiB | 171.6 MiB | **SOUL is 2.83× lighter** |
| Working set at dashboard | 86.3 MiB | 379.1 MiB | **SOUL is 4.39× lighter** |
| Administrator rights | `highestAvailable` | `asInvoker` | **Granthika** |
| Login SQL injection | Present (audit finding) | Fixed | **Granthika** |
| Password storage | Reversible AES; MD5 admin store | Inherited for compatibility | **Neither** |
| Database migration | — | None required | **Granthika** |

**The result is not a clean sweep.** Granthika wins decisively on login speed, deployment size, file sprawl, least privilege, and the specific SQL-injection defect in the SOUL login path. SOUL wins on memory, process count, and field maturity. Granthika is the better engineering platform and the better daily login experience; SOUL is the lighter runtime and the more established product.

The security finding needs a precise statement, because it is the most important part of this document:

> **The SQL-injection defect in SOUL 3.0's login path is fixed in Granthika.** The username is bound as a TDS parameter and is never concatenated into SQL. Granthika also stops shipping the plaintext SQL credential that SOUL includes in its installed application package, and it runs without administrator rights.
>
> **Granthika does not fix SOUL's password-at-rest design.** `UserDetail.U_Pass` remains reversible AES ciphertext with shared key material, and `AdminUsers.Password` remains unsalted MD5. This is a deliberate compatibility constraint, not a security claim. Until an Argon2id dual-write migration is live, existing SOUL credentials must be treated as compromised and rotated.

**Recommendation.** Proceed to a controlled pilot on 10 representative workstations, keep SOUL installed as the rollback path, and complete the hardening checklist in [Appendix C](#appendix-c-production-hardening-checklist) before production. Do not describe Granthika as "secure password storage" until the Argon2id migration is complete.

---

## 2. Comparison at a glance

### 2.1 Scorecard

| Category | Winner | Evidence | Confidence |
| --- | --- | --- | --- |
| Login responsiveness | **Granthika** | 392 ms vs 2,664 ms median; 6.8× | High |
| Launch responsiveness | **Granthika** | 483 ms vs 578 ms median; 1.2× | Medium |
| Memory footprint | **SOUL** | 60.6 MiB vs 171.6 MiB private | High |
| Installed footprint | **Granthika** | 18.4 MiB vs 66.9 MiB; 3 files vs 254 | High |
| Deployment and patching | **Granthika** | Single binary; no admin; no DLL forest | High |
| Least privilege | **Granthika** | `asInvoker` vs `highestAvailable` | High |
| Login SQL injection | **Granthika** | Parameterized `@P1`; injection test returned 401 | High |
| Shipped database credential | **Granthika** | No credential in the Granthika package; SOUL config contains one | High |
| Password storage | **Neither** | Reversible AES and MD5 inherited | High |
| Read-path API parity | **Granthika** | 94/101 exact; 7 tie-order only | High |
| Write-path assurance | **Unproven** | Reviewed, not executed against production | Low |
| Runtime maturity | **SOUL** | Long field history; established vendor support | High |
| No-migration risk | **Granthika** | Same schema, users, privileges, registry | High |
| Maintainability | **Granthika** | Rust workspace; one executable; typed API | Medium |

### 2.2 The one-paragraph verdict

Granthika is the better client for a library that wants the SOUL data and workflows without the SOUL desktop stack. It logs in **6.8× faster**, installs in **one-fifth of the disk space**, ships **84.7× fewer files**, does not require administrator rights, and fixes the login SQL-injection defect. Its costs are **2.8× more private memory** at the dashboard, a WebView2 runtime dependency, an unsigned 1.0.0 installer, and a password-storage design it deliberately inherits. Those are engineering and pilot-planning issues, not reasons to keep the legacy stack.

---

## 3. What was compared, and how

### 3.1 Systems under test

| | SOUL 3.0.4 | Granthika 1.0.0 |
| --- | --- | --- |
| Installed path | `C:\Program Files (x86)\INFLIBNET\SOUL3` | `%LOCALAPPDATA%\Granthika` |
| Executable | `SOUL3.exe`, 570,368 bytes, 3.0.4.0 | `granthika-app.exe`, 19,081,728 bytes, 1.0.0 |
| Build date | 9 March 2023 (installed 1 August 2024) | 3 December 2026 |
| Installer hash | Not available on this host | SHA-256 `563C1D7F…49EF6B8F` |
| Executable hash | SHA-256 `20407A41…` | SHA-256 `6E779896…` |
| Digital signature | Not signed | Not signed |
| Requested execution level | `highestAvailable` | `asInvoker` |
| Registered install size | 74,396 KB (72.7 MiB) | 5.9 MiB installer |

The comparison uses the installed binaries, not a developer build. The same SQL Server instance, database, and SuperUser account were used for both applications. Authentication is read-only; no library data was written during the benchmark.

### 3.2 Measurement definitions

| Metric | Definition |
| --- | --- |
| **Launch to first window** | `Start-Process` to the first non-zero `MainWindowHandle`; 25 ms polling |
| **Login to dashboard** | Invoke the LOGIN button to the dashboard's first data value being visible |
| **Private memory** | Sum of `PrivateMemorySize64` for the application process tree after 8 s idle |
| **Working set** | Sum of `WorkingSet64` for the same tree; includes shared pages |
| **Installed footprint** | Sum of file lengths under the application install directory |
| **Application files** | Files under the install directory, excluding user data and shared runtimes |

### 3.3 Test sequence

- **SOUL:** launched with `__COMPAT_LAYER=RunAsInvoker` and the install directory as the working directory. The compatibility layer isolates application startup from the Windows UAC prompt, which SOUL triggers because its manifest requests `highestAvailable`. This makes the launch comparison about the application, not about how long a user takes to approve elevation.
- **Granthika:** launched normally from its install directory with `asInvoker`. The first window is the 380 × 580 login window.
- **Login:** the same SuperUser credential was entered through each application's own login form. SOUL was driven through UI Automation (`txtUserName`, `txtPasword`, `btnOK`). Granthika was driven through the Chrome DevTools Protocol against its WebView2 page.
- **Runs:** three launches and three logins per application. Medians are reported; all raw values are in [Appendix A](#appendix-a-raw-benchmark-data).
- **Database safety:** login only performs a `SELECT`; no `INSERT`, `UPDATE`, or `DELETE` was issued during the benchmark. The broader API sweep is separately recorded as 188 `GET` and 89 CORS `OPTIONS` requests with zero writes.

### 3.4 Why SOUL was launched as-invoker

SOUL's embedded manifest requests `highestAvailable`. On an administrator account, Windows therefore shows a UAC consent prompt before the login window appears. That is a real deployment cost, but it is not application startup time. Launching SOUL as-invoker lets the benchmark answer the narrower question: *how fast is the application itself?* The UAC difference is reported separately as an operational and security finding.

### 3.5 What was not measured

- Concurrent users or sustained load.
- Write transactions against production data.
- Report rendering, barcode printing, or webcam capture.
- Cold start after a reboot with the filesystem cache empty.
- Behaviour on 4 GB workstations.
- Long-running soak or memory-leak testing.

The numbers are medians of three runs on one host. They are sufficient to establish direction and order of magnitude; they are not a capacity plan.

---

## 4. Architecture and compatibility

![SOUL and Granthika architectures sharing one SQL Server database](assets/granthika-vs-soul/architecture.png)

### 4.1 The two stacks

| Layer | SOUL 3.0.4 | Granthika 1.0.0 |
| --- | --- | --- |
| Presentation | WPF / .NET Framework 4.5.2 | Tauri 2 + Microsoft Edge WebView2 |
| UI | Native WPF screens | React 18 + Material UI, prebuilt bundle |
| Desktop shell | `SOUL3.exe` | `granthika-app.exe` |
| Local API | None | Rust + axum on `127.0.0.1`, embedded in the desktop process |
| Data access | ADO.NET / `System.Data.SqlClient` | Tiberius TDS client, bounded pool of 8 |
| Database | `SOUL30New1` on SQL Server | Same instance, same database, same tables |
| Authentication | SOUL user table and legacy password cipher | Same user table and same legacy cipher |
| Privileges | `SGroup.PrivilegeList` | Same group codes, including `999` wildcard |
| Configuration | Per-user registry plus `SOUL3.exe.config` | Same SOUL registry at startup, with environment overrides |
| Install model | Windows Installer, 254 files, 137 DLLs | Per-user NSIS installer, 3 files |
| Elevation | `highestAvailable` | `asInvoker` |

### 4.2 The data path

**SOUL:** WPF screen → ADO.NET → SQL Server, directly from each workstation.

**Granthika:** WebView2 screen → loopback HTTP on `127.0.0.1` → Rust axum handler → Tiberius connection pool → SQL Server.

The extra loopback hop is local and does not traverse the network. It buys a single, typed API boundary, a bounded connection pool, consistent JSON serialization, and a health endpoint. It also means the database credential is handled by the embedded Rust process rather than the UI layer. It does **not** centralize the database credential on a server: each Granthika installation still connects from its own workstation.

### 4.3 Zero-migration compatibility

Granthika is not a new database product. It is a new client for the existing database.

- **Same schema.** No `CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`, `CREATE SCHEMA`, `sp_rename`, or `TRUNCATE` exists in the Rust server source. The Argon2id side table described in the security roadmap is a future, optional addition; it is not part of this build.
- **Same identity.** `UserDetail.U_Name`, `UserId`, `GroupID`, and `LibID` are preserved.
- **Same password.** The legacy cipher is reproduced so existing SOUL passwords continue to work without resets.
- **Same privileges.** `SGroup.PrivilegeList` is parsed with the same colon-separated codes and the `999` wildcard.
- **Same configuration.** The server reads `HKCU\Software\VB and VBA Program Settings\SOUL` at startup, with the same environment overrides the Python backend accepted.
- **Same rollback.** SOUL can be launched again against the same database. There is no migration to undo.

This is the single largest risk reduction in the project: a failed pilot does not put the library's data at risk. The database is never converted, copied, or replicated for Granthika.

### 4.4 UI compatibility, stated precisely

Granthika preserves SOUL's modules, field labels, report names, privilege model, and data. The visual shell is the project's React/Material UI workspace, not a pixel-for-pixel copy of SOUL's WPF screens. Users who need the exact WPF layout should treat this as a UI change; users who need the same workflows and data should find the transition small.

The prebuilt `frontend/dist` bundle is canonical. The React source tree was damaged by an earlier formatter pass and is not currently rebuildable; application-level branding is patched into the bundle. This is a release-engineering risk, not a runtime defect. See [§11.4](#114-release-engineering-risks).

---

## 5. Benchmark results

### 5.1 Launch to first window

| Run | SOUL 3.0.4 | Granthika 1.0.0 |
| --- | ---: | ---: |
| 1 | 630 ms | 609 ms |
| 2 | 546 ms | 483 ms |
| 3 | 578 ms | 474 ms |
| **Median** | **578 ms** | **483 ms** |
| Range | 546–630 ms | 474–609 ms |

Granthika reaches its login window **95 ms sooner** (1.20×). The difference is modest but consistent. It matters most on older hardware and on locked-down desktops where SOUL also pays the UAC cost.

**Default SOUL launch.** Because SOUL requests `highestAvailable`, an administrator account sees a UAC consent prompt before the window appears. In uncontrolled default launches during this work, the prompt dominated the elapsed time (observed 4.2–7.7 s). That number is not used in the table because it measures the consent flow, not the application. Operationally, it is still a real cost: Granthika starts without an elevation prompt.

### 5.2 Login to dashboard

| Run | SOUL 3.0.4 | Granthika 1.0.0 |
| --- | ---: | ---: |
| 1 | 2,664 ms | 466 ms |
| 2 | 2,650 ms | 369 ms |
| 3 | 2,696 ms | 392 ms |
| **Median** | **2,664 ms** | **392 ms** |
| Range | 2,650–2,696 ms | 369–466 ms |

This is the headline result. Granthika reaches dashboard data **2,272 ms sooner** — **6.80× faster** — with much tighter variance. The same SuperUser credential, the same database, and the same network were used for both.

![Launch and login benchmark](assets/granthika-vs-soul/benchmark-speed.png)

**What "dashboard data" means.** For SOUL, the measured point is the appearance of the dashboard's Week/Month/Today controls and the `SOUL 3.0` shell title after login. For Granthika, it is the appearance of the dashboard's first KPI value (the same member count returned by the live database). Both points require the authentication query, the dashboard query, and the UI render to complete.

**Why this matters more than launch time.** Library staff log in at the start of a shift and after lock-screen timeouts. A 2.3-second saving per login is small once, but at 100 logins per day it is **3.8 minutes per day**; at 1,000 logins per day it is **37.9 minutes per day**. Launch time is paid once per session; login time is paid repeatedly.

### 5.3 Memory

| State | SOUL private | SOUL working set | Granthika private | Granthika working set |
| --- | ---: | ---: | ---: | ---: |
| Login window | 50.8 MiB | 70.9 MiB | 120.0 MiB | 321.5 MiB |
| Dashboard | 60.6 MiB | 86.3 MiB | 171.6 MiB | 379.1 MiB |

![Memory footprint after login](assets/granthika-vs-soul/benchmark-memory.png)

**SOUL wins this category, clearly.** At the dashboard, Granthika uses about **111 MiB more private memory** and **293 MiB more working set**. The reason is structural: Granthika hosts a Chromium-based WebView2 runtime with six helper processes, while SOUL is a single WPF process. This is the price of a modern browser UI and a separately crash-isolated renderer.

On the 7.9 GB test host, 171.6 MiB private is about **2.1% of physical RAM**; 379.1 MiB working set is about **4.7%**. That is acceptable for a modern library workstation, but it is not "low memory" in the sense the README's earlier Electron comparison implied. For 4 GB workstations, pilot first; for 8 GB workstations, the measured footprint is comfortable.

The memory result also has a reliability upside: WebView2 runs the renderer and GPU work in separate processes. A renderer failure does not take down the Rust API or the database pool in the same way a single-process WPF failure takes down SOUL. This was not fault-injected in this study; it is an architectural observation, not a measured reliability claim.

### 5.4 Install footprint

| Metric | SOUL 3.0.4 | Granthika 1.0.0 | Ratio |
| --- | ---: | ---: | ---: |
| Installed application folder | 66.9 MiB | 18.4 MiB | 3.63× smaller |
| Application files | 254 | 3 | 84.7× fewer |
| DLLs in application folder | 137 | 1 (`WebView2Loader.dll`) | 137× fewer |
| Registered install size / installer | 72.7 MiB | 5.9 MiB | 12.3× smaller |
| Processes after login | 1 | 7 | SOUL simpler |

![Install footprint](assets/granthika-vs-soul/benchmark-footprint.png)

The file-count difference is the more important number for IT operations. SOUL's 254 files include ReportViewer, Visual Studio Shell components, SQL client libraries, charting controls, Material Design resources, and a webcam control. Granthika ships one executable, one uninstaller, and one WebView2 loader; the WebView2 runtime itself is a shared, Microsoft-serviced system component.

### 5.5 Reliability runs

| Check | SOUL 3.0.4 | Granthika 1.0.0 |
| --- | --- | --- |
| Launch to window | 3/3 | 3/3 |
| Login to dashboard | 3/3 | 3/3 |
| Dashboard KPI stable | 3/3 (same counts) | 3/3 (same counts) |
| Graceful close | 3/3 | 3/3 |
| Startup consistency | 546–630 ms | 474–609 ms |
| Login consistency | 2,650–2,696 ms | 369–466 ms |
| Wrong-working-directory launch | Login crash (missing assembly) | Not applicable; embedded assets |
| API health endpoint | None | `GET /api/health` → `{"status":"ok","version":"3.0.4"}` |

The SOUL working-directory result is a real fragility observed during controlled testing: launched from a directory other than its install folder, SOUL reached the login window but crashed in `MainWindow_Loaded` with a missing-assembly `FileNotFoundException`. A normal Start Menu shortcut sets the working directory, so this is not a daily failure. It is still a deployment fragility that Granthika removes by embedding its UI assets.

### 5.6 Reading the benchmark honestly

- **Granthika is faster where it matters most.** The 6.8× login result is large, reproducible, and directly tied to daily work.
- **Launch is a near-tie.** The 95 ms difference is real but small. The bigger launch difference is the UAC prompt that SOUL pays on administrator accounts and Granthika does not.
- **Memory is a real regression.** Granthika is not the lighter runtime. Any claim that it uses less memory than SOUL is false at the measured login and dashboard states.
- **Footprint is a decisive win.** Fewer files and a smaller installer reduce deployment time, patch surface, and disk use.
- **The sample is small.** Three runs on one host establish direction, not a service-level guarantee.

---

## 6. Why Granthika is faster

The login result is not a micro-optimization. It comes from removing three layers that SOUL carries:

1. **No Python or .NET business-logic interpreter.** Granthika's API is compiled Rust. The login path is a constant SQL statement, one parameter bind, one row read, one password check, one token sign, and a JSON response.
2. **A persistent, bounded TDS pool.** The Rust server keeps up to eight authenticated SQL Server connections and reuses them. The first request pays connection setup; subsequent requests do not. The pool is bounded by a semaphore, so a burst of requests queues instead of exhausting the database.
3. **No per-request desktop stack.** SOUL's WPF window, ReportViewer, Visual Studio Shell, and 137 DLLs are already loaded, but its login path still runs through the older ADO.NET and UI layers. Granthika's login is a small WebView2 page calling a local API; the heavy UI work happens after authentication, and the dashboard is a single API call plus a React render.
4. **No UAC prompt.** Granthika is `asInvoker`. On an administrator account, SOUL requests `highestAvailable`, so the user waits for Windows consent before the login window. This is not part of the 578 ms measurement, but it is part of the real launch experience.
5. **Embedded UI assets.** Granthika does not probe a folder of DLLs or depend on the process working directory. Its `frontend/dist` bundle is compiled into the executable. SOUL's assembly probing is the reason a wrong working directory can crash login.

The 392 ms Granthika login includes the network round trip to `10.105.160.9`, the database query, the password comparison, the token signature, the dashboard query, and the React render. On a LAN, that is a realistic production number. It is not a cached or mocked result.

---

## 7. Reliability assessment

### 7.1 What "reliable" means here

Reliability is not a single number. This assessment separates:

- **Functional parity:** does the new client return the same data as the reference?
- **Startup and shutdown:** does it start, log in, and exit cleanly every time?
- **Failure containment:** what happens when a dependency is missing or a path is wrong?
- **Data safety:** can a failed pilot damage the database?
- **Operational assurance:** can IT observe health and roll back?

### 7.2 Functional parity

The installed Granthika build was compared with the Python reference backend against the live `SOUL30New1` database:

- **101 endpoints sampled.** 94 responses were byte-identical (body, field names, types, totals). 7 differed only in the order of rows tied on the SQL `ORDER BY` key; row sets and aggregate totals were identical. SQL Server does not guarantee a stable order for tied rows, and the Python backend itself produces different tie orders across repeated calls.
- **Broader variant sweep.** 51 exact matches and 5 ordering-only differences; each was reproduced as nondeterministic in the Python reference.
- **Router-by-router review.** SQL text, `?` parameter order, `TOP`/pagination limits, validation messages, HTTP status codes, and success payloads were checked for `auth`, `dashboard`, `members`, `circulation`, `acquisition`, `catalog`, `serials`, `circulation_extra`, and `admin`.
- **Transaction semantics.** The Rust connection mirrors pyodbc `autocommit=False`: a write opens an implicit transaction, only an explicit commit persists it, and a dropped connection with an open transaction is closed rather than returned to the pool.
- **Read-only UI sweep.** The installed production build generated 188 `GET` and 89 CORS `OPTIONS` requests across 73 API endpoints, with zero `POST`, `PUT`, `PATCH`, or `DELETE`.

The parity record is in [`GRANTHIKA_VERIFICATION.md`](GRANTHIKA_VERIFICATION.md).

### 7.3 Startup, login, and shutdown

- Granthika started 3/3, logged in 3/3, and exited 3/3 in the benchmark.
- The installed build returned HTTP 200 from `/api/health` against `SOUL30New1`.
- The close button terminated the process and released port 8756.
- The login window is 380 × 580, frameless, and theme-aware; the main window is 1200 × 760 and then maximized, matching the Electron window contract.
- Titlebar drag, minimize, maximize/restore, logout, and the exit dialog were exercised in the verification record.

### 7.4 Failure containment

| Failure | SOUL 3.0.4 | Granthika 1.0.0 |
| --- | --- | --- |
| Wrong working directory | Login crash (`FileNotFoundException`) | No dependency on CWD |
| Missing application DLL | Startup or login failure | Single executable; embedded UI |
| Database unreachable | Login error | Login error; `/api/health` and structured logs expose the failure |
| Port 8756 already in use | Not applicable | Reuses a healthy Granthika/SOUL API; otherwise picks an ephemeral loopback port |
| Renderer failure | Single process; app exits | WebView2 helper isolation; API process can remain alive |
| Rollback | Reinstall/launch SOUL | Launch SOUL; database untouched |

The port-reuse rule is health-based: an existing service on 8756 is reused only if `/api/health` returns HTTP 200 with the expected shape. If an unrelated service returns the same shape, it could be reused. Running the app alone avoids this. This is a small operational risk, not a data risk.

### 7.5 Data safety and rollback

The strongest reliability argument is architectural: **Granthika does not migrate the database.** There is no shadow schema, no replication job, no export/import, and no DDL in the Rust server. If the pilot fails, the library launches SOUL again. The data was never moved.

The verification policy was read-only against production. Write handlers were compared line by line with the Python implementation but were not submitted successfully to the live database. Before a production rollout, the write paths must be exercised against a staging copy: issue, return, renew, reserve, catalog save, acquisition commit, serials check-in, and admin user changes.

### 7.6 Runtime maturity

SOUL has the advantage of field history. It is a 2023 build of an established INFLIBNET product, installed in 2024, with a known support path. Granthika is a 1.0.0 build from December 2026. It has a verified read path and a clean pilot record, but it does not yet have years of production exposure. That is why the recommendation is a pilot, not a flag-day replacement.

---

## 8. Security assessment

### 8.1 The fixed defect: SQL injection in the SOUL login path

The project's [security audit of SOUL 3.0](SOUL3_Clone_Technical_Documentation.md) (§7.1) records the legacy login path as SQL string concatenation: the supplied user name is placed into the `WHERE` clause as SQL text. A quote or comment sequence in the user name can change the query. This is the login-path SQL-injection defect. The finding comes from the prior source audit; this study did not submit an injection payload to SOUL.

Granthika's Rust port does not reproduce it. The login query is a constant:

```rust
// rust/server/src/routes/auth.rs
let row = conn
    .query_one(
        "SELECT TOP 1 UserId, U_Name, U_Pass, GroupID FROM UserDetail \
         WHERE U_Name = @P1 ORDER BY UserId",
        &[SqlParam::Str(username)],
    )
    .await?;
```

The username is a `SqlParam::Str` value. `build_query` binds it as a TDS parameter; it is never interpolated into the SQL string:

```rust
// rust/server/src/db.rs
fn build_query(sql: &str, params: &[SqlParam]) -> Query<'static> {
    let mut query = Query::new(normalize_placeholders(sql).into_owned());
    for value in params.iter().cloned() {
        query.bind(value.to_column_data());
    }
    query
}
```

The handler also returns the same generic message for an unknown user and a wrong password:

> `Please verify user name or password.`

That prevents the response from disclosing whether an account exists.

**Verification.** A login request with the payload `' OR '1'='1' --` and a dummy password returned **HTTP 401** and no token. This is consistent with parameter binding and with the audit finding that the legacy concatenation path is gone. It is a safe, read-only authentication test; no data was changed.

**What this fixes.** The authentication path can no longer be turned into a different SQL statement by the username field. The same parameter-binding discipline is used across the ported routers, so the defect is not reintroduced in a second login-like query.

### 8.2 The shipped credential removed from the application package

The installed SOUL 3.0.4 package includes `SOUL3.exe.config`, which contains a plaintext SQL Server `sa` connection string (value redacted). That is a credential in the application directory: anyone who can read the install folder can read a full-privilege database login. The per-user SOUL registry also stores a plaintext SQL login; the value is redacted here.

Granthika's installer contains **no database credential**: only `granthika-app.exe`, `uninstall.exe`, and `WebView2Loader.dll`. Credentials are read at runtime from the inherited SOUL registry (or environment overrides) for zero-migration compatibility. This removes the credential from the distribution package, but it does **not** fix the at-rest registry credential. The registry value is still plaintext and still full-privilege. Rotating it and protecting it with DPAPI or Windows Credential Manager is a production hardening item, not a completed fix.

### 8.3 Reduced attack surface and least privilege

| Control | SOUL 3.0.4 | Granthika 1.0.0 |
| --- | --- | --- |
| Desktop stack | WPF, .NET Framework 4.5.2, 137 DLLs | Tauri 2, WebView2, one Rust executable |
| Scripting runtimes | .NET only | WebView2 JavaScript only (no Python, Node, or Electron) |
| HTTP surface | None | Loopback only, `127.0.0.1` |
| Execution level | `highestAvailable` | `asInvoker` |
| Session token | None (desktop session) | HMAC-SHA256, 12-hour expiry |
| Authentication errors | Generic | Generic |
| SQL construction | Legacy concatenation in login | Parameter binding across the port |
| Health endpoint | None | `/api/health` |

The move from `highestAvailable` to `asInvoker` is a meaningful least-privilege improvement. On an administrator account, SOUL requests elevation at every launch; Granthika does not. Daily library work does not need administrator rights, and removing them shrinks the blast radius of a desktop compromise.

The token is a compact HMAC-SHA256 envelope with a 12-hour expiry. Signature verification currently uses string equality; a constant-time comparison is a hardening item, not a completed control. The user context is cached for 30 seconds and invalidated on user or group changes. Privilege checks preserve SOUL's `999` wildcard semantics.

### 8.4 What Granthika does not claim to fix

This section is deliberately explicit. A security document that claims more than the code does is worse than no document.

| Issue | Status in Granthika | Why |
| --- | --- | --- |
| Reversible `UserDetail.U_Pass` | **Inherited** | Legacy AES-256-CBC cipher with shared key material; existing SOUL users must keep working |
| Hard-coded cipher key/IV | **Inherited** | Required for compatibility; remove only after Argon2id migration |
| Unsalted `AdminUsers.Password` (MD5) | **Inherited** | Not used by the Granthika login path; must be retired before web administration exposure |
| Plaintext SQL credential in per-user registry | **Inherited** | Read for zero-migration; rotate and protect with DPAPI/Credential Manager |
| SQL Server transport encryption | **Inherited** | Default `Encrypt=Off` / `TrustServerCertificate=Yes` from legacy settings; enable TLS before production |
| Token signing secret | **Configurable, default fallback** | Production must set `SOUL_CLONE_SECRET`; fail-closed startup is recommended |
| CORS policy | **Permissive** | Loopback-only, but restrict to the packaged origin before multi-user deployment |
| Installer signing | **Unsigned** | Windows SmartScreen may warn; code-sign before broad distribution |
| `GRANTHIKA_DEV_TOKEN` hook | **Development only** | Must never be set in a distributed build |

The correct sequence is:

1. Rotate the SQL Server login and every SOUL application password.
2. Set a unique `SOUL_CLONE_SECRET` and make startup fail if the development fallback is in use.
3. Enable TLS to SQL Server and validate the certificate.
4. Move the database secret to DPAPI or Windows Credential Manager.
5. Restrict CORS to the packaged application origin.
6. Implement Argon2id dual-write for `UserDetail.U_Pass`; keep legacy SOUL working during the transition.
7. Retire `AdminUsers.Password` or migrate it before exposing web administration.
8. Code-sign the installer.

Until steps 1–3 are complete, treat the deployment as a **pilot**, not a hardened production system.

### 8.5 Security scorecard

| Question | Answer |
| --- | --- |
| Is the SOUL login SQL-injection defect fixed? | **Yes.** Constant SQL, bound parameter, generic error, 401 on injection test. |
| Does Granthika ship a plaintext database credential? | **No.** Its package contains no database credential. |
| Is the database credential encrypted at rest? | **No.** The inherited registry value is plaintext. |
| Are SOUL passwords now hashed? | **No.** Reversible AES is preserved for compatibility. |
| Does Granthika require administrator rights? | **No.** `asInvoker`. |
| Is the local API exposed to the network? | **No.** It binds `127.0.0.1`. |
| Is the token signed and expiring? | **Yes.** HMAC-SHA256, 12 hours. |
| Is the default token secret safe for production? | **No.** Set `SOUL_CLONE_SECRET`. |
| Is the installer signed? | **No.** Code-sign before broad distribution. |

**Bottom line:** Granthika is materially more secure than SOUL in query construction, application packaging, attack surface, and least privilege. It is not a fully hardened credential system, and it does not claim to be.

---

## 9. Operational comparison

### 9.1 Capability matrix

| Capability | SOUL 3.0.4 | Granthika 1.0.0 | Notes |
| --- | --- | --- | --- |
| Existing users and passwords | Yes | Yes | Legacy cipher preserved |
| Existing groups and privileges | Yes | Yes | `PrivilegeList`, `999` wildcard |
| Same database and schema | Yes | Yes | No migration |
| Acquisition | Yes | Yes | Read paths verified |
| Catalogue | Yes | Yes | Read paths verified |
| Circulation | Yes | Yes | Read paths verified; writes need staging |
| Serials | Yes | Yes | Read paths verified |
| OPAC | Yes | Yes | Read paths verified |
| Administration | Yes | Yes | Read paths verified |
| Reports | Yes | Same UI surface | Report rendering not re-verified |
| Barcode / webcam | Yes | Not verified | Test on pilot hardware |
| Local health endpoint | No | Yes | `/api/health` |
| Typed local API | No | Yes | Enables integrations and automation |
| Browser-style tabs | No | Yes | Multi-module workspace |
| Administrator rights | On admin accounts | No | `highestAvailable` vs `asInvoker` |
| Offline mode | No | No | Both need the database network |
| Auto-update | No | Not yet | Installer-based updates |
| Vendor support history | Established | New 1.0.0 | Pilot risk |

### 9.2 Deployment

**SOUL:** Windows Installer package, machine-wide, 254 files, 137 DLLs, 72.7 MiB registered. Administrator consent on administrator accounts. Patching means replacing a DLL forest.

**Granthika:** per-user NSIS installer, 5.9 MiB, three files, no administrator rights, Start Menu shortcut. The executable embeds the UI and the API server. Patching means replacing one executable.

The deployment difference compounds across a campus. For 100 workstations, Granthika saves about **4.74 GiB** of installed disk and about **25,100 files**. It also removes the per-workstation admin ticket for installation and upgrades. That is an operational win independent of runtime performance.

### 9.3 Observability and support

Granthika exposes `/api/health`, structured tracing, and a bounded database pool. SOUL exposes no comparable local health endpoint. For IT support, "is the API healthy and can it reach `SOUL30New1`?" is a single HTTP request in Granthika; in SOUL it is a login attempt and a visual check.

The tradeoff is that Granthika has more moving parts at runtime (app process, six WebView2 processes, embedded API). The process tree is larger, but the API and UI are separated. The memory cost is measured in [§5.3](#53-memory).

### 9.4 User experience

Granthika's React/MUI workspace gives browser-style tabs, a theme-aware login, a modern dashboard, and responsive tables. SOUL's WPF screens are familiar to existing staff. The workflows, labels, and data are preserved; the visual shell is not identical. Plan a short user orientation, especially for staff who navigate by muscle memory.

---

## 10. Cost and capacity impact

### 10.1 Login time

Using the measured medians:

| Logins per day | Time saved per day | Time saved per 250-day year |
| ---: | ---: | ---: |
| 100 | 3.8 minutes | 15.8 hours |
| 500 | 18.9 minutes | 78.9 hours |
| 1,000 | 37.9 minutes | 157.9 hours |

This is staff time at the service desk and in department offices. It does not include the UAC consent time that SOUL pays on administrator accounts at launch.

### 10.2 Disk and deployment

| For 100 workstations | SOUL 3.0.4 | Granthika 1.0.0 | Difference |
| --- | ---: | ---: | ---: |
| Installed application data | 6.53 GiB | 1.80 GiB | **4.74 GiB less** |
| Application files | 25,400 | 300 | **25,100 fewer** |
| Installer payload per workstation | 72.7 MiB registered | 5.9 MiB | **66.8 MiB less** |
| Administrator consent | Required on admin accounts | Not required | **Removed** |

The installer-payload row compares SOUL's Windows Installer registered size with Granthika's actual installer; the original SOUL MSI was not available on this host. The installed-folder and file-count rows are direct measurements.

### 10.3 Memory capacity

| For 100 simultaneous sessions | SOUL 3.0.4 | Granthika 1.0.0 | Difference |
| --- | ---: | ---: | ---: |
| Private memory | 5.92 GiB | 16.76 GiB | **+10.84 GiB** |
| Working set | 8.43 GiB | 37.02 GiB | **+28.59 GiB** |

This is the cost side of the ledger. In practice, not all 100 sessions are open at once, and working set includes shared WebView2 pages that are not all private. Plan for 8 GB workstations and measure the real concurrency in the pilot. If the library has 4 GB machines, test those first; SOUL is the safer choice on very low-memory hardware.

### 10.4 Security and operations

- **No migration cost.** No data conversion, no shadow database, no replication job, no rollback export.
- **Lower patch surface.** One executable and one shared WebView2 runtime instead of 137 application DLLs.
- **Least privilege.** No administrator rights for daily use.
- **Security debt.** The hardening checklist in Appendix C is real work: rotate the SQL login, set the token secret, enable TLS, protect the registry secret, restrict CORS, and plan Argon2id. Budget for it before production.

---

## 11. Limitations and threats to validity

### 11.1 Sample size

Three runs per application on one host. Medians are stable (SOUL login 2,650–2,696 ms; Granthika 369–466 ms), but this is not a statistical service-level guarantee. A larger pilot should capture p50/p95 across different workstation models and network conditions.

### 11.2 Single host and single database

The test host is an Intel Core i3-3240 with 7.9 GB RAM and an SSD, on the same LAN as `10.105.160.9`. Results will vary with CPU, disk, network latency, and SQL Server load. The login result is dominated by the database round trip and UI work, not by raw CPU, so the direction should hold; the absolute numbers will not.

### 11.3 No production writes

The live database was treated as read-only. Login was executed because it only reads. Write handlers were reviewed but not submitted against production. This is the correct safety policy, but it means write reliability is **unproven** until a staging pilot exercises it.

### 11.4 Release-engineering risks

- The React source tree is damaged and not currently rebuildable; the prebuilt bundle is canonical. A UI change requires repairing the source or patching the bundle.
- The installer is unsigned. Windows SmartScreen may warn on first run.
- The UI requests Google Fonts; offline machines fall back to system fonts.
- `GRANTHIKA_DEV_TOKEN` is a development hook and must never be set in a distributed build.
- The GNU toolchain emits a harmless `.rsrc merge failure` linker warning; the executable runs and carries the correct icon and version resource.

### 11.5 SOUL-specific limitations

- SOUL's manifest requests `highestAvailable`; on administrator accounts, launch includes UAC consent.
- SOUL depends on its install directory as the process working directory; a wrong CWD can crash login with a missing assembly.
- SOUL targets .NET Framework 4.5.2, an out-of-support target that runs on the in-box 4.8 runtime.
- SOUL's installed package contains a plaintext SQL credential in `SOUL3.exe.config`; the per-user registry also stores a plaintext SQL login.

### 11.6 What would change the recommendation

- A 4 GB workstation fleet where the measured WebView2 memory causes paging.
- A requirement for the exact WPF screen layout.
- A write-path pilot that finds data divergence.
- A security review that cannot accept the inherited password-at-rest design, even for a pilot.
- A support model that requires the original vendor's desktop client.

None of these was observed in this study, but they are legitimate reasons to pause.

---

## 12. Recommendation and pilot plan

### 12.1 Recommendation

**Adopt Granthika for a controlled pilot.** It is the faster, smaller, least-privilege client, and it fixes the specific SQL-injection defect in the SOUL login path. Keep SOUL installed and treat the database as the shared source of truth. Do not call the deployment fully secure until the hardening checklist and the password migration are complete.

### 12.2 Pilot design

| Step | Action | Exit criterion |
| --- | --- | --- |
| 1 | Freeze a baseline: SOUL version, DB backup, workstation inventory | Baseline recorded |
| 2 | Install Granthika on 10 representative workstations (circulation, catalogue, acquisition, serials, administration) | 10/10 launch and login |
| 3 | Run read-only workflows for one week | No data divergence; no crashes |
| 4 | Exercise write workflows against a staging database copy | Issue, return, renew, catalog save, acquisition, serials, admin all match |
| 5 | Measure login time, memory, support tickets, and user feedback | p95 login < 1 s; private memory < 250 MiB; no severity-1 defects |
| 6 | Apply hardening: rotate SQL login, set secret, enable TLS, DPAPI, CORS, code signing | Checklist signed off |
| 7 | Decide rollout or rollback | Steering committee decision |

### 12.3 Acceptance criteria

- **Functional:** 100% of pilot read workflows return the same data as SOUL; write workflows match on staging.
- **Performance:** median login to dashboard under 1 second; launch to window under 1.5 seconds on the pilot hardware.
- **Memory:** private memory under 250 MiB at the dashboard on 8 GB workstations; no paging on 4 GB test units.
- **Reliability:** zero data-loss incidents; crash-free sessions above 99.5%.
- **Security:** injection test returns 401; no plaintext credential in the application package; production secret set; TLS enabled; installer signed.
- **Rollback:** SOUL launches against the same database after Granthika is removed.

### 12.4 Rollback

1. Close Granthika.
2. Uninstall Granthika (per-user, no machine-wide changes).
3. Launch SOUL from its existing shortcut.
4. Verify login and a read-only dashboard.

Because Granthika makes no schema changes, rollback is a client swap. The database is the same before, during, and after the pilot.

---

## 13. Appendices

### Appendix A: Raw benchmark data

#### A.1 Launch to first window

| Application | Run 1 | Run 2 | Run 3 | Median | Range |
| --- | ---: | ---: | ---: | ---: | ---: |
| SOUL 3.0.4 | 630 ms | 546 ms | 578 ms | **578 ms** | 546–630 ms |
| Granthika 1.0.0 | 609 ms | 483 ms | 474 ms | **483 ms** | 474–609 ms |

#### A.2 Login to dashboard

| Application | Run 1 | Run 2 | Run 3 | Median | Range |
| --- | ---: | ---: | ---: | ---: | ---: |
| SOUL 3.0.4 | 2,664 ms | 2,650 ms | 2,696 ms | **2,664 ms** | 2,650–2,696 ms |
| Granthika 1.0.0 | 466 ms | 369 ms | 392 ms | **392 ms** | 369–466 ms |

#### A.3 Memory after login

| Application | State | Private (MiB) | Working set (MiB) |
| --- | --- | ---: | ---: |
| SOUL 3.0.4 | Login window | 50.8 | 70.9 |
| SOUL 3.0.4 | Dashboard | 60.6 | 86.3 |
| Granthika 1.0.0 | Login window | 120.0 | 321.5 |
| Granthika 1.0.0 | Dashboard | 171.6 | 379.1 |

Memory was measured after 8 seconds of idle. Private bytes are the better comparison for capacity; working set includes shared pages and is reported for completeness.

#### A.4 File inventory

| Metric | SOUL 3.0.4 | Granthika 1.0.0 |
| --- | ---: | ---: |
| Files in install folder | 254 | 3 |
| DLLs | 137 | 1 |
| EXEs | 1 | 2 (`granthika-app.exe`, `uninstall.exe`) |
| Bytes in install folder | 70,159,116 | 19,323,536 |
| MiB in install folder | 66.9 | 18.4 |
| Installer / registered size | 72.7 MiB registered | 5.9 MiB installer |

#### A.5 Environment

| Item | Value |
| --- | --- |
| OS | Windows 11 Enterprise, 10.0.22631 |
| CPU | Intel Core i3-3240 @ 3.40 GHz, 2 cores / 4 threads |
| RAM | 7.9 GB |
| System disk | SSD |
| WebView2 | 158.0.4370.45 |
| SQL Server | `10.105.160.9,1433` |
| Database | `SOUL30New1` |
| SOUL | 3.0.4.0, build 9 March 2023 |
| Granthika | 1.0.0, build 3 December 2026 |
| Benchmark date | 4 December 2026 |

### Appendix B: Evidence map

| Claim | Evidence |
| --- | --- |
| SOUL installed version and manifest | `C:\Program Files (x86)\INFLIBNET\SOUL3\SOUL3.exe`, `SOUL3.exe.config`; version resource 3.0.4.0; manifest `highestAvailable` |
| Granthika installed version and manifest | `%LOCALAPPDATA%\Granthika\granthika-app.exe`; version resource 1.0.0; manifest `asInvoker` |
| Launch and login timings | Three-run PowerShell benchmarks on 4 December 2026; UI Automation for SOUL, CDP for Granthika |
| Memory and process tree | `PrivateMemorySize64` and `WorkingSet64` summed over the app process tree after 8 s idle |
| File inventory | Recursive file enumeration of the two install folders |
| API parity | [`GRANTHIKA_VERIFICATION.md`](GRANTHIKA_VERIFICATION.md), 101 sampled endpoints, 94 exact, 7 tie-order only |
| Read-only UI sweep | Same verification record: 188 `GET` + 89 `OPTIONS`, zero writes |
| SQL-injection fix | `rust/server/src/routes/auth.rs` (constant SQL, `@P1`), `rust/server/src/db.rs` (`build_query` binds `SqlParam`) |
| Legacy password design | [`SOUL3_Clone_Technical_Documentation.md`](SOUL3_Clone_Technical_Documentation.md) §7.2–7.5 |
| SOUL plaintext credential | `C:\Program Files (x86)\INFLIBNET\SOUL3\SOUL3.exe.config` (value redacted) |
| SOUL working-directory crash | Windows Application log, `.NET Runtime` `FileNotFoundException` in `MainWindow_Loaded` during a launch from the wrong working directory |
| No schema changes | Source search for `CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`, `CREATE SCHEMA`, `sp_rename`, `TRUNCATE` in `rust/server/src` |
| Token and privilege behavior | `rust/server/src/auth.rs`; HMAC-SHA256, 12-hour expiry, 30-second context cache, `999` wildcard |
| Local API binding | `rust/granthika-app/src/backend.rs`; `127.0.0.1` bind |
| Database pool | `rust/server/src/db.rs`; bounded pool, default 8, 6-second connect timeouts |

### Appendix C: Production hardening checklist

| Priority | Item | Owner | Done |
| --- | --- | --- | --- |
| P0 | Rotate the SQL Server login and every SOUL application password | DBA | ☐ |
| P0 | Set a unique `SOUL_CLONE_SECRET`; fail startup if the development fallback is in use | Backend | ☐ |
| P0 | Enable TLS to SQL Server and validate the certificate | DBA | ☐ |
| P0 | Protect the database secret with DPAPI or Windows Credential Manager | Backend | ☐ |
| P1 | Restrict CORS to the packaged application origin | Backend | ☐ |
| P1 | Remove `GRANTHIKA_DEV_TOKEN` from all distributed builds | Release | ☐ |
| P1 | Use constant-time comparison for token signatures | Backend | ☐ |
| P1 | Code-sign the installer and executable | Release | ☐ |
| P1 | Exercise every write path against a staging copy | QA | ☐ |
| P2 | Implement Argon2id dual-write for `UserDetail.U_Pass` | Backend / DBA | ☐ |
| P2 | Retire or migrate `AdminUsers.Password` | Backend / DBA | ☐ |
| P2 | Repair the React source tree so the UI bundle is rebuildable | Frontend | ☐ |
| P2 | Add a 4 GB workstation and a high-latency network to the pilot matrix | QA | ☐ |

### Appendix D: Glossary

| Term | Meaning |
| --- | --- |
| **Private bytes** | Memory committed to the process and not shared with other processes; the best single number for capacity planning |
| **Working set** | Physical memory currently resident, including shared pages; can overstate private cost |
| **TDS** | Tabular Data Stream, the SQL Server wire protocol |
| **Tiberius** | Rust SQL Server client used by the embedded API |
| **WebView2** | Microsoft Edge Chromium runtime used by Tauri for the UI |
| **`asInvoker`** | Windows manifest setting that runs the process at the user's integrity level without elevation |
| **`highestAvailable`** | Windows manifest setting that elevates to the highest available level, which means UAC on administrator accounts |
| **Argon2id** | Memory-hard password hashing function recommended for new password storage |
| **DPAPI** | Windows Data Protection API for encrypting secrets at rest for a user or machine |

---

*Prepared from the installed SOUL 3.0.4 client, the installed Granthika 1.0.0 build, the live `SOUL30New1` database, and the project verification record. Benchmark values are medians of three runs on 4 December 2026. No production data was modified.*
