# Research: Admin base (027)

Each decision lists what was chosen, why, and what else was considered. File references point to
`main` at 4b5b129 (after 026) plus the 026 closeout.

## R1. The staff role is the existing `user.is_staff` flag

- **Decision:** Staff are accounts with `user.is_staff = true`. The column exists since spec 001
  (`packages/db/src/schema/auth.ts:27`), Better Auth declares it with `input: false`
  (`apps/api/src/auth/options.ts:115`), the auth port exposes it (`packages/integrations/src/auth/port.ts:8`),
  and `requiresMfa` already treats staff as always needing MFA. No code sets it today. Two new
  founder commands in `packages/db/src/cli/staff.ts` grant and remove it by email
  (`staff:grant -- --email <e>`, `staff:revoke -- --email <e>`), run locally with
  `DATABASE_URL` or on AWS through `scripts/aws-task.sh <stage> staff …`. Each writes a security
  event `staff.granted` / `staff.revoked` (new types, the account as target, no metadata) in the same
  transaction.
- **Why:** One source of truth that sign-in already loads; `cookieCache` is off
  (`options.ts:126`), so a removed role takes effect on the next request (spec edge case).
- **Alternatives:** a `staff_member` table (a second source of truth with the same meaning); an
  environment list of staff emails (a deploy per change, and emails in config).

## R2. Admin requests: `AdminGuard`, passkey within 12 hours, 404 for everyone else

- **Decision:** A new `AdminGuard` (`apps/api/src/admin/admin.guard.ts`) applied to every admin
  controller with `@AdminRoute()`:
  1. no session or `isStaff` false → `404 not_found` (pages render Next's not-found; since
     follow-up F4 the portal's `proxy.ts` asks `/v1/admin/me` through the public origin before an
     admin page renders and answers a server 404 on `unauthenticated` or `not_found`, failing open
     to the browser gate on any other answer);
  2. the session's assurance (`AssuranceService.get`) must have `method === "passkey"` and
     `strongAuthAt` within `STAFF_PASSKEY_WINDOW_MS` (12 hours, new constant in
     `packages/domain/src/security-policy.ts`) → otherwise `403 step_up_required` with
     `methods: ["passkey"]` (and `passkey_required` when the account has no passkey).
  Writes on money and access (offers, plans and limits, top-ups, business accesses, the AI-help
  cap, demo accounts) also need the 10-minute step-up window (`isStepUpFresh`) through
  `AdminStepUpGuard`, set on each method so it runs after `AdminGuard` and before the idempotency
  interceptor (founder decision of 2026-12-09 on standards A-03). «Sacar de la red» needs the same
  window; its service checks it, because a guard does not read the request body (`to: "out"`). Because `markStepUp` overwrites `method`, a staff session that steps up with an emailed
  code loses admin access until it confirms a passkey again, which is the intent.
- **Why:** SEC-27 (passkey, short sessions); 404 hides the admin surface from hosts; the step-up
  dialog already handles `step_up_required` with a method list.
- **Alternatives:** shortening the whole session for staff (would also cut their host work);
  `403` for hosts (reveals that admin routes exist).

## R3. Network tables use row-level security with a staff predicate

- **Decision:** A SQL function `app_is_staff()` (SECURITY DEFINER, `STABLE`, owned by the
  migration user, `search_path` pinned) returns `user.is_staff` for `app_current_user_id()`. Every
  new network table (`zone`, `business`, `business_offer`, `business_access`, `souvenir`,
  `network_image`, `network_setting`, `admin_action`) gets ENABLE + FORCE RLS, a `_system` policy for
  the owner, and `guidesk_app` policies `USING (app_is_staff()) WITH CHECK (app_is_staff())`, with
  explicit grants (`0008_least_privilege.sql` revokes defaults). Exceptions:
  - `network_setting`: `SELECT` for every `guidesk_app` session (hosts' requests read the AI-help
    cap); `UPDATE` for staff only.
  - `admin_action`: `INSERT` for staff with `staff_user_id = app_current_user_id()`, `SELECT` for
    staff; no `UPDATE`/`DELETE` grant (R4).
  The admin controllers run on the request handle (`RequestDb`, role `guidesk_app`), so RLS and the
  guard both apply.
