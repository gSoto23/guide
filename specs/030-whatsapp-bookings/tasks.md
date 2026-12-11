---

description: "Task list for spec 030 WhatsApp bookings"
---

# Tasks: WhatsApp bookings

**Input**: Design documents from `/specs/030-whatsapp-bookings/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/bookings-api.md](contracts/bookings-api.md),
[quickstart.md](quickstart.md)

**Tests**: Constitution V and the plan ask for tests first. Each story lists its tests before its
code; they fail until the story's code lands. No eval input changes, so the eval jobs run on the
fake model.

**Organization**:
- Phase 2 holds the schema, migrations, policies, triggers, contracts and domain helpers every story
  needs.
- US1 (guest books) and US2 (business answers) are the P1 path; US3 (guest status) and US4 (after
  the time) are P2; US5 (staff count) is P3.
- Each story leaves `pnpm lint`, `pnpm typecheck` and `pnpm test` green and is committed on its own.

**Founder answers** (2026-12-10, spec Clarifications):
- R1 (a): accept, reject, cancel;
- R2 (a): registering up to 24 hours after, confirmed bookings only;
- R3 (b): no per-code cap;
- R4 (a): the month's count;
- R5 (a): in Benefits when there are no Extras.

The tasks tagged `[R1]`…`[R5]` (T030, T046, T047, T055, T056) are rewritten to those answers, with
the other options removed. The WhatsApp glyph came with the 026 follow-up (#91, T060).


## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: The user story the task belongs to (US1–US5)
- Paths are from the repository root; `portal i18n` = `packages/i18n/messages/{es,en}.json`;
  `guest i18n` = `packages/i18n/messages/guest.{es,en}.json`

---

## Phase 1: Setup

- [X] T001 Rebase `030-whatsapp-bookings` on the latest `main` (after #84) before the first code commit, and confirm the newest migration is `0053`, so this spec's are `0054` and `0055`. Done as a merge of `main` after #84 (`a26212e`), since the branch was already pushed; the newest migration on `main` is `0053`
- [X] T002 Record the founder's answers to R1–R5 in spec.md Clarifications (rewrite FR-008, FR-016, FR-018, FR-019, FR-022, FR-025 and the matching scenarios; delete the tasks for the options not chosen; re-check `checklists/requirements.md`). Done 2026-12-10, with the glyph decision; plan, research, data model, contract and quickstart follow the answers

---

## Phase 2: Foundational (blocking)

### Tests first

- [X] T003 [P] Unit tests for days and times in `packages/domain/test/bookings/slots.test.ts`:
  - dates from today to the code's last day, only open days;
  - 15-minute steps within each range;
  - today's times at least 30 minutes ahead;
  - a range past midnight belongs to its opening day;
  - `answer_by` and `over_at` with and without a time (research D4, D5).
- [X] T004 [P] Unit tests for the transition table in `packages/domain/test/bookings/transitions.test.ts`: every allowed move from the data model, and every other move refused. The guest moves and the R1 (b) access moves are behind a flag that the R1 task removes.
- [X] T005 [P] Unit tests for the message in `packages/domain/test/bookings/message.test.ts`:
  - Spanish and English texts carry the business, date, time and people when asked, the note, the code and the `/r/` link;
  - no guest name field exists on the facts type;
  - the text never contains the guide's host or `/g/`;
  - the `wa.me` URL encodes the text (research D13).
  - Domain tests aren't type-checked in CI, so a proxy also asserts that the message reads no other field.
- [X] T006 [P] Unit tests for the link token in `packages/domain/test/bookings/link-token.test.ts`:
  - round trip to the id;
  - a changed MAC, a changed id, a short or non-base64url token and an empty one all fail;
  - the token is 43 characters (research D1).
- [X] T007 Database tests in `packages/db/test/integration/bookings.test.ts`:
  - FORCE row-level security on `booking` and `booking_event`;
  - business A reads and updates only its rows and only the granted columns;
  - business B and a host workspace read nothing;
  - staff read all;
  - `booking_guard` refuses an illegal move and any access move when the business is `out`;
  - `booking_log` writes one event per insert and status change, with the actor and access from the settings;
  - the checks `booking_reason_matches`, `booking_proposal_matches`, `booking_answer_pair`, `booking_came_has_purchase`, party 1–20 and note ≤ 300.

### Code

- [X] T008 [P] Value lists and limits in `packages/domain/src/bookings/model.ts` and `limits.ts`, exported from the domain index:
  - `BOOKING_STATUSES` = pending, confirmed, proposed, declined, unconfirmed, cancelled, came, no_show;
  - `BOOKING_REASONS`, `BOOKING_ACTORS`, `BOOKING_NOTE_MAX = 300`, party 1–20;
  - rate limits: create 10 per stay per hour and 30 per address per hour; link opens 30 per access and 60 per address per 10 minutes; answers 60 per access per 10 minutes.
- [X] T009 [P] `bookingDays`, `bookingTimes` and `bookingDeadlines` in `packages/domain/src/bookings/slots.ts`, using the existing `BusinessHours` type
- [X] T010 [P] `BOOKING_TRANSITIONS` and `canMove(from, to, actor)` in `packages/domain/src/bookings/transitions.ts`
- [X] T011 [P] `bookingMessage(lang, facts)` and `bookingWhatsAppUrl(digits, text)` in `packages/domain/src/bookings/message.ts`, reusing `whatsAppUrl` from `packages/domain/src/maps/links.ts`
- [X] T012 [P] `bookingLinkToken(id, key)` and `bookingIdFromToken(token, key)` in `packages/domain/src/bookings/link-token.ts`, using `node:crypto` HMAC-SHA256 and `timingSafeEqual`; served as the subpath `@guidesk/domain/booking-link`, not from the index, so no browser bundle pulls `node:crypto`
- [X] T013 Schema `packages/db/src/schema/bookings.ts` (`booking`, `booking_event`, with the columns, checks and indexes of data-model.md), plus `booking_id` on `code_validation` in `packages/db/src/schema/provider.ts`; export from the schema index; generate `packages/db/migrations/0054_*.sql`
- [X] T014 `packages/db/migrations/0055_bookings_rls.sql`: ENABLE and FORCE, the `_system`, `_business_read`, `_business_update` and `_staff_read` policies, the column grants, and the `booking_guard` and `booking_log` triggers (`SECURITY DEFINER`, fixed `search_path`), as in data-model.md; journal entry. Also `code_validation_booking_check`, and the guard stamps the decline reason (no `reason` grant)
- [X] T015 [P] Contracts in `packages/contracts/src/bookings.ts`: the input schemas (create, propose) and the views `GuestBookingView`, `ProviderBookingRow` and `ProviderBookingView` from contracts/bookings-api.md, exported from the index
- [X] T016 [P] Strings:
  - the `provider.bookings` namespace (tab, lists, page, actions, sheet, messages) in portal i18n;
  - the guide's booking strings (button, note, form, errors, statuses) in guest i18n, Spanish and English.
  - Strings that follow a founder answer come with its task: the guest actions (R1, T047), the list titles and placement (R5, T046) and the A2 count (R4, T056). R3 adds none.
- [X] T017 The `bookings` API module in `apps/api/src/bookings/bookings.module.ts`, registered in the app module, with `link.service.ts` deriving the HKDF key from `BETTER_AUTH_SECRET` (info `guidesk booking link v1`)
- [X] T018 [P] Queue `booking-tick` in `JOB_QUEUES` (`packages/domain/src/jobs.ts`), singleton like `service-request-tick`

**Checkpoint**: domain and db tests pass; `lint:rls` passes on a fresh database.

---

## Phase 3: User Story 1 - A guest books through WhatsApp (Priority: P1) 🎯 MVP

**Goal**: a stay-link guest books from the business page, with and without script; the property link
can't.

**Independent Test**: spec US1's test.

### Tests first

- [X] T019 [P] [US1] API tests in `apps/api/test/integration/bookings-guest.test.ts`:
  - the create rows of the role matrix;
  - the check order of the contract;
  - 201, then 200 for a repeat within 60 seconds with the same link;
  - every 409 code, the 422s and the 429s;
  - urlencoded → 303 to `wa.me`, a refusal → 303 to the booking page with `?error=`;
  - a 415 for urlencoded on another guest route;
  - 403 `forbidden` from the API's global origin hook (no second origin check);
  - query count: the booking itself costs at most 4 queries beyond the checks up to the business
    lookup, and the whole create at most 14 with the guest session and the limits;
  - the note and the code absent from captured logs.
  - As built: 17 tests, in Jamaica (a country no other test file uses).
- [X] T020 [P] [US1] Guide page tests in `apps/guide/test/booking-page.test.tsx`:
  - the business page renders the booking section (button markup and «Se reserva mientras tu código vale») only when `booking` is set;
  - the booking page renders a `method="post"` form to `/api/v1/guest/bookings` with hidden `publicId` and `businessId`, Hora only when asked, Personas only when asked, the note with its hint, and the three lines of FR-009;
  - each `?error=` code shows its text;
  - the page's CSP has `form-action 'self' https://wa.me https://api.whatsapp.com`.
  - As built: 6 tests. FR-009's third line (where the bookings show, R5) comes with T046.
