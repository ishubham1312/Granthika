---
title: "SOUL 3.0-Compatible Library Client"
subtitle: "Functional Audit, Security Review, and Zero-Migration Integration Guide"
author: "Granthika technical audit"
date: "17 November 2026"
lang: en-GB
---

# Document control

| Item | Value |
| --- | --- |
| Document title | SOUL 3.0-Compatible Library Client — Technical Documentation |
| Document version | 1.0 (final audit issue) |
| Date | 17 November 2026 |
| Application version | 3.0.4, "Limited Edition" |
| Audit type | Functional UI audit, code review, security review, integration assessment |
| Database | `SOUL30New1` on the site SQL Server (`10.105.160.9,1433`) |
| Audit mode | Read-only against production data; write controls inspected but not committed |
| Frontend under test | `http://127.0.0.1:5173` (Vite development server) |
| Backend under test | `http://127.0.0.1:8756` (FastAPI, 163 operations on 117 paths) |
| Browser automation | Playwright with Microsoft Edge, headless, 1440 × 900 viewport |
| Classification | Internal — contains security findings and infrastructure details |

> **Redaction notice.** This document does not contain user passwords, `U_Pass` ciphertext, `AdminUsers` password digests, SQL Server credentials, token-signing secrets, password-answer values, or the legacy encryption key material. The key constants are referenced by file (`backend/soul_backend/crypto.py`) and are deliberately not reproduced. Screenshots embedded in this document that show member identifiers have been masked. Bibliographic titles are public catalogue data and are retained as evidence.

# 1. Executive summary

The application in `C:\Users\DELL\Desktop\granthika` is a working, SOUL 3.0-compatible library client built on React 18, Material UI 5, Electron 33, FastAPI, and pyodbc. It talks directly to the existing `SOUL30New1` SQL Server database, reuses the legacy registry configuration, accepts existing SOUL usernames and passwords, and preserves the legacy table schema without a migration, shadow schema, replication job, or data export.

The functional audit covered the login flow, application shell, dashboard, Catalogue, Circulation, Acquisition, Serials Control, Administration, and OPAC. It exercised typing, clearing, reset, validation, dialog lifecycle, tab switching, keyboard order, and table rendering. **71 checks were recorded: 64 passed and 7 failed.** The 7 failing checks map to five distinct defects:

| ID | Severity | Area | Defect | Release impact |
| --- | --- | --- | --- | --- |
| DEF-01 | High | Login | Pressing Enter in the password field does not submit the form | Keyboard users cannot sign in without a mouse; accessibility and daily-use friction |
| DEF-02 | High | Serials Control | The module lands on a non-existent `list` sub-tab, leaving the workspace blank | Serials staff see an empty screen on first open |
| DEF-03 | Medium | Tables | Long values bleed into adjacent columns because every cell is `nowrap` with no overflow handling | Catalogue, Acquisition, and Membership results become hard to read |
| DEF-04 | Low | Library identity | Address and city/PIN strings keep separators when optional components are blank (`Varanasi-`, trailing comma) | Cosmetic, but visible on the login screen and footer |
| DEF-05 | Medium | Circulation | Issue Item is enabled for a suspended or expired member; only the backend rejects the action | Misleading UI and avoidable failed transactions |

None of the defects corrupts data. DEF-01 and DEF-02 should be fixed before a staff pilot; DEF-03 and DEF-05 before circulation and catalogue training; DEF-04 can be included in the same patch.

**Security posture.** The clone fixes the legacy SQL-injection defect in the login path by using parameterized queries and generic authentication errors. It adds signed, expiring bearer tokens and a loopback-only backend. It does **not** fix the legacy password-storage design: `UserDetail.U_Pass` remains reversible AES ciphertext with globally shared key material, and `AdminUsers.Password` remains unsalted MD5. This is a deliberate compatibility decision, not a security claim. The correct next step is a dual-write Argon2id upgrade that lets legacy SOUL and the clone coexist, then retires the reversible column. Until that is complete, all existing SOUL credentials should be treated as compromised and rotated.

**Integration posture.** The database remains the single source of truth. The backend contains no `CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`, or `TRUNCATE` statements. The live database currently exposes 137 base tables, 8 views, and 1,350 columns; 104 application users, 23 groups, 190,402 members, 429,972 unique material records, 603,634 copies, 618 serial titles, 942 subscriptions, and 493 suppliers are served in place. Reopening the legacy client is a valid rollback because the schema and data are untouched.

**Recommendation.** Proceed to a controlled pilot after the five defects are fixed and the deployment hardening in Section 7.6 is applied. Do not describe the product as "secure password storage" until the Argon2id migration is live.

# 2. Scope, method, and constraints

## 2.1 Scope

In scope:

- Login, logout, forgot password, change password, session handling.
- Application shell, drawer navigation, module tabs, help, footer.
- Dashboard KPIs and period toggles.
- Catalogue: in-process search, date filters, reset, title table, MARC book editor, leader template dialog, section tabs.
- Circulation: issue, return, renew, member search, member detail, new member.
- Acquisition: suggestions, orders, dialogs.
- Serials Control: landing state, title entry, section menu.
- Administration: users, add user, system settings, library information.
- OPAC: simple search, reset, result list.
- Database compatibility, authentication code, and deployment security posture by code review.

Out of scope:

- Load, stress, and soak testing.
- Penetration testing, privilege escalation testing, and social engineering.
- Every leaf form in the legacy menu tree; unimplemented leaves open as placeholders by design.
- Print/report output fidelity, barcode hardware, email/SMS delivery, and backup infrastructure.
- Write-path correctness under concurrency. Mutating controls were inspected for enablement and dialog behaviour but were not committed to the production database.

## 2.2 Test environment and method

The backend and Vite frontend were started locally. The backend read the legacy registry key `HKCU\Software\VB and VBA Program Settings\SOUL`, connected to the live database, and served the API on loopback. Playwright drove Microsoft Edge in headless mode at 1440 × 900, using accessible roles and labels so that the audit exercised the same controls a user sees. Screenshots and text dumps were written to `docs/screenshots/`.

The production database was treated as read-only. Authentication (`POST /api/auth/login`) was executed because it does not mutate library data. Password reset was **not** submitted; only the client-side mismatch validation was exercised. Save, delete, issue, return, renew, accession, and import/export commits were not executed.

## 2.3 Limitations

- A UI audit cannot prove the absence of defects in unopened dialogs or rare data states.
- The site database is production-shaped and contains real member records; privacy masking was applied to embedded evidence.
- Results reflect one database snapshot and one Windows environment.
- No performance benchmark was run; statements about responsiveness are qualitative.
- The security review is a code and design review, not an exploit assessment.

# 3. Application overview and architecture

## 3.1 What the application is

The client is a desktop reimplementation of the INFLIBNET SOUL 3.0 library management workstation. It preserves the legacy menu vocabulary, MARC data-entry layout, member and accession workflows, and database identity, while replacing the WPF/.NET presentation layer with a React single-page application inside Electron. A local Python service performs all database access.

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Desktop shell | Electron 33 | Window lifecycle, backend process supervision, loopback origin |
| Presentation | React 18, Material UI 5, Vite 5 | Screens, forms, tables, dialogs, client-side state |
| Local API | FastAPI, Pydantic, Uvicorn | 163 REST operations, validation, auth, serialization |
| Data access | pyodbc 5, custom pool | Parameterized SQL, transactions, type normalization |
| Database | Microsoft SQL Server, `SOUL30New1` | System of record; 137 tables, 8 views |
| Configuration | Windows registry plus environment overrides | Server, database, login, driver, DSN, port, token secret |

![Runtime architecture: Electron renderer, loopback FastAPI service, and the untouched SOUL SQL Server database.](screenshots/architecture.png){width=6.5in}

## 3.2 Process and trust boundaries

1. Electron starts. The renderer loads the React bundle from the packaged `dist` directory or the Vite dev server.
2. Electron checks `GET /api/health` on `127.0.0.1:8756`. If nothing responds, it spawns `python -m uvicorn soul_backend.main:app` with the backend directory as its working directory.
3. The login window is fixed at 350 × 550. After a successful login the main window is created and maximized.
4. The renderer calls the local API with `Authorization: Bearer <token>`. It never opens a SQL connection.
5. FastAPI validates the token, loads the user and group context, checks privilege codes, and executes parameterized SQL through the pool.
6. The pool opens at most 8 connections, rolls back any open transaction on release, and discards broken connections.

The trust boundary is the loopback HTTP interface. The database credential stays in the backend process. This is a material improvement over the legacy design, where every workstation held a full-privilege SQL login. It is not a complete security boundary: any local process that can read the bearer token can call the API until the token expires.

## 3.3 Repository map

