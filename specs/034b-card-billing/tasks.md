# Tasks: Card billing for plans (034b)

**Input**: [plan.md](./plan.md), [research.md](./research.md), [data-model.md](./data-model.md),
[contracts/](./contracts/). Tests come first in each phase (constitution V).

## Phase 1: Setup

- [X] T001 Branch `034b-card-billing` with `main` (95abe56) merged in; spec with B1–B6 approved; plan, research, data model, contracts and quickstart in `specs/034b-card-billing/`

## Phase 2: Foundational (blocks every story)

- [X] T002 [P] Domain tests first in `packages/domain/test/billing/billing.test.ts`, then `packages/domain/src/billing/index.ts`: `houseDays(changes, month)` (a day counts when the house was active for any part of it, on the plan at the day's end; a day without a row follows the last one), `monthLines(...)` (lines per house, plan and price; amount = days × price ÷ days in the month, rounded half up once per house; volume prices from their `effective_on`; days from `failed_on` to the day before `resolved_on` skipped), the charge's states and moves (`scheduled → sent → paid | declined → … → failed | waived`, an extra try returns to the earlier state), `retryDays(firstAttempt)` (3 and 7 days later), `orderNumber(charge, attempt)`, `earliestBillingMonth(today)` (its 1st at least 30 days away); Costa Rica days throughout
- [X] T003 [P] `packages/domain/src/plans/index.ts`: `replyCap` takes `paymentFailed` and answers 50 before the custom cap; `packages/domain/src/jobs.ts`: `billing.tick` and `billing.charge` with the money dead-letter queue; `packages/domain/src/security-events.ts` and `packages/domain/src/admin/index.ts`: the events and actions in contracts/billing-api.md; tests beside each
- [X] T004 Schema in `packages/db/src/schema/billing.ts` (data-model.md: `plan_card`, `card_save`, `property_plan_change`, `workspace_price_change`, `plan_charge`, `plan_charge_line`, `plan_charge_attempt`, `simulated_gateway_order`) and the new columns on `network_setting` and `workspace`
- [X] T005 Database tests first in `packages/db/test/integration/card-billing.test.ts`, then `packages/db/migrations/0067_card_billing.sql`: RLS and column grants (the application role never reads `token_ciphertext` or `data_key_id` and writes none of the tables; an agent reads nothing), one card on file, one charge per account and month, one waiting attempt, the day triggers (create, plan change, remove and restore on one day; account deletion and restore; a purged house keeps its rows), the price trigger (effective the next day), the backfill, the ownership trigger, and the purge functions that skip an account whose token is still held
- [X] T006 [P] Port contract tests first in `packages/integrations/test/payments/contract.ts` (run against both adapters), then `packages/integrations/src/payments/{port,factory}.ts` and `packages/integrations/src/settings.ts`: the operations in contracts/payments-port.md; `simulated` throws when `STAGE` is `production`; `tilopay` throws without its three secrets; delete the checkout types, the `off` mode and their tests
- [X] T007 [P] Simulated adapter in `packages/integrations/src/payments/simulated.adapter.ts` with `SimulatedGatewayStore` (in memory for tests): the three test cards (approves, declines, no answer), the signed return, orders remembered; tests for a forged, altered and replayed return and for an order sent twice
- [X] T008 [P] Tilopay adapter in `packages/integrations/src/payments/tilopay.adapter.ts` with fixtures of its published shapes in `packages/integrations/test/payments/tilopay.test.ts`: the session kept and renewed once on a 401, amounts as 2-decimal strings, an error inside an HTTP 200, unreadable answers as `unknown`, a timeout on a charge that returns, `confirmCardSave` never `saved`, and no token or credential in an error or a log
- [X] T009 Configuration: `apps/api/src/config/config.ts`, `apps/worker/src/config.ts` (the adapter, refused in production), the Postgres store in `packages/db/src/billing/simulated-store.ts`, `infra/{services,secrets,runtime-secrets}.ts` (Tilopay's secrets only when that mode is on), `.env.example`; the return address joins the never-traced routes in `packages/observability/src/index.ts`, with a test

## Phase 3: User Story 1 – save a card (P1)

**Independent test**: an owner saves a card and sees its brand and last four digits; the database holds no card number.

- [X] T010 [US1] API tests first in `apps/api/test/integration/billing-card.test.ts`: start, return, replace and remove; a forged, replayed, expired and altered return; another member, an admin, an agent and another account's owner; step-up; 5 starts a day per account and 10 per user; removal refused with a paid house or an unpaid charge; no card number or token in any table, answer or log line
- [X] T011 [US1] `packages/db/src/billing/cards.ts` and `apps/api/src/billing/{billing.module,cards.controller,cards.service,card-return.controller}.ts`: start a save, confirm it once, encrypt the token with its email, replace the earlier card and delete its token at the gateway, remove, security events, problem codes `card_required` and `card_in_use`
- [X] T012 [US1] The simulated gateway's page in `apps/api/src/billing/simulated-gateway.controller.ts` (simulated mode only, its own CSP, es and en, no card fields); update `apps/api/test/integration/removed-surface.test.ts`
- [X] T013 [US1] `packages/contracts/src/{plans,billing}.ts` and `apps/api/src/plans/plans.service.ts`: the `billing` block of `PlanSummary` (card, who manages it, the month's estimate, the first month, open charges); tests in `apps/api/test/integration/plans.test.ts` for the three roles
- [X] T014 [US1] Portal `apps/portal/components/settings/plan-card.tsx` and `payment-card.tsx`: «Agregar tarjeta», «Tarjeta •••• 4242 · Visa», «Cambiar», «Quitar» with the app's dialog, the result after returning (then the address is cleaned), the estimate, and «Cobramos desde el …» in place of the pilot note here and in `apps/portal/components/properties/plan-summary-card.tsx`; i18n `plan.*` in es and en; tests

## Phase 4: User Story 2 – the owner changes plans (P1)

**Independent test**: with a card, an owner moves a house to Pro and creates a third house on Business.

- [X] T015 [US2] API tests first in `apps/api/test/integration/owner-plans.test.ts`: with and without a card, a third Free house, an admin, an agent, another account's house, a removed house, step-up, the cap and the estimate right after, two changes at once; a new house on Business; imports keep the 034a rule
- [X] T016 [US2] `owner_set_property_plan` and the guard's new case in `0067_card_billing.sql`; `apps/api/src/billing/owner-plans.service.ts` and its route; `apps/api/src/properties/{property-limit.service,properties.service,properties.controller}.ts` and `packages/contracts/src/properties.ts`: `plan` on creation and `choosePlan` on the limits
- [X] T017 [US2] Portal: a plan select per house for the owner in `plan-card.tsx`, the same control on the house's page in `apps/portal/components/properties/house-summary.tsx`, the plan of a new house in `blank-property.tsx`, «Agrega una tarjeta para usar Pro o Business» with its link, admins without the controls; the add tile and the limit alert in `property-list.tsx` follow `choosePlan`; i18n; tests

## Phase 5: User Story 3 – one monthly charge (P1)

**Independent test**: 1 Pro house for 31 days and 1 Business house for 10 days give one paid charge of USD 8.23 and one receipt.

- [X] T018 [US3] Worker tests first in `apps/worker/test/integration/billing-charge.test.ts` with a fixed clock: the example; USD 0, a demo account and an account before the first month get nothing; two ticks at once, a timeout, a lost worker between the call and its answer, an order the gateway never got; a wrong amount never paid and an alert; a late confirmation that stops a later attempt; one receipt email, with its lines
- [X] T019 [US3] `packages/db/src/billing/{days,charges}.ts`: the month's lines, creating the charge with its lines in one transaction, opening and closing attempts, moves with their security event
- [X] T020 [US3] `apps/worker/src/jobs/billing-tick.ts` (hourly: create last month's charges on the 1st, queue what is due from 08:00 Costa Rica time, ask again about waiting attempts, delete removed cards' tokens, alert after 24 hours without an answer) and `billing-charge.ts` (order number committed before the call; only `orderStatus` closes it); queues, schedule and dead letters in `apps/worker/src/main.ts`
- [X] T021 [P] [US3] `packages/emails/src/billing/receipt.ts` in es and en, with tests

## Phase 6: User Story 4 – a declined card (P2)

**Independent test**: a card that declines fails on the 1st, the 4th and the 8th; the cap drops to 50; a new card pays at once and restores it.

- [X] T022 [US4] Worker tests first in `apps/worker/test/integration/billing-declines.test.ts`: the three attempts and three emails, no card (B2), the days after the last failure not billed (B3), a new card and a staff retry that do not move the dates and return to the earlier state if declined; the guide, the houses, Benefits and the handover answering as before; the cap in `apps/worker/test/integration/plan-limits.test.ts`
- [X] T023 [US4] Retries and the last failure in `billing-charge.ts`; `packages/db/src/plan-limits.ts` reads the failed charge (source `payment_failed`); a saved card queues the open charges in `cards.service.ts`, and the charge's own state says it is a new card; `packages/emails/src/billing/declined.ts` in es and en, with tests
- [X] T024 [US4] The banner «No pudimos cobrar tu plan» for owners and admins in `apps/portal/components/plan/plan-usage-banner.tsx` and its loader (the owner gets the link to the card), and the cap's reason on the Plan card; i18n; tests
- [X] T025 [US4] Ownership and deletion: the ownership email's line about the card in `packages/emails/src/team`; `apps/worker/src/jobs/billing-tick.ts` deletes due accounts' cards at the gateway, and the purge functions wait for it and clear the house names on their charges; tests in `apps/api/test/integration/billing-card.test.ts`, `packages/emails/test/lifecycle-emails.test.ts` and `apps/worker/test/integration/billing-charge.test.ts`

## Phase 7: User Story 5 – staff (P2)

**Independent test**: staff waive a failed charge with their passkey; the account is «Al día» and the owner's banner is gone.

- [X] T026 [US5] API tests first in `apps/api/test/integration/admin-billing.test.ts`: the states and the «Tarjeta falló» filter, no token in any answer, step-up on every write, retry and waive with the admin log, `charge_not_open`, the first month (under 30 days refused, cleared, changed); worker test for the notice (once per owner and month, never to a demo or a USD 0 account)
- [X] T027 [US5] `packages/db/src/admin/accounts.ts`, `packages/db/src/billing/start.ts`, `apps/api/src/admin/{accounts.controller,accounts.service,settings.service}.ts`, `packages/contracts/src/admin.ts`; the notice in `billing-tick.ts` and `packages/emails/src/billing/notice.ts`
- [X] T028 [US5] Portal: card, charges, «Reintentar» and «Condonar» in `apps/portal/components/admin/account-billing.tsx`, the two states and the filter in `accounts-page.tsx`, «Empezar a cobrar desde» in `collections-view.tsx`; i18n `admin.*`; tests

## Phase 8: Polish

- [X] T029 e2e `e2e/specs/billing.spec.ts`: save a card, move a house to Pro, create a Business house, remove the card, an admin's view, the banner, A7's charge and filter; axe at 390 and 1280 px; `plan-us1` and `plan-us4` updated; `admin-accounts` and the layout sweep pass as they were
- [X] T030 [P] `card_save` rows older than 90 days in the retention job `apps/worker/src/jobs/retention.ts`; `apps/worker/src/jobs/{plan-usage-tick,chat-reply}.ts` link to `/settings/plan`; tests
- [X] T031 [P] Docs: `docs/plans/commission-network-implementation.md` (034b built), `docs/plans/commission-network-ui-integration.md` (H3, H14, A5, A7), `docs/architecture/security.md` (SEC-21: how the save and the charge are confirmed), ADR-0007 (the adapter exists and is unconfirmed), `tilopay-checklist.md` (item 8 blocks saving a real card)
- [X] T032 Fast gates (typecheck, lint, format, knip, the changed areas' tests, the portal bundle budget), a pass over AC-SEC-001 to 005 against the code, then the PR
- [X] T033 Audit of #136 at 58e19f7: the simulated page refuses a session with more after it (B1); saving a card waits for an ownership transfer under way (S1); a charge on its way gives no earlier reason (S2); «Plan» and the house's page say that a change asks first (S3); `admin-access`, `admin-demo`, `billing-card` and `photos.spec.ts` fit the new routes, the production rule and the second status region

### Follow-ups (audit NITs, after the merge)

- `purge-accounts.ts` logs «owns a shared workspace» for every `GD409`, which now also means a card is still at the gateway.
- `simulated_gateway_order` is never cleaned, and nothing uses its `created_at` index.
- `payment-card.tsx` may stay busy when the browser restores the page with Back (not tested).
- The two that matter once Tilopay is on are in [tilopay-checklist.md](tilopay-checklist.md).

## Dependencies

- Phase 2 blocks everything. US2, US3 and US4 need US1's card; US4 needs US3's charge; US5's charges need US3, and its first month can be built on its own.
- In parallel: T002, T003, T006 to T008; then T021; then T030 and T031.

## Coverage

| Requirements | Tasks |
|---|---|
| FR-001 to FR-006 (card) | T005 to T014, T020, T025, T026 |
| FR-007 to FR-010 (plans by the owner) | T015 to T017 |
| FR-011 to FR-018 (days, charge, receipt, start) | T002, T005, T018 to T021, T026 to T028 |
| FR-019 to FR-022 (declines) | T003, T022 to T024, T027, T028 |
| FR-023, FR-024 (staff, limits) | T010, T011, T026 to T028 |
| FR-025 to FR-027 (gateways) | T006 to T009 |
| AC-SEC-001 to AC-SEC-005 | T007, T010, T015, T018, T006 and T009, T010 |

## Strategy

US1 to US3 make the first useful version. The PR carries all five stories, because a charge without the declined path or the staff tools is not fit to turn on.
