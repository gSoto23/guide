# Implementation Plan: Admin base (staff access, businesses and offers, souvenirs, accounts)

**Branch**: `027-admin-base` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/027-admin-base/spec.md`

## Summary

Guidesk staff get an admin portal at `/{locale}/admin`:
- **Access:** staff are accounts with the existing `user.is_staff` flag, granted only by a new
  founder command. Every admin request is checked on the server: no staff flag → not found; no
  passkey sign-in or confirmation in the last 12 hours → the passkey dialog. Writes on money and
  access (offers, plans and limits, top-ups, business accesses, the AI-help cap, demo accounts and
  «Sacar de la red») also need a passkey in the last 10 minutes (FR-005, founder decision of
  2026-12-09 on standards A-03).
- **Admin record:** every staff write leaves an append-only `admin_action` row with the staff
  member, action, target, time and masked before/after values, in the same transaction.
- **Comercios y ofertas (A2):** businesses with category, zone (La Fortuna, seeded), contract date,
  the 026 address fields and map picker, hours, up to 6 photos, social links and WhatsApp booking
  settings; status chips and a master-detail layout; status changes active ↔ warned → out with
  confirmation; one current offer per business as immutable versions in basis points; pending panel
  accesses (Dueño, Caja).
- **Catálogo de souvenirs (A3):** souvenirs of Souvenirs-category shops with points, agreed cost in
  colones and Activo/Pausado.
- **Cuentas y planes (A7):** the host account list with search, plan and custom-limit changes,
  reply top-ups and corrections, demo accounts, and the AI-help cap per property, which is enforced
  at interview start and block redraft.
- **Removed:** the founder's plan commands (5) and the demo command, with their scripts, helpers and
  docs.

Network tables use RLS with an `app_is_staff()` predicate. Host accounts are read and changed
through the owner handle, reusing the plan tool's tested functions. Photos use a small network image
pipeline that reuses the sandbox's image cleaning.

## Technical Context

**Language/Version**: TypeScript 6 on Node.js 24 (monorepo: pnpm 12 + Turborepo)

**Primary Dependencies**:
- NestJS 12 on Fastify (API) with Better Auth (passkeys, sessions);
- Next.js 16 + next-intl (portal);
- pg-boss 12 (worker) and the sandbox file processor (sharp);
- Drizzle ORM and drizzle-kit;
- Vitest and Playwright (virtual authenticator for passkeys).

**Storage**: PostgreSQL 16 with forced row-level security: 8 new network tables and 1 new tenant
table; S3 uploads and media buckets (staff photos under a reserved all-zeros scope, research R11).

**Testing**: Vitest unit and integration tests (Testcontainers PostgreSQL), Playwright e2e with axe,
the RLS lint, knip, the portal bundle check, header tests. Eval jobs run on the fake model (no eval
input changes).

**Target Platform**: AWS (SST), staging only; production stays off.

**Project Type**: Web application monorepo (apps `api`, `guide`, `portal`, `worker`, `sandbox`;
packages).

**Performance Goals**:
- Admin routes stay ≤ 175 KB first-load JS; the map picker and the distrito list load on demand.
- Account search over 1 000 accounts answers in under 1 s (one indexed query per page of 25).

**Constraints**:
- No new npm dependency and no new Postgres extension.
- Applied migrations are never edited.
- No file under the eval path filters changes (`packages/domain/src/guides/`,
  `packages/domain/src/agent/`, `packages/domain/src/properties/restricted-values.ts`, the LLM
  adapters, `evals/`), so no paid eval runs.
- Restricted values never enter `admin_action`.

**Scale/Scope**:
- 6 user stories;
- 2 migrations (`0045` generated, `0046` RLS, triggers, function, seed);
- 9 new tables;
- about 30 admin endpoints, 6 admin pages;
- 6 founder commands removed, 2 added.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle (Guidesk constitution) | Check | Status |
|---|---|---|
| I. Spec-First | Spec with Clarifications (session 2026-12-09); no open `[NEEDS CLARIFICATION]` | [x] |
| II. Official Channels and Optional Guide | No platform integration changes; no guest-facing change in this spec | [x] |
| III. Guest Trust and Human-in-the-Loop | No chat change. The AI-help cap stops guide-building AI before the model; the host still reviews every draft | [x] |
| IV. Channel-Agnostic Core | Offer math, statuses, hours and snapshots are pure functions in `packages/domain`; WhatsApp is a stored number, links are built in 030 | [x] |
| V. Test-First and Eval-Driven | Tests listed before each story's code; money math (basis points, sums, rounding of displays) unit-tested; authorization matrix over every admin route; no prompt change, so no eval run | [x] |
| VI. Security and Privacy | SEC-27 (staff flag, passkey 12 h, fresh step-up on money and access writes, append-only admin record without restricted values); SEC-28 (RLS on every new table, matrix tests); SEC-10 (image cleaning reused); SEC-29 (picker CSP only on the two business form routes); money in whole colones and basis points | [x] |
| VII. Simplicity | Reuses `is_staff`, the plan tool, the address fields and map picker, the sandbox image path and the step-up dialog; deletes the six replaced commands with their helpers and docs; knip green | [x] |
| VIII. Observability | Admin endpoints traced like their neighbors; every staff write in `admin_action`; staff grants in the security log; AI-help refusals counted | [x] |
| IX. International | Admin pages in Spanish and English; percentages with the locale's decimal mark; colones as whole numbers with ₡; times in Costa Rica time | [x] |
| Performance | Budget below | [x] |

## Performance Budget

| Surface or path | Metric | Budget | Verified by |
|---|---|---|---|
| Portal `/admin/businesses`, `/admin/souvenirs`, `/admin/accounts` | First-load JS | ≤ 175 KB | `bundle-budget.json` check |
| Portal `/admin/businesses/new` and `/admin/businesses/[businessId]` | First-load JS | ≤ 175 KB (picker and distrito list outside the first load) | `bundle-budget.json` check |
| Every host portal route | First-load JS | Not more than 2 KB above `main` | `bundle-budget.json` check |
| `GET /v1/admin/accounts?q=` with 1 000 accounts | Server time | < 1 s | Integration test with 1 000 seeded workspaces |
| Interview start and block redraft | Added work | One upsert before the existing daily limit | Integration test |

## Project Structure

### Documentation (this feature)

```text
specs/027-admin-base/
├── spec.md
├── plan.md               # This file
├── research.md           # Decisions R1–R17
├── data-model.md         # Tables, columns, rules, RLS
├── contracts/
│   └── api.md            # Admin endpoints, host-side change, founder commands
├── quickstart.md         # Local, automated and staging checks
├── checklists/requirements.md
└── tasks.md              # /speckit-tasks
```

### Source Code (repository root)

```text
apps/
├── api/src/
│   ├── admin/            # one AdminModule: AdminGuard, @AdminRoute, AdminLogService, me and
│   │                     # zones; businesses (status, offers, accesses, photo order); images;
│   │                     # souvenirs; accounts (plan, top-ups, demo, settings)
│   ├── interviews/       # AI-help cap at start
│   ├── guides/           # AI-help cap at redraft
│   ├── account/          # /v1/me isStaff
│   └── cli/demo-seed.ts  # deleted
├── portal/
│   ├── app/[locale]/(admin)/admin/  # layout, businesses (list, new, [id]), souvenirs, accounts
│   ├── components/admin/            # AdminFrame, destinations, BusinessList, BusinessForm,
│   │                                # HoursEditor, OfferEditor, AccessList, StatusDialog,
│   │                                # PhotoManager, SouvenirTable, SouvenirForm, AccountsTable,
│   │                                # AccountPanel, TopUpControl, DemoAccountForm, AiHelpCapField
│   ├── components/properties/       # AddressFields, MapPicker: shared i18n namespaces
│   ├── lib/csp.ts, lib/permissions.ts  # picker routes add the business forms
│   └── lib/admin-api.ts             # typed admin calls
├── worker/src/jobs/      # network-image.process; scan helper shared with media-process
└── sandbox/              # unchanged (image path reused)
packages/
├── contracts/src/admin.ts # businesses, offers, accesses, images, souvenirs, accounts, settings
├── db/
│   ├── src/schema/network.ts, admin.ts   # new tables
│   ├── src/admin/accounts.ts             # listAccounts, account detail
│   ├── src/plans/admin.ts                # actor + admin_action; CLI formatters removed
│   ├── src/ai-help.ts                    # consumeAiHelp
│   ├── src/cli/staff.ts                  # staff:grant, staff:revoke
│   ├── src/cli/plan.ts                   # deleted
│   └── migrations/0045, 0046
├── domain/src/network/, admin/, security-policy.ts, security-events.ts
└── i18n/                 # admin namespace (es, en); shared address/map namespaces
scripts/aws-task.sh       # staff added; plan and demo removed
e2e/                      # admin-businesses, admin-souvenirs, admin-accounts; plan helper → SQL
docs/                     # pilot-readiness, security.md (SEC-27 session value), operations notes
```

**Structure Decision**: The existing monorepo layout. Admin API modules sit beside the host
modules, each with `@AdminRoute()`. Pure rules (offers, statuses, hours, snapshots) live in
`packages/domain`; host-account queries live in `packages/db` next to the plan tool they reuse.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Host accounts read and changed through the owner handle (no RLS) | Staff work across every workspace; the plan tool already runs this way | Staff policies on eight tenant tables would widen every host query's policy set (research R5). The `AdminGuard` and the matrix tests protect the endpoints |
| A second, small image pipeline (`network_image`) | Business and souvenir photos have no workspace | Making `upload.workspace_id` and `media_object.workspace_id` nullable touches RLS and queries on two tenant tables (research R11); the cleaning step and scan wait are shared, not copied |
| A trigger that keeps offer versions immutable | Purchases from 028 snapshot an offer ID; a later edit would change past statements | An application-only rule can be bypassed by any future code path |
| Standards A-03 waived for the business profile, photos and souvenirs: they need the 12-hour passkey sign-in, not a 10-minute step-up | Founder decision of 2026-12-09, answer «Dinero y accesos (Recomendado)» to the option «Vuelve a pedir la passkey en lo que toca dinero o accesos: ofertas y comisiones, planes y límites, recargas y correcciones, accesos del comercio, tope de IA, cuentas demo y «Sacar de la red». Perfil, fotos y souvenirs quedan solo con la entrada de 12 h. Excepción anotada para el resto.» | A step-up on every write would ask staff for the passkey every 10 minutes while they load a business's profile and photos, which move no money and grant no access; those writes still need staff, a passkey within 12 hours and leave an admin record |

## Security considerations

See the spec's Security Considerations. In the plan:
- **Staff check** (research R2): `AdminGuard` on every admin controller; a test lists every route
  registered under `/v1/admin` and fails if one lacks the guard. `AdminStepUp` adds the 10-minute
  passkey check on the money and access writes (FR-005); the same test lists which routes must
  have it and fails when one is missing.
- **RLS** (research R3): `app_is_staff()` reads `user.is_staff` for the request's user; network
  tables are invisible to host and anonymous sessions; `lint:rls` covers all of them.
- **Admin record** (research R4): append-only by trigger and grants; `adminSnapshot` masks
  sensitive keys and caps size.
- **Accounts** (research R5): the owner handle is used only inside `admin-accounts`, behind the
  guard; the search term is escaped for `ILIKE`.
- **Uploads** (research R11): presigned POST with type and size in the policy, malware scan, magic
  bytes, re-encode to WebP, metadata stripped, private bucket, 15-minute signed reads.
- **Demo** (research R6): refused on production by the API, not only hidden.
- **Docs:** SEC-27 in `docs/architecture/security.md` records the 12-hour value as set; the
  admin audit log data class stays as written.
