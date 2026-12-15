# Implementation Plan: Plans per property (034a)

**Branch**: `034-plans-billing` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/034-plans-billing/spec.md`. This plan covers 034a
(User Stories 1 to 4, FR-001 to FR-023). 034b gets its own spec and plan after 034a merges.

## Summary

034a moves the plan from the account to each house and changes the caps. Nothing is charged.

- **A plan on each house** (`property.plan`). The account keeps its custom reply cap, and gains
  volume prices for Pro and Business and a plan for extra houses. The account's plan, house limit
  and seat limit are dropped (research R1, R2).
- **The Free limit in the database**: at most 2 active Free houses per account, checked by a trigger
  under the account's lock on every path (R3). A host session can create a house only on Free or on
  the account's extra-house plan, and can never change a house's plan (R4).
- **One domain module** computes the cap (50 with a Free house + 100 × Pro + 200 × Business, or the
  custom cap), the prices, the month's total and the plan of a new house (R5). The API, the worker,
  the admin and the pilot report read it.
- **Seat limits go** with their provider, error code and meter (R6).
- **Host screens**: H3 shows plan pills and the plan card (total, mix, replies); H14's plan card lists
  the houses with their plans and prices (R7). Agents see none of it, as today.
- **A7**: the account detail edits each house's plan, the custom cap, the volume prices and the
  extra-house plan in one save, with the passkey, the admin log and a security event (R8). The list
  shows the plan mix.
- **Public page** shows the prices (R9). **The guest guide's credit** follows the house's plan.
- **Migration** moves existing accounts as question 5 recommends (R2).

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (pnpm 12 + Turborepo)

**Primary Dependencies**: NestJS 12 on Fastify (API); Next.js 16 with next-intl (portal); Drizzle
ORM, Zod (contracts), pg-boss (worker). No new dependency.

**Storage**: PostgreSQL 16 with forced row-level security. One migration,
`0066_plans_per_property.sql` (data-model.md): a plan column on `property` with its backfill, three
account columns, two triggers, and the drop of `workspace.plan`, `seat_limit` and `property_limit`
(a removed feature's synthetic staging data, allowed by the founder's migration rule).

**Testing**:
- Vitest: domain (caps, prices, totals, new-house plan, basis), API integration (the Free limit on
  every path and under concurrency, the plan guard, the plan summary, A7 saves, the property limits
  read, invitations without seats, the guide credit), worker integration (the cap in the assistant
  pipeline, the usage emails, the import), portal components.
- Playwright e2e with axe at 390 and 1280 px (H3, H14, A7).
- The portal bundle budget. No prompt or eval change, so no paid eval run.

**Target Platform**: AWS staging through SST (unchanged)

**Project Type**: web application (portal, guide, API and worker monorepo)

**Performance Goals**: the cap is one grouped count of a workspace's active houses (already one
query today); the Free trigger counts at most a few rows under the account's lock.

**Constraints**: portal routes at most 175 KB first-load JS; WCAG 2.2 AA; prices and plans only to
roles with `workspace.settings`.

**Scale/Scope**: tens of accounts and houses on staging; a pilot of a few hosts.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Scope from the implementation plan's 034 section; split and 12 founder questions with recommendations in Clarifications; no `[NEEDS CLARIFICATION]` | [x] |
| II. Official Channels and Optional Guide | No platform integration. The guide, the chat's handover and the guest's access never depend on a plan | [x] |
| III. Guest Trust and Human-in-the-Loop | At the cap the chat hands over to the host, as today | [x] |
| IV. Channel-Agnostic Core | Caps, prices and the new-house rule live in `packages/domain`; no gateway is touched in 034a | [x] |
| V. Test-First and Eval-Driven | Domain, trigger and endpoint tests before the code. No prompt change, so no eval run | [x] |
| VI. Security and Privacy | Money in integer USD cents; the house's plan writable only by staff and system code (database guard); the Free limit in the database; step-up and the admin log on every A7 save; prices only to managers | [x] |
| VII. Simplicity | One plan column and three account settings replace the account plan and two custom limits; seat limits and their code are deleted; knip stays green | [x] |
| VIII. Observability | Every A7 save is in the admin log and the security events; the migration's moves get system log entries | [x] |
| IX. International | Every string in es and en; USD amounts formatted per locale | [x] |
| Performance | Budget above | [x] |

## Project Structure

### Documentation (this feature)

```text
specs/034-plans-billing/
├── spec.md
├── plan.md              # this file (034a)
├── research.md          # R1–R9
├── data-model.md        # migration 0066
├── quickstart.md
├── contracts/plans-api.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/domain/src/plans/index.ts        # caps, prices, totals, new-house plan, basis (rewritten)
packages/db/src/schema/{tenancy,properties}.ts, migrations/0066_plans_per_property.sql
packages/db/src/{plan-limits,property-slots}.ts, plans/admin.ts, admin/accounts.ts, reports/pilot.ts
packages/contracts/src/{plans,admin,properties}.ts
apps/api/src/plans, properties (limits, creation, restore), imports, tenancy (seat limit removed),
  admin (accounts), guest (credit), common (problem codes)
apps/worker/src/jobs/{assistant-pipeline,chat-reply,plan-usage-tick,csv,guide-ai,media-process}.ts
apps/portal/components/{properties,settings,plan,admin}, lib/public/plans.ts, lib/plan.ts
packages/i18n/messages/{es,en}.json, packages/i18n/public/{es,en}.json
e2e/helpers/db.ts, e2e/specs (plan, admin-accounts, settings)
```

**Structure Decision**: the existing monorepo layout; no new package.

## Complexity Tracking

No constitution violation to justify.
