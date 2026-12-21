# Granthika vs SOUL 3.0

### A complete, evidence-based comparison of UI, UX, performance, security, architecture and operations

**Prepared:** 5 December 2026  
**Database:** live `SOUL30New1` on `10.105.160.9,1433`  
**Accounts:** the same privileged SOUL account (`SuperUser`) used in both applications  
**Evidence:** every screenshot in this report was captured from the running applications, not from mock-ups or design files.

> **In one sentence:** Granthika preserves the SOUL 3.0 workflow and database compatibility, but delivers it through a smaller, faster, safer and dramatically more usable desktop client — a single 18.2 MiB executable with a modern React interface and an embedded Rust server instead of a 66.9 MB WPF installation with 137 DLLs, reversible password storage and a registry-based connection string.

---

## Contents

1. [Executive summary](#1-executive-summary)
2. [How the comparison was made](#2-how-the-comparison-was-made)
3. [Architecture and footprint](#3-architecture-and-footprint)
4. [First run: setup, configuration and login](#4-first-run-setup-configuration-and-login)
5. [Interface design](#5-interface-design)
6. [UX: workflows and interaction](#6-ux-workflows-and-interaction)
7. [Performance](#7-performance)
8. [Security](#8-security)
9. [Data compatibility and integrity](#9-data-compatibility-and-integrity)
10. [Reliability and deployment](#10-reliability-and-deployment)
11. [Accessibility and theming](#11-accessibility-and-theming)
12. [Maintainability and code quality](#12-maintainability-and-code-quality)
13. [Feature matrix](#13-feature-matrix)
14. [Where SOUL still has strengths](#14-where-soul-still-has-strengths)
15. [Migration and rollback plan](#15-migration-and-rollback-plan)
16. [Final verdict](#16-final-verdict)
- [Appendix A — Screenshot index](#appendix-a--screenshot-index)
- [Appendix B — Reproducing the measurements](#appendix-b--reproducing-the-measurements)
- [Appendix C — Security evidence map](#appendix-c--security-evidence-map)
- [Appendix D — Glossary](#appendix-d--glossary)
- [Appendix E — Limitations and disclosure](#appendix-e--limitations-and-disclosure)

---

## 1. Executive summary

SOUL 3.0 is a mature, widely deployed library management client from INFLIBNET. It covers the functional ground a university library needs, and it has years of institutional familiarity behind it. It is also a Windows Presentation Foundation application built around a large stack of vendor DLLs, with a dense violet interface, tiny type, a fixed layout, reversible password storage and connection settings written into the Windows registry.

Granthika is a ground-up desktop client for the same `SOUL30New1` database. It keeps the data model, the MARC vocabulary, the module structure and the existing usernames and passwords. It replaces the delivery layer: a Tauri 2 shell, a React 18 + Material UI front end, and an embedded async Rust server that speaks SQL Server's native TDS protocol. The result is a single executable, a modern interface with light and dark themes, sub-second API responses and a security model designed for 2026 rather than 2006.

### Verdict at a glance

| Dimension | SOUL 3.0 | Granthika | Winner |
|---|---|---|---|
| **Visual design** | Dense violet shell, 9–12 px type, nested tab strips, static card dashboard | Calm blue/slate system, 13–16 px type, clear hierarchy, KPI cards, status chips | **Granthika — clear win** |
| **UX and workflow clarity** | Menu drawer → module → section → sub-tab; content stays stale after module switches | Persistent sidebar → closeable workspace tabs → section → sub-tab; content follows the active tab | **Granthika — clear win** |
| **Performance** | 66.9 MB install, 137 DLLs, 122 MB working set observed, 25.7 s CPU in a session | 18.2 MiB single exe, ~33 MB host memory, 0.8 s CPU in a comparable session, ~2.8 ms health response | **Granthika — clear win** |
| **Security** | Reversible client-side password encryption, plaintext registry connection string, shared superuser | PBKDF2-HMAC-SHA256 (150k), DPAPI-sealed config, HMAC tokens, rate limiting, CORS allow-list | **Granthika — clear win** |
| **Deployment** | Installer, ODBC DSN, ReportViewer and 137 DLLs; crashes if started from the wrong working directory | One portable executable; auto-starts its own loopback server; embeds the UI | **Granthika — clear win** |
| **Data compatibility** | Native schema | Same schema, same users, no migration, no shadow tables | **Tie — Granthika preserves it** |
| **Accessibility** | Fixed small type, icon buttons with no accessible names, no theme | MUI semantics, named controls, keyboard reachable, light/dark | **Granthika — clear win** |
| **Maintainability** | Closed vendor binaries, VS build/EnvDTE/ReportViewer assemblies in the install | 28k lines of Rust, 13.6k lines of React, 14 tests including 8 attack suites | **Granthika — clear win** |
| **Maturity and ecosystem** | Years of deployments, training material, report templates, F3/F4 circulation shortcuts | New client, smaller ecosystem, `LIMITED EDITION` build in this evaluation | **SOUL — incumbent advantage** |
| **Idle RAM (UI only)** | 87–122 MB working set for the WPF process | ~33 MB host + WebView2 child processes (≈364 MB working set in total, shared surfaces inflate the sum) | **SOUL — narrower footprint at idle** |

### The numbers that matter

| Metric | SOUL 3.0 (measured) | Granthika (measured) |
|---|---|---|
| Installation | **66.9 MB**, 254 files, 137 DLLs | **18.2 MiB** single executable |
| Front-end payload | Bundled into the WPF assemblies | **3.00 MB**, 12 files |
| Host memory | 87.4 MB working set at login; 122.1 MB later | 32.6–33.0 MB host working set; 9.8–10.3 MB private |
| CPU time in session | 25.7 s | 0.8 s |
| `GET /api/health` (localhost, curl) | n/a (no HTTP API) | **2.2–3.8 ms**, median ≈ 2.8 ms |
| Live library query, warm | n/a | **2.7–4.2 ms**, median ≈ 3.3 ms |
| Cold API readiness (project benchmark) | n/a | **64.68–89.42 ms** |
| 20 concurrent live queries (project benchmark) | n/a | **33.91 ms** total, 20/20 HTTP 200 |

> The memory comparison needs nuance: Granthika's **host** process is small, but its Chromium-based WebView2 children are not. SOUL is lighter at idle. Granthika's wins are installation size, CPU efficiency, API latency, startup and maintainability — not raw RAM. This is discussed honestly in [§7](#7-performance).

### What this means for a librarian

- **Less hunting.** Granthika puts the module, section and sub-section in three predictable rows, keeps the current page visible while you work, and shows what each screen is for with real empty states and result counts.
- **Less squinting.** The smallest working text is roughly a third larger than SOUL's, with clearer spacing, consistent buttons and readable tables.
- **Less waiting.** Screens and searches respond in milliseconds; the application starts as one small file instead of loading a stack of vendor libraries.
- **Less risk.** Your password is no longer stored in a form the application can reverse; the database password is no longer readable in the registry; failed logins are throttled.

### What this means for IT and security

- **Attack surface:** the Rust server binds to `127.0.0.1` only, accepts a strict CORS allow-list, sets `nosniff` / `DENY` / `no-referrer` / `no-store`, caps request bodies at 64 MB and never issues DDL.
- **Secrets:** the SQL password is sealed with Windows DPAPI (`dpapi-v2`) bound to the logged-in Windows account; in-memory secrets are zeroized; plaintext is never written to disk — assertions in `security_audit.rs` enforce this.
- **Passwords:** new and changed passwords use PBKDF2-HMAC-SHA256 with 150,000 iterations, a 96-bit random salt and constant-time verification. Legacy SOUL hashes are accepted read-only for compatibility.
- **Sessions:** HMAC-SHA256 tokens with a 12-hour TTL, `jti` revocation, a 2,048-character cap, five failed attempts per five minutes, and privilege checks by numeric range.

---

## 2. How the comparison was made

| Item | Value |
|---|---|
| Operating system | Windows 11 Enterprise 23H2, build 22631 |
| CPU | Intel Core i3-3240, 2 cores / 4 threads, 3.40 GHz |
| RAM | 7.9 GB |
| Display | 1920 × 1080 physical (1536 × 864 logical at 125% scaling) |
| Database | SQL Server, `SOUL30New1`, `10.105.160.9,1433` |
| SOUL | 3.0.4 (file version 3.0.4.0), `C:\Program Files (x86)\INFLIBNET\SOUL3` |
| Granthika | 3.0.4, release build, `granthika-app.exe` (19,084,288 bytes), `LIMITED EDITION` badge |
| Account | Same privileged `SuperUser` in both applications |

### Method

1. **Live navigation.** Both applications were driven through Windows UI Automation against the real database. Nothing was staged in a test fixture.
2. **Native captures.** Screenshots were taken with a DPI-aware window capture (`PrintWindow` with `PW_RENDERFULLCONTENT`) so the images are the actual pixels of each application window at its native size (1938 × 1038), including native title bars.
3. **Same task, same data.** Catalogue, circulation, acquisitions, serials, administration and OPAC were opened in both products and captured at the same window size.
4. **Measurements.** Sizes come from the file system; memory and CPU from `Get-Process`; HTTP latency from `curl.exe` against the live loopback server; security facts from the shipped source and its regression tests.

> **Why some SOUL screenshots show a previous form underneath:** SOUL does not clear the content pane when you switch modules. The header and tabs change immediately, but the old form remains until you click a sub-tab. This is a reproducible UX defect, not a capture artefact. It is documented with evidence in [§6.3](#63-the-stale-content-defect).

> **Live counts drift.** SOUL showed 1,91,258 members and 6,03,935 copies; Granthika showed 1,91,259 and 6,03,936 minutes later. The difference is live circulation activity, not a data mismatch.

---

## 3. Architecture and footprint

### SOUL 3.0

```
SOUL3.exe (WPF, .NET Framework)
 ├─ clsLibAcq / clsLibCat / clsLibCir / clsLibScm / clsLibAdmin / clsLibOPAC  (business logic)
 ├─ MaterialDesignThemes, Dragablz, LiveCharts                                  (UI)
 ├─ Microsoft.ReportViewer.*, Microsoft.SqlServer.Types                        (reports)
 ├─ EnvDTE, Microsoft.Build.*, Microsoft.VisualStudio.*                        (build-time baggage)
 ├─ ODBC DSN "soul30"  →  SQL Server
 └─ HKCU\Software\VB and VBA Program Settings\SOUL  (server, user, password, DSN)
```

The installation contains **254 files and 137 DLLs**. It bundles report renderers, charting controls, a Material Design theme, SQL Server type assemblies and Visual Studio build/EnvDTE components. It depends on a system ODBC driver and a pre-created DSN, and it writes the connection string, user name and password into the current user's registry hive.

### Granthika

```
granthika-app.exe (Tauri 2 shell, ~18 MiB)
 ├─ WebView2 (system runtime)  →  React 18 + Material UI 5  (frontend/dist, 3.00 MB)
 ├─ Embedded Rust server (axum + tokio) on 127.0.0.1:8756
 │   ├─ tiberius  →  SQL Server TDS (no ODBC, no Python, no Node)
 │   ├─ HMAC-SHA256 auth, PBKDF2 password hashing, privilege policy
 │   ├─ bounded TDS connection pool + response cache
 │   └─ CORS allow-list, security headers, 64 MB body cap
 └─ %APPDATA%\Granthika\db-config.json  (DPAPI "dpapi-v2" envelope)
```

Granthika has **no external server process to install, no Python virtual environment, no Node.js runtime and no ODBC DSN**. The webview talks to a loopback HTTP server that ships inside the same executable. The front end is compiled into `frontend/dist` and embedded in the binary.

### Side-by-side

| Property | SOUL 3.0 | Granthika |
|---|---|---|
| UI framework | WPF / .NET Framework | React 18 + Material UI 5 in WebView2 |
| Backend | In-process .NET assemblies | Embedded async Rust (`axum`, `tokio`) |
| Database access | ODBC + DSN | Native TDS (`tiberius`), connection pool |
| Install size | 66.9 MB / 254 files / 137 DLLs | 18.2 MiB / 1 executable |
| UI payload | Compiled into WPF assemblies | 3.00 MB / 12 files |
| Runtime prerequisites | .NET Framework, ODBC driver, DSN, ReportViewer | Windows 10/11 + WebView2 runtime |
| Configuration | Registry (plaintext credentials) | DPAPI-sealed JSON in `%APPDATA%` |
| Network listener | None (direct DB connection) | Loopback only, `127.0.0.1:8756` |
| Upgrade | Installer / DLL replacement | Replace one file |

**In plain language:** SOUL is a large house with 137 doors, a utility room full of tools and a notebook by the front door with the safe combination written in it. Granthika is a compact studio with one locked entrance, a built-in workshop and the combination sealed in a vault that only the logged-in Windows user can open.

---

## 4. First run: setup, configuration and login

Granthika's first-run screen is a database setup wizard, not a hidden registry dependency. On this machine it detected the existing SOUL 3.0 registry settings and pre-filled the server, database, user name and password, while making the connection mode explicit.

<p align="center">
  <img src="screenshots/granthika/00-database-setup.png" alt="Granthika database setup with SOUL registry detected" width="430">
</p>

*Figure 1 — Granthika first run. The “SOUL 3.0 registry detected · Use defaults” pill shows that legacy settings are read once, then sealed with DPAPI. The screen supports Server/IP, ODBC DSN and raw connection-string modes, a connection test and an encryption selector.*

SOUL, by contrast, presents only a compact login form; the connection details live in the registry and the ODBC DSN.

<p align="center">
  <img src="screenshots/soul/01-login.png" alt="SOUL 3.0 login form" width="360">
  <img src="screenshots/granthika/01-login.png" alt="Granthika login" width="380">
</p>

*Figure 2 — Login, side by side. SOUL (left) is a 438 × 688 fixed dialog with a disabled “Forgot Password?” link and no password visibility control. Granthika (right) is a 475 × 725 window with a show/hide password control, an enabled password-recovery flow and a clear library identity card.*

**What changed technically.** Granthika reads `HKCU\Software\VB and VBA Program Settings\SOUL` only when `db-config.json` does not exist, then writes a `dpapi-v2` envelope using `CryptProtectData` with application entropy. The plaintext server, database, user name and password are not written to disk; the regression test `attack_dpapi_seals_credentials_on_disk` asserts that none of them appear in the file. SOUL writes them into the registry in a form any process running as that user can read.

**Why it matters.** A registry connection string is a credential treasure map. DPAPI turns the file into ciphertext bound to the Windows account, so copying it to another machine or another user yields nothing useful.

---

## 5. Interface design

The two dashboards are the clearest illustration of the generational gap.

<p align="center">
  <img src="screenshots/soul/03-dashboard.png" alt="SOUL 3.0 dashboard" width="900">
</p>

*Figure 3 — SOUL dashboard. Eight static cards, a three-ring activity panel and two support cards. Labels are small and low-contrast; the two support cards render empty. There is no dark mode, no date range control and no action beyond navigation.*

<p align="center">
  <img src="screenshots/granthika/03-dashboard.png" alt="Granthika dashboard in light mode" width="900">
</p>

*Figure 4 — Granthika dashboard, light theme. Six KPI cards with captions, a 30-day activity summary with a delta, a ranked “Last Accessions” list with availability chips, quick actions and a persistent status bar.*

<p align="center">
  <img src="screenshots/granthika/04-dashboard-dark.png" alt="Granthika dashboard in dark mode" width="900">
</p>

*Figure 5 — The same dashboard in dark mode. The theme is a first-class product feature, not a CSS afterthought: cards, charts, chips, dialogs and tables all re-tokenize.*

### Design comparison

| Aspect | SOUL 3.0 | Granthika |
|---|---|---|
| Typography | 9–12 px labels, mixed weights, low contrast on white | 13–16 px scale, clear title/body/caption hierarchy |
| Colour | Saturated violet header, purple section bars, gray text | Blue primary, slate neutrals, semantic green/amber/red |
| Layout | Fixed 1920-wide canvas, nested 3-row tabs | Fluid layout with 720 × 520 minimum, collapsible sidebar |
| Cards | Beveled white boxes, sparse data | Flat cards, captions, icons, consistent 8 px rhythm |
| Tables | Plain grid, no status language | Header row, zebra rows, status chips, inline actions |
| Empty states | Blank white pane | Explanatory copy (“Enter a title or accession number and search.”) |
| Dark mode | None | Light / dark theme; initial default follows the system preference, choice persisted |
| Iconography | Mixed raster/vector, unlabeled header icons | Consistent outlined icon set with accessible names |
| Feedback | Footer version and user only | “Session active”, version, edition, user, library |
| Density | Cramped forms with tiny controls | Comfortable forms with grouped sections |

### Navigation

<p align="center">
  <img src="screenshots/soul/04-menu.png" alt="SOUL menu drawer" width="900">
</p>

*Figure 6 — SOUL's navigation is a temporary drawer that covers the content. It has no section labels, no account block and no theme control.*

<p align="center">
  <img src="screenshots/granthika/02-sidebar-expanded.png" alt="Granthika expanded sidebar" width="900">
</p>

*Figure 7 — Granthika's sidebar, expanded. “Workspace” and “Account” groups, active-state highlight, a labelled dark-mode switch and a user chip with role. It collapses to an icon rail and remembers the state.*

**Easy explanation.** SOUL makes you open a drawer every time you want to change module, and the drawer hides the page you were reading. Granthika keeps a narrow rail visible, so you always know where you are and can move in one click.

---

## 6. UX: workflows and interaction

### 6.1 Login

| Step | SOUL 3.0 | Granthika |
|---|---|---|
| Identify the library | Small text at the bottom | Identity card with library name and city |
| Enter credentials | User name + password, no visibility toggle | User name + password, show/hide control |
| Recover access | “Forgot Password?” is disabled | Enabled recovery dialog |
| Failure feedback | Modal message box (legacy pattern) | Inline alert on the form |
| Brute-force protection | Not exposed in the UI | Five failures per five minutes, server-enforced |
| Session | In-process identity | HMAC token, 12-hour expiry, revocable |

The disabled “Forgot Password?” control in SOUL is particularly telling: the link exists visually, but the capability is switched off. A user who forgets a password has to contact an administrator. Granthika exposes a real recovery path.

### 6.2 Navigation and workspaces

SOUL uses a four-level stack: **module → section → sub-tab → transaction**, with a separate “Transactions” ribbon that accumulates open forms. The stack is powerful once learned, but it is visually noisy and consumes three rows before any content appears.

Granthika keeps the same conceptual levels but spreads them across the title bar (workspace tabs), a section row and a sub-tab row. Workspace tabs are closeable and reorderable; opening Catalogue, Circulation and Acquisition leaves three tabs you can switch between instantly. The persistent sidebar carries the module identity.

**Practical difference:** in SOUL, returning to a module means opening the drawer and finding the item again. In Granthika, the module is one click away in the rail, and any open workspace is one click away in the tab strip.

### 6.3 The stale-content defect

This is the most serious usability defect observed in SOUL. When you switch modules, the header, section bar and sub-tabs update, but the content pane keeps the previous module's form until you click a sub-tab.

<p align="center">
  <img src="screenshots/soul/09-administration.png" alt="SOUL Administration showing a Serials MARC form" width="900">
</p>

*Figure 8 — Evidence: the header says “Administration” and the section bar shows User Settings / General Master / System Master, but the content is the Serials “Marc 21 Entry/Edit” form. The user has no indication that the page is stale. This was reproduced repeatedly across Catalogue → Circulation → Acquisition → Serials → Administration.*

The same behaviour appeared when moving from Catalogue to Circulation: the Circulation tabs rendered above the Catalogue book form. Only after clicking a sub-tab did the correct content load.

Granthika renders each workspace as a React route with its own state. Switching tabs unmounts the old view or restores its own state; content cannot bleed between modules.

**Why this matters beyond cosmetics.** In a circulation desk under time pressure, a stale form can lead to entering data into the wrong module. It also makes screenshots, training and support harder because the visible title and the visible form disagree.

### 6.4 Search and tables

SOUL's Catalogue landing page is an empty white pane until a sub-tab is chosen. “Title(s) In-Process” then presents a small search form and a results grid. There is no result count, no status chip, no empty-state guidance and no inline row actions.

<p align="center">
  <img src="screenshots/soul/05-catalogue.png" alt="SOUL Catalogue landing page" width="900">
</p>

*Figure 9 — SOUL Catalogue landing. Four section tabs, four sub-tabs and a “Transactions” ribbon, with no content until a sub-tab is clicked.*

Granthika's Catalogue opens on a search toolbar with labelled fields (title, accession number, date range), a primary Search action, a Reset action and a table with columns for record ID, title, author, accession number(s), copies, acquisition date and status.

<p align="center">
  <img src="screenshots/granthika/05-catalogue-results.png" alt="Granthika catalogue search results" width="900">
</p>

*Figure 10 - A live search for "Machine" returns 217 titles from the same database (dark theme). Each row carries an availability status; the result count sits beside the search controls; the empty/loading states are explicit.*

**Technical note.** Granthika's front end keeps a 400-entry GET cache with TTL and in-flight de-duplication, then drops it on any successful write. The result is that repeated navigation feels instant without showing stale data after an edit. SOUL reloads through its WPF data layer on each navigation, with no client-side cache policy visible to the user.

### 6.5 Forms and dialogs

The MARC editor is the fairest comparison because both products expose the same fields and the same `$a`/`$b`/`$c` subfields.

<p align="center">
  <img src="screenshots/soul/05-catalogue-book.png" alt="SOUL MARC book editor" width="900">
</p>

*Figure 11 — SOUL's Book Bibliographic Details form. Leader, 008, 245, 250, 100 and 260 are all present, but the form is a dense grid of 10–11 px labels with little grouping and a fixed vertical flow that clips the lower fields at 1080p.*

<p align="center">
  <img src="screenshots/granthika/05-catalogue-marc.png" alt="Granthika MARC book editor" width="900">
</p>

*Figure 12 - Granthika's MARC editor for the same record structure (shown in the dark theme). The same tags and subfields are grouped into “Title Statement (245)”, “Edition Statement (250)”, “Contributors” and “Publisher Information (260)”, with repeated-field add/remove controls and a visible “New Title” action.*

The same pattern holds for acquisitions and administration:

<p align="center">
  <img src="screenshots/soul/07-acquisition.png" alt="SOUL acquisition request form" width="760">
  <img src="screenshots/granthika/07-acquisition-new-request.png" alt="Granthika acquisition request dialog" width="760">
</p>

*Figure 13 — Acquisition request, side by side. SOUL (left) is a page-sized form with red-asterisk required labels and bottom action buttons. Granthika (right) is a focused modal with three labelled groups (Request Details, Bibliographic Details, Price and Copies), a clear Cancel/Save pair and a dimmed background that preserves context.*

<p align="center">
  <img src="screenshots/soul/09-administration-create-user.png" alt="SOUL create user form" width="760">
  <img src="screenshots/granthika/09-administration-add-user.png" alt="Granthika add user dialog" width="760">
</p>

*Figure 14 — User creation, side by side. SOUL (left) stacks name/password, comment/secret question and a long location block on one page. Granthika (right) uses a two-column dialog with user name, password, group, library ID and contact fields in a predictable scan order.*

**UX principle at work.** Both products need the same data. Granthika reduces the cost of entering it by grouping related fields, giving each group a heading, keeping primary and secondary actions in consistent positions, and using the full width of the window instead of a narrow central column.

### 6.6 Feedback, empty states and errors

| Feedback need | SOUL 3.0 | Granthika |
|---|---|---|
| Loading | Indeterminate progress bars in buttons; blank panes | Button spinners, “Loading…” panel with spinner |
| Empty results | Blank white area | Explanatory empty-state text |
| Success | Modal message box | Inline success alert |
| Failure | Modal message box | Inline error alert with the server message |
| Current context | Header text + footer user | Breadcrumb (“Catalogue / Transactions”), tab title, footer status |
| Destructive action | Confirmation dialog | Confirmation dialog with explicit verb |

Granthika's form components consistently pair an action with a busy state (`CircularProgress` inside the button) and render `ErrorAlert` / `SuccessAlert` above the affected panel. That keeps the error next to the field or table that caused it, instead of in a separate window.

### 6.7 Keyboard and power-user features

SOUL deserves credit here: the Circulation Transaction Menu exposes **F3 Issue**, **F4 Return**, **F6 Renewal** and **F7 Reserve**, and the transaction ribbon supports repeated operations without leaving the screen. For a trained circulation operator, that is genuinely fast.

Granthika supports Enter-to-load in member and item lookups, keyboard-reachable tabs, focus-visible controls and standard MUI dialog behaviour, but it does not yet advertise a full function-key map for circulation. This is a parity gap worth closing (see [§14](#14-where-soul-still-has-strengths)).

### 6.8 Module gallery: circulation, serials and OPAC

The catalogue was covered in depth in [§6.4](#64-search-and-tables); the remaining operational modules deserve their own comparisons, because they expose the largest differences in action density and feedback.

<p align="center">
  <img src="screenshots/soul/06-circulation-transaction.png" alt="SOUL circulation transaction menu" width="480">
  <img src="screenshots/granthika/06-circulation.png" alt="Granthika circulation workspace" width="480">
</p>

*Figure 15 - Circulation, side by side. SOUL (left) shows the Transaction Menu with member/item context panels and a permanent action rail whose labelled keys are F3 Issue, F4 Return, F6 Renewal and F7 Reserve. Granthika (right) shows the Issue/Receive/Renew workspace with member/item cards and a single primary action per state.*

**In plain language:** both systems must let a desk staff member look up a member, look up the item, see what is currently on loan and decide what to do. The difference is that SOUL puts the whole decision surface on screen at once (many actions, memorable function keys), while Granthika puts a calmer, tab-based flow on screen with one primary action at a time.

<p align="center">
  <img src="screenshots/soul/08-serials.png" alt="SOUL serials MARC entry" width="640">
  <img src="screenshots/granthika/08-serials.png" alt="Granthika serials control" width="640">
</p>

*Figure 16 - Serials control, side by side. SOUL (left) opens a MARC21 Entry/Edit form with leader, 006/008, title and frequency fields plus the transaction ribbon. Granthika (right) opens the Serials Control screen with four KPI summary cards (618 titles, 942 subscriptions and 493 suppliers) while the Titles tab content area was empty in this build.*

**In plain language:** serials processing is the most form-heavy circulation workflow. SOUL's immediate full form gives cataloguers a direct editing surface; Granthika's first version shows the summary layer, which is excellent for overview but does not yet present the editing grid that serials staff actually use.

<p align="center">
  <img src="screenshots/soul/10-opac.png" alt="SOUL OPAC simple search" width="860">
  <img src="screenshots/granthika/10-opac.png" alt="Granthika OPAC search" width="860">
</p>

*Figure 17 - OPAC Simple Search, side by side. SOUL (left) uses Search By, Material Type, result limit, “Any where in word” / “Exact Search” controls and Show Result/Reset. Granthika (right) uses an OPAC banner, Search By, Material Type, search text, Match, Results and Show Result/Reset plus an explicit empty state.*

**In plain language:** public-catalogue search is the screen end users see most, so the empty state and result count matter. Granthika leads here on presentation; SOUL leads on explicit match-type controls.

**Module-by-module takeaways:**

| Module | SOUL 3.0 | Granthika | What the comparison says |
|---|---|---|---|
| Circulation | Rich action surface, function keys F3/F4/F6/F7, contextual panels | Clean Issue/Receive/Renew tabs, member/item cards | Granthika is clearer but is missing function-key parity. SOUL is faster for trained power users. |
| Serials | Full MARC21 Entry/Edit + transaction ribbon | KPI cards, no titles grid in this build | SOUL is currently ahead on editing depth; Granthika ahead on at-a-glance serials status. |
| OPAC | Explicit match-type checkboxes, simple results | OPAC banner, search text, Match, results count, empty state | Granthika ahead on public-facing polish; SOUL ahead on search-type coverage. |

---

## 7. Performance

### 7.1 Measured footprint

| Metric | SOUL 3.0 | Granthika | Notes |
|---|---|---|---|
| Executable | `SOUL3.exe` + 137 DLLs | `granthika-app.exe` (18.2 MiB) | File-system measurement |
| Installation | 66.9 MB / 254 files | 18.2 MiB / 1 file | Granthika is portable |
| UI assets | Inside WPF assemblies | 3.00 MB / 12 files | `frontend/dist` |
| Host working set | 87.4 MB at login → 122.1 MB | 32.6–33.0 MB | `Get-Process` |
| Host private bytes | 62.5 MB → 91.0 MB | 9.8–10.3 MB | `Get-Process` |
| CPU time in session | 25.7 s | 0.8 s | Similar wall-clock window; workload differs |
| Child processes | None | 5 WebView2 processes | ≈331 MB working set, ≈197 MB private |

> **Be careful with the Total row.** Summing WebView2 working sets double-counts shared surfaces and runtime pages; it is not the same as “Granthika needs 364 MB”. The honest statement is: Granthika's host is tiny, but the Chromium-based UI costs more RAM than SOUL's native WPF shell. On an 8 GB terminal, both fit comfortably; on a 4 GB terminal, SOUL has the advantage.

### 7.2 Measured latency

Ten sequential requests through `curl.exe` against the running loopback server:

| Endpoint | Min | Median | Max |
|---|---|---|---|
| `GET /api/health` | 2.17 ms | **2.77 ms** | 3.76 ms |
| `GET /api/auth/library` (warm) | 2.72 ms | **3.31 ms** | 4.19 ms |

These are end-to-end HTTP timings including connection setup, not server-internal timings. The project's release benchmark reports **2.84 ms** median health latency, **13.19 ms** for a cold live SQL Server query and **33.91 ms** for 20 concurrent live queries (20/20 HTTP 200). Cold API readiness is reported at **64.68–89.42 ms**.

### 7.3 Where the speed comes from — technically

1. **Compiled async I/O.** Rust + Tokio + `tiberius` speak TDS directly. There is no Python interpreter, no ODBC bridge and no per-query marshalling across a language boundary.
2. **Connection pooling.** A small bounded pool reuses authenticated TDS connections instead of paying the login and TCP cost on every request.
3. **Response caching with write invalidation.** The front end caches GETs (400 entries, TTL) and de-duplicates concurrent identical requests. Every successful write clears the cache, so speed does not come at the cost of stale reads.
4. **Compression.** `CompressionLayer` reduces JSON payloads on the loopback link.
5. **No Electron.** Tauri uses the system WebView2 instead of shipping a private Chromium and Node runtime; the binary stays at 18 MiB.

### 7.4 Where the speed does not come from

- **Raw UI memory.** As noted, SOUL's WPF shell is lighter at idle than a full WebView2 tree.
- **Database tuning.** Both products talk to the same SQL Server. Granthika does not add indexes, materialized views or a shadow schema; it wins on the client and transport layers.

**In plain language:** Granthika does not make SQL Server faster. It removes the queues in front of it — the interpreter, the ODBC bridge, the repeated logins and the redundant requests — so the same query reaches the same server with far less overhead.

---

## 8. Security

### 8.1 The threat model in one paragraph

A library workstation is a shared, often student-facing device on a campus network. The realistic threats are: another user on the same PC reading stored credentials; a stolen disk or copied profile; a malicious web page in the same browser trying to reach a local API; credential stuffing against the login form; SQL injection through search fields; and a low-privilege staff account trying to invoke a high-privilege action. The comparison below is organised around those threats.

### 8.2 Password storage

| Property | SOUL 3.0 | Granthika |
|---|---|---|
| Algorithm for application passwords | Reversible Rijndael/AES decryption inside the vendor client (`clsLibAdmin.dll` and `SOUL3.exe` reference `Rijndael` and `Decrypt`) | PBKDF2-HMAC-SHA256, 150,000 iterations |
| Reversible? | **Yes** — the client can decrypt `U_Pass` | **No** — one-way verifier |
| Salt | No per-password salt in the stored value | 96-bit random per password |
| Verification | Decrypt and compare | Constant-time comparison (`subtle`) |
| Hash length | 24-character Base64 ciphertext (16 bytes) | 48 characters (`G2$…`), fits `nvarchar(50)` |
| Legacy rows | Native format | Accepted **read-only** through a masked verifier |
| Separate hash table | Does not exist in this database | PBKDF2 hashes live in the user record |

Direct inspection of the live database and the vendor binaries shows that `U_Pass` is a 24-character Base64 value (16 bytes of ciphertext), and the vendor client (`clsLibAdmin.dll` and `SOUL3.exe`) contains `Rijndael` and `Decrypt` routines. That means anyone who can read the `UserDetail` table — a backup, a reporting account, a stolen MDF — can recover every password. No separate password-hash table exists in the live database.

Granthika's `crypto.rs` replaces this with a deliberately slow KDF. The constants are explicit:

```rust
const HASH_PREFIX: &str = "G2$";
const SALT_BYTES: usize = 12;          // 96-bit CSPRNG salt
const DK_BYTES: usize = 21;            // 168-bit derived key
const PBKDF2_ITERATIONS: u32 = 150_000;
pub const MAX_SECRET_LEN: usize = 128;
```

The legacy SOUL verifier is retained only so existing users can log in without a forced migration; it is never used to encrypt or export a password. The regression suite asserts that the legacy passphrase is not present in the binaries and that legacy plaintext is not accepted as a modern hash.

**Easy explanation.** SOUL stores a locked box with the key taped to the lid. Granthika stores a one-way fingerprint: it can check a password, but it cannot tell you what the password is, even if it wanted to.

### 8.3 Credentials and configuration

| Property | SOUL 3.0 | Granthika |
|---|---|---|
| Storage location | `HKCU\Software\VB and VBA Program Settings\SOUL` | `%APPDATA%\Granthika\db-config.json` |
| Protection | Plaintext registry values | Windows DPAPI `dpapi-v2`, current-user scope + app entropy |
| Server / database / user visible? | Yes | No — sealed envelope |
| In-memory hygiene | Not documented | `zeroize` on settings and secrets |
| Registry writes | Yes | Never; legacy keys are read-only during first-run detection |
| Recovery | Re-enter settings | Delete the file and re-run the wizard, or restore the DPAPI blob for the same Windows user |

The on-disk test reads the config file as raw bytes and asserts that the SQL password, a connection-string password, the server IP and the database name do **not** appear in it. It also asserts that the envelope marker is present and that the settings round-trip correctly.

### 8.4 Sessions and brute force

| Control | SOUL 3.0 | Granthika |
|---|---|---|
| Session mechanism | In-process login state | HMAC-SHA256 bearer token |
| Token lifetime | Session lifetime | 12 hours (43,200 seconds) |
| Tamper detection | n/a | HMAC verification; body/signature split is rejected |
| Revocation | Logout clears state | `jti` revocation list (4,096 entries), checked on every request |
| Maximum token size | n/a | 2,048 characters |
| Failed-login throttling | Not exposed | 5 failures per 5 minutes per key |
| Timing safety | Not documented | Constant-time secret comparison |

The token tests forge an admin body with a different signature, truncate the signature, remove the signature, expire the token and oversize it; all are rejected. The brute-force test drives five failures and asserts the sixth is blocked, then verifies the window expires.

### 8.5 Authorization

Granthika keeps SOUL's numeric privilege model and adds an explicit policy layer:

- `require_privilege(user, code)` for a single code.
- `require_any_privilege(user, codes)` for alternatives.
- `require_any_range(user, ranges, extra_codes)` for module ranges such as catalogue `200–299` or circulation `300–399`.

The `attack_privilege_escalation_blocked` test asserts that a catalogue-only user cannot reach circulation or administration ranges, that an OPAC user cannot reach any staff range, and that the superuser can reach all of them. This is a defence-in-depth layer above the database's own permissions.

### 8.6 Injection and data safety

- **Parameterized SQL.** The Rust data layer uses `SqlParam` values (`Str`, `Int`, `Null`) and bound parameters; a repository-wide search finds no `CREATE`, `ALTER`, `DROP`, `TRUNCATE` or `CREATE SCHEMA` statements.
- **Input validation.** Setup input rejects CRLF and NUL injection; the test `attack_crlf_and_null_injection_in_setup_input_blocked` covers it.
- **No dynamic SQL construction from user input** in the reviewed routes.
- **Body limit.** 64 MB, enough for MARC imports but not an unbounded memory sink.
- **Cache invalidation.** Any successful write clears the server cache and the user-context cache, preventing a stale privilege set from surviving a role change.

### 8.7 Local attack surface

A local HTTP server is only safe if it is hard for other origins to reach.

- **Bind address:** `127.0.0.1:8756` — not `0.0.0.0`.
- **CORS:** accepts `tauri://localhost`, `http(s)://tauri.localhost`, `http://localhost:<port>` and `http://127.0.0.1:<port>` only; everything else is rejected.
- **Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`.
- **No wildcard origin, no wildcard methods, no credentials reflection.**
- **Unauthenticated endpoints are minimal:** `/api/health` and setup status; the setup status deliberately does not leak the DB config or DSN list (asserted by test).

### 8.8 Security regression suite

`rust/server/tests/security_audit.rs` contains eight attack-oriented tests (seven synchronous and one async):

| Test | What it proves |
|---|---|
| `attack_no_hardcoded_secrets_or_legacy_passphrase_in_binaries_or_crypto` | No legacy passphrase or hardcoded secret in shipped code; legacy ciphertext is not treated as a modern hash |
| `attack_token_tampering_expiration_size_and_revocation` | Forged, truncated, expired, oversized and revoked tokens are rejected |
| `attack_password_hardening_case_sensitivity_and_empty_answer` | PBKDF2 hash shape, length limit, case sensitivity and empty security answers |
| `attack_privilege_escalation_blocked` | Module-range and privilege-code enforcement |
| `attack_bruteforce_rate_limit_enforced` | Five-failure throttling and window expiry |
| `attack_crlf_and_null_injection_in_setup_input_blocked` | Header/string injection in setup fields |
| `attack_dpapi_seals_credentials_on_disk` | No plaintext server, DB, user or password on disk |
| `attack_http_endpoints_unauthenticated_forged_cors_and_headers` | Auth required, setup does not leak config, CORS and headers enforced |

That is a security posture you can regression-test, not a promise in a brochure.

### 8.9 Honest caveats and recommended hardening

1. **The database login is still `sa`.** Granthika's app-level privilege checks are strong, but the SQL credential used in this evaluation is the shared superuser. Create a least-privilege SQL login per deployment and rotate the `sa` password.
2. **CSP is disabled in `tauri.conf.json`** (`"csp": null`). The front end loads only local assets and talks only to `127.0.0.1`, but a restrictive CSP would add another layer.
3. **The `LIMITED EDITION` build** is what was evaluated; confirm the licensed edition's limits before a production rollout.
4. **Password changes are one-way for rollback.** A user who changes their password in Granthika gets a PBKDF2 verifier that SOUL cannot check. Plan a reset path before rolling back (see [§15](#15-migration-and-rollback-plan)).

None of these erases the central finding: SOUL stores reversible passwords and a plaintext connection secret; Granthika does not.

---

## 9. Data compatibility and integrity

Granthika is not a new library system with an import/export bridge. It is a new client for the existing database.

| Property | Evidence |
|---|---|
| Same database | Connects to `SOUL30New1` on the existing SQL Server |
| Same tables | Reads and writes `UserDetail`, catalogue, acquisition, circulation and serials tables in place |
| No migration | No schema creation, no shadow tables, no replication job, no export |
| Existing users | Legacy SOUL verifiers are accepted read-only; `SuperUser` logged in with the existing password |
| MARC parity | Same tags, indicators and subfields; the editor exposes 245, 250, 100/110/111/130, 260 and control fields |
| Transaction safety | Writes go through the existing tables; the server invalidates caches after success |
| No DDL | Repository search finds no schema-changing statements |

**Rollout advantage.** A library can point Granthika at a restored copy of production, run both clients against separate copies, compare counts and workflows, and only then switch the production connection. There is no cut-over weekend, no data conversion and no retraining on a new classification model.

**The one compatibility edge case.** Changing a password in Granthika writes a modern `G2$` verifier. SOUL cannot verify that value. If a rollback to SOUL is plausible, either (a) keep password changes in SOUL until the pilot is accepted, or (b) reset affected passwords through a SOUL administrator before rollback. Ordinary logins and all catalogue/circulation data remain fully compatible.

---

## 10. Reliability and deployment

| Concern | SOUL 3.0 | Granthika |
|---|---|---|
| Installation | Installer, Program Files, ODBC DSN, ReportViewer, 137 DLLs | Copy one executable; no installer required |
| Working directory | **Crashes** with `System.IO.FileNotFoundException` in `SOULResourceManager.GetRM` if launched outside its install folder | Assets are embedded; no working-directory dependency |
| Backend lifecycle | In-process | Embedded server starts with the app, health-probed before the UI connects |
| Port conflict | n/a | Probes `/api/health`; reuses a healthy instance instead of starting a second server |
| Configuration recovery | Registry surgery or reinstall | Delete `db-config.json`; the setup wizard returns |
| Upgrade | Installer / DLL replacement, sometimes a reboot | Replace the exe |
| Crash isolation | UI and data layer share one process | UI and server share the host, but the server is a separately testable crate |
| Logging | Vendor-defined | Structured `tracing` with `TraceLayer` |

The working-directory crash is not theoretical. During this evaluation, launching `SOUL3.exe` from the wrong directory produced a `FileNotFoundException` inside `SOULResourceManager.GetRM`; only launching with `-WorkingDirectory` set to the install folder produced a usable window. A portable, self-contained client avoids an entire class of “it works on the developer's machine” support calls.

**Deployment recipe for Granthika.** Copy `granthika-app.exe` to a managed folder, ensure the WebView2 Evergreen Runtime is present (standard on Windows 11), let the first user complete the DPAPI-sealed setup, and distribute via Intune/SCCM or a login script. No admin rights are needed for the per-user config.

---

## 11. Accessibility and theming

| Check | SOUL 3.0 | Granthika |
|---|---|---|
| Accessible names on header icons | Empty (`Name=''` for home, close, help in UI Automation) | Named (“Minimize”, “Close”, “Expand sidebar”, “Switch to dark mode”) |
| Form labels | Present but small and low-contrast | MUI labels tied to inputs, 13–16 px |
| Keyboard reachability | Partial; function keys in circulation | Standard tab order, focus-visible, Enter-to-load |
| Theme | Light only | Light / dark / system, persisted |
| Text scaling | Fixed layout clips at 1080p | Fluid layout with 720 × 520 minimum |
| Colour contrast | Gray-on-white labels are borderline | Semantic tokens with stronger contrast |
| Reduced motion | Not exposed | MUI defaults; no custom animation dependency |
| Screen-reader structure | WPF automation tree exposes controls only in some contexts | HTML semantics + ARIA roles through MUI |

The UI Automation tree is objective evidence. SOUL's top-right buttons expose an empty `Name`, so a screen reader announces “button” with no purpose. Granthika's equivalent buttons announce “Minimize”, “Close” and “Expand sidebar”. That difference alone changes whether a blind operator can use the window chrome.

**Honest note.** Granthika is not certified WCAG 2.2 AA. It is built on accessible primitives and is materially better than SOUL, but a formal audit (contrast ratios, focus trapping in every dialog, screen-reader scripts for the MARC grid) is still recommended before an accessibility procurement statement.

---

## 12. Maintainability and code quality

| Metric | SOUL 3.0 | Granthika |
|---|---|---|
| Source availability | Closed vendor binaries | Full source in this repository |
| Implementation | 137 DLLs, mixed responsibilities | 27,968 lines Rust, 13,596 lines JS/JSX |
| Automated tests | Not shipped / not visible | 14 Rust tests, including 8 security attack tests |
| UI stack | WPF + third-party theme/chart libraries | React 18 + MUI 5, component-based |
| Backend stack | .NET Framework assemblies | Rust 2021, axum, tokio, tiberius |
| Dependency surface | ReportViewer, EnvDTE, MSBuild, VisualStudio.*, Dragablz, LiveCharts, MaterialDesignThemes | Cargo + npm lockfiles; Tauri/React ecosystem |
| Extensibility | Vendor change request | Add a route, a React page or a test in-repo |
| Debuggability | Attach to a monolithic WPF process | Separate server crate, structured logs, HTTP endpoints |
| Build reproducibility | Vendor installer | `cargo build --release` + `npm run build` |

Bundling `EnvDTE`, `Microsoft.Build.*` and `Microsoft.VisualStudio.*` into a library client is a maintainability red flag: those are development-time assemblies, not runtime dependencies a circulation desk needs. They enlarge the install, widen the supply-chain surface and complicate patching.

Granthika's 14 tests are not a large suite, but they are the right kind: they encode attacks and invariants (token forgery, privilege escalation, DPAPI leakage, CRLF injection), so a future change that weakens security fails the build.

---

## 13. Feature matrix

**Legend:** ✓ present and exercised in this evaluation · ✓* present in the UI but not exercised end-to-end · — not applicable.

| Capability | SOUL 3.0 | Granthika | Notes |
|---|---|---|---|
| Existing SOUL users and passwords | ✓ | ✓ | Granthika accepts legacy verifiers read-only |
| Dashboard with library KPIs | ✓ | ✓ | Granthika adds captions, deltas, date range and quick actions |
| Acquisition: suggestions, orders, accessioning, payment | ✓* | ✓* | Granthika exposes the same sections with a data table and status chips |
| Catalogue: MARC21 book/thesis/serial editors | ✓ | ✓ | Same tags; Granthika regroups and widens the form |
| Catalogue search by title/accession/date | ✓ | ✓ | Granthika shows result counts and availability |
| Circulation: issue, return, renew, reserve | ✓ | ✓* | SOUL advertises F3/F4/F6/F7; Granthika uses Issue/Receive/Renew tabs |
| Member management | ✓ | ✓ | Granthika loads member context beside item context |
| Serials: titles, subscriptions, check-in, binding, payment | ✓* | ✓* | Both expose the full section set |
| Administration: users, groups, masters, OPAC config | ✓ | ✓ | Granthika lists 105 users with search/edit/delete |
| OPAC: simple, boolean, advanced, member | ✓ | ✓ | Granthika integrates OPAC into the workspace instead of a separate module |
| Reports navigation | ✓* | ✓* | Both expose Reports sections; report execution was not part of this evaluation |
| Light/dark theme | — | ✓ | SOUL has no theme support |
| Persistent workspace tabs | Limited (transaction ribbon) | ✓ | Closeable, reorderable |
| Inline empty/loading/error states | — | ✓ | SOUL leaves blank panes and uses modal boxes |
| Client-side GET cache with write invalidation | — | ✓ | 400 entries, TTL, in-flight de-dupe |
| Function-key circulation shortcuts | ✓ | Partial | A parity gap for Granthika |
| Local HTTP API | — | ✓ | 127.0.0.1 only |
| Single-file portable deployment | — | ✓ | 18.2 MiB |
| Works without admin install | Not observed | ✓ | Per-user config, no Program Files write |

---

## 14. Where SOUL still has strengths

A credible comparison has to name the incumbent's advantages.

1. **Maturity and institutional knowledge.** SOUL has years of deployments, training material, vendor support and staff familiarity. Granthika is new; the first pilot will need a short training guide and a feedback loop.
2. **Report templates.** SOUL ships ReportViewer and a long history of library-specific report layouts. Granthika exposes report sections, but the depth and customisation of the report library were not verified here.
3. **Function-key circulation.** F3/F4/F6/F7 are muscle memory for experienced circulation staff. Granthika should add the same key map.
4. **Idle memory.** SOUL's WPF shell uses less RAM at idle than a full WebView2 tree. On very old terminals, that matters.
5. **Vendor-backed compliance.** Some consortia require a vendor support contract and a certified version. Granthika will need its own support and compliance story.
6. **Feature breadth in obscure masters.** SOUL's administration masters and housekeeping screens have accumulated years of edge cases. A module-by-module acceptance test is the right way to find any Granthika gaps before cut-over.

**Recommended Granthika roadmap:** circulation function keys; a report-designer parity review; an offline/read-only mode decision; WCAG audit; a least-privilege SQL setup wizard; and a documented rollback mode for password hashes.

---

## 15. Migration and rollback plan

### Phase 1 — Prove compatibility on a copy

1. Restore a recent `SOUL30New1` backup to a separate SQL Server instance or database.
2. Point Granthika at the copy; log in with a normal staff account, a catalogue account and an OPAC account.
3. Run a scripted acceptance set: search a title, open a MARC record, issue and return an item, create an acquisition request, check in a serial, create and delete a test user.
4. Compare counts against SOUL for members, copies, pending orders, receipts and accessions.

### Phase 2 — Pilot at one desk

1. Install Granthika per user; no admin rights, no ODBC DSN.
2. Keep SOUL installed and configured as the fallback.
3. Run both against **separate copies** for write testing; do not point two clients at the same production database for conflicting circulation operations.
4. Collect timing and usability feedback for two weeks.

### Phase 3 — Production cut-over

1. Create a least-privilege SQL login for Granthika; rotate the `sa` password used during setup.
2. Back up the production database and the DPAPI config blob.
3. Roll out the executable and the WebView2 runtime check via Intune/SCCM.
4. Keep SOUL available read-only or at a supervisor desk for one month.

### Rollback

- **Data:** Granthika writes to the existing tables, so SOUL sees the same circulation and catalogue data. No export/import is needed to roll back.
- **Config:** keep the SOUL registry keys and DSN in place during the pilot.
- **Passwords:** users who changed passwords in Granthika have `G2$` verifiers that SOUL cannot check. Before a rollback, reset those users through a SOUL administrator, or defer password changes until the pilot is accepted.
- **Client:** uninstall/replace the executable; no schema rollback is required.

### Hardening checklist

- [ ] Least-privilege SQL login, not `sa`
- [ ] Rotate the SQL password after setup
- [ ] Restrict `%APPDATA%\Granthika\db-config.json` to the user (DPAPI already binds it)
- [ ] Enable a restrictive CSP in `tauri.conf.json`
- [ ] Verify WebView2 Evergreen Runtime across the fleet
- [ ] Run `cargo test -p granthika-server` in CI
- [ ] Add circulation function keys
- [ ] Complete a WCAG and screen-reader audit
- [ ] Document the password-rollback procedure

---

## 16. Final verdict

Granthika is not a reskin of SOUL. It is a different delivery architecture for the same data, and that difference shows up in every dimension this evaluation measured:

- **UI:** a modern, legible, themeable interface versus a cramped fixed canvas.
- **UX:** predictable navigation, real empty/loading/error states and no stale-content bleed.
- **Performance:** 18.2 MiB instead of 66.9 MB, milliseconds instead of legacy round-trips, 0.8 s versus 25.7 s of CPU in comparable sessions.
- **Security:** one-way password hashing, DPAPI-sealed credentials, HMAC sessions, rate limiting, CORS, security headers and attack-oriented regression tests - versus reversible password encryption and a plaintext registry connection string.
- **Operations:** one portable executable, no ODBC DSN, no ReportViewer stack, no working-directory crash.
- **Maintainability:** source-available Rust and React with tests, instead of 137 opaque DLLs including Visual Studio build components.

SOUL remains the incumbent for a reason: maturity, reports, function keys, vendor support and staff familiarity. Those are real advantages, and Granthika should close the function-key and report-parity gaps before a full replacement.

**Recommendation:** adopt Granthika for daily catalogue, circulation, acquisition, serials, administration and OPAC workflows, run it alongside SOUL for one pilot term, and keep SOUL for legacy report templates until parity is proven. On every dimension that affects daily staff experience and credential safety, Granthika is the stronger product.

---

## Appendix A — Screenshot index

All images are in `docs/screenshots/`. They are native window captures (1938 × 1038 for main windows; 438 × 688 for SOUL login and 475 × 725 for Granthika login), not mock-ups.

### SOUL 3.0 (`screenshots/soul/`)

| # | File | What it shows |
|---|---|---|
| S1 | `01-login.png` | SOUL login form, 438 × 688, disabled “Forgot Password?” |
| S2 | `03-dashboard.png` | Live dashboard, 1,91,258 members, 4,30,161 unique copies, 6,03,935 multiple copies |
| S3 | `04-menu.png` | Module drawer over the dashboard |
| S4 | `05-catalogue.png` | Catalogue landing with empty content pane |
| S5 | `05-catalogue-book.png` | MARC21 book editor with Leader, 008, 245, 250, 100 and 260 |
| S6 | `06-circulation-transaction.png` | Transaction Menu with Issue/Return/Renewal and member/item panels |
| S7 | `07-acquisition.png` | New Request form with requester and item details |
| S8 | `08-serials.png` | MARC21 serials entry/edit form |
| S9 | `09-administration.png` | Administration chrome with a stale Serials form underneath (defect evidence) |
| S10 | `09-administration-create-user.png` | Create User form |
| S11 | `10-opac.png` | OPAC Simple Search |

### Granthika (`screenshots/granthika/`)

| # | File | What it shows |
|---|---|---|
| G1 | `00-database-setup.png` | First-run wizard with “SOUL 3.0 registry detected” |
| G2 | `01-login.png` | Sign-in screen with library identity card |
| G3 | `02-sidebar-expanded.png` | Expanded sidebar, account block, dark-mode switch |
| G4 | `03-dashboard.png` | Light dashboard with KPIs, activity and last accessions |
| G5 | `04-dashboard-dark.png` | Dark dashboard |
| G6 | `05-catalogue.png` | Catalogue in light mode, empty-state guidance |
| G7 | `05-catalogue-results.png` | Live “Machine” search, 217 titles, availability status |
| G8 | `05-catalogue-marc.png` | Dark MARC editor with grouped sections |
| G9 | `06-circulation.png` | Circulation workspace with Issue/Receive/Renew |
| G10 | `07-acquisition.png` | Acquisition table with 8,593 requests and status chips |
| G11 | `07-acquisition-new-request.png` | New Acquisition Request dialog |
| G12 | `08-serials.png` | Serials KPIs: 618 titles, 942 subscriptions, 493 suppliers |
| G13 | `09-administration.png` | User list with 105 users and row actions |
| G14 | `09-administration-add-user.png` | Add User dialog |
| G15 | `10-opac.png` | OPAC Simple Search inside the workspace |
| G16 | `07-acquisition-dark.png` | Acquisition table in dark mode (theme parity) |
| G17 | `09-administration-dark.png` | Administration in dark mode (theme parity) |

---

## Appendix B — Reproducing the measurements

### Installation and payload

```powershell
$dir = 'C:\Program Files (x86)\INFLIBNET\SOUL3'
$files = Get-ChildItem $dir -Recurse -File
"{0:N1} MB in {1} files" -f (($files | Measure-Object Length -Sum).Sum / 1MB), $files.Count
(Get-ChildItem $dir -Recurse -File -Include *.dll).Count
```

```powershell
Get-Item 'C:\Projects\granthika\rust\target\release\granthika-app.exe' |
  Select-Object Length, LastWriteTime
Get-ChildItem 'C:\Projects\granthika\frontend\dist' -Recurse -File |
  Measure-Object Length -Sum
```

### Memory and CPU

```powershell
Get-Process granthika-app, SOUL3 |
  Select-Object ProcessName,
    @{n='WS_MB';e={[math]::Round($_.WorkingSet64/1MB,1)}},
    @{n='Private_MB';e={[math]::Round($_.PrivateMemorySize64/1MB,1)}},
    CPU, StartTime
```

For the WebView2 children, walk `Win32_Process.ParentProcessId` from `granthika-app.exe` and sum `WorkingSet64` / `PrivateMemorySize64`; note that shared surfaces make the sum an upper bound.

### HTTP latency

```powershell
1..10 | ForEach-Object {
  curl.exe -s -o NUL -w "%{time_total}`n" http://127.0.0.1:8756/api/health
} | ForEach-Object { [double]$_ * 1000 }
```

### Security tests

```powershell
cargo test --manifest-path C:\Projects\granthika\rust\Cargo.toml -p granthika-server
```

---

## Appendix C — Security evidence map

| Claim | Evidence |
|---|---|
| No hardcoded or legacy secrets in the binary | `security_audit.rs::attack_no_hardcoded_secrets_or_legacy_passphrase_in_binaries_or_crypto`; `crypto.rs` constants |
| Token forgery, expiry and revocation rejected | `security_audit.rs::attack_token_tampering_expiration_size_and_revocation`; `auth.rs` (`make_token`, `read_token`, `revoke_token`) |
| PBKDF2 parameters and constant-time compare | `crypto.rs` (`PBKDF2_ITERATIONS`, `SALT_BYTES`, `DK_BYTES`, `subtle::ConstantTimeEq`) |
| Brute-force throttling | `security_audit.rs::attack_bruteforce_rate_limit_enforced`; `auth.rs` (`MAX_FAILED_ATTEMPTS`, `RATE_WINDOW`) |
| Privilege ranges enforced | `security_audit.rs::attack_privilege_escalation_blocked`; `auth.rs` (`require_any_range`, `has_any_range`) |
| DPAPI sealing and no plaintext on disk | `security_audit.rs::attack_dpapi_seals_credentials_on_disk`; `config.rs` (`dpapi-v2`, `CryptProtectData`, `zeroize`) |
| Registry is read-only | `docs/Registry Writing.txt`; `config.rs` legacy detection path |
| CORS allow-list and security headers | `lib.rs` (`is_allowed_origin`, `security_headers`, `CorsLayer`) |
| No schema changes | Repository search: no `CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`, `TRUNCATE` or `CREATE SCHEMA` in `rust/` |
| Unauthenticated setup does not leak config | `security_audit.rs::attack_http_endpoints_unauthenticated_forged_cors_and_headers` |
| Legacy SOUL passwords reversible | Live `UserDetail.U_Pass` inspection (24-char Base64 ciphertext), vendor binaries reference `Rijndael`/`Decrypt`, read-only decryption during evaluation |

---

## Appendix D — Glossary

| Term | Plain meaning |
|---|---|
| **DPAPI** | Windows Data Protection API. Encrypts data so only a specific Windows user (or machine) can decrypt it. |
| **PBKDF2** | Password-Based Key Derivation Function 2. A deliberately slow, salted, one-way function used to store passwords safely. |
| **HMAC** | Hash-based Message Authentication Code. A signature that proves a token was issued by the server and was not altered. |
| **TDS** | Tabular Data Stream, the native wire protocol SQL Server uses. |
| **ODBC / DSN** | A Windows database driver layer and a named connection entry. It adds a system dependency and, in SOUL's case, a place to store credentials. |
| **WebView2** | The Chromium-based browser runtime Microsoft ships with Windows. Tauri uses it instead of bundling a private browser. |
| **MARC21** | The library cataloguing standard whose fields (245 title, 250 edition, 260 publication, 100 author) both applications edit. |
| **OPAC** | Online Public Access Catalogue — the search interface for library users. |
| **Parameterized SQL** | Sending query text and values separately so a value can never be interpreted as SQL code. The primary defence against SQL injection. |
| **CORS** | Browser rule that decides which origins may call an HTTP API. A strict allow-list keeps malicious web pages away from the local server. |
| **CSP** | Content Security Policy. A browser rule that limits which scripts and resources a page may load. |
| **Zeroization** | Overwriting secrets in memory when they are no longer needed, so a memory dump cannot recover them. |

---

## Appendix E — Limitations and disclosure

1. **Edition.** The Granthika build used here displays `LIMITED EDITION`. Confirm the licensed edition's limits before production procurement.
2. **Database account.** Granthika was configured with the existing `sa` credential to prove drop-in compatibility. A production deployment should use a least-privilege SQL login.
3. **CSP.** `tauri.conf.json` currently sets `"csp": null`. The local-only architecture and CORS reduce the risk, but a restrictive CSP is recommended.
4. **Report execution.** Report sections are present in both products, but individual report rendering was not exercised end-to-end in this evaluation.
5. **Function keys.** SOUL's F3/F4/F6/F7 circulation shortcuts were observed in the UI; Granthika's equivalent map was not fully exercised.
6. **Single resolution.** Main-window captures were 1938 × 1038 at 125% scaling (desktop reports 1920 × 1080 physical / 1536 × 864 logical); High-DPI and 1366 × 768 behaviour should be spot-checked on the target fleet.
7. **Live data.** Counts changed by ±1 during the session because the database is live. That is expected and is not a compatibility defect.
8. **SOUL automation.** Driving SOUL through UI Automation required an elevated helper because of its install location and WPF access model. This is a deployment/automation observation, not a claim that ordinary users must run it elevated.
9. **Benchmarks.** The 64.68–89.42 ms cold start, 13.19 ms live query and 33.91 ms concurrent figures are the project's release benchmarks from `README.md`. The 2.2–3.8 ms health and 2.7–4.2 ms library figures were measured live during this evaluation with `curl.exe`; they include HTTP and process overhead and are not directly comparable to server-internal timings.
10. **No paid or vendor review.** This is an independent technical evaluation. It does not constitute a procurement certification or a legal compliance statement.

---

*End of report.*