| Path | Contents |
| --- | --- |
| `frontend/src` | React application, pages, components, API client, theme, menu model |
| `frontend/electron` | Electron main process, preload bridge, window lifecycle, backend spawn |
| `frontend/dist` | Production renderer bundle |
| `backend/soul_backend` | FastAPI app, routers, database layer, crypto compatibility, security |
| `backend/soul_backend/routers` | Auth, dashboard, members, catalog, circulation, acquisition, serials, admin |
| `docs` | This document, screenshots, comparison plates, diagrams |
| `UI and features` | Legacy security note, redacted audit workbook, legacy captures |
| `users_credentials.xlsx` | Credential inventory used for the audit; excluded from deliverables |

Approximate source size: 21,300 lines of JavaScript/JSX and 6,100 lines of Python. The backend exposes 117 unique paths and 163 operations.

## 3.4 Live data profile

The following values were read from the live database during the audit. They establish that the client is operating at production scale, not against a sample database.

| Entity | Live value |
| --- | --- |
| Members | 190,402 |
| Unique material records (`Location` distinct `RecID`) | 429,972 |
| Copies (`Location` rows) | 603,634 |
| Distinct bibliographic records (`Biblidetails` distinct `RecId`) | 454,137 |
| Serial titles (`s_mst`) | 618 |
| Subscriptions (`s_subscription`) | 942 |
| Suppliers (`s_supplier`) | 493 |
| Application users (`UserDetail`) | 104 |
| Privilege groups (`SGroup`) | 23 |
| Open issue transactions (`t_issue`) | 4,846 |
| Base tables / views / columns | 137 / 8 / 1,350 |

![Dashboard with live aggregate counts. The audit snapshot shows 1,90,402 members and 6,03,633 copies; one new title and copy were accessioned between the screenshot and the inventory query.](screenshots/dashboard.png){width=6.3in}

## 3.5 API surface

| Router group | Paths | Operations | Typical responsibility |
| --- | --- | ---: | --- |
| `auth` | 6 | 6 | Login, identity, password change, security question, reset |
| `dashboard` | 1 | 1 | Aggregate counts and chart periods |
| `members` | 4 | 6 | Member search, profile, issues, privileges, reservations |
| `catalog` | 16 | 20 | Title search, accession register, MARC record, leader templates |
| `circulation` | 38 | 50 | Issue, return, renew, requests, ILL, reports, member desk |
| `acquisition` | 12 | 19 | Suggestions, orders, vendors, budgets, receiving |
| `serials` | 19 | 31 | Titles, subscriptions, check-in, binding, payments |
| `admin` | 20 | 29 | Users, groups, masters, library settings, forms |
| `health` | 1 | 1 | Liveness and version |
| **Total** | **117** | **163** | |

# 4. Core functionality

## 4.1 Module coverage

| Module | Implemented and observed | Legacy parity notes |
| --- | --- | --- |
| Login and account | Branded login, validation, session token, logout, forgot password, change password | Same client-side messages; Enter-to-submit is broken |
| Dashboard | Eight KPI cards, last accessions, Today/Week/Month charts, support contacts | Mirrors the SOUL landing console |
| Catalogue | Title and accession search, date range, result table, MARC book editor, leader templates, import/export, user services, reports | Same MARC blocks, tags, subfields, and leader fields |
| Circulation | Issue, return, renew, member search, member detail, new member, ILL tabs | Same member and item panels; suspended-member gating is client-side weak |
| Acquisition | Suggestions, orders, vendors, budgets, receiving, payment tabs | Same order and request vocabulary |
| Serials Control | Titles, subscriptions, check-in, commercial binding, in-house binding, payment | Default landing is blank; Title Entry works |
| Administration | Users, groups, acquisition/catalogue/circulation/serials masters, library information, update check | 104 users and 23 groups served in place |
| OPAC | Simple search, Boolean search, advanced Boolean, member OPAC, details | Public-facing layout is modern and readable |

## 4.2 Side-by-side UI parity

The comparison plates below place the legacy WPF capture on the left and the new client on the right. They are the strongest evidence that the clone is a reimplementation of the same workflows rather than a generic library product.

![Catalogue list: legacy SOUL 3.0 (left) and new client (right).](screenshots/comparison-catalog.png){width=6.5in}

![Catalogue book editor: the same MARC publisher, physical description, and location blocks in the same order.](screenshots/comparison-book-editor-lower.png){width=6.5in}

![Leader template dialog: field labels, codes, and Save/Save As/Delete actions match.](screenshots/comparison-leader.png){width=6.5in}

## 4.3 Shell and navigation

The drawer is the primary navigation surface. It lists Acquisition, Catalogue, Circulation, Serials Control, OPAC, and Administration, followed by Change Password, Logout, and Exit. Module tabs can be opened, switched, and closed independently, which supports the parallel task switching that library staff expect.

![Drawer navigation with module entries and account actions.](screenshots/menu-drawer.png){width=6.0in}

## 4.4 Search and retrieval behaviour

Catalogue search accepts a title fragment, accession number, and acquisition date range. Results show record ID, title, author, accession numbers, copies, acquisition date, and status; clicking a row loads the MARC editor. OPAC offers simple, Boolean, advanced Boolean, and member scopes; result cards show availability and a details action. Member search supports name, code, and related search-by modes, with paging and a member detail dialog.

![OPAC result list with availability badges and detail actions.](screenshots/opac-results.png){width=6.2in}

# 5. UI interaction audit

## 5.1 Result summary

| Group | Checks | Pass | Fail |
| --- | ---: | ---: | ---: |
| Authentication and account | 17 | 16 | 1 |
| Shell and navigation | 7 | 6 | 1 |
| Dashboard | 3 | 3 | 0 |
| Catalogue | 11 | 10 | 1 |
| Circulation | 15 | 13 | 2 |
| Acquisition | 6 | 5 | 1 |
| Serials Control | 3 | 2 | 1 |
| Administration | 6 | 6 | 0 |
| OPAC | 3 | 3 | 0 |
| **Total** | **71** | **64** | **7** |

Severity is assigned to the five root causes, not to each duplicate symptom. DEF-03 accounts for three failing checks because the same table component is used in three modules.

## 5.2 Authentication and account checks

| ID | Check | Result | Evidence or note |
| --- | --- | --- | --- |
| AU-01 | Login screen renders branding, library name, and footer | Pass | `login.png` |
| AU-02 | Blank user name is blocked with a message | Pass | "Please enter user name." |
| AU-03 | Blank password is blocked with a message | Pass | "Please enter the password..." |
| AU-04 | User name accepts and retains typed text | Pass | Typed probe retained exactly |
| AU-05 | User name clears with Ctrl+A then Backspace | Pass | Value empty, floating label returned |
| AU-06 | Password input masks text and retains value | Pass | Masked field accepted input |
| AU-07 | Password clears with repeated Backspace | Pass | Value and label state reset |
| AU-08 | Wrong credentials are rejected with a generic message | Pass | "Please verify user name or password." |
| AU-09 | Enter in the password field submits login | **Fail** | DEF-01; click works, Enter does nothing |
| AU-10 | LOGIN click accepts valid SOUL credentials | Pass | Dashboard loaded with live data |
| AU-11 | Tab order is user name → password → LOGIN | Pass | Focus sequence captured |
| AU-12 | Logout opens a confirmation dialog | Pass | "Do you want to log out..." |
| AU-13 | Confirmed logout returns to login with empty fields | Pass | Both inputs empty |
| AU-14 | Forgot-password lookup returns the security question | Pass | `forgot-password.png` |
| AU-15 | Reset validates password confirmation | Pass | Mismatch message displayed |
| AU-16 | Forgot-password dialog resets on close and reopen | Pass | No user, answer, or question retained |
| AU-17 | Change-password field clears with Ctrl+A then Delete | Pass | No ghost value |

![Forgot Password dialog. The audit exercised lookup and mismatch validation but did not submit a password reset.](screenshots/forgot-password.png){width=5.6in}

## 5.3 Shell and navigation checks

| ID | Check | Result | Evidence or note |
| --- | --- | --- | --- |
| SH-01 | Drawer opens and lists all modules and account actions | Pass | `menu-drawer.png` |
| SH-02 | Module tabs open, switch, and close without losing the shell | Pass | Catalogue, Circulation, Acquisition, Serials, Administration, OPAC |
| SH-03 | Home button returns to the dashboard | Pass | Live KPI cards reloaded |
| SH-04 | Help dialog opens and closes | Pass | `help-dialog.png` |
| SH-05 | Footer shows version, edition, user, and library | Pass | "Ver. 3.0.4 · Limited Edition" |
| SH-06 | Library address handles blank optional components | **Fail** | DEF-04; "Varanasi-" and trailing comma |
| SH-07 | Session survives module switching and refresh of module data | Pass | Token reused by API client |

## 5.4 Dashboard checks

