# Phase 3 audit, 2026-12-10 (draft until R2 on 2026-12-13)

Audit of `main` at `56b527e`, the end of phase 3 of
[the implementation plan](../plans/commission-network-implementation.md). Phase 3 is four specs:
- 027, the admin base, merged as PR #73;
- 028, the Benefits code, PR #76;
- 029, the provider panel, PR #79;
- 030, WhatsApp bookings, PR #86.

The audit compares against [the phase 2 audit](phase-2.md) (`4b5b129`) and
[the baseline](baseline-2026-12-08.md), and uses their IDs and severities. The rules are in
[standards.md](standards.md).

> **Draft.** 030's staging check T063 passed on 2026-12-10 except check 11 (R2), which runs with the
> founder on Sunday 2026-12-13. §6 gets that result, and the phase closes when it lands. CodeQL
> alert #29 (§3, STD-P3-01) was fixed in code by #96 and closed on `main` on 2026-12-11.

- **Merged since phase 2:** 23 pull requests.
  - Specs: #73 (027), #76 (028), #79 (029) and #86 (030).
  - Follow-ups and fixes:
    - #75: 027 F1–F4;
    - #78: test flakes;
    - #81: modal dialogs;
    - #84 and #85: the provider's first sign-in;
    - #87 to #90: 029 F6–F9;
    - #91: Meta's WhatsApp glyph.
  - Docs: #71, #72, #74, #77, #80, #82, #83, #92 and #93.

  In all, 550 files changed, 196,930 lines added and 1,469 removed. 137,379 of the added lines are
  drizzle snapshots. There are 12 new migrations (0045–0056).
- **Method:**
  - Each baseline finding whose named files phase 3 changed (45 of 97) was read again in the diff
    `4b5b129..56b527e`.
  - The new migrations were checked for foreign keys without an index, views, and definer functions
    without a fixed `search_path`.
  - The tools in §1 ran locally on `1669aad`, the head of #86. `main`'s code is the same tree: only
    the docs PRs #92 and #93 came after. Where noted, results were read from CI on `main`.
  - GitHub alerts were read through the API.
  - No AWS, no paid calls of my own, no production data.
- **Each spec** was reviewed on every head until its `APPROVED <sha>` (§5).

## Summary

- **CI on `main` is green** up to `867c34d` (run 48660819199: verify, e2e, performance). CodeQL
  passes on `56b527e`, and every staging deploy succeeded. The eval jobs skip `main` pushes by
  design.
