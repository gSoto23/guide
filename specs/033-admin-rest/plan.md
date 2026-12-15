# Implementation Plan: Admin, the rest (033)

**Branch**: `033-admin-rest` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/033-admin-rest/spec.md`

## Summary

033 builds the last two admin pages of n5b, and «Levantar pausa»:

- **A1 Resumen** (`/admin`): one new read, `GET v1/admin/summary`. It gives the month's purchases,
  sales, commissions, the businesses in the network, what is pending now, sales by business and the
  host and Guidesk split. The `/admin` redirect to Comercios is replaced.
- **A4 Compras y auditoría** (`/admin/purchases/*`), four tabs:
  - warnings, with three new heavy-use rules raised by a trigger on purchase insert (research R2);
  - invoice review, kept in a new `purchase_review` table (R3), with a location verdict (R5), the
    late flag (R6) and the «Pedir aclaración» email (R9);
  - missing-purchase reports;
  - all purchases.
- **Closing reviews in the database**: column grants and staff policies that only move `open` →
  `reviewed` or `pending` → `reviewed` (R4).
- **«Levantar pausa»**: a step-up action that replaces the SQL runbook (R14).
- **The admin frame**: seven destinations, with a «Más» menu on phones (R10).

Staff corrections of purchases and reversals of redemptions are left for 033b (R1, pending the
founder).

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (pnpm 12 + Turborepo)

**Primary Dependencies**:
- NestJS 12 on Fastify (API);
- Next.js 16 with next-intl (portal);
- Drizzle ORM, Zod (contracts), pg-boss (worker and the email outbox).

No new dependency.

**Storage**: PostgreSQL 16 with forced row-level security. One additive migration,
`0064_admin_audit.sql` (data-model.md). Nothing is dropped.

**Testing**:
- Vitest: domain (verdicts, masks, constants), API and worker integration against PostgreSQL
  (trigger, RLS, endpoints, admin log, email outbox, retention), portal components.
- Playwright e2e with axe at 390 and 1280 px.
- The portal bundle budget.
- No prompt or eval path changes, so no paid eval run.

**Target Platform**: AWS staging through SST (unchanged)

**Project Type**: web application (portal, API and worker monorepo)

**Performance Goals**:
- Purchase registration: the heavy-use trigger adds at most three indexed lookups on the code's
  purchases (tens of rows).
- `GET v1/admin/summary` ≤ 500 ms p95 with 10k purchases in the month.

**Constraints**:
- Portal routes at most 175 KB first-load JS.
- WCAG 2.2 AA.
- No coordinates, full codes (outside the code filter) or long-lived photo links in responses.

**Scale/Scope**: about 100 purchases a month in the pilot, 14 businesses, a few staff members

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Scope from the implementation plan's 033 section and the UI plan's A1 and A4. Five founder questions sent 2026-12-15 with recommendations; the spec follows them and records them in Clarifications. No `[NEEDS CLARIFICATION]` | [x] |
| II. Official Channels and Optional Guide | No platform integration. Guests are unaffected; warnings never touch a code | [x] |
| III. Guest Trust and Human-in-the-Loop | No agent change. The guest's report shows its status only | [x] |
| IV. Channel-Agnostic Core | Thresholds, the location verdict, the late rule and code masking live in `packages/domain`. Email goes through the existing outbox port | [x] |
| V. Test-First and Eval-Driven | Trigger, RLS and endpoint tests come before the code. No prompt change, so no eval run | [x] |
| VI. Security and Privacy | Staff-only guard and database policies; reviews close and never reopen; every staff write is in the admin log in the same transaction; a step-up for the pause lift; distances instead of coordinates; masked codes; short-lived photo links; server-built email recipients | [x] |
| VII. Simplicity | One table and three columns; the owners query moves to `@guidesk/db` instead of being copied; the `/admin` redirect page and the runbook's SQL steps are replaced. knip stays green | [x] |
| VIII. Observability | Every review, pause lift and clarification is traceable in the admin log and in A2's history | [x] |
| IX. International | Every string in es and en; months and days in Costa Rica time; colones as integers | [x] |
| Performance | Budget below | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| Purchase insert with the heavy-use trigger | Added server time | ≤ 5 ms p95 at 30 purchases per code | `heavy-use.test.ts` timing guard |
| `GET v1/admin/summary` (10k purchases in the month) | p95 server time | ≤ 500 ms | Measured once on 2026-12-15, not in CI (lean validation): 10 040 purchases over 40 businesses in one month on the test database, 40 in-process calls each: p95 330 ms for that month, 195 ms for the current one |
| Portal `/admin`, `/admin/purchases/*` | First-load JS | ≤ 175 KB | `bundle-budget.json` check |

## Project Structure

### Documentation (this feature)

```text
specs/033-admin-rest/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/admin-audit-api.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/db/src/schema/provider.ts         # audit_warning dedupe_key + checks; purchase_review; purchase_device_idx
packages/db/src/schema/benefits.ts         # missing_purchase_report review columns
packages/db/migrations/0064_admin_audit.sql  # DDL + purchase_heavy_use + grants + policies
packages/db/src/business-owners.ts         # businessOwners, moved from the worker
packages/domain/src/provider/audit.ts      # constants, locationVerdict, isLateArrival
packages/domain/src/provider/model.ts      # AUDIT_WARNING_RULES += heavy_*
packages/domain/src/benefits/code.ts       # maskBenefitCode
packages/domain/src/admin/index.ts         # actions and target kinds
packages/contracts/src/admin-audit.ts      # zod schemas and types (contract)
packages/emails/src/network/clarification.ts  # network.purchase_clarification
packages/i18n/messages/{es,en}.json        # admin.summary.*, admin.audit.*, frame nav
apps/api/src/admin/summary.{controller,service}.ts
apps/api/src/admin/audit.{controller,service}.ts      # warnings, pause lift, reports
apps/api/src/admin/purchases-audit.{controller,service}.ts  # purchases, review, code lookup
apps/worker/src/jobs/money-emails.ts, retention.ts    # import businessOwners; keep clarification photos
apps/portal/components/admin/destinations.ts, admin-frame.tsx  # seven destinations, «Más»
apps/portal/components/admin/summary-view.tsx         # A1
apps/portal/components/admin/audit/                   # tabs, warning card, invoice panel, report item, table
apps/portal/app/[locale]/(admin)/admin/page.tsx       # A1 (replaces the redirect)
apps/portal/app/[locale]/(admin)/admin/purchases/     # page.tsx (→ warnings), [tab]/page.tsx
apps/portal/app/globals.css                           # A1/A4 layout, 4-column admin bar
docs/operations/provider-panel.md                     # §2 runbook → the button
e2e/specs/admin-summary.spec.ts, admin-audit.spec.ts
```

**Structure Decision**: Keep the admin module's layout (one controller and service per page area).
A4's components get their own folder because there are five of them.

## Complexity Tracking

| Addition | Why needed | Simpler alternative rejected because |
|---|---|---|
| `purchase_review` table | Review state without touching the purchase guard (R3) | Columns on `purchase` need a guard exception and a wider update grant on a money table |
| A trigger for heavy use | Every purchase path, in the purchase's own transaction (R2) | A job is late and rescans; an API check misses the demo command |
