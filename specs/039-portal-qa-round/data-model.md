# Data model: 039

## Purchase (changed)

| Field | Before | After |
|---|---|---|
| `invoice_photo_id` | NOT NULL, references `invoice_photo` | nullable, same reference |

`purchase_guard` (redefined in `0070_receipt_photo_optional`): a null photo passes; a given photo must
still belong to the purchase's validation and not be rejected, on insert and on correction. The
location stays required.

## The demo's marks (removed in `0071_no_demo`)

- Columns `demo` on `workspace`, `zone`, `business`, `benefit_code`, `code_validation`, `purchase`,
  `booking`, `business_statement`, `host_earning`, `payout`, `payout_batch`.
- Triggers `*_demo_fixed` (10), `*_demo_mark` (4), `code_validation_same_kind`; functions
  `demo_mark_fixed`, `demo_mark_from_business`, `demo_mark_from_workspace`,
  `demo_mark_from_purchase`, `code_validation_same_kind`, `zone_for_point(…, boolean)`.
- Check `business_demo_no_whatsapp`; `business_booking_enabled` needs a number again.
- Redefined without a kind: `zone_for_point(lat, lng)`, `located_zone()`, `zone_circle_changed()`,
  `provider_code_lookup(code)`.

## Who owns the seed's rows

| Role | Rows |
|---|---|
| Host email (created verified, without a password, when missing) | `membership` owner of the seeded workspace; the guides' versions, the answers, the extras' replies |
| Business email (created the same way when missing) | active owner `business_access` of one business; its validations, purchases, redemptions, bookings |
| Removed «Caja anterior» access per other business (`success+excaja@simulator.amazonses.com`) | those businesses' validations, purchases, redemptions, bookings |
| Each other business's Dueño (`success+<label>@simulator.amazonses.com`: `marisqueria`, `guayabo`, `loma`, `garzas`, `nuboso`), who accepted the invitation: a verified account with no password or workspace, and an active owner access | the business's money emails and staff's questions (research R6, R16); Volcán Aventura's Dueño (`volcan`) and Marisquería Brisa's Caja (`marisqueria-caja`) stay pending, with no account |
| The master administrator (`user.is_master`) | zones, offers, reviews, statement actions, the paid payout, admin actions |

## «Usuarios» (added in `0072_staff_users`)

### `user` (changed)

| Field | Rule |
|---|---|
| `is_master boolean NOT NULL DEFAULT false` | at most one true (`user_one_master`, partial unique); true only with `is_staff` (`user_master_is_staff`); no grant to the request role; the auth library neither returns nor accepts it |

### `staff_invitation` (new)

| Field | Rule |
|---|---|
| `id` | uuid |
| `email` | lower case, 3 to 254 characters, with an «@»; one `pending` row per email (`staff_invitation_one_pending`) |
| `status` | `pending` → `accepted` or `removed` |
| `created_by` | the master who invited; the actor of the acceptance |
| `created_at` | valid for 7 days (`STAFF_INVITATION_DAYS`) |
| `accepted_at`, `accepted_user_id`, `removed_at` | set by the transitions |

Owner-only: row security forced, one policy for the owner connection, every right revoked from the
request role.

### `session_assurance` (changed)

| Field | Rule |
|---|---|
| `staff_change_at` | the `strong_auth_at` the last «Usuarios» change used; a change needs `strong_auth_at` newer than it |

### Events

- Security events: `staff.invited`, `staff.invitation_removed`, `staff.master_set` (with
  `previousUserId`), and the existing `staff.granted` and `staff.revoked`.
- Admin log: `staff.invited`, `staff.invitation_removed`, `staff.added`, `staff.removed`; targets
  `user` and `staff_invitation`. Ids and status only.

## Reply packs (no schema change)

A simulated purchase writes one `ai_top_up` row (replies = packs × 100, 12 months) with a note that
names the packs, and the security event `billing.reply_pack_bought`.

## Admin log for business accesses (no schema change)

`access.added`, `access.role_changed` and `access.removed` keep the access id and role in their
details, never the email.

## The public example stay (pending design D5)

`stay.public_example`, at most one per stage, set only by the seed. Its migration number and rules
follow the auditor's review.

Its workspace's AI replies are capped at 200 a month (FR-090). The cap is read from the stay flag,
with no column of its own: `workspaceLimitInputs` gains `publicExample`, true when the workspace
holds the example stay, and `replyLimit` never returns more than the ceiling for it. Each reply
there adds to `chat_usage_daily.replies` before its model call; the cost is added after.
