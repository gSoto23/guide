# Research: Provider panel

Decisions for spec 029, with what was considered. File and function names refer to `main` at
`23d3975`.

## R1. Business accesses are a second kind of tenant in the RLS context

- **Decision:** provider endpoints live under `/v1/provider/businesses/:businessId/…`. The global
  RLS interceptor, which already takes `workspaceId` from route params, also takes `businessId` and
  sets three settings in the request transaction: `app.business_id`, `app.business_access_id` and
  `app.business_role`. They come from a new `SECURITY DEFINER` function
  `app_business_access(p_business_id)`, which finds the current user's **active or pending**,
  not-removed `business_access` row by the user's email (lowercased, the email is verified at sign-up)
  and returns its id and role, or nothing. Policies on the new tables compare `business_id` with
  `app_current_business_id()` **and** call `app_business_role()` (also `SECURITY DEFINER`), so a
  forged setting without a matching access reads nothing, as `app_membership_role()` does for
  workspaces (0005).
- **Writes** additionally need the business to be in the network (`active` or `warned`): the
  policies' `WITH CHECK` call `app_business_writable(business_id)`. Reads stay open to the business's
  accesses when it is out, so the Dueño keeps past months (US1 scenario 5).
- **Why:** mirrors the workspace pattern (route param, interceptor, policy functions), keeps one
  transaction per request, and keeps `lint:rls` meaningful.