- [X] T021 [P] [US1] Guide client tests in `apps/guide/test/client-bookings.test.ts`:
  - the sheet opens over the business page and focus moves in and back;
  - dates and times are filtered by the code's window from `benefits/me`;
  - submit calls `location.assign` with a `wa.me` URL only (`safeChannelUrl`);
  - the property-link state hides the button and shows the stay-link note.
  - As built: the guide's unit tests run without a DOM, as `client-benefits.test.ts` does, so these cover the script's decisions (days and times, the body, the `wa.me`-only target, the refusal texts); the sheet's focus and the property-link note are checked in the e2e (T022).
- [X] T022 [US1] e2e `e2e/specs/bookings-guest.spec.ts` with a helper in `e2e/helpers/bookings.ts` (turn bookings on with SQL for a seeded business). At 375 and 1280 px with axe:
  - book with script and check the `wa.me` target (number, date, time, people, note, code, `/r/`, no name, no `/g/`);
  - book with `javaScriptEnabled: false`, ending at the same kind of target;
  - the property link shows the note, and a direct POST saves nothing.
  - As built: in Panama, a country no other spec uses. It also checks the sheet's focus in and back, and a no-script date past the code coming back with its text. Without script the spec catches the form post and reads the API's 303, since Playwright routes only the first request of a redirect chain and WhatsApp must not be reached. This e2e found the `Origin: null` of a form post from a `no-referrer` page (research D16).