- **Why:** SEC-28 requires staff to reach network tables "through their own policies"; deriving the
  predicate from the database, not from a request flag, keeps a forged context harmless.
- **Alternatives:** a `set_config('app.staff', 'on')` flag set by the guard (a second place to get
  wrong); the owner handle for everything (no RLS defense).

## R4. `admin_action` is append-only and written in the same transaction

- **Decision:** Table `admin_action` (data model §1). Append-only like `security_event`
  (`0002_security_event.sql:50-70`): a `BEFORE UPDATE OR DELETE` trigger that raises, `REVOKE UPDATE,
  DELETE, TRUNCATE FROM guidesk_app`, FORCE RLS. `AdminLogService.record(tx, entry)` writes it in the
  caller's transaction. `before` and `after` go through `adminSnapshot()` in
  `packages/domain/src/admin/snapshot.ts`: plain JSON only, keys that match the security-event
  forbidden-key pattern (codes, secrets, tokens, IBAN, SINPE) are replaced by `"[changed]"` or
  `"[unchanged]"`, and the serialized entry is capped at 16 KB (longer text fields are cut with a
  marker). Not partitioned: staff writes are a few hundred a month.
- **Why:** SEC-16/SEC-27, constitution VI ("every write by Guidesk staff … before and after").
- **Alternatives:** reusing `security_event` (its metadata allowlist forbids free values, by
  design); writing the record after commit (could be lost).

## R5. Host accounts are read and changed through the owner handle, reusing the plan tool

- **Decision:** `AdminAccountsService` reads and writes host accounts with `DB_HANDLE` (the owner
  role, no RLS), after `AdminGuard` passed. It reuses `packages/db/src/plans/admin.ts` (`setPlan`,
  `showPlan`, `addTopUp`, `listTopUps`, `correctTopUp`), exported from `@guidesk/db` and changed to:
  - take the staff actor and write `admin_action` (plus the existing `workspace.plan_changed` /
    top-up security events, now with the actor) in the same transaction;
  - drop the CLI-only formatters (`formatPlanReport`, `formatTopUps`, `parseCustomLimit`,
    `parseTopUpReplies`), replaced by the shared contracts' validation.
  The list is one query per page of 25 (`listAccounts` in `packages/db/src/admin/accounts.ts`):
  workspace, owner email, active properties, plan and custom limits, demo flag, AI replies used this
  month (`chat_usage_daily` since `monthBounds`), and open top-up balance; `limitsFor` computes the
  limit. Search uses `ILIKE` on the workspace name and on member emails, with the term escaped.
- **Why:** Host tables are tenant tables with workspace RLS; adding staff policies to eight of them
  widens every host query's policy set. The owner handle is how the plan tool and
  `WorkspaceAccessGuard` already read across workspaces. Recorded in Complexity Tracking.
- **Alternatives:** staff policies on workspace, membership, user, property, chat usage and top-up
  tables (wider blast radius); SECURITY DEFINER functions per action (more SQL to keep in step with
  the TypeScript plan tool).

## R6. Demo accounts move into the API; the command is deleted

- **Decision:** `POST /v1/admin/accounts/demo` calls `seedDemo({ db: ownerDb, vault }, { email,
  guideUrl })` from `apps/api/src/demo/seed.ts` with the API's existing `Vault` provider and
  `GUIDE_BASE_URL`, after `assertDemoAllowed` (STAGE). The portal hides the action when
  `GET /v1/admin/config` says `demoAllowed: false`. The admin record holds the email domain and the
  new workspace ID, never codes. Deleted: `apps/api/src/cli/demo-seed.ts`, the `demo:seed` script,
  the `demo` branch of `scripts/aws-task.sh`, and its mentions in `docs/pilot-readiness.md`; spec
  014's contract gets a superseded note.
- **Why:** FR-035, FR-038; the API already holds the KMS permission the seed needs.

## R7. The plan commands are deleted and e2e sets plans with SQL

- **Decision:** Delete `packages/db/src/cli/plan.ts`, the five `plan:*` scripts, the `plan` branch
  of `aws-task.sh`, `test/integration/plan-cli.test.ts` (its cases move to the admin accounts
  integration tests) and `e2e/helpers/plan.ts`. E2e specs that set a plan use a SQL helper on the e2e
  database (the same connection the e2e harness already uses for seeding), or the admin API where a
  spec exercises A7.
