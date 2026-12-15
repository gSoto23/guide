# Implementation Plan: Demo network data and a complete test house (031b, D1)

**Branch**: `031b-demo-network-data` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/031b-demo-network-data/spec.md`

## Summary

The demo command (spec 014, admin endpoint from spec 027) gains the commission network:

- a shared demo network made once (a demo zone, six businesses, offers, photos, souvenirs);
- per demo workspace, codes, purchases with drawn invoice photos, bookings, statements, earnings
  and a paid payout;
- a third, complete house, «Casa Demo Completa»;
- 45 photos stored and processed through the host upload path.

A stored `demo` mark on ten tables keeps all of it out of real guests, real money, emails and
reports (research R1, R10). The plan follows the recommended answers to Q1–Q4; a different
answer changes only the FRs the checklist names.

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (pnpm 12 + Turborepo)

**Primary Dependencies**: NestJS 12 on Fastify (API), Next.js 16 (portal), React 19 server
rendering (guide), Drizzle ORM, pg-boss (worker). No new dependency: the photos are encoded once
with the sandbox's existing `sharp`, and invoice images are drawn with `node:zlib` (research R5,
R6).

**Storage**: PostgreSQL 16 with forced RLS. One additive migration, `0063_demo_mark.sql`
(data-model.md). S3 uploads bucket through the existing `ObjectStoragePort`, which gains `put`.

**Testing**:
- Vitest: domain (the earnings day picker), API integration (the seed, exclusions, guest and
  validation paths), worker integration (statement close, collections, booking tick).
- Playwright e2e: the guest Benefits pages of a demo stay, and the disabled booking button.
- No prompt or eval path changes (research R12).

**Target Platform**: AWS staging through SST (unchanged; no infrastructure change)

**Project Type**: web application (portal, guest guide, API and worker monorepo)

**Performance Goals**: making a demo workspace within 10 seconds, not counting photo processing
(SC-007). Uploading 45 photos of ≤150 KB is about 6.6 MB, sent with bounded concurrency.

**Constraints**:
- Assets ≤150 KB each, ≤6.6 MB in all (FR-024).
- Portal and guide bundle budgets unchanged.
- WCAG 2.2 AA for the disabled booking button and its note.
- Refused on production (unchanged).

**Scale/Scope**: 6 demo businesses shared by every demo workspace; per workspace about 24
purchases, 8 bookings and 45 photos.

## Constitution Check

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Scope from plan §5 D1 and the founder's 2026-12-14 requests. Q1–Q4 went to the founder with recommendations; the plan follows them, and the checklist notes what each other answer changes | [x] |
| II. Official Channels and Optional Guide | No platform integration. A demo business never produces a WhatsApp link | [x] |
| III. Guest Trust and Human-in-the-Loop | No chat change. Demo guests see only demo businesses | [x] |
| IV. Channel-Agnostic Core | Earnings timing uses the domain's payout functions; no provider code | [x] |
| V. Test-First and Eval-Driven | Exclusion tests come before each change, with demo and real data side by side. No eval path changes | [x] |
| VI. Security and Privacy | SEC-06, 10, 14, 16, 22, 23, 25, 26, 27, 28 and 30 as the spec lists. Money paths exclude `demo` explicitly; payout details are sealed by the vault | [x] |
| VII. Simplicity and No Unused Code | One mark column per table, copied by existing triggers. The seed is split into small modules; nothing replaced is left behind | [x] |
| VIII. Observability | One security event and one admin record per run, as today; photo processing logs like host uploads | [x] |
| IX. International | The «Demo» note and labels in es and en; the demo content in both | [x] |
| Performance | Budget below | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| `POST /admin/accounts/demo` | Server time, first run (network + 45 uploads) | ≤ 10 s locally | `demo-seed.test.ts` timing |
| Guest business list | p95 server time | Unchanged (one more equality filter) | existing benefits perf test |
| API image | Size | +≤ 6.6 MB (assets) | the asset size test |

## Project Structure

### Documentation (this feature)

```text
specs/031b-demo-network-data/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/db/migrations/0063_demo_mark.sql        # marks, zone matching, checks
packages/db/src/schema/{network,benefits,provider,bookings,money}.ts   # demo columns
packages/integrations/src/storage/                # ObjectStoragePort.put (S3 + local)
packages/domain/src/money/demo-history.ts         # picks purchase days for each earning state
apps/api/src/demo/
├── seed.ts            # orchestrates; gains upload storage and job queue deps
├── content.ts         # + Casa Demo Completa, shared block, photo slots
├── network.ts         # the shared demo network, made once (advisory lock)
├── network-content.ts # the demo zone, six businesses, offers and souvenirs
├── benefits-history.ts # codes, validations, purchases with drawn invoices
├── bookings-history.ts # bookings in each state, moved as the business, guest or system
├── money.ts           # statements, payout details, closed batch, paid payout
├── photos.ts          # stores assets as uploads, queues processing after commit
├── invoice-image.ts   # draws the «DEMO» invoice JPEG
└── assets/            # 45 WebP + CREDITS.md
apps/api/src/benefits/benefits-read.service.ts    # same-kind businesses
packages/db/migrations/0063_demo_mark.sql        # provider_code_lookup: same-kind codes
apps/api/src/bookings/guest-bookings.service.ts   # refuse demo businesses
apps/api/src/admin/{payouts,bank-list,collections,businesses,souvenirs}*.ts   # exclusions, labels
apps/worker/src/jobs/{statement-close,collections-tick,money-emails,booking-tick}.ts
apps/guide/src/pages/{benefits-pages,booking-page}.tsx   # disabled button with «Demo» note
apps/portal/app/[locale]/(admin)/admin/{collections,payouts,businesses,souvenirs}/   # filter, labels
packages/i18n/messages/{es,en}/*.json                       # new strings
```

## Complexity Tracking

| Addition | Why needed | Simpler alternative rejected because |
|---|---|---|
| A stored `demo` column on ten tables | Purging a workspace nulls `workspace_id` on earnings and payouts, so a joined mark would vanish (R1) | Joining `workspace.demo` loses the mark on purge and lets demo earnings into a real payout |
| `ObjectStoragePort.put` | The founder asked for the host upload path; the API can write uploads but not media (R5) | Writing the media bucket needs an IAM change and skips the scan and processing |
| A small JPEG writer | Invoice images drawn by the seed, with no dependency (R6) | `sharp` in the API adds a dependency; a stored sample isn't drawn |
