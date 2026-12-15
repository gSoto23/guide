# Research: Demo network data and a complete test house (031b, D1)

Read on 2026-12-14 from main 7a6994d. File references are to that tree.

## R1. The demo mark

**Decision**: a `demo boolean NOT NULL DEFAULT false` column on `zone`, `business`,
`benefit_code`, `code_validation`, `purchase`, `booking`, `business_statement`, `host_earning`,
`payout_batch` and `payout`. Each child copies its mark from its parent in the trigger that
already fills its derived columns, so the seed can't forget it and nobody can forge it:

| Row | Mark comes from | Where |
|---|---|---|
| `benefit_code` | the stay's workspace (`workspace.demo`) | `benefit_code_guard` on insert, and the seed's own inserts |
| `code_validation` | the business | a new `BEFORE INSERT` line in its guard |
| `purchase` | the validation's business | `purchase_guard` (0058:180), beside `workspace_id` and `code` |
| `booking` | the business | `booking_guard` on insert (0055:69) |
| `host_earning` | the purchase | `purchase_host_earning` (0058:134) |
| `business_statement` | the business | a `BEFORE INSERT` trigger |
| `payout_batch`, `payout` | set by the seed only; the payout export inserts `false` | column default |

**Rationale**: `host_earning.workspace_id` and `payout.workspace_id` go null when a workspace is
purged (money.ts:150, 214), so a mark read through `workspace.demo` would vanish and a purged
demo's earnings would enter the next real payout plan. A stored mark survives the purge.

**Alternatives rejected**: reading `workspace.demo` through joins (lost on purge); a separate demo
schema or database (every screen would need a second source).

## R2. Zones match places of the same kind

**Decision**: `zone_for_point(lat, lng)` gains a third argument, `p_demo boolean`, and matches only
`z.demo = p_demo`. `located_zone()` passes `business.demo` for a business and the workspace's
`demo` for a property. `zone_circle_changed()` re-zones only places of the zone's kind. The demo
zone is «Zona Demo», prefix `DEM`, centred between the demo houses with a radius that covers them.

**Rationale**: the nearest centre wins today (0050:76-88), so a demo zone near a real house would
capture it and change the prefix of its new codes. Matching by kind keeps the two apart wherever
the demo zone sits.

## R3. Guests see only businesses of their own kind (Q1)

**Decision**: `BenefitsReadService.networkBusinesses` (benefits-read.service.ts:422-481) and
`countryHasOffers` (496-505) add `b.demo = <the stay's workspace demo>`. The caller already loads
the stay's property; its workspace's `demo` joins the `place`. Every caller (`list`, `business`,
`sheetBusinesses`, `isReportable`) goes through these two functions.

`provider_code_lookup` (migration 0052, redefined in 0063), the validation's only read across
tenants, finds only codes of the calling business's kind. A code of the other kind is then an
unknown code to `ValidationsService.validate`: the panel answers «No es válido · No encontramos
ese código», and the attempt is recorded and counted like any unknown code. The other kind's code
never shows, not even its existence. A trigger also refuses a valid or booking validation whose
code's kind differs.

**Rationale**: the guest list filters by country, not zone (benefits-read.service.ts:422), so the
plan's fictional zone alone would show demo businesses to every real guest in the country-wide
list.

## R4. Demo businesses don't book

**Decision**:
- `business_booking_enabled` (network.ts:448) becomes «booking enabled and not demo needs a number»,
  so a demo business can show bookings enabled with an empty number.
- `GuestBookingsService.bookable()` (guest-bookings.service.ts:225-259) refuses a demo business
  with `409 demo_business` before building any link.
- The guest business view gains `demo: true`. The guide's G5 and G9 show «Reservar por WhatsApp»
  disabled with the note «Demo: las reservas por WhatsApp están desactivadas» / «Demo: WhatsApp
  bookings are turned off».
- `booking-tick.ts:32-58` skips `booking.demo`.

