# API contract: Admin base (027)

All admin endpoints live under `/v1/admin`, carry `@AdminRoute()` (research R2) and validate input
with schemas in `packages/contracts/src/admin.ts`. Errors use the existing problem format.

**Common refusals (every admin endpoint):**

| Caller | Response |
|---|---|
| Signed out | `401 unauthenticated` (as every signed-in route) |
| Signed in without the staff flag | `404 not_found` |
| Staff whose session's last strong sign-in or step-up was not a passkey, or is older than 12 hours | `403 step_up_required`, `methods: ["passkey"]` |
| Staff with no passkey | `403 passkey_required` |
| A money or access write (marked **step-up** below) whose last passkey confirmation is older than 10 minutes | `403 step_up_required`, `methods: ["passkey"]` |
| Stale revision | `409 version_conflict` (the portal reloads the resource) |
| Invalid input | `422 validation_failed`, `fields` |

Every successful write records one `admin_action` in the same transaction. `POST
/v1/admin/images/:imageId/complete` is part of adding a photo: the `image.added` record written by
`POST /v1/admin/images` covers it.

**Creations a retry could repeat** (`POST` businesses, souvenirs, top-ups and demo accounts) accept
an `Idempotency-Key` header (8–100 characters of `A–Z a–z 0–9 _ . : -`). The portal keeps one key
per submission across retries: the same key and body answers the first response; the same key with
another body → `422 idempotency_conflict`; while the first is still running → `409
idempotency_conflict`.

**Lists** answer at most `ADMIN_LIST_MAX` (500) items with `truncated: true` when there are more.

## Session

- `GET /v1/admin/me` → `{ name, email, demoAllowed }` (`demoAllowed` is false on production). The admin layout calls it
  first; its refusal decides not-found or the passkey dialog.
- `GET /v1/me` (existing) gains `isStaff: boolean`.

## Zones

- `GET /v1/admin/zones` → `[{ id, slug, name }]`.

## Businesses

- `GET /v1/admin/businesses?status=all|active|warned|out` → `{ counts: { all, active, warned, out },
  items: [{ id, name, category, zone: { id, name }, status, missing: ("pin"|"offer"|"photo")[] }],
  truncated }`, ordered by name.
- `POST /v1/admin/businesses` body `BusinessInput` → `201 BusinessDetail`.
- `GET /v1/admin/businesses/:businessId` → `BusinessDetail`.
- `PUT /v1/admin/businesses/:businessId` body `BusinessInput & { revision }` → `BusinessDetail`.
- `POST /v1/admin/businesses/:businessId/status` body `{ to: "active"|"warned"|"out", reason?,
  revision }` → `BusinessDetail`. `to: "out"` also needs a passkey confirmation in the
  last 10 minutes, else `403 step_up_required`. A transition not allowed → `409
  invalid_transition`. `reason` is required for `warned` and `out` (1–300).

`BusinessInput`:

```text
name            string 1–80
category        "food" | "tours" | "souvenirs"
zoneId          uuid
contractSignedOn  date (YYYY-MM-DD, not in the future) | null
address         { districtCode, line1 (otras señas ≤ 200), postalCode } | null
                (an unknown distrito → fields["address.districtCode"]: ["unknown_district"],
                reported with the other field errors)
pin             { latitude, longitude } | null      (026 bounds)
hours           { mon…sun: { open: "HH:MM", close: "HH:MM" }[] (0–2, no overlap) }
links           { instagram, tiktok, website }      (https, hosts per data model) | null each
booking         { enabled, whatsapp (phone) | null, asksTime, asksParty }
```

`BusinessDetail` = the input fields plus `id`, `zone: { id, name }`, `addressText` (the address as
the guide prints it, or null), `status`, `statusReason`,
`statusChangedAt`, `revision`, `missing`, `photos: [{ id, position, status, url }]` (in order;
`url` only when ready), `offers: OfferVersion[]` (every version newest first, each with `validTo`
and `state`: `current`, `scheduled` or `previous`), `accesses: [{ id, email, role, status,
blocked }]` (`blocked` while the business is out), and `history: [{ action, at, staffName,
status?, reason? }]` (the last 20 admin records for the business; status changes carry the new
status and reason).
- `PUT /v1/admin/businesses/:businessId/photos` body `{ order: imageId[], revision }` (every photo
  of the business once) → `BusinessDetail`, positions 0…n-1 in that order.
- Path IDs that are not UUIDs answer the same `404 not_found` as unknown ones.

## Offers

- **Step-up.** `POST /v1/admin/businesses/:businessId/offers` body `{ guestDiscountBp, guideskCommissionBp,
  hostCommissionBp, conditionEs, conditionEn?, validFrom?: ISO time (≥ now), latestOfferId: uuid |
  null }` → `201 OfferVersion`. `latestOfferId` is the newest version the staff member saw,
  scheduled ones included; any other newest version → `409 offer_changed`, so of two saves at once
  one is refused. Times compare with the database clock after the business is locked. Bounds per data
  model §4; each refusal names the rule under its field (`fields.guestDiscountBp:
  ["discount_min"]`, `fields.commissions: ["commissions_sum_max"]`, `validFrom: ["in_past"]`…).
  Saving first deletes a scheduled version that has not started (recorded as
  `offer.version_cancelled`), then inserts the new one (`offer.version_created`).
- **Step-up.** `DELETE /v1/admin/businesses/:businessId/offers/:offerId` → `204`; only a scheduled version that has
  not started (`409 offer_started` otherwise).