- **One BLOCKING item was found on `main` and is now closed: G-14.**
  - CodeQL alert #29 (js/missing-await, a quality rule) came in with 030 US3.
  - The code behaved correctly, but G-14 allows no new alert. A one-line code fix (#96) closed it on 2026-12-11 (§3).
  - It was also open on #86's merge ref when I approved. I checked the CodeQL check, not the PR's
    alert list. Approvals now check both.
- **Baseline:** 1 fixed, 96 open, 4 slightly worse.
  - SCL-B-12 (HIGH) is fixed: a redraft is keyed by section (027 FR-037).
  - Worse: SCL-B-13, SCL-B-16, SCL-B-17 and SCL-B-21. The worker took three new queues, five
    retention rules and one more per-minute cron, on the same single small task (§2).
  - 8 HIGH findings are still open.
- **New findings, eight, all LOW or INFO** (§3). One of them, STD-P3-01, was BLOCKING by G-14
  until #96 closed it.
- **Founder decisions in phase 3** (§5):
  - 027 A-03: a passkey for money and access writes;
  - 029: commission visibility;
  - 030: answers R1–R5;
  - keep Meta's WhatsApp glyph as is.

  No CodeQL or GitGuardian dismissals.
- **Dependabot:** the same 5 alerts, all medium, none high or critical, so G-18 is clear (§4).
- **Evals:** no paid runs in phase 3; no eval path changed. Spend stays at about USD 6.63 of the
  USD 20 budget.

## 1. Tool results

| Check | Result on `1669aad` (= `main`'s code) | Phase 2 (`4b5b129`) |
|---|---|---|
| `pnpm audit --prod --audit-level high` | 0 high or critical; 5 moderate (the open Dependabot alerts, §4) | Same |
| `pnpm audit --audit-level high` (dev too) | 0 high or critical; 5 moderate | Same |
| `pnpm knip --treat-config-hints-as-errors` | 0 issues | 0 issues |
| `pnpm lint` (`--max-warnings 0`) | Passes | Passes |
| `pnpm typecheck` | Passes. Test files are still not type-checked (STD-B-01) | Passes |
| `pnpm test` | 25 tasks pass; 1,436 tests | 25 tasks; 1,164 tests |
| `pnpm test:integration` | 167 files, 1,147 tests pass (db 195, api 744, worker 208) | 130 files, 815 tests |
| `pnpm lint:rls` | Passes | Passes |
| e2e (G-17) | 74 spec files pass locally on a fresh database and in CI; 17 are new in phase 3. Flakes under load are listed in STD-P3-03 | 57 specs |
| Portal bundles | Largest route 160.9 / 175 KB (`/es/admin/businesses/[id]`, new in 027); editor chunk 123.8 / 130 KB. All 18 new `page.tsx` routes have a budget entry | 155.4 / 175; 123.8 / 130 |
| Guide size | Script 11.4 / 15 KB; first visit 23.2 / 150 KB (Benefits 22.1, business 23.7, booking 23.2); chat 6.1 / 30 KB | 5.6 / 15; 15.6 / 150; 5.5 / 30 |
| Lighthouse CI | Every assertion passes in CI on `main` (run 48660819199). Phase 3 added the signed-out `/es/provider/sign-in` | Every assertion passes |
| Finder copies | None tracked | None tracked |
| Evals on the real model | None run: no eval path changed (027–030 quickstarts). `main` pushes skip them by design | All met on 5d35510 |
| Eval spend | About USD 6.63 of USD 20, as each phase-3 quickstart records (phase 2 estimated 6.70 from CI logs) | About USD 6.70 |
| CodeQL | 0 open. #29 was opened by 030 and fixed by #96 (§3). #27 and #28 appeared on #88's merge ref and were fixed in code before merge (de23beb). No dismissals in phase 3; #9, #23 and #26 as before | 0 open |
| Secret scanning | 0 open | 0 open |
| GitGuardian | The check passed on every phase-3 head I approved. No new incident was raised to me | 3 set to Ignored by the founder |
| Dependabot | 5 open, all medium (§4) | 5 open, all medium |

The guide script grew from 5.6 to 11.4 KB of its 15 KB budget with Benefits (028) and bookings
(030). That is within budget, but 032 and later guide work should watch it.

## 2. Baseline findings

### Fixed

| ID | Sev | Fixed by | Now |
|---|---|---|---|
| SCL-B-12 | HIGH | #73 (027 FR-037) | `apps/api/src/guides/guides.service.ts:250-258` sends `guide.draft` (a `stately` queue) with `singletonKey: sectionId`. A redraft of a block that is already queued answers 409 `already_queued`, so a waiting redraft is no longer dropped while still counted against the limit. |

### Made worse

| ID | Sev | What changed | Fix |
|---|---|---|---|
| SCL-B-13 | MEDIUM | Two new queues, `network-image.process` (027) and `invoice-photo.process` (029), have no entry in `QUEUE_POLICIES` (`packages/domain/src/jobs.ts:53`), so they use pg-boss's `standard` policy. Their senders pass a `singletonKey` (`admin/images.service.ts:118`, `provider/invoice-photos.service.ts:122`). A standard queue only deduplicates by key with `singletonSeconds`, so the key does nothing. `booking.tick` is correctly `singleton`. | Give both queues a `stately` or `short` policy, or drop the key. The handlers should stay idempotent either way |
| SCL-B-16 | HIGH | The same single 0.25 vCPU worker task, with no scaling, takes two more `boss.work` queues at `localConcurrency: 2` each (`apps/worker/src/main.ts:161-185`) and one more per-minute cron (`booking.tick`). Chat concurrency is still 8. | Unchanged from the baseline: size and scale the worker before production |
| SCL-B-17 | MEDIUM | The two new queues are created with no `deadLetter` (`main.ts:161`, `:174`), and their sends retry 8 times. A photo or image that keeps failing ends in `failed`. 027's sweep marks stuck network images, and retention clears orphan invoice photos, but nothing alerts. | As the baseline: a dead-letter queue or an alarm. This is also D-07's last clause for new queues |
| SCL-B-21 | MEDIUM | `apps/worker/src/jobs/retention.ts` is still one sequential handler. Phase 3 added five rules: stuck network images, orphan invoice photos, expired invoice photo files, purchase locations after 12 months, and bookings after 12 months. The two photo rules call storage one object at a time. The new rules are batched (200 or 1,000) and indexed (`purchase_location_retention_idx`, `booking_date_idx`). The stuck-image UPDATE has no LIMIT. | As the baseline: split retention into one job per rule |

### Touched by phase 3, status unchanged

Phase 3 changed the files behind these findings, but not the part each finding is about:

- **SEC-B-05:** `DATABASE_APP_URL` is still unset; `rls.ts` adds the provider's `set_config` only.
- **SEC-B-08, PERF-B-06:** the new guide Benefits and booking routes still fetch the API through the
  guide's own CloudFront.
- **SEC-B-12:** the proxy matcher is unchanged (`apps/portal/proxy.ts:55`).
- **SEC-B-14:** the CSRF hook is unchanged. `bootstrap.ts` adds a body parser for the booking form.
- **SEC-B-16:** both CSPs widen (the portal for the provider pages, the guide's `form-action` for the
  booking form) and still have no `report-to`.
- **SEC-B-26, STD-B-11:** `auth.route.ts` adds the provider's sign-up mark. The Fastify logger is
  still off.
- **SEC-B-27:** the scan moved out of `media-process.ts` into `scan.ts`, and invoice photos and
  network images go through it. Voice notes and CSV files still skip it.
- **SCL-B-04:** `calendar.service.ts` adds the stay's Benefits code. The security-log JSON lookups are
  untouched.
- **SCL-B-08:** the per-item loops are untouched.
- **SCL-B-15:** `guide-media.service.ts` still sends its job before commit. The new
  `RequestDb.afterCommit` is used only by the new services: admin images, invoice photos, provider.
- **SCL-B-18:** `csv.ts` now requires a map pin. A retry can still create duplicates.
- **SCL-B-24:** the RLS transaction still spans the whole handler. `rls.interceptor.ts` only adds the
  after-commit hook.
- **SCL-B-25, SCL-B-32, SCL-B-33:** the purge pool, `calendar.refresh` concurrency and the
  every-minute translate sweep are unchanged; `main.ts` only adds queues.
- **SCL-B-26, SCL-B-28, SCL-B-29:** the conversation batch is still 1,000, the unused-media rule is
  untouched, and the old statements are still unbounded.
- **SCL-B-30:** see the note below.
- **SCL-B-31:** only the chat's WhatsApp glyph changed. The poll is the same as in phase 2.
- **SCL-B-34:** the guide home adds one Benefits query.
- **PERF-B-01:** every phase-3 portal route has a budget entry. The stay calendar routes are still
  missing.
- **PERF-B-02:** `lighthouserc.json` adds `/es/provider/sign-in`, signed out. Signed-in pages are
  still measured on their skeleton.
- **PERF-B-04, PERF-B-05:** the new guide routes use `CACHE.guide` with the language in the path.
  Cover handling is unchanged.
- **STD-B-13:** the guide client still maps every failure to `{ kind: "error" }`. The new Benefits
  calls use the same path.
- **STD-B-17:** `problem.filter.ts` adds 37 problem titles and still only logs. The API has no error
  reporting yet.
- **STD-B-18, STD-B-21:** the three new worker handlers run in `runInJobSpan` and add counters. There
  is still no `captureException`, and logs are plain text.
- **STD-B-19:** `infra/services.ts` adds two S3 IAM statements (#87). There is still no OTEL
  endpoint.

Only unrelated lines changed in the files of SEC-B-18, SEC-B-19, SEC-B-23, SCL-B-06, SCL-B-23,
STD-B-02, STD-B-04 and STD-B-07.

**Note on SCL-B-30 (retention):** phase 3 added tables that retention never reads: `benefit_code`,
`code_validation`, `redemption`, `points_entry`, `missing_purchase_report` and `admin_action`. Most
are ledger or audit records that the specs mean to keep. 031 (earnings and payouts) should confirm
each one's retention in `docs/architecture/security.md`'s data map. This is not checked here.

### Still open, unchanged

The other 52 findings are in files phase 3 did not change. Phase 2's lists still apply, without
SCL-B-12.

### Needs the environment

As in phase 2: SEC-B-08, SEC-B-17, SEC-B-22, SCL-B-23 and SCL-B-36, and staging's
`security_event` partitions (SCL-B-20).

### Totals

96 open: 8 HIGH, 36 MEDIUM, 37 LOW, 15 INFO. Four are slightly worse (SCL-B-13, SCL-B-16,
SCL-B-17, SCL-B-21), each at its old severity. Phase 2's SCL-P2-01 and STD-P2-01 are still open:
no phase-3 migration touches `property`, and the CodeQL records are as they were.

## 3. New findings

| ID | Sev | Finding | Fix | When |
|---|---|---|---|---|
| STD-P3-01 | LOW; was BLOCKING by G-14, closed | CodeQL #29 (js/missing-await) at `apps/guide/src/client/guide.ts:595`, from 030 US3 (93d7798): `myBookings?.load() ?? Promise.resolve([])` inside `Promise.all`. The behaviour is correct, because the optional chain gives `undefined` when there is no list. CodeQL objects to `??` on a promise-returning call. It is open on `main` and was open on #86's merge ref. The CodeQL check passes on warnings, so the approval missed it. | `myBookings ? myBookings.load() : Promise.resolve([])`. Code fix, not a dismissal. Approvals now also list the PR ref's open alerts | Done: #96 (`9c59fb4`), alert closed on `main` 2026-12-11 |
| SEC-P3-01 | LOW | `purchase_guard` (0052, 0056) bounds `purchase.device_time` only from above, by `received_at` + 5 minutes and by the validation's (and a booking's) 24-hour window. It never bounds it from below by the validation's `created_at`. So the 24-hour windows of 029 (`valid`) and 030 (`booking`) trust the phone's clock: a purchase sent late with an earlier device time is accepted. The offline queue needs late sends, so the window can't use `received_at`. | Refuse `device_time < validation.created_at`. Record the remaining trust in the phone's clock next to location spoofing (plan §7.2), and have the purchase audit compare `received_at - device_time` | With 031, which pays commissions on these purchases |
| SEC-P3-02 | LOW | V-05: the extras request note (`packages/contracts/src/extras.ts:168`, `z.string().trim().min(1).max(300)`) keeps control characters. 030's booking note refuses them (`UNSAFE_TEXT`, `packages/contracts/src/bookings.ts:20-30`), added in US1 for the same gap. The note is sent to the host. | Apply the same `UNSAFE_TEXT` refinement | Next spec that touches extras |
| STD-P3-02 | LOW | D-07 on the older cron schedules: `expire-invitations`, `purge-workspaces`, `purge-accounts`, `agent-cost-check`, `service-request.tick`, `plan-usage.tick`, the translate sweep, `calendar.schedule`, `properties.purge`, `retention.daily` and `security-event.partitions` are scheduled with `{ tz: "UTC" }` only (`apps/worker/src/main.ts`). So they get pg-boss's default retries and its 15-minute expiry. Only `booking.tick` (030) sets its own. The service-request tick's span attribute is also dropped by `ALLOWED_ATTRIBUTES`. | Explicit `retryLimit` and `expireInSeconds` on each schedule, the way `booking.tick` does it. Allow the span attribute | A small worker PR |
| STD-P3-03 | LOW | Flaky tests seen in phase-3 runs. Each passed on retry or alone. They wear down CI as a gate (G-17). | Fix each, or quarantine it with an owner and a date | Before phase 4 closes |
| SCL-P3-01 | INFO | `network_setting.updated_by` → `user` (ON DELETE SET NULL, 0045) has no index. The table has one row, so the cost is nil. It's listed because it's the same class as SCL-P2-01. Every other foreign key in 0045–0056 is indexed, there is no new view, and every new definer function sets `search_path`. | None needed | — |
| STD-P3-04 | INFO | The portal's unit tests log `IntlError: INVALID_KEY` for dotted message keys: 48 lines on run 48660819199, 18 on run 48441166627. The keys are `guide.topics` entries such as `arrival.check_in_time` in `packages/i18n/messages/{en,es}.json`, which predate phase 3. next-intl validates keys outside production, so only tests and development log it, but the noise hides real stderr. | Rename the keys with `_` or nest them, and update their readers | Any i18n PR |
| SEC-P3-03 | INFO | The guide layout's privacy link and portal link open with `rel="noopener"` but not `noreferrer` (`apps/guide/src/components/layout.tsx:318`, `:327`). The guide URL carries the stay token. The portal link goes to Guidesk's own portal, so the referrer stays first-party there; the privacy link's target was not checked. | Add `noreferrer` | Any guide PR |

**STD-P3-03, the flakes:**
- **e2e, failed under the full local run and passed alone:**
  - `benefits-host.spec.ts:72`, focus back on «Extender» after Guardar, mobile-chromium: three times;
  - `admin-accounts.spec.ts:9`, mobile-chromium;
  - `admin-access.spec.ts:28`, axe document-title at 375 px;
  - `house-data.spec.ts:52`, the sign-in helper's timeout (`e2e/helpers/guest.ts:21`, `:25`).
- **API:**
  - `mfa-threshold.test.ts` computes TOTP codes from `Date.now()` near a 30-second window edge (run
    48474953108);
  - `guest-chat.perf.test.ts` p95 went over 300 ms on CI (319 and 325 ms).
- **Guide:** `benefits-pages.test.tsx` hit vitest's 5-second timeout on CI (run 48567687073). It takes
  1.3 s locally.

## 4. Open Dependabot alerts

The same five as phase 2, all medium. No new alert in phase 3. None can be reached with outside
input; each comes in through tooling or a fixed glob pattern, as phase 1 §4 explains.

| # | Sev | Package | Path | Fix |
|---|---|---|---|---|
| 1 | medium | `esbuild` 0.18.20 (GHSA-67mh-4wv8-2f99) | `better-auth` → `drizzle-kit` → `@esbuild-kit/core-utils` | When `drizzle-kit` drops the deprecated `@esbuild-kit` packages |
| 3 | medium | `minimatch` 9 and 10 (GHSA-g3hv-75wg-m249) | `eslint` (dev); `glob` 10 through `testcontainers` and `gaxios` → `rimraf` 5 | Parent upgrades (major versions) |
| 6 | medium | `glob` 10.5.0 (GHSA-3g3m-2fjr-6pw4) | `testcontainers` `archiver` (dev); `gaxios` → `rimraf` 5 | Parent upgrades |
| 8 | medium | `minimatch` 9 and 10 (GHSA-c859-jr93-m5j4) | As #3 | Parent upgrades |
| 10 | medium | `glob` 7.2.3, 10.5.0 (GHSA-c6wh-w8c3-cv3g) | `rimraf` 3 through `chrome-launcher` (dev); the `glob` 10 paths above | Parent upgrades |

G-18 is clear: no high or critical alert is open.

## 5. Spec reviews

Every spec PR was reviewed on each head, with the full gates run locally, until `APPROVED <sha>`.
Each merged with `--match-head-commit`.

| Spec | First review | Fixed and approved |
|---|---|---|
| 027 admin base (#73) | 12 BLOCKING, among them A-03 (step-up for money and access writes) | `APPROVED 5387371`, then the docs-only head `02c2ebc`; merged as `147012b`. Follow-ups F1–F4 in #75 (`ffa71d7`): a sweep for stuck network images, `pg_trigger_depth` in the 0047 triggers, and the `row!` / `request.auth!` assertions |
| 028 Benefits code (#76) | The radius zones rework and the earlier findings | `APPROVED 93bd174`. One NIT left on purpose: `benefits/me` builds the sheet from the whole country. Closeout #77, and flake fixes #78 (Panama time zone, sandbox Sentry masking) |
| 029 provider panel (#79) | 3 BLOCKING (an int4 commission overflow, a queued photo link judged by the current time, the Caja's `?day=`), 3 SHOULD, 3 NIT | `APPROVED 01ac3ba`. Follow-ups #81 (step-up and five dialogs as modal `<dialog>`), #84 and #85 (the provider's first sign-in), #87 (purchase 500 kept on the phone; IAM), #88 (commission visibility; CodeQL #27 and #28 fixed in code), #89 (401 keeps the purchase), #90 (souvenir shop points) |
| 030 WhatsApp bookings (#86) | US1: 1 BLOCKING (format), 3 SHOULD. US2: 1 BLOCKING (D-07 on `booking.tick`), 1 SHOULD. Final: 5 SHOULD (R2's window, SEC-23's exception held only by the API, a double-tap race, the query budget, tests) | `APPROVED 1669aad`. All fixed. The database now holds R2's exception: a `booking` validation needs a confirmed booking within 24 hours of its time, and the purchase is capped there too. One NIT was declined with a reason. CodeQL #29 was missed (§3) |

**Founder decisions in phase 3:**
- **027 A-03:** option 1, «Dinero y accesos (Recomendado)». A 10-minute passkey step-up on the ten
  money and access writes; waived for profile, photos and souvenirs.
- **029 commission visibility (#88, 2026-12-10):** the implementer's reading is credits folded into
  the total, and a negative total saying «Guidesk te paga». It awaits the founder's confirmation.
- **030 R1–R5 (2026-12-10):**
  - R1: the guest answers proposals and cancels before the time;
  - R2: «Vinieron: registrar» up to 24 hours after the booking's time, as SEC-23's named
    exception;
  - R3: no per-code limits;
  - R4: the month's count on the admin business page;
  - R5: bookings in Benefits when the house has no extras.
- **The WhatsApp glyph (#91, 2026-12-10):** «Dejar el archivo tal cual». Meta's SVG stays in the
  public repository, with the fallback in ADR-0011 (#92).
- **No CodeQL or GitGuardian dismissals in phase 3.**

## 6. Staging

- **027 and 028:** the admin checks were run on staging and recorded in #82.
- **029:** T064 is recorded in #80, apart from step 3. Step 3 (the business access email) waits on
  the founder's choice of inbox. The stray staging workspace from that account is also the
  founder's call.
- **030 (T063), day 1, 2026-12-10, recorded in #94:**
  - checks 1–4, 6, 8–10 and 12–14 pass;
  - 7 passes in part;
  - 5 was covered by tests, not by hand.

  The implementer lists seven non-blocking follow-ups, (a)–(g), in 030's tasks.md:
  - (a) a declined proposal reads «La cancelaste»;
  - (b) a declined proposal shows the proposed time, not the asked time;
  - (c) the booking form lists past days and times before its script loads;
  - (d) Benefits flashes the property link's text before loading;
  - (e) a script-fetch error on every guide page, likely the service worker;
  - (f) «Llegó por WhatsApp» should read «Pedida el …»;
  - (g) the 404 page's inline styles break the CSP, which predates 027.
- **030 check 11 (R2):** _waiting, Sunday 2026-12-13, 13:00–20:00 Costa Rica time. The result goes
  here._

## 7. Into phase 4

- **Phase 4 is 031–034.** 031 (earnings and payouts) starts on 2026-12-10, with the founder's
  «Ahora». Specs that touch eval paths keep the branch-first review.
- **Before this phase closes:** add R2's result to §6. STD-P3-01 is done (#96).
- **Owners:**
  - **031:** SEC-P3-01; confirming retention for the new ledger tables (SCL-B-30 note); the queue
    policy and dead letter for new queues (SCL-B-13, SCL-B-17);
  - **a small worker PR:** STD-P3-02;
  - **next extras or guide PR:** SEC-P3-02 and SEC-P3-03;
  - **any i18n PR:** STD-P3-04;
  - **the implementer:** STD-P3-03 (flakes); 030 staging follow-ups (a)–(g);
  - **still open from phase 2:** SCL-P2-01 (the next `property` migration) and STD-P2-01 (the
    founder, optional).
- **Founder:** confirm 029's commission display reading; choose the inbox for 029 step 3; decide on
  the stray staging workspace; create the Maps key per stage.
- **Before production** (on hold), as the baseline said: SEC-B-01, SEC-B-05, STD-B-17 to STD-B-20,
  and SCL-B-16 (worker sizing).
