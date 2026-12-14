# Tasks: Host portal v2, finish (032c)

**Input**: Design documents from `/specs/032c-host-portal-v2-finish/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/host-api.md,
quickstart.md

**Tests**: The constitution (V) requires them. Each story's tests come before its code.

## Phase 1: Setup

- [x] T001 Confirm the branch `032c-host-portal-v2-finish` from main `d2041c4` and `specs/032c-host-portal-v2-finish` in `.specify/feature.json`.

---

## Phase 2: Foundational

No shared prerequisite. Each story stands on today's code. Order matters in one place: US4's
dialog replaces confirms in files that US2 moves, so US2 goes first.

---

## Phase 3: User Story 1 - See what the guide and the network bring (P1) 🎯 MVP

**Goal**: Analítica shows the guide's value, opens per day, the network and the top businesses,
with house and period filters. «Tus ganancias» is for owners and admins only.

**Independent Test**: quickstart scenarios 1–3.

### Tests for User Story 1

- [x] T002 [US1] Rewrite `apps/api/test/integration/analytics.test.ts` for the new summary (contracts/host-api.md):
  - **guideValue**: `stays` counts active stays checked in during the period; `staysOpened`; `stayOpens` counts stay-link opens only; `questions`; `answered` (answered + pointer); `unanswered` (`not_confident` + `monthly_limit`).
  - **opensByDay**: every day of the period, zeros included.
  - **network**:
    - a cancelled purchase is excluded;
    - a corrected purchase counts its current total;
    - `savedCrc` equals Σ(total − `guestPaysCrc`);
    - `earningsCrc` includes a correction earned in the period;
    - the house filter goes through `benefit_code → stay`;
    - a removed house sets `scope.removed`.
  - **topBusinesses**: at most 5, by count, then name.
  - **Roles**: an agent's response has no `earningsCrc` key; owner and admin get it.
  - **Refusals**: 422 for a bad period or an unknown key; a 404 with a log entry for another workspace's house.
- [x] T003 [P] [US1] Update `apps/api/test/integration/security-review-010.test.ts`, `cross-tenant.test.ts` (analytics block) and `demo-seed.test.ts` (line ~204) to the new shape. Replace the old assertion that the JSON has no `/commission|amount|price/i` with: no guest text, no codes, no purchase ids.
- [x] T004 [P] [US1] Extend `apps/api/test/integration/analytics.perf.test.ts`: seed 5,000 purchases and their earnings next to the 27k traces. The workspace summary over 90 days stays ≤ 500 ms.
- [x] T005 [P] [US1] Portal helper tests in `apps/portal/test/analytics.test.ts` for `apps/portal/lib/analytics.ts`:
  - opens per booking (`—` when there are no stays), answered %;
  - the busiest day;
  - the chart's points and five date ticks for 7, 30 and 90 days;
  - parsing the filters from search params (bad values fall back to 30 days and all houses).

### Implementation for User Story 1

- [x] T006 [US1] Contract `packages/contracts/src/analytics.ts`:
  - the new `AnalyticsSummary` (`guideValue`, `opensByDay`, `network` with optional `earningsCrc`, `topBusinesses`, `topics`, `requests`, `scope.removed`);
  - remove `PeriodCount`, `AnalyticsPropertyRow`, `AnalyticsReasonKey` and the escalation fields;
  - the query schema is unchanged.
- [x] T007 [P] [US1] Domain `packages/domain/src/analytics/index.ts`:
  - remove the previous-period, comparability and escalation-reason helpers that nothing uses after T008;
  - keep the period bounds and `questionOutcome`;
  - update `packages/domain/test/analytics/analytics.test.ts`.
- [x] T008 [US1] API `apps/api/src/analytics/analytics.service.ts`: guide value, opens by day (zero-filled), topics and requests, current period only, under RLS in the request transaction. Delete the per-house rows and every previous-period query.
- [x] T009 [US1] API `apps/api/src/analytics/network-analytics.reader.ts`:
  - **purchases**: read with the system handle (`DB_HANDLE`), always filtered by `workspace_id`, Costa Rica days on `received_at`, `cancelled_at IS NULL`, and the optional house through `benefit_code.stay_id → stay.property_id`;
  - **sums**: computed with `guestPaysCrc` from `@guidesk/domain`;
  - **top 5 businesses**: with names;
  - **earnings**: Σ `host_earning.amount_crc` over the Costa Rica days, read in the request transaction, only when `can(role, "earnings.manage")`.
  Wire it into `analytics.module.ts`, and pass the caller's role from `analytics.controller.ts`.
- [x] T010 [P] [US1] Strings in `packages/i18n/messages/es.json` and `en.json` (`analytics.*`):
  - **add**: the filters, «Valor de la guía», «Aperturas por reserva», «{x} de {y} estadías abrieron la guía», «Sin estadías en este periodo», «Preguntas respondidas», «Preguntas sin respuesta», «Aperturas de la guía por día», the chart summary and table captions, «Red de comercios», the four tiles, «Comercios donde más compran tus huéspedes», and the empty states;
  - **remove**: the strings for comparisons, escalations, outcome bars and the table.
- [x] T011 [US1] Portal `apps/portal/components/analytics/daily-line-chart.tsx`:
  - an inline SVG in a `viewBox`, with a terracotta line, points and five date labels;
  - a visible summary (total and busiest day);
  - a visually hidden `<table>` of date and opens;
  - the SVG is `aria-hidden`.
  Add the styles to `apps/portal/app/globals.css`, next to `.metric-grid`.
- [x] T012 [US1] Portal `apps/portal/components/analytics/analytics-view.tsx`, rewritten for H13:
  - **filters**: a house `<select>` (all, then each house from the properties list, plus a removed house when chosen) and a period `<select>`, both kept in the URL with `router.replace`;
  - **sections** in the spec's order: tiles in `.metric-grid` (2 × 2 on a phone), the chart, the network tiles (no «Tus ganancias» unless the field is present), `BarList` for the businesses, the topics, and the requests;
  - **empty states**;
  - only the latest request's result is shown.
  Delete `change.tsx` and `property-table.tsx`. Update `apps/portal/lib/analytics.ts`.
- [x] T013 [US1] Remove the house analytics route `apps/portal/app/[locale]/(app)/properties/[propertyId]/analytics/page.tsx`:
  - add the redirect to `/:locale/analytics?propertyId=:propertyId` in `apps/portal/lib/redirects.ts`;
  - point «Ver analítica» in `apps/portal/components/properties/property-summary-cards.tsx` to it;
  - update `apps/portal/lib/property-tabs.ts`, `apps/portal/test/property-tabs.test.ts`, `apps/portal/test/redirects.test.ts` and `apps/portal/bundle-budget.json` (drop the route).
- [x] T014 [US1] e2e:
  - replace `e2e/specs/analytics-us1.spec.ts` and `analytics-us3.spec.ts` with `e2e/specs/analytics.spec.ts`, covering quickstart scenarios 1–3: the seeded numbers, the invitado without «Tus ganancias», the filters in the URL, and the redirect;
  - seed purchases through the existing e2e helpers;
  - update the analytics routes in `e2e/specs/a11y.spec.ts`.

**Checkpoint**: Analítica is complete and tested by itself.

---

## Phase 4: User Story 2 - Manage the assistant, plan and team on one page (P1)

**Goal**: «Ajustes» is one page with Asistente, Plan and Equipo, plus the Cuenta and Seguridad
rows. The workspace actions are in Cuenta, and the old routes redirect.

**Independent Test**: quickstart scenarios 4–5.

### Tests for User Story 2

- [x] T015 [P] [US2] API role matrix in `apps/api/test/integration/settings-roles.test.ts`:
  - an agent gets 403 on `PUT /assistant`, `PUT /contact`, `PATCH/DELETE /members/:id` and `POST/DELETE /invitations…`, and on `GET /plan`;
  - an agent may `GET /assistant` and `GET /contact`;
  - an admin gets 403 on ownership transfer, workspace delete and restore.
  This pins today's rules for the merged page (AC-SEC-007, AC-SEC-008).
- [x] T016 [P] [US2] Portal tests:
  - `apps/portal/test/redirects.test.ts`: the four settings redirects with their hash destinations;
  - `apps/portal/test/shell-nav.test.ts`: `/settings` and `/settings/account` still resolve to «Ajustes».
- [x] T017 [P] [US2] Update the email-link expectations in `apps/api/test/integration/locked-fields*.test.ts`: the security-log link stays, and the members link becomes `/settings#equipo`.

