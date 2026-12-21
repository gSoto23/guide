# Implementation Plan: No demo mode, a seed and a reset for test stages, an optional receipt photo (039)

**Branch**: `039-portal-qa-round` | **Date**: 2026-12-21 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/039-portal-qa-round/spec.md`

## Summary

The demo's code becomes the seed: `apps/api/src/demo` moves to `apps/api/src/seed`, loses its marks,
takes three emails and runs as a command instead of an admin action. Every `demo` filter, label,
choice and route goes, in the API, the worker, the portal, the guide and the database, whose marks
leave in one migration that drops the removed feature's columns, triggers and functions. A second
migration lets a purchase have no receipt photo. A reset command in `packages/db` empties a stage
with the migration user's rights. The four-card rows get a column rule that gives four or two.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 24

**Primary Dependencies**: NestJS on Fastify (the seed boots an application context for the vault,
storage and job queue), Drizzle, Next.js and React, next-intl. **No new dependency.**

**Storage**: PostgreSQL 18 with row security. **Two migrations**: `0068_receipt_photo_optional`
(drops a NOT NULL, redefines `purchase_guard`) and `0069_no_demo` (drops the demo columns,
triggers and functions; redefines the zone and code-lookup functions without a kind). The second
drops the removed feature's data only, which the founder allowed on staging; production holds none.

**Testing**: Vitest (unit, and integration on disposable PostgreSQL), Playwright in Linux Chromium

**Target Platform**: current browsers; the commands run on Node in the API image

**Project Type**: monorepo (`apps/api`, `apps/guide`, `apps/portal`, `apps/worker`, `packages/*`)

**Constraints**: the portal's 175 KB per route; no paid call; the seed never calls the AI model or a
notification channel; synthetic content only

**Scale/Scope**: about 90 files lose the demo; one new command, one moved command

## Constitution Check

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Host value first | The founder's QA round; the seed shows every screen full | Pass |
| II. Official channels, optional guide | No platform integration changes | Pass |
| III. Agent answers from the guide | The seed writes stored answers; it never calls the model | Pass |
| IV. Domain core independent | The seed's video and PDF are drawn in code; no new adapter | Pass |
| V. Privacy and security | Stage checks, no role grants, counts-only output; the photo's loss of evidence is recorded as a risk | Pass |
| VI. Money correct | Points, commissions and earnings don't depend on the photo; every row now counts in the ledger reports | Pass |
| VII. Simple, tested, no unused code | The demo's code is moved or deleted in this PR; knip stays green | Pass |
| VIII. Observable | The commands print counts; the A4 lists show «Sin foto» | Pass |

## Project Structure

```text
apps/api/src/seed/          the old demo, without marks (content, history, money, network, photos,
                            invoice-image) plus video.ts and pdf.ts that draw the new files
apps/api/src/cli/seed.ts    the command: parses the emails, checks the stage, boots the context
apps/api/src/admin/         loses createDemo, demoAllowed and includeDemo
apps/api/src/provider/      the photo is optional
apps/worker/src/jobs/       no demo skips
packages/db/src/cli/reset.ts the reset command
packages/db/migrations/     0068, 0069
apps/portal/components/admin/ no «Incluir demo», no «Cuenta de demostración», «Sin foto»
apps/portal/components/provider/ the photo step is optional; the queue sends no photo
apps/guide/src/pages/       no «Demo» booking note
scripts/aws-task.sh         seed and reset actions
```

## Complexity Tracking

| Choice | Why | Simpler option rejected |
|---|---|---|
| The seed boots a NestJS application context | The vault, storage and job queue are built from the API's own config, as the admin action did | Rebuilding them by hand in the command would copy the API's wiring |
| The reset lives in `packages/db` | It needs only the database and the migration user's rights, like the staff command | Putting it in the API image's code adds nothing and gives it the API's rights model |
