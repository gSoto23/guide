# Implementation Plan: Benefits code and points

**Branch**: `028-benefits-code` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/028-benefits-code/spec.md`

## Summary

Guests get Guidesk Benefits:
- **One code per stay** (ADR-0014): `LF-XXXX-XXXX` in a zone, `CR-XXXX-XXXX` (the country code)
  outside every zone, drawn in PostgreSQL from a cryptographic source without bias, created and
  revoked by triggers on `stay` and `property`, so every
  write path (manual stays, feeds, the worker's calendar refresh and spreadsheet import, demo seeds,
  reactivation) is covered. Validity is computed from the stay's dates, the property's time zone and
  an optional extension of up to 30 days.
- **Zones are circles** (founder, 2026-12-09): a center and a radius in km (La Fortuna: 10 km
  around the central park); the pin gives a house or business its zone, stored by a trigger. Zones
  give the code prefix and the admin grouping only. The pin becomes required for new houses in every
  country (create, house data, import); the distrito stays optional; the admin zone field goes.
- **Guide pages:** the Benefits tab and home card (Q12), G4 Benefits with the code card, distance
  chips (10 km by default, 25, 50, 100, «Todo el país»), category chips and business cards grouped by
  category with distances from the house (research R16); G5 business with offer, open-now, hours, map and «Mostrar mi
  código»; G6 Mis puntos and Canjear puntos; the missing-purchase sheet (Q8). Pages stay
  CDN-cacheable: the server renders the property-link view and the guide's script upgrades it with
  the stay's own code and points on the stay link.
- **Points:** an append-only ledger per code that can never go below zero, and the shared
  `floor(total / 1000)` rule; purchases and redemptions that write it are spec 029.
- **Host portal:** the code with «Extender» on the stay page, «Estadía de hoy» and «Marca la
  ubicación de la casa» on the property page; the map picker required in the create and house-data
  forms.

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (monorepo: pnpm 12 + Turborepo); PL/pgSQL for the
code functions and triggers.

**Primary Dependencies**:
- NestJS 12 on Fastify (API); the existing `qrcode` library (module matrix only);
- the guide's server renderer (Preact JSX, ADR-0010) and its small client script;
- Next.js 16 + next-intl (portal);
- Drizzle ORM and drizzle-kit; pg-boss workers unchanged.

**Storage**: PostgreSQL 16 with forced row-level security: 3 new tenant tables (`benefit_code`,
`points_entry`, `missing_purchase_report`); `zone` gains its prefix, center and radius;
`property.zone_id` and `business.country` added; `business.zone_id` becomes trigger-written.

**Testing**: Vitest unit (domain) and integration (Testcontainers PostgreSQL: db, api, worker),
Playwright e2e with axe, `lint:rls`, knip, the guide `size:check`, the portal `bundle:check`,
Lighthouse CI on the Benefits page. Eval jobs run on the fake model.

**Target Platform**: AWS (SST), staging only; production stays off.

**Project Type**: Web application monorepo (apps `api`, `guide`, `portal`, `worker`; packages).

**Performance Goals**:
- Benefits pages: one API call per page render, a fixed number of queries for the list whatever
  the number of businesses (six at most: the house, the property-link code, the businesses with
  their current offers in one ranked query, first photos, and the Q12 check only when the list is
  empty), cached at the CDN for 60 s. The distance filter uses an indexed bounding box first.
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
- 2 migrations, 3 new tables, 13 functions, 9 triggers;
- 6 guest endpoints (1 changed), 3 host endpoints (1 changed), property create and house data
  changed, 2 admin changes;
- 5 guide pages, 3 portal components, 3 forms with a required pin, 1 admin form change.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Spec with Clarifications (session 2026-12-09: zones as circles, the required pin and the guest radius, all decided by the founder); no open `[NEEDS CLARIFICATION]` | [x] |
| II. Official Channels and Optional Guide | No platform integration changes; Benefits is optional and access to the property never depends on it | [x] |
| III. Guest Trust and Human-in-the-Loop | No chat or agent change | [x] |
| IV. Channel-Agnostic Core | Code parsing, validity, the property-link rule, points, distance and open-now are pure functions in `packages/domain/src/benefits/`; maps and QR stay behind existing adapters | [x] |
| V. Test-First and Eval-Driven | Tests listed before each story's code; the draw's distribution, the ledger rule and every trigger tested in PostgreSQL; the authorization matrix over every new endpoint; no prompt change, so no eval run | [x] |
| VI. Security and Privacy | SEC-22 (format, entropy, no derivation, no anonymous lookup), SEC-01 (property link shows only the code), SEC-04 (only the code is cached offline), SEC-14 (RLS on every new table, cross-tenant tests); points in an append-only ledger; money in whole colones; no staff writes in this spec | [x] |
| VII. Simplicity | Reuses stays, the stay window, 027's offers and photos, the guest media and session patterns, `qrcode`, `rate_limit_bucket` and the 026 map picker; no PostGIS (a b-tree box is enough, research R16); deletes the zone select, `zoneId` and the Explore removed-route entry; knip green | [x] |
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
| The same, any distance or the whole country | Rows returned | ≤ 6 a category under «Todos», ≤ 24 in one category | Integration tests of the caps and paging |
| Calendar refresh of 200 stays | Added time | < 10 % over `main` | Integration test timing (informative) |

## Project Structure

### Documentation (this feature)

```text
specs/028-benefits-code/
├── spec.md
├── plan.md               # This file
├── research.md           # Decisions R1–R16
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
│   ├── benefits/         # BenefitsReadService (place, businesses by distance, offers, photos, code state),
│   │                     # QrService (module matrix → path), MissingReportsService
│   ├── stays/            # StayOverview.benefitCode; PUT benefit-code
│   ├── properties/       # pin required on create
│   ├── house/            # pin required on save
│   ├── admin/            # businesses: zone from the pin; zones: prefix, center and radius
│   └── demo/seed.ts      # demo properties get their pin
├── guide/src/
│   ├── handler.tsx       # /benefits routes (3–6 parts); Explore redirect to Benefits
│   ├── pages/benefits-pages.tsx    # G4, G5, code page, G6, Canjear puntos
│   ├── components/benefits.tsx     # BenefitsCode, QrImage, HowItWorksSteps, DistanceChips, CategoryChips,
│   │                               # BusinessCard, OfferCallout, SouvenirGrid, PointsBalance
│   ├── components/layout.tsx       # Benefits tab; components/home.tsx: Benefits card
│   ├── client/benefits.ts          # session upgrade, offline copy, code dialog, report sheet,
│   │                               # the remembered distance
│   └── scripts/check-size.ts       # Benefits page in the page total
├── portal/
│   ├── components/calendar/        # BenefitCodeBlock, ExtendCodeControl in StayView
│   ├── components/properties/      # PropertyBenefitsCard; the map picker required in
│   │                               # house-data-form, core-facts-form and the listing flow
│   ├── lib/csp.ts                  # new/listing joins the picker routes
│   └── components/admin/business-form.tsx  # zone select removed, the pin's zone shown
└── worker/               # unchanged code; tests prove refresh and import create and revoke codes
packages/
├── contracts/src/benefits.ts       # new; guest.ts (GuestGuide.benefits), stays.ts, properties.ts
│                                   # (pin required), house.ts, admin.ts (zoneId removed, zones shape)
├── db/
│   ├── src/schema/benefits.ts      # benefit_code, points_entry, missing_purchase_report
│   ├── src/schema/network.ts       # zone prefix, center and radius; business.country; zone_id nullable
│   └── migrations/0049, 0050
├── domain/src/benefits/            # code, validity, property-link, points, distance, hours, limits
│   └── properties/csv.ts           # every row needs its map link or coordinates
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
- **Missing reasons**: the stay page also says `not_a_stay` and `past_stay` (a stay that checked
  out before Benefits started, which the backfill skips).
