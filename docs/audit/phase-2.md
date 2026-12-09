# Phase 2 audit, 2026-12-09

Audit of `main` at `4b5b129`, the end of phase 2 of
[the implementation plan](../plans/commission-network-implementation.md). Phase 2 is spec 026, guide
v2, merged as PR #70. The audit compares against [the phase 1 audit](phase-1.md) (`fe5dbb6`) and
[the baseline](baseline-2026-12-08.md), and uses their IDs and severities. The rules are in
[standards.md](standards.md).

- **Merged since phase 1:**
  - #68: dev dependency alerts;
  - #66: the phase 1 audit;
  - #69: SCL-B-20, `security_event` partitions;
  - #67: the 025 closeout docs;
  - #70: spec 026.

  In all, 247 files changed, 45,825 lines added and 1,311 removed. 29,048 of the added lines are
  drizzle snapshots.
- **Method:**
  - Each phase 1 finding whose files phase 2 touched (44 of 98) was read again in the diff and on
    `4b5b129`.
  - For the other 54, either the files are unchanged, or the change sits elsewhere in a directory
    the finding names. Two checks cover that: no view was added (SEC-B-06), and the new rate-limit
    key (SCL-B-27) is listed in §2.
  - The tools in §1 were run locally on `4b5b129` with `TURBO_FORCE=true` (0 cached tasks), or
    read from CI on the same tree.
  - GitHub alerts were read through the API.
  - No AWS, no paid calls of my own, no production data.
- **026 itself** was reviewed before its pull request opened, then on every head until `APPROVED
  5d35510` (§5).

## Summary

- **CI on `main` is green:** run 48326250008 (verify, e2e, performance; the eval jobs skip `main`
  pushes by design). CodeQL passes on `4b5b129`. Every staging deploy since phase 1 succeeded,
  `4b5b129` included (run 48326249973); T093 checks it.
- **Baseline: 1 fixed, 97 open, 1 made slightly worse.**
  - SCL-B-20 is fixed by #69, before the 2027-01-01 deadline.
  - SCL-B-31 (guest chat polling) does one more query per poll (§2).
  - 9 HIGH findings are still open.
- **Two new findings, both small** (§3):
  - SCL-P2-01, LOW: three new `property` foreign keys have no index;
  - STD-P2-01, INFO: the GitHub reasons on three CodeQL dismissals don't match what happened.
