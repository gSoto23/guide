# Implementation Plan: Provider panel

**Branch**: `029-provider-panel` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/029-provider-panel/spec.md`

## Summary

Businesses in the Guidesk Benefits network get their panel in the portal at `/{locale}/provider`:
- **Sign-in (P1):** the accesses staff created in 027 sign in with an email code or Google, no
  passkey (founder decision, 2026-12-09). An access email no longer gets an empty host workspace at
  sign-up; the first panel visit turns the access active; a welcome shows once.
- **Business tenancy:** provider routes carry `:businessId`; the RLS interceptor sets the business
  settings from a `SECURITY DEFINER` lookup of the caller's access by email, and every new table's
  policies check them (research R1).
- **Validation (P2):** `/v/{code}` (the guest's QR) redirects to the result; typed codes accept the
  8 symbols alone. One narrow cross-tenant query feeds the shared validity rules; every attempt is a
  `code_validation`; limits, locks and pauses reuse `RateLimitService` and a generalised
  `LockoutService`, and every lock writes an `audit_warning`.
- **Purchase (P3):** one live purchase per validation, the client's `sendId` for idempotency, the
  invoice photo through a presigned upload processed like network images, the required location,
  the offer snapshot with generated commission columns, and points written by triggers. Corrections
  and cancellation for 30 minutes.
- **Offline queue (Q11):** a small IndexedDB queue in the panel, sending on load, `online` and every
  30 s while open; 20 purchases or 10 MB.
- **Redemption (P4)** at souvenir shops, debiting the ledger under 028's balance lock.
- **Statement (P5):** computed month figures from the rows; past months for the Dueño only.
- **Elsewhere:** A2 shows access status and keeps removed accesses; the guest's «Mis puntos» names the
  business and amount; retention jobs for photos and locations.

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (pnpm 12 + Turborepo); PL/pgSQL for the policy
functions and triggers.

**Primary Dependencies**:
- NestJS 12 on Fastify (API) with Better Auth (sessions, email OTP, Google);
- Next.js 16 + next-intl (portal), the shared shell and form components;
- Drizzle ORM and drizzle-kit; pg-boss workers; the sandbox file processor (sharp);
- the storage ports (S3 presigned POST, signed GET).

**Storage**: PostgreSQL 16 with forced row-level security:
- 6 new tables (`code_validation`, `invoice_photo`, `purchase`, `redemption`, `redemption_item`,
  `audit_warning`);
- `business_access` gains its life cycle; `points_entry` gains its foreign keys and `correction`;
- invoice photos in the uploads bucket, then the media bucket (private, signed reads).

**Testing**: Vitest unit (domain: money, points, code input, queue limits), integration (Testcontainers
PostgreSQL: db triggers and policies, API matrix and flows, worker jobs), Playwright e2e with axe at
375 and 1280 px (offline through the browser context), `lint:rls`, knip, the portal `bundle:check`,
Lighthouse CI on the provider sign-in page. Eval jobs run on the fake model.

**Target Platform**: AWS (SST), staging only; production stays off. Panel on phone browsers (iOS
Safari 17+, Chrome Android), desktop browsers for the rail layout.

**Project Type**: Web application monorepo (apps `api`, `portal`, `worker`, `sandbox`, `guide`; packages).

**Performance Goals**:
- Validation: one cross-tenant read, one lock check and one insert; p95 under 300 ms at the API.
- Compras and Estado: one query each for lines and totals over indexed `(business_id, device_time)`.
- Registering: the photo upload goes straight to storage; the purchase call is one transaction.

**Constraints**:
- No new npm dependency, no new Postgres extension, no service worker.
- Applied migrations are never edited; this spec adds `0051` (generated) and `0052` (custom).
- Location only on the purchase route; camera permission never requested.
- Business views never contain guest names, house names, links or contact data.
- No file under the eval path filters changes, so no paid eval runs.

**Scale/Scope**:
- 7 user stories;
- 2 migrations, 6 new tables, 2 changed tables, 6 policy functions, 6 trigger functions;
- 15 provider endpoints, 3 admin endpoints changed, 1 guest endpoint changed;
- 9 portal pages, 1 proxy redirect, 1 worker job, 1 sandbox purpose, 1 retention change.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Spec with Clarifications (the founder's sign-in decision of 2026-12-09); Q7, Q11, Q13, Q17, C17 and C18 answered in the UI plan; no open `[NEEDS CLARIFICATION]` | [x] |
| II. Official Channels and Optional Guide | No platform integration; the panel is for businesses, and a guest's access never depends on Benefits | [x] |
| III. Guest Trust and Human-in-the-Loop | No chat or agent change | [x] |
| IV. Channel-Agnostic Core | Money, points, code input, validity, the 24-hour window and queue limits are pure functions in `packages/domain`; storage, scanning and image processing stay behind existing ports | [x] |
| V. Test-First and Eval-Driven | Tests listed before each story's code; triggers and policies tested in PostgreSQL; the role matrix over every endpoint; races and replays; no prompt change, so no eval run | [x] |
| VI. Security and Privacy | SEC-05, 10, 14, 16, 20, 22–25, 28 planned (spec's Security Considerations); RLS on every new table; no guest data in business views; photos private and re-encoded; locations kept 12 months; money in whole colones with generated commission columns and an append-only points ledger; staff access changes stay in `admin_action` | [x] |
| VII. Simplicity | Reuses Better Auth, the RLS interceptor, `RateLimitService`, `LockoutService`, the network-image upload and processing path, the shell components and 028's validity; no new dependency; deletes `points_entry.source_id` and 027's hard delete of accesses; knip green | [x] |
| VIII. Observability | Provider endpoints traced like their neighbours; validation results, locks, pauses and queue sends counted in logs with ids only; photo job failures in error tracking | [x] |
| IX. International | Panel strings in Spanish and English; colones with the locale's marks; days and months in the business's time zone | [x] |
| Performance | Budget below | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| Portal provider routes (`/provider`, `/provider/validate/[code]`, `…/purchase`, `…/redeem`, `/provider/purchases`, `/provider/statement`, `…/history`, `/provider/welcome`, `/provider/sign-in`) | First-load JS | ≤ 175 KB each; the queue and photo code only on the purchase and Compras routes | `bundle-budget.json` check |
| `/es/provider/sign-in` | LCP p75, mid-range mobile on 4G | ≤ 2.5 s, text LCP | Lighthouse CI |
| `POST …/validations` | Queries | ≤ 5 (access settings, lock check, code lookup, offer, insert) | Integration test counting queries |
| `GET …/purchases` and `GET …/statement` with 500 purchases | Queries | ≤ 4, the same for 5 and 500 purchases | Integration test counting queries |
| Invoice photo on the phone | Size | ≤ 500 KB after downscaling, long edge ≤ 1 600 px | Unit test of the downscaler's loop; e2e checks the upload size |

## Project Structure

### Documentation (this feature)

```text
specs/029-provider-panel/
├── plan.md              # This file
├── research.md          # Decisions R1–R16
├── data-model.md        # Tables, policies, triggers
├── quickstart.md        # Checks
├── contracts/
│   └── provider-api.md  # Endpoints and the role matrix
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
packages/
├── domain/src/provider/            # money.ts (commission, guest pays), window.ts (24 h, 30 min),
│                                   # code-input.ts (8 symbols + prefix), queue-limits.ts
├── contracts/src/provider.ts       # zod shapes for /v1/provider
├── db/src/schema/provider.ts       # code_validation, invoice_photo, purchase, redemption(_item), audit_warning
├── db/src/schema/network.ts        # business_access life cycle
├── db/src/schema/benefits.ts       # points_entry foreign keys and `correction`
├── db/src/rls.ts                   # withRlsContext gains businessId
├── db/migrations/0051_*.sql        # generated
├── db/migrations/0052_provider_rls.sql
└── i18n/messages/{es,en}.json      # `provider` namespace; admin.accesses statuses; guest.* correction
apps/api/src/
├── provider/                       # provider.module.ts, provider.controller.ts (me, business, welcome),
│                                   # validations.{controller,service}.ts, codes.service.ts (lookup),
│                                   # purchases.{controller,service}.ts, invoice-photos.service.ts,
│                                   # redemptions.{controller,service}.ts, statement.{controller,service}.ts,
│                                   # caller.ts (providerCaller), limits.service.ts
├── common/rls.interceptor.ts       # businessId param → business settings
├── auth/auth-events.service.ts     # no workspace for access emails
├── auth/lockout.service.ts         # policy argument
├── admin/accesses.service.ts       # status, soft remove, reopen
├── benefits/benefits-read.service.ts  # Mis puntos names and amounts
└── uploads/uploads.service.ts      # keyed upload form (027 photos and invoices)
apps/worker/src/jobs/
├── clean-image.ts                  # scan and media_image cleaning, shared with 027
├── invoice-photo-process.ts        # scan, sandbox, ready/rejected
└── retention.ts                    # orphan photos (24 h), photos (24 months), locations (12 months)
apps/portal/
├── app/[locale]/(auth)/provider/sign-in/page.tsx
├── app/[locale]/(provider)/provider/{layout,page}.tsx, welcome/, validate/[code]/{page,purchase/page,redeem/page}.tsx,
│   purchases/page.tsx, statement/{page,history/page}.tsx
├── components/provider/*           # ProviderGate, ProviderShell, BusinessSwitcher, CodeEntry, ScanHint,
│                                   # ValidationResult, PurchaseForm, InvoicePhotoInput, LocationGate,
│                                   # QueueBanner, PurchaseRow, RedeemChecklist, StatementView, OfferCallout,
│                                   # HowItWorksSteps, InstallCard
├── lib/provider/{api,queue,photo,location,business}.ts
├── lib/permissions.ts, lib/csp.ts, proxy.ts, next.config.ts   # location route, /v/{code} redirect
├── public/provider.webmanifest     # display: browser
├── components/admin/business-accesses.tsx (027)   # status column, removed accesses
└── components/start-redirect.tsx   # provider-only accounts
e2e/specs/provider-{validate,purchase,offline,redeem,statement}.spec.ts, e2e/helpers/provider.ts
```

**Structure Decision**: the panel joins the existing portal and API as a new route group and module,
following the admin portal's shape (027): one module per area, contracts shared, policies in a
custom migration. No new app or package.

## Deviations from the plans

- **Statement documents** (P5's invoices, paid status, «Pagado el …») wait for spec 031; Estado shows
  computed figures and the payment rule without account numbers (spec FR-034).
- **The home-screen shortcut** is a web manifest with `display: "browser"`; there is no service worker,
  so no install prompt and no offline page (Q13, ADR-0013).
- **The admin «lift pause» action** for a business paused twice in 7 days is spec 033; until then
  staff use the runbook query.

### Found while building

- **Migration `0053`** adds the invoice photo status `purged`: the 24-month retention rule deletes
  the files but keeps the row, which the purchase points to (T058).
- **Links into «Registrar compra» are plain links**, a full page load, because Permissions-Policy is
  per document and only the purchase route allows `geolocation=(self)` (research R9 note).
- **The report link** («¿Una compra mal registrada? Avísale a Guidesk») is per purchase in Estado as in
  Compras, with the code and date in the subject; one shared component (FR-037).
- **Orphan photos** include a photo replaced by a correction: no purchase points to it any more.
- **Lockout keys** are `provider:access:{id}` and `provider:business:{id}` (research R4 named them with
  a hyphen); the runbook is `docs/operations/provider-panel.md`.
- **Business accesses keep their row when removed**, so security.md's "deleted after 30 days" for
  removed accesses now defers deleting the email to OQ-35.

### Changed in review (PR #79)

- **Commissions in bigint** (B1): the generated columns multiply `total_crc::bigint` and cast back;
  edited in `0051` itself, which no environment had applied.
- **Photo links need only a valid validation** (B2): the purchase judges the 24 hours by the device
  time, so a kept purchase sent after 24 hours, or a correction's new photo, gets its link.
- **A Caja reads today only** (B3): `GET …/purchases?day=` answers 404 for another day, and the
  invoice for a purchase before the running month, for a Caja (FR-035, AC-SEC-002).
- **Photo links have their own limit** (S1), 60 per access per 10 minutes; **the purchase checks the
  upload with a HEAD request** (S2, `ObjectStoragePort.exists`); **code pages send no referrer**
  (S3, B-06).
- **«Meses anteriores»** lists past months only, at most 24 (N1); **a reopened access starts as new**
  through the `business_access_reopen` trigger (N2); **`purchase_business_update`** checks the role
  like every other policy (N3).

## Complexity Tracking

No constitution violations to justify.
