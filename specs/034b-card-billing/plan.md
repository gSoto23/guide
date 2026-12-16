# Implementation Plan: Card billing for plans (034b)

**Branch**: `034b-card-billing` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/034b-card-billing/spec.md` (B1–B6 approved).

## Summary

The owner saves a card on the gateway's page, picks the plan of each house, and Guidesk charges each
month by the days used. Nothing is charged until staff set the first month.

- **Payments port rebuilt** around a saved card: start and confirm a save, delete a card, charge it,
  read an order's status (research R2). The simulated gateway plays it all, with a hosted page and
  its own memory of orders (R3). The Tilopay adapter is written and tested against its public
  documentation, and stays off (R1).
- **Card on file**: the gateway returns the browser to the API, which confirms the save and keeps
  the token encrypted (R4).
- **Days**: triggers record each change of a house's plan; a pure domain function turns the changes
  into the month's days and amounts (R5).
- **Charges**: one row per account and month; an attempt's order number is stored before the call,
  and only the gateway's status closes it (R6, R7).
- **Declines**: retries 3 and 7 days later, emails, a banner; after the last one the reply cap is 50
  until the charge is paid or waived (R8).
- **Plans by the owner** through one database function (R9).
- **Staff**: card state, charges, retry, waive and the first month in «Cuentas y planes» (R10).

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (pnpm 12 + Turborepo)

**Primary Dependencies**: NestJS 12 on Fastify (API); Next.js 16 with next-intl (portal); Drizzle
ORM, Zod, pg-boss. No new dependency: the Tilopay adapter uses `fetch`.

**Storage**: PostgreSQL 16 with forced row-level security. One migration, `0067_card_billing.sql`
([data-model.md](./data-model.md)); it drops no data.

**Testing**:
- Vitest: domain (days, amounts, states, dates), integrations (port contract on both adapters), db
  (triggers, functions, grants), API and worker integration with a fixed clock, portal components.
- Playwright with axe at 390 and 1280 px: save a card, change a plan, remove the card, the banner,
  A7.
- The portal bundle budget. No prompt changes, so no paid eval.

**Target Platform**: AWS staging through SST, on the simulated gateway. Production stays off.

**Project Type**: web application (portal, guide, API and worker monorepo)

**Constraints**: portal routes at most 175 KB first-load JS; WCAG 2.2 AA; no call to Tilopay; no
card data on any Guidesk page.

**Scale/Scope**: tens of accounts; one charge per account and month.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | B1–B6 approved; no `[NEEDS CLARIFICATION]` | [x] |
| II. Official Channels and Optional Guide | No platform integration; the guide and the guest's access never depend on a card | [x] |
| III. Guest Trust and Human-in-the-Loop | At the lower cap the chat hands over to the host, as today | [x] |
| IV. Channel-Agnostic Core | Days, amounts and states live in the domain; gateways sit behind one port with shared contract tests | [x] |
| V. Test-First and Eval-Driven | Tests come first in each phase of tasks.md. No prompt change, so no eval run | [x] |
| VI. Security and Privacy | Hosted page only; token encrypted and never read by the application role; server-side confirmation; one charge per month in the database; step-up; admin log. Amounts are integer USD cents, as in 034a | [x] |
| VII. Simplicity | No new dependency, runtime or vendor (Tilopay is ADR-0007); the unused checkout port is deleted; knip stays green | [x] |
| VIII. Observability | An alert for a wrong amount, an attempt with no answer after 24 hours, and dead-lettered jobs; every move is a security event or an admin log entry | [x] |
| IX. International | es and en strings and emails; Costa Rica days; USD formatted per locale | [x] |
| Performance | Budget below | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| `/es/settings/plan`, `/es/admin/accounts` | First-load JS | ≤ 175 KB | `bundle:check` in CI |
| `GET …/plan` | Extra queries | ≤ 4 short indexed reads | API integration test on the query count |
| Reply cap | Extra queries | none: one more `EXISTS` in the current read | Code review |
| Monthly run | Gateway calls at once | ≤ 5 | Queue setting, worker test |

## Project Structure

### Documentation (this feature)

```text
specs/034b-card-billing/
├── spec.md
├── plan.md
├── research.md            # R1–R13
├── data-model.md          # migration 0067
├── quickstart.md
├── contracts/{payments-port,billing-api}.md
├── tilopay-checklist.md   # for the founder
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/domain/src/billing/            # days, amounts, states, dates (new)
packages/domain/src/{plans/index,jobs,security-events,admin/index}.ts
packages/integrations/src/payments/     # port, simulated and Tilopay adapters, factory, settings
packages/db/src/schema/billing.ts, migrations/0067_card_billing.sql
packages/db/src/billing/                # card, charges, days, start (new)
packages/db/src/{plan-limits,property-slots}.ts, admin/accounts.ts
packages/contracts/src/{plans,billing,admin,properties}.ts
packages/emails/src/billing/            # notice, declined, receipt (new)
packages/observability/src/index.ts     # the return address is never traced
apps/api/src/billing/                   # card, plan change, return, simulated page (new)
apps/api/src/{plans,properties,admin,config}
apps/worker/src/jobs/{billing-tick,billing-charge,purge-workspaces}.ts, main.ts, config.ts
apps/portal/components/{settings,plan,properties,admin}, lib/plan.ts
packages/i18n/messages/{es,en}.json
infra/{services,secrets,runtime-secrets}.ts
e2e/specs/billing.spec.ts
```

**Structure Decision**: the existing monorepo layout; no new package.

## Complexity Tracking

No constitution violation to justify.