### Code

- [X] T023 [US1] Urlencoded body on the booking route only, in `apps/api/src/bookings/form-body.ts`: a Fastify content-type parser on `URLSearchParams`, and a global hook answering 415 to urlencoded elsewhere; registered in `apps/api/src/main.ts`. As built: registered in `configureApp` (`bootstrap.ts`), which main.ts and the integration tests share; the parser drops empty fields (a blank note), and the 415 body has the code `unsupported_media_type`
- [X] T024 [US1] `GuestBookingsService.create` and `POST v1/guest/bookings` in `apps/api/src/bookings/guest-bookings.{service,controller}.ts`:
  - reuse the stay-link check of `apps/api/src/guest/benefits.controller.ts` (`stayOf`), `RateLimitService` and the `Origin` check;
  - lock the code row;
  - insert with `app.booking_actor = 'guest'` through the system handle;
  - answer JSON or a 303 (research D3, D11).
  - As built: the stay-link check moved to `GuestStays` (`apps/api/src/guest/stays.service.ts`), used by the Benefits routes and bookings. A form refusal goes back to the page only when the posted `publicId` and `businessId` check out; otherwise it answers as JSON. `date_outside_code` carries `lastDay` for «Hasta el {fecha}».
- [X] T025 [US1] The business detail gains `booking` in `packages/contracts/src/benefits.ts` (`GuestBenefitsBusiness`) and in the read service in `apps/api/src/benefits/benefits-read.service.ts` (null when off or `out`; never the number)
- [X] T026 [US1] The guide route `/g/{id}/{lang}/benefits/{businessId}/book` in `apps/guide/src/handler.tsx` and the page `apps/guide/src/pages/booking-page.tsx` (the no-script form, next 14 open days); `form-action` for that page in `apps/guide/src/headers.ts`
  - As built: the form is `apps/guide/src/components/booking.tsx`, shared by the page and the sheet. The page shows the offer and the code (G9 item 2). The WhatsApp `form-action` and `Referrer-Policy: same-origin` (research D16) are on every page with the form, so the business page too. A business without bookings sends `/book` back to its page. A form refusal comes back with `?error={code}`, plus `&until={lastDay}` for a date outside the code.
- [X] T027 [US1] The booking section on `BusinessPage` in `apps/guide/src/pages/benefits-pages.tsx`: `WhatsAppButton` to the booking page, «Se reserva mientras tu código vale», and the hidden stay-link note
  - As built: `WhatsAppLink` (the `WhatsAppButton` style on a link, in `components/content.tsx`) under the offer (G5 item 6), and «Se reserva mientras tu código vale» at the end of the page (G5 item 10).
- [X] T028 [US1] `apps/guide/src/client/bookings.ts`, wired in `apps/guide/src/client/guide.ts`:
  - the sheet or dialog over the business page;
  - filtering with the domain slot functions;
  - JSON submit, then `location.assign`;
  - the stay-link or property-link reveal from the session state.
  - As built: Benefits' start now resolves to its `benefits/me`, which the booking script reuses, so the page makes one request. The slot functions come through a new `@guidesk/domain/booking-slots` subpath, so the script carries no other domain code. The business detail's `booking` gains the business's `timeZone` for them. With no session answer (offline) the page stays as drawn and the API decides on submit.
- [X] T029 [US1] Size rows for the booking page and the script in `apps/guide/scripts/check-size.ts`; `pnpm --filter @guidesk/guide size:check` passes
  - As built: `guide.js` went from 8.4 to 10.4 KB gzip (budget 15). The business page with its sheet totals 22.0 KB and the booking page 21.5 KB (budget 150).

### Review follow-ups (auditor, at `8670172`)

