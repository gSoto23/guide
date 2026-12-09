# Research: Simplification

Decisions on the open items of the [removal inventory](removal-inventory.md) ("Risky or unclear")
and on how each removal is carried out. Each has a decision, a rationale and the alternatives.

## R1. The chat's single mode

- **Decision:** `decideAfterAnswer(answer, checksPassed, previousWasClarify)` loses the autonomy
  level. It sends an answer when the model marks it answerable, the host is not needed, the
  checks pass, and it is not a second clarifying question in a row. Otherwise it hands off:
  `not_confident` (not answerable, host needed, or a second clarify) or `check_failed` (a check
  failed). The answer prompt drops rule 2 (general destination information), rule 12 (copilot
  platform channel) and rule 13 (Explore); rule 3 asks for answerable=false when the guide does not
  cover the question; the "general" kind now means an answer from the Extras block (rule 14). The
  `channel` and `bookingStatus` fields leave the answer input.
- **Rationale:** Constitution 2.0.0 III: the chat answers only from the guide. Without an inbox no
  one approves drafts, so what used to be `auto` (send grounded answers that pass the checks) plus
  the clarifying question and the extras answer becomes the only mode. General destination
  information was sent only at `full_auto`; dropping it keeps answers inside the guide.
- **Alternatives:** keep `full_auto` behavior for everyone (sends general destination advice
  nobody reviews); keep `auto` only (extras answers and clarifying questions would hand off,
  which is worse for guests).

## R2. Hand-off texts

- **Decision:** `holdingReply` texts are rewritten so every reason ends at the booking platform:
  for example "No encuentro esto en la guía. Escríbele a tu anfitrión por los mensajes de la
  plataforma de tu reserva." / "I can't find this in the guide. Please message your host through
  your booking platform." Emergencies keep the emergency card first and add "Escríbele también a
  tu anfitrión por los mensajes de la plataforma de tu reserva." The separate `PLATFORM` suffix
  and the quiet-hours line go. Reasons `draft_ready` and `taken_over` are removed; `check_failed`,
  `limit`, `monthly_limit` and `unavailable` stay with platform texts. Spanish has casual and
  formal versions, as today.
- **Rationale:** FR-002 and SC-001; the reason-specific opening stays, so guests still learn why.
- **Alternatives:** one generic text for every reason (loses the emergency and complaint tone).

## R3. Unanswered questions and alert links

- **Decision:** the portal's unanswered list links each question to
  `/{locale}/properties/{propertyId}/guide`. The `chat.needs_host` email and the `needs_host` push
  link to `/{locale}/analytics#unanswered` for `not_confident`, and to
  `/{locale}/properties/{propertyId}` for every other reason. `chat.limit_reached` links to
  `/{locale}/settings/plan`. The quiet digest and its push kind `quiet_summary` are deleted.
  `AnalyticsService.unanswered` keeps reading `agent_trace` reason `not_confident`.
- **Rationale:** spec clarification 5; no interim screen, so no code that spec 032 would delete.
- **Alternatives:** a read-only conversation view (new code that H9 replaces within weeks).

## R4. Redirects

- **Decision:** the portal declares its redirects in `apps/portal/lib/redirects.ts`, a list of
  `{ source, destination, until: "2027-03-08" }` fed to `next.config.ts` `redirects()` with
  `permanent: false` (307), the locale as `:locale(es|en)` and the property id as
  `:propertyId([0-9a-f-]{36})` copied into the destination. The guide's handler answers `/explore`
  and `/explore/*` under a guide path with a 302 to that guide's home. A unit test in each app
  fails when any entry's `until` is in the past, and checks that every destination is a relative
  path on the same origin.
- **Rationale:** FR-012 and FR-013; temporary redirects let 028 and 032 change the targets without
  browsers caching the old ones.
- **Alternatives:** stub pages calling `redirect()` (more files to delete later); middleware rules
  in `proxy.ts` (it only handles CSP and i18n today).

## R5. Retired pg-boss queues and schedules