| ID | Check | Result | Evidence or note |
| --- | --- | --- | --- |
| DB-01 | Eight KPI cards render live counts | Pass | `dashboard.png` |
| DB-02 | Today, Week, and Month tabs change chart values | Pass | Ring values changed |
| DB-03 | Last accessions and support contact cards render | Pass | Five accessions and two support cards |

## 5.5 Catalogue checks

| ID | Check | Result | Evidence or note |
| --- | --- | --- | --- |
| CT-01 | In-Process title search returns rows | Pass | `catalog-search-results.png` |
| CT-02 | Reset clears title, accession, and date fields | Pass | All fields empty |
| CT-03 | Date fields accept and clear typed values | Pass | ISO date accepted; Ctrl+A/Backspace cleared |
| CT-04 | Long titles stay inside their column | **Fail** | DEF-03; title overprints Author and Accession |
| CT-05 | Book editor renders MARC sections | Pass | Title Statement through Location |
| CT-06 | Leader dialog opens with template details | Pass | `comparison-leader.png` |
| CT-07 | Editor text inputs clear completely | Pass | Sampled six enabled inputs |
| CT-08 | Import/Export section renders | Pass | Section panel loaded |
| CT-09 | User Services section renders | Pass | Section panel loaded |
| CT-10 | Reports section renders | Pass | Section panel loaded |
| CT-11 | Book, Theses, and Data Operation panels render | Pass | Book editor and related panels exercised |

## 5.6 Circulation checks

| ID | Check | Result | Evidence or note |
| --- | --- | --- | --- |
| CI-01 | Issue tab renders member and item panels | Pass | `circulation-issue-loaded-redacted.png` |
| CI-02 | Member code accepts and clears | Pass | Ctrl+A/Backspace |
| CI-03 | Accession number accepts and clears | Pass | Ctrl+A/Delete |
| CI-04 | Load populates member profile | Pass | Name, category, status, privileges |
| CI-05 | Load populates item details | Pass | Title, author, accession, status |
| CI-06 | Issue is disabled until member and item are loaded | Pass | Button enablement observed |
| CI-07 | Suspended or expired member blocks issue in the UI | **Fail** | DEF-05; button enabled, backend rejects |
| CI-08 | Return tab handles an unknown accession gracefully | Pass | User-facing error, no crash |
| CI-09 | Renew tab renders | Pass | Renewal panel loaded |
| CI-10 | Membership search returns rows | Pass | 132 members for "Aarti" |
| CI-11 | Membership Clear resets query and result state | Pass | Empty query, no rows, empty-state text |
| CI-12 | Member detail dialog opens and tabs switch | Pass | Current Issues, Privileges, Reservations |
| CI-13 | New Member text field clears | Pass | First Name cleared |
| CI-14 | New Member dialog resets ghost data on reopen | Pass | Blank form, default status |
| CI-15 | Membership result table contains long values | **Fail** | DEF-03; department and designation collide |

![Suspended member with an enabled Issue Item button. Member identifiers have been masked by the auditor.](screenshots/circulation-issue-loaded-redacted.png){width=6.3in}

## 5.7 Acquisition checks

| ID | Check | Result | Evidence or note |
| --- | --- | --- | --- |
| AQ-01 | Module loads with suggestions, orders, accessioning, payment | Pass | KPI strip and tabs |
| AQ-02 | Orders view lists purchase orders | Pass | `acquisition-orders.png` |
| AQ-03 | New Order dialog opens and Cancel closes it safely | Pass | No order created |
| AQ-04 | Suggestions view renders | Pass | Request list and actions |
| AQ-05 | New Request dialog opens; title field clears | Pass | Ctrl+A/Backspace |
| AQ-06 | Request and order tables contain long text | **Fail** | DEF-03; vendor and title values cross columns |

## 5.8 Serials Control checks

| ID | Check | Result | Evidence or note |
| --- | --- | --- | --- |
| SE-01 | Module loads with title, subscription, supplier KPIs | Pass | 618 titles, 942 subscriptions, 493 suppliers |
| SE-02 | Default landing renders a usable panel | **Fail** | DEF-02; blank workspace and MUI warning |
| SE-03 | Title Entry tab renders the title form | Pass | `serials-title-entry.png` |

![Serials Control landing state: header and KPI cards render, but no sub-tab panel is selected.](screenshots/serials.png){width=6.3in}

## 5.9 Administration checks

| ID | Check | Result | Evidence or note |
| --- | --- | --- | --- |
| AD-01 | Users grid lists all 104 accounts | Pass | User, group, library, contact columns |
| AD-02 | Add User dialog opens with grouped fields | Pass | `add-user-dialog-cropped.png` |
| AD-03 | Add User field clears with Ctrl+A then Delete | Pass | User Name empty |
| AD-04 | Add User dialog resets state on reopen | Pass | No ghost user name |
| AD-05 | System Settings and Library Information load | Pass | Library form populated |
| AD-06 | Library Name field clears and restores | Pass | Original value restored without saving |

![Add User dialog isolated from the account grid. No account was created.](screenshots/add-user-dialog-cropped.png){width=5.4in}

## 5.10 OPAC checks

| ID | Check | Result | Evidence or note |
| --- | --- | --- | --- |
| OP-01 | Simple search returns result cards | Pass | `opac-results.png` |
| OP-02 | Reset clears the query and results | Pass | Empty search field and empty state |
| OP-03 | Simple, Boolean, advanced Boolean, and member tabs render | Pass | Public search layout |

## 5.11 Mutating controls: inspected, not committed

The following controls were opened or observed, but their commit actions were deliberately not executed against production. Their presence, enablement, validation, and cancel behaviour are covered by the audit; successful write behaviour is not claimed.

| Control | Inspection performed | Commit executed |
| --- | --- | --- |
| Login | Real credentials, token issued | Yes (authentication only) |
| Forgot Password reset | Lookup and mismatch validation | No |
| Change Password save | Dialog and field clearing | No |
| Add User save | Dialog, required fields, ghost reset | No |
| New Member save | Dialog, defaults, field clearing | No |
| Issue Item | Enablement and backend gate | No |
| Receive Item | Unknown-accession error path | No |
| Renew Item | Panel and loaded item state | No |
| New Order save | Dialog and cancel | No |
| New Request save | Dialog and title clearing | No |
| Delete user/member/order | Buttons observed | No |
| Import/Export commit | Screen observed | No |

## 5.12 Defect analysis and fixes

### DEF-01 — Enter does not submit the login form

**Observed.** With valid credentials in both fields, pressing Enter while focused in the password field leaves the login screen unchanged. Clicking LOGIN succeeds.

**Root cause.** The `<form>` contains the two inputs but the LOGIN button is rendered outside it. The form has two text controls and no submit button inside it, so the browser's implicit-submission algorithm does not fire. The button also has no `type="submit"` and no `form` association.

**Fix.** Associate the existing button with the form and remove the duplicate click handler:

```jsx
<form id="soul-login-form" className="login-form" onSubmit={submit}>
  {/* user name and password fields */}
</form>

<Button
  type="submit"
  form="soul-login-form"
  className="login-button"
  variant="contained"
  disabled={busy}
>
  {busy ? <CircularProgress size={18} color="inherit" /> : 'LOGIN'}
</Button>
```

Add a re-entry guard at the top of `submit`:

```jsx
const submit = async (event) => {
  event.preventDefault()
  if (busy) return
  // validation and api.login(...)
}
```

**Acceptance test.** Pressing Enter in either field with valid credentials logs in exactly once; pressing Enter with blank fields shows the same validation as clicking LOGIN.

### DEF-02 — Serials Control lands on a blank sub-tab

**Observed.** Opening Serials Control selects the "Titles" section but no panel. The browser console reports that the Tabs `value` `"list"` does not match any child value. The valid title sub-tabs are `entry`, `update`, `marc`, `article`, and `reports`.

**Root cause.** `useState('list')` at `frontend/src/pages/Serials.jsx` line 2453. No render condition matches `list`, so the content area is empty.

**Fix.** Initialize from the menu model and guard against unknown values:

```jsx
const firstSubTab = SUBTABS.titles?.[0]?.value ?? 'entry'
const [subTab, setSubTab] = useState(firstSubTab)

useEffect(() => {
  const valid = (SUBTABS[section] || []).some((item) => item.value === subTab)
  if (!valid) setSubTab(SUBTABS[section]?.[0]?.value ?? '')
}, [section, subTab])
```

**Acceptance test.** Fresh open shows Title Entry; every section change selects its first valid sub-tab; no MUI value warning appears.

### DEF-03 — Long values bleed into adjacent table columns

**Observed.** In Catalogue results, a long title overprints the Author and Accession columns. Membership results show department and designation collisions. Acquisition request/order rows show the same behaviour.

**Root cause.** `SimpleTable` applies `whiteSpace: 'nowrap'` to every cell in `frontend/src/components/common.jsx` (line 56) but does not constrain width, hide overflow, or ellipsize. The browser expands the text beyond the cell box instead of clipping it.

