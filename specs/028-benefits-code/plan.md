# Implementation Plan: Benefits code and points

**Branch**: `028-benefits-code` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/028-benefits-code/spec.md`

## Summary

Guests get Guidesk Benefits:
- **One code per stay** (ADR-0014): `LF-XXXX-XXXX`, drawn in PostgreSQL from a cryptographic source
  without bias, created and revoked by triggers on `stay`, `property` and `zone_district`, so every
  write path (manual stays, feeds, the worker's calendar refresh and spreadsheet import, demo seeds,
  reactivation) is covered. Validity is computed from the stay's dates, the property's time zone and
  an optional extension of up to 30 days.
- **Zones from distritos** (founder, 2026-12-09): a `zone_district` mapping gives houses and
  businesses their zone; the distrito becomes required for Costa Rica addresses (create, house data,
  spreadsheet import); `business.zone_id` and the admin zone field go.
- **Guide pages:** the Benefits tab and home card (Q12), G4 Benefits with the code card, chips and
  business cards with distances; G5 business with offer, open-now, hours, map and «Mostrar mi
  código»; G6 Mis puntos and Canjear puntos; the missing-purchase sheet (Q8). Pages stay
  CDN-cacheable: the server renders the property-link view and the guide's script upgrades it with
  the stay's own code and points on the stay link.
- **Points:** an append-only ledger per code that can never go below zero, and the shared
  `floor(total / 1000)` rule; purchases and redemptions that write it are spec 029.
- **Host portal:** the code with «Extender» on the stay page, «Estadía de hoy» and «Completa el
  distrito» on the property page.

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (monorepo: pnpm 12 + Turborepo); PL/pgSQL for the
code functions and triggers.

**Primary Dependencies**:
- NestJS 12 on Fastify (API); the existing `qrcode` library (module matrix only);
- the guide's server renderer (Preact JSX, ADR-0010) and its small client script;
- Next.js 16 + next-intl (portal);
- Drizzle ORM and drizzle-kit; pg-boss workers unchanged.

**Storage**: PostgreSQL 16 with forced row-level security: 1 new network table (`zone_district`),
3 new tenant tables (`benefit_code`, `points_entry`, `missing_purchase_report`), `zone.code_prefix`
added, `business.zone_id` dropped.

**Testing**: Vitest unit (domain) and integration (Testcontainers PostgreSQL: db, api, worker),
Playwright e2e with axe, `lint:rls`, knip, the guide `size:check`, the portal `bundle:check`,
Lighthouse CI on the Benefits page. Eval jobs run on the fake model.

**Target Platform**: AWS (SST), staging only; production stays off.

**Project Type**: Web application monorepo (apps `api`, `guide`, `portal`, `worker`; packages).

**Performance Goals**:
- Benefits pages: one API call per page render, a fixed number of queries for the list whatever
  the number of businesses (six at most: the house and its zone, the property-link code, the
  businesses with their current offers, first photos), cached at the CDN for 60 s.
- Stay inserts during a calendar refresh: one extra indexed lookup and at most one insert per stay
  in the trigger.

**Constraints**:
- No new npm dependency and no new Postgres extension (`gen_random_uuid()` is core).
- Applied migrations are never edited.
- No file under the eval path filters changes (research R15), so no paid eval runs.
- Guide pages never carry session state (SEC-04 note); stay-only data loads through `no-store` API
  calls.
- Migration numbers follow spec 027's follow-ups (`0048`, PR gSoto23/guide#75); this branch is
  rebased after it merges, so its migrations are `0049` (generated) and `0050` (custom).

**Scale/Scope**:
- 7 user stories;
- 2 migrations, 4 new tables, 6 functions, 4 triggers;
- 6 guest endpoints (1 changed), 3 host endpoints (1 changed), 2 admin changes;
- 5 guide pages, 3 portal components, 1 admin form change.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Spec with Clarifications (session 2026-12-09, the zone rule decided by the founder); no open `[NEEDS CLARIFICATION]`. La Fortuna's distrito list is a seed value awaiting the founder, not an open requirement | [x] |
| II. Official Channels and Optional Guide | No platform integration changes; Benefits is optional and access to the property never depends on it | [x] |
| III. Guest Trust and Human-in-the-Loop | No chat or agent change | [x] |
| IV. Channel-Agnostic Core | Code parsing, validity, the property-link rule, points, distance and open-now are pure functions in `packages/domain/src/benefits/`; maps and QR stay behind existing adapters | [x] |
| V. Test-First and Eval-Driven | Tests listed before each story's code; the draw's distribution, the ledger rule and every trigger tested in PostgreSQL; the authorization matrix over every new endpoint; no prompt change, so no eval run | [x] |
| VI. Security and Privacy | SEC-22 (format, entropy, no derivation, no anonymous lookup), SEC-01 (property link shows only the code), SEC-04 (only the code is cached offline), SEC-14 (RLS on every new table, cross-tenant tests); points in an append-only ledger; money in whole colones; no staff writes in this spec | [x] |
| VII. Simplicity | Reuses stays, the stay window, 027's offers and photos, the guest media and session patterns, `qrcode` and `rate_limit_bucket`; deletes `business.zone_id`, the zone select and the Explore removed-route entry; knip green | [x] |
| VIII. Observability | Guest and host endpoints traced like their neighbors; code creation counted per trigger in the migration's backfill log; report limits logged as rate-limit events | [x] |
| IX. International | Guide pages in Spanish and English; distances and colones with the locale's marks; dates in the property's time zone | [x] |
| Performance | Budget below | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| Guide `/benefits`, `/benefits/{id}` | LCP p75, mid-range mobile on 4G | ≤ 2.5 s; the LCP element is text (the title or the code), never a photo or the map | Lighthouse CI |
| Guide `/benefits`, `/benefits/{id}` | CLS | ≤ 0.1 (photos and the map placeholder have fixed boxes) | Lighthouse CI |
| Guide script (`guide.js`) | gzip | ≤ 15 KB (5.7 KB today; Benefits adds about 3 KB) | `size:check` |
| Guide page total | gzip | ≤ 150 KB for script, styles and a rendered Benefits page | `size:check` (extended to the Benefits page) |
| Portal stay and property routes | First-load JS | Not more than 3 KB above `main`, and ≤ 175 KB | `bundle-budget.json` check |
| `GET /v1/guest/guides/:id/benefits` with 50 businesses | Queries | ≤ 6, the same for 1 and 50 businesses | Integration test counting queries |
| Calendar refresh of 200 stays | Added time | < 10 % over `main` | Integration test timing (informative) |

## Project Structure

### Documentation (this feature)

```text
specs/028-benefits-code/
├── spec.md
├── plan.md               # This file
├── research.md           # Decisions R1–R15
├── data-model.md         # Tables, functions, triggers, RLS, domain modules
├── contracts/
│   └── api.md            # Guest, host and admin endpoints; authorization matrix
├── quickstart.md         # Local, automated and staging checks
├── checklists/requirements.md
└── tasks.md              # /speckit-tasks
```

### Source Code (repository root)

```text
apps/
├── api/src/
│   ├── guest/            # benefits.controller.ts (list, business, me, missing-purchases,
│   │                     # network media); guest-guide.service.ts gains `benefits`
│   ├── benefits/         # BenefitsReadService (zone, businesses, offers, photos, code state),
│   │                     # QrService (module matrix → path), MissingReportsService
│   ├── stays/            # StayOverview.benefitCode; PUT benefit-code
│   ├── properties/       # GET properties/:id/benefits
│   ├── house/            # distrito required for Costa Rica
│   ├── admin/            # businesses: zone from distrito; zones: prefix and distritos
│   └── demo/seed.ts      # demo properties get their distrito
├── guide/src/
│   ├── handler.tsx       # /benefits routes (3–6 parts); Explore redirect to Benefits
│   ├── pages/benefits-pages.tsx    # G4, G5, code page, G6, Canjear puntos
│   ├── components/benefits.tsx     # BenefitsCode, QrImage, HowItWorksSteps, CategoryChips,
│   │                               # BusinessCard, OfferCallout, SouvenirGrid, PointsBalance
│   ├── components/layout.tsx       # Benefits tab; components/home.tsx: Benefits card
│   ├── client/benefits.ts          # session upgrade, offline copy, code dialog, report sheet
│   └── scripts/check-size.ts       # Benefits page in the page total
├── portal/
│   ├── components/calendar/        # BenefitCodeBlock, ExtendCodeControl in StayView
│   ├── components/properties/      # PropertyBenefitsCard; house-data-form and address-fields
│   │                               # require the distrito for Costa Rica; create form too
│   └── components/admin/business-form.tsx  # zone select removed, derived zone shown
└── worker/               # unchanged code; tests prove refresh and import create and revoke codes
packages/
├── contracts/src/benefits.ts       # new; guest.ts (GuestGuide.benefits), stays.ts, properties.ts,
│                                   # admin.ts (zoneId removed, zones shape)
├── db/
│   ├── src/schema/benefits.ts      # benefit_code, points_entry, missing_purchase_report
│   ├── src/schema/network.ts       # zone.code_prefix, zone_district, business.zone_id dropped
│   └── migrations/0049, 0050
├── domain/src/benefits/            # code, validity, property-link, points, distance, hours, limits
│   └── properties/csv.ts           # Costa Rica rows need a known distrito
└── i18n/                           # guest benefits namespace; portal stay, property, admin keys
e2e/specs/                          # benefits-guide, benefits-points, benefits-host; admin-businesses
docs/architecture/security.md       # data classes; SEC-22 notes the draw function
```

**Structure Decision**: The existing monorepo layout. Code creation lives in the database (research
R4) because stays are written from five services in two apps; everything a person reads or types is
a pure domain function, shared by the API, the guide and spec 029.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Code creation in PL/pgSQL triggers and `SECURITY DEFINER` functions | Six write paths in two apps, on two database roles, must all give a qualifying stay its code in the same transaction | A call in each path can be forgotten by the next path; a sweep leaves stays without codes for hours (research R4) |
| The code alphabet exists in SQL and in TypeScript | The database draws codes; people type them into the provider panel | One source would need SQL to call TypeScript or the reverse; an integration test proves both agree (research R5) |

## Security considerations

See the spec's Security Considerations. In the plan:
- **Code draw** (research R5): strong random bytes, rejection sampling, uniqueness with retry; the
  function takes only the prefix, so a code cannot depend on a link, a stay or an access code.
- **No oracle**: no endpoint in this spec looks up a code from input; guest endpoints find the code
  from the session's stay or the property's current stay.
- **Property link** (research R9): the server view never includes points, purchases, reports or
  access codes; an integration test scans every Benefits response on the property link for them.
- **RLS**: `benefit_code` readable by members of its workspace, writable only in `extended_until`
  by owners and admins; the ledger and reports invisible to host sessions; `lint:rls` covers the
  four tables.
- **QR as data** (research R8): the guide draws the path after checking its characters; no markup
  from the API reaches the page.
- **Docs:** `docs/architecture/security.md` gains the data classes (code, points history, reports)
  and a note on SEC-22 that codes are drawn by `benefit_code_draw`.

## Deviations found while building

Recorded at implementation time; the contract and data model above already reflect them.

- **Routes**: the property's Benefits card (`GET properties/:id/benefits`) lives in
  `benefits-host.controller.ts` with the extension route, not in the properties controller.
- **Current offer**: a `LATERAL` join inside the list query instead of calling `offerTimeline()`;
  the rule is the same (the latest version that has started). The list's query budget is six at
  most, fixed whatever the number of businesses, not three.
- **Missing reasons**: the stay page also says `outside_costa_rica` and `past_stay` (a stay that
  checked out before Benefits started, which the backfill skips).
- **Guest errors**: `401 no_session` and `403 not_stay_link`, as the other guest session routes.
- **Portal messages**: one top-level `benefits` namespace instead of `stays.code` and
  `properties.benefits`.
- **Guide script**: the QR path check and the code spelling are copied into the client script so it
  does not import `@guidesk/domain`; tests assert they equal the domain's.
- **Explore**: the guide's removed-route entry gains a `to` field and sends `/explore` to
  `/benefits` until 2027-03-08.
- **Access matrix**: the property link has no session, so its row is a guest cookie of another
  guide.
- **Distrito field**: `aria-required` without the native `required`, so the forms keep showing
  their own message by the field (spec 026 B3).
- **End-to-end data**: the Benefits specs use zones of their own («Prueba Cartago», «Prueba Vacía»)
  instead of La Fortuna, which holds the admin specs' businesses in the shared e2e database.