### Implementation for User Story 2

- [x] T018 [US2] `apps/portal/components/settings/assistant-settings-card.tsx`, from `assistant/assistant-settings-form.tsx` and the fields of `extras/channel-settings-card.tsx`:
  - «Tono» as a radio group styled as a two-option segmented control;
  - «Instrucciones» with today's limit, counter and issues;
  - «Contactos»: urgent phone, WhatsApp and email with their switches;
  - «A quién avisar»;
  - the note;
  - one «Guardar» that sends `PUT /assistant`, then `PUT /contact`. Each conflict or validation error is shown at its fields, and the input is kept.
  It is read-only when `!canManage`.
- [x] T019 [P] [US2] `apps/portal/components/settings/plan-card.tsx`, from `plan/plan-view.tsx`:
  - the plan name, the AI-replies bar, houses and seats, top-ups and the renewal date;
  - «Detalles del plan» as `<details>`, with what counts as a reply and how to change the plan.
  Owners and admins only.
- [x] T020 [P] [US2] `apps/portal/components/settings/team-card.tsx`, from `members-settings.tsx`: invite, members, invitations and step-ups as today, plus the invitado note. Owners and admins only.
- [x] T021 [US2] `apps/portal/components/settings/settings-view.tsx` and `apps/portal/app/[locale]/(app)/settings/page.tsx`:
  - the header, the three cards with ids `asistente`, `plan` and `equipo` (two columns on a desktop, stacked on a phone), and the «Cuenta ›» and «Seguridad ›» rows;
  - a pending-deletion banner that links to `/settings/account#espacio`.
  Add the styles to `globals.css`.