- **Founder decisions in phase 2** (§5):
  - the F-01 waiver for block PDF metadata;
  - three CodeQL dismissals (#24 and #25 were already fixed in code; #26 is a false positive);
  - three GitGuardian incidents set to Ignored as test values;
  - the WhatsApp glyph moved to a follow-up.
- **Dependabot:** 5 open, all medium, none high or critical, so G-18 is clear (§4).
- **Evals:** all three suites pass on the real model on the merged head. Spend so far is about
  USD 6.70 of the USD 20 budget.

## 1. Tool results

| Check | Result on `4b5b129` | Phase 1 (`fe5dbb6`) |
|---|---|---|
| `pnpm audit --prod --audit-level high` | 0 high or critical; 5 moderate (the open Dependabot alerts, §4) | 0 high or critical; 7 moderate or low |
| `pnpm audit --audit-level high` (dev too) | 0 high or critical; 5 moderate | 2 high (closed by #68) |
| `pnpm knip --treat-config-hints-as-errors` | 0 issues. The eval `ignoreIssues` entries are gone; `evals/*` keep only their entry files | 0 issues; 2 eval ignores left |
| `pnpm lint` (`--max-warnings 0`) | Passes | Passes |
| `pnpm typecheck` | Passes. Test files are still not type-checked (STD-B-01) | Passes |
| `pnpm test` | 25 tasks pass; 1,164 tests | 25 tasks pass |
| `pnpm test:integration` | 130 files, 815 tests pass (db 90, api 540, worker 185) | 122 files, 754 tests |
| `pnpm lint:rls` | Passes | Passes |
| e2e (G-17) | 57 specs pass locally on the first try and in CI. 026 added 9 specs (`guide-v2`, `house-data`, `house-data-errors`, `picker-routes`, `guest-handoff`, `guest-requests-email`, `guide-steps-documents`, `requests-channel-settings`, `requests-whatsapp`) | 48 specs |
| Portal bundles | Largest route 155.4 / 175 KB (`/properties/[id]/details`, new in 026); editor chunk 123.8 / 130 KB | 149.9 / 175; 123.9 / 130 |
| Guide size | Script 5.6 / 15 KB; first visit 15.6 / 150 KB; chat 5.5 / 30 KB | 4.5 / 15; 13.2 / 150; 4.9 / 30 |
| Lighthouse CI | Every assertion passes in CI (portal 9 URLs, guide 6). 026's T090 also passed the guide list locally on a fixture with a pin (LCP 0.90 s median); the run with the map frame waits for a staging key (T093) | Every assertion passes |
| Finder copies | None tracked | None tracked |
| Evals on the real model | All targets met on 5d35510 (run 48323606987). Agent: 50 cases (USD 0.16). Guide: 106 cases (USD 0.48). Extraction: 35 calls (USD 0.35). `main` pushes skip them by design | All met on `2cb9206` |
| Eval spend | About USD 6.70 of USD 20, from the CI logs: 2.55 before 026, then four runs on PR #70 (1.05, 1.06, 1.05, 0.99). The 026 closeout docs PR logs it in `specs/026-guide-v2/quickstart.md` | About USD 2.55 |
| CodeQL | 0 open. #24, #25 and #26 were dismissed by the founder (§3, §5); #9 and #23 as before | 0 open |
| Secret scanning | 0 open | 0 open |
| GitGuardian | 40228168, 42906449 and 42933732 set to Ignored by the founder (test values and a doc comment, §5). The check is skipped on PR #70's head | 1 incident open |
| Dependabot | 5 open, all medium (§4) | 11 open, 2 high, until #68 |

## 2. Baseline findings

### Fixed

| ID | Sev | Fixed by | Now |
|---|---|---|---|
| SCL-B-20 | HIGH | #69 (0859b9b) | Migration 0042 redefines `security_event_create_partition` with qualified names (0008's pinned `search_path` had broken it) and creates 2027-01 to 2027-03. The worker's `security-event.partitions` job (cron `30 3 1 * *`, UTC, singleton) creates each month two to three months ahead, in its own transaction, and reports failed months. A worker test covers a month that cannot be created. Staging has 0042 since the deploy of `0859b9b` (run 48245569330); checking its partitions needs `pg_inherits` there. |

### Made worse

| ID | Sev | What changed | Fix |
|---|---|---|---|
| SCL-B-31 | MEDIUM | Each guest chat poll rebuilds `intro`, and 026 added the host's contact to it (`guest-chat.service.ts:221`, `hostContact`). That's one more query per poll (8 instead of 7). The query is a lookup on a unique index, so the effect is small. | Unchanged from the baseline: build `intro` once per page load, when `after` is absent, or cache it per property. The contact belongs there too. |

### Touched by phase 2, status unchanged

Phase 2 changed the files behind these findings, but not the part each finding is about:

- **SEC-B-01:**
  - the stay message now prints the address with `printHouseAddress`;
  - `withValues` still has no MFA, no 20/h limit and no owner alert;
  - 026's house codes go through step-up and MFA (`touchesCodes`), but that path is separate.
- **SEC-B-03:** a channel lookup was added after the device check. The check-then-insert remains.
- **SEC-B-07:** a label table moved to the domain.
- **SEC-B-08, SEC-B-22, PERF-B-06, STD-B-20:** `infra/guide.ts` only adds `GOOGLE_MAPS_API_KEY`.
- **SEC-B-12:** `proxy.ts` adds the picker-route CSP variant; the matcher is unchanged.
- **SEC-B-16:** the guide CSP adds `frame-src https://www.google.com` only on the home with a drawn
  map, and the portal adds the Maps hosts only on the two picker routes. Neither reports
  violations.
- **SEC-B-17:** `infra/web.ts` only adds the Maps key.
- **SEC-B-18:** `aws.md` documents the Maps secret.
- **SEC-B-27:** block PDFs are media of kind `document`, so they wait for the malware scan like other
  media. The sandbox refuses active content (§5).
- **SEC-B-31:** comments only. 026 adds no new caller on long text.
- **SCL-B-01:** `chat-reply.ts` adds one indexed channel lookup per reply.
- **SCL-B-04, SCL-B-11:** a label table moved, and one field was added to a select.
- **SCL-B-08:** the new house and guide writes are single statements. The per-item loops remain.
- **SCL-B-12:** the redraft still sends to the stately `guide.draft` queue without a singleton key.
- **SCL-B-13:** `jobs.ts` adds the singleton partitions queue. The CSV queues are unchanged.
- **SCL-B-14:** `properties-api.ts` adds the house calls, with keys minted per call as before.
- **SCL-B-15:** the media size rule now covers documents.
- **SCL-B-16, SCL-B-17, SCL-B-23, SCL-B-25, SCL-B-32, SCL-B-33, STD-B-18, STD-B-21:** the worker
  adds one monthly singleton queue (SCL-B-20). The pool, concurrency and retries are unchanged.
- **SCL-B-18:**
  - csv.import now also saves each row's gate and lockbox codes, in a short transaction of its own
    after the property;
  - a retry can still create duplicates;
  - one data key is used per row, and a rotation mid-row fails the run.
- **SCL-B-19:** the chat intro adds the contact (see SCL-B-31). The side effects are unchanged.
- **SCL-B-21, SCL-B-26, SCL-B-28, SCL-B-29, SCL-B-30:** retention adds two small statements:
  - stuck CSV runs older than a day are marked failed (audit S3);
  - the code ciphertexts are cleared together with the calendar link.

  The handler is still one sequential run.
- **SCL-B-27:** 026 adds one rate-limit key, `maps-link:user:<id>`, per minute.
  `rate_limit_bucket` is still never pruned.
- **SCL-B-34, PERF-B-04:** `guest-guide.service.ts` builds the v2 home (blocks, check-in card,
  house data). The image route and the cover redirect are unchanged.
- **PERF-B-01:** the budget adds `/properties/[id]/details`. The stay calendar routes are still
  missing.
- **PERF-B-05:** `headers.ts` adds the frame directive. Caching is unchanged.
- **STD-B-09:** the guest chat limit is still untested.
- **STD-B-12:** the hand-off payload was added. LLM errors are still swallowed.
- **STD-B-17:** three modules and four problem titles were added. No error reporting yet.

### Still open, unchanged

The other 54 findings are in files phase 2 did not change. Phase 1's lists still apply, without
SCL-B-20.

### Needs the environment

As in phase 1: SEC-B-08, SEC-B-17, SEC-B-22, SCL-B-23 and SCL-B-36. Add a check of staging's
`security_event` partitions (SCL-B-20): 2027-01 to 2027-03 should exist.

### Totals

97 open: 9 HIGH, 36 MEDIUM, 37 LOW, 15 INFO. One is slightly worse (SCL-B-31, still MEDIUM).

## 3. New findings

| ID | Sev | Finding | Fix | When |
|---|---|---|---|---|
| SCL-P2-01 | LOW | Migration 0043 adds `property.gate_code_field_id`, `lockbox_code_field_id` and `wifi_password_field_id`. Each is a foreign key to `restricted_value` with ON DELETE SET NULL and no index. Deleting a locked field, or purging a workspace's values, makes three scans of `property` per deleted value. `workspace_contact.updated_by` (ON DELETE SET NULL to `user`) has no index either, but that table has one row per workspace. Same class as SCL-B-01 and SCL-B-02. | Partial indexes `WHERE <column> IS NOT NULL` on the three property columns, in the next migration that touches `property` | With the SCL-B-01/02 index migration |
| STD-P2-01 | INFO | The GitHub record for three CodeQL dismissals is inaccurate. #24 (js/request-forgery) and #25 (js/incomplete-sanitization) were fixed in code on 2026-12-09 at 14:18 UTC (bd608be), then dismissed with the reason "used in tests". #26, the same request-forgery flow, was dismissed with "used in tests" and no comment. It's a false positive in production code, not test code (§5). | The founder can add a comment to #26 that gives the real reason. #24 and #25 can be reopened, so the next analysis marks them fixed. Optional | Founder's choice |

## 4. Open Dependabot alerts

#68 closed #2, #4, #5, #7, #9 and #11, so 5 are open, all medium. Phase 1 predicted exactly these
five. None can be reached with outside input. GitHub marks them `runtime` scope, but each comes in
through tooling or a fixed glob pattern, as phase 1 §4 explains.

| # | Sev | Package | Path | Fix |
|---|---|---|---|---|
| 1 | medium | `esbuild` 0.18.20 (GHSA-67mh-4wv8-2f99) | `better-auth` → `drizzle-kit` → `@esbuild-kit/core-utils` | When `drizzle-kit` drops the deprecated `@esbuild-kit` packages |
| 3 | medium | `minimatch` 9 and 10 (GHSA-g3hv-75wg-m249) | `eslint` (dev); `glob` 10 through `testcontainers` and `gaxios` → `rimraf` 5 | Parent upgrades (major versions) |
| 6 | medium | `glob` 10.5.0 (GHSA-3g3m-2fjr-6pw4) | `testcontainers` `archiver` (dev); `gaxios` → `rimraf` 5 | Parent upgrades |
| 8 | medium | `minimatch` 9 and 10 (GHSA-c859-jr93-m5j4) | As #3 | Parent upgrades |
| 10 | medium | `glob` 7.2.3, 10.5.0 (GHSA-c6wh-w8c3-cv3g) | `rimraf` 3 through `chrome-launcher` (dev); the `glob` 10 paths above | Parent upgrades |

G-18 is clear: no high or critical alert is open.

## 5. Spec 026 review

- **Branch pre-review at `bced278`:** 8 BLOCKING, 21 SHOULD and the NITs.
  - The one security BLOCKING (B1) was an oracle in guest extras: a note was compared with codes the
    session could not reveal.
  - The other seven were functional or test gaps.
- **All were fixed and verified at `302e198`,** with tests. The implementer's fix map is in tasks.md
  Phase 11 (T095–T105).
- **CI on the pull request** found three more issues, fixed in bd608be and 5d35510 (tasks.md
  Phase 12):
  - a tile title split at 360 px with Linux fonts;
  - two CodeQL alerts.
- **`APPROVED 5d35510`** was posted with every check green. The PR merged with
  `--match-head-commit`.
- **Founder decisions (2026-12-09):**
  - **F-01 waiver.** Block PDFs keep their metadata (author, creation tool, EXIF/GPS of embedded
    photos). Approved verbatim «Aceptar la excepción (Recomendado)», and quoted in
    `specs/026-guide-v2/plan.md` Complexity Tracking. Active content is still refused:
    `/JavaScript`, `/OpenAction` other than go-to-page, `/Launch`, embedded files, rich media and
    widget scripts, along with the magic bytes, the 10 MB cap and encrypted files.
  - **CodeQL #26** (js/request-forgery, `apps/api/src/maps/link-resolver.ts`) was dismissed as a
    false positive. The fixed origin in bd608be closed #24, but the CodeQL version in use flags any
    URL path that comes from the user. Why the guard holds:
    - the host is a literal `maps.app.goo.gl` or `goo.gl/maps/`;
    - only the path and query of a link that passed `isShortMapLink` go through (https, no user,
      password or port, exact host);
    - redirects are manual and no body is read;
    - only a lat/long pin from `readMapLink` reaches the client;
    - the route needs a session and is rate-limited per user;
    - input is capped at 2,000 characters.
  - **GitGuardian 40228168, 42906449 and 42933732** were set to Ignored. They are a synthetic Wi-Fi
    value in a test, its replacement `TEST-0000`, and a doc comment that the Generic Password
    detector read as a password. The detector flags any literal under a `password` key, so new
    fixtures should use a value built at runtime or a key name other than `password`.
  - **T089** moved out of 026 («Fusionar la 026 con solo texto (Recomendado)»). The WhatsApp button
    ships label-only. The official glyph is a follow-up in plan.md, after the founder accepts Meta's
    brand terms. The auditor reviews that SVG: no scripts, external references or event handlers;
    inlined; white on `#008069` at about 4.9:1.
- **NITs left for later:**
  - `apps/guide/styles/guide.css`: the one-column query ends at 374 px (`23.375rem`) and the
    two-column 13 px query starts at 375 px (`23.4375rem`), so a fractional viewport in between
    gets 15 px titles. Range syntax closes the gap.
  - The brand-shell test title still says "320 and 360 px".
  - The iPad user-agent check.

## 6. Into phase 3

- **Phase 3 is 027–030.** Specs that touch eval paths keep the branch-first review.
- **Open after phase 2:**
  - T093, the staging check of 026 (migrations 0043 and 0044, `/api/health`, a demo guide on the
    no-key path), in the implementer's closeout docs PR;
  - the Maps key per stage, when the founder creates it.
- **Owners:**
  - SCL-P2-01: whichever spec next adds a `property` migration, or the SCL-B-01/02 index PR;
  - STD-P2-01: the founder, optional.
- **Before production** (on hold), as the baseline said: SEC-B-01, SEC-B-05 and STD-B-17 to
  STD-B-20.
