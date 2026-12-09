# Implementation Plan: Simplification

**Branch**: `025-simplification` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/025-simplification/spec.md`

## Summary

Delete the copilot, Explore, the conversation inbox (with take-over, per-topic autonomy, drafts,
quiet hours and per-property assistant overrides), extras payments and platform fees, PMS
integrations, property duplicate and the «Contenido compartido» page, end to end, as the
[removal inventory](removal-inventory.md) lists them. The guest chat keeps one mode: it sends
answers drawn from the guide that pass the checks, and hands everything else to the host on the
booking platform with fixed texts that no longer promise a reply in the guide. One forward
migration (0041) maps leftover rows and drops the removed tables, columns, values, policies and
triggers. Removed routes get dated redirects, and the worker removes the retired pg-boss queues
and schedules once. The payments port, the shared-blocks API, web push and iCal import stay.

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (monorepo: pnpm 12 + Turborepo)

**Primary Dependencies**: NestJS 12 (API), Next.js 16 + next-intl (portal), the guide's server
renderer (React server rendering with plain browser scripts, ADR-0010), pg-boss 12 (worker), Drizzle ORM and
drizzle-kit (db), Vitest, Playwright

**Storage**: PostgreSQL 16 with forced row-level security; S3 for media (unchanged)

**Testing**: Vitest unit and integration tests (Testcontainers PostgreSQL), Playwright e2e with
axe, the agent eval runner (`evals/agent`, fake and real model), the RLS lint, knip

**Target Platform**: AWS (SST): API and worker on ECS, guide renderer, portal; staging only

**Project Type**: Web application monorepo (apps `api`, `guide`, `portal`, `worker`; packages)

**Performance Goals**: No regression. Every remaining portal route keeps or lowers its first-load
JS (≤ 175 KB gzip); the guide stays ≤ 15 KB script and ≤ 150 KB page; Lighthouse thresholds hold

**Constraints**: Applied migrations are never edited; no new dependency; the redirects are
same-origin and fixed; the chat's access-code and injection defenses stay

**Scale/Scope**: About 400 files touched (mostly deleted), 7 features, 1 migration, about 20
redirects, the agent eval suite re-baselined

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Spec merged in this PR with its clarifications; no open `[NEEDS CLARIFICATION]` | [x] |
| II. Official Channels and Optional Guide | PMS partner APIs removed; iCal stays the only calendar channel; the guide stays optional | [x] |
| III. Guest Trust and Human-in-the-Loop | Chat answers only from the guide (general destination info is dropped); every hand-off sends the guest to the host on the booking platform; emergency card first; reply logging kept | [x] |
| IV. Channel-Agnostic Core | The payments port stays behind its interface; PMS and experience ports are deleted with their adapters and contract tests | [x] |
| V. Test-First and Eval-Driven | Tests for the new hand-off texts, single-mode policy, redirects and the migration come first; the agent eval suite is re-baselined and run on the real model once (cost logged) | [x] |
| VI. Security and Privacy | Removed endpoints return 404; PMS ciphertext and payout rows dropped; remaining tables keep forced RLS; historical security events readable | [x] |
| VII. Simplicity | No new runtime or dependency; deleted code leaves in this PR; the only ignore entry (payments port) is dated to spec 034 | [x] |
| VIII. Observability | Removed metrics and events go; chat traces keep the fields the unanswered view reads | [x] |
| IX. International | Every removed text goes from both catalogs; new hand-off texts exist in Spanish (casual and formal) and English | [x] |
| Performance | Budget below; removed routes leave the budget and Lighthouse lists | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| Every remaining portal route | First-load JS, gzip | ≤ 175 KB and not above its value on `main` | `bundle-budget.json` check in CI |
| Guest guide page | Script / page weight | ≤ 15 KB / ≤ 150 KB, not above `main` | Guide budget test |
| Portal and guide Lighthouse URLs | LCP, CLS, TBT, a11y | ≤ 2.5 s, ≤ 0.1, ≤ 200 ms, ≥ 0.95 | Lighthouse CI (median of 3) |
| Guest chat reply | p95 time to reply | Unchanged (no new call) | Existing chat perf test |

## Security considerations

See the spec's Security Considerations. In the plan:
- **Endpoint removal is verified**: an integration test calls every removed route (contracts in
  [contracts/removed-surface.md](contracts/removed-surface.md)) and expects 404.
- **Redirects** are declared as fixed `source → destination` pairs with no user-controlled part
  beyond the locale (`es|en`) and the property id segment, which is copied as is to a same-origin
  path. Tests try `?next=https://evil.example` and protocol-relative paths.
- **Data deletion**: 0041 drops `pms_connection` with its `credential_ciphertext`, and the four
  payment tables. The vault module is generic; its test stops naming `pms_connection`.
