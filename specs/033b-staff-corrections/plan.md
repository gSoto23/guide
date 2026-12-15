# Implementation Plan: Staff corrections and reversals (033b)

**Branch**: `033b-staff-corrections` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/033b-staff-corrections/spec.md`

## Summary

033b gives staff three money writes in A4, each behind a passkey step-up, an admin log entry and an
email to the business's owners:

- **«Corregir monto» and «Anular compra»**: staff insert a `purchase_staff_change` row; its trigger
  checks the total staff saw and applies the change to the purchase as the database owner, so the
  existing purchase triggers move the points, the host's share and the booking tie, and spec 031's
  statement rule bills the difference (research R1, R2). The business's 30-minute window in
  `purchase_guard` stays as it is.
- **«Revertir canje»**: staff insert a `redemption_reversal` row; its trigger gives the points back.
  A reversed redemption is never credited if it was not yet, and gets a `reversal` line on the
  next statement if it was (R3, R4).
- **Where staff act**: the A4 purchase detail gets the two purchase actions and the list of staff
  changes; «Todas las compras» gets a «Compras · Canjes» switch with a redemption list and detail
  (R7).
- **What others see**: Estado lists reversal lines; the guest's history shows «Canje revertido»
  (R5, R6).

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (pnpm 12 + Turborepo)

**Primary Dependencies**:
- NestJS 12 on Fastify (API);
- Next.js 16 with next-intl (portal); the guide's own client script;
- Drizzle ORM, Zod (contracts), pg-boss (worker and the email outbox).

No new dependency.

**Storage**: PostgreSQL 16 with forced row-level security. One additive migration,
`0065_staff_changes.sql` (data-model.md): two tables, their triggers and policies, a new points
source and a new statement line kind. Two checks and one index are replaced by wider ones; nothing
is dropped.

**Testing**:
- Vitest: domain (statement lines with reversals), emails, API integration against PostgreSQL
  (triggers, RLS, endpoints, step-up, admin log, outbox, statements, guest history), worker
  integration (statement close with reversals and staff corrections), portal components.
- Playwright e2e with axe at 390 and 1280 px.
- The portal bundle budget.
- No prompt or eval path changes, so no paid eval run.

**Target Platform**: AWS staging through SST (unchanged)

**Project Type**: web application (portal, guide, API and worker monorepo)

**Performance Goals**: a staff change is one insert plus the purchase's existing triggers (tens of
rows); the redemption list is an indexed page of 50.

**Constraints**:
- Portal routes at most 175 KB first-load JS; the guide's budget unchanged.
- WCAG 2.2 AA.
- No full codes outside the code filter, no coordinates.

**Scale/Scope**: a few staff changes a month in the pilot; tens of redemptions a month.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Scope from the implementation plan's 033b line, split by the founder on 2026-12-15. Three founder questions with recommendations in Clarifications; no `[NEEDS CLARIFICATION]` | [x] |
| II. Official Channels and Optional Guide | No platform integration. The guest's access is unchanged | [x] |
| III. Guest Trust and Human-in-the-Loop | No agent change. The guest's points history shows every change | [x] |
| IV. Channel-Agnostic Core | The statement line rule stays in `packages/domain`; email goes through the outbox port | [x] |
| V. Test-First and Eval-Driven | Trigger, RLS, statement and endpoint tests before the code. No prompt change, so no eval run | [x] |
| VI. Security and Privacy | Money in integer colones; append-only change and reversal rows only staff can insert; the purchase window untouched for the application role; step-up on every write; admin log in the same transaction; closed statements and paid payouts never change; masked codes; server-built recipients | [x] |
| VII. Simplicity | Reuses spec 031's adjustment rule and the purchase triggers instead of a second money path; one new line kind. knip stays green | [x] |
| VIII. Observability | Every change is in the admin log, in its own table and in the A4 detail | [x] |
| IX. International | Every string in es and en; months in the business's time zone | [x] |
| Performance | Budget below | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| Staff change or reversal | Server time | ≤ 200 ms p95 | Integration tests' timing on the test database, not a CI gate (lean validation) |
| `GET v1/admin/redemptions` | Server time | ≤ 300 ms p95 at 10k redemptions | Indexed by `created_at` and code; checked once |
| Portal `/admin/purchases/*` | First-load JS | ≤ 175 KB | `bundle-budget.json` check |
| Guide stay page | Size | Unchanged budget | `guide` bundle check |

## Project Structure

### Documentation (this feature)

```text
specs/033b-staff-corrections/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/staff-changes-api.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/db/migrations/0065_staff_changes.sql      # tables, triggers, policies, checks
packages/db/src/schema/provider.ts                 # purchaseStaffChange, redemptionReversal
packages/db/src/schema/benefits.ts                 # POINTS_SOURCES += reversal
packages/db/src/schema/money.ts                    # line kind reversal, index
packages/db/src/money.ts                           # statementSources: reversals
packages/domain/src/money/statement-lines.ts       # reversal lines
packages/domain/src/admin/index.ts                 # actions, target kind
packages/contracts/src/admin-audit.ts              # bodies, redemption rows, staff changes
packages/contracts/src/provider.ts                 # Estado reversals
packages/contracts/src/benefits.ts                 # points kind reversal
packages/emails/src/network/staff-change.ts        # three notices
packages/i18n/messages/{es,en}.json                # admin.audit.*, provider statement, emails none
apps/api/src/admin/staff-changes.{controller,service}.ts   # correct, cancel, reverse
apps/api/src/admin/redemptions-audit.{controller,service}.ts  # list, detail
apps/api/src/admin/purchases-audit.service.ts      # detail: staff changes, rates
apps/api/src/provider/statement.service.ts         # reversals
apps/worker/src/jobs/statement-close.ts            # tick and lines
apps/guide/src/...                                 # «Canje revertido» label
apps/portal/components/admin/audit/                # dialogs, redemptions list and panel, switch
apps/portal/components/provider/statement-view.tsx # reversal lines
e2e/specs/admin-staff-changes.spec.ts
```

**Structure Decision**: The writes get their own controller and service (`staff-changes`), since
they are the only step-up money writes in A4; the redemption reads mirror the purchase reads.

## Complexity Tracking

| Addition | Why needed | Simpler alternative rejected because |
|---|---|---|
| `purchase_staff_change` with a definer trigger | Staff change purchases past the window while the application role still cannot (AC-SEC-006), with a durable who and why (R1) | A staff `UPDATE` policy plus an `app_is_staff()` exception in `purchase_guard` lets any session that is staff, including one acting in the provider panel, pass the window, and keeps no reason |
| `reversal` statement line kind | A credited redemption must give its credit back on the next statement (R3) | A negative credit breaks `credits_crc >= 0`; reusing `adjustment` would need a purchase-or-redemption shape on one kind |
