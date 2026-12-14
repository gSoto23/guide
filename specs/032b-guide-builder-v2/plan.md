# Implementation Plan: Guide builder v2 (032b)

**Branch**: `032b-host-portal-v2` | **Date**: 2026-12-13 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/032b-guide-builder-v2/spec.md`

## Summary

The «Guía» tab becomes one builder: the block list on the left (22rem) and the open block on the
right on desktop, the list then a block page on phones. It is one client component, `GuideBuilder`,
rendered by the two kept routes (`/guide` and `/guide/sections/{id}`).

- **Blocks**:
  - `arrival` is the fixed «Bienvenida y check-in» block.
  - A block gains a cover photo (`guide_section.cover_media_id`) that the guest's block page
    shows.
- **Sharing** keeps spec 003's shared blocks (research R4):
  - sharing a standard block moves its content into a workspace shared block of that kind;
  - the houses are chosen through today's exclude links, and a new `shared_block.all_properties`
    flag decides whether new houses get it;
  - publishing a guide also publishes the shared blocks it uses.
- **«Ayuda con IA»** reads the house's monthly AI help from the guide view. It hosts:
  - the interview;
  - «Leer el anuncio», with today's listing reader applied to an existing house;
  - «Borrador», which is today's redraft;
  - «Leer un manual», today's uploads flow, moved into a sheet.
- **H7 Vista previa** gains the three guest views, with codes masked, and the test chat:
  - the test chat moves from assistant settings;
  - it has its own cap of 30 a day per workspace;
  - it no longer counts against the month's replies.
- **H4** drops the listing option and adds Wi-Fi and house rules columns to the template and the
  review.

Replaced code is deleted: the checklist page, the section grid, the shared-blocks panel, the
uploads page, the listing page and the old test panel.

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (pnpm 12 + Turborepo); SQL for the migration

**Primary Dependencies**: NestJS 12 on Fastify (API); Next.js 16 + next-intl (portal); Hono SSR
(guest guide); Drizzle ORM; Zod (contracts); pg-boss (worker). No new dependency.

**Storage**: PostgreSQL 16 with forced row-level security. Migration
`0062_guide_builder_v2.sql` adds two columns and drops nothing (data-model.md).

**Testing**: Vitest (domain, portal, API and db integration against PostgreSQL), Playwright e2e
with axe, bundle budgets, guide app tests. No prompt changes, so no paid evals.

**Target Platform**: AWS staging through SST (unchanged)

**Project Type**: web application (portal, guest guide, API and worker monorepo)

**Performance Goals**: the builder's guide read stays one request. Ordering a block is one
request.

**Constraints**:

- Builder routes within the 130 KB editor budget (spec 003).
- Other portal routes at most 175 KB.
- WCAG 2.2 AA, with drag and a keyboard alternative.

**Scale/Scope**: up to 50 houses, 19 blocks per guide (9 standard, 10 custom), 50 shared blocks
per workspace

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Seven product questions are with the founder, and the spec uses the recommendations. Answers that differ change the spec before the code. No `[NEEDS CLARIFICATION]` | [x] |
| II. Official Channels and Optional Guide | No platform integration. The guest's access is unchanged | [x] |
| III. Guest Trust and Human-in-the-Loop | AI help only adds unreviewed drafts. The test chat answers only from the published guide and never reaches guests | [x] |
| IV. Channel-Agnostic Core | Pure rules live in `packages/domain`: the block order with a fixed first block, the share eligibility and the template row checks | [x] |
| V. Test-First and Eval-Driven | Tests come before each story's code. The new endpoints get a role matrix, and the db tests cover the new columns. Prompts are unchanged, so no eval run | [x] |
| VI. Security and Privacy | SEC-03, 07, 14, 16 and 28 are planned. Codes stay masked in the preview and out of the test chat, the logs and the error file. AI cost is capped | [x] |
| VII. Simplicity | Reuses today's editors, shared blocks, listing reader, document reader, publish and fan-out. Deletes the replaced pages and panels, and knip stays green | [x] |
| VIII. Observability | Shares, house changes, shared publishes and listing applies are logged with ids only | [x] |
| IX. International | All copy is in es and en. The shared translation stays shared | [x] |
| Performance | Budget below | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| Portal `/properties/{id}/guide` and `/guide/sections/{id}` | First-load JS | ≤ 130 KB | `bundle-budget.json` check |
| Portal `/properties/{id}/guide/preview`, `/properties/new`, `/properties/new/csv` | First-load JS | ≤ 175 KB | `bundle-budget.json` check |
| `PUT …/guide/sections/order` | Requests per drag | 1 | Portal unit test |
| Guest block page with a cover | Image bytes above the fold | Small variant (≤ 640 w) | Guide app test |

## Project Structure

### Documentation (this feature)

```text
specs/032b-guide-builder-v2/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/host-api.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/db/migrations/0062_guide_builder_v2.sql        # section cover, shared_block.all_properties
packages/db/src/schema/guides.ts                        # the two columns
packages/db/src/guides.ts (or the guide-creation helper) # exclude links for new houses
packages/domain/src/guides/                             # block order, share eligibility, snapshot cover
packages/domain/src/properties/csv.ts                   # wifiNetwork, wifiPassword, houseRules columns
packages/contracts/src/guides.ts                        # cover, share, houses, aiHelp, preview view
apps/api/src/guides/                                    # cover, order guard, share, publish with shared blocks
apps/api/src/shared-blocks/                             # houses PUT; remove the guide-side reset
apps/api/src/listing-content/                           # apply an extraction to an existing house
apps/api/src/assistant/                                 # tests: workspace daily cap
apps/api/src/properties/                                # start options without listing; import columns
apps/worker/src/jobs/assistant-test.ts                  # no reply count, no monthly stop
apps/guide/src/pages/guide-pages.tsx                    # block cover on the block page
apps/portal/components/guide/builder/                   # GuideBuilder, BlockList, BlockEditor, AiHelpCard,
                                                        # AddToBlock, SharedBlockControl, MoreMenu
apps/portal/components/guide/preview/                   # PreviewModes, TestChat
apps/portal/components/properties/                      # two-option hub, CSV review columns, ListingReader
apps/portal/lib/redirects.ts                            # +uploads, +listing; −shared-content
e2e/specs/                                              # guide-builder, guide-preview, shared-blocks, add-property
```

**Structure Decision**: The existing monorepo layout is kept. The builder parts live under
`components/guide/builder/` and the preview parts under `components/guide/preview/`, so the
replaced files can be deleted cleanly.

## Complexity Tracking

No constitution violations. One deliberate limit: only standard blocks can be shared (research
R4, question 6), because today's shared blocks belong to a standard block kind.
