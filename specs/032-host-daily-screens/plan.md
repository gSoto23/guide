# Implementation Plan: Host daily screens (032a)

**Branch**: `032-host-portal-v2` | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/032-host-daily-screens/spec.md`

## Summary

The host portal gets its final menu and four daily screens: Inicio (`/home`) as the landing page,
Propiedades as a card grid with the guide's state, the property page with seven tabs and a
rebuilt summary, Preguntas (`/questions`) to turn unanswered chat questions into guide content,
and Extras (`/extras`) with requests and the per-house catalog. The API adds four reads (home,
property month, questions, requests month summary) and two question actions (save, discard),
backed by one new table, `question_resolution`, plus `property_extras_contact` if the
coordinator approves the per-house channel. Saving an answer reuses the guide's own item and
publish services in one transaction (research R2). Replaced screens, routes, menu entries and the
analytics unanswered list are deleted.

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (pnpm 12 + Turborepo); SQL for the migration

**Primary Dependencies**: NestJS 12 on Fastify (API) with Better Auth sessions; Next.js 16 +
next-intl (portal); Drizzle ORM and drizzle-kit; Zod (contracts). No new dependency.

**Storage**: PostgreSQL 16 with forced row-level security; migration `0061_host_daily_screens.sql` (data-model.md)

**Testing**: Vitest (domain, portal, API and db integration against PostgreSQL), Playwright e2e
with axe, the bundle budget check

**Target Platform**: AWS staging through SST (unchanged)

**Project Type**: web application (portal + API monorepo)

**Performance Goals**: Inicio's read in at most 8 queries; questions list in at most 3

**Constraints**: portal first-load JS ≤ 175 KB per route; WCAG 2.2 AA; labels whole at 320 px

**Scale/Scope**: workspaces up to 50 houses and a few hundred questions a month

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Six questions answered by the founder on 2026-12-11 (all as recommended, spec Clarifications); no `[NEEDS CLARIFICATION]` | [x] |
| II. Official Channels and Optional Guide | No platform integration; nothing touches the guest's access | [x] |
| III. Guest Trust and Human-in-the-Loop | The chat still answers only from the guide; a saved answer becomes guide content the host wrote and published; agent traces stay unchanged | [x] |
| IV. Channel-Agnostic Core | Pure rules (first steps, guide state, question reason mapping, month bounds) in `packages/domain`; no new external system | [x] |
| V. Test-First and Eval-Driven | Tests before each story's code; RLS tests for the new tables; role matrix on every new endpoint; no prompt change, so no eval run | [x] |
| VI. Security and Privacy | SEC-04, 05, 14, 16, 28 planned (spec); forced RLS on new tables; codes stay covered and out of logs; earnings only for `earnings.manage` | [x] |
| VII. Simplicity | Reuses guide, publish, earnings, requests and contact services and existing components; deletes `/requests`, the analytics unanswered list and the old summary cards; knip green | [x] |
| VIII. Observability | Question saves and discards logged with ids only; save failures carry the publish problem code | [x] |
| IX. International | All text in Spanish and English; dates in each house's time zone; amounts per currency | [x] |
| Performance | Budget below | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| Portal `/home`, `/properties`, `/properties/{id}`, `/questions`, `/extras`, `/extras/catalog`, `/properties/{id}/settings` | First-load JS | ≤ 175 KB each | `bundle-budget.json` check |
| `GET …/home` with 50 houses | Queries | ≤ 8 | Integration test counting queries |
| `GET …/questions` (50 per page) | Queries | ≤ 3 | Integration test counting queries |
| `/home` and `/questions` | Lighthouse accessibility | 100 | `lighthouserc.json` |

## Project Structure

### Documentation (this feature)

```text
specs/032-host-daily-screens/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/host-api.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/
├── db/src/schema/host.ts              # question_resolution (+ property_extras_contact)
├── db/migrations/0061_host_daily_screens.sql
├── domain/src/host/                   # first steps, guide state, question reason, movements
└── contracts/src/host.ts              # home, property month, questions, requests summary

apps/api/src/
├── home/                              # HomeController, HomeService
├── questions/                         # QuestionsController, QuestionsService
├── properties/property-month.*        # GET …/properties/{id}/month
├── extras/                            # requests summary (+ extras contact)
├── money/earnings.service.ts          # monthGenerated shared with Inicio
└── analytics/                         # unanswered list removed

apps/portal/
├── app/[locale]/(app)/home/           # H2
├── app/[locale]/(app)/questions/      # H9
├── app/[locale]/(app)/extras/         # H10 (page, catalog/)
├── app/[locale]/(app)/properties/[propertyId]/layout.tsx   # PropertyTabs
├── app/[locale]/(app)/properties/[propertyId]/settings/    # Ajustes tab
├── components/home/                   # tiles, ArrivalsList, AttentionList, StepsProgress
├── components/properties/             # PropertyCard, FilterChips, AddTile, PlanSummaryCard,
│                                      # PropertyTabs, GuideStatusCard, TodayStayCard, PropertyMonthCard
├── components/questions/              # QuestionsScreen, QuestionCard
├── components/extras/                 # ExtrasScreen (from RequestsScreen), RequestsMonthCard
├── components/shell/destinations.ts   # the new menu
└── lib/redirects.ts                   # /requests → /extras

e2e/specs/                             # host-home, host-questions, host-extras; brand-shell updated
```

**Structure Decision**: the existing monorepo layout; new API modules follow the money and
provider modules (controller, service, Zod pipe, `@WorkspaceAction` capability).

## Complexity Tracking

No constitution violations.
