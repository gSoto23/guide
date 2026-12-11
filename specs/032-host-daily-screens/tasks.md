# Tasks: Host daily screens (032a)

**Input**: `specs/032-host-daily-screens/` (plan.md, spec.md, research.md, data-model.md,
contracts/host-api.md, quickstart.md)

Tests come before the code they cover in each story (constitution V). `[P]` = different files, no
dependency on an unfinished task. Paths are from the repository root. Tasks marked **(Q6)** are
built only if the coordinator answers question 6 with yes; otherwise they are removed from this
list.

## Phase 1: Setup

- [ ] T001 Add `packages/domain/src/host/index.ts` (exported from `packages/domain/src/index.ts`) and `packages/contracts/src/host.ts` (exported from its index)

## Phase 2: Foundational (blocks every story)

- [ ] T002 [P] Unit tests in `packages/domain/test/host/host.test.ts`: `guideState` (published → «published», else the completeness), `questionReason` (`not_confident` → `no_info`, `monthly_limit` → `reply_cap`, others → null), `firstSteps` (five flags, four without earnings), `dayWindow(timeZone, now)` (today and tomorrow bounds across midnight and a UTC−6 house)
- [ ] T003 [P] The pure functions of T002 in `packages/domain/src/host/` (`guide-state.ts`, `questions.ts`, `first-steps.ts`, `day-window.ts`)
- [ ] T004 Schema `packages/db/src/schema/host.ts` with `question_resolution` ("`trace_id` uuid PK references agent_trace ON DELETE CASCADE"; "`outcome` IN ('saved', 'discarded')"; "`outcome = 'saved'` OR no section, item or publish"; index `(workspace_id, resolved_at DESC)`; partial FK indexes on `section_id`, `item_id`, `resolved_by`) and **(Q6)** `property_extras_contact` ("at least one of whatsapp_number and email"; the same checks as `workspace_contact`), exported from the schema index; generate `packages/db/migrations/0061_host_daily_screens.sql` (scratchpad copy of the tracked migrations, as in H1)
- [ ] T005 Append to 0061: force RLS, the system policy, the read and insert policies of data-model.md (discard for any member with a role; save only for `app_can_manage_assistant`; the trace's workspace must match), `GRANT SELECT, INSERT` only; **(Q6)** the contact table's policies as `workspace_contact`
- [ ] T006 RLS tests in `packages/db/test/integration/host-screens.test.ts`: another workspace reads nothing and cannot insert; an invitado inserts `discarded` but not `saved`; a second insert for the same trace fails; no UPDATE or DELETE; a trace of workspace A cannot be resolved in workspace B; **(Q6)** an invitado cannot write a house contact
- [ ] T007 [P] Contracts in `packages/contracts/src/host.ts` for every shape of contracts/host-api.md (home, property month, question list and detail, save and discard bodies, requests summary, **(Q6)** extras contact), with the 1–2000 trimmed answer rule
- [ ] T008 [P] Portal unit tests in `apps/portal/test/destinations.test.ts`: the eight entries in order, Ganancias hidden without `earnings.manage`, `inBar` for home, properties and calendar, `currentDestination` for `/properties/{id}/guide/sections/{s}` (properties), `/calendar/stays/{id}` (calendar), `/questions`, `/extras/catalog`
- [ ] T009 The new menu in `apps/portal/components/shell/destinations.ts` (ids home, properties, calendar labelled Estadías, questions, extras, earnings, analytics, settings) and its labels in `packages/i18n/messages/{es,en}.json`; remove the requests and team entries; the settings hub keeps its link to the team page
- [ ] T010 `/start` sends signed-in hosts to `/home` (`apps/portal/components/start-redirect.tsx`); `/requests` → `/extras` in `apps/portal/lib/redirects.ts` with its test in `apps/portal/test/redirects.test.ts`

## Phase 3: User Story 6 + 1 — Menu and Inicio (P1)

**Independent test**: quickstart scenarios 1–3.

- [ ] T011 [P] [US1] API integration tests in `apps/api/test/integration/home.test.ts`: tiles with a stay arriving today, two pending requests, one unanswered and one resolved question, a purchase this month; movements «today» and «tomorrow» in a UTC−6 house around midnight; to-dos (at most three guides then `more_guides`; payout only for owners and admins); steps; invitado gets no `generatedThisMonthCrc` and no payout step or to-do; another workspace 404; at most 8 queries with 50 houses
- [ ] T012 [US1] `monthGenerated(workspaceId, { propertyId? })` in `apps/api/src/money/earnings.service.ts`, used by `read()` for «Generado este mes» so Ganancias and Inicio share it; keep `money-earnings.test.ts` green
- [ ] T013 [US1] `apps/api/src/home/home.{module,controller,service}.ts`: `GET /v1/workspaces/:workspaceId/home` per contracts/host-api.md, role-shaped with `can(role, "earnings.manage")`; register the module
- [ ] T014 [US1] Portal: `apps/portal/app/[locale]/(app)/home/page.tsx` and `apps/portal/components/home/` (`home-screen.tsx` with the four tiles on `.metric-grid`, `arrivals-list.tsx`, `attention-list.tsx`, `steps-progress.tsx` as a horizontal checklist with «N de 5»), es and en texts, empty states; component tests in `apps/portal/test/home-screen.test.tsx` (invitado view, steps hidden when done)

## Phase 4: User Story 2 — Propiedades (P1)

**Independent test**: quickstart scenario 4.

- [ ] T015 [P] [US2] Component tests in `apps/portal/test/property-grid.test.tsx`: chips counts, search by name and by district ignoring accents, «Guía publicada» and «Guía al 60 %», the add tile link, the plan card text
- [ ] T016 [US2] Add the zone (district and canton names from the district code, else the city) to the property list items in `apps/api/src/properties/properties.service.ts` and `packages/contracts/src/properties.ts`, with a test in the existing properties list integration test
- [ ] T017 [US2] `apps/portal/components/properties/` `property-card.tsx`, `filter-chips.tsx` (017 segmented look, C11), `add-tile.tsx` (piedra tile with a plus, C13) and `plan-summary-card.tsx` (workspace plan and replies used, from today's plan and usage read); rebuild `property-list.tsx` as the grid; delete what the grid replaces

## Phase 5: User Story 3 — Propiedad (P1)

**Independent test**: quickstart scenario 5.

- [ ] T018 [P] [US3] API integration tests in `apps/api/test/integration/property-month.test.ts`: opens, answered questions, purchases from this house's stays only, `generatedCrc` only for owners and admins, the month bounds in the house's time zone, a removed or foreign property 404
- [ ] T019 [US3] `GET …/properties/:propertyId/month` in `apps/api/src/properties/property-month.{controller,service}.ts` (uses `monthGenerated` with the property)
- [ ] T020 [US3] `apps/portal/app/[locale]/(app)/properties/[propertyId]/layout.tsx` with `components/properties/property-tabs.tsx`: the seven tabs as an underlined sub-navigation (C10), current from the path, sideways scroll on phones, Estadías to `/calendar?property={id}`; test in `apps/portal/test/property-tabs.test.tsx`
- [ ] T021 [US3] Rebuild Resumen in `apps/portal/app/[locale]/(app)/properties/[propertyId]/page.tsx`: facts with the covered code and step-up «Ver» (none for invitados), `guide-status-card.tsx` (state, blocks, completion, up to three missing items), the property link with copy and QR, `today-stay-card.tsx` (today's stay and its benefits code, or a sentence and a link), `property-month-card.tsx`; delete `AnalyticsCard`, `AssistantCard`, `ExtrasCard` and `PropertyBenefitsCard` where replaced, with their tests and texts
- [ ] T022 [US3] The «Ajustes» tab: `apps/portal/app/[locale]/(app)/properties/[propertyId]/settings/page.tsx` with «Quitar propiedad» (today's `RemovePropertyDialog`, moved from the summary) for owners and admins
- [ ] T023 [P] [US3] **(Q6)** API tests and `GET`/`PUT …/properties/:propertyId/extras-contact` in `apps/api/src/extras/`, and the guest's extras channel resolving the house's contact first (`apps/api/src/workspace-contact/host-contact.ts`, `apps/api/src/guest/extras.service.ts`); the role matrix; the guide's urgent phone unchanged
- [ ] T024 [US3] **(Q6)** The house contact form in the «Ajustes» tab (`components/properties/property-extras-contact.tsx`), showing the workspace's values as the fallback

## Phase 6: User Story 4 — Preguntas (P2)

**Independent test**: quickstart scenario 6.

- [ ] T025 [P] [US4] API integration tests in `apps/api/test/integration/questions.test.ts`: pending and resolved lists, both reasons, the property filter, 90-day window, removed houses left out, pagination; detail with the house's own blocks and `hasUnpublishedChanges`; save with publish (item at the end, guide published, resolution `saved`), save without publish (draft only), save refused by the publish check (nothing saved, 422), a section of another house or a shared block (404), a deleted section (410), `contains_access_code` then `confirmCodes`; discard; `already_resolved` on a second call (and on two concurrent saves); invitado discards but gets 403 on save; another workspace 404; at most 3 queries for a page
- [ ] T026 [US4] `apps/api/src/questions/questions.{module,controller,service}.ts` per contracts/host-api.md: the list and detail queries (research R1, R3), save in one transaction through `GuidesService` item creation and `PublishService.publish` (research R2) with the guide editor's access-code check, discard; `@Idempotent()` on both actions; log ids only
- [ ] T027 [US4] Remove `GET …/analytics/unanswered`, its service method and contract, and `apps/portal/components/analytics/unanswered-list.tsx`; the analytics view's unanswered count links to `/questions`; update the analytics tests
- [ ] T028 [US4] Portal `apps/portal/app/[locale]/(app)/questions/page.tsx` and `components/questions/` (`questions-screen.tsx` with the chips and property filter, `question-card.tsx` closed, open, saving, saved, discarded, with the warning for other unpublished changes, «Guardar en la guía», «Guardar sin publicar», «Descartar», the code warning, reason pills by meaning); invitados see no save; tests in `apps/portal/test/question-card.test.tsx`

## Phase 7: User Story 5 — Extras (P2)

**Independent test**: quickstart scenario 7.

- [ ] T029 [P] [US5] API integration tests in `apps/api/test/integration/requests-summary.test.ts`: counts, approved and rejected, amounts per currency, the Costa Rica month bounds, the role matrix
- [ ] T030 [US5] `GET …/service-requests/summary` in `apps/api/src/extras/` per contracts/host-api.md
- [ ] T031 [US5] Portal `apps/portal/app/[locale]/(app)/extras/page.tsx` (Pedidos) and `extras/catalog/page.tsx` (house select over `PropertyExtras`), segmented tabs; `components/extras/extras-screen.tsx` from `RequestsScreen` (pending oldest first, the decided list, reject with a reason), side cards `ChannelSettingsCard`, `requests-month-card.tsx` and the no-commission note; delete `/requests` and `components/requests/requests-screen.tsx` once replaced; tests in `apps/portal/test/extras-screen.test.tsx`

## Phase 8: Polish and cross-cutting

- [ ] T032 Remove deleted routes from `apps/portal/bundle-budget.json` and `lighthouserc.json`, add the new ones (`/es/home`, `/es/questions`, `/es/extras`, `/es/extras/catalog`, `/es/properties/{id}/settings`); `pnpm knip` green
- [ ] T033 [P] e2e: `e2e/specs/host-home.spec.ts` (landing, tiles, invitado view, axe at 375 and 1280 px), `e2e/specs/host-questions.spec.ts` (save, warning path, discard), `e2e/specs/host-extras.spec.ts` (approve, reject, catalog, `/requests` redirect); update `brand-shell.spec.ts` and any spec that used the old menu or `/requests`
- [ ] T034 [P] Docs: the host menu and screens in `docs/architecture/` where the portal shell is described; SEC-14/16/28 notes for `question_resolution` in `docs/architecture/security.md`, and its retention row; the plan's §5 032 entry notes the split
- [ ] T035 Full gates once before the PR (typecheck, lint, format, unit, int-db, int-api, int-worker, build, knip, lint:rls, the e2e above)
- [ ] T036 Staging check with the coordinator after merge (quickstart «Staging»), synthetic data only

## Dependencies

- Phase 2 blocks every story. US1 needs T012. US3's T019 needs T012. US4 and US5 are independent
  of US1–US3 after Phase 2. Polish comes last.

## Parallel examples

- T002 with T007 and T008; T011, T015, T018, T025 and T029 (tests) once Phase 2 is done.

## Implementation strategy

- Build in order US6+US1, US2, US3, US4, US5, each with its tests first, committing per story.
  One PR for 032a.