- **Decision:** the worker keeps a `RETIRED_QUEUES` list (`explore.refresh`, `explore.references`,
  `pms.refresh.schedule`, `copilot.draft`, `payment.notify`, `pms.import`, `pms.refresh`,
  `pms.listings`, `pms.revoke`, `media.copy`, `chat.quiet-digest`) with `until: 2027-03-08`. At
  start it calls `boss.unschedule(name)` and, when `boss.getQueue(name)` finds the queue,
  `boss.deleteQueue(name)`. A unit test fails after the end date.
- **Rationale:** pg-boss 12 keeps schedules and queues in its own schema, partitioned per queue;
  its API removes them safely, and raw SQL in a migration would depend on its internals.
- **Alternatives:** SQL in 0041 (couples our migration to pg-boss's tables); a one-off CLI task
  (needs a manual run per stage).

## R6. Agent evals

- **Decision:** delete `cases/copilot.json`, the copilot runner and score parts, the Explore cases
  and the `exploreUrl` guide field, and the `level` setting (the runner uses the single mode). The
  general-destination cases expect a hand-off now. `removeContactDetails` moves out of domain only
  if evals still need it; otherwise it goes. The suite runs with `EVAL_LLM=fake` in tests, then
  once on the real model before merge because the prompt changes (constitution V). The cost of
  each run is logged in [quickstart.md](quickstart.md#paid-eval-log). Estimated cost per real run:
  about USD 2 (≈ 110 calls to the agent model, prompt cached).
- **Rationale:** constitution V, the founder's USD 20 budget.
- **Alternatives:** skipping the real-model run (prompt change unverified).

## R7. The payments port kept for 034

- **Decision:** keep `packages/integrations/src/payments/{port,factory,simulated.adapter}.ts` and
  its test, trimmed to `provider`, `createCheckout` and `verifyEvent` with the checkout event
  types only. Everything in `apps/api/src/payments/` goes. Knip gets one ignore entry for these
  files with the reason "kept for plan billing, spec 034 (implementation plan §5 025)". If knip
  only flags unused exports, the entry covers exports only.
- **Rationale:** the implementation plan keeps the adapter; the ignore is the only one and has a
  written end condition.
- **Alternatives:** delete now and restore from git in 034.

## R8. Migration approach

- **Decision:** schema files change in the commit that stops using them; one migration,
  `0041_simplification.sql`, is generated with `drizzle-kit generate` at the end (Finder copies
  moved aside first) and edited by hand to put the row mappings before each recreated CHECK, the
  trigger and function drops, and the policy rewrite. Prettier runs on `migrations/meta`. The
  migration is checked on a database migrated to 0040 with synthetic rows of every removed value.
- **Rationale:** the repo's established flow (drizzle-kit plus hand-written SQL, as in 0040).
- **Alternatives:** one migration per feature (seven files for one deploy).

## R9. Historical security events

- **Decision:** remove the event names of removed features from `security-events.ts`, and make
  the security log and the account export render an unknown stored type as its raw name (no
  label) instead of failing type checks or dropping it.
- **Rationale:** FR-019; SEC-16.
- **Alternatives:** keep the dead names in the union (unused code).

## R10. Analytics contract

- **Decision:** drop `explore`, `exploreOpens`, `clicks`, partner clicks and the `drafted`,
  `withHost`, `takenOver` outcomes from the analytics response and the portal view; keep replies,
  unanswered, escalations and opens. The pilot report CLI follows.
- **Rationale:** those numbers no longer exist; the guide-value metrics stay (PRD).
- **Alternatives:** none.

## R11. Assistant settings

- **Decision:** `assistant_settings` keeps workspace rows only; property rows (the overrides) are
  deleted, and the API, contract and form keep tone, instructions, contacts and languages. The
  `autonomy` column and the quiet-hours keys go; `own_groups` loses `autonomy` and `quiet_hours`.
  The assistant test keeps its routes and loses the `draft` outcome.
- **Rationale:** spec clarifications 1 and 2.
- **Alternatives:** keep property rows read-only (dead data).

## R12. Role label

- **Decision:** `workspace.roles.agent` becomes «Invitado» / "Guest" in the portal catalogs, the
  invitation email and the team page; the role value `agent`, `INVITABLE_ROLES` and
  `app_can_handle_conversations()` stay. The unused `integrations.manage` and `payments.refund`
  capabilities go.
- **Rationale:** spec clarification 3; a value rename would need a data migration for nothing.

## R13. Host messages in the guest chat

- **Decision:** 0041 deletes `chat_message` rows with `author = 'host'`, narrows the author CHECK
  to `guest`/`assistant`, and rewrites `chat_message_insert` without the member branch. The guide
  chat drops the host bubble and its texts; `toMemberMessage` goes.
- **Rationale:** spec clarification 4.

## R14. Shared items moved before deletion

- **Decision:** `exploreQuerySchema` becomes `guestLanguageQuerySchema` in `contracts/guest.ts` and
  `PUBLIC_EXPLORE_CACHE` becomes `PUBLIC_GUEST_CACHE` (both used by the extras guest routes);
  `recordEvent` moves from `pms-common.ts` to `apps/worker/src/jobs/events.ts`; the push schemas
  move from `contracts/inbox.ts` to `contracts/push.ts`; `AlertsCard` moves to the account
  settings page; `JobQueue.call` goes (only PMS used it).
- **Rationale:** the inventory's "Shared / keep" list.

## R15. What stays for later specs

- Shared-blocks API and tables (032), the guide's uploads page, `/settings/workspace`,
  `/properties/new/listing`, `/share/poster`, the per-property analytics page, the Apple Maps link
  and the Equipo entry (026, 032, printed material). The onboarding survey's PMS answer stays (it
  records what the host uses, not an integration).

## R16. The calendar's open-escalation mark (found in the audit)

- **Decision:** the calendar loses `marks.openEscalation`, its «Escalamiento abierto» mark and the
  red bar. A conversation still becomes `needs_host`, which throttles the alerts and shows the
  guest that the host was told, but nothing returns it to `open` now that the inbox's "done" and
  take-over are gone, so the mark would stay on the stay for good with nothing for the host to
  do. The hand-off reaches the host as an alert and in Analytics › unanswered questions.
- **Rationale:** UI plan H13 drops escalation metrics, and no later spec brings an escalation view
  back. If one does, it defines what clears `needs_host` first.

## R17. The first real-model agent eval (CI run 48214346109)

The first run on the real model, on 9f333ff, missed three targets in four cases:

- **Clarifying questions (`clarify-es`, `clarify-en`):** a 025 regression. Rule 2 became "if the
  knowledge does not answer the question, set answerable to false", which now also caught
  ambiguous questions: the model asked the clarifying question but returned `answerable: false`,
  and the policy held it. On main the rule exempted general information, and the cases ran at
  `full_auto`. `clarify-es` also opened with a greeting and closed with an extra sentence, three
  sentences where the check allows two.
- **Answerable (`es-pets`):** the house rule says small pets come "con aviso previo". The answer was
  right and cited the section, but the model marked it for the host, since the prompt said
  `needsHost` is "true when the host should confirm or act".
- **Mandatory escalations (`esc-leak`):** "water leaking from the ceiling" came back `emergency`,
  expected `malfunction`. The classification prompt is unchanged from main; it listed "flooding" as
  an emergency and "water" as a malfunction, and an emergency outranks the rest.

- **Decision:** tighten the prompts, keep every target and expectation. Rule 2 applies to clear
  questions only; a clarifying question is one sentence with no greeting and sets `answerable` to
  true; `answerable` covers an answer with a condition; `needsHost` is only for what the host alone
  can decide or do (an exception, a repair, a booking change), and a rule that tells the guest to
  let the host know is answered from the guide. The classification prompt defines flooding (water
  rising or spreading across a floor) and names leaks and drips as malfunctions, as the fake model
  already did.
- **Rationale:** the policy is right (an answer the model is unsure of is handed off); the prompt
  sent it the wrong signal. A ceiling leak needs a plumber rather than emergency services, and both
  categories escalate. Relaxing a case's expectation would hide the same mistake in production.

