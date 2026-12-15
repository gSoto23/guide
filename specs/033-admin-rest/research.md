# Research: Admin, the rest (033)

## R1. Scope: 033a now, staff corrections in 033b

**Decision**: This spec builds A1, the A4 audit and «Levantar pausa». Staff corrections of
purchases after the 30-minute window and staff reversals of redemptions, which specs 029 and 031
also deferred to 033, become 033b (recommended to the founder on 2026-12-15, pending).

**Rationale**: The audit only reads money and writes review states. Corrections change a purchase's
amount after its statement may have closed, which moves points, host earnings and the next
statement's adjustment lines (031's adjustment rule). That is a money write with its own audit,
like 032a/b. The review records built here are what a correction will start from.

**Alternatives considered**: One PR with both (a very large diff on money paths); corrections
inside the invoice panel (mixes reading evidence with changing money).

## R2. Heavy-use warnings: a trigger on purchase insert

**Decision**: A new `AFTER INSERT` trigger `purchase_heavy_use` on `purchase`, `SECURITY DEFINER`
like `purchase_points`, that:

1. returns when the purchase has no code;
2. locks the code's row (`FOR NO KEY UPDATE`), so two purchases of one code at the same moment
   count each other (foreign-key checks take `KEY SHARE` and are not blocked);
3. counts the code's live purchases on the purchase's day, in Costa Rica time, and writes
   `heavy_day` when the count passes 5;
4. counts the code's live purchases and writes `heavy_validity` when it passes 15 (every purchase
   of a code falls in its validity: the guard refuses others);
5. looks for another live purchase of the code at the same business within 10 minutes of device
   time, either side (queued purchases arrive out of order), and writes `heavy_same_business`.

Each write is `ON CONFLICT DO NOTHING` on a new `dedupe_key` (`heavy_day:<code>:<day>`,
`heavy_validity:<code>`, `heavy_same_business:<code>:<business>:<day>`), so each pattern raises one
warning. The day uses `America/Costa_Rica`: businesses have no zone column (their zone comes from
the country, and every business is in Costa Rica), and the domain constant
`DEFAULT_BUSINESS_TIME_ZONE` names the same zone.

**Rationale**: Purchases arrive through the panel, the offline queue and the demo command; a
trigger sees all of them in the purchase's own transaction, as `device_time_odd` already does. The
lookups use `purchase_code_idx`; a code has tens of purchases at most, so the till is not slowed
(SC-004). Warnings never change the purchase, the code or its points (FR-013).

**Alternatives considered**: A worker job every few minutes (late warnings, a second scan of all
purchases); an API service (misses the demo command and any future writer); counting `>= 6` without
the lock (two simultaneous purchases could both count 5).

## R3. Invoice review: its own table

**Decision**: A new table `purchase_review`, one row per reviewed purchase. No row means «Por
revisar». A row is `correct` or `clarification` (with the question). Staff insert a row; the only
update allowed is `clarification` → `correct`.

**Rationale**: Columns on `purchase` would need `purchase_guard` to tell a review apart from a
correction: today any update by the application role after 30 minutes raises `correction_closed`,
and widening the update grant on a money table is the wrong direction. A separate table keeps the
purchase's rules as they are and gives the review its own grants.

**Alternatives considered**: Review columns on `purchase` with a guard exception; a status on
`invoice_photo` (photo processing states are a different lifecycle).

## R4. Closing a review in the database

**Decision**: Column grants plus row policies:

- `audit_warning`: `GRANT UPDATE (status, reviewed_by, reviewed_at, note)`, policy
  `USING (app_is_staff() AND status = 'open') WITH CHECK (app_is_staff() AND status = 'reviewed')`,
  and a check that a reviewed warning has its time and note, and an open one has neither.
- `missing_purchase_report`: new `reviewed_by`, `reviewed_at`, `review_note`, the same grant and
  policy pattern (`pending` → `reviewed`), and the same shape check.
- `purchase_review`: `GRANT SELECT, INSERT, UPDATE (status, reviewed_by, reviewed_at)`, insert for
  staff, update only from `clarification` to `correct`.

A second reviewer's update finds no open row (0 rows): the API reads the current row and answers
`409 already_reviewed` with who and when. An insert into `purchase_review` that hits the primary key
does the same.

**Rationale**: The database refuses a non-staff write and a reopen even if the API had a bug
(AC-SEC-001), with no trigger to maintain.

## R5. «En el comercio»

**Decision**: Computed at read time with the existing `geo_distance_m` SQL function (the same
haversine as `distanceMeters`): `max(0, distance − accuracy_m)`. At most 150 m (`AT_BUSINESS_RADIUS_M`)
reads «En el comercio»; more reads «Lejos del comercio (N m)», rounded to 10 m. A business without a
pin reads «El comercio no tiene ubicación»; a purged location reads «Ubicación borrada». Responses
carry the verdict and the rounded distance, never coordinates (AC-SEC-003).