- **Why:** FR-038 and plan §2.2 (no unused code).

## R8. Offers are immutable versions with a start

- **Decision:** `business_offer` rows (data model §4). Saving a change, under `SELECT … FOR UPDATE`
  on the business row:
  1. deletes a scheduled version that has not started (it never applied);
  2. inserts the new version with `valid_from` = now or the chosen later time;
  No end is stored: a version ends when the next one starts, so nothing about a version ever
  changes. A trigger refuses every `UPDATE`, and any `DELETE` of a version whose `valid_from` has
  passed. Unique `(business_id, valid_from)`. The offer in force at a time `t` is the latest version
  with `valid_from <= t`. Percentages are basis
  points (`integer`); checks: discount 1–10 000, each commission ≥ 0, their sum 1–5 000. Pure helpers
  in `packages/domain/src/network/index.ts` (`offerRuleViolations`, `businessPaysBp`, formatting
  «5,5 %», `offerTimeline` for each version's end and state) with unit tests.
- **Why:** FR-024/FR-025; purchases in 028 will reference `business_offer.id`, which can never
  change under them.
- **Alternatives:** a JSON history on the business (no stable ID to snapshot); an exclusion
  constraint on time ranges (needs `btree_gist`, a new extension).

## R9. Hours are a validated JSON value

- **Decision:** `business.hours jsonb`: `{ mon: Range[], …, sun: Range[] }`, each day 0–2 ranges of
  `{ open: "HH:MM", close: "HH:MM" }`; `close < open` means it ends after midnight; ranges of one day
  may not overlap. Schema in `packages/contracts/src/admin.ts`; rules in
  `packages/domain/src/network/index.ts`. Spec 028 adds «Abierto ahora» from the same helper.
- **Alternatives:** a `business_hours` table (seven rows per business for a value always read
  whole).

## R10. The address and pin reuse 026

- **Decision:** `business` has the property's address columns (`district_code`, `address_line1`
  for otras señas, `postal_code`) and `latitude`/`longitude` (`double precision`, as in 026), validated with
  `packages/domain/src/properties/cr-divisions.ts` and the pin checks 026 uses for houses. The portal
  reuses `AddressFields` and `MapPicker` as they are (props are not property-specific); their i18n
  namespaces move from `properties.house.address` / `properties.house.map` to a shared `address`
  / `map` namespace, so both forms read the same strings.
- **Why:** Q16, C16 and FR-014; no duplicated components.

## R11. Business and souvenir photos use a small network image pipeline

- **Decision:** The workspace media pipeline is tied to `workspace_id` (NOT NULL on `upload` and
  `media_object`, keys under the workspace, storage limits per workspace). A separate
  `network_image` table holds staff uploads: presigned POST to `uploads/{NETWORK_SCOPE_ID}/{image_id}` in the
  uploads bucket (type and size limited by the presign), a `network-image.process` job that waits for
  the malware scan and calls the same `SandboxPort.processFile` image path (magic bytes, rotate,
  resize, WebP re-encode, metadata stripped) into `media/{NETWORK_SCOPE_ID}/{image_id}/` in the media bucket, and
  signed reads through `MediaStoragePort.signedUrl`. The scan wait and the outcome mapping shared
  with `media-process.ts` move to one helper in `apps/worker/src/jobs/scan.ts`, so nothing is copied.
  `NETWORK_SCOPE_ID` is the all-zeros UUID, which no workspace has (workspace IDs are random v4),
  so the keys fit the existing `uploads/{uuid}/{uuid}` and `media/{uuid}/{uuid}/` patterns: the
  uploads bucket's scan and lifecycle, the file processor's key checks and every role's S3
  permissions apply with no infrastructure change. Staff uploads have no `upload` row (that table
  needs a workspace); `network_image` holds the key and the presigned form limits type and size.
- **Why:** SEC-10 for a network-level owner without making tenant tables nullable.
- **Alternatives:** nullable `workspace_id` on `upload` and `media_object` (changes RLS on two
  tenant tables and every query that assumes a workspace).

## R12. Business accesses are pending records until 029

- **Decision:** `business_access (business_id, email, role, status)` with status `pending` only in
  this spec (029 adds `active` and sign-in). Email stored lowercased and trimmed; unique
  `(business_id, email)`. Removing an access deletes the row (nothing references it yet; the admin
  record keeps the before value). "Blocked" is shown when the business is out; it is not stored.
