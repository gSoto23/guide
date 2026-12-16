# Phase 6 audit, 2026-12-15

Audit of `main` at `34f1c7f`, the end of phase 6 of
[the implementation plan](../plans/commission-network-implementation.md). It uses the IDs and
severities of [the baseline](baseline-2026-12-08.md) and of the phase 2 and 3 audits. The rules are
in [standards.md](standards.md).

- **Phase 6:** 034a plans per property (#126), the B6 copy change (#127), V2a (#128, #129), V2b (036a
  in #130 and #131; 036b in #132, #134, #135 and #137) and 034b card billing (#136). The partners' QA
  manual (#133) merged in the same days. In all, 585 files changed and two migrations, 0066 and 0067.
- **Phases 4 and 5 never got an end audit.** Nobody decided to skip them. Each of their pull requests
  was reviewed, but `main` was not audited as a whole. This audit therefore compares with phase 3
  (`56b527e`, audited in #95, still a draft), not with phase 5: 43 merges and 11 migrations
  (0057–0067).
- **Method:**
  - Baseline findings: for the 65 whose files changed since `56b527e`, the evidence each one
    cites was looked up again in today's code. The other findings are in files that did not change.
  - Database: a new database was migrated from `main`, and its keys, grants, policies, functions and
    views were read from the Postgres catalog.
  - Test and size results come from CI on `20b1426`, the merge before 034b, and from #136's head,
    whose tree is identical to `34f1c7f`. The route sizes in STD-P6-01 were measured locally.
  - No AWS, no paid calls, synthetic data only.

## Summary

- **`main` is green.** CI, CodeQL and the staging deploy passed on `e12f4f3`, which is `34f1c7f` plus the
  manual's docs (#139). CI on `34f1c7f` itself was cancelled by that merge.
- **No new security hole was found on `main`.** 0 open CodeQL alerts, 0 secret scanning alerts, and no high
  or critical dependency alert.
- **One BLOCKING rule was not met, with no harm:** three portal routes had no size budget (STD-P6-01). #141
  fixed it the same day, so nothing BLOCKING is open.
- **Four more findings,** two LOW and two INFO (§3). #141 also fixed two of them. The founder decided
  SEC-P6-01 on 2026-12-16: points history and missing-purchase reports are kept, and #145 corrects
  `security.md`.
- **Earlier findings:** 1 baseline finding fixed, 95 open (8 HIGH). Two phase 3 findings are fixed.
- **Production is not ready for real charges.** The 8 HIGH findings are still open, and four of them
  are missing error reporting, which card billing now depends on (§5).

## 1. Tool results

| Check | Result | Phase 3 |
|---|---|---|
| CI on #136's head (same tree as `34f1c7f`) | 10 of 10 pass, no flaky test | Green |
| `pnpm audit` (dev too) | 0 high or critical, 5 moderate | Same |
| Dependabot | The same 5 alerts, all medium: #1 `esbuild`, #3 and #8 `minimatch`, #6 and #10 `glob`. G-18 is clear | Same 5 |
| CodeQL | 0 open. No dismissal since 2026-12-09; phase 6's alerts (#34 to #37) were fixed in code | 0 open |
| Secret scanning, GitGuardian | 0 open; the check passed on every approved head | Same |
| Unit and integration tests | 1,781 and 1,423 pass (`20b1426`) | 1,436 and 1,147 |
| e2e spec files | 91 | 74 |
| Row-level security (`lint:rls`) | Passes: 103 tables | Passes |
| Foreign keys added since phase 3 | All have an index | One exception |
| Definer functions | All set `search_path`; apart from trigger functions, none can be run by `PUBLIC` | Same |
| Largest portal route | 167.8 of 175 KB (`/properties/[id]/guide/preview`) | 160.9 |
| Guide script; first visit; chat | 12.8 of 15 KB; 30.8 of 150 KB; 6.3 of 30 KB | 11.4; 23.2; 6.1 |
| Lighthouse | Every assertion passes (11 portal and 9 guide addresses) | Passes |
| Evals spend | About USD 8.46 of USD 20. #136's agent and guide evals cost USD 0.00 | About USD 6.63 |

Two sizes are close to their limits: the host's preview has 7 KB left and the guide script has 2 KB.

## 2. Earlier findings

### Fixed since phase 3

| ID | Sev | Fixed by |
|---|---|---|
| SEC-B-31 | MEDIUM | #108: the redaction code no longer uses the slow patterns, and a lint rule (#107) refuses new ones |
| SEC-P3-01 | LOW | Migration 0058: a purchase's phone time can't be earlier than its validation |
| STD-P3-04 | INFO | The test logs no longer show `INVALID_KEY` |

### Changed, still open

| ID | Sev | What changed |
|---|---|---|
| SCL-B-16 | HIGH | Worse. The single 0.25 vCPU worker went from 28 to 34 queue handlers and from 12 to 15 schedules |
| SCL-B-17 | MEDIUM | Better. The money and billing queues now have a dead-letter queue that raises an alert. The other queues don't |
| SCL-B-21 | MEDIUM | Slightly worse. The single daily retention job has one more rule, for old card-save tries |
| SCL-B-19 | LOW | Smaller. The quiet-hours digest it named was removed |
| PERF-B-01 | MEDIUM | `/calendar` has a budget; `/calendar/stays/[stayId]` didn't until #141, which closes this finding |
| SEC-P3-03 | INFO | The two links moved to `packages/guest-ui/src/frame.tsx:342` and `:348`, still without `noreferrer` |
| STD-P3-02 | LOW | The three new schedules set their own retries and expiry. The older ones still don't |
| STD-P3-03 | LOW | Phase 6's flaky tests: `admin-businesses.spec.ts:51`, `admin-access.spec.ts:44` and `benefits-host.spec.ts:61` |

Also open, unchanged: SEC-P3-02, SCL-P2-01, SCL-P3-01 and STD-P2-01.

### Totals

At `34f1c7f`, 95 baseline findings are open: 8 HIGH, 35 MEDIUM, 37 LOW and 15 INFO. The HIGH ones are
SEC-B-01, SCL-B-01, SCL-B-16, SCL-B-26, STD-B-17, STD-B-18, STD-B-19 and STD-B-20. #141 then closed
PERF-B-01 (MEDIUM), which leaves 94.

## 3. New findings

| ID | Sev | Finding | Fix |
|---|---|---|---|
| STD-P6-01, fixed by #141 | BLOCKING by P-01; no harm | `apps/portal/bundle-budget.json` doesn't list `/admin/purchases` and `/admin/purchases/[tab]` (033a, #123; my review missed it) or `/calendar/stays/[stayId]` (PERF-B-01). CI would not notice if they grew too large. Measured today: 148.9, up to 162.0, and 152.1 KB of 175 | Add the three routes. Better: make the check fail when a `page.tsx` has no entry |
| SEC-P6-01, decided 2026-12-16, fixed by #145 | LOW | `docs/architecture/security.md` §1.1 proposes to keep missing-purchase reports 12 months after they close, and points history 12 months after the code expires. The column is headed «initial proposal», and the same file says no job applies those periods yet: `apps/worker/src/jobs/retention.ts` has no rule for either. The table further down says both are kept. The card billing tables are missing from that document; their retention is only in 034b's `data-model.md` | The founder decided to keep both with their Benefits code, with no retention job; the legal review (OQ-35) can still set a period. Correct §1.1 and add the billing tables |
| STD-P6-02, fixed by #141 | LOW; T-02 asks for the comment | Four services use the system database handle without saying why: `admin/audit.service.ts:91`, `admin/purchases-audit.service.ts:85`, `admin/staff-changes.service.ts:89` and `assistant/assistant.service.ts:89`, all in `apps/api/src`. I read each use and none exposes another account's data: they read staff names, business owners' emails, lockouts, one purchase total and a daily counter | One comment in each |
| STD-P6-03, fixed by #141 | INFO | The migration tool silently skips a migration whose journal time is earlier than the newest one applied. CI can't see it, because it always starts from an empty database. `main` is in order today; #138 and #136 nearly met this case | A test that fails when `when` in `meta/_journal.json` doesn't increase, and a rebase rule: regenerate the later migration |
| STD-P6-04 | INFO | The public home's phone drawing still shows the guide's old home («Instrucciones de check-in», a phone icon instead of «SOS») | Redraw it with the «Llegada» block |

## 4. Spec reviews

Every pull request was approved on its exact head, with 10 of 10 checks green and 0 open CodeQL alerts,
and each merge was verified against it.

| PR | BLOCKING findings, all fixed before approval |
|---|---|
| #126 (034a), #127, #129, #131, #134, #135 | None from the review. #126 had one failing test |
| #128 (035) | 1: an e2e test that matched two elements |
| #130 (036a) | 3: two accessibility (WCAG 1.4.13 and 2.5.3) and one select narrower than its text |
| #132 (036b) | 6, among them CodeQL #34, row links with too little contrast, and the landing page slower than the limit |
| #133 (037) | 2: CodeQL #35 and #36, in the script that builds the PDF |
| #137 | None. It repairs a phone top-bar overlap from #132 that my review missed |
| #136 (034b) | 2: CodeQL #37, a real HTML injection on the simulated gateway's page, and four tests it had left outdated |

**Migration 0066 (D-01).** It drops `workspace.plan`, `seat_limit` and `property_limit` in the same
release that stops using them. I accepted that because production is off, as the founder confirmed. Once
production is on, D-01 applies strictly: a column is dropped one release after the code stops using it.

## 5. Before production

Production is still on hold. Besides the baseline's list, phase 6 adds real charges, so these come
first:

1. **Error reporting: STD-B-17, STD-B-18, STD-B-19 and STD-B-20.** Failed billing jobs raise an alert,
   but an error in the API, the guide or most other jobs reaches nobody.
2. **Worker size: SCL-B-16.** Monthly charges share one small worker with guest chat.
3. **Access codes: SEC-B-01.** The stay message can include door codes without the limits that the
   normal reveal has.
4. **Database role: SEC-B-05.** The API still connects as the owner of every table.
5. **Tilopay:** items 1 to 13 of
   [the checklist](../../specs/034b-card-billing/tilopay-checklist.md) and the two notes from my review
   there. Guidesk saves no real card before Tilopay explains how to verify its answers (item 8).

## 6. Still open

| What | Who |
|---|---|
| STD-P6-04, and the «Ver como» control over the phone at 1440 px in the host's preview | The implementer, with the next portal change |
| The staging check of 034b. «Empezar a cobrar desde» stays unset, because setting it emails owners | The coordinator |
| Earlier staging checks still unticked: 030 T063 (R2, redo on Thursday 2026-12-17), 031 T039 and 037 T010 | The coordinator, with the founder |
| The phase 3 audit (#95) closes with R2's result | The auditor |
| My follow-ups from phases 5 and 6, none blocking: 033b's savepoint, three NITs in 034b's `tasks.md`, the 1,000-item cap (035), the cover sheet's focus (036a) | The implementer |
