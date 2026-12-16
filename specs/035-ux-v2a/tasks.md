# Tasks: UX V2a, shared components and the High bugs (035)

**Input**: [plan.md](./plan.md), [research.md](./research.md), [data-model.md](./data-model.md),
[contracts/v2a-api.md](./contracts/v2a-api.md). V2b (packages 6–10) is not in this list.

## Phase 1: Setup

- [X] T001 Branch `035-ux-v2a` from `main` (958164e) and `.specify/feature.json` → `specs/035-ux-v2a`; spec with the packages, founder decisions 5 and 8, and questions V2a-1 to V2a-3; the V2 row and section in `docs/plans/commission-network-implementation.md`
- [X] T002 Merge `main` after the B6 copy change (#127) merges, before the build's first push

## Phase 2: Foundational (shared styles and components)

- [X] T003 Buttons in `apps/portal/app/globals.css` (R1): base `.button` gets the secondary look; `.button-danger-quiet` becomes red text with no fill; `.button-small` (36 px) defined; `.button-danger` kept for dialog confirms only
- [X] T004 [P] `apps/portal/components/row-menu.tsx` (R2) with its test in `apps/portal/test/row-menu.test.ts` (menu semantics, keys, Escape returns focus, danger items confirm); `ConfirmProvider` mounted in the admin layout `apps/portal/app/[locale]/(admin)/layout.tsx`
- [X] T005 Segmented controls in `globals.css` (R3): one no-wrap rule for `.segmented` and its link and radio variants, 34 px, white selected pill; delete the per-variant wrap rules (`.preview-modes .segmented`, `.audit-tabs`, `.audit-kinds` wraps)
- [X] T006 [P] `apps/portal/components/filter-bar.tsx` and `.filter-bar` CSS (R4): one wrapping toolbar row; selects 180–280 px on desktop and full width under 600 px
- [X] T007 [P] `shell/page-header.tsx` gains `back` and `actions`; new `shell/back-link.tsx` (R5); content box left-aligned at 70rem with 32/24/16 px padding for host and admin (`main.admin-content` included); test in `apps/portal/test/page-header.test.ts`
- [X] T008 [P] `apps/portal/components/stat-tile.tsx` (`StatTile`, `StatTiles`) and CSS (R6); test in `apps/portal/test/stat-tile.test.ts`
- [X] T009 [P] Money in `apps/portal/lib/provider/format.ts`, already the home of `formatColones` and its 30 callers (R7): `formatColones`, `formatUsd`, `formatMoney`; tests in `apps/portal/test/money.test.ts` («₡4 475», «USD 85», «USD 8,23», en forms); move every caller of `lib/provider/format.ts`, `formatPrice`, the stay page's `money()`, `usdAmount` and `lib/public/plans.ts` `usd()`; delete them
- [X] T010 Tables and list-detail in `globals.css` (R10): one table rule (`.num` right, 48 px rows, in a card); one `.list-detail` layout replacing `.master-detail` and `.audit-master`; `.row-list` for desktop rows

## Phase 3: User Story 1 – one clear action per screen (P1)

- [X] T011 [US1] Compartir: `share/share-screen.tsx`, `share/stays-card.tsx` (one compact «Copiar enlace» + `RowMenu` with regenerate and «Revocar»), `share/stay-message-dialog.tsx`; language toggle off `button-primary`
- [X] T012 [US1] Preguntas row actions secondary in `questions/question-card.tsx` (the group row comes in T036)
- [X] T013 [US1] Extras: `extras/extras-screen.tsx` («Aprobar» secondary per row); `extras/property-extras.tsx` (card opens «Editar»; `RowMenu` with Ocultar, Mover arriba, Mover abajo, Copiar a otras propiedades, Eliminar)
- [X] T014 [US1] Guide editor (an item's «Quitar» is red text at the row's end rather than a menu, since it is its only secondary action): `guide/builder/guide-builder.tsx` («Publicar cambios» filled only with pending changes, else «Publicada ✓»), `guide/builder/more-menu.tsx` rewritten on `RowMenu` (opens downward, «Despublicar» red), `guide/builder/block-editor.tsx`, `guide/item-card.tsx` («Quitar» into the item's menu, red, confirmed), `guide/step-form.tsx`
- [X] T015 [US1] Ajustes, /properties/new, stays and security: `settings/team-card.tsx` («Enviar invitación» secondary), `properties/start-options.tsx` («Subir archivo» secondary), `properties/stays-list.tsx` (actions in `RowMenu`, the inline confirm replaced by `useConfirm`), `security-settings.tsx` (passkey «Quitar» confirmed, red)
- [X] T016 [US1] Admin: `admin/business-detail.tsx` («Sacar de la red» red text, last); every bare `className="button"` checked against the new base look; the public home header button (44 px, not filled) in `apps/portal/components/public/*`
- [X] T017 [US1] Catalog strings for the new menus and labels in `packages/i18n/messages/{es,en}.json`; update `apps/portal/test/{confirm-dialog,guide-builder,question-card,extras-screen}.test.ts` and the e2e specs that click moved actions (`modal-dialogs`, `us5-lifecycle`, `guest-us2`, `guide-us3-publish`, `guide-steps-documents`, `extras-us1`, `admin-businesses`)

## Phase 4: User Story 2 – filters that fit, counts that match (P1)

- [X] T018 [US2] API tests first: `apps/api/test/integration/admin-businesses.test.ts` (counts equal the list with and without `includeDemo`), `admin-accounts`, `admin-collections`, `admin-payouts` (tiles follow the box; bank list, «Pagado» and export stay real only)
- [X] T019 [US2] API: `apps/api/src/admin/businesses.service.ts` and its controller take `includeDemo` for list and counts; `accounts.service.ts` / `packages/db/src/admin/accounts.ts` hide demo accounts unless asked; `collections.service.ts` and `payouts.service.ts` tiles follow it; contracts in `packages/contracts/src/admin.ts`
- [X] T020 [US2] Portal: `admin/demo.tsx` one control and one help text (`admin.demo.help`) in each page's `FilterBar`; Comercios (`admin/businesses-shell.tsx`, status filter in the bar), Cuentas (`admin/accounts-page.tsx`), Cobros, Pagos, Resumen, Compras; `lib/admin/demo.ts` used by all; the «Comercio» select asks with the same flag
- [X] T021 [US2] Compras y auditoría: page tabs in `admin/audit/purchases-audit.tsx`; «Mes», «Comercio», «Código» in the filter bar above the split (`admin/audit/all-filters.tsx`, `all-tab.tsx`)
- [X] T022 [US2] Guide preview «Ver como» as radios on desktop and a select on phone in `guide/preview/preview-modes.tsx`; Ajustes «Tono» at 34 px in `settings/assistant-settings-card.tsx`; update `e2e/specs/guide-preview.spec.ts`

## Phase 5: User Story 3 – know where you are (P2)

- [X] T023 [US3] Every page on `PageHeader`: `calendar-view.tsx`, `stay-view.tsx`, `security-settings.tsx`, `account-settings.tsx`, `security-log.tsx`, `guide-versions.tsx`, `start-options.tsx`, the admin pages; one `BackLink`; catalog back labels lose «‹»; sibling back links removed (`share-screen.tsx`, `poster.tsx`, the property extras page, the Datos page, the preview)
- [X] T024 [US3] Property header and phone tabs: `properties/property-tabs.tsx` (active tab scrolled into view, edge fades), the property layout; test in `apps/portal/test/property-tabs.test.ts`
- [X] T025 [US3] «Más» menus: `app-header.tsx`, `shell/nav-link.tsx` (`aria-haspopup`, `aria-expanded`), `admin/admin-frame.tsx`; «Cuenta» and «Cerrar sesión» in both; tests `shell-nav.test.ts`, `admin-frame.test.ts`; `e2e/specs/brand-shell.spec.ts`
- [X] T026 [US3] «Calendario» everywhere (V2a-1): `workspace.nav.calendar`, `properties.tabs.stays`, back labels; `/properties` header action, filter bar and auto-fill grid (`properties/property-list.tsx`); the 320-px workspace name; the admin sidebar underlines; Pagos' disabled export legible; Cobros' single empty message and disabled export (the 320-px name: the shell shows the logo mark alone under 400 px, since names stay on one line by the founder's 2026-11-23 decision; the «Agregar propiedad» tile gave way to the header action)

## Phase 6: User Story 4 – numbers at a glance (P2)

- [X] T027 [US4] /home on `StatTiles` with «Por hacer» first on phone and both panels above the fold at 1280 (`home/home-view.tsx`); /analytics KPIs with periods (`analytics/analytics-view.tsx`); admin Resumen toolbar and «Pendientes» rows with badges (`admin/summary-view.tsx`); Ganancias, Cobros, Pagos and the provider statement on `StatTile`; delete `.metric*`, `.home-tile*`, `.summary-tiles` CSS
- [X] T028 [US4] Ganancias: the built-up line and `<progress>` in `earnings/earnings-view.tsx` (R8); test in `apps/portal/test/earnings.test.ts`
- [X] T029 [US4] The opens chart: `lib/analytics.ts` `chartGeometry` y ticks and the partial today; `analytics/daily-line-chart.tsx` gridlines, dashed today with its label, point titles, «Ver como tabla»; test in `apps/portal/test/analytics.test.ts`
- [X] T030 [US4] Update `e2e/specs/{analytics,host-home,admin-summary,earnings,admin-collections,admin-payouts}.spec.ts` and `apps/portal/test/{home-screen,admin-summary,admin-collections}.test.ts`

## Phase 7: User Story 5 – dense lists (P2)

- [X] T031 [P] [US5] `packages/domain/src/questions/key.ts` with tests in `packages/domain/test/questions/key.test.ts`
- [X] T032 [US5] API tests first in `apps/api/test/integration/questions.test.ts`: groups (count, houses, order, paging), the group answer (block of the kind in each house, `skipped`, publish, 404 for another account's trace, 403 for an invitado, 409 when resolved meanwhile), bulk discard
- [X] T033 [US5] API: `questions.service.ts` grouped list (SQL key as in data-model.md), `answerGroup`, `discardMany`; controller routes; contracts in `packages/contracts/src/questions.ts`
- [X] T034 [US5] Tables on the one style: Ganancias (`earnings-view.tsx`), Souvenirs (`admin/souvenir-catalog.tsx`), Cuentas (`admin/accounts-page.tsx`), Cobros, Pagos, the provider statement
- [X] T035 [US5] List-detail on `.list-detail`: Comercios (`admin/businesses-shell.tsx`, the empty page), Facturas, Compras, Canjes (`admin/audit/{invoices-tab,all-tab,redemptions}.tsx`); no placeholder with an empty list
- [X] T036 [US5] Preguntas grouped: `questions/questions-screen.tsx` and `questions/question-card.tsx` (group row, «N veces · M casas», checkboxes and «Descartar» with one confirmation, the answer form with a block-kind select); rows on desktop; `e2e/specs/host-questions.spec.ts` with a seeded repeated question
- [X] T037 [US5] Extras requests and Versiones as rows on desktop (`extras/extras-screen.tsx`, `guide/guide-versions.tsx`); Extras requests on phone as a `dl` grid with «Vence» next to the status

## Phase 8: User Story 6 – the reply month in Costa Rica time (P2)

- [X] T038 [US6] Domain tests first in `packages/domain/test/plans/plans.test.ts` and the limits tests: `monthBounds` at the Costa Rica edges; daily keys and resets in Costa Rica time; then `packages/domain/src/plans/index.ts`, `guides/limits.ts`, `properties/limits.ts`
- [X] T039 [US6] SQL in Costa Rica time: `apps/worker/src/jobs/assistant-pipeline.ts` (day and month), `packages/db/src/plan-limits.ts`, `packages/db/src/ai-help.ts`, `packages/db/src/reports/pilot.ts`; `plan-usage-tick.ts` emails without «UTC»; tests in the worker's assistant-pipeline and plan-usage-tick integration tests and `packages/db/test/integration/pilot-report.test.ts`
- [X] T040 [US6] H14 and the banner show the date only in Costa Rica time (`settings/plan-card.tsx`, `plan/plan-usage-banner.tsx`, `lib/plan.ts`); `apps/api/test/integration/plans.test.ts` (`resetsAt`); `e2e/specs/plan-us4.spec.ts` («Se renuevan el 1 de»)

## Phase 9: User Story 7 – admin at 390 px, and the checks (P3)

- [X] T041 [US7] `e2e/specs/layout-sweep.spec.ts` (R13) over host and admin routes at 390, 1280 and 1440 px; fix what it finds on admin at 390 (list-detail views, toolbars, tables)
- [X] T042 axe on the changed pages at 390 and 1280 px in `e2e/specs/a11y.spec.ts`; `desktop-layout.spec.ts` updated (done in `layout-sweep.spec.ts`, which visits every host and admin route and runs axe at 390 and 1280 px; `desktop-layout.spec.ts` follows the `list-detail` names)

## Phase 10: Polish

- [X] T043 Delete replaced code (plan §2.2): old CSS rules, `MoreMenu`'s own styles, the money helpers, unused catalog keys; `pnpm knip` green
- [X] T044 Fast gates (typecheck, lint, knip, prettier, i18n tests), the changed-area tests, the portal build and `pnpm bundle:check`, the e2e specs in quickstart.md
- [X] T045 Docs: `docs/ux/design-system.md` (buttons, row menu, segmented, filter bar, stat tile, money, tables, list-detail), the review findings closed in V2a listed in the PR; status note and memory

## Phase 11: Follow-ups from the staging check and the #128 review

- [X] T046 [US2] Souvenirs gets «Incluir demo» (FR-012): `souvenirListQuerySchema` in `packages/contracts/src/admin.ts`; `admin/souvenirs.{controller,service}.ts` lists demo shops only when ticked; `apps/api/test/integration/demo-exclusions.test.ts`; `admin/souvenir-catalog.tsx` with `AdminFilters` and the chip gap (`.souvenir-shop`)
- [X] T047 [US4] Analítica: «Preguntas sin respuesta» names its period (`analytics/analytics-view.tsx`); `e2e/specs/analytics.spec.ts`
- [X] T048 [US2] Compras y auditoría: the «Código» hint on the label's line and the code error under the row (`admin/audit/all-filters.tsx`, `.audit-code-label`); the three boxes line up in `e2e/specs/layout-sweep.spec.ts`
- [X] T049 [US5] Extras requests on a phone: status and «Vence» under the title (`.request-state` in `globals.css`); `e2e/specs/extras-us3.spec.ts`
- [X] T050 [US5] Preguntas: a settled question leaves the selection; bulk discard errors (`questions/questions-screen.tsx`, `questions.bulk.{alreadyResolved,failed}`); tap area and selection checks in `e2e/specs/host-questions.spec.ts`; the en pilot note uses a straight apostrophe (#127 NIT)
