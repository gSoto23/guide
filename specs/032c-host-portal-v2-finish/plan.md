# Implementation Plan: Host portal v2, finish (032c)

**Branch**: `032c-host-portal-v2-finish` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/032c-host-portal-v2-finish/spec.md`

## Summary

032c finishes n7.

- **H13 Analítica** gets one new summary (contracts/host-api.md):
  - the guide's value per booking;
  - opens per day, as an inline SVG chart with a table;
  - the network's purchases, sales, savings and earnings (earnings for owners and admins only);
  - the top businesses;
  - today's topics and extras requests.
  The comparison, escalation and per-house parts are deleted. The house analytics route
  redirects.
- **H14 Ajustes** becomes one page with cards for Asistente (assistant settings plus the account
  contact), Plan and Equipo, and rows for Cuenta and Seguridad. The workspace page's actions
  move into Cuenta. Four old settings routes redirect.
- **The preview** renders the real guest page. Its components move into a new
  `packages/guest-ui`, which both the guide app and the portal use (research R1):
  - the portal draws them into a same-origin blank frame;
  - the preview endpoint returns a `GuestGuide` for draft, published or version content, with a
    sample Benefits code and per-view states;
  - the map frame is allowed on that route only.
- **Builder details**:
  - an app `ConfirmDialog` replaces all nine `window.confirm` calls;
  - «cambios sin publicar» compares normalized snapshots;
  - stored scores refresh on shared-block and fact writes;
  - the guest catalog takes the builder's block names.

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (pnpm 12 + Turborepo)

**Primary Dependencies**:
- NestJS 12 on Fastify (API);
- Next.js 16 with next-intl (portal);
- React 19 server rendering (guest guide);
- Drizzle ORM, Zod (contracts), pg-boss (worker).

No new third-party dependency. The new workspace package `@guidesk/guest-ui` depends on
`react`, `use-intl`, `@guidesk/contracts`, `@guidesk/domain` and `@guidesk/ui`, at the versions
the guide app already uses. The guide app keeps `esbuild` for its assets.

**Storage**: PostgreSQL 16 with forced row-level security. No migration (data-model.md).

**Testing**:
- Vitest: domain, i18n, guest-ui, portal, and API and worker integration against PostgreSQL.
- Playwright e2e with axe.
- The portal bundle budget and the guide size check.
- No prompt or eval path changes (research R11).

**Target Platform**: AWS staging through SST (unchanged)

**Project Type**: web application (portal, guest guide, API and worker monorepo)

**Performance Goals**:
- `GET /analytics` within the existing 500 ms budget at 27k traces, now also with 5k purchases.
- The preview read is one request per change of view, language or content.

**Constraints**:
- Portal routes at most 175 KB first-load JS (the preview included).
- Guide app budgets unchanged (script 15 KB, page 150 KB).
- WCAG 2.2 AA.
- Maps only on the routes ADR-0011 lists.

**Scale/Scope**: up to 50 houses, 90-day periods, a few thousand purchases per period

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | The scope is recorded in 032b's Clarifications (2026-12-14). Q1–Q10 went to the founder with recommendations; the spec follows them and marks them pending. No `[NEEDS CLARIFICATION]` | [x] |
| II. Official Channels and Optional Guide | No platform integration. Guest access is unchanged | [x] |
| III. Guest Trust and Human-in-the-Loop | The chat still answers only from the published guide. The preview's test chat keeps its cap and sends nothing to guests | [x] |
| IV. Channel-Agnostic Core | Money rules stay in `packages/domain` (savings). Snapshot normalization lives in the API's guide module and is not provider-specific | [x] |
| V. Test-First and Eval-Driven | Tests come before each story's code. Analytics and preview get role matrices and no-leak tests; redirects, block names and the dialog get unit tests. No prompt change, so no eval run | [x] |
| VI. Security and Privacy | SEC-03, 05, 07, 11, 14, 28 and 29 are planned. Earnings are absent for invitados, purchases are read with an explicit workspace filter, and the preview carries no code value and no live Benefits code. The map is on the preview route only | [x] |
| VII. Simplicity | One guest page source shared by the guide and the preview. Today's settings components are reused. Deleted: the hub, four settings pages, `AssistantCard`, the comparison and escalation analytics, the per-house table, `PreviewArticle` and `PreviewCheckIn`. knip stays green | [x] |
| VIII. Observability | Analytics keeps the cross-tenant log on foreign houses. Settings writes keep today's security log | [x] |
| IX. International | Every string is in es and en. Block names are equal across catalogs, enforced by a test | [x] |
| Performance | Budget below | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| `GET /analytics` (workspace, 90 days, 27k traces, 5k purchases) | p95 server time | ≤ 500 ms | `analytics.perf.test.ts` |
| Portal `/analytics`, `/settings`, `/settings/account`, `/properties/{id}/guide/preview` | First-load JS | ≤ 175 KB | `bundle-budget.json` check |
| Guest page HTML (home) | Bytes | ≤ 150 KB, unchanged | `apps/guide` size check |
| Guest stylesheet in the portal | Requests | 1, cached by hash | Portal unit test of the route handler |

## Project Structure

### Documentation (this feature)

```text
specs/032c-host-portal-v2-finish/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/host-api.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/guest-ui/                         # NEW: guest page parts shared by guide and portal
  src/components/                          # moved from apps/guide/src/components (+ optional state prop)
  src/pages/                               # GuestHome, GuestSection bodies (from guide-pages.tsx)
  src/frame.tsx                            # Bar, TabBar, footer without the <html> shell
  src/i18n.ts                              # Translate type, createGuestTranslator(locale, messages)
  styles/guide.css                         # moved from apps/guide/styles
  scripts/build-styles.ts                  # dist/styles.js exporting the CSS text
