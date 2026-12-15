# Provider panel operations runbook

**Status:** 2026-12-15, specs 029, 030, 033 and 033b. What staff do for the provider panel. The
rules behind it are in
[security.md SEC-22, SEC-30 and SEC-31](../architecture/security.md),
[spec 029 research R4](../../specs/029-provider-panel/research.md#r4-limits-locks-and-pauses),
[spec 030 research D7 and D10](../../specs/030-whatsapp-bookings/research.md) and
[spec 033b](../../specs/033b-staff-corrections/spec.md).

> **This repository is public.** Never write account IDs, connection strings, secret values, real
> business names or personal email addresses in it, nor paste query results that contain them.

## 1. Access locks and business pauses

Unknown codes lock and pause automatically, and each lock writes an `audit_warning`:

| Lock | Key in `auth_lockout` | Ends |
|---|---|---|
| Access lock: 5 unknown codes in 15 minutes | `provider:access:{accessId}` | after 15 minutes |
| Business pause: 20 unknown codes in 24 hours | `provider:business:{businessId}` | after 24 hours |
| Second business pause within 7 days | `provider:business:{businessId}`, `locked_until = 'infinity'` | when staff lift it |

Only the last one needs staff: «Levantar pausa» in the admin portal (spec 033).

## 2. Lifting a business pause: «Levantar pausa»

1. In the admin portal, open «Compras y auditoría» › «Avisos». The business's «Comercio en pausa»
   card says «En pausa» while the pause waits for staff.
2. Read why it was paused: «Ver compras ›» lists its purchases, and the card shows the code, if
   any, and when.
3. Press «Levantar pausa» and confirm with your passkey. The pause ends at once and the admin log
   records `business.pause_lifted`. A pause that already ended answers «El comercio ya no está en
   pausa.».
4. The warning stays open: press «Marcar revisado» and write what you checked (up to 500
   characters). The note, who and when stay on the card under «Revisados» and in the admin log
   (`warning.reviewed`).

An access lock ends by itself after 15 minutes and has no button.

The next validation from that business works at once. Twenty more unknown codes in 24 hours pause
it again, and that pause waits for staff, since the earlier one is less than 7 days old.

## 3. Booking rate limits (spec 030)

The booking limits are fixed windows in `rate_limit_bucket`, one row per key and window. They are
starting values (`BOOKING_RATE_LIMITS` in `packages/domain/src/bookings/limits.ts`); past one the
API answers `429 rate_limited` with `Retry-After`, and the window ends by itself.

| Limit | Key in `rate_limit_bucket` | Window |
|---|---|---|
| Creating bookings: 10 per stay | `booking-create:stay:{stayId}` | 1 hour |
| Creating bookings: 30 per network address | `booking-create:ip:{hashed address}` | 1 hour |
| Opening booking links: 30 per signed-in user | `booking-link:user:{userId}` | 10 minutes |
| Opening booking links: 60 per network address | `booking-link:ip:{hashed address}` | 10 minutes |
| Panel answers (confirm, propose, decline, «Vinieron: registrar», «No llegaron»): 60 per access | `booking-answer:access:{accessId}` | 10 minutes |

There is no cap on open bookings per code (founder, R3). To see whether a stay or an access hit a
limit:

```sql
SELECT key, window_start, count
  FROM rate_limit_bucket
 WHERE key IN ('booking-create:stay:<stay-id>', 'booking-answer:access:<access-id>')
 ORDER BY window_start DESC;
```

Lifting one early is deleting its rows for the current window. Prefer waiting: the longest window
is an hour, and a stay that hits 10 bookings in an hour is worth a look first.

## 4. The booking tick (spec 030)

The worker's `booking-tick` queue runs every minute (`BOOKING_TICK_CRON`, a singleton schedule like
`service-request-tick`). It moves pending and proposed bookings past `answer_by` to `unconfirmed`,
as the system, in batches of 1,000 and at most 10 batches a run; the next minute takes the rest.
Reads already show those bookings as unconfirmed, so nothing waits on the tick to be correct.

- Its span reports `job.updated`, the bookings it moved. A run that moves 10,000 means a backlog,
  usually after the worker was down; the following runs clear it.
- If the worker is down, bookings past their answer time stay `pending` in the database but read
  as «Sin confirmar» everywhere, and nobody can answer them. Start the worker; nothing else is
  needed.
- The other automatic moves are database triggers, not the tick: a revoked code or a business
  moved to `out` cancels its open bookings, and a purchase from a booking's validation makes it
  `came` (data model, triggers).

## 5. Fixing a purchase or a redemption (spec 033b)

A business corrects or cancels its own purchase within 30 minutes. After that, only staff change
it, from the admin portal and never with SQL: the database refuses a direct update, and the portal
path is the one that writes the admin log, emails the owners and adjusts the points and the
statement.

1. In «Compras y auditoría» › «Todas las compras», find the purchase by code, business or month and
   open it.
2. «Corregir monto»: type the amount on the invoice and the reason. The dialog shows the commission
   and the guest's points before and after. Confirm with your passkey.
3. «Anular compra»: write the reason and confirm with your passkey. The business pays no commission
   for it, the guest loses its points and a booking it closed goes back to its earlier state.
4. For a redemption, switch the list to «Canjes», open it, press «Revertir canje», write the
   reason and confirm with your passkey. The guest gets the points back, and the shop is not
   credited for it, or the credit comes back off its next statement.

Each change is one admin log entry (`purchase.corrected`, `purchase.cancelled`,
`redemption.reversed`) with the reason, and one email to each active owner of the business; a
business with no active owner gets none, and the portal says so. The panel lists Guidesk's changes
under «Cambios de Guidesk», newest first. A purchase already on a closed statement gets a
«Corrección» line on the next one, and a reversed redemption a «Canje revertido por Guidesk» line;
the closed statement never changes.

- «El monto de la compra cambió desde que la abriste.»: someone changed it while the dialog was
  open. Read the amount again and retry.
- A correction or a cancellation that takes points the guest already spent stops the balance at
  zero and opens a `points_shortfall` warning in «Avisos» («Faltaron N puntos…»).
- A cancellation and a reversal cannot be undone. A wrong correction is fixed with another
  correction.