## R5. Photos go through the host upload path

**Decision**: the seed stores each photo as an upload and lets the worker process it, exactly as
a staff or host upload is processed:

1. `ObjectStoragePort` gains `put(key, bytes, contentType)`: S3 `PutObject` under `uploads/*`,
   which the API role already has for presigned forms (infra/services.ts:122), and a file write in
   the local adapter. No infrastructure change.
2. The seed writes each file under the normal upload key (`networkUploadKey`,
   `uploads/{workspace_id}/{upload_id}` for guide media as in uploads.service.ts:94,
   `invoiceUploadKey`) and inserts its row in `processing`.
3. After the commit, the seed sends the same job with the same options as
   `ImagesService.complete` (admin/images.service.ts:101-127): `network-image.process`,
   `media.process` and `invoice-photo.process`. The worker waits for the malware scan, and the
   sandbox resizes and re-encodes, which strips metadata (sandbox media-image.ts:25-69).

`seedDemo` gains two dependencies, the upload storage port and the job queue, and
`AccountsService.createDemo` passes them.

**Rationale**: the founder asked for the same processing as host uploads. The API cannot write the
media bucket on staging (only `s3:GetObject` on `media/*`), but it can write uploads, which is the
host path anyway. A failed run leaves upload objects no row names; the upload bucket's lifecycle
rule deletes them after a day (infra/storage.ts:19).

**Assets**: 45 WebP files, ≤150 KB each and ≤6.6 MB in all, in `apps/api/src/demo/assets/`, with
`CREDITS.md`. The API image ships `src/` (`pnpm deploy` without a `files` field), so the seed reads
them at run time through `import.meta.url`. They are encoded once, before commit, with the
sandbox's existing `sharp`: no new dependency.

