# Integration Review Standards

> **Status:** v1.0 · **Owner:** Founder · **Reviewer:** the continuous code auditor (a Claude Code
> session) · **Last updated:** 2026-12-08 ·
> **Related:** [Constitution](../../.specify/memory/constitution.md) ·
> [Security](../architecture/security.md) · [Performance](../architecture/performance.md) ·
> [Baseline audit 2026-12-08](baseline-2026-12-08.md) ·
> [OWASP ASVS 5.0](https://github.com/OWASP/ASVS/tree/v5.0.0)

Every pull request of the commission-network integration ("Guidesk Benefits": stay codes, the
provider panel, purchases and commissions, guest points, WhatsApp bookings, host earnings and
payouts, the admin portal, per-property plans) passes this checklist before it merges. The
reviewer checks the diff against the spec, plan and tasks in `specs/NNN-*/`, the constitution,
the UI plan (`docs/plans/commission-network-ui-integration.md`) and the items below.

## How to use it

- **BLOCKING:** the PR does not merge until it is fixed. A BLOCKING item can only be waived by
  the founder in writing, with the reason recorded in the spec's Complexity Tracking.
- **SHOULD:** fix it in the same PR unless there is a stated reason; otherwise it becomes a task
  in the spec's `tasks.md` before the phase ends.
- **NIT:** style or clarity; fix it when convenient.
- A review replies with findings as `LEVEL file:line — problem — fix`. The reviewer sends
  `APPROVED <sha>` only when nothing BLOCKING is left on that exact commit.
- References: `ASVS Vx.y` is a section of OWASP ASVS 5.0 (Level 2 requirements of that
  section apply); `C-I..C-IX` are the constitution's principles; `SEC-xx` are the controls in
  `docs/architecture/security.md`; `PERF §n` is a section of `docs/architecture/performance.md`.

## 0. Automated gates

All of these run in CI (`.github/workflows/ci.yml`, `codeql.yml`) and must be green on the PR's
head commit. The reviewer also runs the fast ones in the review worktree.

| ID | Level | Gate | Command | Reference |
|---|---|---|---|---|
| G-01 | BLOCKING | Frozen lockfile installs | `pnpm install --frozen-lockfile` | SEC-12, ASVS V15.2 |
| G-02 | BLOCKING | No tracked Finder or iCloud copies (`name 2.ts`) | CI step "No Finder copies" | C-VII |
| G-03 | BLOCKING | No high or critical advisory in runtime dependencies | `pnpm audit --prod --audit-level high` | SEC-12, ASVS V15.2 |
| G-04 | BLOCKING | Formatting | `pnpm format:check` | C-VII |
| G-05 | BLOCKING | No unused files, exports, types, dependencies, binaries | `pnpm knip` | §6 below |
| G-06 | BLOCKING | Lint with zero warnings | `pnpm lint` (passes `--max-warnings 0`) | C-V |
| G-07 | BLOCKING | Type check | `pnpm typecheck` | C-V |
| G-08 | BLOCKING | Every tenant or app-reachable table has forced RLS | `pnpm lint:rls` | SEC-14, C-VI |
| G-09 | BLOCKING | Unit and integration tests | `pnpm test`, `pnpm test:integration` | C-V |
| G-10 | BLOCKING | Build | `pnpm build` | |
| G-11 | BLOCKING | Portal initial JS ≤ 175 KB gzip per route | `pnpm --filter @guidesk/portal bundle:check` | PERF §1 |
| G-12 | BLOCKING | Guide script ≤ 15 KB gzip, first visit ≤ 150 KB | `pnpm --filter @guidesk/guide size:check` | PERF §1 |
| G-13 | BLOCKING | Lighthouse: LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms, a11y ≥ 0.95 | `pnpm perf:lighthouse`, `pnpm perf:lighthouse:guide` | PERF §1, §6 |
| G-14 | BLOCKING | CodeQL `security-and-quality` has no new alert | GitHub code scanning | SEC-12 |
| G-15 | BLOCKING | GitGuardian and GitHub secret scanning are clean | GitHub checks | SEC-12, ASVS V13.3 |
| G-16 | BLOCKING | Agent evals pass when the PR touches prompts, models or agent tools | `evals-*` jobs. They call the paid model only when the paths they measure change (path filter in `ci.yml`); other pull requests run them with `EVAL_LLM=fake` | C-V |
| G-17 | BLOCKING | Every e2e spec passes, and each new page or flow of the spec has one | `e2e` job (`scripts/e2e-ci.sh`; locally the same script, or `pnpm test:e2e` against `pnpm dev`) | C-V |
| G-18 | BLOCKING | No open high or critical Dependabot alert. Fix it by upgrading the dependency (within the 3-day release-age rule), without waiting for a Dependabot PR; lower alerts are listed in each phase audit | GitHub Dependabot alerts (security PRs stay off) | SEC-12, ASVS V15.2 |

CodeQL and GitGuardian findings are never dismissed by the reviewer or the implementer. They are
escalated to the founder through the coordinating session, who records any dismissal reason.

## 1. Spec, scope and simplicity

| ID | Level | Check | Reference |
|---|---|---|---|
| S-01 | BLOCKING | The PR implements tasks of a merged spec, plan and `tasks.md` (or is a chore or a hotfix back-filled within 48 h). Nothing outside those tasks. | C-I |
| S-02 | BLOCKING | Every behaviour the spec's acceptance criteria and abuse cases name has a test. | C-I, C-V |
| S-03 | BLOCKING | A spec touching auth, restricted data, files, money, providers or integrations has a Security considerations section (STRIDE, SEC-xx, abuse cases) and the plan's Constitution Check covers it. | C-VI |
| S-04 | BLOCKING | A plan with UI or a hot path declares its performance budget; the PR adds the routes to the budgets (G-11 to G-13). | C-Additional Constraints |
| S-05 | SHOULD | No new runtime, datastore or vendor without an ADR (Google Maps, WhatsApp Cloud API, Uber links, any SMS or payout provider). | C-VII |
| S-06 | SHOULD | Complexity beyond the simplest design is justified in Complexity Tracking. No speculative options, flags or abstractions. | C-VII |
| S-07 | NIT | Conventional Commit messages, a short-lived branch `NNN-feature`, a PR body that lists the tasks done. | Workflow |

## 2. Security

### 2.1 Authentication and sessions (ASVS V6, V7)

| ID | Level | Check | Reference |
|---|---|---|---|
| A-01 | BLOCKING | Every new API route is authenticated by the global session guard unless it is explicitly `@Public()`. Each `@Public()` route has a comment that says why and what protects it (link token, signature, rate limit). | ASVS V8.2, V6.3 |
| A-02 | BLOCKING | Provider and admin accounts use the existing better-auth flows (email code, passkey). No new password store, no shared provider logins: each person at a business (Dueño, Caja) has an account. | ASVS V6.3, V6.4, SEC-05 |
| A-03 | BLOCKING | Step-up re-authentication (≤ 10 min) before: revealing or exporting restricted values, changing payout details, changing commission rates or plans, inviting members or changing roles, voiding or refunding a purchase, granting points manually, every admin-portal write. | SEC-05, ASVS V6.5, V7.5 |
| A-04 | BLOCKING | MFA is required for every admin-portal (Guidesk staff) account. | SEC-05, SEC-15, ASVS V6.5 |
| A-05 | SHOULD | Sessions of a removed provider member or a suspended business are revoked at once, not at expiry. | ASVS V7.4 |
| A-06 | SHOULD | New session or device cookies are `__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax` or stricter, scoped to their own origin. | SEC-02, ASVS V3.3 |

### 2.2 Authorization per role (ASVS V8)

Roles after the pivot: guest (stay code or stay link), host workspace member (owner, admin,
member), provider member (Dueño, Caja), Guidesk admin (staff), founder CLI.

| ID | Level | Check | Reference |
|---|---|---|---|
| Z-01 | BLOCKING | Every handler authorizes the object, not only the route: an ID from the URL or body is checked against the caller's workspace, business or stay inside the same RLS transaction (no IDOR). Cross-tenant tests prove it for each new table and route. | ASVS V8.2, V8.3, SEC-14 |
| Z-02 | BLOCKING | Role checks are server-side and deny by default. Caja can validate a code and register a purchase; only Dueño changes the business, its members, payout data and offers. Hosts never see a provider's private data and providers never see guest identity beyond what the spec allows. | ASVS V8.2, V8.3 |
| Z-03 | BLOCKING | Values that decide money or points (commission rate, amount owed, points earned, plan price) are computed on the server from stored data. The client never sends them. | ASVS V2.3, SEC-21 |
| Z-04 | BLOCKING | Admin-portal actions run through a separate, audited path (SEC-15, SEC-16). Admin access to a workspace or business is time-boxed and logged; there is no "view as" without an audit row. | SEC-15, SEC-16, ASVS V8.4 |
| Z-05 | SHOULD | A stay code identifies one stay and nothing else: it cannot be used to enumerate stays, properties or other guests, and it stops working after checkout plus the buffer. | SEC-01, ASVS V8.3 |

### 2.3 Tenancy and row-level security (ASVS V8, V14)

| ID | Level | Check | Reference |
|---|---|---|---|
| T-01 | BLOCKING | Every new table has `workspace_id` (or the business key the data model defines), `ENABLE` + `FORCE ROW LEVEL SECURITY`, a policy for `guidesk_app` that compares indexed columns with the session settings, and only the grants the routes need (column-level `UPDATE` where possible). G-08 passes. | SEC-14, C-VI, PERF §4 |
| T-02 | BLOCKING | Tenant data is read and written only through `RequestDb.current()` (the RLS transaction). The system pool (`DB_HANDLE`) is used only for system work (auth hooks, guards, cross-tenant jobs) and each new use has a comment saying why. | SEC-14 |
| T-03 | BLOCKING | Money, points and audit tables are append-only for `guidesk_app` (no `UPDATE`/`DELETE` grant; corrections are new rows). | SEC-16, ASVS V16.4 |
| T-04 | SHOULD | Policies call no per-row functions; they compare columns with `current_setting` values evaluated once per statement. | PERF §4 |

### 2.4 Input validation and business logic (ASVS V1, V2, V4)

| ID | Level | Check | Reference |
|---|---|---|---|
| V-01 | BLOCKING | Every body, query and path parameter is parsed with a zod schema from `packages/contracts` (strict objects, string lengths, number ranges, enums). No unvalidated JSON reaches the database, the LLM, an email, a WhatsApp message or a log. | ASVS V2.2, V4.1 |
| V-02 | BLOCKING | Money is an integer of minor units with an explicit currency (CRC or USD) end to end; no floats for amounts, rates in basis points or exact decimals. Rounding rules are written in the spec and tested. | ASVS V2.3, C-IX |
| V-03 | BLOCKING | Business rules are enforced on the server and tested as abuse cases: a stay code validates once per purchase, a purchase cannot exceed the spec's limits, points cannot go negative or be redeemed twice, a payout cannot exceed the earned balance, a voided purchase reverses its commission and points exactly once. | ASVS V2.3 |
| V-04 | BLOCKING | Raw SQL uses drizzle's `sql` template parameters only. No `sql.raw` with request data. | ASVS V1.2 |
| V-05 | SHOULD | Phone numbers (WhatsApp) are normalised to E.164 and validated; free text sent to WhatsApp or email is plain text, length-capped and stripped of control characters. | ASVS V1.3, V2.2 |
| V-06 | SHOULD | Regular expressions on user or model text have no nested or ambiguous quantifiers (CodeQL flags them; prefer loops). | ASVS V1.2 |

### 2.5 Anti-automation and rate limits (ASVS V2.4)

| ID | Level | Check | Reference |
|---|---|---|---|
| R-01 | BLOCKING | Every public or code-guessable endpoint has a rate limit and a lockout: stay-code validation by providers (per device, per business, per code), code entry by guests, WhatsApp booking requests, sign-in codes. Limits are stored in PostgreSQL (`rate_limit_bucket`), never in process memory. | SEC-03, SEC-07, ASVS V2.4 |
| R-02 | BLOCKING | Stay codes have enough entropy for their lifetime and the rate limit (state the math in the spec); they are compared in constant time and stored hashed when they are bearer secrets. | SEC-01, SEC-03, ASVS V11.5 |
| R-03 | SHOULD | Abuse signals (many failed validations, many purchases at one business in minutes) alert the admin portal and log a security event. | ASVS V2.4, V16.3 |

### 2.6 Browser security: CSP, headers, origins (ASVS V3)

| ID | Level | Check | Reference |
|---|---|---|---|
| B-01 | BLOCKING | No `dangerouslySetInnerHTML` or raw HTML from data. Model output, provider text and guest text render as text. | ASVS V1.2, V3.2, SEC-08 |
| B-02 | BLOCKING | CSP stays nonce-based without `unsafe-inline`. Third-party hosts are added per route, not globally: Google Maps Embed only as `frame-src` on G1/G5; the Maps JavaScript API only on the picker routes (H4 "A mano", H5, A2); `unsafe-eval` only if the picker fails without it, recorded in the spec and an ADR (UI plan Q20). | SEC-11, ASVS V3.4 |
| B-03 | BLOCKING | `Permissions-Policy` keeps `geolocation=()` everywhere except the routes that need location (provider purchase registration, the pickers), which get `geolocation=(self)`; camera likewise for the invoice photo. | SEC-11, ASVS V3.4 |
| B-04 | BLOCKING | Every state-changing endpoint that uses cookies keeps the origin check (CSRF); new origins (provider panel, admin portal) are added to the allowed list explicitly. | SEC-11, ASVS V3.5 |
| B-05 | BLOCKING | Outbound links to WhatsApp, Uber, Google Maps are built from encoded components (`encodeURIComponent`), never by concatenating raw user text into a URL, and open with `rel="noopener noreferrer"` unless the plan needs a referrer (the Maps iframe uses `referrerpolicy="origin"`). No open redirects. | ASVS V3.5, V1.2 |
| B-06 | SHOULD | `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex` on guide and provider pages that carry codes; `frame-ancestors 'none'`. | SEC-02, SEC-11 |

### 2.7 Files: invoice photos and others (ASVS V5)

| ID | Level | Check | Reference |
|---|---|---|---|
| F-01 | BLOCKING | Uploads go through the existing presigned-upload flow with a type allowlist verified by content (magic bytes) in the sandbox, a size cap (the UI plan: 1600 px, 500 KB after client resize), and EXIF/GPS stripped before storage. Location for a purchase comes from the device location the provider grants, stored as its own field, never read from EXIF. | SEC-10, ASVS V5.2 |
| F-02 | BLOCKING | Invoice photos are confidential: private bucket, short-lived signed URLs, `Content-Disposition`, served from the user-content origin; only the business, the host workspace concerned (if the spec allows) and admins can fetch them. | SEC-10, ASVS V5.3, V5.4 |
| F-03 | SHOULD | Retention for invoice photos and location is in the spec and enforced by the retention job. | SEC-20, ASVS V14.2 |

### 2.8 Restricted data and cryptography (ASVS V11, V14)

| ID | Level | Check | Reference |
|---|---|---|---|
| CR-01 | BLOCKING | Access codes, payout bank details and any credential use `packages/vault` envelope encryption; only the services SEC-06 names decrypt (a vault lint test enforces it — extend its allow-list only with a reviewed reason). | SEC-06, ASVS V11.3, V14.2 |
| CR-02 | BLOCKING | Restricted values never reach logs, traces, Sentry, LLM prompts, embeddings, WhatsApp templates or push payloads. | SEC-06, SEC-20, ASVS V14.2, V16.2 |
| CR-03 | BLOCKING | Random tokens come from `crypto.randomBytes`/`randomInt` (never `Math.random`); hashes of bearer tokens use SHA-256 (or HMAC with a pepper when the space is small). | ASVS V11.4, V11.5 |
| CR-04 | SHOULD | Guest personal data in the commission network (name, phone for WhatsApp) has a retention period and is covered by export and deletion. | SEC-20, C-VI |

### 2.9 Secrets and configuration (ASVS V13)

| ID | Level | Check | Reference |
|---|---|---|---|
| K-01 | BLOCKING | No secret in the repository, test fixtures included (synthetic values only, never shaped like real keys; GitGuardian blocks them). | C-VI, SEC-12, ASVS V13.3 |
| K-02 | BLOCKING | New secrets are SST secrets (`infra/secrets.ts`) delivered as runtime secrets; new settings are parsed by the app's zod config with a production refinement when a value is unsafe in production (like `PAYMENTS_MODE=simulated`). | ASVS V13.3, V13.2 |
| K-03 | BLOCKING | Production refuses test-only switches (fixtures, simulated providers, test hosts). | ASVS V13.4 |
| K-04 | SHOULD | Least privilege for new IAM permissions in `infra/*.ts`: one resource, the needed actions only. | C-VI, ASVS V13.2 |

### 2.10 Logging, audit and errors (ASVS V16)

| ID | Level | Check | Reference |
|---|---|---|---|
| L-01 | BLOCKING | Security-relevant actions write a `security_event`: code validations (success and failure), purchases registered, voided or corrected, points granted or redeemed, payouts, commission and plan changes, admin actions, role changes. | SEC-16, ASVS V16.3 |
| L-02 | BLOCKING | Logs carry IDs, not personal data: no guest names, phone numbers, emails, codes, invoice images or free text. | SEC-20, ASVS V16.2 |
| L-03 | BLOCKING | Errors return problem+json with a stable code; no stack traces, SQL or provider bodies in responses. | ASVS V16.5 |
| L-04 | SHOULD | Every new worker job and external call has a span and Sentry capture; business metrics the spec defines (validations, purchases, commission, redemption) are emitted. | C-VIII |

### 2.11 Outbound calls and SSRF (ASVS V1.3, V12, V15)

| ID | Level | Check | Reference |
|---|---|---|---|
| O-01 | BLOCKING | No server-side fetch of a URL a user, provider or host supplies, except through the sandbox fetcher (SEC-09). Calls to fixed provider hosts (WhatsApp Cloud API, Google) use a fixed base URL, a timeout and HTTPS. | SEC-09, ASVS V1.3, V12.2 |
| O-02 | BLOCKING | Incoming webhooks (WhatsApp) verify the signature on the raw body, reject old timestamps, and are idempotent by event ID. | SEC-13, ASVS V4.1 |
| O-03 | SHOULD | External calls never run inside a database transaction. | PERF §4 |

### 2.12 Supply chain (ASVS V15.2)

| ID | Level | Check | Reference |
|---|---|---|---|
| SC-01 | BLOCKING | A new dependency is justified in the PR body (why, size, maintenance, license), respects `minimumReleaseAge` (3 days) and needs no install script outside `allowBuilds`. | SEC-12 |
| SC-02 | BLOCKING | Client components import only types from `@guidesk/contracts` (values pull zod into the bundle) and no heavy library at the top level of a route. | PERF §1, G-11 |
| SC-03 | SHOULD | New `pnpm.overrides` or `auditConfig.ignoreGhsas` entries carry a reason and an exit condition. | SEC-12 |

## 3. Data, scalability and reliability

| ID | Level | Check | Reference |
|---|---|---|---|
| D-01 | BLOCKING | Migrations are forward-only SQL generated by drizzle-kit plus hand-written RLS and grants, run in CI on an empty database, and are backwards compatible with the previous deploy (expand, then contract in a later PR). | C-VII |
| D-02 | BLOCKING | Every hot query has an index that matches its filter and order, leading with `workspace_id` (or the business key); every foreign key used in a join or a cascade is indexed. State the hot queries in the plan. | PERF §4 |
| D-03 | BLOCKING | No N+1: no `await` of a query inside a loop over rows; use joins, `inArray` with a bounded list, or one batched statement. | PERF §4 |
| D-04 | BLOCKING | Every list endpoint is paginated (keyset on growing tables: purchases, validations, points ledger, earnings, security events) with a hard maximum page size. | PERF §4, ASVS V2.4 |
| D-05 | BLOCKING | Every write a phone can retry is idempotent: purchase registration carries a client-generated ID (the offline queue's ID) with a unique constraint, or an `Idempotency-Key`; replays return the first result. | SEC-21, UI plan §4.1 |
| D-06 | BLOCKING | Money and points are changed in one transaction with row locks or unique constraints that make double-spend impossible under concurrency; there is a test that runs two concurrent requests. | ASVS V15.4 |
| D-07 | BLOCKING | Worker jobs: explicit `retryLimit`, backoff, `expireInSeconds`; handlers are idempotent under retry; jobs that must not duplicate use a `singletonKey`; a job that keeps failing lands in a dead-letter queue or alerts. Jobs carry IDs only. | PERF §4, SEC-20 |
| D-08 | SHOULD | Growth tables have a retention or archive job that deletes in bounded batches. | PERF §4 |
| D-09 | SHOULD | No in-process caches or counters that break with more than one instance. | PERF §4 |

## 4. Performance

| ID | Level | Check | Reference |
|---|---|---|---|
| P-01 | BLOCKING | New portal, provider and admin routes are listed in `apps/portal/bundle-budget.json`; signed-in key routes and new guide pages are in the Lighthouse URL lists. | PERF §6, G-11, G-13 |
| P-02 | BLOCKING | The largest element above the fold is server-rendered text (not an image, not text that appears after a client fetch). | PERF §8 |
| P-03 | BLOCKING | The guide stays server-rendered without hydration; new guide behaviour goes into the small guide script within 15 KB. Map embeds load on tap or below the fold, never in the first paint. | ADR-0010, PERF §2 |
| P-04 | BLOCKING | Public guide pages keep `s-maxage=60, stale-if-error`, no `stale-while-revalidate`; anything with a stay code, points balance or personal data sends `Cache-Control: no-store` and is never stored by a service worker. | SEC-04, PERF §2 |
| P-05 | SHOULD | The provider panel's offline queue respects the UI plan limits (20 purchases or 10 MB, photos 1600 px / 500 KB) and never stores a stay code or guest data longer than needed. | UI plan §4.1, SEC-04 |
| P-06 | SHOULD | Images have explicit dimensions and lazy loading below the fold. | PERF §2 |
| P-07 | SHOULD | Hot API paths stay within p95 ≤ 300 ms; a k6 script covers code validation and purchase registration before the phase ends. | PERF §1, §5 |

## 5. Code quality

| ID | Level | Check | Reference |
|---|---|---|---|
| Q-01 | BLOCKING | No `any`, `as any`, non-null assertions on external data, `@ts-ignore`; `@ts-expect-error` and `eslint-disable` only with a `-- reason`. TS strict options are never loosened per package. | C-V |
| Q-02 | BLOCKING | Domain logic (commission, points, plans, payouts) lives in `packages/domain` as pure functions, developed test-first, with edge cases (zero, maximum, rounding, currency, time zone). | C-IV, C-V |
| Q-03 | BLOCKING | Errors are not swallowed: no empty `catch`, no `catch` that logs and continues when the operation failed; promises are awaited or explicitly `void`ed with a reason. | ASVS V16.5 |
| Q-04 | BLOCKING | Every user-facing text is in both `es` and `en` catalogs (`packages/i18n`); money, dates and times use the locale and the property's time zone. | C-IX |
| Q-05 | BLOCKING | Guest-facing and provider screens meet WCAG 2.2 AA (contrast, focus, labels, target size); brand exceptions follow the UI plan (WhatsApp `#008069` with white, 4.89:1). | C-Additional Constraints |
| Q-06 | SHOULD | Integration tests for each new endpoint (happy path, authz denial, validation error, cross-tenant), e2e for each critical flow in the spec. | C-V |
| Q-07 | SHOULD | Names follow the glossary (`docs/glossary.md`); new terms are added there. | C-I |
| Q-08 | NIT | Comments explain why, not what; spec and task IDs in comments where they help trace a rule. | |

## 6. No unused code

The repository holds no unused code. G-05 (knip) catches unused files, exports, types,
dependencies and binaries in TypeScript and JavaScript; the reviewer checks the rest by hand.

| ID | Level | Check | Reference |
|---|---|---|---|
| U-01 | BLOCKING | `pnpm knip` passes. An export used only in its own file is not exported. A function used only by tests is deleted unless the spec needs it. | C-VII |
| U-02 | BLOCKING | No dead feature flags, commented-out code, `TODO` without a task ID, or unreachable branches. | C-VII |
| U-03 | BLOCKING | Every i18n key added is used; every key whose last use is removed is deleted from both locales (and the public catalogs). | C-IX |
| U-04 | BLOCKING | Every env var and secret read by code is set in infra, and every one set in infra, `deploy.yml` or `.env.example` is read by code. | ASVS V13.1 |
| U-05 | BLOCKING | `knip.jsonc` gains no new `ignore` entry without a reason in a comment. | |

### Removal checklist

Removing a feature, route or component leaves nothing behind. The PR that deletes an area checks
every row:

| What | Where to look |
|---|---|
| Code | API modules and their registration in `app.module.ts`, controllers, services, worker jobs and their queue registration in `apps/worker/src/main.ts`, guide pages, portal routes, components, `lib/` helpers, `packages/*` exports |
| Tests and fixtures | unit, integration and e2e specs; `test/fixtures*`, recorded provider fixtures, fixture servers, e2e helpers, eval cases |
| Dependencies | the package's `package.json` entries, `pnpm-lock.yaml`, `pnpm-workspace.yaml` `allowBuilds`, `overrides` and `auditConfig` entries that existed for them |
| Configuration | zod config keys in `apps/*/src/config*`, `.env.example`, `infra/config.ts`, `infra/services.ts` and `infra/guide.ts` environment, `deploy.yml` `GUIDESK_*` variables (and the GitHub environment variables, which the founder deletes) |
| Secrets | `infra/secrets.ts`, `infra/runtime-secrets.ts`, then `sst secret remove` on every stage (founder) |
| Database | a migration that drops the tables, columns, enums, functions, grants and RLS policies; drizzle schema files and `schema/index.ts` exports; seed and demo data; retention and purge jobs that touched them |
| i18n | keys in `packages/i18n/messages/{es,en}.json`, `guest.{es,en}.json`, `public/{es,en}.json` |
| Routes and navigation | portal menu and bottom bar entries, redirects from removed URLs (when the spec asks for them), sitemap, guide links |
| Budgets | `apps/portal/bundle-budget.json` routes, `lighthouserc*.json` URLs, guide `check-size` entries |
| Infra resources | queues, buckets, Lambdas, alarms (`infra/alerts.ts`), CSP hosts (`apps/portal/lib/csp.ts`, guide headers), IAM permissions |
| Docs | `docs/architecture/security.md` SEC notes, `performance.md`, `README.md` commands, `docs/pilot-readiness.md`, `docs/operations/*`, ADR status (superseded) |
| Gate config | the area's lines in `knip.jsonc` |

### Areas the commission-network integration removes

These areas are out of the baseline audit because they go away. Their removal PRs must check
the rows above; the known leftovers today are:

| Area | Known leftovers to remove with it |
|---|---|
| Copilot | `apps/worker/src/jobs/copilot-draft.ts`, `copilot_run` table and its policies, `/inbox/copilot` route and budget entry, SEC-07 and SEC-20 copilot notes |
| Explore (Viator, Civitatis) | `apps/api/src/explore`, `apps/api/src/guest/explore.service.ts`, worker `explore-*.ts`, `schema/explore.ts` (`experience*`, `explore_*` tables), `ViatorApiKey` secret and `VIATOR_API_KEY`, `GUIDESK_CIVITATIS_AFFILIATE_ID`, `GUIDESK_EXPERIENCE_IMAGE_ORIGINS`, `EXPERIENCES_MODE`, Explore routes in `bundle-budget.json` and `lighthouserc.guide.json`, `PUBLIC_EXPLORE_CACHE`, knip ignores in `apps/api` and `apps/worker` |
| Conversation inbox | `apps/api/src/inbox`, `apps/api/src/conversations`, the `conversation_presence` table (and `conversation` if the guest chat goes too), `/inbox` and `/properties/*/conversations*` routes and budget entries, `conversations.*` i18n keys, push and quiet-digest paths that only serve it |
| Extras payments and platform fees (10/7/5 %) | `apps/api/src/payments`, worker `payment-notify.ts`, the `payment_*` tables (and `payout_account` unless the payouts spec reuses it), `PAYMENTS_MODE`, the simulated provider routes, `plan:set --fee-percent`, `/settings/payouts` and guide `extras.payment` texts, `apps/api/test/integration/payments-helpers.ts` knip ignore |
| PMS integrations | `apps/api/src/pms`, `packages/integrations/src/pms`, worker `pms-*.ts`, `pms_connection` table, `PMS_MODE`, `GUIDESK_PMS_BEDS24`, `GUIDESK_PMS_HOSTEX`, `/properties/new/pms` and `/settings/integrations` budget entries, `properties.pms.*` and `guide.locked.fromPms` i18n keys, knip ignores in `apps/api` and `packages/integrations` |
| Property duplicate | `/properties/new/duplicate` route and budget entry, the duplicate start option and its API path |
| Shared-content menu | `/shared-content` routes, budget and Lighthouse entries, `sharedContent.*` i18n keys no longer read (shared blocks themselves stay, per UI plan Q3) |

## 7. Review procedure (for the auditor)

1. `git fetch origin` and `git checkout --detach origin/<branch>` in the auditor's worktree.
2. Read the spec, plan and tasks for the PR, then the diff against `origin/main`.
3. Run `pnpm install --frozen-lockfile`, then G-03 to G-12 (`pnpm audit --prod --audit-level
   high`, `pnpm format:check`, `pnpm knip`, `pnpm lint`, `pnpm typecheck`, `pnpm build`,
   `pnpm test`, the RLS check against a throwaway PostgreSQL from `docker run`, never the
   developer's database, and the two budget scripts). Integration tests and Lighthouse run when
   the PR touches the API or a route.
4. Walk §1 to §6 for the files in the diff. Report every finding with level, file:line and fix.
5. Re-review the fix commits; reply `APPROVED <sha>` when nothing BLOCKING is left.
6. At the end of each phase of `docs/plans/commission-network-implementation.md`, audit `main`
   as a whole and record it in `docs/audit/phase-N.md`.