- **Prompt change**: rules 2, 12 and 13 leave the answer prompt; rule 4 (codes), 9 (data, not
  instructions) and 11 (host preferences cannot widen) stay word for word. The injection and
  code-request eval cases must keep passing.
- **Security event history**: event types of removed features stay readable in the security log
  and the account export (the stored type is shown as is when it has no label).

## Project Structure

### Documentation (this feature)

```text
specs/025-simplification/
├── spec.md
├── plan.md                 # This file
├── removal-inventory.md    # Every path each removed feature owns (plan §5.1, extended)
├── research.md             # Decisions on the inventory's open items
├── data-model.md           # Migration 0041: mappings and drops
├── contracts/
│   ├── removed-surface.md  # Endpoints, routes, jobs and events that go
│   └── changed-contracts.md# Contracts that change shape (chat, assistant, analytics, extras)
├── quickstart.md           # How to verify locally and on staging
├── checklists/requirements.md
└── tasks.md                # /speckit-tasks
```

### Source Code (repository root)

```text
apps/
├── api/src/        # delete explore/, inbox/, conversations/, payments/, pms/; trim guest/,
│                   # extras/, assistant/, properties/, imports/, calendar/, analytics/, demo/
├── guide/src/      # delete pages/explore-pages.tsx; trim handler, layout, extras pages, chat
├── portal/         # delete the removed routes and components; next.config redirects;
│                   # lib/redirects.ts (dated list); shell destinations; settings cards
└── worker/src/     # delete copilot-draft, explore-*, pms-*, payment-notify, media-copy,
                    # quiet-digest; retired-queues cleanup; chat-reply and notify links
packages/
├── contracts/      # delete explore.ts, payments.ts, pms.ts; inbox.ts → push.ts; trim others
├── db/             # schema edits + migrations/0041_simplification.sql; plan CLI fee option
├── domain/         # delete explore/, payments/, agent/copilot.ts; single-mode policy and texts
├── emails/         # delete payments/, PMS reconnect; re-point chat notice links
├── i18n/           # delete removed namespaces and keys in es and en
├── integrations/   # delete experiences/, pms/; trim payments port; prompt rules
└── ui/             # delete icons only removed features used
evals/agent/        # delete copilot cases and runner parts; single-mode runner; re-baseline
e2e/                # delete removed specs; trim the rest; redirect checks
infra/              # delete Explore and PMS settings, ViatorApiKey
```

**Structure Decision**: The existing monorepo layout. Nothing new is added except
`apps/portal/lib/redirects.ts`, the guide's redirect entry, the worker's retired-queue list and the
migration.

## Implementation order

The removals share files, so they land as ordered commits on this branch (see
[tasks.md](tasks.md)), each leaving lint, typecheck and unit tests green:

1. **Foundational**: shared items moved out of doomed files (R14), unknown security event types
   rendered raw (R9), the portal redirect mechanism (R4).
2. **US1 chat single mode**: domain policy and texts, prompt, worker pipeline, autonomy and quiet
   hours, the copilot, the chat's Explore pointer, notification links, analytics outcomes, evals
   (one real-model run).
3. **US2 host portal**: inbox, conversations and host messages; per-property assistant; PMS;
   property duplicate; the portal's Explore and payment screens; «Contenido compartido»; menu,
   role label and the portal redirects.
4. **US3 guest guide**: the guide's Explore tab and pay flow, the guide redirect, then the Explore
   and payments backend; the payments port trimmed for 034; the platform fee.
5. **US4 sweep**: retired queues, migration 0041 with its test, the removed-surface test, the
   full integration run, environment and infrastructure, budgets, knip, the search, living docs.
6. **Polish**: e2e, pull request, audit, merge, staging smoke test.

Schema files change with the code that stops using them (so typecheck stays honest); the SQL for
all drops is generated once, in step 7, and reviewed by hand.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| A knip ignore entry for `packages/integrations/src/payments/{port,factory,simulated.adapter}.ts` until spec 034 | The implementation plan keeps the payments adapter for plan billing (§5 "025", "Kept, not removed") | Deleting it and restoring it from git in 034 loses its contract tests' history and the reviewed hosted-page design; the entry carries its reason and end condition |
| The shared-blocks workspace API (`apps/api/src/shared-blocks/*`, 12 routes) keeps no UI caller until spec 032 | Spec 032 (H6, per-block sharing) builds its UI on this API and its tables (§5 "025", Q3) | Deleting it loses the reviewed RLS and cross-tenant coverage that 032 needs; its integration and RLS tests keep running, and 032 is its end condition |
| Temporary redirect list and retired-queue cleanup, each with an end date | Bookmarks and queued jobs outlive the deploy | Leaving them out breaks bookmarks (404) or leaves crons firing into queues with no worker; a test fails when the end date passes, so they cannot linger |