**Fix.** Clamp and ellipsize with a native tooltip:

```jsx
const cellText = (row, column) =>
  row[column.key] === null || row[column.key] === undefined
    ? '—'
    : String(row[column.key]).trim() || '—'

<TableContainer
  component={Paper}
  elevation={0}
  sx={{ border: '1px solid #e0e0e0', borderRadius: 1, maxHeight }}
>
  <Table stickyHeader size={dense ? 'small' : 'medium'}>
    {/* header cells unchanged */}
    <TableBody>
      {rows.map((row, index) => (
        <TableRow key={keyFor(row, index)} hover>
          {columns.map((column) => (
            <TableCell
              key={column.key}
              align={column.align || 'left'}
              title={column.render ? undefined : cellText(row, column)}
              sx={{
                maxWidth: column.maxWidth ?? 280,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {column.render ? column.render(row) : cellText(row, column)}
            </TableCell>
          ))}
        </TableRow>
      ))}
    </TableBody>
  </Table>
</TableContainer>
```

For columns that must wrap (for example a long title that should occupy two lines), set `whiteSpace: 'normal'` and `overflowWrap: 'anywhere'` on that column instead of ellipsizing.

**Acceptance test.** The longest title in the first page of results does not overlap the next column; hovering the cell exposes the full value; column widths remain stable while paging.

### DEF-04 — Address separators survive missing components

**Observed.** The login footer shows `Varanasi-` because `PIN` is empty, and the address string keeps an unconditional comma when `Addr2` is empty, leaving a dangling separator. The generated strings are `f"{addr1},{addr2}"` and `f"{city}-{pin}"` in `backend/soul_backend/routers/auth.py`.

**Fix.** Join only non-empty parts:

```python
def join_parts(*parts: str, sep: str = ", ") -> str:
    return sep.join(p.strip() for p in parts if p and p.strip())

address = join_parts(addr1, addr2)
citypin = (
    f"{city.strip()}-{pin.strip()}"
    if city.strip() and pin.strip()
    else (city.strip() or pin.strip())
)
```

**Acceptance test.** With any combination of blank address, city, and PIN, the output has no leading, trailing, or doubled separators.

### DEF-05 — Issue button enabled for a suspended member

**Observed.** A member with status "Suspended" and validity ending in 2018 loads successfully. The item loads as available. The Issue Item button becomes enabled. The backend rejects the issue, so no bad transaction is written, but the UI invites a failing action.

**Root cause.** `canIssue` in `frontend/src/pages/Circulation.jsx` checks only that a member object and an available item exist. It does not check `mem_status` or `mem_effctupto`.

**Fix.** Mirror the backend eligibility rule and explain the block inline:

```jsx
const today = new Date()
today.setHours(0, 0, 0, 0)

const memberEligible = Boolean(
  member &&
  String(member.mem_status || '').toUpperCase() === 'A' &&
  (!member.mem_effctupto || new Date(member.mem_effctupto) >= today)
)

const canIssue = Boolean(
  memberEligible &&
  item &&
  ['AV', 'AR'].includes(String(item.Status || ''))
)

{!memberEligible && member ? (
  <Alert severity="warning">
    This member is suspended or expired and cannot borrow items.
  </Alert>
) : null}
```

**Acceptance test.** Suspended and expired members show a disabled button and an explanation; active members with available items retain the current behaviour.

## 5.13 Things that passed and are worth keeping

- Every sampled text input accepted, retained, and cleared text with Ctrl+A/Backspace or Ctrl+A/Delete.
- The login, forgot-password, new-member, add-user, member-editor, and acquisition dialogs did not retain ghost data after close and reopen.
- Date fields accepted typed ISO dates and cleared cleanly.
- Member search Clear, catalogue Reset, and OPAC Reset restored genuine empty states rather than stale rows.
- Logout cleared the session fields and returned to the login window.
- Tab order on the login screen is logical.
- Async failures produced visible, human-readable messages; the unknown-accession return path did not crash the module.

# 6. Legacy SOUL 3.0 limitations

The legacy client is a substantial library system, but its architecture creates costs that the new client can remove without changing the data model.

| Legacy constraint | Operational impact | New client response |
| --- | --- | --- |
| WPF/.NET Windows desktop only | Every workstation needs the client and its runtime; no browser access | Electron today; the React renderer can be served as a web client later |
| Settings in per-user registry | Each profile carries server, database, and SQL credentials | Same registry is read for compatibility, with environment overrides for managed deployment |
| Full-privilege `sa` login in registry | A workstation compromise exposes the whole database | Backend centralizes access, but the inherited `sa` credential must still be replaced |
| SQL string concatenation in login | Username field is an injection point | Parameterized queries in the clone |
| Reversible password ciphertext | Anyone with client and table access can recover passwords | Compatibility retained; Argon2id dual-write is the planned fix |
| Unsalted MD5 in `AdminUsers` | Fast offline cracking if the table leaks | Not used by the clone's login path; must be retired before web admin exposure |
| No lockout, expiry, status, or auth audit | Cannot suspend accounts centrally or attribute failed logins | Planned hardening; not yet implemented |
| Duplicate privileged identities and `999` wildcard | Broad, hard-to-audit permissions | Group model preserved; wildcard remains for compatibility |
| Monolithic forms and dense tables | High training cost and small-screen friction | Same vocabulary, modern layout, responsive tables (with DEF-03 to fix) |
| No public API | Integrations and custom reports require direct SQL | 163 REST operations on 117 paths |
| No migration path to modern systems | Koha/Evergreen adoption implies extract, transform, load, and downtime | Same schema, zero migration, reversible coexistence |

The practical conclusion is that the expensive part of a library-system replacement is not the UI; it is the data migration and the retraining. This project removes both.

# 7. Security and password-storage review

## 7.1 Bottom line

The clone is **more secure than the legacy client in transport and query construction**, and **equally weak in password storage** because it must remain compatible. The legacy design should be treated as compromised:

- Passwords are reversible, not hashed.
- The key material is embedded in the client and shared by every account.
- The SQL Server `sa` credential is stored in plaintext in the registry.
- The legacy login query is injectable.
- There is no lockout, expiry, MFA, or authentication audit trail.
- A second admin store uses unsalted MD5.

The clone's compatibility layer reproduces the legacy cipher so that 104 existing accounts keep working. That is a migration strategy, not a security fix. Section 7.5 defines the upgrade that removes the weakness without a flag day.

## 7.2 How legacy SOUL stores passwords

![Credential compatibility: legacy encryption path, clone login path, and the proposed Argon2id target state.](screenshots/password-flow.png){width=6.5in}

The legacy client derives a 256-bit key from a hard-coded passphrase and salt using PBKDF2-HMAC-SHA1 with two iterations, encrypts the password with AES-256-CBC using a fixed IV and PKCS#7 padding, and stores the Base64 result in `UserDetail.U_Pass`. Values observed in the site database are 24 Base64 characters, a length consistent with one padded 16-byte AES block. Login decrypts the stored value and compares it with the typed password after trimming and case-folding.

The clone implements the identical algorithm in `backend/soul_backend/crypto.py`. The constants are intentionally omitted here:

```python
# backend/soul_backend/crypto.py — values redacted in this document
_PASSPHRASE = b"<redacted>"
_SALT = b"<redacted>"
_ITERATIONS = 2
_KEY_LENGTH = 32
_IV = b"<redacted>"

_KEY = hashlib.pbkdf2_hmac("sha1", _PASSPHRASE, _SALT, _ITERATIONS, _KEY_LENGTH)

def password_matches(stored: str, entered: str) -> bool:
    try:
        return decrypt_password(stored).strip().casefold() == entered.strip().casefold()
    except Exception:
        return False
```

Why this is weak:

1. **Reversible storage.** A password should be a one-way, salted, deliberately slow hash. Here the client must decrypt, so anyone with the client and table access can do the same.
2. **Hard-coded key material.** The passphrase, salt, and IV are in the assembly and now in the Python source. The encryption key is effectively public.
3. **No per-user salt.** Identical passwords produce identical ciphertext; one recovered key opens every row.
4. **Two PBKDF2 iterations.** This adds almost no cost to an offline attack.
5. **Case-insensitive comparison.** Trimming and case-folding shrink the effective keyspace and make `Password` and `password` equivalent.
6. **Second weak store.** `AdminUsers.Password` is unsalted 32-character MD5.
7. **No lifecycle controls.** There is no disabled flag, failed-attempt counter, lockout, last-login timestamp, or audit log.
8. **Duplicate privileged accounts.** `SuperUser` and `superuser` both exist, and group 1 carries the `999` wildcard privilege.

## 7.3 What the clone fixes, inherits, and adds