**As built (T028–T030)**: `apps/api/src/demo/photos.ts`. A run stores each guide photo once for its
workspace (3 covers, 9 block photos used by every house, 6 image items in Casa Demo Completa, 3 extras'
photos) as `GuideMediaService.create` does: `media_object` and `upload` rows in `uploading`, the
file under `uploads/{workspace_id}/{upload_id}`. The run that makes the network also stores each
business's three photos and each souvenir's one as `network_image` rows. After the commit each row
moves to `processing` (and the upload to `received`) and gets the job and options of
`GuideMediaService.complete` or `NetworkImagesService.complete`. The seed finds the files at
`../../src/demo/assets/` from its module, which is the same folder from `src/demo/` in tests and
from `dist/demo/` in the image (`npm pack --dry-run` lists the 45 files). The souvenirs were
renamed to match the photo list (a mug, wooden bowls, a cart wheel and a hammock at Artesanía El
Guayabo; coffee and chocolate at Café y Cacao La Loma). T002 (2026-12-14) put in the approved
photos: the founder approved the list with two swaps (#1, a rental villa's own photo, and #33, a
real resort's hot springs), downloaded once at 1600 px and re-encoded with the sandbox's `sharp` to
≤135 KB each, 4.91 MiB in all. Three were edited after a full-size check: #19's number plate, the
surfboards' maker names and logos (fins cropped off), and the router's embossed maker name, all
blurred. `assets/CREDITS.md` lists each photo's source, photographer, license, size and edits.

## R6. Invoice photos drawn by the seed

**Decision**: the seed draws a white receipt, 600 × 896 px, with a 5 × 7 bitmap font: «DEMO» in
large type across the top, the business, the date and time, a reference, three lines, the total,
and «Documento de prueba · Sin valor fiscal». It writes it as a baseline grayscale JPEG (ITU T.81
with its example quantization and Huffman tables), about 70 KB, in some 250 lines with no
dependency. The JPEG then goes through `invoice-photo.process` like a cashier's photo.

A JPEG, not a PNG: `invoice_photo.declared_type` accepts only `image/jpeg` and `image/webp`, the
types a cashier's phone sends (`INVOICE_UPLOAD_TYPES`), and the demo shouldn't widen them.

**Alternatives rejected**: a stored sample invoice (the founder asked for the seed to draw them);
`sharp` in the API (a new dependency for the API); a PNG declared as JPEG (a false declared type).

## R7. Purchases in the past

`purchase_guard` (0058:180-235) sets `received_at = now()` and keeps `device_time` within 24 hours
of the validation's `created_at`. So the seed inserts each validation with a past `created_at`
(the purchase's day) and the purchase with `device_time` a few minutes later. `earned_at` follows
`device_time` (0058:134-171), so earnings, statements and Analítica date by the purchase's day.
The guard then stamps `received_at = now()`; the seed moves it to 20 seconds after `device_time`
as the system (the guard checks updates only for the app role), so the screens that date a
purchase by when it arrived (Analítica's «Red de comercios», the house's month, the panel) read
its own day, and no demo purchase reads as late.

Benefit codes: `stay_benefit_code_insert` makes codes for current and future stays. For past
stays the seed inserts codes itself through `benefit_code_draw('DEM')`. A code has no status
column: its validity comes from the stay, so a past stay's code reads as expired.

## R8. Bookings in each state

`booking_guard` (0055:69-160) lets only the business (`guidesk_app`) confirm, propose, decline or
mark no-show. The seed inserts each booking as `pending` and moves it inside the same transaction:
- the business's moves under `SET LOCAL ROLE guidesk_app` with the request settings the provider
  routes set for the demo account's owner access (Q3), then `RESET ROLE`;
- the guest's cancel with `app.booking_actor = 'guest'`;
- `unconfirmed` as the system, like the booking tick;
- `came` through the purchase tie trigger (0055:322), by recording the purchase with the booking
  validation.

Upcoming bookings fall on the next two days of the current stays and past ones on yesterday, so
each reads as it should on any day. The booking log stamps each move with the seed's time.

**Purchase planning**: the `sent` and `overdue` months claim their business before the paid
months, so a paid month can't take all six; otherwise an overdue purchase lands on a paid
statement, settles, and its share pushes the next payout over ₡5,000.

## R9. Statements, earnings and the paid payout

**Statements**: the seed builds each demo business's month from its purchases with the domain's
statement-line functions (`packages/domain/src/money/statement-lines.ts`) and inserts the
statement, lines and status. One business has last month's statement `sent`, another the month
before `overdue`, the rest `paid`. A later demo run adds its purchases as lines to the same
statements and recomputes the totals (`business_statement_total` still holds).

**Earnings**, as `planHostShares` (domain/money/payouts.ts) computes them for the day the demo is
made:
- **paid**: purchases 3 and 4 months back, on paid statements, in a paid payout of a closed batch
  dated last month's payout day;
- **rolls over**: purchases on paid statements whose payable day falls in this month's payout,
  with amounts that keep the payout under ₡5,000;
- **scheduled**: purchases on paid statements payable at a later payout day;
- **waiting**: purchases on the `sent` and `overdue` statements and this month's purchases.

The seed picks each purchase's day by walking back from today with the domain's business-day
functions until the share lands in the wanted state, so the states hold on any day the demo is
made. A unit test checks them for the first, middle and last day of a month and across a year end.

**Not seeded**: `frozen` needs a pending batch, and only one may exist (money.ts:196); `undated`
needs a missing holiday year.

**Payout details**: the demo workspace gets synthetic SINPE Móvil details sealed by the vault; the
details' own security event is kept.

## R10. Out of real operations

| Path | File | Change |
|---|---|---|
| Statement close tick and email | `apps/worker/src/jobs/statement-close.ts:67-191` | `NOT b.demo`; a demo business's close is `empty` |
| Overdue moves and reminders | `apps/worker/src/jobs/collections-tick.ts:56-131` | `NOT s.demo` |
| Money email recipients | `apps/worker/src/jobs/money-emails.ts:23-40` | refuse a demo business |
| Payout plan and freeze | `apps/api/src/admin/payouts.service.ts` `plan()` | `NOT he.demo` unless the list asks for «Incluir demo»; the tiles count real hosts only |
| Batches list | `payouts.service.ts` `batches()` | `NOT demo` unless «Incluir demo» |
| Bank list | `payouts.service.ts` `batchPayouts()` and `apps/api/src/admin/bank-list.ts` | `NOT p.demo` on the payouts; `NOT w.demo` on the details |
| Payout emails | `payouts.service.ts` `requestDetails()`, `markPaid()` | never for `demo`: both read the plan or `batchPayouts()` |
| A5 list, tiles, CSV | `apps/api/src/admin/collections.service.ts:105-147, 250` | totals `NOT demo`; list `includeDemo` |
| Admin businesses, counts | `apps/api/src/admin/businesses.service.ts:80-119` | `demo` in the row; counts `NOT demo` |
| Souvenir shops | `apps/api/src/admin/souvenirs.service.ts` | `demo` in the row's shop |
| Admin zones and the pin preview | `apps/api/src/admin/admin.controller.ts`, `apps/portal/lib/admin/businesses.ts` `zoneOfPin` | `demo` in the row; the preview matches zones of the business's kind, as `zone_for_point` does (R2) |
| Booking tick | `apps/worker/src/jobs/booking-tick.ts:32-58` | `NOT b.demo` |
| Pilot report | `packages/db/src/reports/pilot.ts:55+` | already `NOT w.demo`; network metrics added later must filter `demo` |

**A purge with a booking tied to a validation.** Deleting a workspace cascades to its codes and
their bookings in one statement. The cascades set a validation's `workspace_id` and
`benefit_code_id` to null first; Postgres then rechecks the booking key of a row the transaction
already changed, before the booking's own `SET NULL` has run, and the purge fails. This hit any
workspace with a `came` booking, not only the demo (found by US3 scenario 7). The key
`code_validation_booking_id_booking_id_fk` is checked at commit instead (`DEFERRABLE INITIALLY
DEFERRED`, migration 0063); `code_validation_booking_check` still checks the booking on insert.

**Casa Demo Completa (US4).** A third house in `content.ts`, near Santa Teresa inside the demo zone, with
`checkIn` set: its door code is stored as a `lockbox_code` field and the house data sets
`access_method = 'keybox'`, a check-in note without the code, the Wi-Fi network and both field
links, so the guest's check-in and Wi-Fi cards read the same columns a host fills in. Brisa and
Loft keep feature 014's door code. «Parqueo y transporte» is made before the houses
(`allProperties` false), its items written like a house's (Spanish source, English reviewed) and
published with `publishBlockDraft`; Brisa and Prueba drop the `exclude` link
`createGuideForProperty` adds, so they inherit it, and every house's published snapshot is built
with the block and its link. Casa Demo Completa has no purchase history (the network's businesses are
near Brisa and Loft), so it is left out of the purchase and booking planners. Its last ended stay
gets a stay link besides the current and upcoming ones. The portal copies no link of a stay past
its window (`stay_not_eligible`) and the seed keeps no token (AC-SEC-003), so the ended view is
proved by the integration test, which unseals that link as the service does; on staging, step 8
opens the current link only.

## R11. The shared network is made once

The seed takes `pg_advisory_xact_lock` on a fixed key, then looks for the demo zone by its slug.
If it exists, the six businesses are found by `demo = true` and their fixed names; if not, it makes
the zone, the businesses, offers, accesses, photos and souvenirs. Two runs at once wait on the lock.

## R12. Paid evals

D1 changes none of the eval trigger paths (`packages/domain/src/guides/`,
`packages/integrations/src/llm/`, `evals/`, `restricted-values.ts`, `packages/domain/src/agent/`).
No paid eval runs.
