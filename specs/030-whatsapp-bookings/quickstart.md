# Quickstart: WhatsApp bookings

How to check spec 030. Shapes are in [contracts/bookings-api.md](contracts/bookings-api.md), and
tables and statuses in [data-model.md](data-model.md). Checks 10–14 follow the founder's answers to
R1–R5 (2026-12-10).

## Prerequisites

- The repo's docker-compose stack and test setup (never the Postgres on port 5432).
- `pnpm install`, then `pnpm build` for the packages.
- Synthetic data only: fictional businesses, stays and numbers.

## Automated checks

```bash
pnpm --filter @guidesk/domain test
```

Covers days and times (15-minute steps, the 30-minute lead, ranges past midnight), deadlines, the
transition table, limits, the message text (no name, no guide host) and the link token
(round trip, a wrong MAC, a malformed token).

```bash
pnpm --filter @guidesk/db test:integration
```

Covers policies, grants and the five triggers: the guard, the event log, revocation, `out`, and the
purchase tie and untie.

```bash
pnpm --filter @guidesk/api test:integration
```

Covers:
- the role matrix of the contract, one test per cell;
- create, repeat and limits;
- the urlencoded path with its 303 and the 415 on other routes;
- races on answers;
- «Vinieron: registrar»;
- the validation's «Reserva aquí»;
- query counts;
- that the note and code never appear in captured logs.

```bash
pnpm --filter @guidesk/worker test:integration
```

Covers the tick (unconfirmed within one run) and retention (12 months).

```bash
pnpm --filter @guidesk/e2e test:e2e -- bookings
```

At 375 and 1280 px with axe, covering:
- the guest books with and without script;
- the property link sees the note and can't book;
- the business opens `/r/{token}` signed out, signs in, lands on the booking and answers;
- «Sin confirmar»;
- «Vinieron: registrar» with location;
- the guest list.

```bash
pnpm lint:rls && pnpm knip && pnpm --filter @guidesk/portal bundle:check && pnpm --filter @guidesk/guide size:check
```

Expected: all pass. The new panel routes are listed in `bundle-budget.json`.

## Manual checks (local)

1. **Business setup.** Turn bookings on for a fictional business in the admin portal (A2), with a
   test WhatsApp number, asking the time and people.
2. **Guest books.** Open a test stay link, then Benefits → the business. Check:
   - «Reservar por WhatsApp» in `#008069` with a white label;
   - «Se reserva mientras tu código vale».
3. **Form.** Book, and check:
   - only open days while the code is valid;
   - times in 15-minute steps, today's at least 30 minutes ahead;
   - people 1–20.
4. **WhatsApp link.** «Abrir WhatsApp» goes to `wa.me/{number}` with the date, time, people, note,
   code and an `/r/` link. No guest name, no `/g/` link. Don't send it: Guidesk never sends.
5. **Without script.** Turn off JavaScript and repeat. The form submits and the browser goes to the
   same kind of link.
6. **Property link.** Open the property link. The page says bookings are made with the stay link; a
   direct POST saves nothing.
7. **Booking link.** Open the `/r/` link in a signed-out browser. Sign in as an access of the
   business, land on the booking, and confirm. In another browser, an access of another business
   gets «not found».
8. **Unanswered.** Let a pending booking pass its time and see «Sin confirmar» on both sides
   within a minute.
9. **After the time.** Move a confirmed booking past its time. «Vinieron: registrar» opens the
   purchase form (location required); after registering, the guest sees «Fuiste».
10. [R1] As the guest, accept a proposal, decline another, and cancel a confirmed booking.
11. [R2] Register a booking from the code's last day the next morning, within 24 hours; after 24
    hours it is refused.
12. [R3] Several open bookings for one code, and two at the same business on one day, are all
    accepted; only the rate limit refuses a flood.
13. [R4] A2 shows «N reservas confirmadas sin compra este mes».
14. [R5] In a house with extras, the guest's bookings show in Extras under «Mis pedidos y
    reservas» with host requests; in a house without extras, they show in Benefits as «Mis
    reservas».

## Staging

Run after the merge, on staging only (production stays off), with the founder:
- the standing Benefits house «Casa Prueba La Fortuna» (spec 028) and its test stay;
- a «Prueba» business with bookings on. Its WhatsApp number is the founder's call, since the
  message goes to that number.

Checks 2–9 are done by hand. Opening the `wa.me` link and sending the message are the founder's own
actions. Results are recorded here with the date, as for specs 027–029.
