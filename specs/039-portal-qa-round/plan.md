# Implementation Plan: Portal QA round (039)

**Branch**: `039-portal-qa-round` | **Date**: 2026-12-21 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/039-portal-qa-round/spec.md`

## Summary

The demo's code becomes the seed: `apps/api/src/demo` moves to `apps/api/src/seed`, loses its marks,
takes a host and a business email (creating either account when missing), runs as the master
administrator and runs as a command instead of an admin action. Every `demo` filter, label, choice
and route goes, in the API, the worker, the portal, the guide and the database, whose marks leave in
one migration that drops the removed feature's columns, triggers and functions. A second migration
lets a purchase have no receipt photo. A third adds the master administrator and invitations for
«Usuarios». The four-card rows get a column rule that gives four or two. Three fixes from the PR
#150 review (IPv6 by /64, guide media by id, ids in the admin log) and the approved portal screens,
built by four builders from one base, complete the PR. The reset moved to spec 040.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 24

**Primary Dependencies**: NestJS on Fastify (the seed boots an application context for the vault,
storage and job queue), Drizzle, Next.js and React, next-intl. **No new dependency.**

**Storage**: PostgreSQL 18 with row security. **Three migrations**: `0070_receipt_photo_optional`
(drops a NOT NULL, redefines `purchase_guard`), `0071_no_demo` (drops the demo columns, triggers
and functions; redefines the zone and code-lookup functions without a kind) and `0072_staff_users`
(`user.is_master`, `staff_invitation`, `session_assurance.staff_change_at`; additive). The second
drops the removed feature's data only, which the founder allowed on staging; production holds none,
and the coordinator empties staging with spec 040's reset before this PR lands. The example stay
(design D5) may add a fourth, additive one.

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
| V. Privacy and security | Stage checks, no role grants, counts-only output; the photo's loss of evidence is recorded as a risk; «Usuarios» needs the master and one passkey confirmation per change; IPv6 by /64; media by id behind a stay session; no email in logs | Pass |
| VI. Money correct | Points, commissions and earnings don't depend on the photo; every row now counts in the ledger reports | Pass |
| VII. Simple, tested, no unused code | The demo's code is moved or deleted in this PR; knip stays green | Pass |
| VIII. Observable | The commands print counts; the A4 lists show «Sin foto» | Pass |

## Project Structure

```text
apps/api/src/seed/          the old demo, without marks (content, history, money, network, photos,
                            invoice-image) plus video.ts and pdf.ts that draw the new files
apps/api/src/cli/seed.ts    the command: parses the emails, checks the stage, boots the context
apps/api/src/admin/         loses createDemo, demoAllowed and includeDemo; gains staff-users (Usuarios)
apps/api/src/provider/      the photo is optional
apps/worker/src/jobs/       no demo skips
packages/db/src/staff-admin.ts setMaster, and setStaff refuses the master
packages/db/migrations/     0070, 0071, 0072
apps/portal/components/admin/ no «Incluir demo», no «Cuenta de demostración», «Sin foto»
apps/portal/components/provider/ the photo step is optional; the queue sends no photo
apps/guide/src/pages/       no «Demo» booking note
apps/api/src/billing/       reply packs (simulated gateway only)
apps/portal/components/     admin (01 to 12), provider (13 to 16), extras (17 to 22), plan (23 to 25)
packages/emails/src/network/staff-invitation.ts the invitation email
scripts/aws-task.sh         seed and staff master actions
```

## Complexity Tracking

| Choice | Why | Simpler option rejected |
|---|---|---|
| The seed boots a NestJS application context | The vault, storage and job queue are built from the API's own config, as the admin action did | Rebuilding them by hand in the command would copy the API's wiring |
| One confirmation per «Usuarios» change, stamped on the session's assurance row | A recent passkey alone would let one confirmation make many changes | A separate one-time token table adds a table and a cleanup for the same guarantee |