apps/guide/src/                            # Layout shell, handler, client scripts, other pages import guest-ui
apps/guide/scripts/build-assets.ts         # reads guide.css from guest-ui
packages/contracts/src/analytics.ts        # new AnalyticsSummary
packages/contracts/src/guides.ts           # GuidePreview wraps GuestGuide
packages/i18n/messages/*.json              # block names, H13/H14 strings, removals
packages/i18n/test/catalogs.test.ts        # block-name equality
apps/api/src/analytics/                    # guide value, opens by day, network, top businesses
apps/api/src/guest/guest-guide.service.ts  # builder shared with the preview
apps/api/src/guides/                       # preview → GuestGuide; snapshot-hash.ts; recompute rule
apps/api/src/shared-blocks/                # flag rule; score refresh of affected houses
apps/api/src/properties/properties.service.ts  # score refresh on fact change
apps/api/src/locked-fields/locked-fields.service.ts  # email links
apps/portal/components/analytics/          # AnalyticsView (H13), DailyLineChart, filters
apps/portal/components/settings/           # SettingsView, AssistantSettingsCard, PlanCard, TeamCard
apps/portal/components/guide/preview/      # GuestFrame (iframe + portal), PreviewModes, TestChat
apps/portal/components/confirm-dialog.tsx  # ConfirmDialog + useConfirm
apps/portal/app/[locale]/guest-ui.css/route.ts
apps/portal/lib/csp.ts, proxy.ts           # isMapFramePath
apps/portal/lib/redirects.ts               # five new redirects
docs/architecture/adr/0011-…md, docs/architecture/security.md  # map exception adds the preview
e2e/specs/                                 # analytics, settings, guide-preview, builder, a11y, names
```

**Structure Decision**: Keep the monorepo layout. Add one workspace package for the guest page
parts, so the preview and the guide share one source. Settings cards live under
`components/settings/`, so the replaced pages can be deleted cleanly.

## Complexity Tracking

| Addition | Why needed | Simpler alternative rejected because |
|---|---|---|
| `packages/guest-ui` (a new workspace package) | The preview must show the guest page itself (FR-019) | A portal rebuild would duplicate about 1,000 lines and drift. Importing from `apps/guide` would make an app depend on an app |
| A blank frame with a React portal | It isolates the guest CSS and gives the real phone layout | Inline rendering leaks styles both ways, and media queries follow the window |