- **Guest errors**: `401 no_session` and `403 not_stay_link`, as the other guest session routes.
- **Portal messages**: one top-level `benefits` namespace instead of `stays.code` and
  `properties.benefits`.
- **Guide script**: the QR path check, the code pattern, the code spelling and the colones format
  are copied into the client script so it does not import `@guidesk/domain`; tests assert they
  equal the domain's.
- **Canjear puntos path**: the page is `/benefits/redeem`, not the UI plan's
  `/benefits/points/redeem`; its back link still says «‹ Mis puntos».
- **Report form**: the missing-purchase sheet ships inert inside a `<template>` on Mis puntos, so
  the cached page is the same for both links; only the stay link's script, after `benefits/me`,
  makes it a form (AC-SEC-001 says so). Each field shows its own error before anything is sent
  (WCAG 3.3.1).
- **Offline copy**: a kept code whose last day has passed reads as expired, and a `401` or `403`
  from `benefits/me` forgets it.
- **Report limit**: the twenty reports per code are counted again with the code row locked
  (`SELECT … FOR UPDATE`), so reports sent at the same moment never pass twenty (AC-SEC-005). The
  daily limit runs before that transaction, on its own connection, so a burst never holds the lock
  while waiting for a pooled connection; a code already at twenty is refused before it spends a
  daily slot.
- **Import distrito**: a spreadsheet row from another country with a distrito warns
  `district_not_used` («el distrito solo se usa en Costa Rica, no se guarda»), not
  `unknown_district`.
- **Host reads**: the property card's read of the property, today's stay and its code runs in the
  member's RLS transaction (`RequestDb`), like the other host routes.
- **Explore**: the guide's removed-route entry gains a `to` field and sends `/explore` to
  `/benefits` until 2027-03-08.
- **Access matrix**: the property link has no session, so its row is a guest cookie of another
  guide.
- **Required pin**: the map picker shows an asterisk and its own message («Marca la ubicación de la
  casa en el mapa») by the field; the forms check before sending, so the server's `422` is a
  backstop (spec 026 B3).
- **Radius rework** (founder, 2026-12-09, after the first review): the first build mapped distritos
  to zones and made the distrito required in Costa Rica. It was replaced before merge by circles,
  the required pin and the guest radius (research R1, R2, R16); the unmerged migrations `0049` and
  `0050` were rewritten in place, so no applied migration changed.
- **Listing route**: creating from a listing gained the map picker, so `new/listing` is a picker
  route for the Maps CSP and location permission (Q20).
- **End-to-end data**: each Benefits spec uses its own country and zone (Guatemala «Prueba
  Antigua», Honduras «Prueba Copán», El Salvador «Prueba Suchitoto», Belize with none) and retires
  earlier runs' businesses there, so lists never mix with the admin specs' La Fortuna businesses in
  the shared e2e database.
