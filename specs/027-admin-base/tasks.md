---

description: "Task list for spec 027 Admin base"
---

# Tasks: Admin base

**Input**: Design documents from `/specs/027-admin-base/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/api.md](contracts/api.md), [quickstart.md](quickstart.md)

**Tests**: Constitution V and the plan ask for tests first. Each story lists its tests before its
code; they fail until the story's code lands. No eval input changes, so the eval jobs run on the
fake model.

**Organization**: Tasks are grouped by user story. Phase 2 holds the schema, migrations, contracts,
domain helpers, the admin guard and the admin record, which every story needs. Each story leaves
`pnpm lint`, `pnpm typecheck` and `pnpm test` green and is committed on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: The user story the task belongs to (US1–US6)
- Paths are from the repository root; `(admin)` = `apps/portal/app/[locale]/(admin)/admin`;
  `i18n` = `packages/i18n/messages/{es,en}.json`

---

## Phase 1: Setup

- [X] T001 Confirm the next migration numbers (`0045`, `0046`) in `packages/db/migrations/meta/_journal.json` and that no file under the CI eval path filters (`.github/workflows/ci.yml` lines 223–235) is in this spec's scope

---

## Phase 2: Foundational (blocks every story)

### Tests first

- [X] T002 [P] Domain unit tests in `packages/domain/test/network/network.test.ts`: `canChangeBusinessStatus` (allowed and refused transitions), `missingBusinessData`, offer bounds ("guest discount 1–10 000 bp; each commission ≥ 0; their sum 1–5 000") with `offerRuleViolations`, `businessPaysBp`, `parsePercentToBp`, `formatPercentBp` («5,5 %» in es, "5.5%" in en, two decimals at most), `offerTimeline`, and hours validation ("0–2 ranges per day", no overlap, `close < open` past midnight)
- [X] T003 [P] Domain unit tests in `packages/domain/test/admin/admin-snapshot.test.ts`: `adminSnapshot` masks keys matching the security-event forbidden-key pattern as `"[changed]"`/`"[unchanged]"`, keeps plain values, and caps the serialized entry at 16 KB with a cut marker
- [X] T004 [P] DB integration tests in `packages/db/test/integration/network-rls.test.ts`: for each new table, a host session and a session with no user read and write nothing; a staff session (`user.is_staff = true`) can; `network_setting` is readable by any `guidesk_app` session and writable only by staff; `ai_help_usage` follows workspace RLS
- [X] T005 [P] DB integration tests in `packages/db/test/integration/admin-action.test.ts`: UPDATE and DELETE on `admin_action` are refused for `guidesk_app` and by the trigger; a staff session cannot insert a row with another `staff_user_id`; the 16 KB checks hold
- [X] T006 [P] DB integration tests in `packages/db/test/integration/business-offer.test.ts`: the immutability trigger refuses every update, refuses DELETE of a started version, allows DELETE of a scheduled one; unique `(business_id, valid_from)`

### Implementation

- [X] T007 Add the tables of data model §1–§9 in `packages/db/src/schema/network.ts` (zone, business, business_offer, business_access, souvenir, network_image, network_setting, ai_help_usage) and `packages/db/src/schema/admin.ts` (admin_action), with every check and index from data-model.md; export them from `packages/db/src/schema/index.ts`
- [X] T008 Generate `packages/db/migrations/0045_admin_base.sql` with drizzle-kit and review it
- [X] T009 Write `packages/db/migrations/0046_admin_base_rls.sql`: `app_is_staff()` (SECURITY DEFINER, STABLE, pinned `search_path`); ENABLE + FORCE RLS, `_system` policies and `guidesk_app` policies and grants per data-model.md; the `admin_action_append_only` and `business_offer_immutable` triggers; `REVOKE UPDATE, DELETE, TRUNCATE ON admin_action FROM guidesk_app`; seed `zone` (`la-fortuna`, «La Fortuna») and `network_setting` (id 1, cap 30); register it in the journal
- [X] T010 [P] Domain: `STAFF_PASSKEY_WINDOW_MS` (12 h) and `isStaffPasskeyRecent` in `packages/domain/src/security-policy.ts`; `packages/domain/src/network/index.ts` (categories, statuses, `canChangeBusinessStatus`, `missingBusinessData`, offers, hours, links, `AI_HELP_CAP_DEFAULT`); `packages/domain/src/admin/` (`ADMIN_ACTIONS`, `adminSnapshot`); `staff.granted` and `staff.revoked` with their metadata allowlist in `packages/domain/src/security-events.ts`; exports in `packages/domain/src/index.ts`
- [X] T011 [P] Contracts in `packages/contracts/src/admin.ts` (businesses, offers, accesses, images, souvenirs, accounts, settings) per contracts/api.md, exported from `packages/contracts/src/index.ts`
- [X] T012 `apps/api/src/admin/`: `AdminGuard` and `@AdminRoute()` (research R2: 404 for non-staff, `step_up_required` with `methods: ["passkey"]` unless the assurance method is `passkey` within 12 h, `passkey_required` without a passkey; the 10-minute window for «Sacar de la red» is checked by its service), `AdminLogService.record(tx, entry)` writing `admin_action` through `adminSnapshot`, the new problem codes in `apps/api/src/common/problem.ts` and their titles in `problem.filter.ts`, and `AdminModule` in `app.module.ts`
- [X] T013 [P] Staff commands: `packages/db/src/cli/staff.ts` with `packages/db/src/staff-admin.ts` (`staff:grant`, `staff:revoke`, by email, security event with no metadata in the same transaction, exit 4 for an unknown email), the two scripts in `packages/db/package.json`, a `staff` branch in `scripts/aws-task.sh`, and `packages/db/test/integration/staff-cli.test.ts`
- [X] T014 Run `pnpm --filter @guidesk/db lint:rls` and the T002–T006 tests until green

**Checkpoint**: the schema, guard and admin record exist; stories can start.

---

## Phase 3: User Story 1 - Staff sign in to their own admin portal (P1) 🎯 MVP

**Goal**: staff reach `/es/admin` with a recent passkey; everyone else gets nothing.

**Independent test**: spec US1.

### Tests first

- [X] T015 [P] [US1] API integration test `apps/api/test/integration/admin-access.test.ts`: an `it.each` over every route registered under `/v1/admin` (read from the Nest router, so a new route without the guard fails) for anonymous, host owner, staff without a passkey, staff with a passkey assurance 12 h 1 min old, staff signed in with an emailed code, and staff with a fresh passkey; expected 404 / 404 / `passkey_required` / `step_up_required` / `step_up_required` / allowed; plus `GET /v1/me` `isStaff`
- [X] T016 [P] [US1] Portal unit test `apps/portal/test/admin-frame.test.ts`: the menu shows Comercios, Souvenirs, Cuentas in that order, the «Admin» pill, «Equipo Guidesk · Admin Guidesk», no workspace switcher, and the link back to the host portal
- [X] T017 [P] [US1] e2e `e2e/specs/admin-access.spec.ts`: a host sees not-found at `/es/admin`; a staff account with a virtual authenticator signs in with the passkey and lands on «Comercios y ofertas»; signed in with an emailed code it gets the passkey dialog first; axe at 375 and 1280 px

### Implementation

- [X] T018 [US1] `GET /v1/admin/me` and `GET /v1/admin/zones` in `apps/api/src/admin/admin.controller.ts`; `isStaff` in `GET /v1/me` (`apps/api/src/account/me.service.ts` and the contract)
- [X] T019 [US1] Portal frame: `apps/portal/components/admin/destinations.ts` (`ADMIN_DESTINATIONS`), `admin-frame.tsx` reusing `NavLink`, `PageHeader`, the bottom bar and skeletons, the logo with a neutral «Admin» pill (C15); `(admin)/layout.tsx` loading `/v1/admin/me` (404 → `notFound()`, `step_up_required` → `StepUpDialog` limited to passkeys, `passkey_required` → a notice linking to «Mi cuenta»); `(admin)/page.tsx` redirecting to `businesses`; `apps/portal/lib/admin-api.ts`
- [X] T020 [US1] `StepUpDialog` accepts a `methods` restriction (`apps/portal/components/step-up-dialog.tsx`, `apps/portal/lib/step-up.ts`)
- [X] T021 [US1] «Admin Guidesk» link in «Mi cuenta» for staff (`apps/portal/components/account-settings.tsx` or `shell-account.tsx`)
- [X] T022 [US1] Admin strings in i18n (`admin.frame`, `admin.access`)

**Checkpoint**: US1 works on its own (an empty Comercios page).

---

## Phase 4: User Story 2 - Staff add and run the network's businesses (P1)

**Goal**: businesses with address, pin, hours, photos, links, booking settings and statuses.

**Independent test**: spec US2.

### Tests first

- [X] T023 [P] [US2] API integration test `apps/api/test/integration/admin-businesses.test.ts`: create, read, update with revision (stale → `409 version_conflict`), list with chip counts, every status transition (allowed, `invalid_transition`, reason required), «Sacar de la red» without a fresh step-up refused, one `admin_action` per write with before/after, invalid links, phone, address and pin refused
- [X] T024 [P] [US2] API integration test `apps/api/test/integration/admin-images.test.ts`: presign bounds (type, 10 MB, 6 per business → `too_many_images`), complete enqueues `network-image.process`, signed read only when ready, delete
- [X] T025 [P] [US2] Worker test `apps/worker/test/integration/network-image-process.test.ts`: waits for the scan, cleans through the sandbox image path, marks ready or rejected (HTML posing as JPEG → rejected, nothing stored)
- [X] T026 [P] [US2] Portal unit tests `apps/portal/test/hours-editor.test.ts` and `business-form.test.ts`: closed days, two ranges, past midnight, overlap message; the form's body, round trip and field errors (the address and picker fields render in the T027 e2e)
- [X] T027 [P] [US2] e2e `e2e/specs/admin-businesses.spec.ts`: create a business with every field (pin by «Pegar enlace»), «Nuevo comercio» and a list row opened as document loads with the picker's Permissions-Policy, chips, master-detail at 1280 px and the detail page at 375 px, a photo through the real pipeline, an offer and a new version with the host commission at 2,5 % (US3), an access added, changed and removed (US4), «Mandar aviso» with its reason and date in the history, «Sacar de la red» with the passkey dialog forced by aging the assurance past 10 minutes, «Volver a activar»; axe

### Implementation

- [X] T028 [US2] `apps/api/src/admin/businesses.service.ts` and `businesses.controller.ts`: service and controller for `GET/POST /v1/admin/businesses`, `GET/PUT /v1/admin/businesses/:id`, `POST …/status`, `PUT …/photos`, on the request handle, with revisions, `canChangeBusinessStatus`, `missingBusinessData`, the 026 address and pin validators, and `AdminLogService` (`business.created`, `business.updated`, `business.status_changed`); the detail's `history` from `admin_action` by `business_id`
- [X] T029 [US2] `apps/api/src/admin/images.service.ts` and `images.controller.ts` (`POST /v1/admin/images`, `…/complete`, `GET`, `DELETE`) presigning `uploads/{NETWORK_SCOPE_ID}/{id}` with the uploads storage port and signing reads with `MediaStoragePort`; `image.added` / `image.removed` records
- [X] T030 [US2] Worker: move the scan wait and outcome mapping from `apps/worker/src/jobs/media-process.ts` into `apps/worker/src/jobs/scan.ts`; add `apps/worker/src/jobs/network-image-process.ts` and its queue in `packages/domain` `JOB_QUEUES`, registered in the worker
- [X] T031 [US2] Move the `AddressFields` and `MapPicker` strings to shared `address` and `map` i18n namespaces and update `apps/portal/components/properties/address-fields.tsx`, `map-picker.tsx` and their tests
- [X] T032 [US2] Portal: `(admin)/businesses/layout.tsx` (master-detail grid from 1024 px), `businesses/page.tsx` (`BusinessList` with the segmented chips, C11), `businesses/new/page.tsx` and `businesses/[businessId]/page.tsx` (`BusinessForm` with `AddressFields`, `MapPicker`, `HoursEditor`, links, booking fields, `PhotoManager`; the detail with status actions and `StatusDialog`), status pills by meaning (C3), «Faltan datos»
- [X] T033 [US2] Picker routes: add `/admin/businesses/{id}` (which also matches `/new`) to `isPickerPath` in `apps/portal/lib/csp.ts` and `PICKER_ROUTES` in `apps/portal/lib/permissions.ts`, and the three admin routes to `bundle-budget.json`; header tests prove the other admin routes keep the default policies
- [X] T034 [US2] Business strings in i18n (`admin.businesses`)

**Checkpoint**: US1 + US2 work.

---

## Phase 5: User Story 3 - Staff set each business's offer (P1)

**Goal**: one current offer per business as immutable versions.

**Independent test**: spec US3.

### Tests first

- [X] T035 [P] [US3] API integration test `apps/api/test/integration/admin-offers.test.ts`: first offer; a change ends the previous version at the new start; a scheduled version replaces an earlier scheduled one and becomes current when its time comes; `offer_changed` on a stale `latestOfferId` (the newest version, scheduled ones included), two saves at once give 201 and 409, `conditionEn` kept; every bound refused with its rule; deleting a started version → `409 offer_started`; records `offer.version_created` / `offer.version_cancelled` (written with the clock time, so one write's records keep their order)
- [X] T036 [P] [US3] Portal unit test `apps/portal/test/offer-editor.test.ts`: «El comercio paga» is the sum, decimal comma in es, refusals named, «Versiones anteriores» and «Programada»

### Implementation

- [X] T037 [US3] Offers in `apps/api/src/admin/offers.service.ts` and `business-parts.controller.ts` (`POST …/offers`, `DELETE …/offers/:offerId`), under `SELECT … FOR UPDATE` on the business (research R8)
- [X] T038 [US3] Portal `OfferCard` with its editor in the business detail (`apps/portal/components/admin/offer-editor.tsx`, helpers in `apps/portal/lib/admin/offers.ts`)
- [X] T039 [US3] Offer strings in i18n (`admin.offers`)

---

## Phase 6: User Story 4 - Staff give a business its panel accesses (P2)

### Tests first

- [X] T040 [P] [US4] API integration test `apps/api/test/integration/admin-accesses.test.ts`: add (lowercased email, pending), duplicate → `409 access_exists`, the same email on another business accepted, change role, remove, `blocked` while the business is out, records

### Implementation

- [X] T041 [US4] Accesses in `apps/api/src/admin/accesses.service.ts` and `business-parts.controller.ts`
- [X] T042 [US4] Portal `AccessList` (`apps/portal/components/admin/access-list.tsx`) with «+ Agregar», role select and remove dialog; strings in i18n (`admin.accesses`)

---

## Phase 7: User Story 5 - Staff keep the souvenir catalog (P2)

### Tests first

- [X] T043 [P] [US5] API integration test `apps/api/test/integration/admin-souvenirs.test.ts`: create with a Souvenirs shop, a non-souvenir or out shop refused, bounds ("points 1–100 000", "cost 1–1 000 000"), pause, `shop_out`, stale revision, records
- [X] T044 [P] [US5] e2e `e2e/specs/admin-souvenirs.spec.ts`: add a souvenir with its photo, pause and edit it; a table at 1280 px and stacked rows at 375 px; axe

### Implementation

- [X] T045 [US5] Souvenirs in `apps/api/src/admin/souvenirs.service.ts` and `souvenirs.controller.ts` (`GET/POST /v1/admin/souvenirs`, `GET …/shops`, `PUT …/:souvenirId`); a souvenir keeps a shop that left the list, paused only
- [X] T046 [US5] Portal `(admin)/souvenirs/page.tsx` with `SouvenirCatalog` (`apps/portal/components/admin/souvenir-catalog.tsx`: table from 1024 px, stacked rows below, C20) and its `SouvenirForm` dialog with the photo; `formatColones` in the domain; unit test `apps/portal/test/souvenir-form.test.ts`; strings in i18n (`admin.souvenirs`)

---

## Phase 8: User Story 6 - Staff look after host accounts from the portal (P2)

### Tests first

- [X] T047 [P] [US6] API integration test `apps/api/test/integration/admin-accounts.test.ts`: totals, pages of 25, search by name and by member email (with `%` and `_` escaped), statuses demo / at cap / ok, plan and custom-limit changes with note and `expected` (the plan and custom limits seen; a stale limit is refused too), a top-up retried with the same Idempotency-Key granted once, top-up grant and correction (the cases of the old `plan-cli.test.ts`), each with `admin_action` and the security event carrying the staff actor; 1 000 seeded accounts searched in under 1 s
- [X] T048 [P] [US6] API integration test `apps/api/test/integration/admin-demo.test.ts`: demo creation for a verified email, unknown and unverified refused, refused when `STAGE=production`, the result has no code or stay link (replaces `demo-seed.test.ts`'s CLI cases)
- [X] T049 [P] [US6] API integration test `apps/api/test/integration/ai-help-cap.test.ts`: interview start and block redraft count once each; at the cap → `429 ai_help_limit_reached` with `renewsAt` and no job enqueued; the first draft and extractions not counted; raising the cap applies at once; 20 parallel starts never pass the cap
- [X] T050 [P] [US6] e2e `e2e/specs/admin-accounts.spec.ts`: search by email, +50 with a note, correct it, change the plan, set the AI-help cap; axe

### Implementation

- [X] T051 [US6] `packages/db/src/plans/admin.ts`: functions take the staff actor, write `admin_action` and actor-bearing security events in their transaction; drop `formatPlanReport`, `formatTopUps`, `parseCustomLimit`, `parseTopUpReplies`; export from `packages/db/src/index.ts`
- [X] T052 [US6] `packages/db/src/admin/accounts.ts` (`listAccounts`, `accountDetail`) and `packages/db/src/ai-help.ts` (`consumeAiHelp`, research R13)
- [X] T053 [US6] `apps/api/src/admin/accounts.controller.ts`, `accounts.service.ts` and `settings.service.ts` in the admin module, on the owner handle: list, detail, plan, top-ups, correction, demo (`seedDemo` with the API's `Vault`, `assertDemoAllowed`), settings (`GET/PUT /v1/admin/settings` on the request handle)
- [X] T054 [US6] AI-help cap at `InterviewsService.start` (`apps/api/src/interviews/interviews.service.ts`) and `GuidesService.redraftSection` (`apps/api/src/guides/guides.service.ts`), before the daily `consumeAi`; the portal shows the cap message where interviews start and blocks are redrafted
- [X] T055 [US6] Portal `(admin)/accounts/page.tsx`: `AccountsTable` (search, pages, status pills), `AccountPanel` (plan and custom limits with note), `TopUpControl` (+50, +100, «Otra cantidad», note, open top-ups, correction, «El precio de las recargas está por definir»), `DemoAccountForm` (hidden when `demoAllowed` is false), `AiHelpCapField`; strings in i18n (`admin.accounts`, and the host-side cap message)
- [X] T056 [US6] Remove the replaced commands: `packages/db/src/cli/plan.ts` and its five scripts, `packages/db/test/integration/plan-cli.test.ts`, `apps/api/src/cli/demo-seed.ts` and the `demo:seed` script, the CLI cases of `apps/api/test/integration/demo-seed.test.ts`, the `plan` and `demo` branches of `scripts/aws-task.sh`, `e2e/helpers/plan.ts` (callers move to a SQL helper on the e2e database), and their mentions in `docs/pilot-readiness.md`, `docs/operations/*` and spec 014's contract (a superseded note)

---

## Phase 9: Polish & cross-cutting

- [X] T057 [P] Bundle budget entries for the admin routes in `apps/portal/bundle-budget.json`; run the check
- [X] T058 [P] i18n parity (es, en) and the portal i18n tests
- [X] T059 [P] `docs/architecture/security.md`: SEC-27 records the 12-hour value as set by spec 027; `docs/operations/aws.md` documents `aws-task.sh <stage> staff`
- [X] T060 `pnpm knip`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, the DB and API integration suites, `lint:rls` and the admin e2e specs green; quickstart local steps run (steps 2–8 through the admin e2e specs, which follow them; full local run at a1c30bd, auditor's run every spec green)
- [X] T061 Auditor pre-review, then the pull request with the eval cost (USD 0) and the staging plan (gSoto23/guide#73; approved at 5387371 after review round 1)
- [X] T063 Review round 1 (auditor, 2026-12-09): staff purge keeps the admin records and offer versions (0047), image job sent after commit with a scan timeout and orphan cleanup, list caps, offer and plan races, redraft `already_queued`, idempotent creations, picker document loads, shared passkey dialog and lost-role redirect, conflict reloads, focus return, Costa Rica offer times, the shared network lists (U-01), RLS write refusals on every network table, and the e2e above; item 12 (founder decision of 2026-12-09 on A-03): `AdminStepUp` on the money and access writes, checked route by route in `admin-access.test.ts`, the waiver in Complexity Tracking, SEC-27 and FR-005 updated
- [X] T062 After merge: staging check per quickstart (refusals and migrations; the staff steps once the founder sets the flag or says to set it), recorded in quickstart in a closeout PR (2026-12-09: refusals and migrations; staff steps 4–7 run on staging the same day after the founder's grant, see quickstart.md)

**Follow-ups from the auditor's approval (non-blocking, in a fix PR after this closeout):**
- [X] F1 A sweep for network images left in `processing` when the after-commit send fails or the job's last attempt expires: the daily retention job rejects them an hour after they were added (`scan_timeout`) and deletes their upload and media (`retention.test.ts`).
- [X] F2 The 0047 triggers: also require `pg_trigger_depth() > 1`, with a test, so only the foreign-key action can clear `staff_user_id` / `created_by` (migration 0048; `admin-action.test.ts`, `business-offer.test.ts`).
- [X] F3 The `row!` / `request.auth!` assertions left in the admin services: `onlyRow` and `staffAuth` / `staffCaller` (`apps/api/src/admin/rows.ts`, `caller.ts`).
- [X] F4 Answer 404 from the server at `/{locale}/admin…` for anyone who is not staff (research R2), instead of HTTP 200 with the browser gate's not-found: `apps/portal/proxy.ts` asks `/api/v1/admin/me` through `PORTAL_URL` (in AWS the API is reached only through CloudFront) and rewrites to an unknown path on `unauthenticated` or `not_found`; any other answer, an error or a 3-second timeout leaves the page to the browser gate (`lib/admin-door.ts`, `test/admin-door.test.ts`, `e2e/specs/admin-access.spec.ts`).

---

## Dependencies & Execution Order

- Phase 2 blocks every story. US1 comes first (the frame every page uses).
- US2 before US3 and US4 (offers and accesses live in the business detail).
- US5 needs US2 (shops are businesses; photos use the image pipeline).
- US6 depends only on Phase 2 and US1.
- Polish last.

### Parallel opportunities

- T002–T006, T010, T011 and T013 run in parallel.
- Within a story, the test tasks marked [P] run together.
- US5 and US6 can run in parallel after US2.

## Implementation Strategy

1. Phase 2, then US1: the MVP is an admin portal that only staff can open.
2. US2 and US3: the network can be entered.
3. US4 and US5: what 028 and 029 need.
4. US6: the commands go away.
5. Polish, the auditor, the PR.
