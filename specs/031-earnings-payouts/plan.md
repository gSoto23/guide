# Implementation Plan: Earnings and payouts

**Branch**: `031-earnings-payouts` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/031-earnings-payouts/spec.md`

## Gate and founder answers

- **Accounting advisor (pending):** the flow is built with a simulated invoice reference and test
  payment instructions. The spec's top note says real businesses and hosts do not use it before the
  advisor's review, OQ-01 and Guidesk's real collection account. Production stays off.
- **E1–E3 (sent 2026-12-10, pending):** built to the recommended answers (holder name and ID with
  the number; deletion allowed with a warning; shops paid outside Guidesk). A different answer
  changes FR-025/026 (E1), FR-041 (E2) or FR-016 (E3) and the tasks that name them.

## Summary

Three ledgers meet here, all append-only as ADR-0012 decided:

1. **Statements.** An hourly worker tick finds each business whose past month (in its time zone)
   has ended and is not closed, and enqueues one `statement-close` job per business and month
   (singleton key `statement-close:{businessId}:{YYYY-MM}`). The job, in one transaction, inserts
   the statement (unique per business and month, `ON CONFLICT DO NOTHING`), then its lines by one
   rule: for every purchase of the business made before the month's end, bill the difference between
   its current commission (zero once cancelled) and what earlier lines billed; a non-zero difference
   is a `purchase` line when the purchase is of this month and has no line yet, otherwise an
   `adjustment` (late or corrected). Redemptions without a line become `credit` lines. Totals are the
   sums. The simulated invoicing adapter gives the reference. The statement email goes to the
   outbox after commit. The same line query, without inserting, is the running month in P5.
2. **Host earnings.** A trigger on `purchase` (like `purchase_points`) appends the host's share on
   insert and the difference on a correction or cancellation. Whether a share is payable is
   computed in TypeScript from the purchase time (45 Costa Rica business days, holiday data in
   `packages/domain`) and its statements' status, so a missing holiday year never blocks a purchase.
3. **Payouts.** A6 computes the month's payout live; «Exportar lista para el banco» freezes the
   ready hosts into a batch (`payout` per host, `payout_line` per share, unique per share) and
   returns the CSV with decrypted details; «Marcar como pagados» settles the checked payouts and
   releases the rest.

Collections run on an hourly `collections-tick`: overdue from the 11th, reminders on the 11th and
the 15th (each once, by a timestamp column), and the holiday-list alert from October.

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (pnpm 12 + Turborepo); PL/pgSQL for the earnings
trigger and guards.

**Primary Dependencies**: NestJS 12 on Fastify (API) with Better Auth sessions; Next.js 16 +
next-intl (portal: host, provider, admin); Drizzle ORM and drizzle-kit; pg-boss; React Email
(`packages/emails`); `@guidesk/vault` (envelope encryption, SEC-06).

**Storage**: PostgreSQL 16 with forced row-level security. New tables: `business_statement`,
`business_statement_line`, `host_earning`, `payout_batch`, `payout`, `payout_line`,
`payout_details`. No new bucket. No new secret: Guidesk's payment instructions are plain
configuration (`COLLECTION_INSTRUCTIONS_ES`, `_EN`, test text on staging).

**Testing**:
- Vitest unit tests: business days and holidays, payout dates, IBAN and SINPE Móvil validation,
  masking, statement line rule (pure function over lines), payable status, CSV encoding.
- Integration tests on Testcontainers PostgreSQL: policies and grants (append-only), the earnings
  trigger, the close job (idempotent, late purchase, correction, negative, no activity), the
  collections tick, the API role matrix for every new endpoint, step-up refusals, the freeze race.
- Playwright e2e with axe at 375 and 1280 px: H12 with the details dialog, A5 mark paid, A6 export
  and mark paid, P5 «Meses anteriores».
- `lint:rls`, knip, the portal `bundle:check`. No prompt or agent change, so no eval run.

**Target Platform**: AWS (SST), staging only; production stays off.

**Project Type**: Web application monorepo (apps `api`, `portal`, `worker`; packages).

**Performance Goals**:
- The close for one business: one transaction, one line query, at most a few hundred inserts; under
  1 s for 1 000 purchases.
- Ganancias for a workspace with 2 000 entries: ≤ 4 queries, p95 under 300 ms.
- A6 for 500 hosts: ≤ 5 queries plus the payable filter in memory.

**Constraints**:
- No new npm dependency, no new extension, no paid call, no bank or invoicing API.
- Applied migrations are never edited; this spec adds `0057` (generated) and `0058` (custom).
- Full payout details decrypted only in the bank export path (vault-lint keeps `@guidesk/vault/decrypt`
  to allowed files).
- Business-facing texts never show a rate, a per-purchase commission, credits as their own figure
  or the host's share (founder, 2026-12-10).

**Scale/Scope**:
- 5 user stories; 2 migrations, 7 tables, 1 trigger function plus guards;
- 3 worker jobs (`statement-close-tick`, `statement-close`, `collections-tick`);
- host endpoints 4, provider endpoints 2 changed, admin endpoints 9;
- portal pages: `/earnings` (new), `/admin/collections` (new), `/admin/payouts` (new),
  `/provider/statement` and its history (changed); the account-deletion warning (changed);
- 5 emails.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Spec with Clarifications; E1–E3 sent with recommendations and named requirements; the advisor gate stated | [x] |
| II. Official Channels and Optional Guide | No platform integration; nothing touches the guest's access | [x] |
| III. Guest Trust and Human-in-the-Loop | No chat or agent change; money data never reaches prompts | [x] |
| IV. Channel-Agnostic Core | Business days, payout dates, payable status, IBAN and SINPE validation, masking and the line rule are pure functions in `packages/domain`; invoicing is an adapter with a simulated implementation | [x] |
| V. Test-First and Eval-Driven | Tests before each story's code; ledgers and policies tested in PostgreSQL; the role matrix over every endpoint; no prompt change | [x] |
| VI. Security and Privacy | Integer colones; append-only ledgers; payout details restricted (vault, hint, step-up, owner email, security event); staff money writes with passkey step-up and the admin audit log (SEC-05, 06, 16, 26, 27, 28) | [x] |
| VII. Simplicity | Reuses `purchase_points`' trigger pattern, the admin guard and `AdminStepUp`, `AdminLogService`, `StepUpDialog`, the vault, the outbox and the tick pattern; replaces 029's computed months and deletes them; knip green | [x] |
| VIII. Observability | Jobs in spans; close, reminders and payouts logged with ids and counts only; close failures and the missing holiday list raise operations alerts | [x] |
| IX. International | Pages and emails in Spanish and English; amounts in whole colones; dates in Costa Rica time | [x] |
| Performance | Budget below | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| Portal `/earnings`, `/admin/collections`, `/admin/payouts` | First-load JS | ≤ 175 KB each | `bundle-budget.json` check |
| `GET …/earnings` with 2 000 entries | Queries | ≤ 4 | Integration test counting queries |
| `statement-close` for 1 000 purchases | Run time | < 1 s | Integration test |
| `GET admin/payouts` for 500 hosts | Queries | ≤ 5 | Integration test counting queries |

## Project Structure

### Documentation (this feature)

```text
specs/031-earnings-payouts/
├── plan.md              # This file
├── research.md          # Decisions D1–D14
├── data-model.md        # Tables, statuses, policies, trigger
├── quickstart.md        # Checks
├── contracts/
│   └── money-api.md     # Endpoints and the role matrix
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
packages/
├── domain/src/money/              # business-days.ts, holidays-cr.ts, payouts.ts (dates, payable,
│                                  # status), statement-lines.ts (the line rule), payout-details.ts
│                                  # (IBAN, SINPE, hint), csv.ts
├── domain/src/permissions.ts      # earnings.manage (owners and admins)
├── domain/src/security-events.ts  # payout_details.changed
├── domain/src/admin/index.ts      # statement and payout admin actions
├── contracts/src/money.ts         # zod shapes: earnings, payout details, collections, payouts
├── contracts/src/provider.ts      # statement and months (changed)
├── db/src/schema/money.ts         # the seven tables
├── db/migrations/0057_*.sql       # generated
├── db/migrations/0058_money_rls.sql   # policies, grants, earnings trigger, guards, backfill
├── emails/src/network/            # statement, statement-reminder, payout-details-changed,
│                                  # payout-details-request, payout-paid
└── i18n/messages/{es,en}.json     # earnings, admin.collections, admin.payouts, provider.statement
apps/api/src/
├── money/                         # money.module.ts, earnings.{controller,service}.ts,
│                                  # payout-details.{controller,service}.ts,
│                                  # collections.{controller,service}.ts,
│                                  # payouts.{controller,service}.ts, statement-lines.ts (query)
├── provider/statement.service.ts  # running month from the line query; months from statements
└── account/…                      # deletion warning gains the unpaid amount (E2)
apps/worker/src/jobs/
├── statement-close.ts             # tick + per-business close
└── collections-tick.ts            # overdue, reminders, holiday alert
apps/portal/
├── app/[locale]/(host)/earnings/page.tsx
├── app/[locale]/(admin)/admin/{collections,payouts}/page.tsx
├── components/earnings/{earnings-view,ledger-table,payout-details-form,status-pill}.tsx
├── components/admin/{collections-view,mark-paid-dialog,payouts-view}.tsx
└── components/provider/statement-view.tsx (+ history)
apps/api/src/demo/seed.ts          # a closed statement, earnings in each status, a paid payout
e2e/specs/{earnings,admin-collections,admin-payouts}.spec.ts
```

**Structure Decision**: money gets its own API module (it serves hosts and staff) and domain
folder; the provider statement stays in the provider module and reads the shared line query; the
worker gets two job files.

## Deviations from the plans

- **`host_earning` has no `payable_after` or `statement` column** (plan §6 lists them): payable is
  computed from the purchase time and its statement lines, so the holiday data stays in one place
  (the domain package) and a missing year never blocks a purchase (research D5). **`payout` links
  shares through `payout_line`** instead of a column on the ledger, which stays append-only (D9).
- **Statement statuses** are `sent`, `overdue` and `paid`; there is no `open` row during the month,
  because the running month is computed (D2).

## Complexity Tracking

None: every new part replaces or follows an existing pattern.
