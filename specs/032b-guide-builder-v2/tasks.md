# Tasks: Guide builder v2 (032b)

**Input**: Design documents from `/specs/032b-guide-builder-v2/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/host-api.md,
quickstart.md

**Tests**: Required by the constitution (V). Each story's tests come before its code.

## Phase 1: Setup

- [x] T001 Confirm the branch `032b-host-portal-v2` from main `e5ea1bc` and the feature directory in `.specify/feature.json`.

---

## Phase 2: Foundational (blocks every story)

- [x] T002 Migration `packages/db/migrations/0062_guide_builder_v2.sql` and its snapshot. Add `guide_section.cover_media_id` (uuid, null, FK `media_object(id)` ON DELETE SET NULL). Add `shared_block.all_properties` (boolean, not null, default `true`). Mirror both in `packages/db/src/schema/guides.ts`.
- [x] T003 [P] Domain rules in `packages/domain/src/guides/blocks.ts`, with tests in `packages/domain/test/guides/blocks.test.ts`:
  - `FIXED_BLOCK_KIND = "arrival"`;
  - `orderWithFixedFirst`;
  - `canShareKind` (standard kinds except arrival);
  - the snapshot section's optional `coverMediaId` in `snapshot.ts`.
- [x] T004 [P] Contracts in `packages/contracts/src/guides.ts`:
  - `coverMediaId` and `shared` on `SectionView`;
  - `aiHelp` on `GuideView`;
  - `shareSectionSchema`, `sharedBlockHousesSchema` and `applyListingSchema`;
  - the preview `view` query and `checkIn`;
  - `sharedHouses` on the publish check.
- [x] T005 db integration tests in `packages/db/test/integration/guide-builder.test.ts`:
  - the cover FK sets null when the media is deleted;
  - `all_properties` defaults to true;
  - `createGuideForProperty` adds exclude links for blocks with `all_properties = false`.
  Then implement the exclude links in `packages/db/src/guide-factory.ts`.

**Checkpoint**: the schema, contracts and domain rules are ready, and the db tests are green.

---

## Phase 3: User Story 1 - Build the guide block by block (P1) 🎯 MVP

**Goal**: the two-pane builder with the fixed first block, the block cover, add-to-block and
publish in the header.

**Independent Test**: quickstart scenarios 1 and 2.

- [x] T006 [US1] API tests in `apps/api/test/integration/guide-builder.test.ts`:
  - setting and clearing `coverMediaId` (refuses another property's media or a non-image);
  - the order refuses moving `arrival`, and hiding `arrival` is refused;
  - `aiHelp` in the guide view;
  - role matrix (owner, invitado, other workspace).
- [x] T007 [US1] API: cover, order guard and `aiHelp` in `apps/api/src/guides/guides.service.ts` and `apps/api/src/guides/guide-view.service.ts`. The snapshot carries `coverMediaId` (`packages/domain/src/guides/snapshot.ts`).
- [x] T008 [P] [US1] Guest block page cover in `apps/guide/src/pages/guide-pages.tsx` (`SectionPage` hero with the small variant), with a test in `apps/guide/test/pages.test.tsx`.
- [x] T009 [US1] Portal tests in `apps/portal/test/guide-builder.test.ts`:
  - the list puts «Bienvenida y check-in» first with no handle;
  - the hints and the shared label;
  - the header actions;
  - read-only for invitados.
- [x] T010 [US1] Portal builder in `apps/portal/components/guide/builder/`:
  - `guide-builder.tsx`;
  - `block-list.tsx` (drag and keyboard order from spec 022);
  - `block-editor.tsx` (cover with «Cambiar», Nombre, Texto, items through today's editors);
  - `add-to-block.tsx` (Video, Pasos, Fotos, Documento).
  The two routes `app/[locale]/(app)/properties/[propertyId]/guide/page.tsx` and `guide/sections/[sectionId]/page.tsx` render it. CSS goes in `apps/portal/app/globals.css` (`.builder`, two panes from 1024 px).
- [x] T011 [US1] Delete the replaced code: `components/guide/guide-review.tsx`, the section grid and the old section page wrapper. Move what `section-editor.tsx` still needs into `block-editor.tsx` and delete the rest. Update the i18n keys in `packages/i18n/messages/{es,en}.json`.

**Checkpoint**: a host edits, orders and publishes in the builder.

---

## Phase 4: User Story 2 - Preview and test chat (P1)

**Goal**: three views with masked codes, the language, and a test chat with its own cap.

**Independent Test**: quickstart scenario 6.

- [x] T012 [US2] API tests in `apps/api/test/integration/guide-preview-views.test.ts` and `apps/api/test/integration/assistant-tests.test.ts`:
  - `view=stay` returns masked code slots and never a value;
  - the other views return none;
  - the 31st test of the day gets 429;
  - a test leaves `chat_usage_daily` unchanged;
  - role matrix.
- [x] T013 [US2] API: the preview `view`, `checkIn` and `guidePublished` (`apps/api/src/guides/publish.service.ts`), and the test cap per workspace per day (`apps/api/src/assistant/assistant.service.ts`).
- [x] T014 [US2] Worker: tests skip the budget stop and `recordUsage` (`apps/worker/src/jobs/assistant-test.ts`), with tests in `apps/worker/test/integration/assistant-test.test.ts` and `plan-limits.test.ts`.
- [x] T015 [US2] Portal in `apps/portal/components/guide/preview/`:
  - `preview-modes.tsx` («Ver como», language);
  - `test-chat.tsx` (bubbles, source chip, sheet on phones).
  `guide-preview.tsx` is reworked, and there is a test in `apps/portal/test/guide-preview.test.ts`.
- [x] T016 [US2] Delete `components/assistant/assistant-test-panel.tsx` and its use in `assistant-settings-form.tsx`, along with its i18n keys.

**Checkpoint**: the preview shows the three views, and test questions do not count as replies.

---

## Phase 5: User Story 3 - Share a block with other houses (P2)

**Goal**: «Compartir con otras propiedades» on standard blocks, houses, new houses and publish.

**Independent Test**: quickstart scenario 3.

- [x] T017 [US3] API tests in `apps/api/test/integration/shared-blocks-houses.test.ts`:
  - share moves the items and adds excludes;
  - share refuses `arrival`, `custom`, protected fields and the limit of 50;
  - PUT houses rewrites excludes;
  - publish publishes the block and fans it out;
  - `sharedHouses` in the publish check;
  - a copy keeps its text;
  - role matrix and other workspace.
- [x] T018 [US3] API:
  - share in `apps/api/src/guides/guides.service.ts`;
  - houses in `apps/api/src/shared-blocks/shared-blocks.service.ts`;
  - publish with shared blocks;
  - remove the guide-side `DELETE …/shared-blocks/{bid}/link` and `POST …/exclude` (controller, service, tests);
  - audit log entries for share, houses and shared publish.
- [x] T019 [US3] Portal: `components/guide/builder/shared-block-control.tsx` (switch, house list, «Todas las casas, también las nuevas», «Hacer una copia solo para esta casa», the shared line), and the house names in `publish-dialog.tsx`. Test in `apps/portal/test/shared-block-control.test.ts`.
- [x] T020 [US3] Delete `components/guide/shared-blocks-panel.tsx`, «La versión compartida cambió» and the reset strings.

**Checkpoint**: one block edited in one house reaches the chosen houses only.

---

## Phase 6: User Story 4 - AI help in the builder (P2)

**Goal**: the card with the counter, Entrevista, Leer el anuncio, Borrador and Leer un manual.

**Independent Test**: quickstart scenario 4.

- [x] T021 [US4] API tests in `apps/api/test/integration/listing-apply.test.ts`:
  - apply spends one AI help, upserts the content, replaces the unreviewed listing items and enqueues the draft;
  - 429 at the cap with nothing changed;
  - refuses another workspace's or a used extraction;
  - role matrix.
- [x] T022 [US4] API: `POST /properties/{pid}/listing-content/apply` in `apps/api/src/listing-content/`.
- [x] T023 [US4] Portal:
  - `components/guide/builder/ai-help-card.tsx`;
  - `components/properties/listing-reader.tsx`, taken from `listing-flow.tsx`, whose paste, screenshots and review steps stay;
  - the manual reader from `uploads.tsx` in a sheet.
  Test in `apps/portal/test/ai-help-card.test.ts`.

**Checkpoint**: AI help works from the builder and counts against the house's month.

---

## Phase 7: User Story 5 - «Más» menu (P3)

**Goal**: Versiones, Traducciones and Datos protegidos from the header, with a back link.

**Independent Test**: quickstart scenario 5.

- [x] T024 [US5] Portal: `components/guide/builder/more-menu.tsx` (disclosure, focus return, «Despublicar» for owners and admins). Add the back links in `guide-versions.tsx`, `translations.tsx` and `locked-fields.tsx`. Delete the uploads page route.
- [x] T025 [US5] Redirects in `apps/portal/lib/redirects.ts`:
  - add `/properties/{id}/guide/uploads` → `/properties/{id}/guide` and `/properties/new/listing` → `/properties/new`;
  - remove both `/shared-content` entries;
  - update `apps/portal/test/redirects.test.ts`.

---

## Phase 8: User Story 6 - Add houses by hand or from the template (P3)

**Goal**: two options, the new template columns and the review.

**Independent Test**: quickstart scenario 7.

- [x] T026 [US6] Domain tests and code in `packages/domain/src/properties/csv.ts` and `packages/domain/test/properties/csv.test.ts`:
  - `wifiNetwork`, `wifiPassword` (restricted) and `houseRules`, with their headers in es and en;
  - the row review summary (wifi, times, code ready or missing);
  - the error file without `wifiPassword`.
- [x] T027 [US6] Worker and API:
  - the import stores the Wi-Fi network, the password as the property's Wi-Fi field, and the rules as listing content (`apps/worker/src/jobs/csv.ts`);
  - start options without `listing` (`apps/api/src/properties/properties.service.ts`);
  - tests in `apps/worker/test/integration/csv-jobs.test.ts`, `apps/api/test/integration/csv-import.test.ts` and `apps/api/test/contract/properties.contract.test.ts`;
  - `import_item.wifi_password_ciphertext` in migration 0062, cleared like the codes.
- [x] T028 [US6] Portal:
  - the hub with two options and the more-than-10 note (`components/properties/start-options.tsx`);
  - the review columns (`components/properties/csv-review.tsx`);
  - the template download.
  Delete `app/[locale]/(app)/properties/new/listing/page.tsx` and the property-creation part of `listing-flow.tsx`.

---

## Phase 9: Polish and cross-cutting

- [x] T029 [P] e2e:
  - the builder in `e2e/specs/guide-us1-draft.spec.ts` (a blank house reads its listing into the guide, then text, photo, approval, hiding and a block of its own);
  - `e2e/specs/guide-preview.spec.ts` (the three guest views, no code value, the test chat sheet);
  - shared blocks in `e2e/specs/guide-us7-shared.spec.ts` (share from the block, publish in both houses, own copy);
  - adding a house in `e2e/specs/properties-us1-blank.spec.ts` and `e2e/specs/properties-us5-csv.spec.ts`, and the listing reader in `e2e/specs/properties-us2-listing.spec.ts`;
  - every older spec that used the guide page, the section grid, the uploads page, the listing option or the old test panel, updated (a11y, chat-us6, guide-us2 to us6, guide-steps-documents, photos, picker-routes, settings-us5 and us6);
  - axe on the builder, the open block, both AI help sheets and the sub-pages, on a phone (`a11y.spec.ts`).
- [x] T030 [P] Budgets: the uploads and listing routes come out of `bundle-budget.json` and the listing route out of `lighthouserc.json`, which gets the builder. The builder routes stay under the shared 175 KB route budget, and the text editor's on-demand chunk under 130 KB (`editorBudgetKb`): React and Next.js alone take about 133 KB, so a 130 KB first load is not reachable.
- [x] T031 [P] Docs:
  - `docs/architecture/security.md` §1.3 (preview views, test cap, shared block houses, the listing reader, the CSV Wi-Fi password);
  - `docs/architecture/overview.md`;
  - the 032 entry of `docs/plans/commission-network-implementation.md`.
- [x] T032 Full gates once before the PR: typecheck, lint, format, unit, int-db, int-api, int-worker, build, knip, `lint:rls` and all e2e specs. Run on 2026-12-13: all green after fixes (the format of four files; desktop-layout updated). The known sandbox audio unit test failed under load and passes alone; one admin-accounts e2e timing miss passes on rerun; knip reports only local Finder copies. Bundle: builder 158.5 KB, on-demand editor 123.8 KB.
- [x] T033 Staging check with the coordinator after merge (quickstart «Staging»), with synthetic data only.
  - Day 1 (2026-12-14), both halves, in quickstart.md: topic ids shown to hosts, the preview's English labels and the check-in answer failed, fixed in #102.
  - Day 2 (2026-12-14), re-check on 56acf5f: all pass; the reply counter's +1 was not reproduced and is closed.

## Dependencies

- Phase 2 blocks everything.
- US1 comes before US3, US4 and US5, which live inside the builder.
- US2 and US6 are independent of US1.
- Polish comes last.

## Parallel opportunities

- T003 and T004.
- T008 alongside the US1 portal work.
- US2 and US6 alongside US1.
- T029, T030 and T031.

## Implementation strategy

1. US1 is the MVP: the builder must work before anything moves into it.
2. Then US2, then US3 and US4 inside the builder, then US5 and US6.
3. One PR for the whole spec, as with 032a, unless the founder's answer to question 1 changes the
   split.