| Finding | Legacy status | Clone status | Assessment |
| --- | --- | --- | --- |
| SQL injection in login | Present | Fixed | Parameterized `WHERE U_Name = ?`; generic error |
| Password storage | Reversible AES | Inherited for compatibility | Critical until Argon2id migration |
| Hard-coded crypto material | Present | Inherited in `crypto.py` | Critical until migration |
| `sa` SQL login in registry | Present | Inherited by config reader | Critical until rotated and least-privileged |
| Unsalted MD5 admin store | Present | Untouched, outside login path | High; retire before web admin |
| Lockout, expiry, MFA, auth audit | Absent | Absent | High gap |
| Security questions | Present, weak | Reproduced | High; replace with single-use reset tokens |
| Session handling | None (desktop trust) | HMAC-SHA256 token, 12-hour TTL | Improvement, but no server-side revocation |
| Token secret | Not applicable | Built-in development default | High if not overridden in production |
| CORS | Not applicable | `allow_origins=["*"]` with credentials | Medium; restrict to the packaged origin |
| Renderer isolation | Not applicable | `contextIsolation: true`, `nodeIntegration: false`, `sandbox: false` | Good baseline; enable sandbox and add CSP |
| Local transport | Direct SQL from workstation | HTTP/JSON on loopback | Better, but bearer token is readable by local processes |
| Logout | Closes the app | Client discards token | Token remains valid until expiry |
| Database privilege | `sa` | Same inherited login | Use a dedicated least-privilege account |
| Password reset throttle | None | None | Add rate limiting and audit |

**Important distinction.** "Parameterized SQL" means the clone does not reproduce the legacy injection defect, but the presence of a parameterized query does not make the stored password safe. Both statements must appear together in any customer-facing material.

## 7.4 Authentication flow in the clone

The login endpoint trims the username, rejects blank fields, fetches one row by parameter, verifies the compatibility cipher, loads the user/group context, and issues an HMAC-signed token. Errors are deliberately generic:

```python
@router.post("/login")
def login(body: LoginBody):
    username = body.username.strip()
    if not username:
        raise HTTPException(status_code=400, detail=BLANK_USERNAME)

    password = body.password.strip()
    if not password:
        raise HTTPException(status_code=400, detail=BLANK_PASSWORD)

    with db() as conn:
        row = fetchone(
            conn,
            "SELECT TOP 1 UserId, U_Name, U_Pass, GroupID FROM UserDetail "
            "WHERE U_Name = ? ORDER BY UserId",
            (username,),
        )
        if not row or not password_matches(row.get("U_Pass") or "", password):
            raise HTTPException(status_code=401, detail=BAD_LOGIN)

        user = user_context(row["U_Name"])
        if not user:
            raise HTTPException(status_code=401, detail=BAD_LOGIN)

        library = get_library(conn)

    return {"token": make_token(row["U_Name"]), "user": user, "library": library}
```

The token is a compact HMAC-SHA256 envelope with a 12-hour expiry and constant-time signature comparison. The user context is cached for 30 seconds and invalidated on user or group changes. Privilege checks accept `999` as a wildcard to preserve legacy group semantics.

## 7.5 Recommended password upgrade: Argon2id dual-write

The upgrade must satisfy two constraints at once:

- Existing users keep their current password.
- The legacy SOUL client must continue to work during coexistence.

Replacing `U_Pass` with Argon2 would break the legacy client. The safe pattern is to **add** a side table, verify Argon2 when present, fall back to the legacy cipher, and write both on successful login. No existing SOUL table is altered.

Suggested side table (additive, ignored by legacy SOUL):

| Column | Purpose |
| --- | --- |
| `UserId` | Primary key, foreign key to `UserDetail.UserId` |
| `Algo` | `argon2id` |
| `Hash` | Encoded Argon2id hash with salt and parameters |
| `Params` | JSON copy of time, memory, parallelism for future rehashing |
| `UpdatedAt` | UTC timestamp of the last credential write |
| `LegacyUntil` | Optional date after which the legacy row may be retired |

Reference implementation:

```python
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

ph = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=4)

def verify_login(conn, user_id: int, legacy_cipher: str, entered: str) -> bool:
    row = fetchone(
        conn,
        "SELECT Hash FROM SoulAuthCredential WHERE UserId = ?",
        (user_id,),
    )

    if row and row["Hash"]:
        try:
            ph.verify(row["Hash"], entered)
        except (VerifyMismatchError, InvalidHashError):
            return False
        if ph.check_needs_rehash(row["Hash"]):
            execute(
                conn,
                "UPDATE SoulAuthCredential SET Hash = ?, UpdatedAt = SYSUTCDATETIME() "
                "WHERE UserId = ?",
                (ph.hash(entered), user_id),
            )
            conn.commit()
        return True

    if not password_matches(legacy_cipher, entered):
        return False

    new_hash = ph.hash(entered)
    updated = execute(
        conn,
        "UPDATE SoulAuthCredential SET Algo = ?, Hash = ?, UpdatedAt = SYSUTCDATETIME() "
        "WHERE UserId = ?",
        ("argon2id", new_hash, user_id),
    )
    if updated == 0:
        execute(
            conn,
            "INSERT INTO SoulAuthCredential (UserId, Algo, Hash, UpdatedAt) "
            "VALUES (?, ?, ?, SYSUTCDATETIME())",
            (user_id, "argon2id", new_hash),
        )
    conn.commit()
    return True
```

Rollout:

1. Create the side table in a maintenance window; no SOUL table changes.
2. Deploy the clone with a feature flag: verify Argon2 first, fall back to legacy, dual-write on success.
3. Let active users migrate naturally at login; reset dormant accounts through the help desk.
4. Keep legacy SOUL working throughout because `U_Pass` is still updated on password change.
5. After the legacy client is retired and the rollback window closes, stop writing `U_Pass`, force a reset for stragglers, and drop the legacy ciphertext path.
6. Record the migration state in an audit table and monitor the count of legacy-only rows.

Parameter guidance: OWASP's minimum Argon2id configuration is 19 MiB, t=2, p=1; the 64 MiB, t=3, p=4 setting above is stronger and reasonable for a desktop/server deployment. Benchmark on the actual host before fixing parameters.

## 7.6 Deployment hardening before pilot

Priority 0 — required before any production write:

- Rotate the SQL Server login and every SOUL application password.
- Replace the `sa` connection with a dedicated least-privilege login limited to the required tables and operations.
- Set a unique `SOUL_CLONE_SECRET` per installation; never ship the built-in development default.
- Store the database secret with DPAPI or a managed secret store; remove plaintext registry passwords where the legacy client permits.
- Restrict CORS to the packaged Electron origin and the development origin only.
- Add login rate limiting and a failed-attempt lockout with an audit record.
- Add an authentication audit log: timestamp, username, result, source, and session identifier.
- Enable Electron `sandbox: true`, keep `contextIsolation: true`, and add a restrictive Content-Security-Policy.
- Serve the renderer over a custom protocol or `file://` in production, not an open HTTP origin.

Priority 1 — within 90 days:

- Ship the Argon2id dual-write migration.
- Add MFA for SuperUser and administrative groups.
- Replace security questions with time-limited, single-use reset tokens.
- Retire `AdminUsers.Password` or migrate it to Argon2id before exposing web administration.
- Encrypt SQL traffic and validate the server certificate (`Encrypt=yes; TrustServerCertificate=no`).
- Add server-side token revocation and a shorter access-token TTL with refresh.
- Remove duplicate case-variant privileged accounts and review group-1 membership.

Priority 2 — continuous:

- Dependency scanning for npm and Python packages.
- Signed installers and signed updates.
- Backup and restore drills for the database.
- Monitoring for repeated failures, unusual login times, and new group-1 membership.
- Annual review of privilege codes and the `999` wildcard.

## 7.7 Handling of secrets in this document

The legacy key constants, SQL credentials, token secret, password values, security answers, and password digests are not reproduced. The code snippets show the control flow and redact only the secret literals. The full key material remains in `backend/soul_backend/crypto.py` for compatibility and should be removed when the Argon2id migration completes. The redacted audit workbook remains the authoritative inventory of accounts and findings without secrets.

# 8. Same-schema database integration

## 8.1 Design principle

The clone is a new client for an existing database, not a new database with a compatibility layer. It reads the same registry key as the legacy client, connects to the same SQL Server database, and reads and writes the same tables with the same identity columns. There is no migration, no shadow schema, no replication, no export/import, and no dual-write of business data.

The backend contains no schema-changing SQL. A repository search for `CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`, `CREATE SCHEMA`, `sp_rename`, and `TRUNCATE` returns no matches. The only optional schema addition in this document is the Argon2id side table, which is a security upgrade and is ignored by legacy SOUL; it is not required for the drop-in mode.

## 8.2 Compatibility proof

