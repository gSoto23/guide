# Tasks: Plans per property (034a)

**Input**: [plan.md](./plan.md), [research.md](./research.md), [data-model.md](./data-model.md),
[contracts/plans-api.md](./contracts/plans-api.md). 034b (User Stories 5–7) is not in this list.

## Phase 1: Setup

- [X] T001 Branch `034-plans-billing` from `main` (27796c2) and `.specify/feature.json` → `specs/034-plans-billing`; spec with the split and the founder questions (Q1–Q12)

## Phase 2: Foundational

- [X] T002 [P] Domain tests first in `packages/domain/test/plans/plans.test.ts`, then `packages/domain/src/plans/index.ts`: `FREE_PROPERTY_LIMIT` 2, `PLAN_REPLIES` (50 base with a Free house or no active house, 100 Pro, 200 Business), `LIST_PRICE_CENTS` (0, 500, 1000), `PlanMix`, `replyCap(mix, custom)`, `planPrices({ proCents, businessCents })`, `monthlyTotalCents(mix, prices)`, `newPropertyPlans(freeActive, extraPlan, count)` and `newPropertyRoom(freeActive, extraPlan)` (Free while fewer than 2 active Free, else the extra plan, else no room), `limitBasis(mix)` (2 for Free-only, else active + 2); delete `PLAN_LIMITS`, `effectiveLimits`, `effectivePropertyLimit`, `effectiveSeatLimit`, the pooled constants and the `seatLimit` port in `packages/domain/src/limits.ts`
- [X] T003 Schema: `property.plan` (check, default `free`, partial index) in `packages/db/src/schema/properties.ts`; `workspace` drops `plan`, `seat_limit`, `property_limit` and adds `pro_price_cents`, `business_price_cents` (0–100 000), `extra_property_plan` (`pro`|`business`) in `packages/db/src/schema/tenancy.ts`
- [X] T004 Generate `packages/db/migrations/0066_plans_per_property.sql`, then order it by hand: add columns, backfill (data-model.md steps 1–4), `property_plan_guard` (BEFORE INSERT OR UPDATE OF plan; `current_user = 'guidesk_app'`: refuse a plan change, allow an insert only on Free or the account's extra plan), `property_free_limit` (deferred constraint trigger, definer, locks the account, more than 2 active Free → `free_limit_reached`), then drop the old columns
- [X] T005 Database tests first in `packages/db/test/integration/migration-0066.test.ts` (the backfill rules on a copy stopped at 0065: Free over 2, Pro, Business, demo, custom cap kept) and `packages/db/test/integration/plans-per-property.test.ts` (a host session cannot change a plan or insert on Pro without an extra plan; a third active Free house fails at commit; two concurrent creations never leave 3 Free); a swap in one A7 save commits, in `apps/api/test/integration/admin-accounts.test.ts`
- [X] T006 `packages/db/src/plan-limits.ts`: `workspaceLimitInputs` returns the mix, the custom cap, the prices and the extra plan; `replyLimit(inputs)` and `derivedBasis(inputs)`; `packages/db/src/property-slots.ts`: `lockPropertySlots` returns the Free count and the extra plan, and `newPropertyPlans(slots, count)`
- [X] T007 [P] Contracts in `packages/contracts/src/plans.ts` (`PlanSummary` per contracts/plans-api.md), `packages/contracts/src/admin.ts` (`planChangeSchema`, `AccountListItem.mix`, `AccountDetail`), `packages/contracts/src/properties.ts` (the limits doc comment); `PLAN_VALUES` once in contracts, which has no domain dependency, and the database's list tested against the domain's

## Phase 3: User Story 2 + 3 – caps and the Free limit (P1)

- [X] T008 [US3] API: `PropertyLimitService.withCreationSlot` returns the plans for the new houses (`plan_limit_reached` when none fits); `properties.service.ts` create inserts with that plan and restore checks the house's own plan; `csv-imports.service.ts` reserves by the new rule; `GET …/properties/limits` returns the Free count and limit
- [X] T009 [US3] Worker `apps/worker/src/jobs/csv.ts`: each imported row takes its plan from `newPropertyPlans`; rows past the room are skipped with `plan_limit`
- [X] T010 [US3] Remove seat limits: `apps/api/src/tenancy/seat-limit.ts`, its use in `invitations.service.ts`, `seat_limit_reached` in `apps/api/src/common/problem.{ts,filter.ts}`, the portal message in `components/settings/team-card.tsx` and i18n; delete `seat-limit.test.ts` and update `invitation-helpers.ts`
- [X] T011 [US2] Worker cap: `assistant-pipeline.ts` and `chat-reply.ts` read `replyLimit`; `plan-usage-tick.ts` thresholds on the new cap; `guide-ai.ts`, `media-process.ts`, API `extractions.service.ts` and `guide-limits.service.ts` use the new `derivedBasis`
- [X] T012 [US2] Tests: `apps/api/test/integration/property-limit.test.ts`, `plan-limits.test.ts`, `csv-import.test.ts`; worker `plan-limits.test.ts`, `plan-usage-tick.test.ts`, `csv-jobs.test.ts`, `chat-helpers.ts`; and every test that raised the old house limit (`UPDATE workspace SET plan/property_limit`) moves to `extra_property_plan`

## Phase 4: User Story 1 – the host sees plans (P1)

- [X] T013 [US1] `apps/api/src/plans/plans.service.ts` builds `PlanSummary` (houses, mix, prices, total, Free room, extra plan, cap and use, top-ups); test in `apps/api/test/integration/plans.test.ts` (owner, admin, agent 403, volume price, no Free base without a Free house)
- [X] T014 [P] [US1] i18n `plan.*` in `packages/i18n/messages/es.json` and `en.json`: plan names, «Plan de este mes», «USD {amount}», the mix, «Respuestas: {used} de {limit}», «Plan por propiedad», «Free: {used} de 2», «Cambiar plan», the add-house limit message; remove the seats strings
- [X] T015 [US1] Portal H3: plan pills on the cards and `plan-summary-card.tsx` (total, mix, replies, «Ver plan ›») in `apps/portal/components/properties`; the add tile and the limit alert from the Free limits
- [X] T016 [US1] Portal H14 `components/settings/plan-card.tsx`: «Plan por propiedad» with each house's plan and price, the total, the replies bar, the top-ups, «Cambiar plan» (mailto the contact); no seats meter; `lib/plan.ts` helpers; tests in `apps/portal/test/plan-helpers.test.ts`
- [X] T017 [US1] Guest guide credit from `property.plan` in `apps/api/src/guest/{guest-context,guide-preview.service,guest-guide.builder}.ts`; test in the guest guide integration test

## Phase 5: User Story 4 – A7 (P1)

- [X] T018 [US4] `packages/db/src/plans/admin.ts` `setPlans` (lock, stamp check, house updates, Free check, account settings, admin log, security event); `packages/db/src/admin/accounts.ts` list (mix, cap) and detail (houses, prices, extra plan, total); `packages/db/src/reports/pilot.ts` groups replies by the house's plan
- [X] T019 [US4] API `accounts.controller.ts`/`accounts.service.ts`: the new body and errors (`plan_changed`, `free_limit_reached`, a house of another account → 404); `free_limit_reached` in the problem codes; test in `apps/api/test/integration/admin-accounts.test.ts` (step-up, log, stale page, Free limit, prices reach the host)
- [X] T020 [US4] Portal A7 `components/admin/account-panel.tsx`: a plan select per house, the custom cap, the two prices, the extra-house plan, the note; `accounts-page.tsx` shows the mix; i18n `admin.accounts.*`; test in `apps/portal/test/account-forms.test.ts`
- [X] T021 [US4] Demo seed `apps/api/src/demo/seed.ts`: houses on Pro and the account's extra plan Pro; `demo-seed.test.ts`

## Phase 6: Public page

- [X] T022 [P] `apps/portal/lib/public/plans.ts` from the domain's prices and replies; `packages/i18n/public/{es,en}.json` prices and «Gratis hasta 2 propiedades, sin tarjeta»; `apps/portal/test/public-helpers.test.ts`

## Phase 7: Polish

- [X] T023 e2e: `e2e/helpers/db.ts` `setPlan` → house plans and the extra plan; update `plan-us1`, `plan-us4`, `admin-accounts`, `settings`, `public-pages`; axe at 390 and 1280 px on H3, H14 and A7
- [X] T024 Docs: `docs/plans/commission-network-implementation.md` (034a built), `docs/plans/commission-network-ui-integration.md` (H3, H14, A7), `docs/product/business-model.md` untouched (product doc), `docs/architecture/security.md` SEC-21 unchanged
- [X] T025 Fast gates: typecheck, lint, prettier, knip, the changed areas' tests, the portal bundle budget; then the PR