- [x] T022 [US2] «Espacio de trabajo» in `apps/portal/app/[locale]/(app)/settings/account/page.tsx`: render today's `WorkspaceSettings` (without `AssistantCard`) in a section with `id="espacio"`, under `AccountSettings`. Keep its roles, step-ups and the unpaid-earnings warning.
- [x] T023 [US2] Delete:
  - the pages `settings/assistant/page.tsx`, `settings/plan/page.tsx`, `settings/members/page.tsx` and `settings/workspace/page.tsx`;
  - `apps/portal/components/assistant/assistant-card.tsx`, `assistant/assistant-settings-form.tsx`, `plan/plan-view.tsx` and `members-settings.tsx` (moved in T018–T020);
  - the hub's icon-card markup and its strings.
  Update `apps/portal/bundle-budget.json`.
- [x] T024 [US2] Redirects and links:
  - add `/settings/assistant` → `/settings#asistente`, `/settings/plan` → `/settings#plan`, `/settings/members` → `/settings#equipo` and `/settings/workspace` → `/settings/account#espacio` in `apps/portal/lib/redirects.ts`;
  - update the links in `plan/plan-usage-banner.tsx`, `plan/plan-link.tsx`, `properties/plan-summary-card.tsx`, `properties/property-list.tsx`, `invitation-accept.tsx` and `security-settings.tsx`, and every other `"/settings/(plan|assistant|members|workspace)"` in `apps/portal`;
  - update the email links in `apps/api/src/locked-fields/locked-fields.service.ts`.
- [x] T025 [US2] Extras: `apps/portal/components/extras/channel-settings-card.tsx` becomes a read-only summary (which channels are on) with «Cambiar en Ajustes ›» to `/settings#asistente`.
- [x] T026 [P] [US2] Strings in `es.json` and `en.json` (`settings.*`, `team.*`, `assistant.*`, `extras.*`): the page subtitle, the card titles, «Cercano»/«Formal», «Contactos», «Detalles del plan», the invitado note, «Espacio de trabajo» and «Cambiar en Ajustes ›». Remove the hub descriptions and sections that are no longer used.
- [x] T027 [US2] e2e:
  - add `e2e/specs/settings.spec.ts` for quickstart scenarios 4–5: the owner's save, invite and redirects; the invitado's read-only view;
  - update `a11y.spec.ts`, `desktop-layout.spec.ts`, `plan-us1.spec.ts`, `plan-us4.spec.ts`, `settings-us3.spec.ts`, `settings-us4.spec.ts`, `chat-us4.spec.ts`, `brand-shell.spec.ts`, `earnings.spec.ts`, `us5-lifecycle.spec.ts`, `us3-invitations.spec.ts`, `us4-switching.spec.ts`, `requests-channel-settings.spec.ts`, and the team-setup steps in `guide-us2-locked.spec.ts`, `photos.spec.ts`, `properties-us1-blank.spec.ts` and `house-data.spec.ts`.

**Checkpoint**: «Ajustes» is one page. Every old address lands on the right card.

