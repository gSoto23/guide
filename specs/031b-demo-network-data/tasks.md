# Tasks: Demo network data and a complete test house (031b, D1)

**Input**: spec.md, plan.md, research.md, data-model.md, quickstart.md in
`specs/031b-demo-network-data/`

**Tests**: required (constitution V): each exclusion and guest path gets a test with demo and real
data side by side before its change.

## Phase 1: Setup

- [x] T001 Build the Linux e2e browser image with DejaVu Sans so its fonts match CI's (founder's
  download approval of 2026-12-14) in `scripts/e2e-linux.sh` and `README.md`
- [X] T002 After the founder approves the photo list: download the 45 photos into the scratchpad,
  encode each to WebP ≤150 KB with the sandbox's `sharp`, check each at full size for people,
  text, logos and plates, and write them with `CREDITS.md` (photographer, URL, license, KB, total)
  to `apps/api/src/demo/assets/`
- [X] T003 [P] Add an asset test: 45 files, each ≤150 KB, ≤6.6 MB in all, every file in
  `CREDITS.md` and the reverse, in `apps/api/test/unit/demo-assets.test.ts`

## Phase 2: Foundational

- [x] T004 Write `packages/db/migrations/0063_demo_mark.sql`: `demo` on the ten tables, copied by
  the triggers listed in data-model.md, fixed after insert (`demo_mark_fixed`);
  `zone_for_point(lat, lng, demo)`, `located_zone()` and `zone_circle_changed()` by kind;
  `business_booking_enabled` and `business_demo_no_whatsapp`
- [x] T005 Add the `demo` columns to `packages/db/src/schema/{network,benefits,provider,bookings,money}.ts`
  and the migration journal in `packages/db/migrations/meta/`
- [x] T006 [P] DB integration tests for the marks: copied from parents, fixed on update, kept after
  a workspace purge; zones match by kind, in `packages/db/test/integration/demo-mark.test.ts`
- [x] T007 [P] Add `put(key, bytes, contentType)` to `ObjectStoragePort` with the S3 and local
  adapters and a contract test, in `packages/integrations/src/storage/`
- [x] T008 [P] Domain: pick purchase days for each earning state on any given day, with tests for
  the first, middle and last day of a month and across a year end, in
  `packages/domain/src/money/demo-history.ts` and `packages/domain/test/money/demo-history.test.ts`

## Phase 3: User Story 1 - Guest side of the network on a demo house (P1)

**Independent test**: a demo stay sees only demo businesses and can't book; a real stay never sees
them.

- [x] T009 [US1] Tests first: demo and real stays side by side for the list (every radius and the
  country-wide list), a business page, the sheet businesses and `countryHasOffers`, in
  `apps/api/test/integration/demo-guest.test.ts`
- [x] T010 [US1] Filter by kind in `apps/api/src/benefits/benefits-read.service.ts`
  (`networkBusinesses`, `countryHasOffers`); add `demo` to the guest business view in
  `packages/contracts`