| Requirement | Implementation | Evidence |
| --- | --- | --- |
| Same server and database | Registry `HKCU\Software\VB and VBA Program Settings\SOUL`; env overrides | `config.py` |
| Same SQL login | Registry values read; dedicated login recommended | `config.py` |
| Same identity | `UserDetail.U_Name`, `UserId`, `GroupID`, `LibID` preserved | `security.py`, `auth.py` |
| Same password | Legacy cipher reproduced; `U_Pass` unchanged | `crypto.py` |
| Same privileges | `SGroup.PrivilegeList`, colon-separated codes, `999` wildcard | `security.py` |
| Same library identity | `m_libinfo` read in place | `auth.py` |
| Same bibliographic data | `Biblidetails`, `Location`, `Accession`-related tables read in place | `catalog.py` |
| Same circulation data | `t_issue`, member and item tables used directly | `circulation.py` |
| Same acquisitions and serials | `a_request`, orders, `s_mst`, `s_subscription`, suppliers | `acquisition.py`, `serials.py` |
| No schema writes | No DDL in backend | Repository search |
| Reversible cutover | Legacy client still opens the same database | Architecture |

## 8.3 Live schema scale

| Metric | Value |
| --- | ---: |
| Base tables | 137 |
| Views | 8 |
| Columns | 1,350 |
| Bibliographic rows in `Biblidetails` | 7,156,799 |
| Distinct bibliographic records | 454,137 |
| Inventory rows in `Location` | 603,634 |
| Members | 190,402 |
| Users / groups | 104 / 23 |

## 8.4 Key tables used by the client

| Domain | Tables |
| --- | --- |
| Identity and access | `UserDetail`, `SGroup`, `ThemeSettings` |
| Library profile | `m_libinfo` |
| Members | `m_member`, `vmember`, member category and privilege tables |
| Catalogue | `Biblidetails`, `Location`, `a_accession`, accession type tables |
| Circulation | `t_issue`, `t_otherIssue`, `t_bookbankissue`, ILL tables |
| Acquisition | `a_request`, order and vendor tables, budget tables |
| Serials | `s_mst`, `s_subscription`, `s_supplier`, check-in, binding, payment tables |
| Administration | users, groups, masters, forms, system settings |

Column names are legacy and inconsistent by modern convention (`U_Name`, `mem_cd`, `RecId`, `p852`). The clone maps them at the API boundary and returns JSON names that the React pages consume; the database is never renamed or normalized.

## 8.5 Connection and pool implementation

The backend reads registry subkeys and values, supports environment overrides, chooses an installed ODBC driver, and builds a connection string. It never logs the password.

```python
REG_PATH = r"Software\VB and VBA Program Settings\SOUL"

def get_settings() -> Settings:
    reg = _read_registry()
    cs = reg.get("Connection String/ConnectionString", "")
    parsed = _parse_connection_string(cs)

    server = (
        os.getenv("SOUL_DB_SERVER")
        or reg.get("Server IP/serverip")
        or parsed.get("server")
        or ""
    )
    database = os.getenv("SOUL_DB_NAME") or parsed.get("database") or "SOUL30New1"
    username = (
        os.getenv("SOUL_DB_USER")
        or reg.get("User Name/UserName")
        or parsed.get("uid")
        or "sa"
    )
    password = (
        os.getenv("SOUL_DB_PASSWORD")
        or reg.get("Password/Password")
        or parsed.get("pwd")
        or ""
    )
    dsn = (
        os.getenv("SOUL_DB_DSN")
        or reg.get("ODBC Data Source Name/ODBCDataSourceName")
        or None
    )
    # driver selection omitted
```

The pool is bounded at eight connections by default. Connections are checked out exclusively, and release always rolls back:

```python
@contextmanager
def db():
    conn = _pool.acquire()
    try:
        yield conn
    finally:
        _pool.release(conn)

def release(self, conn):
    broken = self._closed
    if not broken:
        try:
            conn.rollback()
        except Exception:
            broken = True
    if broken:
        conn.close()
        return
    self._free.put_nowait(conn)
```

Every helper passes parameters separately from SQL:

```python
def fetchone(conn, sql, params=()):
    cur = conn.cursor()
    try:
        cur.execute(sql, tuple(params))
        row = cur.fetchone()
        return row_to_dict(cur, row) if row is not None else None
    finally:
        cur.close()
```

## 8.6 Transaction pattern for writes

Reads use the pool directly. Writes execute one or more statements and commit explicitly; any exception leaves the transaction uncommitted, and the pool rolls it back on release.

```python
with db() as conn:
    updated = execute(
        conn,
        "UPDATE m_member SET mem_name = ?, mem_status = ? WHERE mem_cd = ?",
        (name, status, member_code),
    )
    if updated == 0:
        raise HTTPException(status_code=404, detail="Member not found.")
    conn.commit()
```

Guidelines for production:

- Keep the transaction short; do not call external services inside it.
- Validate all required fields before opening the transaction.
- Use the database's constraints and triggers as the final authority; the clone does not disable them.
- Return the committed row or a fresh read after commit so the UI never displays optimistic data that was rolled back.
- Use `SYSUTCDATETIME()` for audit timestamps, not client clocks.

## 8.7 Compatibility risks to manage

| Risk | Mitigation |
| --- | --- |
| Concurrent edits by legacy and clone | Pilot in separate functional areas; add a rowversion or last-write check before broad coexistence |
| Date, decimal, and binary serialization | `database.py` normalizes `Decimal`, `date`/`datetime`, and `bytes`; test reports that expect legacy formatting |
| Collation and case sensitivity | User lookups use the database collation; legacy case-insensitive password comparison is explicit |
| Stored procedures and triggers | Keep them enabled; test high-volume issue/return paths |
| Schema drift from vendor patches | Freeze a schema contract test and compare `INFORMATION_SCHEMA` before each release |
| Long-running reports | Use the configured 120-second query timeout and paginate where possible; do not block the pool |
| Connection exhaustion | Pool size 8 with a 20-second wait; monitor `pool_status()` and raise only with database evidence |
| Credential rotation | Externalize the secret before rollout; never bake it into the installer |

## 8.8 Zero-migration checklist

- [x] No extract, transform, or load step.
- [x] No new database or schema for core data.
- [x] Existing user IDs, passwords, groups, and privileges preserved.
- [x] Existing member, catalogue, circulation, acquisition, and serials rows served in place.
- [x] Existing reports and triggers continue to see the same data.
- [x] Legacy client remains a valid rollback.
- [x] Backend uses parameterized SQL and explicit transactions.
- [x] Read-only audit left production data unchanged.

# 9. Drop-in replacement strategy

## 9.1 Positioning

The product should be positioned as a **modern client for the existing SOUL database**, not as a database replacement. That framing is technically accurate, commercially differentiated, and operationally safer: the library keeps its data, its classifications, its accession numbers, and its trained workflows, while gaining a maintainable UI and an API.

## 9.2 Phased rollout

| Phase | Duration | Activities | Exit criteria |
| --- | --- | --- | --- |
| 0. Baseline | Complete | Read-only audit, schema inventory, security note, screenshots | Signed baseline and known-defect list |
| 1. Fix and package | 1–2 weeks | Fix DEF-01 to DEF-05; add regression tests; set production secret; restrict CORS; bundle Python runtime; sign installer | All 71 checks pass; installer runs on a clean Windows VM |
| 2. Staging | 1 week | Restore a recent database copy; run catalogue, circulation, acquisition, serials, admin, OPAC smoke tests; compare counts and reports | No data divergence; performance acceptable |
| 3. Pilot | 2–4 weeks | 5–15 staff across circulation and catalogue; legacy remains available; daily reconciliation of issued items and new members | No P1 incidents; defect backlog under control; staff sign-off |
| 4. Broader rollout | 2–4 weeks | Department-by-department install; training; help desk runbook; monitoring | 80% of active staff migrated; rollback drill passed |
| 5. Legacy retirement | After security migration | Argon2id live; legacy `U_Pass` writes stopped; legacy client removed | Security sign-off; backup and audit evidence retained |

## 9.3 Coexistence rules

- Both clients may read the same database at the same time.
- During the pilot, avoid editing the same member or bibliographic record simultaneously in both clients.
- The clone's password change keeps `U_Pass` current, so the legacy client still accepts the new password.
- If the Argon2id side table is introduced, the clone dual-writes; the legacy client continues to read `U_Pass`.
- Do not run the legacy client and the clone with different SQL logins that have different permissions; use one least-privilege service account for the clone and document the legacy account separately.

## 9.4 Rollback

Rollback is deliberately boring:

1. Close the clone.
2. Reopen the legacy SOUL client against the same registry and database.
3. Continue work. The schema and data are unchanged.

The only rollback caveat is data written by the clone during the pilot. Because the clone writes to the same tables, those rows are visible to the legacy client. If a clone write is suspected to be incorrect, restore the affected rows from the normal database backup and audit trail; there is no separate clone database to reconcile.