---

## Phase 5: User Story 3 - Preview the whole guest page (P2)

**Goal**: the preview renders the real guest page for each view, language and content. It
carries no code values and no live Benefits code, and it records nothing.

**Independent Test**: quickstart scenario 6.

### Tests for User Story 3

- [x] T028 [US3] Rewrite `apps/api/test/integration/guide-preview.test.ts` and `guide-preview-views.test.ts` for the new `GuidePreview` wrapping `GuestGuide`:
  - draft, published and version content;
  - es and en;
  - the three views;
  - `benefits` is `null` for an unlisted house and the `EJEMPLO` sample for a listed one;
  - the keybox and gate code strings appear nowhere in the JSON;
  - a public Wi-Fi password is present;
  - no `guide_open_daily`, `guide_session` or reveal row is written, and the reply count is unchanged;
  - 404 for another workspace's house; an agent may read.
- [x] T029 [P] [US3] Package tests in `packages/guest-ui/test/states.test.tsx`:
  - with `state` set to `inside`, `public` or `ended`, the code slots, stay card and out-of-stay note render their final text;
  - with no `state`, the markup equals today's placeholders.
- [x] T030 [P] [US3] Portal tests:
  - `apps/portal/test/guide-preview.test.ts`: `previewTarget(href)` maps a block link to the section, the home link to the home, and Maps, Waze, Uber and `wa.me` links to "external"; everything else maps to "inert";
  - `apps/portal/test/csp.test.ts`: `isMapFramePath` matches only `/{locale}/properties/{id}/guide/preview`, and only that route gets `frame-src https://www.google.com`, with no Maps script origins;
  - a test for the stylesheet route handler: `text/css` and a long cache.

### Implementation for User Story 3

- [x] T031 [US3] Create `packages/guest-ui` (`package.json` with `@guidesk/guest-ui`, the `tsconfig`s, `vitest.config.ts`, `eslint` and the turbo build). Then:
  - move `apps/guide/src/components/*`, `apps/guide/src/i18n.ts` (as `createGuestTranslator(locale, messages)` plus the `Translate` type), the bodies of `HomePage` and `SectionPage` (as `GuestHome` and `GuestSection`), and the bar, tab bar and footer (as `GuestFrame`, without `<html>`) into `packages/guest-ui/src/`;
  - move `apps/guide/styles/guide.css` to `packages/guest-ui/styles/guide.css`, with `scripts/build-styles.ts` writing `dist/styles.js` that exports the CSS text;
  - add the optional `state` prop (R2).
  Dependencies are `react`, `use-intl`, `@guidesk/contracts`, `@guidesk/domain` and `@guidesk/ui`, at the guide app's versions.
- [x] T032 [US3] Update `apps/guide`:
  - `Layout` keeps the document shell and wraps `GuestFrame`;
  - `handler.tsx` and the pages import from `@guidesk/guest-ui`;
  - `src/i18n.ts` keeps the static catalogs and calls `createGuestTranslator`;
  - `scripts/build-assets.ts` reads the CSS from the package;
  - the test imports are updated.
  `pnpm --filter @guidesk/guide test` and `size:check` must pass, with the HTML otherwise unchanged.
- [x] T033 [US3] Contract: in `packages/contracts/src/guides.ts`, `GuidePreview` becomes `{source, version, guidePublished, languages, language, view, guide: GuestGuide}`. Remove `propertyName`, `sections`, `lockedFields` and `checkIn` from it.
- [x] T034 [US3] API:
  - extract `toGuest()` from `apps/api/src/guest/guest-guide.service.ts` into `guest-guide.builder.ts`, shared by the guest route and the preview;
  - add `BenefitsReadService.showsCard(workspaceId, propertyId)` (listed and a country with offers);
  - `PublishService.preview` returns the new `GuidePreview`, with the sample `CodeState` (`code: "EJEMPLO"`, `validUntil` 3 days ahead, `qr` from `apps/api/src/benefits/qr.ts`);
  - delete `previewCheckIn` and the code that only the old shape used.
- [x] T035 [US3] Portal frame `apps/portal/components/guide/preview/guest-frame.tsx`:
  - an `iframe` with no `src`;
  - on load: set `lang` and the `body` class, and add `<link rel=stylesheet href="/{locale}/guest-ui.css?v={hash}">`;
  - `createPortal(<GuestHome|GuestSection …/>, frameDocument.body)`;
  - one click listener that uses `previewTarget` (`noopener` for external links);
  - the frame's title is «Vista previa de la guía»;
  - phone width on a phone, a 390 px phone frame on a desktop.