- B1: the drizzle meta files are formatted with Prettier.
- S1: the refusal test in `apps/guide/test/booking-page.test.tsx` checks each code through `bookingErrorText` and renders the page twice instead of about 14 times. The file runs in 1.6 s.
- S2: the note refuses control and bidi characters (research D18): tests in `packages/contracts/test/bookings.test.ts` and in the API's 422 cases.
- S3: the actor is decided once in `booking_guard` and kept in `booking.moved_by` (research D17), folded into `0054` and `0055`, which haven't been applied anywhere yet. The db tests cover a definer function in a host's and a business's transaction, and a forged `moved_by`.
- NIT 1: `BookingFormFilter` (controller-scoped) turns every refusal of the form post into the 303 back to the page, including the guest interceptor's per-address 429 and a bad `lang`.
- NIT 2: repeated clock times on one date keep the day's own time (research D4); `hoursProblems` is unchanged, since 027 accepts those hours.
- NIT 3: `booking.purchase_id` is `ON DELETE RESTRICT`.
- NIT 4: FR-031 says the stay-link guest's limit is at the API (D14).
- NIT 5: in T035.
- NIT 6: a db test compares the moves in `booking_guard` with `BOOKING_TRANSITIONS` (without R1's rows).

### From the founder's answers

- [X] T030 [US1] [R3] No per-code limits (founder, «Sin límite», 2026-12-10): nothing to build beyond the rate limits of T008, which stay. No limit codes, messages or strings were made.

**Checkpoint**: US1 tests pass; the MVP books.

---

## Phase 4: User Story 2 - The business answers (Priority: P1)

**Goal**: the booking link opens the booking after sign-in; the business confirms, proposes or
declines; unanswered bookings become «Sin confirmar».

**Independent Test**: spec US2's test.

### Tests first

- [X] T031 [P] [US2] API tests in `apps/api/test/integration/bookings-provider.test.ts`:
  - every provider row of the role matrix (owner, cashier, access of B, host, staff, signed out, a guest cookie);
  - `booking-links/:token`: 404 for a bad token and for another business, the same body for both, then 429;
  - the three lists and their counts, with at most 3 queries for 2 and for 200 bookings;
  - confirm, propose (inside and outside the code window, a closed day) and decline;
  - two concurrent confirms: one 200 and one 409 `already_answered` with `current` (as built:
    ProblemDetails are flat, so the 409 names the booking's status and the panel reloads it);
  - `too_late` after `answer_by`;
  - answers refused when the business is `out`;
  - `ProviderBusiness.bookingsToAnswer`.
- [X] T032 [P] [US2] Worker test in `apps/worker/test/integration/booking-tick.test.ts`: pending and proposed bookings past `answer_by` become `unconfirmed` as the system in one run; others don't move; 1 000 open bookings take under 1 second
- [X] T033 [P] [US2] Portal unit tests:
  - in `apps/portal/test/provider-bookings.test.ts`: the «Reservas» destination and its badge; `RETURN_PATH` accepts the three booking paths and refuses others; the booking page renders «Sin el nombre del huésped» and never a name field;
  - in `apps/portal/test/proxy-provider.test.ts`: `/r/{token}` → 307 to `/{locale}/provider/bookings/link/{token}` with `no-referrer`.
  - As built: the booking page's facts are `BookingFacts` and the tab's count `ToAnswerCount`, so
    both render without the gate; the refusal texts and the status pills are tested too.
- [X] T034 [US2] e2e `e2e/specs/bookings-panel.spec.ts`, at 375 and 1280 px with axe:
  - a signed-out phone opens `/r/{token}`, signs in as a Caja of the business, lands on the booking and confirms («El huésped ve tu respuesta en su guía»);
  - propose through the sheet;
  - decline;
  - an access of another business gets «not found»;
  - moving `answer_by` back with SQL shows «Sin confirmar» after the tick.
  - As built: the bookings come from the guest API with a real stay cookie
    (`bookThroughApi` in `e2e/helpers/bookings.ts`), so each `/r/` link is the message's own.

### Code

- [X] T035 [US2] `ProviderBookingsService` and its controller in `apps/api/src/bookings/provider-bookings.{service,controller}.ts`:
  - lists, detail, confirm, propose and decline under `ProviderAccessGuard` and the RLS business context;
  - `app.booking_actor = 'access'`;
  - conditional updates and 409s (research D6), which carry the time conditions as well: an answer only while `now() < answer_by`, a no-show only once `now() >= over_at`. `booking_guard` checks who may move a booking, not when (US1 review, NIT 5);
  - answer limits.
  - As built: the guest's date and time checks moved to `apps/api/src/bookings/slot.ts`, shared by
    the create and «Proponer otra hora» (`checkAskedFields` still names every wrong field in one
    422); a proposal on an answered or late booking answers its 409 before checking the date; the lists' conditions live in `lists.ts`, shared with the
    tab's count; the booking page reads its code through `provider_booking_codes` (0055).
- [X] T036 [US2] `GET v1/provider/booking-links/:token` in the same controller, with `link.service.ts` and its rate limits (research D1, D2)
- [X] T037 [US2] `bookingsToAnswer` and `takesBookings` on `ProviderBusiness` in `packages/contracts/src/provider.ts` and its service in `apps/api/src/provider/`
- [X] T038 [US2] The `booking-tick` job in `apps/worker/src/jobs/booking-tick.ts`, registered and scheduled every minute in `apps/worker/src/main.ts`
  - As built: `booking_guard` clears the proposed date and time on any move out of `proposed`
    (`booking_proposal_matches`), so the tick, T051's cancels and R1 need no column of their own;
    the proposal's event keeps them.
- [X] T039 [US2] `/r/{token}` in `apps/portal/proxy.ts` (and `apps/portal/lib/provider/validate-link.ts` for the locale); the booking paths in `RETURN_PATH` in `apps/portal/lib/sign-in-email.ts`
- [X] T040 [US2] Portal pages and components:
  - pages: `apps/portal/app/[locale]/(provider)/provider/bookings/page.tsx`, `[bookingId]/page.tsx` and `link/[token]/page.tsx`;
  - components: `apps/portal/components/provider/{bookings-list,booking-detail,propose-sheet}.tsx` (the sheet on the shared `Modal`);
  - the «Reservas» tab and badge in `destinations.ts` and `provider-shell.tsx`.
  - As built: one `bookings-panel.tsx` serves the list and the booking page (two pages on a phone,
    master-detail from 1024 px); `booking-link-page.tsx` resolves the token and switches business
    when needed; `booking-text.ts` holds the pill texts and refusals. The link page sends no
    referrer from next.config.ts (`BOOKING_LINK_ROUTE`). The sheet offers a free time in 15-minute
    steps, since the panel has no hours; the API refuses a closed or too-close time. `proposal` moved
    to `ProviderBookingRow` for «Propuesta: 1:00 p. m.» in «Próximas».
- [X] T041 [US2] The three routes in `apps/portal/bundle-budget.json`; `pnpm --filter @guidesk/portal bundle:check` passes

### Review follow-ups (auditor, at `2f9a5ea`)

- B1 (D-07): the booking tick's schedule sets `retryLimit: 0` and `expireInSeconds: 55`, so a hung
  run can't hold the singleton slot for pg-boss's 15-minute default; the next minute is the retry.
  The older cron ticks have the same gap and are on the auditor's phase-3 list.
- S1: a booking the tick has made `unconfirmed` answers `too_late`, like one past its time that
  the tick hasn't reached yet; `bookings-provider.test.ts` covers both.
- NIT 1: the tick's count goes on its span as `job.updated`, an allowed attribute.
- NIT 2: the tick moves at most 1000 bookings per statement, oldest first, and 10 statements per
  run, each committing on its own; the worker test runs a backlog in batches of 2.
- NIT 3: `switchBusiness` takes `{ path, replace }`; the booking link replaces its own history
  entry when it opens another business, so Back doesn't resolve the token again.
- NIT 4: carried into T047.

**Checkpoint**: US1 and US2 make the whole P1 loop.

---

## Phase 5: User Story 3 - The guest sees the answer (Priority: P2)

**Goal**: «Mis pedidos y reservas» lists the guest's bookings with their status.

**Independent Test**: spec US3's test.

### Tests first

- [X] T042 [P] [US3] API tests in `apps/api/test/integration/bookings-guest.test.ts`:
  - `GET v1/guest/bookings` lists only the stay's bookings, newest first;
  - the property link gets 403;
  - every guest-facing status of data-model.md, including «Pasada» for a confirmed booking past its time.
  - As built: «Fuiste» needs a purchase tied to the booking, so it is checked with US4 (T049, T050).
- [X] T043 [P] [US3] Guide tests in `apps/guide/test/bookings-list.test.tsx` for the bookings list component:
  - each status with its text and tone, a decline neutral with its reason;
  - nothing listed with the property link.

### Code

- [X] T044 [US3] `GET v1/guest/bookings` in `apps/api/src/bookings/guest-bookings.{service,controller}.ts`
- [X] T045 [US3] The bookings list component in `apps/guide/src/components/bookings-list.tsx` and its client rendering in `apps/guide/src/client/bookings.ts` (statuses, tones, reasons), not yet placed on a page
  - As built: the cards and their answers are in `apps/guide/src/client/my-bookings.ts` (the form stays in `bookings.ts`); the server component is the empty «Mis reservas» section and the cards' strings.

### From the founder's answers

- [X] T046 [US3] [R5] Placement of the list (founder, «En Beneficios si no hay Extras»):
  - merge the T045 list with host requests by time under «Mis pedidos y reservas» / «My requests and bookings» in `apps/guide/src/pages/extras-pages.tsx` and `apps/guide/src/client/guide.ts`, replacing the «Mis pedidos» strings in guest i18n (FR-035);
  - in a house without extras, render the bookings in Benefits as «Mis reservas» / «My bookings» (`apps/guide/src/pages/benefits-pages.tsx`); the Extras route keeps redirecting home there;
  - FR-009's third line on the booking form: «Tus reservas: Extras › Mis pedidos y reservas», or «Tus reservas: Beneficios › Mis reservas» without extras;
  - tests: the titles, the merge order and both placements in `apps/guide/test/extras.test.tsx` and `apps/guide/test/benefits-pages.test.tsx`, and the e2e of T022.
  - As built: an extra's own page keeps «Mis pedidos» (only that extra's requests). The placement and form-line tests are in `apps/guide/test/bookings-list.test.tsx`; the merge order, both placements and the answers run in a new e2e, `e2e/specs/bookings-guest-status.spec.ts`, so T022's spec stays on creating.
- [X] T047 [US3] [R1] Guest actions (founder, «Aceptar, rechazar, cancelar»):
  - `POST v1/guest/bookings/:bookingId/{accept,decline,cancel}` with tests (own stay only, 409 races, `too_late`);
  - the «Aceptar {hora}», «No me sirve» and «Cancelar reserva» buttons in the guide, with a confirmation step for cancelling;
  - in `transitions.ts`, the guest rows allowed with no `r1` flag, and the R1 (b) access rows, `BookingR1Option` and `BOOKING_R1` removed; the guest moves added to `booking_guard` (in `0055_bookings_rls.sql` while it is unapplied anywhere, otherwise a new migration), with the db test of NIT 6 comparing them;
  - on `proposed → confirmed`, copy `proposed_date` and `proposed_time` into `local_date` and
    `local_time` (the guard clears the proposal on leaving `proposed`, and an access can't update
    the local fields), and test that the confirmed booking keeps the proposed date with the
    proposal's deadlines (auditor, NIT 4 at `2f9a5ea`).
  - As built: one route `POST v1/guest/bookings/:bookingId/:action` for the three answers. A
    guest's cancel always gets the reason `guest` from `booking_guard`, whatever the request
    carried. `actions` in the view says what applies now (contracts/bookings-api.md).

**Checkpoint**: the guest sees every answer.

---

## Phase 6: User Story 4 - After the time (Priority: P2)

**Goal**: past confirmed bookings turn into purchases or no-shows; till validations tie to them.

**Independent Test**: spec US4's test.

### Tests first

- [X] T048 [P] [US4] Database tests in `packages/db/test/integration/bookings.test.ts`:
  - `booking_purchase_tie` sets `came` and `purchase_id` for a purchase whose validation has `booking_id`;
  - cancelling that purchase puts back the previous status;
  - `booking_code_revoked` and `booking_business_out` cancel open bookings with their reasons and leave closed ones alone.
  - As built: also «No llegaron» refused before `over_at`, a purchase after «No llegaron» (came, and back to `no_show` on its cancel), and a booking that moved on left alone. The purchases are registered as the Caja, so the triggers run inside an app transaction.
- [X] T049 [P] [US4] API tests in `apps/api/test/integration/bookings-after.test.ts`:
  - `visit` records a validation with `booking_id` and answers its id;
  - `visit` before `over_at` → 409 `not_over`, and after the code ended → 409 `code_ended`;
  - `no-show`;
  - a till validation on the booking's day shows `booking` and ties the purchase;
  - after «No llegaron», a purchase the same day turns it into `came`.
  - As built: also the role matrix's «Vinieron: registrar» row, a second tap answering the same validation, `already_registered`, `already_answered` for a booking that isn't confirmed, a revoked code, and the R2 cases of T055.
- [X] T050 [US4] e2e `e2e/specs/bookings-after.spec.ts` with `locatedPhone`:
  - «Vinieron: registrar» opens the purchase form, registers with photo and location, and the guest sees «Fuiste»;
  - «No llegaron» makes the guest see «Pasada»;
  - the validation result shows «Reserva aquí: hoy {hora}».

### Code

- [X] T051 [US4] `booking_code_revoked`, `booking_business_out` and `booking_purchase_tie` in `packages/db/migrations/0055_bookings_rls.sql` (before 0055 is first applied anywhere; otherwise in a new migration)
  - Their moves log as `system` through `booking.moved_by` (research D17); the db test «takes the actor from the guard» already moves a booking from a definer function inside a host's and a business's transaction.
  - As built: both cancel triggers share `booking_cancel_open` (pending or proposed before `answer_by`, confirmed before `over_at`), and `booking_guard` refuses «No llegaron» before `over_at`.
- [X] T052 [US4] `visit` and `no-show` in `apps/api/src/bookings/provider-bookings.{service,controller}.ts`
- [X] T053 [US4] Booking facts on the validation:
  - in `apps/api/src/provider/validations.service.ts`: the booking at this business today and `booking_id` on the row, with the view field in `packages/contracts/src/provider.ts`;
  - the «Reserva aquí: hoy {hora}» row in `apps/portal/components/provider/validation-result.tsx`.
  - As built: the view field is `booking: { bookingId, date, time }`, so a booking of another day reads «Reserva aquí: {día} · {hora}». `ProviderValidationsService.forBooking` records the visit's validation; `ProviderModule` exports the service to `BookingsModule`.
- [X] T054 [US4] «Pasadas sin compra» actions in `apps/portal/components/provider/bookings-list.tsx`: «Vinieron: registrar» calls `visit`, then a full page load to `…/validate/{code}/purchase?v=` (as in 029); «No llegaron» asks for confirmation
  - As built: the rows of «Pasadas sin compra» open the booking, and the two actions are on the booking page, `apps/portal/components/provider/booking-detail.tsx` (there is no `bookings-list.tsx`). «No llegaron» asks with the browser's confirmation, as the portal's other confirmations do.

### From the founder's answers

- [X] T055 [US4] [R2] Registering after the code ends (founder, «Hasta 24 h después»): the `booking` validation result in `packages/domain/src/provider/model.ts`, the check change in a migration, `PurchasesService.register` accepting `booking`, `visit` allowed up to 24 hours after `over_at` for confirmed bookings only, and SEC-23's named exception in `docs/architecture/security.md` (a distinct «booking validation» in the audit), with tests: within the window, after it, and a booking that was not confirmed.
  - As built: migration `0056_booking_validation` (generated for the checks, plus `purchase_guard` with the one changed line); `REGISTRABLE_RESULTS` and `isRegistrableResult` in the domain, used by purchases, invoice photos, Compras and the portal's result. A `booking` validation never redeems. Tests in `bookings-after.test.ts` and `provider-validation.test.ts`.

**Checkpoint**: bookings end in a purchase, a no-show or a closed status.

---

## Phase 7: User Story 5 - Staff see confirmed bookings without a purchase (Priority: P3)

**Goal**: the audit signal is kept; its size shows in A2 (R4).

**Independent Test**: spec US5's test.

The signal itself needs no task. Statuses (US2, US4) and the staff read policy (T014, tested in
T007) keep it for spec 033.

### From the founder's answers

- [X] T056 [US5] [R4] The month's count (founder, «Conteo del mes»): `confirmedWithoutPurchaseThisMonth` on `BusinessDetail` in `packages/contracts/src/admin.ts` and `apps/api/src/admin/businesses.service.ts`, the line «N reservas confirmadas sin compra este mes» in `apps/portal/components/admin/business-detail.tsx`, and tests (API: counted vs not; e2e in `admin-businesses.spec.ts`).
  - As built: the month is the business's time zone's; the API test is in `bookings-after.test.ts` (confirmed past its time and «No llegaron» count; before its time, with a purchase, last month and never confirmed don't). The e2e checks the line with no bookings, since a booking can't be confirmed from SQL.

---

## Phase 8: Polish & cross-cutting

- [X] T057 [P] Retention: bookings 12 months after `local_date` in `apps/worker/src/jobs/retention.ts`, with a test in the worker's retention test
  - As built: up to 1,000 a run, counted as `retention.bookings`; the test also checks that the events go and that a validation naming the booking keeps its row with `booking_id` null.
- [X] T058 [P] `docs/architecture/security.md`:
  - SEC-30 note (HMAC token, research D1);
  - SEC-31 starting values for bookings;
  - the booking link and booking rows of the data map.
  - As built: also SEC-23's named exception for R2 (with T055).
- [X] T059 [P] Rate-limit keys and the tick in the runbook `docs/operations/provider-panel.md`
- [X] T060 The WhatsApp glyph (founder, «Lo descargo yo», 2026-12-10), waiting for the file: when the coordinator passes the path of the official SVG the founder downloaded, copy only that SVG into the repository (download nothing), check it against Meta's usage rules (clear space, color, no modification), show it next to the label in `WhatsAppButton`, and note it in ADR-0011; until then the button stays label-only
  - As built: the file, its check and the ADR-0011 note came with the 026 follow-up (#91), which put `WhatsAppGlyph` in `WhatsAppButton`; merging main gives it to the booking form's «Abrir WhatsApp». `WhatsAppLink` («Reservar por WhatsApp» on G5) gets the same glyph, and `booking-page.test.tsx` checks both.
- [X] T061 Full gates: `pnpm lint`, `pnpm typecheck`, `pnpm test`, the integration suites, `pnpm lint:rls`, `pnpm knip`, `bundle:check`, `size:check`, the bookings e2e and the a11y spec
  - As built: results in quickstart.md «Local run». Two fixes came out of it: one `Intl.DateTimeFormat` per zone in the domain's `offsetAt` (the booking page rendered in about 245 ms and timed out CI's `verify`), and the till validation's booking lookup as a subquery of its insert (the route's 5-query budget).
- [X] T062 quickstart.md manual checks 1–14 locally (10–14 follow the founder's answers); record the results
  - As built: each check runs as an e2e spec or an integration test on the built app; quickstart.md maps them.
- [ ] T063 Staging checks with the founder after merge (quickstart «Staging»); record the results in quickstart.md
  - Day 1 (2026-12-10) recorded in quickstart.md: checks 1–4, 6, 8–10 and 12–14 pass, 7 partly;
    check 11 (R2) is on Sunday 13 Dec.

### Staging follow-ups (day 1, 2026-12-10, none blocking)

- (a) After the guest declines a proposal, the guide says «Cancelada · La cancelaste.»; it should
  say they declined the proposed time (for example «Rechazaste la hora propuesta»).
- (b) A declined proposal shows the proposed time (19:00), not the time the guest asked for
  (20:00). To check: the guard clears the proposal on the decline but keeps the proposal's
  deadlines, so the view may be reading the time from them.
- (c) Before its script loads, the booking form lists days past the code's end and today's past
  times; once loaded it is right. The server already refuses such a date without script, back to
  the form with `date_outside_code` and the last day (`bookings-guest.test.ts`); render the
  narrowed lists on the server too.
- (d) On the stay link, Benefits first shows the property link's «Tus puntos se ven con tu enlace
  de estadía» for 1–2 s before the points and bookings load; it should show a loading state.
- (e) Every guide page logs «An unknown error occurred when fetching the script.», likely the
  service worker's registration.
- (f) The business's booking page says «Llegó por WhatsApp el …», but Guidesk only knows when the
  guest made the booking; «Pedida el …» says that.
- (g) The staging 404 page logs CSP errors for inline styles, so it likely renders unstyled.

### Review follow-ups (auditor, at `cd14a5f`)

- S1: R2's window is a cap. `purchase_guard` (0056) and `registrableUntil` (domain) end a `booking`
  validation's purchase at the booking's time + 24 hours as well as the validation's own 24
  hours; Compras drops it then. Tests: the db `bookings.test.ts`, `bookings-after.test.ts`,
  `window.test.ts`.
- S2: `code_validation_booking_check` (0055) holds SEC-23's exception: a `booking` result needs a
  confirmed booking of the same business and code whose time passed less than 24 hours ago, and
  only `valid` or `booking` may name a booking. A late insert answers 409 `code_ended`.
- S3: `visit` locks the booking's row (`FOR UPDATE`) before `forBooking` looks for a validation to
  answer again, so two taps at once make one validation; tested with `Promise.all`.
- S4: the till validation's insert returns the tied booking's date, time and end, so «Reserva aquí»
  costs no query; `provider-validations.test.ts` has a budget case with a confirmed booking today.
- S5: the till's "another business" case uses a booking confirmed there; a `booking` validation is
  refused for a redemption (API and database); visit and «No llegaron» on another business's own
  URL answer 404.
- NIT 1: «No llegaron» filters with the database's `now()`, and a confirmed booking it can't move
  answers `not_over`, never the guard's `booking_not_over` as a 500.
- NIT 2: a visit goes through `beforeValidation` (an access under a validation lock gets 429).
- NIT 3: the tie and cancel triggers clear `app.booking_actor` while they move bookings and put it
  back after (a function's `SET` clause can't name a custom setting without a superuser); the
  revoke test runs with the actor set to `guest` and still logs `system`.
- NIT 4: cancelling a tied purchase ties the booking to another live purchase of its validations
  when there is one, so R4 doesn't count it.
- NIT 5: the `business_out` test checks the event's actor; the db accept test keeps supplying the
  date, since the API copies the proposal (`bookings-guest.test.ts`).
- NIT 6 not done: the guest's moves run on the system handle, where the guard can't tell the guest
  API from Guidesk's own code, so the guest's time rules stay in the API, with its tests.

---

## Dependencies

- Phase 2 blocks everything.
- US2 needs US1's bookings to answer.
- US3 needs US1 (and US2 for answers to show).
- US4 needs US2's confirmations.
- US5's task needs US4's statuses.
- Tagged tasks wait on their founder answer; nothing untagged depends on them.
- Polish last.

## Parallel examples

- Phase 2: T003–T006 and T008–T012 together; T015, T016 and T018 beside T013–T014.
- US1: T019, T020 and T021 together; T025 beside T023–T024.
- US2: T031, T032 and T033 together; T038 and T039 beside T035–T037.

## Implementation strategy

The MVP is US1 + US2: a guest books and the business answers. US3 and US4 follow, then the tagged
tasks as the answers arrive, then US5. Each story is committed on its own with its tests. The branch
goes to the auditor before the PR.