- **Why:** FR-026/FR-027; security.md's 30-day retention applies once accesses make records (029).

## R13. The AI-help cap counts per property and month, before the model

- **Decision:** `network_setting` (one row, `ai_help_monthly_cap` default 30, 1–1 000) and
  `ai_help_usage (workspace_id, property_id, month, used)` with primary key `(property_id, month)`
  and workspace RLS. `consumeAiHelp(tx, workspaceId, propertyId, now)` in `packages/db` runs one
  `INSERT … ON CONFLICT (property_id, month) DO UPDATE SET used = ai_help_usage.used + 1 WHERE
  ai_help_usage.used < cap RETURNING used`; no row back means the cap is reached →
  `429 ai_help_limit_reached` with `details.renewsAt` and `retryAfterSeconds`. Called at
  `InterviewsService.start` and `GuidesService.redraftSection`, before the existing daily
  `consumeAi`. The month is `monthBounds` (UTC), the boundary reply caps use. The automatic first
  draft and the extractions are not counted (spec clarification).
- **Why:** FR-036/FR-037; one atomic statement cannot overshoot under concurrency.

## R14. The admin portal is a route group with its own frame

- **Decision:** `apps/portal/app/[locale]/(admin)/admin/` with `layout.tsx` (AdminFrame),
  `businesses/page.tsx`, `businesses/new/page.tsx`, `businesses/[businessId]/page.tsx`,
  `souvenirs/page.tsx`, `accounts/page.tsx`, and `page.tsx` redirecting to `businesses`. The frame
  reuses the host shell pieces (`NavLink`, `PageHeader`, skeletons, bottom bar styles) with
  `ADMIN_DESTINATIONS` in `components/admin/destinations.ts`. The layout loads `/v1/admin/me`; a 404
  renders Next's not-found, a `step_up_required` opens `StepUpDialog` limited to passkeys. Master-detail
  from 1024 px is a CSS grid in the businesses layout; below it the detail route is its own page.
  `isPickerPath` and `PICKER_ROUTES` add `/admin/businesses/new` and `/admin/businesses/{id}`.
  `/v1/me` gains `isStaff` so «Mi cuenta» can show the «Admin Guidesk» link.
- **Why:** UI plan §4.2, C11, C15, C20, Q20.

## R15. Stale saves are refused with a revision

- **Decision:** `business.revision` and `souvenir.revision` (integer); every update sends the
  revision it read; the service locks the row (`SELECT … FOR UPDATE`), compares, and answers `409
  version_conflict` when it differs (the 026 house-data pattern); the portal reloads. Offer saves lock the
  business row and send the current offer's ID; a different current offer is `409 offer_changed`.
  Plan changes send the plan they read; a different plan is `409 version_conflict`.

## R16. Tests

- **Decision:**
  - Domain unit tests: offers (bounds, sums, two decimals, formatting), hours (overlap, past
    midnight), admin snapshots (masking, size cap).
  - DB integration tests: RLS for each new table (host and anonymous sessions see and write
    nothing; staff can), `admin_action` append-only, offer trigger immutability, `consumeAiHelp`
    concurrency (20 parallel calls never pass the cap).
  - API integration tests: an authorization matrix over every admin route (`it.each`) for
    anonymous, host owner, staff without a passkey, staff with a passkey older than 12 hours, and
    staff with a fresh passkey; «Sacar de la red» without a fresh step-up; every write leaves one
    `admin_action`; accounts (the old plan CLI cases); demo creation; the AI-help cap at the two
    entry points with no job enqueued.
  - Portal unit tests for the offer editor and hours editor; e2e `admin-businesses`,
    `admin-souvenirs`, `admin-accounts` with a virtual authenticator (`e2e/helpers/webauthn.ts`) and
    the staff flag set by the new command, axe on every admin page at 375 and 1280 px.
  - Header tests: picker CSP and geolocation only on the two business form routes.

## R17. No new dependencies

- **Decision:** Everything uses packages already in the repo (NestJS, Drizzle, zod, sharp in the
  sandbox, next-intl, Playwright). No paid eval runs: no prompt, agent or eval input changes.