- [x] T036 [US3] Portal wiring:
  - `apps/portal/components/guide/guide-preview.tsx` renders `GuestFrame` with the response, the view's state and the section state;
  - `PreviewModes` keeps «Ver como», the language and «Contenido»;
  - `TestChat` stays beside the frame;
  - `app/[locale]/(app)/properties/[propertyId]/guide/preview/page.tsx` passes the chosen language's guest catalog and `mapsKeyOf(process.env.GOOGLE_MAPS_API_KEY)`.
  Delete `preview/preview-article.tsx`, `PreviewCheckIn` and `apps/portal/lib/guide/preview-messages.ts`, along with their strings if they are unused.
- [x] T037 [US3] Stylesheet and CSP:
  - the route handler `apps/portal/app/[locale]/guest-ui.css/route.ts` serves `@guidesk/guest-ui/styles`;
  - `apps/portal/lib/csp.ts` adds `isMapFramePath` and a `mapFrame` option that adds `frame-src https://www.google.com`;
  - `apps/portal/proxy.ts` uses it, and its matcher lets the CSS route through.
- [x] T038 [P] [US3] Docs: add the preview route to `docs/architecture/adr/0011-google-maps-recorded-third-party-exception.md` and to SEC-29 in `docs/architecture/security.md`. Note that founder Q1 is pending, and fix the ADR's `referrerpolicy` note to match the code.
- [x] T039 [US3] e2e `e2e/specs/guide-preview.spec.ts`, for quickstart scenario 6:
  - the three views against their texts;
  - open a tile and come back;
  - no keybox code in the frame's DOM;
  - the house's opens unchanged through the API;
  - the map frame present for a house with a pin;
  - English.
  Also run axe on the preview in `a11y.spec.ts`. Check the portal bundle budget for the preview route.
  *As built:* CI and e2e have no Maps key, so the spec checks the preview's CSP header and the
  no-key fallback (address and pills); the guide's page test covers the frame with a key. That
  looking records no open is checked at the API (T028). The preview route first measured 201 KB
  gzip: guest-ui pulled zod in through the contracts index. The document text helpers moved to
  `@guidesk/contracts/document-text` and the two Benefits constants to `@guidesk/contracts/values`,
  and the route is 160.9 KB.

**Checkpoint**: the preview shows the guest page itself and is safe.

---

## Phase 6: User Story 4 - A builder that tells the truth (P3)

**Goal**: the app's own dialog, a real «cambios sin publicar», and stored scores in step.

**Independent Test**: quickstart scenario 7.

### Tests for User Story 4

- [x] T040 [P] [US4] `apps/portal/test/confirm-dialog.test.ts`: `useConfirm` resolves `true` on the action and `false` on «Cancelar» or Escape. Also extend `e2e/specs/modal-dialogs.spec.ts`: focus returns to the opener, and Escape cancels the removal of an item.
- [x] T041 [P] [US4] `apps/api/test/integration/guide-unpublished.test.ts`:
  - after a publish, these each clear the flag: moving a block down and back, editing a text and restoring it, adding then deleting an item, and hiding then showing a block;
  - a real change sets it;
  - a never-published guide stays false;
  - publishing unchanged content keeps the version;
  - a shared block follows the same rule against `published_snapshot`.