- **Alternatives:** system-handle reads scoped in code (028's guest pattern): rejected for the
  panel's own data, because RLS is the second line of defence that SEC-28 asks for; it stays only for
  the narrow cross-tenant code lookup (R3). A separate login realm for businesses: rejected; the
  portal's sign-in already covers email codes and Google (SEC-05).

## R2. Sign-in, sign-up and activation

- **Decision:**
  - Sign-up stays open, but `AuthEventsService.onUserCreated` skips creating a workspace when the
    new user's email matches a pending or active business access, as it already does for a pending
    invitation. A business access therefore never gets an empty host workspace.
  - `GET /v1/provider/me` lists the caller's accesses (business, role, status, business status) and,
    in the same transaction, turns pending accesses active (`activated_at`) and stamps
    `last_seen_at` at most once per hour. The activation is recorded as an auth event
    (`business_access.activated`, SEC-16).
  - Portal: `/{locale}/provider/sign-in` reuses `SignInForm` and `VerifyCodeForm` with the provider
    copy and no passkey button (founder decision of 2026-12-09); `returnTo` keeps
    `/{locale}/provider/validate/{code}`. `start-redirect.tsx` sends a signed-in user with no
    workspace and at least one access to `/{locale}/provider`; the host account menu shows «Panel de
    comercio» when the person also has accesses.
  - The welcome shows once per access: `business_access.welcomed_at` is set when «Empezar a
    validar» is tapped.
- **Why:** the portal already has passwordless sign-in, CSRF, cookies and lockouts; only routing
  and the workspace side effect need to change.
- **Alternatives:** an invitation token mailed to each access (027 creates no tokens and the spec
  only needs the email match); refusing sign-up for unknown emails on the provider page (would leak
  which emails are accesses, against FR-002).

## R3. Validation reads one code across tenants through one query

- **Decision:** `ProviderCodesService.lookup(code)` runs one query on the system handle (028's
  pattern for the guest) that returns only: the code id, its workspace, `revoked_at`,
  `extended_until`, the stay's check-in and checkout, the property's time zone and country, the
  zone's name (or null), and the points balance. Validity comes from the shared
  `benefitCodeValidity` (028). *Amended 2026-12-27: validity reads only the checkout, the time zone
  and the revocation (028 FR-003 as amended), so `not_yet_valid` is no longer produced.* The result
  adds `other_country` when the house's country differs from the business's. The validation row is
  then written in the request transaction under the business's RLS. Nothing else from the stay,
  property or guest leaves the service, and the API response is built from an explicit list of
  fields (AC-SEC-011).
- **Typed input:** `parseBenefitCode` accepts the whole code; 8 symbols alone get the business's
  zone prefix, or the business's country prefix outside zones. Unknown input is stored capped at 32
  characters and only for `unknown` results.
- **Reload:** the result page puts the validation id in its URL (`?v=`) after the first call, so a
  reload reads `GET …/validations/:id` instead of creating another validation.

## R4. Limits, locks and pauses

- **Decision:**
  - 30 validations per access per 10 minutes: `RateLimitService.consume("provider:validate:{access}")`.
  - Locks reuse `LockoutService` and its `auth_lockout` table, generalised with a policy argument
    (failures, window, lock length; the auth policy stays the default):
    - access: 5 unknown codes in 15 minutes lock 15 minutes (`provider-access:{id}`; as built
    `provider:access:{id}`);
    - business: 20 unknown codes in 24 hours pause 24 hours (`provider-business:{id}`; as built
    `provider:business:{id}`).
  - A second business pause within 7 days sets the lock to "until staff lift it" (the far-future
    `locked_until`), found through the `audit_warning` rows of that business; staff lift it in spec
    033 (until then, by the runbook's SQL).
  - Every lock and pause writes an `audit_warning` (`access_locked`, `business_paused`).
  - Purchase and redemption writes: 60 per access per 10 minutes.
- **Why:** both limits already exist and are tested; a fixed window is acceptable for the starting
  values in SEC-22.

## R5. Purchases, idempotency and the offline queue's key

- **Decision:** `purchase.validation_id` is unique among live purchases (a partial unique index
  `WHERE cancelled_at IS NULL`). The client generates a `send_id` (UUID) when the
  cashier taps «Registrar compra», keeps it with the queued purchase, and sends it every time.
  - Same validation, same `send_id`: return the stored purchase (200).
  - Same validation, another `send_id`: `409 already_registered` (the queue row shows «Ya se registró
    desde otro teléfono»).
  - The insert uses `ON CONFLICT (validation_id) WHERE cancelled_at IS NULL DO NOTHING` and then
    reads the live row, so concurrent sends never raise.
- **Checks on insert** (API and `WITH CHECK`/trigger): the validation belongs to the business, is
  `valid`, has an offer, and is less than 24 hours older than the purchase's device time; the photo
  belongs to the same validation; the device time is not more than 5 minutes in the future of the
  arrival (a later one is clamped and flagged).
- **Purges:** links to the code and the workspace are `ON DELETE SET NULL` and the rows copy the
  code's text, because the property and workspace purges delete codes with their stays; a business's
  records outlive a host's account (data-model.md).
- **Snapshot:** the validation stores the offer that was current when it was made; the purchase
  copies its three rates. `guidesk_commission_crc` and `host_commission_crc` are generated columns:
  `(total_crc * rate_bp + 5000) / 10000` (integer division, totals are positive), so a line can
  never disagree with its snapshot (ADR-0012). *As built: multiplied in bigint and cast back, since
  ₡5 000 000 at 5 000 bp is 2.5 × 10¹⁰, past `integer`; the result always fits (review B1).*

## R6. Points move only through triggers

- **Decision:** `points_entry` gains `purchase_id` and `redemption_id` (foreign keys, exactly one
  set, matching the source) in place of the unused `source_id`, and a third source, `correction`
  (any sign except zero). Triggers on `purchase` (`SECURITY DEFINER`) write the ledger:
  - insert: `+floor(total / 1000)` when positive;
  - total change: the difference; cancellation: minus what the purchase still holds;
  - a negative correction larger than the balance takes only the balance and writes an
    `audit_warning` (`points_shortfall`) with the missing points.
- A `redemption` insert trigger writes `-points`; the 028 balance trigger already locks the code row
  and refuses a negative balance, so two redemptions at once serialise and the second fails with
  `points_balance_negative` (mapped to `409 not_enough_points`).
- **Why:** every write path, including future staff corrections (033), keeps the ledger right.

## R7. Corrections and cancellations

- **Decision:** `PATCH …/purchases/:id` (total and/or photo) and `POST …/purchases/:id/cancel`,
  allowed while `now() < received_at + 30 minutes`, to the registering access or a Dueño of the
  business. The check is in the API and in a `BEFORE UPDATE` trigger that also refuses any change to
  the snapshot, location, times, validation or code. `corrected_at` and `cancelled_at` record when.
  A cancelled purchase keeps its row for the audit; its validation shows again in «Validados sin
  registrar» and can be registered again within its 24 hours, because the unique key covers live
  purchases only (R5).

## R8. Invoice photos

- **Decision:** a new table `invoice_photo` bound to one validation. `POST …/invoice-photos`
  `{validationId, contentType: image/jpeg|image/webp, size ≤ 1 MB}` creates the row (`uploading`)
  and a presigned POST to the uploads bucket at `uploads/{businessId}/{photoId}` with a 10-minute
  expiry, the exact type and `content-length-range` (the 027 network-image path,
  `UploadsService.createNetworkUpload`, generalised as `createKeyedUpload(key, file)`). The
  purchase checks that the file arrived, and after commit marks the photo `processing` and sends
  `invoice-photo.process`: `awaitScan`, then the file processor's existing `media_image` purpose
  (real type checked, rotated, re-encoded to WebP, metadata stripped; shared with 027 through
  `apps/worker/src/jobs/clean-image.ts`) into the media bucket under `media/{businessId}/{photoId}/`.
  The 1 600 px variant is the invoice (`object_key`); the 640 px one stays under the same prefix
  and goes with it when the photo is purged.
  *As built: no new sandbox purpose; `media_image` already does what the invoice needs.*
  Reads: `GET …/purchases/:id/invoice` answers 302 to `MediaStoragePort.signedUrl` (15 minutes) with
  `Cache-Control: no-store`, for the business's accesses; staff get the same through RLS in 033.
- **Orphans:** photos never attached to a purchase are deleted by the retention job after 24 hours,
  with their upload.
- **Retention (security.md):** photos 24 months after the purchase; locations 12 months, after
  which `latitude`, `longitude` and `accuracy_m` are set to null by the retention job.
  *As built (T058): an orphan is a photo no purchase points to, which also covers a photo replaced
  by a correction; the 24-month rule skips a purchase an open audit warning names, deletes the
  upload and the media prefix, and keeps the row as `purged` (migration 0053) because the purchase
  points to it.*

## R9. The offline queue in the browser

- **Decision:** a small hand-written IndexedDB wrapper (no dependency) in
  `apps/portal/lib/provider/queue.ts`: one database per origin, store `purchases` keyed by
  `validationId`, with the business id in each record. Each record: validation, code, total,
  photo `Blob`, device time, location, `sendId`, `businessId`, state (`waiting`, `refused`).
  - Limits: 20 records or 10 MB (sum of photo sizes plus 1 KB per record).
  - Sender: on load, on `online`, and every 30 s while any record waits; one at a time, oldest first;
    each send uploads the photo (a new presigned POST each time) and then posts the purchase.
  - Photo: `createImageBitmap` + canvas, long edge 1 600 px, JPEG quality stepping down from 0.82
    until ≤ 500 KB; the original file never leaves the phone.
  - Location: `navigator.geolocation.getCurrentPosition` with `enableHighAccuracy`, 15 s timeout,
    `maximumAge` 60 s, taken when the cashier taps «Registrar compra»; denial, unavailability and
    timeout block the button and show the iOS and Android help.
  - No answer, a 5xx, `401` (signed out) or `429` keeps the record and stops the round; any
    other 4xx, `409 already_registered` included, marks it `refused` with the server's reason.
  - As built: the queue lives in a context in the provider shell, so the banner and the sender
    run on every tab; «Salir» warns while purchases wait and clears the queue, so no photo or
    amount stays on a shared phone.
  - As built: the links into «Registrar compra» are plain links (a full page load), because the
    Permissions-Policy belongs to the document and a client-side move would keep the previous
    page's `geolocation=()`.
- **Why:** ADR-0013; iOS Safari has no Background Sync, so the panel sends while open.

## R10. Redemptions

- **Decision:** `GET …/souvenirs?validationId=` returns the shop's active souvenirs (photo URL, name,
  points) and the code's balance; `POST …/redemptions {validationId, souvenirIds[] (1–20, distinct)}`
  inserts `redemption` and `redemption_item` rows (name, points and cost copied) in one transaction;
  a redemption needs a valid validation of the same business less than 24 hours old and is unique
  per validation, like a purchase. No business-side undo (FR-032).

## R11. Statement figures are computed from the rows

- **Decision:** `GET …/statement?month=YYYY-MM` aggregates live purchases by the month of their
  device time and redemptions by their time, in the business's time zone (the first zone of its
  country from `zonesForCountry`, `America/Costa_Rica` by default), returning lines and totals;
  totals are sums of the stored line amounts. Past months need the Dueño role (API and the route
  guard); `GET …/statement/months` lists months with activity for the Dueño. Spec 031 will add
  `business_statement` rows and invoices; until then the response marks figures as computed.

