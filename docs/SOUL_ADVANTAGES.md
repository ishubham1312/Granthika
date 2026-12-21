# SOUL 3.0 Advantages - Improvement Brief for Granthika

### Where SOUL 3.0 currently leads Granthika, and what to fix in Granthika

**Prepared:** 5 December 2026
**Compared against:** Granthika 3.0.4 (`LIMITED EDITION`), live `SOUL30New1` database
**Purpose:** capture the strengths of the incumbent SOUL 3.0 client so the Granthika roadmap can prioritise the gaps that matter to library staff.

This document lists **only** the areas where SOUL 3.0 currently has an advantage over Granthika. It is intended as a to-do list for Granthika product improvements, not as a case that SOUL is the better product. The full head-to-head evaluation lives in [GRANTHIKA_VS_SOUL_3.0.md](GRANTHIKA_VS_SOUL_3.0.md).

---

## 1. Circulation power-user speed: function keys

| | SOUL 3.0 | Granthika |
|---|---|---|
| Circulation action surface | **Transaction Menu with F3 Issue, F4 Return, F6 Renewal, F7 Reserve**, plus contextual member/item panels | Issue / Receive / Renew tabs with member/item cards and one primary action per state |
| Mouse dependency | High (menu-driven actions) | Low (tabs + primary action) |
| Learning curve for trained staff | Low — function keys are muscle memory | Medium — Discoverable tabs, but no advertised function-key map |

**Plain language:** SOUL gives the circulation desk a fixed, documented set of hotkeys (`F3`, `F4`, `F6`, `F7`) for the highest-frequency operations. Granthika is more discoverable and calmer, but does not yet expose a full function-key parity map.

**Granthika improvement to make:** implement the same F3/F4/F6/F7 map on the Circulation workspace (including the transaction ribbon behaviour) and surface the keys in the UI.

## 2. Mature report library and vendor support

| | SOUL 3.0 | Granthika |
|---|---|---|
| Report tooling | Ships ReportViewer and a long history of library-specific report layouts | Report sections present, but rendering not exercised end-to-end in the evaluation |
| Support / certification | Vendor-backed, years of deployment history, training material | New client, `LIMITED EDITION` in this evaluation, smaller ecosystem |

**Plain language:** SOUL has a proven report catalogue and vendor-backed compliance path; Granthika's report coverage needs a parity review before a production replacement.

**Granthika improvement to make:** complete report-designer parity, document a report-execution workflow, and provide vendor-equivalent support terms.

## 3. Idle resource profile on low-RAM terminals

| | SOUL 3.0 | Granthika |
|---|---|---|
| Idle working set | **87–122 MB** (WPF shell) | Host ~33 MB + WebView2 children (≈331 MB working set including shared surfaces) |
| Honest reading | Lighter at idle | Faster, smaller, more efficient in most ways, but Chromium UI cost is real |

**Plain language:** On a very old or low-RAM terminal, SOUL's native WPF shell still has an idle-memory advantage. Granthika is better on install size, CPU and latency, but the WebView2 tree is heavier at idle.

**Granthika improvement to make:** continue WebView2 memory optimisation (fewer renderer processes, lighter splash) and document fleet sizing guidance for low-RAM devices.

## 4. Deep legacy master and housekeeping breadth

| | SOUL 3.0 | Granthika |
|---|---|---|
| Administration / masters | Years of accumulated edge cases in master data and housekeeping screens | Same conceptual masters, module-by-module acceptance testing still recommended |

**Plain language:** SOUL's administration masters have years of edge-case history. Granthika needs a module-by-module acceptance test before cut-over.

**Granthika improvement to make:** run the full acceptance set for masters (users, groups, privileges, partner libraries, catalogues, serials) and close any gaps.

## 5. Staff muscle memory and training material

| | SOUL 3.0 | Granthika |
|---|---|---|
| Training | Years of deployments, established workflows, F-keys, ribbons, menus | New workflow to learn; training guide needed for pilot |

**Plain language:** The circulation desk's existing muscle memory (function keys, transaction menus, ribbons) is a real operational asset for SOUL.

**Granthika improvement to make:** add function keys and transaction-ribbon-style power features so trained staff do not regress after pilot.

## 6. Where the advantage is contextual

- **Idle RAM** favours SOUL on low-spec hardware; **all performance, install, CPU and latency metrics** favour Granthika.
- **Reports and vendor certification** favour SOUL; **single-file deployment and security posture** favour Granthika.
- **Discoverability / a11y / visual design** favour Granthika.

---

## Suggested Granthika improvement backlog (derived from SOUL's strengths)

1. **Circulation:** add F3/F4/F6/F7 function keys + transaction-ribbon parity. (High priority for desk efficiency.)
2. **Reports:** close report rendering / template parity gap; document execution path.
3. **Memory:** reduce WebView2 renderer overhead for low-RAM fleets; publish sizing guidance.
4. **Masters:** complete module-by-module acceptance testing for administration masters and housekeeping.
5. **Ops:** mirror SOUL's vendor support / compliance positioning or publish an equivalent support story.
6. **Training:** publish a Granthika training guide that maps new workflows back to SOUL muscle memory.

---

*Sources: screenshots in `docs/screenshots/soul/` (circulation transaction menu, OPAC, serials), measurements in `docs/GRANTHIKA_VS_SOUL_3.0.md` (§6.7, §7, §13, §14), and the live Granthika build.*
