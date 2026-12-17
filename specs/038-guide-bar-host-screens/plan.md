# Implementation Plan: The guide's bar and business map, and the host's Inicio, Compartir and Analítica (038)

**Branch**: `038-guide-bar-host-screens` | **Date**: 2026-12-16 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/038-guide-bar-host-screens/spec.md`

## Summary

Five parts on screens that exist. The guide's bar becomes a three-part row from 1024 px whose middle
never moves, because the house's name is always on the left and the back link leaves the bar. The
business page reuses the house's `MapLinks`. Inicio gets a richer `GET /home`, still one read with a
fixed number of queries. Compartir and Analítica are rebuilt on the data they already have; Compartir
adds the guest's name to rows that only owners and admins receive. «Sesiones abiertas» gets routes of
our own, as the auditor approved on 2026-12-16.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 24

**Primary Dependencies**: Next.js and React (portal), React server rendering with no client framework
(guide, ADR-0010), NestJS on Fastify, Drizzle, next-intl. **No new dependency.**

**Storage**: PostgreSQL 18 with row security. **No migration.**

**Testing**: Vitest (unit, and integration on disposable PostgreSQL), Playwright in Linux Chromium,
axe, Lighthouse CI

**Target Platform**: current browsers; phones from 320 px, computers from 1024 px

**Project Type**: monorepo (`apps/api`, `apps/guide`, `apps/portal`, `packages/*`)

**Performance Goals**: the budgets below

**Constraints**: the guide's script stays under 15 KB; no drawing library for the chart

**Scale/Scope**: five host screens, every guide page's bar, workspaces with hundreds of houses

## Constitution Check

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Spec written; older requirements amended in the same PR; no open marker | [x] |
| II. Official Channels and Optional Guide | No platform contacted; the message keeps the arrival instructions reminder | [x] |
| III. Guest Trust and Human-in-the-Loop | Chat untouched | [x] |
| IV. Channel-Agnostic Core | Map links stay in `packages/domain/src/maps` | [x] |
| V. Test-First and Eval-Driven | Tests come first in each phase of tasks.md; no agent change, so no eval change | [x] |
| VI. Security and Privacy | SEC-01, SEC-05; roles at the API; no session key leaves the server; no guest data in links | [x] |
| VII. Simplicity | No vendor, no dependency; replaced code deleted; ADR-0011 amended for the business page | [x] |
| VIII. Observability | Closing sessions stays in the security log | [x] |
| IX. International | ES and EN, each house's time zone, colones | [x] |
| Performance | Declared below | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| Guide pages | Script, page, chat (gzip) | 15 KB, 150 KB, 30 KB | `size` check in CI |
| Portal routes | First load (gzip) | 175 KB | `size` check in CI |
| Guide and portal pages | LCP, CLS, TBT | As `docs/architecture/performance.md` §1 | Lighthouse CI |
| `GET /home` | Queries | At most 10, the same with 1 house and with 300 | Integration test with a query counter |
| `GET /home` | Time with 300 houses | 500 ms on the test database | Integration test |

`GET /home` had a limit of 8 queries (spec 032a). The new one is 10: the next arrivals, each guide's
least complete block, the covers and the month's opens are new, and the questions and the facts are
read together. None depends on the number of houses.

**Hot queries and their indexes** (no new index):

| Query | Reads by | Index |
|---|---|---|
| Stays of today, tomorrow and the 14 days | `property_id`, `checkout_date >= today` | `stay_property_dates_idx` (`property_id`, `checkout_date`) |
| The next arrival of each house | `property_id`, `checkout_date > today` | `stay_property_dates_idx` |
| Opens of the month, six houses | `property_id`, `day` | The primary key of `guide_open_daily` |
| Least complete block, five guides at most | `guide_id` | The guide's blocks index |
| Open sessions of a person | `user_id` | `session`'s user index |

## Project Structure

### Documentation (this feature)

```text
specs/038-guide-bar-host-screens/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md, tasks.md
├── checklists/requirements.md
└── contracts/api.md
```

### Source Code (repository root)

```text
packages/contracts/src/{host,share,benefits,maps,me}.ts     # response shapes
packages/domain/src/{host,maps}/                             # pure rules: tasks, 14 days, links
packages/guest-ui/{src,styles}/                              # bar, MapLinks, guide.css
packages/i18n/messages/{es,en,guest.es,guest.en}.json
apps/api/src/{home,questions,share,benefits,account,auth}/
apps/guide/{src,styles}/                                     # business page, chat panel, menu
apps/portal/components/{home,share,analytics,settings,properties}/
apps/portal/{lib,app}/                                       # chart geometry, globals.css
```

**Structure Decision**: the existing apps and packages; no new one.

## Complexity Tracking

Nothing to justify.