**Rationale**: A phone indoors often reports 20 to 65 m of accuracy; subtracting it avoids flagging
honest purchases, and 150 m covers a business's lot and street front.

## R6. «Llegó tarde» and the odd device time

**Decision**: `late = received_at − device_time > 2 hours` (`LATE_ARRIVAL_MINUTES = 120`), computed
at read. An odd device time is the existing `device_time_odd` warning on the purchase. Both are
flags for the invoice list's order; neither rejects anything (Q11).

## R7. A1's numbers

**Decision**: One service, `SummaryService`, with plain SQL:

- the month is a Costa Rica calendar month; a purchase belongs to the month of its device time, as
  the provider panel and the statements count it;
- tiles and bars sum live purchases (`cancelled_at IS NULL`) and their stored `guidesk_commission_crc`
  and `host_commission_crc`;
- «Comercios en la red»: `active` businesses out of those not `out`, today;
- «Pendientes»: `business_statement` rows `overdue` (count, total), open warnings, purchases without
  a review row or in `clarification` (and how many flagged), pending reports, and R8's businesses;
- demo rows are left out unless `includeDemo=true`, through each table's `demo` mark;
- a new partial index `purchase_device_idx` on `purchase (device_time) WHERE cancelled_at IS NULL`
  serves the month sums and «Todas las compras».

## R8. «Comercios que no registran»

**Decision**: For the current month (Costa Rica), per business:

- validations with result `valid` or `booking`, made more than 24 hours ago (the purchase window has
  closed), with no live purchase and no redemption on them;
- bookings `confirmed` or `no_show`, already over, with no purchase (the A2 count, spec 030 R4).

A business is listed with 3 or more such validations or 1 or more such bookings
(`NOT_REGISTERING_VALIDATIONS = 3`). A4's warnings tab shows the line per business; A1 shows the count.

## R9. «Pedir aclaración» email

**Decision**: A new template `network.purchase_clarification` in `packages/emails/src/network/`, in
Spanish and English, with the business's name, the purchase's date and time, the amount, the masked
code, staff's question and the contact address (`PLAN_CONTACT_EMAIL`, the one the provider panel
shows; the line is left out when it is not configured). Recipients are the business's active owner
accesses, found by the `businessOwners` query that the worker uses today, moved to `@guidesk/db` so
the API and the worker share one query. The API writes the review and the admin log in the request's
transaction, then queues one email per owner through `OutboxService` (pg-boss retries delivery 5
times). With no owner (a demo business, or none active) the API answers `409 no_recipients` and
writes nothing.

**Rationale**: Staff never type an address (AC-SEC-004). Delivery status is the outbox's job, as for
every other email; the spec's «el correo no salió» state is dropped (see the spec's edge cases).

## R10. The admin frame with seven destinations

**Decision**: `ADMIN_DESTINATIONS` lists the seven in the plan's order, each with `inBar`. The
sidebar lists all; the phone bar shows Resumen, Comercios and Compras plus «Más», a popover
(`admin-more-menu`) with Souvenirs, Cobros, Pagos a hosts and Cuentas, using the host shell's
`MoreButton` pattern with an `area` prop. `.admin-bottom-bar > ul` goes to 4 columns.

## R11. Lists and paging

**Decision**: Page and offset, 50 per page, fetching one more row to know if there is a next page
(the accounts list pattern). Tab counts come with every list response, so a tab shows all counts in
one request.

## R12. Codes in lists and filters

**Decision**: A new `maskBenefitCode` in `@guidesk/domain` (`LF-••••-7KQ2`: prefix and last four).
Links from a warning or a report filter by `codeId` (the code's id), so codes never appear in URLs.
The «Todas las compras» code filter posts the typed code to `POST v1/admin/codes/lookup` and gets the
code's id back; only that response and the filtered rows show the code in full (FR-032).

## R13. The invoice photo

**Decision**: The detail response carries a signed link from the existing media adapter
(`MEDIA_URL_TTL_SECONDS`, minutes), as the provider panel's invoice link does. A photo that is not
`ready` gives `photo: null` and the page reads «La foto no está disponible». The panel opens the
photo at full size in a dialog that scrolls.

## R14. «Levantar pausa»

**Decision**: `POST v1/admin/businesses/:businessId/pause/lift` with `@AdminStepUp()`. It checks
`auth_lockout` for `provider:business:<id>` with `locked_until = 'infinity'`, deletes it through
`LockoutService.reset`, and logs `business.pause_lifted`. Not paused → `409 not_paused`. The warning
list marks a `business_paused` warning `paused: true` while the lock exists, so the button shows only
then. The SQL runbook in `docs/operations/provider-panel.md` §2 is replaced by the button.