## R12. The panel in the portal

- **Decision:** route group `app/[locale]/(provider)/provider/*` with `ProviderGate` (calls
  `/v1/provider/me`, redirects 401 to the provider sign-in with `returnTo`) and `ProviderShell`
  (top bar with name and category · zone and the business switcher, bottom tab bar under 1024 px,
  15rem rail above). The chosen business is kept in `localStorage` (`guidesk.provider.business`) and
  in the API path, never in a cookie the API trusts.
  - `/v/{code}` (no locale, the QR's address) is a redirect in `proxy.ts` to
    `/{locale}/provider/validate/{code}`, the locale from the `NEXT_LOCALE` cookie or
    `Accept-Language`.
  - Permissions-Policy: `geolocation=(self)` only on `/:locale/provider/validate/:code/purchase`
    (`PICKER_ROUTES`-style list `LOCATION_ROUTES`); camera stays `()` because the photo uses
    `<input type="file" accept="image/*" capture="environment">`, which opens the phone's own camera
    app without a page permission.
  - The home-screen shortcut is a `manifest` with `display: "browser"` and `start_url`
    `/{locale}/provider`, so it opens in the browser (Q13), with no service worker.
- **Budgets:** every provider route is added to `bundle-budget.json` under the 175 KB budget; the
  queue and photo code load only on the purchase and Compras routes.

## R13. Admin and guest changes

- **Decision:**
  - A2 (027): the accesses list shows `Pendiente` / `Activa` / with `last_seen_at`; «Quitar» sets
    `status = 'removed'` and `removed_at` (the row stays: purchases and validations reference it).
    Adding an email that was removed reopens that row as pending. Each change stays in
    `admin_action`.
  - Guest «Mis puntos» (028): `BenefitsReadService.me()` fills `businessName` (purchase's business or
    redemption's shop) and `amountCrc` (purchase total) through the new foreign keys; corrections
    show as «Corrección».

## R14. Audit warnings

- **Decision:** a table `audit_warning (rule, business_id, benefit_code_id, business_access_id,
  purchase_id, detail jsonb, status open|reviewed, reviewed_by, reviewed_at, note, created_at)`,
  written only by the system (functions and the system handle), read by staff (policy) and never by
  businesses. Rules written in this spec: `access_locked`, `business_paused`, `points_shortfall`,
  `device_time_odd` (device time before its validation, or more than 5 minutes after arrival). «Llegó
  tarde» (arrival more than 2 hours after the device time) is computed by A4 from the two times.

## R15. No paid evals, no new dependencies

- No prompt, agent, model or eval input changes, so the eval jobs run on the fake model; cost USD 0.
- No new npm package: IndexedDB, canvas downscaling, geolocation and the manifest are browser
  features; the API reuses Better Auth, the storage ports, pg-boss and the sandbox.

## R16. Time zone and money units

- Amounts are integers in colones (`_crc`), rates in basis points; the UI formats with the 026
  colón formatter. A business's local day and month use the first time zone of its country
  (`zonesForCountry`), Costa Rica's by default; a business in another country gets its own zone
  without code changes.
