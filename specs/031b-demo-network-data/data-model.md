# Data Model: Demo network data and a complete test house (031b, D1)

One migration, `0063_demo_mark.sql`. It adds columns, replaces functions and one check. It drops
no data.

## New columns

`demo boolean NOT NULL DEFAULT false` on:

| Table | Set by | Read by |
|---|---|---|
| `zone` | the seed | `zone_for_point`, `zone_circle_changed`, admin zone list (label) |
| `business` | the seed | guest list, validations, bookings, admin lists, statement close, money emails |
| `benefit_code` | `benefit_code_ensure` from `workspace.demo`; the seed for past stays | validations |
| `code_validation` | its guard, from `business.demo` | `purchase_guard` |
| `purchase` | `purchase_guard`, from the validation | `purchase_host_earning`, A5 |
| `booking` | `booking_guard` on insert, from `business.demo` | booking tick |
| `business_statement` | a `BEFORE INSERT` trigger, from `business.demo` | statement close, collections tick, A5 |
| `host_earning` | `purchase_host_earning`, from `purchase.demo` | payout plan, freeze |
| `payout_batch` | the seed (`true`); the payout export (`false`) | A6 batches list |
| `payout` | the seed (`true`); the payout export (`false`) | bank list, payout emails |

Every mark is copied at insert and never updated: an `UPDATE` that changes `demo` raises
`demo_mark_fixed`. It stays after the workspace is purged.

## Changed functions and checks

- `zone_for_point(lat, lng)` → `zone_for_point(lat, lng, demo)`: only zones with `z.demo = demo`.
- `located_zone()`: passes `NEW.demo` for a business, and the workspace's `demo` for a property.
- `zone_circle_changed()`: re-zones only properties and businesses of the zone's kind.
- `business_booking_enabled`: `NOT booking_enabled OR demo OR booking_whatsapp IS NOT NULL`.
- A new check `business_demo_no_whatsapp`: `NOT demo OR booking_whatsapp IS NULL`.

## Demo content (synthetic, in `apps/api/src/demo/`)

| Content | Rows |
|---|---|
| Zone | «Zona Demo», slug `demo`, prefix `DEM`, centred between the demo houses |
| Businesses | 6: «Soda La Ceiba» and «Marisquería Brisa» (food), «Bosque Nuboso Tours» and «Volcán y Río Aventura» (tours), «Artesanía El Guayabo» and «Café y Cacao La Loma» (souvenirs); fictional names, `.example.com` emails, no WhatsApp number |
| Offers | one current offer each, with the standard commission rates |
| Photos | 3 per business (`network_image` positions 0–2), 1 per souvenir |
| Souvenirs | 6, three per shop, with point costs |
| Business access | the account the demo is made for, `owner`, `active`, on all six (Q3) |
| Casa Demo Completa | a third house: pin, cover, Wi-Fi, keybox code, guide in es and en, the shared block «Parqueo y transporte» also linked to Casa Brisa, a current and an ended stay, questions answered and not |
| Guide photos | 3 house covers, 9 block covers, 6 image items, 3 extras |
| History, per demo workspace | codes for every stay; about 24 purchases over four months with drawn invoice photos; 8 bookings, one per state; statements (paid, sent, overdue); earnings paid, rolling over, scheduled, waiting; one closed batch with one paid payout; synthetic SINPE Móvil payout details |

## Unchanged

No table is dropped and no column removed. Existing rows get `demo = false`; demo workspaces made
before this migration keep no network rows.
