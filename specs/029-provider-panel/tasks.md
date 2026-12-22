---

description: "Task list for spec 029 Provider panel"
---

# Tasks: Provider panel

**Input**: Design documents from `/specs/029-provider-panel/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/provider-api.md](contracts/provider-api.md),
[quickstart.md](quickstart.md)

**Tests**: Constitution V and the plan ask for tests first. Each story lists its tests before its
code; they fail until the story's code lands. No eval input changes, so the eval jobs run on the
fake model.

**Organization**: Phase 2 holds the schema, migrations, policy functions, contracts and domain
helpers every story needs. US1 (sign-in), US2 (validation) and US3 (purchase) are the P1 path; US4
(offline), US5 (redemption) and US6 (statement) are P2; US7 (A2 status) is P3. Each story leaves
`pnpm lint`, `pnpm typecheck` and `pnpm test` green and is committed on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: The user story the task belongs to (US1–US7)
- Paths are from the repository root; `portal i18n` = `packages/i18n/messages/{es,en}.json`;
  `guest i18n` = `packages/i18n/messages/guest.{es,en}.json`

---

## Phase 1: Setup

- [X] T001 Confirm `029-provider-panel` is on `main` at or after 23d3975 (028 merged) and rebase on any later `main` before the first code commit, so this spec's migrations are `0051` and `0052`

---

## Phase 2: Foundational (blocking)

### Tests first

- [X] T002 [P] Unit tests in `packages/domain/test/provider/money.test.ts`: `commissionCrc(total, bp) = floor((total × bp + 5000) / 10000)` with halves rounding up (₡30 000 at 300 bp → ₡900, at 200 bp → ₡600; ₡15 at 1 000 bp → ₡2), `guestPaysCrc(18000, 1000) = 16200`, refuses fractions, zero and totals above ₡5 000 000
- [X] T003 [P] Unit tests in `packages/domain/test/provider/window.test.ts`: `registrableUntil(validation) = createdAt + 24 h`; `isRegistrable(validationAt, deviceTime)`; `correctableUntil(receivedAt) = receivedAt + 30 min`; `clampDeviceTime(device, received)` keeps up to 5 minutes ahead and flags beyond, flags a device time before the validation
- [X] T004 [P] Unit tests in `packages/domain/test/provider/code-input.test.ts`: `normaliseCodeInput("7k3q m9xa", { prefix: "LF" }) = "LF-7K3Q-M9XA"`, the whole code wins over the prefix, a country prefix outside zones (`CR`), dashes and spaces ignored, more than 40 characters refused, and the typed text capped at 32 for storage
- [X] T005 [P] Unit tests in `packages/domain/test/provider/queue-limits.test.ts`: `canQueue({ count, bytes }, photoBytes)` refuses the 21st purchase and anything that passes 10 MB (photo bytes plus 1 KB per record)
- [X] T006 [P] PostgreSQL tests in `packages/db/test/provider-rls.test.ts`: with an access's settings a business reads only its own `code_validation`, `invoice_photo`, `purchase`, `redemption` rows; forged `app.business_id` without a matching access reads nothing; a removed access reads nothing; writes need `active` or `warned`; staff read everything; no `UPDATE`/`DELETE` on validations, redemptions and audit warnings; `business_access` can no longer be deleted by the application role
- [X] T007 [P] PostgreSQL tests in `packages/db/test/provider-triggers.test.ts`: `purchase_guard` refuses an invalid, other-business, offer-less or > 24 h validation, a photo of another validation, mismatched rates, and any update after 30 minutes or of a cancelled purchase; `purchase_points` writes `+floor(total/1000)`, the difference on a correction, the remainder on a cancellation, clamps at the balance and writes `points_shortfall`; `redemption_points` with the 028 balance trigger refuses a negative balance under two concurrent inserts; the generated commission columns match `commissionCrc`; the partial unique index allows a new purchase after a cancellation; purging a property and a workspace whose codes have validations, purchases and a redemption succeeds, and those rows keep their amounts and code text with null code and workspace links, with no ledger write

### Schema, migrations, domain, contracts

- [X] T008 Add `packages/db/src/schema/provider.ts` with `codeValidation`, `invoicePhoto`, `purchase`, `redemption`, `redemptionItem`, `auditWarning` as in data-model.md (columns, the `code` text copy and the `ON DELETE SET NULL` links to `benefit_code` and `workspace`, checks — e.g. `total_crc` "1 – 5 000 000", `declared_size` "1 – 1 048 576", `typed_code` "≤ 32 characters", `result` in `valid, expired, not_yet_valid, other_country, revoked, unknown` —, generated commission columns, `purchase_live_validation_uq … WHERE cancelled_at IS NULL`, indexes); change `network.ts` (`business_access`: statuses `pending, active, removed`, `activated_at`, `last_seen_at`, `welcomed_at`, `removed_at`, the checks) and `benefits.ts` (`points_entry`: `source` gains `correction`, `source_id` replaced by `purchase_id` and `redemption_id` with the exactly-one check); export from `packages/db/src/schema/index.ts`
- [X] T009 Generate migration `0051` with drizzle-kit (a temporary config that skips the Finder copies), and check it on a fresh database and on one at `0050`
- [X] T010 Write `packages/db/migrations/0052_provider_rls.sql`: RLS enabled and forced on the six tables with `_system`, business and staff policies; the functions of data-model.md (`app_current_user_email`, `app_business_access`, `app_current_business_id`, `app_current_business_access_id`, `app_business_role`, `app_business_writable`), all with `SET search_path = pg_catalog, public`; the triggers `purchase_guard`, `purchase_points`, `redemption_guard`, `redemption_points`, `business_access_self_guard`; grants (`SELECT, INSERT` on the new business tables, `UPDATE (total_crc, invoice_photo_id, corrected_at, cancelled_at)` on `purchase`, `UPDATE (status, activated_at, last_seen_at, welcomed_at, removed_at)` and no `DELETE` on `business_access`); the self-read and self-update policies on `business_access`; journal entry and snapshot; T006 and T007 pass
- [X] T011 Extend `packages/db/src/rls.ts` `withRlsContext` with an optional `businessId`: it calls `app_business_access(businessId)` and sets `app.business_id`, `app.business_access_id` and `app.business_role`, or reports no access
- [X] T012 [P] Implement `packages/domain/src/provider/` (`money.ts`, `window.ts`, `code-input.ts`, `queue-limits.ts`, `index.ts`) and export it from `packages/domain/src/index.ts`; T002–T005 pass
- [X] T013 [P] Add `packages/contracts/src/provider.ts` (every request and response in contracts/provider-api.md, with `ValidationView`, `PurchaseView`, the statement and the problem codes) and change `packages/contracts/src/admin.ts` (access `status`, `activatedAt`, `lastSeenAt`) and `benefits.ts` (`me` entry `kind` gains `correction`)
- [X] T014 [P] Add the `provider` namespace to portal i18n (es, en): sign-in, welcome, shell, Validar, results, purchase form and location help (iOS, Android), Compras, queue, redemption, Estado, errors; `admin.accesses` statuses; the guest `benefits.correction` key in guest i18n *(FR-044)*
- [X] T015 Generalise `apps/api/src/auth/lockout.service.ts` with a policy argument (`maxFailures`, `windowMinutes`, `lockMinutes`, default the auth policy) and a "until staff" lock; existing auth lockout tests stay green
- [X] T016 Add `apps/api/src/provider/provider.module.ts`, `caller.ts` (`providerCaller(req)` → user, business, access, role) and the RLS interceptor change in `apps/api/src/common/rls.interceptor.ts`: routes with `:businessId` get the business settings, and no access answers `404 not_found`
- [X] T017 Change `apps/api/src/admin/accesses.service.ts` (027): «Quitar» sets `status = 'removed'` and `removed_at` (still step-up, still `admin_action`); adding a removed email reopens it as pending; lists skip removed accesses; update `apps/api/test/integration/admin-accesses*.test.ts`

**Checkpoint**: migrations apply on a fresh database and on one at `0050`; `lint:rls` passes; T006 and T007 pass.

---

## Phase 3: User Story 1 - A business access signs in and sees its welcome (P1)

**Goal**: an access email signs in with a code or Google, lands in the panel, becomes active and sees the welcome once.

**Independent test**: create an access, sign in with that email, see the welcome; A2 shows it active.

### Tests first

- [x] T018 [P] [US1] API integration tests in `apps/api/test/integration/provider-me.test.ts`: a new user whose email has a pending access gets no workspace; `GET /v1/provider/me` activates it once, stamps `last_seen_at` at most hourly, lists two businesses for two accesses, omits removed ones, answers an empty list for a host; `GET …/businesses/:id` returns the offer, `isShop`, `lock` and `timeZone`, and `404` for another business; `POST …/welcome` sets `welcomed_at`; a business out answers `status: "out"` *(FR-003, FR-004, FR-007)*
- [x] T019 [P] [US1] Portal unit tests in `apps/portal/test/provider-business.test.ts` (chosen business from `localStorage`, falls back to the first access, ignores a business not in the list) and `apps/portal/test/start-redirect.test.ts` (no workspace and an access → `/provider`)

### Implementation

- [x] T020 [US1] `apps/api/src/auth/auth-events.service.ts`: skip `createWorkspaceForNewUser` when the new email matches a pending or active access; record `business_access.activated` as an auth event at activation *(FR-003)*
- [x] T021 [US1] `apps/api/src/provider/provider.controller.ts` and service: `GET /v1/provider/me`, `GET /v1/provider/businesses/:businessId`, `POST …/welcome` (contracts/provider-api.md) *(FR-004, FR-005, FR-007)*
- [x] T022 [US1] Portal sign-in: `apps/portal/app/[locale]/(auth)/provider/sign-in/page.tsx` with `SignInForm`/`VerifyCodeForm` in the provider variant (no passkey button, «Se abre en el navegador, sin instalar nada»), `returnTo` kept; `components/start-redirect.tsx` sends provider-only accounts to `/{locale}/provider`; a «Panel de comercio» card in «Mi cuenta» (beside the staff link) when `/v1/me` says `hasProviderAccess` *(FR-002, FR-003)*
- [x] T023 [US1] Portal shell: `app/[locale]/(provider)/provider/layout.tsx`, `components/provider/provider-gate.tsx` (401 → provider sign-in with `returnTo`; no accesses → «Tu correo no tiene acceso a un comercio»; out → «Tu comercio está fuera de la red»), `provider-shell.tsx` (top bar, bottom tab bar Validar · Compras · Estado under 1024 px, 15rem rail above), `business-switcher.tsx`, `lib/provider/business.ts`, `lib/provider/api.ts` *(FR-001, FR-005, FR-007, FR-045)*
- [x] T024 [US1] Welcome: `app/[locale]/(provider)/provider/welcome/page.tsx` with `OfferCallout`, `HowItWorksSteps` (plain numbers, C12), the registration `Notice`, `InstallCard` (shortcut variant) and «Empezar a validar»; `public/provider.webmanifest` with `display: "browser"` and `start_url` `/provider` (the locale proxy picks the language); the gate sends a not-welcomed access here once *(FR-004, FR-006)*
- [X] T025 [US1] e2e `e2e/specs/provider-validate.spec.ts` (first part) and `e2e/helpers/provider.ts` (`createAccess`, `signInAsAccess` through Mailpit expecting `/es/provider/welcome`): sign-in, welcome, A2 shows «Activa», an email without access sees the no-access page; axe at 375 and 1280 px

**Checkpoint**: US1 independently testable.

---

## Phase 4: User Story 2 - The cashier validates a guest's code (P1)

**Goal**: `/v/{code}` and the typed code show the result, every attempt is recorded, limits and locks apply.

**Independent test**: validate a valid, an expired and an unknown code; the sixth unknown code locks the access.

### Tests first

- [x] T026 [P] [US2] API integration tests in `apps/api/test/integration/provider-validations.test.ts`: results `valid` (valid until, zone or country, offer, balance at a shop), `expired` (last day), `not_yet_valid` (first day), `other_country`, `revoked`, `unknown` (typed text capped, no code); the 8 symbols take the business's prefix; the response has no guest, house, link or contact field (AC-SEC-011); `GET …/validations/:id` reads it back and `404` for another business; 31st validation in 10 minutes `429 rate_limited`; 5 unknown in 15 minutes lock the access (`429 access_locked`, `audit_warning access_locked`, AC-SEC-004); 20 unknown at one business in 24 hours pause it, a second pause within 7 days `until: null`; `business_out` for an out business; at most 5 queries per validation *(FR-010, FR-011, FR-012, FR-013, FR-014, FR-041)*
- [X] T027 [P] [US2] Portal unit tests in `apps/portal/test/provider-validation.test.ts`: the result component's five states and the network error; the `?v=` reload path; `/v/{code}` redirect locale choice in `apps/portal/test/proxy-provider.test.ts`

### Implementation

- [x] T028 [US2] `apps/api/src/provider/codes.service.ts`: the one-query lookup through the `provider_code_lookup` definer function (research R3) returning only the fields listed there; validity from `benefitCodeValidity`; `other_country`
- [x] T029 [US2] `apps/api/src/provider/limits.service.ts` (rate limit, access lock, business pause, audit warnings through the system handle) and `validations.controller.ts` / `validations.service.ts`: `POST` and `GET` per contract, the validation row in the request transaction with the current offer
- [X] T030 [US2] Portal: `proxy.ts` redirects `/v/{code}` to `/{locale}/provider/validate/{code}`; `app/[locale]/(provider)/provider/page.tsx` (Validar: `ScanHint` with the inline phone drawing, `CodeEntry` single field, the limit note) and `validate/[code]/page.tsx` (`ValidationResult`, `?v=` after the first call, «Registrar la compra», «Validar otro código», «Canjear puntos» at a shop, locks with their end time) *(FR-009, FR-010, FR-011, FR-012)*
- [X] T031 [US2] e2e in `e2e/specs/provider-validate.spec.ts`: the camera link signed out → sign-in → result; typed short code; expired and unknown results; the lock message; axe at both sizes on Validar and the result

**Checkpoint**: US2 independently testable.

---

## Phase 5: User Story 3 - The cashier registers the purchase (P1)

**Goal**: a purchase with total, photo and location; points; corrections and cancellation for 30 minutes; Compras.

**Independent test**: register, see it in Compras and in the guest's «Mis puntos»; correct and cancel.

### Tests first

- [X] T032 [P] [US3] API integration tests in `apps/api/test/integration/provider-purchases.test.ts`: photo upload link bound to the validation (type JPEG/WebP, ≤ 1 MB, 10-minute expiry, key `uploads/{business}/{photo}`; other types, larger sizes and another business's validation refused, AC-SEC-009); purchase `201` with snapshot, commission and points; the same `sendId` `200` with the stored purchase; another `sendId` `409 already_registered`; five concurrent sends → one purchase, one ledger credit (AC-SEC-005); refusals: no photo, photo of another validation, missing or out-of-range coordinates, invalid or > 24 h validation, another business's validation, no offer, business out (AC-SEC-006); device time clamped and `device_time_odd` written; correction and cancellation within 30 minutes by the registering access and by a Dueño, `404` for another Caja, `409 correction_closed` after 30 minutes (AC-SEC-007); a cancelled validation can be registered again; `GET …/purchases` lists today's purchases, pending validations and totals in ≤ 4 queries; invoice `302` with `no-store`, `404` for another business *(FR-015, FR-016, FR-018, FR-019, FR-020, FR-021, FR-022, FR-036, FR-043)*
- [X] T033 [P] [US3] Worker integration tests in `apps/worker/test/integration/invoice-photo-process.test.ts` (scan clean → `ready` with one WebP, metadata gone; not an image → `rejected unsupported_type`; scan timeout → `rejected`) *(as built: the cleaning is the file processor's `media_image` path, already covered by the sandbox's media tests)*
- [X] T034 [P] [US3] Portal unit tests: `apps/portal/test/provider-photo.test.ts` (downscale loop reaches ≤ 500 KB and ≤ 1 600 px with a fake canvas), `apps/portal/test/provider-location.test.ts` (denied, unavailable and timeout map to the blocked state; success returns accuracy), `apps/portal/test/permissions.test.ts` and `csp.test.ts` (`geolocation=(self)` only on the purchase route) *(as built: the purchase route policy is checked in `csp.test.ts`, where the other routes' policies are; `parseColones` is tested with the photo)*

### Implementation

- [X] T035 [US3] `apps/api/src/uploads/uploads.service.ts`: `createKeyedUpload(key, file)` (the 027 network form generalised; the invoice limit JPEG/WebP, 1 MB, comes from the contract); `apps/api/src/provider/invoice-photos.service.ts` (`POST …/invoice-photos`) *(FR-023)*
- [X] T036 [US3] `apps/api/src/provider/purchases.controller.ts` / `purchases.service.ts`: register (insert `ON CONFLICT … DO NOTHING`, then read; photo → `processing`; after commit send `invoice-photo.process`), correct, cancel, list, invoice redirect; `Cache-Control: no-store`; 60 writes per access per 10 minutes *(FR-015, FR-020, FR-022)*
- [X] T037 [P] [US3] `apps/worker/src/jobs/invoice-photo-process.ts` with the scan and the file processor's `media_image` purpose (magic bytes, rotate, WebP ≤ 1 600 px, metadata stripped) shared with 027 in `apps/worker/src/jobs/clean-image.ts`; the large variant is the invoice; the queue name in `packages/domain/src/jobs.ts` *(as built: no new sandbox purpose)*
- [X] T038 [US3] Portal: `lib/provider/photo.ts` (downscale), `lib/provider/location.ts`; `validate/[code]/purchase/page.tsx` with `PurchaseForm`, `InvoicePhotoInput` (`<input type="file" accept="image/jpeg,image/webp,image/*" capture="environment">`), `LocationGate` with the iOS and Android help and «Reintentar», the guest-pays line and the points line; the success state with «Corregir · Hasta …» *(FR-016, FR-017, FR-023)* *(as built: `components/provider/purchase-page.tsx` loads the validation in `?v=` and shows the result when it can no longer take a purchase; the links into the page are plain links, so its `geolocation=(self)` applies)*
- [X] T039 [US3] Portal: `purchases/page.tsx` (Compras: registered today, «Validados sin registrar», totals and commission, the correction sheet for total, photo and cancel, and «¿Una compra mal registrada? Avísale a Guidesk» once the window is closed (FR-037); two columns from 1024 px, C20); `lib/permissions.ts`, `lib/csp.ts` and `next.config.ts`: the location route; add the provider routes to `bundle-budget.json` *(FR-022, FR-042)* *(as built: the FR-037 link shows on each purchase whose window has closed, with Guidesk's address from the plan contact setting on `/v1/provider/me` (`contactEmail`) or the fallback text; no `lib/csp.ts` change, since the CSP already allows the upload and media origins)*
- [X] T040 [US3] Guest «Mis puntos»: `apps/api/src/benefits/benefits-read.service.ts` fills `businessName` and `amountCrc` from the purchase or redemption and shows corrections; `apps/guide/src/client/benefits.ts` renders `correction`; update `apps/api/test/integration/guest-benefits.test.ts` *(FR-038)*
- [X] T041 [US3] e2e `e2e/specs/provider-purchase.spec.ts`: register with a photo and a granted location (Playwright geolocation permission), the guest's «Mis puntos» shows the business and amount, location denied blocks the button, correction and cancellation; axe at both sizes on the purchase page and Compras

**Checkpoint**: US3 independently testable; the P1 path (US1–US3) is a usable MVP.

---

## Phase 6: User Story 4 - A purchase is kept on the phone when the signal drops (P2)

**Goal**: the IndexedDB queue, its sender and its banner.

**Independent test**: validate online, go offline, register, come back online, see it sent.

### Tests first

- [X] T042 [P] [US4] Portal unit tests in `apps/portal/test/provider-queue.test.ts` with an in-memory IndexedDB double: keyed by validation, 20 records or 10 MB, oldest first, one at a time, a network error keeps the record, `409 already_registered` marks it refused, other 4xx refused with the reason, a 200/201 removes it; the sender runs on load, on `online` and every 30 s only while records wait *(FR-024, FR-025, FR-026, FR-027, FR-028)*
- [X] T043 [P] [US4] API test addition in `provider-purchases.test.ts`: a purchase whose device time is 3 hours before arrival keeps both times; points and the correction window start at arrival; the day in Compras follows the device time *(FR-029)*

### Implementation

- [X] T044 [US4] `apps/portal/lib/provider/queue.ts` (the hand-written IndexedDB wrapper and sender, research R9) and its use in the purchase form: a failed send after the photo and location are captured saves to the queue with «Guardada en el teléfono · Se envía sola al volver la conexión con el panel abierto»; the limit message *(as built: a send with no answer, a 5xx, `401` or `429` is kept; the queue is a context in the provider shell)*
- [X] T045 [US4] `components/provider/queue-banner.tsx` on every tab («N compras por enviar», «Enviar ahora», a status region for sends) and the «Por enviar» list in Compras with «Descartar» for refused rows; sign-out warns and offers to send first *(as built: «Salir» warns in the business menu and clears the queue on sign-out)*
- [X] T046 [US4] e2e `e2e/specs/provider-offline.spec.ts`: `context.setOffline(true)` after validation, register, banner, back online, sent within 30 s; the second-browser conflict shows «Ya se registró desde otro teléfono»; axe on the banner state

**Checkpoint**: US4 independently testable.

---

## Phase 7: User Story 5 - A souvenir shop redeems points (P2)

**Goal**: redemption against the shop's catalog, never below zero.

**Independent test**: give a code points, redeem at a shop, see the balance and the shop's credit.

### Tests first

- [X] T047 [P] [US5] API integration tests in `apps/api/test/integration/provider-redemptions.test.ts`: catalog lists only active souvenirs of the shop with the balance; a redemption copies names, points and costs and returns the new balance; over the balance `409 not_enough_points`; two concurrent redemptions never go below zero (AC-SEC-008); one redemption per validation `409 already_redeemed`; another shop's souvenir `409 souvenir_unavailable`; a business without souvenirs `409 not_a_shop`; > 24 h validation refused *(FR-030, FR-031, FR-032)*

### Implementation

- [X] T048 [US5] `apps/api/src/provider/redemptions.controller.ts` / `redemptions.service.ts` (`GET …/souvenirs`, `POST …/redemptions`, `points_balance_negative` → `409 not_enough_points`) *(as built: the write limit moved to `limits.service.ts`, shared with purchases)*
- [X] T049 [US5] Portal `validate/[code]/redeem/page.tsx` with `RedeemChecklist` (checkbox cards, «No alcanza» disabled), the running summary, the done state («Canje registrado», «Le quedan …», the payment notice, «Validar otro código», «¿También compró algo? Registrar una compra…»), the catalog as a two-column grid from 1024 px *(FR-030, FR-032)* *(as built: `components/provider/redeem-page.tsx`; the checkbox cards are labelled by their visible name and points)*
- [X] T050 [US5] e2e `e2e/specs/provider-redeem.spec.ts`: points through two purchases, redeem 80 of 120, «No alcanza» on an item over the balance; axe at both sizes

**Checkpoint**: US5 independently testable.

---

## Phase 8: User Story 6 - The business reads its statement (P2)

**Goal**: the running month for both roles, past months for the Dueño.

**Independent test**: purchases and a redemption, Estado as Dueño and as Caja.

### Tests first

- [X] T051 [P] [US6] API integration tests in `apps/api/test/integration/provider-statement.test.ts`: lines from the snapshots with halves rounded up and a total equal to the sum (SC-006); months by device time in the business's time zone (a purchase at 23:58 on the 30th stays in that month); credits from redemptions; a negative total; Caja `404` on a past month and on the months list (AC-SEC-002); cancelled purchases excluded; ≤ 4 queries for 5 and for 500 purchases; `contactEmail` from the plan contact setting; `Cache-Control: no-store` (FR-043) *(FR-033, FR-035)*

### Implementation

- [X] T052 [US6] `apps/api/src/provider/statement.controller.ts` / `statement.service.ts` (`GET …/statement`, `GET …/statement/months`, Dueño check). As built: the statement and the months list read in two queries each (purchases with their invoice state, then redemptions; one grouped `UNION` for the months)
- [X] T053 [US6] Portal `statement/page.tsx` and `statement/history/page.tsx` with `StatementView` (`.metric` tiles, `LedgerTable` provider mode from 1024 px, «Factura ›», the payment rule, «¿Una compra mal registrada? Avísale a Guidesk» as a `mailto:` with the code and date, or the fallback text), the history hidden from Caja and its route refused *(FR-033, FR-034, FR-035, FR-036, FR-037)*. As built: the report link is per purchase line (the code and date in the subject, shared with Compras in `components/provider/report-link.tsx`), with the fallback text once under the list when no contact address is set
- [X] T054 [US6] e2e `e2e/specs/provider-statement.spec.ts`: Dueño and Caja views, the invoice opens, past months only for the Dueño; axe at both sizes

**Checkpoint**: US6 independently testable.

---

## Phase 9: User Story 7 - Staff see accesses become active (P3)

**Goal**: A2 shows the access life cycle.

**Independent test**: an access shows «Pendiente», then «Activa» with its last use; removal keeps history.

- [X] T055 [P] [US7] API test additions in the admin accesses tests: status and dates in the list; removal keeps the row and purchases still name it; a removed access's session gets `404` on provider routes (AC-SEC-012) *(FR-008, FR-039)*. As built: status and dates in `admin-accesses.test.ts`; the removal through the admin route, the purchase that still names the access and the `404`s in `provider-purchases.test.ts`, which has the purchase fixtures
- [X] T056 [US7] Portal `components/admin/business-accesses.tsx` (027): «Pendiente» / «Activa · última vez …» status pills (C3 tones), removal copy («Ya no podrá entrar; sus compras quedan registradas»); update `apps/portal/test/` for the access list *(FR-039)*. As built: the pills and the removal copy landed with Phase 2 (T017); the portal has no component tests, so `provider-validate.spec.ts` checks «Activa» in A2

**Checkpoint**: all stories done.

---

## Phase 10: Polish and cross-cutting

- [X] T057 [P] Authorization matrix test over every route and role in contracts/provider-api.md (`apps/api/test/integration/provider-access.test.ts`, SC-004, AC-SEC-001, AC-SEC-003, AC-SEC-010) *(FR-040, FR-041, SC-004)*
- [X] T058 [P] Worker retention in `apps/worker/src/jobs/retention.ts`: orphan invoice photos after 24 hours (row, upload and media), photos 24 months after the purchase unless an open audit warning names it, locations nulled after 12 months with `location_purged_at`; tests in `apps/worker/test/integration/retention.test.ts`. As built: an orphan is a photo no purchase points to (never attached, or replaced by a correction); a purged photo keeps its row with the new status `purged` (migration 0053) and no `object_key`; the photo rules wait when the worker has no media bucket
- [X] T059 [P] Docs: `docs/architecture/security.md` (SEC-22 and SEC-24 notes: the access email match, the business settings, the starting limits as built), `docs/runbooks/` lifting a business pause by SQL until spec 033. As built: the runbook is `docs/operations/provider-panel.md`, next to the AWS runbook; security.md also records the removed accesses' rows and the retention job's rules
- [X] T060 [P] Lighthouse CI: add `/es/provider/sign-in` to the portal's Lighthouse targets
- [X] T061 Remove what this spec replaces and run knip: `points_entry.source_id`, 027's hard delete of accesses and its test expectations, any unused helper. As built: `source_id` went in migration 0051 and the hard delete with the soft removal in Phase 2 (T017); knip reports only the Finder copies
- [X] T062 Gates: `pnpm format:check` (whole repo), lint, typecheck, `pnpm test`, knip, db/api/worker integration, `lint:rls`, every e2e spec this spec adds or touches (provider specs, admin accesses, benefits guide points), `bundle:check` *(FR-044, SC-008)*
- [X] T063 quickstart.md local run recorded
- [X] T064 After merge: the staging check per quickstart.md, recorded in quickstart.md in the closeout PR (steps 1 and 2 pass; step 3 not run, no inbox for the access email on staging)

## Follow-ups after the closeout

- [X] F1 Open dialogs as real modals: a fix from a staging observation, made outside this spec's
  tasks (gSoto23/guide#81, merged as `6ae6063`).
  - The problem: the step-up dialog rendered at the end of its page. On a phone, after a
    STEP_UP_REQUIRED it was out of view, and the action seemed to do nothing.
  - The fix: a shared `Modal` on `<dialog>` with `showModal()` (`apps/portal/components/modal.tsx`).
    Focus moves to its title, Escape and «Cancelar» close it, and focus returns to the trigger
    (WCAG 2.4.3, 2.4.11).
  - Where it's used: the step-up dialog and the five inline dialogs that could open out of view:
    this spec's correction sheet, guide publishing, the admin status change, access removal and the
    souvenir form.
  - Tests: e2e `modal-dialogs` at 393×852 after a real STEP_UP_REQUIRED, and the correction sheet at
    393×852 in `provider-purchase`.
- [X] F2 Staging step 3 of quickstart.md (a business access signs in on staging): passed after the
  #87 fix (2026-12-10), run by the founder on desktop Chrome, not a phone.
  - First run: a sign-in on the provider page with an email that had no access yet showed «Tu
    correo no tiene acceso a un comercio» as expected.
  - With a fresh founder alias added as an access by staff: the sign-in, the welcome and a
    validation work. The first purchase ended on «Guardada en el teléfono» (a server error, F6).
    After #87 deployed, «Enviar ahora» sent it: «Se envió», ₡12 000.
  - Issues found and their PRs:
    - a stray host workspace on a first provider sign-in: #84 and #85 (F3, F5);
    - the stored return redirect after sign-in: #84;
    - the purchase 500 from S3 HeadObject, and the form keeping it on the phone: #87 (F6);
    - commission visibility: #88 (F7).
  - Not run on staging: a redemption (step 5) and Estado (step 6). After #88 deploys, the founder
    can recheck Compras and Estado; the role rules are covered by the API and e2e tests.
- [X] F3 No host workspace for a first sign-in from the provider page: a fix from staging step 3
  (2026-12-10), made outside this spec's tasks.
  - The problem, part 1: an email with no business access signed in for the first time on
    `/es/provider/sign-in`, correctly saw «Tu correo no tiene acceso a un comercio», and also got an
    empty host workspace. The sign-up hook only skipped emails that already had an access. Both
    sign-in pages create the account through the same `/api/auth` call, so the hook couldn't tell
    them apart.
  - The problem, part 2: the founder's own account, signing in at `/es/sign-in` in the same tab,
    landed on `/es/provider`. The panel's gate had stored «/es/provider» as the tab's return path,
    and the host sign-in and the verify page read it.
  - The fix:
    - A `guidesk.provider` mark: HttpOnly, SameSite Lax, Secure on https, Path `/api/auth`, 15
      minutes, no personal data. At first the portal's proxy set it when it served the provider
      sign-in page and cleared it on the host sign-in page; F5 moved it to the form's submit.
    - The sign-up hook gives no workspace to a sign-up carrying it. The auth route clears the mark
      on the response that completes the sign-in.
    - A forged mark only costs its sender their own workspace, which the host portal still offers
      to create.
    - The mark lasts 15 minutes from the provider form's submit (since F5). A sign-up that completes
      later (for example after «Reenviar código» on the verify page) carries no mark and gets a
      workspace. That is harmless, the same as a host sign-up, so it is left as is (auditor NIT,
      2026-12-10).
    - The host sign-in page drops a stored panel return path and keeps invitation links.
  - Checked: an access added after the account exists reaches it on its next request. Accesses
    are matched by verified email on every request (`app_business_access`), not at sign-up.
  - Tests:
    - API `provider-me.test.ts`: no access, with and without the mark; a marked sign-up with a
      pending access still links; the mark is consumed; an account created before its access.
    - Portal `sign-in-entry.test.ts` (replaced in F5).
    - e2e `provider-validate`: the no-access sign-in leaves no membership.
  - Staging: the account from step 3 keeps its stray workspace until the founder decides.
- [X] F5 Set the provider mark on the form's submit, not on the page view: an auditor SHOULD on #84
  (2026-12-10).
  - The problem: Next.js 16 removes `rsc` and `next-router-prefetch` from the request before the
    proxy runs, so the proxy's prefetch check never fired. A `<Link>` prefetch of `/es/sign-in` (the
    public pages' links, for example the logo back to home) cleared the mark of a provider who had
    not entered the code yet, and their first sign-in got a host workspace again.
  - The fix:
    - `POST /api/v1/sign-in-entry` with `{entry: "provider" | "host"}` sets or clears the mark.
      It is signed out by design, and the origin hook keeps it same-site. It only changes the
      caller's own cookie.
    - The sign-in form calls it before it asks for the code, and before Google. The provider form
      sets the mark; the host form clears it. Page views and prefetches no longer touch it.
    - The proxy's cookie code and `apps/portal/lib/sign-in-entry.ts` are deleted.
    - If the call fails, the sign-up gets a host workspace, the same as before F3.
  - Tests:
    - API `provider-me.test.ts`: the endpoint sets and clears the mark, refuses another entry and a
      cross-site origin, and its cookie carries a first sign-in with no workspace.
    - Portal `proxy-sign-in.test.ts`: page views and prefetches of both sign-in pages set no mark.
      `sign-in-return.test.ts` keeps the return path test.
    - e2e `provider-validate`: a prefetch of `/es/sign-in` between the code request and the code
      leaves the mark, and the sign-in gets no membership.
- [X] F9 Redemption points follow the founder's model (2026-12-10): points come from every
  purchase; souvenirs are redeemed only at the businesses staff make redemption points, as many as
  staff decide («El admin decide cuántos»). A code check found one gap: a shop moved to another
  category kept its active souvenirs and kept redeeming.
  - The fix:
    - A business is a redemption point only in the Souvenirs category with an active souvenir:
      `ProviderService.isShop`, the validation context's `is_shop` and the souvenir catalog
      check it, so the panel shows no balance or «Canjear puntos» elsewhere.
    - Staff cannot move a business with active souvenirs out of the Souvenirs category (422
      `validation_failed`, `category: has_active_souvenirs`, shown by the category field).
  - Tests: API `provider-redemptions.test.ts` (a food business with an active souvenir gets no
    balance, `isShop` false and `not_a_shop` on the catalog and on a redemption) and
    `admin-businesses.test.ts` (moving a shop with an active souvenir to food is refused; other
    edits save; with its souvenirs paused it moves).
- [X] F6 A purchase registered online on staging ended on «Guardada en el teléfono» (founder's test,
  step 3, 2026-12-10).
  - The cause: the API's task role could write to `uploads/*` but not read it. The purchase checks
    that its invoice photo arrived with HeadObject (research R8), which needs `s3:GetObject`. S3
    answered 403, `exists()` threw, and the API answered 500. The form kept anything but a 4xx
    refusal on the phone, so a server error read as a lost signal.
  - The fix:
    - `infra/services.ts` gives the API `s3:GetObject` on `uploads/*`, and `s3:ListBucket` on the
      bucket so a missing photo answers 404 (the 422 `photoId` refusal) and not 403.
    - The form keeps a purchase only when nothing answered (`isUnreachable`, FR-024). Any answer,
      a 5xx, 429 or 401 included, shows «No se pudo registrar. Inténtalo de nuevo.» and leaves the
      form as it was, with the same send id.
    - A photo the storage refuses is a server error (502 `upload_failed`), not a lost signal. The
      queue's own retries are unchanged: a purchase already kept is tried again on a server error.
  - Tests:
    - portal `provider-purchase-send.test.ts`: no answer is unreachable; an API 500 and a storage
      403 are not.
    - e2e `provider-offline`: a 500 while online shows the error, keeps nothing and shows no banner,
      and the next tap registers the purchase once.
- [X] F8 A session that ended while the purchase form was open lost the purchase: an auditor SHOULD
  on #87 (2026-12-10). After F6, a 401 showed «No se pudo registrar. Inténtalo de nuevo.», every
  retry failed until the person signed in again, and the amount and photo were lost; before F6 a
  401 kept the purchase on the phone, and the queue sends it after sign-in (`isRefusal` leaves 401
  out).
  - The fix: `keptReason` replaces `isUnreachable` and keeps a purchase on the phone when nothing
    answered (`offline`) or the session ended (`signed_out`). The kept screen says «Tu sesión se
    cerró. Entra de nuevo y se envía sola.» with «Entrar de nuevo», which returns to Compras after
    sign-in. Any other answer is still shown and keeps nothing. FR-024 says so.
  - Tests:
    - portal `provider-purchase-send.test.ts`: a 401 is kept as signed out and is not a refusal;
      a 403 or 429 is never kept.
    - e2e `provider-offline`: a 401 keeps the purchase with the sign-in note and the banner, and
      «Enviar ahora» registers it once when the session answers again.
- [ ] F4 NIT: a signed-in host or staff member with no business access lands on a dead end at
  `/provider` («Tu correo no tiene acceso a un comercio» with only «Entrar con otro correo»). Offer a
  link back to their portal, or to the admin for staff (coordinator, 2026-12-10).
- CI flake seen on #81: the API test `mfa-threshold.test.ts` («requires enrolling a second
  factor…») got `INVALID_CODE` 401 once and passed on rerun. It looks like a TOTP time-window flake,
  noted for the phase-3 audit.
- [X] F7 Commission visibility, a founder decision (2026-12-10, «Solo el total a pagar del mes»),
  recorded in spec.md's Clarifications. Its Estado part was replaced on 2026-12-21 (spec 039
  FR-081: the rate and each purchase's commission, never Guidesk's or the host's part). It changes US1, US2 scenario 8, US5, US6, FR-001, FR-004,
  FR-022, FR-031, FR-033, FR-035, AC-SEC-002 and SC-006, and T051 and T054 as built.
  - API: no provider answer carries a commission, a credit, a cost or a commission rate, for the
    Dueño or the Caja. The offer is the guest's discount and its conditions; a purchase, the day's
    totals and a redemption have no commission or cost. `GET …/statement` and `…/statement/months`
    answer 404 to a Caja, and give the Dueño `totals {count, salesCrc, totalCrc}` and months
    `{month, count, totalCrc}`, where the total is the stored commissions minus the souvenir
    credits. The purchase still stores both commissions; Guidesk's split never leaves the server.
  - Portal: the welcome shows the guest's offer only; Compras shows the day's sales only; the
    redemption done page shows no amount. Estado is the Dueño's: «Total a pagar del mes» (or
    «Guidesk te paga»), the purchases with their amount and invoice, redemptions by points, and
    «Meses anteriores» with count and total. A Caja has no Estado tab (two tabs in the bottom bar),
    and both Estado addresses send it to Validar.
  - Tests:
    - API `provider-statement.test.ts`: the Dueño's total, a negative total for a shop, past months,
      a Caja refused on every Estado address, and a walk over `/me`, the business, a validation,
      Compras, a registered purchase and a redemption that finds no commission, credit, cost or
      rate key for either role. The role matrix in `provider-access.test.ts` refuses Estado to a
      Caja for every month. The other provider suites drop the removed fields and check the stored
      commission in the database.
    - Portal `provider-commission.test.ts`: tabs by role, a Caja's Estado renders nothing, the
      welcome's offer snapshot is the same for both roles, the Dueño's Estado snapshot, and no
      provider message names a commission in Spanish or English.
    - e2e `provider-statement` (Caja has no Estado; the Dueño's total and past months),
      `provider-purchase`, `provider-redeem` and `provider-validate` check that no commission shows.
  - Spec 030's booking screens and API carry no commission (checked on `030-whatsapp-bookings`).
  - Open: the credit display (credits folded into the total, redemptions by points, «Guidesk te
    paga» when negative) is the default until the founder confirms it.

## Dependencies

- Phase 2 blocks everything. US2 needs US1's gate and shell; US3 needs US2's validation; US4 needs US3's form; US5 needs US2; US6 needs US3 (and US5 for credits); US7 needs Phase 2's access life cycle and US1's activation.
- Polish last.

## Parallel examples

- Phase 2: T002–T007 together, then T012, T013 and T014 beside T008–T011.
- US3: T032, T033 and T034 together; T037 beside T035–T036.
- After US3: US5 (T047–T050) and US6 (T051–T054) can run beside US4.

## Implementation strategy

MVP is US1 + US2 + US3: a business signs in, validates and registers purchases that earn points.
US4, US5 and US6 follow in that order, then US7; each is committed on its own with its tests.
