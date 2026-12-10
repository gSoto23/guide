# Implementation Plan: WhatsApp bookings

**Branch**: `030-whatsapp-bookings` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/030-whatsapp-bookings/spec.md`

## Founder answers

The founder answered R1–R5 on 2026-12-10 (spec Clarifications). The plan was written so that each
answer only kept or removed a task group; no table, status or endpoint of the settled parts moved.

| Question | Answer | What it builds |
|---|---|---|
| R1 guest actions | Accept, reject, cancel (a) | The guest routes accept, decline and cancel, with their UI and tests; the access moves that would record the guest's answer are dropped |
| R2 registering after the code ends | Up to 24 hours after, confirmed bookings only (a) | The `booking` validation result, the 24-hour window, and SEC-23's named exception |
| R3 per-code limits | No limit (b) | Nothing beyond the SEC-31 rate limits, which stay |
| R4 the A2 count | The month's count (a) | The count on the A2 business detail and its contract field |
| R5 where bookings show without Extras | In Benefits when there are no Extras (a) | The merged list in Extras as «Mis pedidos y reservas»; «Mis reservas» in Benefits in a house without extras |

## Summary

A guest with the stay link books at a network business through WhatsApp; the business answers in
its panel; the guest sees the answer in the guide.

- **Guide (G5, G9):** the business page gets the WhatsApp button and the booking page
  `/g/{publicId}/{lang}/benefits/{businessId}/book`.
  - The page is cached like every guide page, so it can't know the link type. The client script
    shows the button or the "use the stay link" note; without script, the API refuses a property-link
    submit.
  - The form posts to the API, which saves the pending booking first, then answers with the
    `wa.me` link (JSON with script; a 303 redirect without it; research D3).
- **Booking link (SEC-30):** `/r/{token}` on the portal. The token is an HMAC over the booking id, so
  nothing secret is stored and a repeat submit can return the same link (research D1). The portal
  redirects through the panel sign-in to the booking.
- **Panel (P6):** a «Reservas» tab with its count; booking pages with «Confirmar», «Proponer otra
  hora», «No hay espacio», then «Vinieron: registrar» and «No llegaron» after the time.
- **Life cycle:** one domain transition table, a DB guard trigger and a `booking_event` row per
  change. A per-minute worker tick makes unanswered bookings «Sin confirmar». Triggers cancel open
  bookings when the code is revoked or the business is removed (research D6, D7, D9).
- **Purchases (029):** `code_validation.booking_id` ties a validation to a booking, both from
  «Vinieron: registrar» and from a till validation on the booking's day; a purchase trigger turns
  the booking into «Fuiste» (research D8).
- **Guest status (G7):** a stay-link list endpoint; the guide merges it with host requests under
  «Mis pedidos y reservas», or shows the bookings in Benefits as «Mis reservas» when the house has
  no extras (R5).
- **Staff:** the audit signal is a query (confirmed or no-show, past, no purchase); A2 shows the
  month's count (R4).

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (pnpm 12 + Turborepo); PL/pgSQL for triggers.

**Primary Dependencies**:
- NestJS 12 on Fastify (API) with Better Auth sessions;
- the guide's server-rendered JSX pages and small client script;
- Next.js 16 + next-intl (portal panel and admin);
- Drizzle ORM and drizzle-kit; pg-boss workers.

**Storage**: PostgreSQL 16 with forced row-level security:
- 2 new tables, `booking` and `booking_event`;
- `code_validation` gains `booking_id` and the `booking` result (R2);
- no new bucket, no new secret.

**Testing**:
- Vitest unit tests (domain: days and times, transitions, message text, link token).
- Integration tests on Testcontainers PostgreSQL: policies and triggers, the API role matrix,
  races, the worker tick.
- Playwright e2e with axe at 375 and 1280 px.
- `lint:rls`, knip, the portal `bundle:check`, the guide `size:check`.
- No prompt or agent change, so no eval run.

**Target Platform**: AWS (SST), staging only; production stays off. The guide and panel on phone
browsers (iOS Safari 17+, Chrome Android) and desktop.

**Project Type**: Web application monorepo (apps `api`, `portal`, `worker`, `guide`; packages).

**Performance Goals**:
- Creating a booking: one transaction (code row lock, two counts, insert, event); p95 under 300 ms
  at the API.
- Panel lists: one query per list over `(business_id, status, answer_by)`.
- The worker tick: one `UPDATE … RETURNING` over a partial index of open bookings.

**Constraints**:
- No new npm dependency, no new Postgres extension, no new secret, no WhatsApp API, no paid call.
- Applied migrations are never edited; this spec adds `0054` (generated) and `0055` (custom).
- The guide pages stay cacheable and identical for both links (SEC-04): nothing per stay in the
  HTML.
- Business views and the WhatsApp message never contain the guest's name, number, house, stay link
  or guide link.

**Scale/Scope**:
- 5 user stories;
- 2 migrations, 2 new tables, 1 changed table, 5 trigger functions;
- 5 guest endpoints: create, list, and accept, decline and cancel (R1);
- 9 provider endpoints, 1 provider endpoint changed (validate);
- 1 admin field (R4);
- 2 guide pages changed or added, 1 guide client module;
- 4 portal pages, 1 proxy redirect, 1 worker job, 1 retention change.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Spec with Clarifications; R1–R5 answered by the founder on 2026-12-10 and written into the spec and the tasks (table above) | [x] |
| II. Official Channels and Optional Guide | WhatsApp only through `wa.me` links that open the guest's own app (C4, ADR-0011); no API, no automation; booking is optional and unrelated to access | [x] |
| III. Guest Trust and Human-in-the-Loop | No chat or agent change; booking notes stay out of the assistant's context | [x] |
| IV. Channel-Agnostic Core | Days, times, deadlines, transitions, limits, the message text and the link token are pure functions in `packages/domain`; WhatsApp is only a URL builder | [x] |
| V. Test-First and Eval-Driven | Tests listed before each story's code; triggers and policies tested in PostgreSQL; the role matrix over every endpoint; races; no prompt change, so no eval run | [x] |
| VI. Security and Privacy | SEC-01, 20, 23, 28, 30, 31 planned; RLS forced on both new tables; no guest number stored; notes out of logs; 12-month retention; staff read only | [x] |
| VII. Simplicity | Reuses the stay-link check, `RateLimitService`, `whatsAppUrl`, the provider guard and RLS context, 029's purchase form and the service-request tick pattern; no new dependency; deletes the old «Mis pedidos» strings; knip green | [x] |
| VIII. Observability | Booking endpoints traced like their neighbours; creations, answers, tick transitions and limit refusals counted in logs with ids only, never the note | [x] |
| IX. International | Guide and panel strings in Spanish and English; the message in the guide's language; dates and times in the business's time zone | [x] |
| Performance | Budget below | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| Guide business page and booking page | Page weight | ≤ 150 KB each; the guide script stays ≤ 15 KB | `apps/guide/scripts/check-size.ts` |
| Portal `/provider/bookings`, `/provider/bookings/[bookingId]`, `/provider/bookings/link/[token]` | First-load JS | ≤ 175 KB each | `bundle-budget.json` check |
| `POST guest/bookings` | Queries | ≤ 7 (session, code lock, settings, two counts, insert, event) | Integration test counting queries |
| `GET provider/…/bookings` with 200 bookings | Queries | ≤ 3, the same for 2 and 200 | Integration test counting queries |
| Worker `booking-tick` | Run time with 1 000 open bookings | < 1 s | Integration test |

## Project Structure

### Documentation (this feature)

```text
specs/030-whatsapp-bookings/
├── plan.md              # This file
├── research.md          # Decisions D1–D15
├── data-model.md        # Tables, statuses, policies, triggers
├── quickstart.md        # Checks
├── contracts/
│   └── bookings-api.md  # Endpoints and the role matrix
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
packages/
├── domain/src/bookings/            # slots.ts (days, times, deadlines), transitions.ts, limits.ts,
│                                   # message.ts (text and wa.me URL), link-token.ts (HMAC token)
├── contracts/src/bookings.ts       # zod shapes for the guest and provider booking routes
├── db/src/schema/bookings.ts       # booking, booking_event
├── db/src/schema/provider.ts       # code_validation.booking_id
├── db/migrations/0054_*.sql        # generated
├── db/migrations/0055_bookings_rls.sql   # policies, grants, triggers
└── i18n/messages/{es,en}.json      # provider.bookings, admin count; guide strings in apps/guide
apps/api/src/
├── bookings/                       # bookings.module.ts, guest-bookings.{controller,service}.ts,
│                                   # provider-bookings.{controller,service}.ts, link.service.ts,
│                                   # form-body.ts (urlencoded on the booking route only)
├── provider/validations.service.ts # booking facts on the result, booking_id on the validation
├── provider/purchases.service.ts   # the `booking` result (R2)
├── guest/benefits.controller.ts    # business detail gains booking settings
└── admin/businesses.service.ts     # the month's count (R4)
apps/worker/src/jobs/
├── booking-tick.ts                 # pending or proposed past answer_by → unconfirmed
└── retention.ts                    # bookings 12 months after their date
apps/guide/
├── src/pages/benefits-pages.tsx    # WhatsApp button, the stay-link note, «Mis reservas» (R5)
├── src/pages/booking-page.tsx      # G9, with the no-script form
├── src/pages/extras-pages.tsx      # «Mis pedidos y reservas» (R5)
├── src/components/bookings-list.tsx   # the guest's bookings and their statuses
├── src/client/bookings.ts          # the sheet, date and time filtering, submit, the guest list
├── src/handler.tsx                 # the book route
└── src/headers.ts                  # form-action adds wa.me on the booking page
apps/portal/
├── app/[locale]/(provider)/provider/bookings/{page,[bookingId]/page,link/[token]/page}.tsx
├── components/provider/{bookings-list,booking-detail,propose-sheet,booking-badge}.tsx
├── components/provider/destinations.ts, provider-shell.tsx, validation-result.tsx
├── lib/sign-in-email.ts            # return paths for bookings
├── proxy.ts                        # /r/{token} redirect, no referrer
└── components/admin/business-detail.tsx   # the month's count (R4)
e2e/specs/bookings-{guest,panel,after}.spec.ts, e2e/helpers/bookings.ts
```

**Structure Decision**: bookings get their own API module (they serve guests, businesses and
staff), domain folder and schema file; the panel pages join the provider route group; the guide
pages join the Benefits pages. No new app or package.

## Deviations from the plans

- **The WhatsApp glyph** (founder, 2026-12-10, «Lo descargo yo»): the founder downloads Meta's
  official SVG, accepting Meta's brand terms, and the coordinator passes its file path. Nothing is
  downloaded here. Only that file is copied into the repository, checked against Meta's usage
  rules (clear space, color, no modification) and shown next to the label in `WhatsAppButton`
  (T060). The file came with the 026 follow-up (#91); both booking buttons show it.
- **The booking link token** is an HMAC of the booking id instead of a stored random token: it is
  as unguessable (128 bits), stores nothing secret, and lets a repeat submit return the same link
  (research D1). SEC-30's wording ("a random token of at least 128 bits") is met in strength; the
  security doc's row gets a note.

## Complexity Tracking

| Item | Why | Simpler alternative rejected because |
|---|---|---|
| A second request body type (urlencoded) on one API route | The booking page must work without script (C19) and the guide server only serves GET | A guide-side POST handler would need a new server route and a second stay-link check |