`OfferVersion` = `{ id, guestDiscountBp, guideskCommissionBp, hostCommissionBp,
businessPaysBp, conditionEs, conditionEn, validFrom, validTo, state: "current"|"scheduled"|"previous" }`;
`validTo` is the next version's start, or null.

## Business accesses

- **Step-up.** `POST /v1/admin/businesses/:businessId/accesses` body `{ email, role: "owner"|"cashier" }` →
  `201 { id, email, role, status: "pending" }`; the email already has access here → `409
  access_exists`.
- **Step-up.** `PATCH /v1/admin/businesses/:businessId/accesses/:accessId` body `{ role }` → the access.
  Accesses answer `{ id, email, role, status, blocked }`.
- **Step-up.** `DELETE /v1/admin/businesses/:businessId/accesses/:accessId` → `204`.

## Images

- `POST /v1/admin/images` body `{ businessId?: uuid, contentType, size }` → `201 { imageId, upload:
  { url, fields } }` (presigned POST, type and size bound in the policy; 10 MB; JPEG, PNG, WebP,
  HEIC). A business with 6 images → `409 too_many_images`.
- `POST /v1/admin/images/:imageId/complete` → `200 { id, status: "processing", … }`; enqueues
  `network-image.process` once the request commits (one job per image). A photo already sent →
  `409 conflict`. A scan still pending after 10 minutes, or on the job's last try, rejects the photo
  with `rejectReason: "scan_timeout"`.
- `GET /v1/admin/images/:imageId` → `{ id, status, url?, rejectReason? }` (signed URL, 15 minutes).
- `PUT /v1/admin/businesses/:businessId/photos` body `{ order: uuid[], revision }` → the business
  (reorders; the first is the cover).
- `DELETE /v1/admin/images/:imageId` → `204` (removes it from the business or souvenir; its objects
  are deleted after the commit, and a job still processing it deletes what it wrote).

## Souvenirs

- `GET /v1/admin/souvenirs` → `{ items: [{ id, name, shop: { id, name, status }, points, costCrc,
  active, imageId, imageUrl?, revision }], truncated }`, ordered by shop then name.
- `GET /v1/admin/souvenirs/shops` → businesses in `souvenirs` that are not `out`.
- `POST /v1/admin/souvenirs` body `{ shopId, name, points, costCrc, active, imageId? }` → `201`.
  A shop outside the list → `422 validation_failed` (`fields.shopId: ["not_a_shop"]`); an image
  that is not a free staff upload, or that another souvenir took meanwhile (a unique index), →
  `fields.imageId: ["unavailable"]`.
- `PUT /v1/admin/souvenirs/:souvenirId` body the same plus `revision` → the souvenir. `active: true`
  while the shop is out → `409 shop_out`. An update may keep a shop that has left the list (paused);
  a replaced photo is deleted.

## Accounts

- `GET /v1/admin/accounts?q=&page=` → `{ totals: { accounts, properties }, page, pageSize: 25,
  items: [{ workspaceId, name, ownerEmail, properties, plan, replies: { used, limit }, status:
  "demo"|"at_cap"|"ok", demo }] }`. `q` is 0–100 characters, matched with `ILIKE` on the name and
  member emails (escaped).
- `GET /v1/admin/accounts/:workspaceId` → `{ workspaceId, name, ownerEmail, plan, custom: {
  properties, seats, aiReplies }, limits, replies: { used, limit }, topUps: [{ id, granted, remaining,
  addedAt, expiresAt }], demo, planNote }`.
- **Step-up.** `PUT /v1/admin/accounts/:workspaceId/plan` body `{ plan, custom: { properties, seats, aiReplies }
  (number | null each), note (1–200), expected: { plan, custom } }` → the account. `expected` is
  the plan and custom limits the staff member saw; any difference from the current ones → `409
  plan_changed`.
- **Step-up.** `POST /v1/admin/accounts/:workspaceId/top-ups` body `{ replies (1–100 000), note (1–200) }` →
  `201` the account. The quick choices +50 and +100 are portal buttons for the same call.
- **Step-up.** `PATCH /v1/admin/accounts/:workspaceId/top-ups/:topUpId` body `{ remaining (0–granted), note }` →
  the account. Only lowers what is left (`422`, `fields.remaining: ["not_lower"]` otherwise); a top-up
  of another account → `404`.
- **Step-up.** `POST /v1/admin/accounts/demo` body `{ email }` → `201 { workspaceId, workspaceName, guides: [{
  name, url }] }`. Production → `403 demo_not_allowed`; unknown email → `404 unknown_account`;
  unverified → `422 unverified_account`.

## Settings

- `GET /v1/admin/settings` → `{ aiHelpMonthlyCap }`.
- **Step-up.** `PUT /v1/admin/settings` body `{ aiHelpMonthlyCap (1–1 000) }` → the settings.

## Host-side change: the AI-help cap

- `POST /v1/workspaces/:ws/properties/:propertyId/guide/interview` (start) and
  `POST /v1/workspaces/:ws/properties/:propertyId/guide/sections/:sectionId/redraft`: at the cap →
  `429 ai_help_limit_reached`, `details: { cap, renewsAt }`, `Retry-After`, and no job enqueued.
- A redraft of a block already waiting for its redraft → `409 already_queued`, checked before the
  AI-help action or the daily count is taken.

## Founder commands (packages/db)

- `staff:grant -- --email <address>` and `staff:revoke -- --email <address>`: exit 0 and print the account's name; exit 4 for an unknown email; each writes
  `staff.granted` / `staff.revoked`. Available through `scripts/aws-task.sh <stage> staff …`.
- Removed: `plan:set`, `plan:show`, `plan:topup`, `plan:topups`, `plan:topup-correct`, `demo:seed`.
