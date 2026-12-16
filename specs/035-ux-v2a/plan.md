# Implementation Plan: UX V2a, shared components and the High bugs (035)

**Branch**: `035-ux-v2a` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/035-ux-v2a/spec.md` (packages 1–5 of the UX review
of 2026-12-15, the reply month in Costa Rica time, the 390-px admin pass).

## Summary

V2a fixes the review's shared causes once, in the shared styles and a few small components, and
moves every page to them. Most of the work is in the portal; the API changes are the «Incluir
demo» rule, question groups and the reply month.

- **Buttons** (R1, R2): the base `.button` gets the secondary look (no browser default), page
  destructive actions become red text (`.button-danger-quiet`), and a filled red button stays only
  inside the confirm dialog. A new «…» `RowMenu` replaces the guide builder's own menu and carries
  row actions. Each screen keeps one `.button-primary`.
- **Segmented controls and filters** (R3, R4): one `.segmented` rule that never wraps, 34 px tall,
  with a white selected pill; long ones become radios, a pop-up or tabs. Filters move into one
  `FilterBar` row in the page header. One `IncludeDemo` control and one rule, applied in the API to
  every admin list, count and tile; exports and «Pagado» keep skipping demo (spec 031b).
- **Page shell** (R5): `PageHeader` gains `back` and `actions`, every page uses it, and one
  `BackLink` replaces the variants. Host and admin share one left-aligned width (70rem) and
  padding. Property pages share one header; the phone tab row keeps the active tab in view.
  «Cuenta» and «Cerrar sesión» join both «Más» menus. The stays page is «Calendario» (V2a-1).
- **Stat tiles and money** (R6, R7, R8, R9): one `StatTile`/`StatTiles` for every number summary;
  `lib/provider/format.ts` holds the one colones and the one dollars formatter; Ganancias shows the
  built-up balance with a progress bar; the opens chart gets a y-axis, gridlines, a dashed partial
  today and hover values.
- **Lists** (R10, R11): one table style; Preguntas, Extras requests and Versiones as rows on
  desktop; one list-detail layout at full height. Preguntas groups pending questions by
  normalized text in SQL and answers a group into the same block kind in each house.
- **Reply month** (R12): `monthBounds` and every SQL month or day boundary for replies and the
  host-facing daily limits move to America/Costa_Rica; H14 and the banner show a date only.
- **Checks** (R13): a layout sweep e2e at 390, 1280 and 1440 px over host and admin routes (filled
  buttons, sideways scroll, wrapped segmented controls, cut selects), plus axe.

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (pnpm 12 + Turborepo)

**Primary Dependencies**: NestJS 12 on Fastify (API); Next.js 16 with next-intl (portal); Drizzle
ORM, Zod (contracts), pg-boss (worker). No new dependency.

**Storage**: PostgreSQL 16 with forced row-level security. **No migration**: question groups are
computed in the query (R11), and the reply month changes only how existing dates are read and
written (R12).

**Testing**:
- Vitest: domain (`monthBounds` and the daily resets in Costa Rica time, the question key), API
  integration (businesses, accounts, collections and payouts with and without `includeDemo`;
  question groups, the group answer and bulk discard, with RLS and role checks; the plan summary's
  reset date), worker integration (reply counting across the Costa Rica month edge), portal
  components (`RowMenu`, `StatTile`, money formatters, `PageHeader`, the chart geometry).
- Playwright e2e with axe at 390 and 1280 px, the new layout sweep at 390, 1280 and 1440 px, and
  the existing specs updated for the moved actions and the new texts.
- The portal bundle budget. No prompt or eval change, so no paid eval run.

**Target Platform**: AWS staging through SST (unchanged)

**Project Type**: web application (portal, guide, API and worker monorepo)

**Performance Goals**: question groups are one grouped query over the account's pending questions
of the last 90 days (tens to hundreds of rows); the demo filter is a `WHERE` on indexed flags.

**Constraints**: portal routes at most 175 KB first-load JS; WCAG 2.2 AA; demo data only to staff;
money actions never on demo rows.

**Scale/Scope**: about 60 portal components and the shared stylesheet; 6 API services; 3 worker or
db helpers.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Scope from the approved review packages; founder decisions 5 and 8 in Clarifications; three small questions with recommendations; no `[NEEDS CLARIFICATION]` | [x] |
| II. Official Channels and Optional Guide | No platform integration; the guest guide is not touched | [x] |
| III. Guest Trust and Human-in-the-Loop | Grouped answers still go into each house's guide through the guide's own services, and the host still chooses to publish | [x] |
| IV. Channel-Agnostic Core | The month and day boundaries live in `packages/domain`; no provider is touched | [x] |
| V. Test-First and Eval-Driven | Domain, API and component tests before the code; no prompt change, so no eval | [x] |
| VI. Security and Privacy | Demo stays staff-only; exports and «Pagado» keep skipping demo; group answers need `properties.manage` and run under RLS; staff actions keep step-up and the admin log | [x] |
| VII. Simplicity | Shared components replace per-page variants, and the replaced code is deleted (the builder's `MoreMenu`, the `.metric`/`.home-tile`/`.summary-tiles` styles, three money helpers, the back-link variants); knip stays green | [x] |
| VIII. Observability | Group answers and bulk discards log one line per question, as single ones do | [x] |
| IX. International | Every new string in es and en; money per locale through one formatter per currency | [x] |
| Performance | Bundle budget kept; no new client library | [x] |

## Performance Budget

The new components are small client islands (`RowMenu`, the phone tab scroller, the chart's hover)
or server components (`StatTile`, `PageHeader`, `FilterBar`). No route may pass 175 KB first-load
JS; `pnpm bundle:check` runs after the build.

## Project Structure

### Documentation (this feature)

```text
specs/035-ux-v2a/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R13
├── data-model.md        # no migration; the question key and the Costa Rica month
├── quickstart.md
├── contracts/v2a-api.md # question groups, includeDemo, the plan summary's reset
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/portal/app/globals.css                              # buttons, segmented, shell, tiles, tables, list-detail
apps/portal/components/{row-menu,stat-tile,filter-bar}.tsx (new), shell/page-header.tsx, shell/back-link.tsx (new)
apps/portal/components/{app-header,shell/*,admin/admin-frame,properties/property-tabs}.tsx
apps/portal/components/{questions,extras,share,guide,settings,properties,calendar,home,analytics,earnings}/…
apps/portal/components/admin/{businesses-shell,demo,summary-view,collections-view,payouts-view,accounts-page,audit/*}.tsx
apps/portal/lib/{money,plan,extras,analytics,earnings,property-tabs}.ts, lib/admin/{demo,businesses}.ts
apps/api/src/admin/{businesses,collections,payouts,summary,accounts}.service.ts, audit-reads.ts
apps/api/src/questions/{questions.service,questions.controller}.ts
apps/api/src/plans/plans.service.ts
apps/worker/src/jobs/{assistant-pipeline,plan-usage-tick}.ts
packages/domain/src/{plans/index,guides/limits,properties/limits,questions/key}.ts
packages/db/src/{plan-limits,ai-help,admin/accounts,reports/pilot}.ts
packages/contracts/src/{questions,admin}.ts
packages/i18n/messages/{es,en}.json
e2e/specs (layout-sweep new; questions, admin, plan, analytics, earnings, guide and share specs updated)
```

**Structure Decision**: the existing monorepo layout; no new package.

## Complexity Tracking

No constitution violation to justify.
