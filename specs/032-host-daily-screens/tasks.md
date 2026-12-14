# Tasks: Host daily screens (032a)

**Input**: `specs/032-host-daily-screens/` (plan.md, spec.md, research.md, data-model.md,
contracts/host-api.md, quickstart.md)

Tests come before the code they cover in each story (constitution V). `[P]` = different files, no
dependency on an unfinished task. Paths are from the repository root. Tasks marked **(Q6)** build the
per-house extras contact, confirmed by the founder on 2026-12-11.

## Phase 1: Setup

- [X] T001 Add `packages/domain/src/host/index.ts` (exported from `packages/domain/src/index.ts`) and `packages/contracts/src/host.ts` (exported from its index)

## Phase 2: Foundational (blocks every story)

- [X] T002 [P] Unit tests in `packages/domain/test/host/host.test.ts`: `guideState` (published → «published», else the completeness), `questionReason` (`not_confident` → `no_info`, `monthly_limit` → `reply_cap`, others → null), `firstSteps` (five flags, four without earnings), `dayWindow(timeZone, now)` (today and tomorrow bounds across midnight and a UTC−6 house)
- [X] T003 [P] The pure functions of T002 in `packages/domain/src/host/` (`guide-state.ts`, `questions.ts`, `first-steps.ts`, `day-window.ts`)
- [X] T004 Schema `packages/db/src/schema/host.ts` with `question_resolution` ("`trace_id` uuid PK references agent_trace ON DELETE CASCADE"; "`outcome` IN ('saved', 'discarded')"; "`outcome = 'saved'` OR no section, item or publish"; index `(workspace_id, resolved_at DESC)`; partial FK indexes on `section_id`, `item_id`, `resolved_by`) and **(Q6)** `property_extras_contact` ("at least one of whatsapp_number and email"; the same checks as `workspace_contact`), exported from the schema index; generate `packages/db/migrations/0061_host_daily_screens.sql` (scratchpad copy of the tracked migrations, as in H1)
- [X] T005 Append to 0061: force RLS, the system policy, the read and insert policies of data-model.md (discard for any member with a role; save only for `app_can_manage_assistant`; the trace's workspace must match), `GRANT SELECT, INSERT` only; **(Q6)** the contact table's policies as `workspace_contact`
- [X] T006 RLS tests in `packages/db/test/integration/host-screens.test.ts`: another workspace reads nothing and cannot insert; an invitado inserts `discarded` but not `saved`; a second insert for the same trace fails; no UPDATE or DELETE; a trace of workspace A cannot be resolved in workspace B; **(Q6)** an invitado cannot write a house contact
- [X] T007 [P] Contracts in `packages/contracts/src/host.ts` for every shape of contracts/host-api.md (home, property month, question list and detail, save and discard bodies, requests summary, **(Q6)** extras contact), with the 1–2000 trimmed answer rule
- [X] T008 [P] Portal unit tests in `apps/portal/test/shell-nav.test.ts`: the eight entries in order, Ganancias hidden without `earnings.manage`, `inBar` for home, properties and calendar, `currentDestination` for `/properties/{id}/guide/sections/{s}` (properties), `/calendar/stays/{id}` (calendar), `/questions`, `/extras/catalog`
- [X] T009 The new menu in `apps/portal/components/shell/destinations.ts` (ids home, properties, calendar labelled Estadías, questions, extras, earnings, analytics, settings) and its labels in `packages/i18n/messages/{es,en}.json`; remove the requests and team entries; the settings hub keeps its link to the team page
- [X] T010 `/start` sends signed-in hosts to `/home` (`apps/portal/components/start-redirect.tsx`); `/requests` → `/extras` in `apps/portal/lib/redirects.ts` with its test in `apps/portal/test/redirects.test.ts`

## Phase 3: User Story 6 + 1 — Menu and Inicio (P1)

**Independent test**: quickstart scenarios 1–3.

- [X] T011 [P] [US1] API integration tests in `apps/api/test/integration/home.test.ts`: tiles with a stay arriving today, two pending requests, one unanswered and one resolved question, a purchase this month; movements «today» and «tomorrow» in a UTC−6 house around midnight; to-dos (at most three guides then `more_guides`; payout only for owners and admins); steps; invitado gets no `generatedThisMonthCrc` and no payout step or to-do; another workspace 404; at most 8 queries with 50 houses
- [X] T012 [US1] `monthGenerated(workspaceId, { propertyId? })` in `apps/api/src/money/earnings.service.ts`, used by `read()` for «Generado este mes» so Ganancias and Inicio share it; keep `money-earnings.test.ts` green
- [X] T013 [US1] `apps/api/src/home/home.{module,controller,service}.ts`: `GET /v1/workspaces/:workspaceId/home` per contracts/host-api.md, role-shaped with `can(role, "earnings.manage")`; register the module
- [X] T014 [US1] Portal: `apps/portal/app/[locale]/(app)/home/page.tsx` and `apps/portal/components/home/` (`home-screen.tsx` loads the summary; `home-view.tsx` has the four tiles on `.metric-grid`, the arrivals and departures, «Por hacer» and the first steps with «N de M», hidden when all are done), es and en texts, empty states; component tests in `apps/portal/test/home-screen.test.ts` (invitado view, steps hidden when done)

## Phase 4: User Story 2 — Propiedades (P1)

**Independent test**: quickstart scenario 4.

- [X] T015 [P] [US2] Component tests in `apps/portal/test/property-grid.test.ts`: chips counts, search by name and by district ignoring accents, «Guía publicada» and «Guía al 60 %», the add tile link, the plan card text
- [X] T016 [US2] Add the zone (district and canton names from the district code, else the city) to the property list items in `apps/api/src/properties/properties.service.ts` and `packages/contracts/src/properties.ts`, with a test in the existing properties list integration test
- [X] T017 [US2] `apps/portal/components/properties/` `property-card.tsx` and `plan-summary-card.tsx` (workspace plan and replies used, from today's plan and usage read), `apps/portal/lib/property-grid.ts` (search and chips); `property-list.tsx` rebuilt as the grid with the chips (017 segmented look, C11) and the add tile (piedra tile with a plus, C13); what the grid replaces deleted

## Phase 5: User Story 3 — Propiedad (P1)

**Independent test**: quickstart scenario 5.

- [X] T018 [P] [US3] API integration tests in `apps/api/test/integration/host-month.test.ts`: opens, answered questions, purchases from this house's stays only, `generatedCrc` only for owners and admins, the month bounds in the house's time zone, a removed or foreign property 404
- [X] T019 [US3] `GET …/properties/:propertyId/month` in `apps/api/src/properties/property-month.{controller,service}.ts` (uses `monthGenerated` with the property)
- [X] T020 [US3] `apps/portal/app/[locale]/(app)/properties/[propertyId]/layout.tsx` with `components/properties/property-tabs.tsx` and `lib/property-tabs.ts`: the seven tabs as an underlined sub-navigation (C10), current from the path, sideways scroll on phones, Estadías to `/calendar?propertyId={id}`; test in `apps/portal/test/property-tabs.test.ts`
- [X] T021 [US3] Rebuild Resumen in `apps/portal/app/[locale]/(app)/properties/[propertyId]/page.tsx`: facts with the covered code and step-up «Ver» (none for invitados), and `property-summary-cards.tsx` (loaded by `property-summary-aside.tsx`): the guide card (state, blocks, completion, up to three missing items, the assistant test link), the property link with copy and QR, «Estadía de hoy» (today's stay with its channel, guests and benefits code, or a sentence and a link), «Este mes en {casa}»; `AnalyticsCard`, `ExtrasCard` and `PropertyBenefitsCard` deleted with their texts; tests in `apps/portal/test/property-tabs.test.ts`
- [X] T022 [US3] The «Ajustes» tab: `apps/portal/app/[locale]/(app)/properties/[propertyId]/settings/page.tsx` with `components/properties/property-settings.tsx` and «Eliminar propiedad» (today's `RemovePropertyDialog`, moved from the summary) for owners and admins
- [X] T023 [P] [US3] **(Q6)** API tests and `GET`/`PUT …/properties/:propertyId/extras-contact` in `apps/api/src/extras/`, and the guest's extras channel resolving the house's contact first (`apps/api/src/workspace-contact/host-contact.ts`, `apps/api/src/guest/extras.service.ts`); the role matrix; the guide's urgent phone unchanged
- [X] T024 [US3] **(Q6)** The house contact form in the «Ajustes» tab (`components/properties/property-extras-contact.tsx`), showing the workspace's values as the fallback

## Phase 6: User Story 4 — Preguntas (P2)

**Independent test**: quickstart scenario 6.

- [X] T025 [P] [US4] API integration tests in `apps/api/test/integration/questions.test.ts`: pending and resolved lists, both reasons, the property filter, 90-day window, removed houses left out, pagination; detail with the house's own blocks and `hasUnpublishedChanges`; save with publish (item at the end, guide published, resolution `saved`), save without publish (draft only), save refused by the publish check (nothing saved, 422), a section of another house or a shared block (404), a deleted section (410), `contains_access_code` then `confirmCodes`; discard; `already_resolved` on a second call (and on two concurrent saves); invitado discards but gets 403 on save; another workspace 404; at most 3 queries for a page
- [X] T026 [US4] `apps/api/src/questions/questions.{module,controller,service}.ts` per contracts/host-api.md: the list and detail queries (research R1, R3), save in one transaction through `GuidesService` item creation and `PublishService.publish` (research R2) with the guide editor's access-code check, discard; `@Idempotent()` on both actions; log ids only
- [X] T027 [US4] Remove `GET …/analytics/unanswered`, its service method and contract, and `apps/portal/components/analytics/unanswered-list.tsx`; the analytics view's unanswered count links to `/questions`; update the analytics tests
- [X] T028 [US4] Portal `apps/portal/app/[locale]/(app)/questions/page.tsx` and `components/questions/` (`questions-screen.tsx` with the chips and property filter, `question-card.tsx` closed, open, saving, saved, discarded, with the warning for other unpublished changes, «Guardar en la guía», «Guardar sin publicar», «Descartar», the code warning, reason pills by meaning); invitados see no save; tests in `apps/portal/test/question-card.test.ts`

## Phase 7: User Story 5 — Extras (P2)

**Independent test**: quickstart scenario 7.

- [X] T029 [P] [US5] API integration tests in `apps/api/test/integration/host-month.test.ts`: counts, approved and rejected, amounts per currency, the Costa Rica month bounds, the role matrix
- [X] T030 [US5] `GET …/service-requests/summary` in `apps/api/src/extras/` per contracts/host-api.md
- [X] T031 [US5] Portal `apps/portal/app/[locale]/(app)/extras/page.tsx` (Pedidos) and `extras/catalog/page.tsx` (`extras-catalog.tsx`, a house select over `PropertyExtras`), segmented tabs (`extras-tabs.tsx`); `components/extras/extras-screen.tsx` from `RequestsScreen` (pending oldest first, the decided list newest first through the list's new `waiting` and `decided` filters, reject with a reason), side cards `ChannelSettingsCard` (moved to `components/extras/`), `requests-month-card.tsx` and the no-commission note; `/requests` and `components/requests/requests-screen.tsx` deleted; tests in `apps/portal/test/extras-screen.test.ts` and `apps/api/test/integration/host-month.test.ts`

## Phase 8: Polish and cross-cutting

- [X] T032 Remove deleted routes from `apps/portal/bundle-budget.json`, add the new ones (`/es/home`, `/es/questions`, `/es/extras`, `/es/extras/catalog`, `/es/properties/{id}/settings`), and the new landing `/es/home` to `lighthouserc.json`; `pnpm knip` green
- [X] T033 [P] e2e: `e2e/specs/host-home.spec.ts` (landing, tiles, axe at 375 and 1280 px; the invitado view is in the API and unit tests), `e2e/specs/host-questions.spec.ts` (save, warning path, discard), `e2e/specs/host-extras.spec.ts` (catalog, `/requests` redirect, side cards; approve and reject stay in `extras-us3`); update `brand-shell.spec.ts` and any spec that used the old menu, the old summary or `/requests`
- [X] T034 [P] Docs: the host menu and a house's tabs in `docs/architecture/overview.md`; §1.2 in `docs/architecture/security.md` for `question_resolution` and `property_extras_contact` (SEC-14, SEC-16, SEC-28, retention) and the invitado row of §5; the plan's §5 032 entry notes the split
- [X] T035 Full gates once before the PR (typecheck, lint, format, unit, int-db, int-api, int-worker, build, knip, lint:rls, and all 80 e2e specs)
- [X] T036 Staging check with the coordinator after merge (quickstart «Staging»), synthetic data only
  - Day 1 (2026-12-14), read-only half, in quickstart.md: one fail (the Resumen's guide score) and two from T039, fixed in #102.
  - Day 2 (2026-12-14), write half and re-check on 56acf5f: all pass.

## Dependencies

- Phase 2 blocks every story. US1 needs T012. US3's T019 needs T012. US4 and US5 are independent
  of US1–US3 after Phase 2. Polish comes last.

## Parallel examples

- T002 with T007 and T008; T011, T015, T018, T025 and T029 (tests) once Phase 2 is done.

## Implementation strategy

- Build in order US6+US1, US2, US3, US4, US5, each with its tests first, committing per story.
  One PR for 032a.