- [x] T042 [P] [US4] Score refresh tests (as built: one file, `apps/api/test/integration/guide-score.test.ts`, so the other files' state is untouched): after a shared block is published, shared, unshared or deleted, and after `PATCH /properties/:pid` changes `checkInTime`, each affected house's stored `guide.completeness` equals the guide page's.

### Implementation for User Story 4

- [x] T043 [US4] `apps/portal/components/confirm-dialog.tsx`: `ConfirmDialog` on `Modal` (title, body, «Cancelar», a named action, a danger tone) and the `useConfirm()` provider and hook. Mount the provider in the app layout. Add `no-restricted-globals`/`no-restricted-properties` for `confirm` in `apps/portal/eslint.config.js`.
- [x] T044 [US4] Replace the nine `window.confirm` calls with `useConfirm`, with strings in es and en:
  - `members` (now `settings/team-card.tsx`)
  - `account-settings.tsx`
  - `guide/guide-versions.tsx`
  - `guide/locked-fields.tsx` (×3)
  - `guide/item-card.tsx`
  - `guide/builder/more-menu.tsx`
  - `guide/builder/block-editor.tsx`
- [x] T045 [US4] `apps/api/src/guides/snapshot-hash.ts`: move `draftSnapshot`, `hashOf` and the rank normalization there. Then:
  - `PublishService` uses them;
  - `GuidesService.recompute` sets the flag by comparing with the published version's snapshot (one read);
  - `shared-blocks.service.ts` and `guides/block-drafts.ts` use the same rule;
  - check that `demo/seed.ts` stays false.
- [x] T046 [US4] Score refresh:
  - `apps/api/src/shared-blocks/shared-blocks.service.ts` calls `GuidesService.recompute` for each affected house on publish, share, unshare and delete;
  - `apps/api/src/properties/properties.service.ts` calls it with `draftChanged: false` when a `FACT_KEYS` field changes.

**Checkpoint**: on staging's steps, the builder shows the true state.

---

## Phase 7: User Story 5 - One name per block (P3)

**Goal**: each standard block has one name per language everywhere.

**Independent Test**: quickstart scenario 8.

- [x] T047 [US5] Test in `packages/i18n/test/catalogs.test.ts`: for every standard section kind and both languages, `guest.sections[kind]`, `guide.sections[kind]` and `analytics.topics[kind]` are equal where present.
- [x] T048 [US5] Strings: set `packages/i18n/messages/guest.es.json`, `guest.en.json` (`sections.*`) and the `analytics.topics.*` of `es.json` and `en.json` to the builder's names. Keep «Más información» for unnamed custom blocks.
- [x] T049 [US5] Update the tests that assert old names:
  - `apps/worker/test/integration/chat-reply.test.ts` (source title «Bienvenida y check-in»);
  - the `apps/guide/test/*` that name sections;
  - `e2e/specs/chat-us1.spec.ts`, `chat-us6.spec.ts`, `guest-us1.spec.ts`, `guest-us2.spec.ts`, `guest-us3.spec.ts`, `guest-us5.spec.ts` and `settings-us5.spec.ts`.
  Rebuild `@guidesk/i18n` before the worker suite.

**Checkpoint**: one name per block in the builder, preview, guest page, chat and analytics.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [x] T050 Gates: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm format:check` (prettier from the repo root), `pnpm knip` (Finder copies only), the portal `bundle:check`, and the guide `size:check`.
- [x] T051 Run the whole API integration suite, then the worker integration suite (one heavy suite at a time).
- [x] T052 Fake evals: `EVAL_LLM=fake` agent and guide suites pass and are unchanged. Confirm that no paid-eval path changed (research R11).
- [x] T053 e2e: run every spec touched in T014, T027, T039, T040 and T049, plus `a11y.spec.ts`, `desktop-layout.spec.ts` and `brand-shell.spec.ts`.
- [x] T054 Record the founder's answers to Q1–Q10 in spec.md (Clarifications), and adjust any task whose answer differs from the recommendation.
- [x] T055 Open the PR, update the implementer status note, and ask the auditor for a review.
  *As built:* gSoto23/guide#104. The audit found B1 (a stale «cambios sin publicar»), B2 (CI's
  fonts split «check-in» on a tile), B3 (CodeQL #33), S1 and N1; all were fixed, and
  c555fc2 was APPROVED. Deferred nit: a host's custom title with a long hyphenated word can
  overflow its tile, because the tile word doesn't wrap and custom titles run up to 80
  characters.

---

## Phase 9: Staging fixes (Day 1)

Found by the coordinator on staging on 2026-12-14 (quickstart, Day 1).

- [x] T056 [US3] F1: give the preview's frame a `srcdoc` document in `apps/portal/components/guide/preview/guest-frame.tsx`, so the map's request carries the portal's origin as the referrer; assert the frame in `e2e/specs/guide-preview.spec.ts`.
- [x] T057 [US3] F2: show the ended-stay-link banner in the «Fuera de una estadía» view, in `packages/guest-ui/src/frame.tsx`; assert it in `e2e/specs/guide-preview.spec.ts`.
- [x] T058 [US4] F3: order a section's shared blocks by position, then ID, in the fan-out as in a publish (`packages/domain/src/guides/snapshot.ts`, `apps/worker/src/jobs/shared-block-publish.ts`), with tests in `packages/domain/test/guides/snapshot.test.ts` and `apps/worker/test/integration/shared-block-publish.test.ts`.
- [x] T059 [US4] F3: a manager's open sets «cambios sin publicar» both ways in `apps/api/src/guides/guides.service.ts`, tested in `apps/api/test/integration/guide-unpublished.test.ts`.
- [x] T060 Log Day 1 and the answers to Q1 and Q2 in `quickstart.md`.
- [x] T061 [US4] Day 2: a shared block's translation that lands after its publish sets the block's «cambios sin publicar»: `refreshSharedBlockFlag` and `blockSnapshotItems` in `packages/db/src/shared-block-state.ts`, called by `apps/worker/src/jobs/guide-translate.ts`, with a test in `apps/worker/test/integration/guide-translate.test.ts`.
- [x] T062 [US4] Day 2: a house's publish compares each block's draft with its published copy (`unpublishedBlocks` in `apps/api/src/guides/guide-view.service.ts`), and a manager's open corrects the blocks' stored flags (`apps/api/src/guides/guides.service.ts`), tested in `apps/api/test/integration/guide-unpublished.test.ts`.
- [x] T063 Log Day 2 in `quickstart.md`.

---

## Follow-ups (NITs)

Non-blocking findings from the audits (plan §2.8). They are not tasks of 032c.

- From #104: a host's custom title with a long hyphenated word can overflow its tile, because the
  tile word doesn't wrap and custom titles run up to 80 characters.
- From #106: a shared block's draft items are ordered by position only, in
  `apps/api/src/guides/guide-view.service.ts`, `packages/db/src/shared-block-state.ts` and
  `draftItems` in `apps/api/src/shared-blocks/shared-blocks.service.ts`. Two items at one position
  have no fixed order, so the draft and published copies could compare as different and flip
  «cambios sin publicar». Add the item ID as a tie-break in each, as T058 did for blocks. This was
  already the case before #106.
- From #107 (SHOULD, pre-existing): `regexp/no-super-linear-move` is off for
  `packages/domain/src/properties/restricted-values.ts` (lines 317, 352 and 753) and
  `evals/agent/src/cases.ts` (line 103), because editing either file runs the paid evals. The
  `restricted-values.ts` regexes are not bounded host text: `redactRestrictedValues` runs in the
  API on uploaded-file text (`apps/api/src/extractions/extractions.service.ts:144`), up to
  `FILE_MAX_TEXT_LENGTH` = 200,000 characters. Measured with synthetic input, a 20,000-character
  run of dots, spaces or «!» between letters takes about 0.2 s, so 200,000 characters block the
  event loop for about 20 s per upload. Only an authenticated host can send it; question text
  (2,000 characters at most) doesn't matter. Fix it in a small pull request of its own (the
  coordinator picks when): trim the three trailing runs with a loop, as `trimTrailingBlanks` in
  `apps/sandbox/src/file-processor/pdf.ts` does, remove the override and its comment in
  `packages/config/eslint.config.js`, and log the guide evals it triggers.
- From #107 (NIT): `scripts/e2e-linux.sh` pulls `mcr.microsoft.com/playwright:v<version>-noble`
  by tag. Pin it by digest, or print the pulled digest, so a re-tagged image can't change it
  unnoticed.
- From staging Day 3: the publish dialog names a shared block by its library name, which the host
  typed («Test» on staging), with no hint of where it shows. Name its section with it, for example
  «Test» (Parqueo y transporte), using the builder's block names.

---

## Dependencies & Execution Order

- **Setup (T001)** comes first.
- **The stories**:
  - US1 and US3 are independent of each other and of US2.
  - US4 follows US2, because T044 edits the files that US2 moves.
  - US5 is independent. It shares `es.json` and `en.json` with US1 and US2, so edit those files one story at a time.
- **Polish** comes after all stories.

## Parallel Opportunities

- **US1**: T003, T004 and T005 run together after T002; T007 and T010 run alongside T008 and T009.
- **US2**: T015, T016 and T017 run together; T019 and T020 run alongside T018.
- **US3**: T029 and T030 run alongside T028; T038 runs anytime.
- **US4**: T040, T041 and T042 run together.

## Implementation Strategy

1. **MVP**: US1 (Analítica), then US2 (Ajustes). Both are P1 and finish H13 and H14.
2. US3 next: the preview, which the founder asked for.
3. US4 and US5: small fixes found on staging.
4. One PR for 032c, as with 032b, unless the auditor asks for a split.