## 9.5 Packaging and deployment

The current Electron main process spawns `python -m uvicorn` using `process.env.SOUL_PYTHON || 'python'`. This works on developer machines but is a deployment risk on staff PCs without Python. Before broad rollout:

- Package the backend with PyInstaller or embed a private Python runtime under `resources/backend`.
- Point `SOUL_PYTHON` at the bundled executable.
- Ship a signed NSIS installer and signed updates.
- Pre-create the registry configuration through Group Policy or an installer step, or use environment variables in a launcher.
- Add a first-run health check that reports database connectivity without exposing the connection string.
- Add an uninstall path that stops the backend process cleanly.

## 9.6 Pilot KPIs

| KPI | Target |
| --- | --- |
| Login success rate | ≥ 99% of attempts with valid credentials |
| Issue/return completion | ≥ 99% without staff workaround |
| Catalogue search response | < 2 seconds for common queries on the site network |
| Data reconciliation | Zero unexplained differences in open issues and new members |
| Defect rate | No open P1; P2 under agreed threshold |
| Staff confidence | ≥ 80% prefer or accept the new client |

## 9.7 Risk register

| Risk | Likelihood | Impact | Response |
| --- | --- | --- | --- |
| Staff use Enter to log in | High | Medium | Fix DEF-01 before pilot |
| Serials staff open a blank module | High | Medium | Fix DEF-02 before serials training |
| Long titles hide accession numbers | High | Medium | Fix DEF-03 before catalogue pilot |
| Suspended member issue attempts | Medium | Low | Fix DEF-05; backend already blocks |
| Production secret left at default | Medium | High | Enforce `SOUL_CLONE_SECRET` at startup; fail closed |
| SQL `sa` credential compromise | High | Critical | Rotate and use least privilege before pilot |
| Password reuse after breach | High | Critical | Treat as compromised; Argon2id migration |
| Python missing on staff PC | Medium | High | Bundle runtime before rollout |
| Concurrent edit conflict | Medium | Medium | Pilot separation; add rowversion later |
| Vendor schema patch | Low | High | Schema contract test and change control |

# 10. Competitive advantages

## 10.1 Against the legacy client

| Dimension | Legacy SOUL 3.0 | New client | Advantage |
| --- | --- | --- | --- |
| Installation | WPF runtime and per-workstation setup | Electron installer with bundled UI; backend can be bundled | Faster, repeatable deployment |
| UI | Dense WinForms/WPF forms | React and Material UI with lazy-loaded modules | Modern look, clearer hierarchy, easier training |
| Search | Form-by-form queries | Responsive result tables and OPAC cards | Faster retrieval and scanning |
| Integration | Direct SQL, no API | 163 documented REST operations | Reporting, portals, and mobile integrations |
| Security | Injection, `sa` in registry, reversible passwords | Parameterized SQL, loopback API, signed tokens, but inherited crypto | Material improvement, with a clear remaining roadmap |
| Extensibility | Vendor-controlled .NET code | Open React/Python codebase | In-house enhancements and automation |
| Rollback | Not applicable | Reopen legacy against the same schema | Low-risk adoption |
| Training | Legacy vocabulary | Same menus, labels, and MARC layout | Minimal retraining |

## 10.2 Against a full migration to another library system

A Koha, Evergreen, or commercial migration is a multi-month programme: data extraction, mapping, cleansing, authority control, test loads, parallel running, training, and cutover. The clone avoids the most expensive and risky part.

| Decision factor | Full migration | SOUL 3.0-compatible client |
| --- | --- | --- |
| Data migration | Required, high risk | None |
| Downtime | Cutover weekend or longer | Incremental by department |
| Retraining | New terminology and workflows | Same vocabulary and MARC forms |
| Record identity | New IDs may be assigned | Accession and record IDs preserved |
| Rollback | Restore old system and reconcile | Reopen legacy client |
| Time to first value | Months | Days after pilot fixes |
| Custom reports | Rebuild against new schema | Existing SQL and reports still work |
| Security | New stack, new hardening | Improved transport/query layer, password upgrade planned |

## 10.3 Where the product should not overclaim

- It is not a password-security fix until Argon2id is live.
- It is not a full functional replacement for every leaf form; some low-traffic forms are placeholders.
- It is not benchmarked for large concurrent loads.
- It is not a hosted multi-tenant product; it is a desktop client with a local service.
- It is not independent of SQL Server or the legacy schema.

Honest positioning is a strength in a library procurement process. The defensible claim is: **same data, same workflows, modern client, reversible adoption, with a concrete security upgrade path.**

# 11. Future roadmap

## 11.1 Horizon 1 — stabilization (0–30 days)

| Work item | Acceptance criteria |
| --- | --- |
| Fix DEF-01 to DEF-05 | 71/71 checks pass; regression script in CI |
| Production secret enforcement | Startup fails if the default secret is in use outside development |
| CORS restriction | Only the packaged origin and local dev origin allowed |
| Least-privilege SQL login | Clone connects without `sa`; all modules pass smoke tests |
| Python runtime bundling | Clean Windows VM installs and runs without a system Python |
| Signed installer | Windows SmartScreen and signature checks pass |
| Backup and rollback drill | Restore a database copy and reopen legacy successfully |

## 11.2 Horizon 2 — security and operations (30–90 days)

- Argon2id side table and dual-write login.
- Failed-attempt lockout, password policy, and authentication audit log.
- MFA for SuperUser and administrative groups.
- Token revocation list and shorter access-token TTL with refresh.
- DPAPI or managed secret storage for the database credential.
- Encrypted SQL connection with certificate validation.
- Structured logging, health metrics, and alerting for pool exhaustion and failed logins.
- Automated API contract tests and Playwright regression suite in CI.

## 11.3 Horizon 3 — functional depth (3–6 months)

- Complete low-traffic leaf forms and report parity.
- Serials claiming, binding, and subscription renewal workflows end to end.
- Acquisition EDI, budget commitment, and vendor performance reports.
- Circulation reservations, recalls, and fine reconciliation.
- Accessibility to WCAG 2.1 AA, including full keyboard operation and screen-reader labels.
- Print templates and barcode/label workflows.
- Role management UI with a clear explanation of the `999` wildcard.

## 11.4 Horizon 4 — platform (6–12 months)

- Optional browser-based staff client using the same React renderer and API.
- Public OPAC deployment with caching and rate limiting.
- SSO via SAML or OIDC for staff; MFA for all administrators.
- Mobile-friendly member self-service.
- Analytics and data warehouse feed from the API, not direct SQL.
- Decommission the legacy client after the Argon2id migration and a full audit.

# 12. Production code patterns

The snippets below are the concrete patterns a maintainer should reuse. Secret literals are redacted; the rest is taken from or aligned with the working code.

## 12.1 Registry-compatible configuration

```python
REG_PATH = r"Software\VB and VBA Program Settings\SOUL"

def _read_registry() -> dict[str, str]:
    values: dict[str, str] = {}
    try:
        import winreg

        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, REG_PATH) as key:
            for sub in ("Connection String", "Server IP", "User Name",
                        "Password", "ODBC Data Source Name"):
                try:
                    with winreg.OpenKey(key, sub) as sk:
                        count = winreg.QueryInfoKey(sk)[1]
                        for index in range(count):
                            name, value, _ = winreg.EnumValue(sk, index)
                            values[f"{sub}/{name}"] = str(value)
                except OSError:
                    pass
    except Exception:
        pass
    return values
```

Never log `settings.connection_string`; it contains the SQL password.

## 12.2 Bounded pool with rollback on release

```python
_POOL_SIZE = max(1, int(os.getenv("SOUL_DB_POOL_SIZE", "8")))
_POOL_WAIT = max(1.0, float(os.getenv("SOUL_DB_POOL_WAIT", "20")))

@contextmanager
def db():
    conn = _pool.acquire()
    try:
        yield conn
    finally:
        _pool.release(conn)

def release(self, conn: pyodbc.Connection) -> None:
    broken = self._closed
    if not broken:
        try:
            conn.rollback()
        except Exception:
            broken = True
    if broken:
        try:
            conn.close()
        except Exception:
            pass
        with self._lock:
            self._created = max(0, self._created - 1)
        return
    try:
        self._free.put_nowait(conn)
    except queue.Full:
        conn.close()
```

## 12.3 Parameterized query helper

```python
def fetchall(
    conn: pyodbc.Connection,
    sql: str,
    params: Iterable[Any] = (),
) -> list[dict[str, Any]]:
    cur = conn.cursor()
    try:
        cur.execute(sql, tuple(params))
        if cur.description is None:
            return []
        return [row_to_dict(cur, row) for row in cur.fetchall()]
    finally:
        cur.close()
```

Callers must never interpolate user input into `sql`:

```python
# Correct
fetchone(conn, "SELECT TOP 1 UserId FROM UserDetail WHERE U_Name = ?", (username,))

# Wrong — do not reintroduce the legacy injection defect
# fetchone(conn, f"SELECT TOP 1 UserId FROM UserDetail WHERE U_Name = '{username}'")
```

## 12.4 Legacy-compatible password verification

```python
# Secret literals intentionally omitted from this document.
_PASSPHRASE = b"<redacted>"
_SALT = b"<redacted>"
_ITERATIONS = 2
_KEY_LENGTH = 32
_IV = b"<redacted>"

_KEY = hashlib.pbkdf2_hmac("sha1", _PASSPHRASE, _SALT, _ITERATIONS, _KEY_LENGTH)

def encrypt_password(plain: str) -> str:
    padder = padding.PKCS7(128).padder()
    data = padder.update(plain.encode("utf-8")) + padder.finalize()
    encryptor = Cipher(algorithms.AES(_KEY), modes.CBC(_IV)).encryptor()
    ciphertext = encryptor.update(data) + encryptor.finalize()
    return base64.b64encode(ciphertext).decode("ascii")

def password_matches(stored: str, entered: str) -> bool:
    try:
        return decrypt_password(stored).strip().casefold() == entered.strip().casefold()
    except Exception:
        return False
```

This code exists only to preserve compatibility. It must be removed after the Argon2id migration.

## 12.5 Argon2id dual-write verification

```python
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

ph = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=4)

def verify_and_upgrade(conn, user_id: int, legacy_cipher: str, entered: str) -> bool:
    row = fetchone(
        conn,
        "SELECT Hash FROM SoulAuthCredential WHERE UserId = ?",
        (user_id,),
    )
    if row and row["Hash"]:
        try:
            ph.verify(row["Hash"], entered)
        except (VerifyMismatchError, InvalidHashError):
            return False
        if ph.check_needs_rehash(row["Hash"]):
            execute(
                conn,
                "UPDATE SoulAuthCredential SET Hash = ?, UpdatedAt = SYSUTCDATETIME() "
                "WHERE UserId = ?",
                (ph.hash(entered), user_id),
            )
            conn.commit()
        return True

    if not password_matches(legacy_cipher, entered):
        return False

    new_hash = ph.hash(entered)
    updated = execute(
        conn,
        "UPDATE SoulAuthCredential SET Algo = ?, Hash = ?, UpdatedAt = SYSUTCDATETIME() "
        "WHERE UserId = ?",
        ("argon2id", new_hash, user_id),
    )
    if updated == 0:
        execute(
            conn,
            "INSERT INTO SoulAuthCredential (UserId, Algo, Hash, UpdatedAt) "
            "VALUES (?, ?, ?, SYSUTCDATETIME())",
            (user_id, "argon2id", new_hash),
        )
    conn.commit()
    return True
```

## 12.6 Login form submit fix

```jsx
<form id="soul-login-form" className="login-form" onSubmit={submit}>
  {/* user name and password fields */}
</form>

<Button
  type="submit"
  form="soul-login-form"
  className="login-button"
  variant="contained"
  disabled={busy}
>
  {busy ? <CircularProgress size={18} color="inherit" /> : 'LOGIN'}
</Button>
```

## 12.7 Table overflow fix

```jsx
const cellText = (row, column) =>
  row[column.key] === null || row[column.key] === undefined
    ? '—'
    : String(row[column.key]).trim() || '—'

<TableCell
  key={column.key}
  align={column.align || 'left'}
  title={column.render ? undefined : cellText(row, column)}
  sx={{
    maxWidth: column.maxWidth ?? 280,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  }}
>
  {column.render ? column.render(row) : cellText(row, column)}
</TableCell>
```

## 12.8 Serials default sub-tab fix

```jsx
const firstSubTab = SUBTABS.titles?.[0]?.value ?? 'entry'
const [subTab, setSubTab] = useState(firstSubTab)

useEffect(() => {
  const valid = (SUBTABS[section] || []).some((item) => item.value === subTab)
  if (!valid) setSubTab(SUBTABS[section]?.[0]?.value ?? '')
}, [section, subTab])
```

## 12.9 Address formatting fix

```python
def join_parts(*parts: str, sep: str = ", ") -> str:
    return sep.join(p.strip() for p in parts if p and p.strip())

address = join_parts(addr1, addr2)
citypin = (
    f"{city.strip()}-{pin.strip()}"
    if city.strip() and pin.strip()
    else (city.strip() or pin.strip())
)
```

# 13. Conclusion

The SOUL 3.0-compatible client is a credible, working replacement client for the existing library database. It preserves the data model, the account model, the MARC vocabulary, and the operational workflows that staff already know. It materially improves query safety and the presentation layer. The live audit found five defects, none of which threatens data integrity, and all of which have small, localized fixes.

The most important engineering constraint is also the most important commercial promise: **no migration**. The client reads and writes the existing `SOUL30New1` schema in place. The most important caveat is equally clear: **password storage is still legacy**. Compatibility is the right first step; Argon2id dual-write is the right second step. A pilot that fixes the five defects, rotates the SQL credential, enforces a real token secret, and bundles the Python runtime will deliver a safer and more maintainable daily client without asking the library to move its data.

# Appendix A. Evidence index

All paths are relative to `docs/`.

| File | Use in this document |
| --- | --- |
| `screenshots/architecture.png` | Runtime architecture diagram |
| `screenshots/password-flow.png` | Legacy, compatibility, and target credential flows |
| `screenshots/login.png` | Login screen and DEF-04 evidence |
| `screenshots/dashboard.png` | Live KPI dashboard |
| `screenshots/menu-drawer.png` | Shell navigation |
| `screenshots/forgot-password.png` | Password recovery dialog |
| `screenshots/help-dialog.png` | Help dialog |
| `screenshots/comparison-catalog.png` | Legacy vs new catalogue list |
| `screenshots/comparison-book-editor-lower.png` | Legacy vs new MARC editor |
| `screenshots/comparison-leader.png` | Legacy vs new leader dialog |
| `screenshots/catalog-search-results.png` | Catalogue results and DEF-03 |
| `screenshots/circulation-issue-loaded-redacted.png` | Issue panel and DEF-05, member data masked |
| `screenshots/membership-search-results.png` | Membership search and DEF-03 |
| `screenshots/acquisition-orders.png` | Purchase order list |
| `screenshots/acquisition-request-editor.png` | Request editor |
| `screenshots/serials.png` | Serials landing and DEF-02 |
| `screenshots/serials-title-entry.png` | Title Entry form |
| `screenshots/administration-users.png` | User administration grid |
| `screenshots/add-user-dialog-cropped.png` | Add User dialog, background removed |
| `screenshots/opac-results.png` | OPAC results |
| `screenshots/member-editor-cropped.png` | New Member dialog, background removed |

Supporting text dumps from the audit: `dashboard.txt`, `acquisition.txt`, `administration.txt`, `catalog-book-editor.txt`, `catalog-inprocess.txt`, `opac.txt`, and `serials.txt` in the same folder.

# Appendix B. Redaction and data-handling statement

- No password, ciphertext, digest, secret, or security answer is included in this document.
- The legacy key constants are replaced by `<redacted>` and referenced by file.
- The SQL Server account and password are not reproduced; the deployment guidance requires rotation and least privilege.
- Member identifiers in the circulation evidence image are masked with neutral blocks.
- The Add User and New Member dialog images are cropped to remove unrelated account rows.
- Bibliographic titles and authors are retained because they are public catalogue data and are necessary to demonstrate the table-overflow defect.
- The full `docs/screenshots/` folder contains raw audit captures for traceability. Some of those files show account labels or member names; they are internal evidence and should be handled under the same classification as this document.
- The credential workbook `users_credentials.xlsx` is used only to authenticate the audit session and is not part of this deliverable.

# Appendix C. Verification commands

Schema-change check (expected: no matches):

```powershell
Select-String -Path backend\soul_backend\**\*.py `
  -Pattern 'CREATE TABLE|ALTER TABLE|DROP TABLE|TRUNCATE|sp_rename'
```

API surface check:

```powershell
$o = Invoke-RestMethod http://127.0.0.1:8756/openapi.json
($o.paths.PSObject.Properties | Measure-Object).Count          # 117
($o.paths.PSObject.Properties | ForEach-Object {
  $_.Value.PSObject.Properties.Name
} | Measure-Object).Count                                       # 163
```

Live data snapshot:

```sql
SELECT COUNT(*) FROM m_member;                 -- 190402
SELECT COUNT(*) FROM Location;                 -- 603634
SELECT COUNT(DISTINCT RecID) FROM Location;    -- 429972
SELECT COUNT(*) FROM UserDetail;               -- 104
SELECT COUNT(*) FROM SGroup;                   -- 23
```

The audit did not run `UPDATE`, `INSERT`, `DELETE`, `MERGE`, or DDL against the production database.
