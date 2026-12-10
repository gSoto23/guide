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

## Local run (2026-12-10, T061, T062)

On the branch at `e16812d` (main at `0c7982f` merged in) with the two fixes below, against the
repo's docker-compose database and Mailpit, with a fresh database for each integration suite and
the e2e:

| Check | Result |
|---|---|
| `prettier --check` on the branch's changed files, `pnpm lint`, `pnpm typecheck`, `pnpm build` | Pass |
| `pnpm knip` | Pass (only the 82 untracked Finder copies are reported locally) |
| `pnpm test` | Pass: 25 of 25 tasks; domain 577, portal 261, guide 134, sandbox 122, integrations 98, api 70, ui 58 and the other packages |
| DB integration | Pass: 191 tests |
| Worker integration | Pass: 208 tests, including the booking tick and the new booking retention rule |
| API integration | Pass: 739 tests, including `bookings-after.test.ts` (the visit, R2, «No llegaron», the till's booking and the R4 count) and the provider suites with the new `booking` field |
| `lint:rls` | Pass |
| `size:check` (guide) | Pass: `guide.js` 11.4 of 15 KB gzip; the business page 23.7 and the booking page 23.2 of 150 KB |
| `bundle:check` (portal) | Pass: «Reservas» 154.6 KB gzip, «Registrar compra» 155.1 KB, the admin business detail 160.9 KB |
| e2e | Pass: 11 specs, 22 tests, on the built app with a fresh database: `bookings-after`, `bookings-guest-status`, `bookings-guest`, `bookings-panel`, `admin-businesses`, `provider-validate`, `provider-purchase`, `provider-redeem`, `extras-us1`, `guest-handoff` and `a11y` |

Found on the way: the booking page took about 245 ms to render, because every 15-minute step of
the 60-day look-ahead built two `Intl.DateTimeFormat`s. CI's `verify` timed out on its render test
on `93d7798`. `offsetAt` in `packages/domain/src/guest/window.ts` now keeps one formatter per zone,
and the render takes about 25 ms. The validation route's booking lookup also moved into the
validation's insert as a subquery, and the insert returns the tied booking's date and time (the
auditor's S4 at `cd14a5f`), so the route stays within its 5-query budget with or without a booking.

The auditor's review of `cd14a5f` added tests for R2's cap and its database checks, two taps on
«Vinieron» at once, the budget with a booking, and a `booking` validation refused for a redemption
(tasks.md «Review follow-ups (auditor, at `cd14a5f`)»). After those fixes the gates, the three
integration suites and nine of the e2e specs (all but `extras-us1` and `guest-handoff`, which
don't touch them) ran again.

The manual checks run as e2e specs and integration tests on the built app rather than by hand:

| Check | Where |
|---|---|
| 1 Business setup | `admin-businesses` (the booking fields in A2) |
| 2 Guest books | `bookings-guest` («Reservar por WhatsApp», «Se reserva mientras tu código vale», axe contrast at 375 and 1280 px); `booking-page.test.tsx` (the button and Meta's glyph) |
| 3 Form | `booking-page.test.tsx` and the domain's slot tests (open days inside the code, 15-minute steps, the 30-minute lead, 1–20 people) |
| 4 WhatsApp link | `bookings-guest` (number, date, time, people, note, code and `/r/`; no house name, no `/g/`) |
| 5 Without script | `bookings-guest` (the form post ends at the same kind of address; a date outside the code is refused) |
| 6 Property link | `bookings-guest` (the stay-link note; a direct post saves nothing) and the API role matrix |
| 7 Booking link | `bookings-panel` (signed out, sign in, land on the booking, confirm; another business reads «not found») |
| 8 Unanswered | `bookings-panel` («Sin confirmar» at once, and the tick records it) and the worker's `booking-tick` tests |
| 9 After the time | `bookings-after` («Vinieron: registrar» opens the purchase form on a located phone; the guest sees «Fuiste») |
| 10 R1 | `bookings-guest-status` (accept a proposal, cancel) and `bookings-guest.test.ts` (decline a proposal, cancel a confirmed booking, too late after the time) |
| 11 R2 | `bookings-after.test.ts` (a `booking` validation within 24 hours of the time after the code ended; `code_ended` after) |
| 12 R3 | `bookings-guest.test.ts` (ten bookings for one stay in an hour, then only the rate limit's 429) |
| 13 R4 | `bookings-after.test.ts` (what counts and what doesn't) and `admin-businesses` (the line in A2) |
| 14 R5 | `bookings-guest-status` (Extras «Mis pedidos y reservas» with a host request; Benefits «Mis reservas» without extras) |

**Paid evals.** None: no eval path changes. Cost USD 0; the integration total stays at about
USD 6.63 of 20.

## Staging

Run after the merge, on staging only (production stays off), with the founder:
- the standing Benefits house «Casa Prueba La Fortuna» (spec 028) and its test stay;
- a «Prueba» business with bookings on. Its WhatsApp number is the founder's call, since the
  message goes to that number.

Checks 2–9 are done by hand. Opening the `wa.me` link and sending the message are the founder's own
actions. Results are recorded here with the date, as for specs 027–029.

### Day 1 (2026-12-10)

Setup:
- «Prueba · Soda El Volcán» had hours only on Monday and Tuesday; Thursday to Saturday 09:00–22:00
  were added in A2. Bookings on, asking the time and people, to the founder's own number.
- The guest used the 9–12 Dec stay link of «Casa Prueba La Fortuna», created with «Copiar enlace
  de estadía» (no step-up prompt appeared). The guest was the app's browser pane; the Dueño was the
  founder's desktop Chrome with the soda's owner access from spec 029.

| # | Result |
|---|---|
| 1 | Pass: bookings set in A2 |
| 2 | Pass: «Reservar por WhatsApp» on `#008069` with a white label and the glyph; «Se reserva mientras tu código vale» |
| 3 | Pass: dates 10–12 Dec only (the code's days with opening hours), 15-minute steps, at 16:58 the first time offered was 17:30, people 1–20 |
| 4 | Pass: the `wa.me` message carries the date, time, people, note, code and the `/r/` link; no guest name, no `/g/` link. Nothing was sent |
| 5 | Not done by hand. The server's refusal of a date outside the code without script is covered by `bookings-guest.test.ts`; see the follow-ups for the form before its script loads |
| 6 | Pass: the property link's booking page says bookings are made from the stay link and shows no form. A direct POST wasn't tried (covered by `bookings-guest.test.ts`) |
| 7 | Partly: signed out, `/r/` goes to the provider sign-in; the owner access opened the links and answered them. Another business's access wasn't tried (covered by `bookings-provider.test.ts`) |
| 8 | Pass: a pending booking at 17:30 showed «Sin confirmar» on the guest's side at 17:31 |
| 9 | Pass: after 17:30, «Vinieron: registrar» on a confirmed booking opened the purchase form (photo and location); the guest saw «Fuiste», and the code's points went from 12 to 59 |
| 10 | Pass (R1, by the founder as the guest): a proposal of 18:00 accepted and then cancelled; a proposal of 19:00 declined; a proposal accepted that moved a booking to Saturday 12 Dec 20:00, confirmed |
| 11 | Waiting (R2): on Sunday 13 Dec, between 13:00 and 20:00 Costa Rica time, register the Saturday 20:00 booking after the code has ended |
| 12 | Pass (R3): six bookings on one code, three at the same business on one day, all accepted. A flood wasn't tried (covered by the API's rate-limit tests) |
| 13 | Pass (R4): A2 counts 1 confirmed booking without a purchase this month |
| 14 | Pass (R5) for a house without extras: «Mis reservas» in Benefits. A house with extras wasn't checked (covered by `bookings-guest-status.spec.ts`) |

No paid calls. The test bookings stay on staging with the «Prueba» business.