- [x] T011 [US1] Tests then code: a demo code at a real business and a real code at a demo
  business answer as an unknown code (the lookup finds only the business's kind), in
  `apps/api/test/integration/demo-guest.test.ts` and `provider_code_lookup` in migration 0063
- [x] T012 [US1] Tests then code: `POST v1/guest/bookings` for a demo business answers
  `409 demo_business` and builds no link, in `apps/api/src/bookings/guest-bookings.service.ts`
- [x] T013 [P] [US1] Guide: «Reservar por WhatsApp» disabled with the «Demo» note on G5 and G9, es
  and en strings, unit tests, in `apps/guide/src/pages/benefits-pages.tsx`,
  `apps/guide/src/pages/booking-page.tsx` and `packages/i18n`
- [x] T014 [US1] Seed the shared network once (advisory lock; zone «Zona Demo», six businesses,
  offers, souvenirs, owner access for the requesting account) in `apps/api/src/demo/network.ts`
  and `apps/api/src/demo/network-content.ts`
- [x] T015 [US1] Seed codes for every stay of the demo workspace (past ones drawn with `DEM`) in
  `apps/api/src/demo/benefits-history.ts`

## Phase 4: User Story 2 - Money side on demo data (P1)

**Independent test**: «Ganancias» shows waiting, scheduled, rolling over and paid; the provider
panel shows purchases, bookings and statements.

- [x] T016 [US2] Draw the «DEMO» invoice JPEG with a unit test (valid JPEG, size, the mark) in
  `apps/api/src/demo/invoice-image.ts` and `apps/api/test/unit/demo-invoice-image.test.ts`
- [x] T017 [US2] Seed validations and purchases over four months with invoice photos, using T008's
  days, in `apps/api/src/demo/benefits-history.ts`
- [x] T018 [US2] Seed bookings in each state (business moves as the access, the guest's cancel,
  the system's unconfirmed, came through a purchase) in `apps/api/src/demo/bookings-history.ts`
- [x] T019 [US2] Seed statements (paid, sent, overdue; later runs add lines and recompute),
  payout details, a closed batch and a paid payout, in `apps/api/src/demo/money.ts`
- [x] T020 [US2] Extend `apps/api/test/integration/demo-seed.test.ts`: earnings states through the
  earnings endpoint, Analítica's network numbers against the seed, provider panel reads

## Phase 5: User Story 3 - Demo data stays out of real operations (P1)

**Independent test**: each job and screen gives the same result with and without the demo.

- [x] T021 [P] [US3] Worker tests then code: statement close, collections tick, money emails and
  booking tick skip demo, in `apps/worker/test/integration/demo-jobs.test.ts` and
  `apps/worker/src/jobs/{statement-close,collections-tick,money-emails,booking-tick}.ts`
- [x] T022 [US3] API tests then code: payout plan, freeze, export, bank list and payout emails
  exclude demo (also after a purge), in `apps/api/test/integration/demo-exclusions.test.ts`,
  `apps/api/src/admin/payouts.service.ts` and `apps/api/src/admin/bank-list.ts`
- [x] T023 [US3] API tests then code: A5 and A6 totals without demo, lists with `includeDemo`,
  businesses and souvenirs with `demo`, counts without demo, in
  `apps/api/src/admin/{collections,payouts,businesses,souvenirs}.service.ts` and contracts; zones
  with `demo` in `apps/api/src/admin/admin.controller.ts`; the purge fix in migration 0063
  (research R10)
- [x] T024 [P] [US3] Portal: «Incluir demo» on «Cobros» and «Pagos», «Demo» labels on rows,
  businesses and souvenirs, the pin preview's zone of the business's kind, es and en, unit tests,
  in `apps/portal/app/[locale]/(admin)/admin/{collections,payouts,businesses,souvenirs}/` and
  `apps/portal/lib/admin/businesses.ts`
- [x] T025 [P] [US3] Pilot report test: equal with and without a demo network, in
  `packages/db/test/integration/pilot-report.test.ts`

## Phase 6: User Story 4 - A complete test house (P2)

- [X] T026 [US4] Add «Casa Demo Completa» to `apps/api/src/demo/content.ts`: pin, Wi-Fi, keybox code,
  guide in es and en, the shared block «Parqueo y transporte» linked to Casa Brisa and published,
  a current and an ended stay, answered and unanswered questions
- [X] T027 [US4] Seed it in `apps/api/src/demo/seed.ts` and test each part in
  `apps/api/test/integration/demo-seed.test.ts` (the cover waits for T029; the ended stay's link is
  checked by the test only, research R10)

## Phase 7: User Story 5 - Photos (P2)

- [X] T028 [US5] Store each photo as an upload and queue its processing after the commit, with the
  same job options as host uploads, in `apps/api/src/demo/photos.ts`; pass the upload storage port
  and job queue from `apps/api/src/admin/accounts.service.ts`
- [X] T029 [US5] Map the 45 slots (house and block covers, image items, extras, business photos,
  souvenirs) in `apps/api/src/demo/content.ts`, and test that each row is `processing` with its
  upload stored and one job queued, in `apps/api/test/integration/demo-seed.test.ts`
- [X] T030 [US5] Worker integration: a demo photo processed by the real jobs ends `ready` without
  metadata, in `apps/worker/test/integration/demo-jobs.test.ts`

## Phase 8: User Story 6 - Running again (P2)

- [X] T031 [US6] Test: two demo workspaces leave six demo businesses and one zone; each sees only
  its own earnings; statements hold both runs' lines with correct totals, in
  `apps/api/test/integration/demo-seed.test.ts`

## Phase 9: Polish

- [X] T032 [P] e2e: a demo stay's Benefits pages and the disabled booking button, in
  `e2e/specs/demo-network.spec.ts` (built 2026-12-14: a demo house in a country no other spec uses
  sees the demo soda and not the real one, the business and booking pages show «Reservar por
  WhatsApp» turned off with the Demo note, nothing is booked, and a real house there sees only the
  real soda; axe at both sizes)
- [X] T033 Update the plan (§5 D1 as built), the README's demo note, and memory-free docs;
  run format, lint, typecheck, unit, build, bundle size, knip and the changed areas' integration
  and e2e specs (2026-12-14: all pass locally; format caught migration 0063's snapshot and the
  journal, now formatted; knip lists only untracked Finder copies; e2e as in T032, with 027's
  admin-accounts passing on a second run, see the follow-ups)
- [x] T034 Staging: after merge and deploy, the coordinator runs quickstart.md's checks; log the
  results here and in quickstart.md. Run on 2026-12-15 (8ba64fd): steps 1, 4, 5 and 7 pass; 2, 6
  and 8 pass except photos; 3 passes on a recheck with a real house; 9 skipped (quickstart.md,
  «Staging results»). No photo rendered because the CSPs lacked the media bucket's regional host,
  fixed in #110. The recheck on d901841 loaded photos until the guide's service worker took over,
  then none: its `fetch()` falls under `connect-src`, which lacked the media hosts (quickstart.md);
  fixed in the guide's `connect-src` (#112). After #112 deployed (376280a), photos still failed
  under the worker in a browser that had installed it before: #112 changed only the /sw.js header,
  so the installed worker kept its old policy. /sw.js now carries a stamp of its policy and the
  worker's VERSION is v3, so a policy change ships a new worker; a new e2e test
  (`guest-sw-media.spec.ts`) fails on d901841 and passes after #112 on a fresh install (#114).
  Closed on 2026-12-15: after #114 deployed (0fbaa8e, /sw.js stamped `d241d8465a4580fd`), the
  coordinator's Chrome, which still had the pre-#112 worker, installed the v3 worker on the first
  visit and showed 6 of 6 photos on the reload. Playwright WebKit passes the same test locally
  before and after #112; a check on a real iPhone's Safari is optional for the founder.

## Dependencies

- T002 waits for the founder's approval of the photo list; T003, T028–T030 wait for T002 (they can
  be built with generated images first). Built on 2026-12-14 with 45 gradients drawn locally under
  the slots' names; T002 swapped each file and filled in `CREDITS.md` the same day, after the
  founder approved the list with two swaps.
- T004–T005 block every story. T007 blocks T028. T008 blocks T017 and T019.
- US1's T014 blocks T017–T019 (the network must exist).
- US3 can run in parallel with US2 once T004–T005 are done.

## Follow-ups (NITs)

- Audit of #110 (NIT): turbo.json's `test` task has no inputs outside the package, so a local
  `pnpm test` after an infra-only change can replay a cached pass of the storage contract test that
  reads `infra/storage.ts`, `infra/web.ts` and `infra/guide.ts`. Add those files to
  `@guidesk/integrations`' test inputs, or note it next to the test. CI keeps no turbo cache, so it
  always runs.

- Staging T034: every current stay's points page reads «No purchases registered yet», since this
  month's seeded purchases fall on earlier stays (the 1st and 8th) and the current stays start
  yesterday. Seeding one purchase on each house's current stay would let the guest's points show
  purchases (US1 was reworded to what is built). Casa Demo Completa has no `near` business.
- WebKit in CI: deferred by the founder on 2026-12-15 («No por ahora»). CI runs Chromium only;
  the service worker bug (#114) was Chromium's, and WebKit passes `guest-sw-media.spec.ts`
  locally. Revisit if the guide's offline or worker features grow: one more Playwright project for
  that spec, about 1–2 minutes per e2e run to install WebKit.
- Staging T034 (NIT): a sent statement past its due date (November's, due 10 Dec, demo made 14
  Dec) still reads «Por pagar · vence el 10 dic», because the overdue job skips demo rows. The
  seed could mark it overdue when its due date has passed.

- Staging T034 (2026-12-14), fixed in #111: the owner's step-up failed three ways.
  (a) Passkey: LastPass draws its «Log in with a passkey» picker into the page, not in the
  browser's own window, and the modal dialog makes the page inert, so the picker couldn't be
  clicked; the prompt failed («No pudimos confirmar tu identidad») or the step-up closed as
  cancelled. The founder confirmed it by closing the dialog, which made the picker work. The
  system prompt and iCloud Keychain draw outside the page, so they worked. Now the dialog isn't
  modal while the passkey request waits, and closing the picker says so. (b) Email code: every
  refusal, the 15-minute lockout included, read as the generic error, a code sent again silently
  replaced the earlier one, and a failed send showed nothing; the owner kept retrying into the
  lockout. Now each refusal says why («usa el del último correo», how many minutes to wait), the
  dialog says only the newest code works and offers «Enviar otro código», and an earlier or used
  code doesn't count toward the lockout. (c) Its buttons stayed enabled during a check, so a
  double tap sent two requests; they now wait.
- Audit of #111 (NIT): the uncounted «expired» and «replaced» step-up refusals write no security-log
  entry. Record `step_up.refused` with the reason (uncounted), so probes from a stolen session leave
  a trace.
- Audit of #111 (NIT): `passkeyStepUp` maps every `ERROR_*` code to «cancelled», so a real passkey
  failure reads as a closed prompt. Map only `AUTH_CANCELLED` and the browser's `NotAllowedError`
  to «cancelled».

- Audit of #109 (853d67d): `packages/db/src/schema/provider.ts`'s `bookingId` foreign key doesn't
  say that 0063 made it `DEFERRABLE INITIALLY DEFERRED`. Drizzle can't express that, so a later
  generated migration that changes this key (its `onDelete`, say) would recreate it as immediate
  and bring the purge failure back. A one-line comment at the key is enough.

- `e2e/specs/admin-accounts.spec.ts` (from 027) failed once locally on 2026-12-14 and passed alone:
  «Corregir» moves focus to «Quedan» one frame later (`focusSoon`), so the note typed right after
  can land in «Quedan». The spec could wait for «Quedan» to have focus before filling.
