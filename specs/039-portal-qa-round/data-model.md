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
| Host email | `membership` owner of the seeded workspace; the guides' versions, the answers, the extras' replies |
| Business email | active owner `business_access` of one business; its validations, purchases, redemptions, bookings |
| Removed «Caja anterior» access per other business (`…@seed.invalid`) | those businesses' validations, purchases, redemptions, bookings |
| Staff email (already staff) | zones, offers, reviews, statement actions, the paid payout, admin actions |

## Reset

| Kept by default | Emptied |
|---|---|
| `user` (with `is_staff`), `account`, `passkey`, `two_factor`, the migrations' record | every other table of the public schema, `session` and `verification` included |

With `--accounts`, only the migrations' record is kept.
