---

description: "Task list for spec 025 Simplification"
---

# Tasks: Simplification

**Input**: Design documents from `/specs/025-simplification/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md), and the
[removal inventory](removal-inventory.md), which lists every path and line each removed feature
owns. A task that says "per inventory §N" covers every path the inventory lists under that heading
for the named layer.

**Tests**: Constitution V and the plan ask for tests first for the new behavior: the single-mode
policy, the hand-off texts, the notification links, the redirects, the retired queues, the
security-event rendering, the removed surface (404) and the migration. Removed features take their
tests with them; kept tests are trimmed in the same task as the code.

**Organization**: Tasks are grouped by user story. The removals overlap across stories, so each
feature is split by who sees it: the agent and the chat's backend in US1, the host portal and the
host-only features in US2, the guest guide and the backend that only the guide used in US3, and
the data, jobs, budgets and docs sweep in US4. Each story leaves `pnpm lint`, `pnpm typecheck` and
`pnpm test` green and is committed on its own.

**Database note**: Drizzle schema files change in the task that stops using them, and the SQL for
every drop is written once in migration 0041 (T086). Until then the integration suite, the e2e
specs and the stack are not run; they run in Phase 6, where each story's independent test is
checked.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: The user story the task belongs to (US1–US4)
- Paths are from the repository root; `(app)` = `apps/portal/app/[locale]/(app)`; `i18n` =
  `packages/i18n/messages/{es,en}.json`; `guest-i18n` = `packages/i18n/messages/guest.{es,en}.json`;
  `public-i18n` = `packages/i18n/public/{es,en}.json`

---

## Phase 1: Setup

**Purpose**: Start from a branch that has the quality gates and main's latest state.

- [X] T001 Confirm the auditor's "chore: quality gates" pull request (#59, `knip.jsonc`, the e2e CI job, eval path filters) is merged, then merge `origin/main` into `025-simplification` and resolve conflicts
- [X] T002 Run `pnpm install`, `pnpm knip`, `pnpm lint`, `pnpm typecheck` and `pnpm test` on the merged branch and record the baseline (knip findings, failing tests if any) in the PR description draft at `specs/025-simplification/quickstart.md` (a "Baseline" note under Local)
- [X] T003 [P] Record each remaining portal route's first-load JS from `apps/portal/bundle-budget.json` on main as the comparison baseline for SC-004 (a table in the PR description draft; no repo file)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Move the shared items out of the files that will be deleted (research R14), make old
security events render without their type (R9), and add the portal redirect mechanism (R4).

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T004 [P] Move `pushSubscriptionSchema`, `PushSubscriptionBody` and `PushStatus` from `packages/contracts/src/inbox.ts` to a new `packages/contracts/src/push.ts`, export it from `packages/contracts/src/index.ts`, and update the importers in `apps/api/src/push/*`, `apps/portal/lib/push.ts` and `apps/portal/components/notifications/alerts-card.tsx`
- [X] T005 [P] Rename `exploreQuerySchema` to `guestLanguageQuerySchema` in a new home in `packages/contracts/src/guest.ts` (remove it from `explore.ts`) and `PUBLIC_EXPLORE_CACHE` to `PUBLIC_GUEST_CACHE` in `apps/api/src/guest/guest.controller.ts`; update the extras guest routes that use them
- [X] T006 [P] Move `recordEvent` from `apps/worker/src/jobs/pms-common.ts` to a new `apps/worker/src/jobs/events.ts` and update `apps/worker/src/jobs/csv.ts`, `apps/worker/src/jobs/purge-properties.ts` and `pms-common.ts` to import it
- [X] T007 [P] Move `AlertsCard` out of `apps/portal/components/inbox/inbox-view.tsx` onto the account settings page `(app)/settings/account/page.tsx` (the card component stays in `apps/portal/components/notifications/alerts-card.tsx`); keep its i18n namespace `alerts`. The account page already shows it; its `compact` variant goes with the inbox in T043
- [X] T008 [P] Write a test that a stored security event whose type is not in `packages/domain/src/security-events.ts` is returned with its raw type by `apps/api/src/security-log/security-log.service.ts` and `apps/api/src/account/export.service.ts`, and shown as its raw name by `apps/portal/components/security-log.tsx` (add cases to `apps/api/test/integration/security-log.test.ts` and a portal unit test); it fails first
- [X] T009 Make the security log service, the account export and `apps/portal/components/security-log.tsx` accept an unknown stored type (typed as `string`, label lookup falls back to the raw name) so removed event names can leave `security-events.ts` (FR-019, R9). Done as a check: the view contract already types `type` as a string and the portal prints it as is, so no code changed
- [X] T010 [P] Write `apps/portal/test/redirects.test.ts`: every entry in `apps/portal/lib/redirects.ts` has `until` ≥ today (fails once 2027-03-08 passes, FR-013), a destination that starts with `/:locale/` and has no scheme, host or `//`, and only the `:locale(es|en)` and `:propertyId([0-9a-f-]{36})` parameters; it fails first
- [X] T011 Create `apps/portal/lib/redirects.ts` exporting `REMOVED_ROUTE_REDIRECTS: { source, destination, until }[]` (empty for now) and a `redirects()` in `apps/portal/next.config.ts` that maps the entries to `permanent: false` redirects (R4)
**Checkpoint**: Shared items live outside the doomed files; portal redirects and unknown event types
are supported.

---

## Phase 3: User Story 1 - The guest chat hands off to the host on the booking platform (Priority: P1) 🎯 MVP

**Goal**: The chat has one mode, answers only from the guide, and every hand-off sends the guest to
the host on the booking platform. Per-topic autonomy, drafts, quiet hours, the quiet digest, the
copilot and the chat's Explore pointer are gone; alerts open pages that exist.

**Independent Test**: Ask the fixture guide's chat an unanswerable question, a complaint and an
emergency (Phase 6, after 0041): each reply sends the guest to the booking platform, the emergency
reply shows the number first, none promises a reply in the guide, and the question shows under
Analítica › Preguntas sin respuesta. Before Phase 6: the domain, worker unit and eval tests pass.

### Tests for User Story 1 (write first, they fail) ⚠️

- [X] T012 [P] [US1] Rewrite `packages/domain/test/agent/policy.test.ts` for `decideAfterAnswer(answer, checksPassed, previousWasClarify)`: send when answerable, host not needed, checks pass and not a second clarify; hand off `not_confident` when not answerable, host needed or a second clarify; hand off `check_failed` when a check fails; no level argument (R1)
- [X] T013 [P] [US1] Rewrite `packages/domain/test/agent/replies.test.ts`: for every reason (`not_confident`, `check_failed`, `emergency`, `complaint`, `malfunction`, `money`, `reservation_change`, `legal`, `limit`, `monthly_limit`, `unavailable`, and the rest of `NEEDS_HOST_REASONS`) in `es` casual, `es` formal and `en`, the text names the booking platform's messages and does not match `/aquí|here|te responder|will reply|respondo/i`; the emergency text puts the number first (SC-001, R2)
- [X] T014 [P] [US1] Add tests in `apps/worker/test/integration/chat-notify.test.ts`: the `chat.needs_host` email and the `needs_host` push link to `/{locale}/analytics#unanswered` for `not_confident` and to `/{locale}/properties/{propertyId}` for other reasons; `chat.limit_reached` links to `/{locale}/settings/plan`; no link contains `/inbox` or `/conversations` (R3)

### Implementation for User Story 1

**Agent core (domain and integrations)**

- [X] T015 [US1] Rewrite `packages/domain/src/agent/policy.ts`: drop `Autonomy` and the level branches of `decideAfterAnswer`, keep `check_failed`, and remove `draft_ready` and `taken_over` from `NEEDS_HOST_REASONS` (R1)
- [X] T016 [US1] Rewrite `packages/domain/src/agent/replies.ts` hand-off texts per R2 (casual and formal Spanish, English): every reason ends at the booking platform, emergencies keep the number first and add the platform line; delete the `PLATFORM` suffix, the quiet-hours line and the `draft_ready`/`taken_over` texts
- [X] T017 [US1] Remove autonomy and quiet hours from `packages/domain/src/agent/settings.ts` (`AUTONOMY_TOPICS`, `AUTONOMY_LEVELS`, `AutonomyMap`, `uniformAutonomy`, `normalizeAutonomy`, `levelFor`, `isAutonomyLevel`, `isAutonomyTopic`, the `autonomy` and `quiet_hours` groups of `SETTINGS_GROUPS`, their part of `resolveAssistantSettings`), delete `packages/domain/src/agent/quiet-hours.ts` and `packages/domain/test/agent/quiet-hours.test.ts`, and trim `packages/domain/test/agent/settings.test.ts`
- [X] T018 [US1] Delete `packages/domain/src/agent/copilot.ts` and its export in `packages/domain/src/agent/index.ts`; delete the copilot-only helpers in `packages/domain/src/agent/contacts.ts` (`removeContactDetails`, `withoutBenefitRecommendations`, `isLinkWord`, `isEmailWord`) and their tests in `packages/domain/test/agent/contacts.test.ts`, moving `removeContactDetails` into `evals/agent/src/score.ts` only if the evals still need it after T028 (R6)
- [X] T019 [US1] Remove the Explore section and `exploreUrl` from `packages/domain/src/agent/knowledge.ts` and `packages/domain/test/agent/knowledge.test.ts`
- [X] T020 [US1] Remove `copilotDraft`/`CopilotDraftJob` and `chatQuietDigest` (with their `QUEUE_POLICIES` entries) from `packages/domain/src/jobs.ts`, `taken_over`/`draft_ready` and the `with_host` outcome from `packages/domain/src/analytics/index.ts` (with `packages/domain/test/analytics/*`), the `drafted`/`withHost`/`takenOver` outcomes from `packages/contracts/src/analytics.ts`, `apps/api/src/analytics/analytics.service.ts`, `apps/portal/components/analytics/analytics-view.tsx`, `packages/db/src/reports/pilot.ts` and `apps/api/test/integration/analytics.test.ts` (R10), and `assistant.autonomy_changed` from `packages/domain/src/security-events.ts` (with `packages/domain/test/security-events.test.ts`)
- [X] T021 [US1] Edit the answer prompt in `packages/integrations/src/llm/agent/prompts.ts`: delete rule 2 (general destination information), rule 12 (platform channel) and the channel line, and rule 13 (Explore); rule 3 asks for `answerable: false` when the guide does not cover the question; rule 14 keeps "general" as an Extras answer; rules 4, 9 and 11 stay word for word (R1, plan security)
- [X] T022 [US1] Remove `channel` and `bookingStatus` from the answer input in `packages/integrations/src/llm/agent/schemas.ts` and the platform branch from `packages/integrations/src/llm/agent/fake.ts`; trim `packages/integrations/test/agent.contract.test.ts` and `agent-fake.test.ts`

**Worker**

- [X] T023 [US1] Make `apps/worker/src/jobs/assistant-pipeline.ts` single mode: drop `levelFor`, `takenOver`, `silent`, the `drafted` outcome and `draft`, `traceSettings.autonomy`, and the `explore` dependency with its `exploreUrlFor` call
- [X] T024 [US1] In `apps/worker/src/jobs/chat-reply.ts` drop the `agentDraft` insert and supersede and the `takenOver` handling, keep `previousWasClarify` for the second-clarify rule, and re-point `notifyNeedsHost` and `notifyLimit` links per R3; re-point the URLs in `apps/worker/src/jobs/notification-push.ts` and `apps/worker/src/notify.ts` the same way (T014 passes)
- [X] T025 [US1] Delete `apps/worker/src/jobs/copilot-draft.ts`, `apps/worker/src/jobs/quiet-digest.ts` and `apps/worker/src/jobs/explore-pointer.ts`; remove their queues, schedules and wiring (the chat's `exploreKnowledge`) from `apps/worker/src/main.ts`; drop the `draft` outcome in `apps/worker/src/jobs/assistant-test.ts`; remove the copilot-run part of `apps/worker/src/jobs/retention.ts` (`COPILOT_RUN_DAYS`, the delete, `copilotRuns`, metric `retention.copilot_runs`)
- [X] T026 [US1] Trim the worker tests: delete `apps/worker/test/integration/explore-pointer.test.ts`; remove autonomy and draft options from `apps/worker/test/integration/chat-helpers.ts`; remove copilot, autonomy, draft and quiet-hours cases from `chat-reply.test.ts`, `chat-reply.perf.test.ts`, `agent-settings.test.ts`, `assistant-test.test.ts`, `retention.test.ts`, `plan-limits.test.ts`, `extras-pointer.test.ts` (the `channel: "platform"` assertions), `security-review-005.test.ts`, `security-review-006.test.ts` and `security-review-007.test.ts`; delete `inbox-worker.test.ts` copilot cases (the file goes in T044)

**API, contracts and data (agent settings, copilot)**

- [X] T027 [US1] Remove autonomy and quiet hours from the workspace assistant settings: `packages/contracts/src/assistant.ts` (`ASSISTANT_LEVELS`, `AutonomyByTopic`, `autonomyByTopicSchema`, `LOCKED_CATEGORIES`, `quietHoursSchema`, `follows.autonomy`, test outcome `draft`), `packages/db/src/assistant-settings.ts`, `packages/db/src/schema/assistant.ts` (`autonomy` column, quiet keys, `ASSISTANT_TEST_OUTCOMES` `draft`), `packages/db/src/schema/chat.ts` (`autonomy`, `autonomy_source`, `NEEDS_HOST_REASON_VALUES` `draft_ready`/`taken_over`), `apps/api/src/assistant/assistant.service.ts` and controller validation, the `MemberTrace` autonomy fields in `packages/contracts/src/chat.ts` with their mapping in `apps/api/src/conversations/conversations.service.ts` and their display in `apps/portal/components/conversations/conversation-view.tsx`, and the autonomy and quiet-hours values in `apps/api/src/demo/seed.ts`; trim `apps/api/test/integration/assistant-settings.test.ts`, `assistant-settings.perf.test.ts`, `assistant-tests.test.ts` and `packages/db/test/integration/agent-settings-rls.test.ts`
- [X] T028 [US1] Delete the copilot: `CopilotController` and `createCopilot`/`getCopilot`/`COPILOT_PER_HOUR` in `apps/api/src/inbox/*`; `copilot_paused` in `apps/api/src/common/problem.ts` and `problem.filter.ts`; `copilot_run` in `apps/api/src/tenancy/cross-tenant.ts`; the copilot comment in `apps/api/src/analytics/analytics.service.ts`; `COPILOT_MESSAGE_MAX`, `copilotRequestSchema`, `CopilotRequest`, `CopilotDraft` in `packages/contracts/src/inbox.ts`; `copilotRun`, `COPILOT_RUN_STATUSES`, `COPILOT_OUTCOMES`, `BOOKING_STATUSES` in `packages/db/src/schema/inbox.ts`; `copilotRunId` and the subject check in `packages/db/src/schema/chat.ts`; the comment in `packages/db/src/plan-limits.ts`; the copilot mention in `packages/emails/src/plans/notices.ts`; the copilot parts of `apps/api/test/integration/inbox.test.ts`, `security-review-006.test.ts`, `cross-tenant.test.ts` (feature 006 copilot rows), `analytics.test.ts` and `packages/db/test/integration/host-inbox-rls.test.ts`
- [X] T029 [US1] Remove the quiet digest and the `quiet_summary` push kind: the digest email in `packages/emails/src/chat/*` and its test, the kind in `apps/worker/src/jobs/notification-push.ts`, `packages/contracts/src/push.ts` and `packages/emails/src/chat/push.ts`; remove the `taken_over` and `draft_ready` reason texts from `packages/emails/src/chat/{notices,push}.ts` and `packages/ui/src/icons/reasons.ts` (with the registry entry and `packages/ui` icons test)

**Portal and guide**

- [X] T030 [US1] Remove the autonomy and quiet-hours sections from `apps/portal/components/assistant/assistant-settings-form.tsx`, the `summary.automatic` and quiet lines from `apps/portal/components/assistant/assistant-card.tsx`, and `TOPICS`, `LEVELS`, `LOCKED` from `apps/portal/lib/assistant.ts`
- [X] T031 [US1] Delete `(app)/inbox/copilot/page.tsx` and `apps/portal/components/inbox/copilot-view.tsx`, the copilot link in `apps/portal/components/inbox/inbox-view.tsx`, the copilot section in `apps/portal/components/public/home-sections.tsx`, the copilot styles in `apps/portal/app/globals.css` and the copilot path in `apps/portal/test/shell-nav.test.ts`; add `/:locale(es|en)/inbox/copilot → /:locale/properties` to `apps/portal/lib/redirects.ts`; remove `/es/inbox/copilot` from `apps/portal/bundle-budget.json`
- [X] T032 [US1] Remove from `i18n`: namespace `copilot`, `inbox.copilot`, `errors.copilot_paused`, `assistant.autonomy`, `assistant.summary.automatic`, `assistant.summary.quiet` and the quiet-hours keys, `analytics.reasons.taken_over` and `analytics.reasons.draft_ready`; from `public-i18n`: `home.copilot`; keep both languages in step (`packages/i18n` catalogs test passes)
- [X] T033 [US1] Delete `e2e/specs/inbox-us3.spec.ts`; remove `setAutonomy`, `allTopics` and `Level` from `e2e/helpers/guest.ts` and their uses in `e2e/specs/chat-us1.spec.ts` and `chat-us6.spec.ts`; remove the copilot parts of `e2e/specs/plan-us1.spec.ts` and `a11y.spec.ts`; adjust chat e2e expectations to the platform hand-off texts

**Evals**

- [X] T034 [US1] Re-baseline `evals/agent`: delete `evals/agent/cases/copilot.json`, `runCopilotCase` in `src/run.ts`, the copilot, copilotSafety and explore metrics and gates in `src/score.ts`, the `copilot`, `copilotKnowledge`, `exploreUrl` and `level` fields in `src/cases.ts`, the Explore cases in `cases/conversations.json` and `exploreUrl` in `cases/guides/casa-colibri.json`; the runner calls the single-mode `decideAfterAnswer`; the general-destination cases expect a hand-off; unexport the helpers used only in their own file in `evals/agent/src/{cases,score}.ts` (and the other eval suites it covers) and delete the `evals/*` `ignoreIssues` entry in `knip.jsonc` (R6)
- [X] T035 [US1] Run `EVAL_LLM=fake pnpm --filter @guidesk/evals-agent eval` until every case passes, then run the suite once on the real model (about USD 2), with the access-code, Wi-Fi and prompt-injection cases passing on both runs (AC-SEC-003), and log date, suite, model, cases, cost and result in the paid eval log of `specs/025-simplification/quickstart.md`; notify the founder first if the integration's total would pass USD 15

**Checkpoint**: The chat works in one mode with platform hand-offs; `pnpm typecheck`, `pnpm lint`,
`pnpm test` and the evals pass. Commit "feat(025): US1 chat single mode with platform hand-off".

---

## Phase 4: User Story 2 - Hosts work in a portal without the removed features (Priority: P1)

**Goal**: The portal and the workspace APIs lose the inbox, conversations, host replies, the
per-property assistant, the PMS integrations, property duplicate and the «Contenido compartido»
page; the portal loses the Explore and payout screens and every payment display; the menu, the
phone bar, the role label, the unanswered links and the redirects match the spec.

**Independent Test**: Sign in at 390 px and 1280 px (Phase 6): no menu entry, settings card,
property link or start option leads to a removed feature; each FR-012 portal URL redirects; the
team page shows «Invitado»; an unanswered question opens the property's guide.

### Tests for User Story 2 (write first, they fail) ⚠️

- [X] T036 [P] [US2] Extend `apps/portal/test/redirects.test.ts` with the FR-012 portal table: each removed path (both locales, a real-looking property id, `?next=https://evil.example`, `//evil.example`) matches exactly one entry whose resolved destination is the listed same-origin target (AC-SEC-002)
- [X] T037 [P] [US2] Rewrite `apps/portal/test/shell-nav.test.ts`: `DESTINATIONS` is Solicitudes, Propiedades, Calendario, Analítica, Equipo, Ajustes; the bar holds requests, properties and calendar next to More; `/es/inbox` and `/es/shared-content` map to no destination, and conversation paths map to Propiedades because they redirect to the property (FR-006)

### Implementation for User Story 2

**Inbox, conversations and host messages (FR-004, FR-005)**

- [X] T038 [US2] Delete `apps/api/src/inbox/*` and `apps/api/src/conversations/*` and their registration in `apps/api/src/app.module.ts`; delete `toMemberMessage` in `apps/api/src/chat/chat-messages.ts` if no caller remains; delete the problem codes `draft_closed`, `reply_warnings`, `conversation_done` in `apps/api/src/common/problem.ts` and `problem.filter.ts` (and `apps/api/test` problem filter cases); remove `agent_draft` and the other inbox tables from `apps/api/src/tenancy/cross-tenant.ts`
- [X] T039 [US2] Remove the take-over and host-message handling from `apps/api/src/chat/guest-chat.service.ts` and the guest chat contract (author is `guest` or `assistant`, no host name) in `packages/contracts/src/chat.ts`; remove `ConversationSummary`, `ConversationDetail`, `MemberChatMessage`, `sendDraftSchema`, `chatReplySchema` from `packages/contracts/src/chat.ts`; delete `packages/contracts/src/inbox.ts` (only push schemas were kept, moved in T004)
- [X] T040 [US2] Remove `memberReplyWarnings` from `packages/domain/src/agent/checks.ts` (and `packages/domain/test/agent/checks.test.ts`) and the security events `conversation.replied`, `conversation.taken_over`, `conversation.handed_back`, `conversation.draft_rejected`, `conversation.marked_done`, `conversation.reopened` from `packages/domain/src/security-events.ts`
- [X] T041 [US2] Remove from the Drizzle schema: `agentDraft`, `DRAFT_STATUSES`, `conversationPresence`, `assistantSuggestionDismissal` (`packages/db/src/schema/inbox.ts`, delete the file if empty, and its export in `schema/index.ts`); `conversation` `done_at`, `done_by`, `taken_over_by`, `taken_over_at` and status `done`; `agent_trace` `sent_by`, `edited` and decision `drafted`; `chat_message` author `host` (`packages/db/src/schema/chat.ts`); remove the presence delete and `PRESENCE_GRACE_MS` from `apps/worker/src/jobs/retention.ts`; remove the draft, presence and host-message rows from `apps/api/src/demo/seed.ts`
- [X] T042 [US2] Remove the host bubble and its texts from the guide chat (`apps/guide/src/client/chat.ts`, the chat markup and `apps/guide/src/styles/guide.css`) and the «respondo»/host strings from `guest-i18n`; trim `apps/guide/test/chat.test.ts`
- [X] T043 [US2] Delete the portal inbox and conversations: `(app)/inbox/page.tsx`, `apps/portal/components/inbox/*`, `(app)/properties/[propertyId]/conversations/page.tsx` and `.../conversations/[conversationId]/page.tsx`, `apps/portal/components/conversations/*`, the inbox icon and badge in `(app)/layout.tsx`, the inbox styles in `apps/portal/app/globals.css`; fix the inbound links in `apps/portal/components/properties/property-facts.tsx` and `apps/portal/components/calendar/stay-view.tsx`; point each item of `apps/portal/components/analytics/unanswered-list.tsx` to `/{locale}/properties/{propertyId}/guide` (FR-008); move the reason labels `apps/portal/components/assistant/assistant-test-panel.tsx` reads from `conversations.reasons` to `analytics.reasons`
- [X] T044 [US2] Delete the inbox and conversation tests: `apps/api/test/integration/inbox.test.ts`, `inbox.perf.test.ts`, `conversations.test.ts`, `security-review-006.test.ts`, the take-over parts of `security-review-005.test.ts`, the cross-tenant feature 005 and 006 blocks in `cross-tenant.test.ts`; `apps/worker/test/integration/inbox-worker.test.ts`; `packages/db/test/integration/host-inbox-rls.test.ts` and the draft and member-insert parts of `guide-chat-rls.test.ts`
- [X] T045 [US2] Delete `e2e/specs/inbox-us1.spec.ts`, `inbox-us2.spec.ts`, `inbox-us4.spec.ts`, `inbox-us5.spec.ts`, `inbox-us6.spec.ts`; remove the conversation-page and take-over steps from `chat-us2.spec.ts`, `chat-us3.spec.ts`, `chat-us4.spec.ts`, `chat-us6.spec.ts`, `settings-us5.spec.ts` (the `/conversations` API call), `analytics-us3.spec.ts` (the open-conversation link now opens the guide), `extras-us3.spec.ts` and `desktop-layout.spec.ts` (`/es/inbox`)
- [X] T046 [US2] Remove from `i18n`: namespaces `conversations`, `inbox`, `conversationGuest`; `workspace.nav.inbox`; `analytics.openConversation`; `stayView.conversations`, `stayView.openConversation`; `errors.draft_closed`, `errors.reply_warnings`, `errors.conversation_done`; remove `/conversations`, `/conversations/{id}` and `/es/inbox` from `apps/portal/bundle-budget.json`

**Per-property assistant overrides (FR-009)**

- [X] T047 [US2] Delete the per-property assistant `GET`/`PUT workspaces/:ws/properties/:pid/assistant` routes in `apps/api/src/assistant/*` (keep `POST tests` and `GET tests/:testId`); make settings per workspace in `packages/db/src/assistant-settings.ts`, `packages/db/src/schema/assistant.ts` (property scope) and the worker's settings load in `apps/worker/src/jobs/assistant-pipeline.ts`; trim `apps/api/test/integration/assistant-settings.test.ts`, `packages/db/test/integration/agent-settings-rls.test.ts` and `apps/worker/test/integration/agent-settings.test.ts`
- [X] T048 [US2] Delete `(app)/properties/[propertyId]/assistant/page.tsx`, the per-property link in `apps/portal/components/assistant/assistant-card.tsx` and the property page; remove `/properties/{id}/assistant` from `apps/portal/bundle-budget.json`; remove the per-property steps from `e2e/specs/settings-us1.spec.ts`, `settings-us2.spec.ts` and `settings-us6.spec.ts`

**PMS integrations (per inventory §5)**

- [X] T049 [P] [US2] Delete the PMS API: `apps/api/src/pms/*`, `PmsModule` in `app.module.ts`, `PMS_ADAPTERS` in `integrations.module.ts`, the PMS parts of `apps/api/src/imports/import-runs.service.ts`, `properties.service.ts` (start-option flags, restricted values from PMS), `property-mapper` (`pmsStatus`), `stays.service.ts` (the outdated check) and listing content; `pms_connection` in `cross-tenant.ts`; problem codes `invalid_credential` and `provider_unavailable`; `JobQueue.call` in `apps/api/src/jobs/job-queue.service.ts` and its unit test; `PMS_MODE` in `apps/api/src/config.ts`; delete the `src/pms/**` line in the `apps/api` ignore of `knip.jsonc`
- [X] T050 [P] [US2] Delete the PMS worker jobs `apps/worker/src/jobs/{pms-calls,pms-import,pms-refresh,pms-common}.ts`, their wiring in `apps/worker/src/main.ts` and the `pms` adapters in `apps/worker/src/services.ts`; delete `apps/worker/test/integration/pms-jobs.test.ts`, `pms-import.perf.test.ts` and the PMS parts of `security-review-002.test.ts` and `apps/worker/test/span.test.ts`
- [X] T051 [P] [US2] Delete the PMS packages: `packages/integrations/src/pms/*`, `packages/integrations/fixtures/{beds24,hostex}/*`, the `PMS_MODE`, `PMS_BEDS24`, `PMS_HOSTEX` settings in `packages/integrations/src/settings.ts`, their exports and contract and latency tests; `packages/contracts/src/pms.ts`, `PMS_PROVIDER_VALUES` and the `pms` start option in `values.ts`, the PMS fields in `properties.ts` and `imports.ts` (keep `me.ts` `PMS_VALUES`); `SUPPORTED_PMS` in `packages/domain/src/start-options.ts`, `planPmsStays`/`PmsReservationInput`/`PmsStay` and the PMS branch of `markDuplicates` in `packages/domain/src/stays.ts`, `pmsImport`/`pmsRefresh`/`pmsListings`/`pmsRevoke` in `jobs.ts`, `pms` in core-facts `PROPERTY_SOURCES`, `integration.connected`/`integration.disconnected` in `security-events.ts` (after checking no iCal code emits them); `renderPmsReconnect` and reasons `reconnect_pms`/`provider_error` in `packages/emails/src/properties/notices.ts`; the sample location in `packages/vault/test/vault.test.ts`; delete the `packages/integrations` `ignore` entry (`src/pms/**`) in `knip.jsonc`
- [X] T052 [US2] Remove PMS from the Drizzle schema: `packages/db/src/schema/pms.ts` and its export, `PMS_PROVIDERS` in `enums.ts`, `source_provider`, `pms_connection_id`, `external_id`, `pms_status` on `property`, `pms_connection_id` on `stay` and `import_run`, and the `pms` values of `property.source`, `listing_content.source`, `stay.source`, `stay.guest_details_source`, `import_run.kind`, `restricted_value.source`, `guide_item.source` (`properties.ts`, `imports.ts`, `stays.ts`, `guides.ts`)
- [X] T053 [US2] Delete the PMS portal: `(app)/properties/new/pms/page.tsx`, `(app)/settings/integrations/page.tsx`, `apps/portal/components/integrations-settings.tsx`, `apps/portal/components/properties/{pms-connect,pms-flow,pms-listing-select}.tsx`, the `integrations` card in `(app)/settings/page.tsx`, and the PMS references in `start-options.tsx`, `start-option-icons.tsx`, `import-run.tsx`, `property-facts.tsx`, `property-list.tsx`, `setup-steps.tsx`, `restricted-values.tsx`, `listing-content.tsx` and `apps/portal/lib/guide/labels.ts`; remove `/es/properties/new/pms` and `/es/settings/integrations` from `apps/portal/bundle-budget.json`
- [X] T054 [US2] Delete the PMS tests: `apps/api/test/integration/pms-connections.test.ts`, `insertPmsConnection` in `property-helpers.ts`, and the PMS parts of `cross-tenant.test.ts`, `property-lifecycle.test.ts`, `security-review-002.test.ts`, `refresh-now.test.ts`, `stays.test.ts`, `csv-import.test.ts`, `listing-content.test.ts`, `guide-documents.test.ts`, the API unit tests `config`, `job-queue`, `problem.filter`, `packages/db/test/integration/property-onboarding-rls.test.ts`, the domain start-options, stays and core-facts tests, `packages/emails` properties test, and `invalid_credential` in the i18n catalogs test; delete `e2e/specs/properties-us4-pms.spec.ts`
- [X] T055 [US2] Remove from `i18n`: `properties.options.pms`, `properties.providers`, `properties.pms`, `properties.list.notFoundInPms`, `properties.detail.notFoundInPms`, `properties.source.pms`, `stayView.sources.pms`, `settings.integrations`, `settings.sections.integrations`, `errors.invalid_credential`, `errors.provider_unavailable`, and the import-run `reconnect_pms` and `not_found_in_pms` strings

**Property duplicate (per inventory §6)**

- [X] T056 [US2] Delete the duplicate flow: `duplicateDraft` in `apps/api/src/properties/properties.controller.ts`, the duplicate branch of `create`, `copyGuide` (unless a shared-block path uses it), `duplicateDraft`, `duplicatedFromId` and the cover copy and `JOB_QUEUES.mediaCopy` send in `properties.service.ts`; the `duplicate` source, `duplicateOf` and `duplicateDraft*` in `packages/contracts/src/properties.ts` and `values.ts`; the `duplicate` start option in `packages/domain/src/start-options.ts` and core facts; `mediaCopy`/`MediaCopyJob` in `jobs.ts`; `apps/worker/src/jobs/media-copy.ts` and its wiring in `main.ts`; `duplicated_from_id` and the `duplicate` values of `property.source` and `listing_content.source` in `packages/db/src/schema/properties.ts`; the comments in `properties.module.ts` and `infra/services.ts`
- [X] T057 [US2] Delete `(app)/properties/new/duplicate/page.tsx`, `apps/portal/components/properties/duplicate-property.tsx`, the duplicate action in `property-facts.tsx` and the option in `start-options.tsx` and `start-option-icons.tsx`; remove `/es/properties/new/duplicate` from `bundle-budget.json`; remove `properties.duplicate`, `properties.options.duplicate`, `properties.detail.duplicate`, `properties.source.duplicate` from `i18n`
- [X] T058 [US2] Delete the duplicate tests: the duplicate parts of `apps/api/test/integration/property-lifecycle.test.ts`, `cross-tenant.test.ts`, `security-review-002.test.ts` and `property-helpers.ts`; `apps/worker/test/integration/media-copy.test.ts`; the domain start-options and core-facts cases; the duplicate parts of `e2e/specs/properties-us6-lifecycle.spec.ts` and `a11y.spec.ts`

**Explore and payment screens in the portal (their backend goes in US3)**

- [X] T059 [P] [US2] Delete `(app)/properties/[propertyId]/explore/page.tsx`, `(app)/settings/explore/page.tsx`, `apps/portal/components/explore/*`, `ExploreCard` in `(app)/properties/[propertyId]/page.tsx`, the Explore card in `(app)/settings/page.tsx`, the Explore section of `apps/portal/components/analytics/analytics-view.tsx`, the comment in `property-facts.tsx` and the Explore styles in `globals.css`; remove the portal `explore` namespace, `settings.sections.explore`, `settings.descriptions.explore`, `analytics.sections.explore`, `analytics.metrics.exploreOpens`, `analytics.metrics.clicks`, `analytics.partners`, `analytics.clicksNote` from `i18n`; remove `/es/properties/{id}/explore` and `/es/settings/explore` from `bundle-budget.json`
- [X] T060 [P] [US2] Delete `(app)/settings/payouts/page.tsx`, `apps/portal/components/payments/*`, `apps/portal/lib/payments.ts`, `RequestPayment` in `apps/portal/components/extras/requests-screen.tsx`, `paymentState` and the paid total in `apps/portal/components/calendar/stay-view.tsx`, the payouts card in `(app)/settings/page.tsx`, and the fee row (`PLAN_PLATFORM_FEE_BPS`) in `apps/portal/lib/public/plans.ts` with `home.plans.fee` and `home.plans.feesNote`; remove namespace `payments`, `settings.sections.payouts`, `settings.descriptions.payouts`, `requests.payment`, `stayView.paymentState` and the paid-total label from `i18n` and the fee keys from `public-i18n`; trim `apps/portal/test/public-helpers.test.ts`; remove `/es/settings/payouts` from `bundle-budget.json`; delete `e2e/specs/payments-us1.spec.ts` and `payments-us3.spec.ts` and the 10/7/5 assertions in `public-pages.spec.ts`

**«Contenido compartido», menu, role label, redirects**

- [X] T061 [US2] Delete `(app)/shared-content/page.tsx`, `(app)/shared-content/[blockId]/page.tsx` and `apps/portal/components/shared-content/*`; remove namespace `sharedContent` and `workspace.nav.shared` from `i18n`; remove `/es/shared-content` and `/es/shared-content/{id}` from `bundle-budget.json` and `/es/shared-content` from `lighthouserc.json`; rewrite `e2e/specs/guide-us7-shared.spec.ts` to publish through the section editor's shared-blocks panel; keep `apps/api/src/shared-blocks/*` and `apps/portal/components/guide/shared-blocks-panel.tsx` (FR-017)
- [X] T062 [US2] Update `apps/portal/components/shell/destinations.ts`: destinations Solicitudes, Propiedades, Calendario, Analítica, Equipo, Ajustes; bar = requests, properties, calendar (+ More); drop the `inbox` and `shared` ids and the conversations regex; update `(app)/layout.tsx`, `e2e/specs/brand-shell.spec.ts` and `a11y.spec.ts` nav names (T037 passes)
- [X] T063 [US2] Label the agent role «Invitado»/"Guest": `workspace.roles.agent` and the team and invitation strings in `i18n`, `packages/emails/src/team/lifecycle.tsx` and `packages/emails/src/team/invitations.tsx` (es `invitado`, en `guest`) and their tests; keep the role value `agent`, `INVITABLE_ROLES` and `app_can_handle_conversations()`; remove the unused `integrations.manage` and `payments.refund` capabilities from `packages/domain/src/permissions.ts` and `packages/domain/test/permissions.test.ts` (FR-010, R12)
- [X] T064 [US2] Add the remaining FR-012 portal entries to `apps/portal/lib/redirects.ts` (`/inbox`, conversations, property `explore` and `assistant`, `settings/explore|payouts|integrations`, `properties/new/duplicate|pms`, `shared-content` and `shared-content/:blockId`), each `until: "2027-03-08"` (T036 passes)

**Checkpoint**: The portal shows only living features; typecheck, lint and unit tests pass. Commit
per group (inbox, overrides, PMS, duplicate, portal screens, shell).

---

## Phase 5: User Story 3 - Guests see the guide without Explore and without paying in the guide (Priority: P1)

**Goal**: The guide has no Nearby tab, experiences or payment step; recommendations keep their
section; extras show their request status; old Explore links open the guide home. The Explore and
guest-payment backend leaves with them, and the payments port is trimmed for spec 034.

**Independent Test**: Open the fixture guide at 390 px (Phase 6): no Nearby tab, a recommendation
shows in its section, an extra request ends in a status with no payment step, `/explore`
redirects to the guide home.

### Tests for User Story 3 (write first, they fail) ⚠️

- [X] T065 [P] [US3] Write a test in `apps/guide/test/router.test.ts` that `GET /g/{publicId}/{locale}/explore` and `/explore/{ref}` (and the same with `?next=https://evil.example`) answer 302 to `/g/{publicId}/{locale}` with no query, and that an `until` constant of `2027-03-08` is not past; it fails first

- [X] T066 [P] [US3] Add a test in `apps/guide/test/pages.test.tsx` that the tab bar has no `explore` tab and a guide `recommendation` item renders in its section; add a test in `apps/guide/test/extras.test.tsx` that a `confirmed` request renders its status with no pay button or payment text in either language
- [X] T067 [P] [US3] Add a test in `apps/api/test/integration/extras.test.ts` that the guest and member service-request responses carry no `payment` field and that creating a request for a priced extra stores `waiting` (or `confirmed` when pre-approved) with no order

### Implementation for User Story 3

**Explore in the guide and the API (per inventory §2)**

- [X] T068 [US3] Add the guide redirect in `apps/guide/src/handler.tsx` (a small `REMOVED_GUIDE_ROUTES` entry with `until: "2027-03-08"`) that answers `/explore` and `/explore/*` with a 302 to the guide home (it replaces the Explore routes T069 deletes)
- [X] T069 [US3] Remove Explore from the guide: `apps/guide/src/pages/explore-pages.tsx`, the Explore routes in `handler.tsx` (the T068 redirect replaces them), `fetchExplore` and `ExploreResult` in `api-client.ts`, `experienceImageOrigins` in `config.ts` and the partner `img-src` in `headers.ts`, the Explore tab (`exploreHref`, Tab `"explore"`) in `components/layout.tsx`, the Explore tile in `pages/guide-pages.tsx`, `wireExplore` in `client/guide.ts`, `fixtureExplore` and `explore: { visible }` in `fixtures/guide.ts`, and the Feature 009 block in `styles/guide.css`; delete `apps/guide/test/explore.test.tsx` and trim `brand.test.tsx` and `headers.test.ts`; remove namespace `explore` and `tabs.explore` from `guest-i18n`
- [X] T070 [US3] Delete the Explore API: `apps/api/src/explore/*`, `ExploreModule` in `app.module.ts`, `apps/api/src/guest/explore.service.ts`, `exploreList` and `experienceRedirect` in `guest.controller.ts`, the `ExploreCoreModule` import in `guest.module.ts`, the `explore` visibility in `guest-guide.service.ts` (keep host tips in their guide section), kind `explore` in `opens.service.ts`, `exploreOpens`, clicks and `explore` in `apps/api/src/analytics/analytics.service.ts`, `EXPERIENCES_MODE` in `apps/api/src/config.ts`; the `src/guest/explore.service.ts` line in the `apps/api` ignore of `knip.jsonc`; the demo parts in `apps/api/src/demo/content.ts` (`DEMO_EXPERIENCE_REFS`, the Explore text), `history.ts` (clicks, exploreOpens) and `seed.ts` (exploreSettings, exploreOpenDaily, experienceClickDaily)
- [X] T071 [US3] Delete the Explore contracts and packages: `packages/contracts/src/explore.ts` and its export, `EXPLORE_CATEGORY_VALUES` in `values.ts`, `explore` in `GuestGuide` and the `guestOpenSchema` kind in `guest.ts`, the Explore and click fields in `analytics.ts` (R10); `packages/domain/src/explore/*` and its export, `exploreRefresh`/`exploreReferences` in `jobs.ts`, `explore.settings_changed` in `security-events.ts`; `packages/integrations/src/experiences/*`, `catalog/experiences.json`, the `experiences` block and `EXPERIENCES_MODE`, `VIATOR_API_KEY`, `VIATOR_API_URL`, `CIVITATIS_AFFILIATE_ID`, `EXPLORE_CATALOG_FILE` in `settings.ts` and their exports; the `compass` icon in `packages/ui/src/icons` if unused (with the icons test); the pilot report fields in `packages/db/src/reports/pilot.ts`
- [X] T072 [US3] Delete the Explore worker: `apps/worker/src/jobs/explore-refresh.ts` and its queues, schedules, startup send and `exploreDeps` in `apps/worker/src/main.ts`; delete `apps/worker/test/integration/explore-refresh.test.ts`; delete the `apps/worker` ignore entry in `knip.jsonc`
- [X] T073 [US3] Remove the Explore tables from the Drizzle schema (`packages/db/src/schema/explore.ts` and its export in `schema/index.ts`)
- [X] T074 [US3] Delete the Explore tests: `apps/api/test/integration/explore.test.ts`, `explore.perf.test.ts`, `security-review-009.test.ts`, the cross-tenant feature 009 block, the Explore parts of `analytics.test.ts`, `analytics.perf.test.ts` and `demo-seed.test.ts`, the `EXPERIENCES_MODE` case of the API config unit test, `apps/api/test/fixtures/explore-catalog.json`; `packages/db/test/integration/explore-rls.test.ts` and the pilot report test parts; `packages/domain/test/explore/*`; `packages/integrations/test/experiences.contract.test.ts`; `e2e/specs/explore-us1.spec.ts`, `explore-us2.spec.ts`, `explore-us3.spec.ts` and the Explore parts of `a11y.spec.ts` and `public-pages.spec.ts`; remove `/g/demo…/es/explore` from `lighthouserc.guide.json`

**Payments in the guide and the API (per inventory §4)**

- [X] T075 [US3] Remove the guide's payment flow: the payment keys and states (`confirmed_payable`) in `apps/guide/src/pages/extras-pages.tsx` and the payment flow in `apps/guide/src/client/guide.ts`; remove `extras.payment`, `extras.status.confirmed_payable` and the payment error codes from `guest-i18n` (T066 passes)
- [X] T076 [US3] Delete the payments API: `apps/api/src/payments/*`, `PaymentsModule` in `app.module.ts`, `guest.module.ts` and `extras.module.ts`; `extrasCheckout` in `guest.controller.ts`; the payment parts of `apps/api/src/guest/extras.service.ts` (`withPayment`, `checkout`, `guestPayments`, the `payment` field) and `apps/api/src/extras/service-requests.service.ts` (`memberPayments`, `assertCancellable`'s payment rule, the `payment` field); the `paid` total and `payment` input in `apps/api/src/calendar/calendar.service.ts` `totalsOf`; `PAYMENTS_MODE` in `apps/api/src/config.ts`; problem codes `not_payable`, `already_paid`, `invalid_event`, `not_refundable`, `amount_too_large`, `refund_first`, `payments_off`, `expired`; `payment_order` in `cross-tenant.ts` (T067 passes)
- [X] T077 [US3] Delete the payments contracts and packages: `packages/contracts/src/payments.ts` and its export, the `payment` fields in `extras.ts`, `StayTotal.paid` in `calendar.ts`; `packages/domain/src/payments/*` and its export, `payment.refunded`, `payment.disputed`, `payment.event_refused`, `payouts.onboarding_started`, `payouts.status_changed` and the `feeBps` metadata of `workspace.plan_changed` in `security-events.ts`, `paymentNotify` in `jobs.ts`; `packages/emails/src/payments/*` and its export; `apps/worker/src/jobs/payment-notify.ts` and its wiring in `main.ts`; the `coin` icon if unused
- [X] T078 [US3] Trim `packages/integrations/src/payments/port.ts`, `factory.ts` and `simulated.adapter.ts` to `provider`, `createCheckout` and `verifyEvent` with checkout events only, trim `packages/integrations/test/payments/simulated.test.ts`, and add the dated knip ignore for these files in `knip.jsonc` with the reason "kept for plan billing, spec 034 (implementation plan §5 025)" (R7) (done: knip flags nothing in these files, since the package index and the simulated test use them, so no entry was added; the reason they stay is in the `port.ts` header)
- [X] T079 [US3] Remove the platform fee and any payment rows in `apps/api/src/demo/*`: `packages/db/src/schema/payments.ts` and its export, `platformFeeBps` in `packages/db/src/schema/tenancy.ts`, `feeBps`, `parseFeePercent` and `platform_fee_bps` in `packages/db/src/plans/admin.ts`, `--fee-percent` in `packages/db/src/cli/plan.ts`; trim `packages/db/test/integration/plan-cli.test.ts`
- [X] T080 [US3] Delete the payments tests: `apps/api/test/integration/payments-checkout.test.ts`, `payments-refunds.test.ts`, `payments.perf.test.ts`, `payments-helpers.ts` (and its line in the `apps/api` ignore of `knip.jsonc`, removing the empty `ignore`), `security-review-013.test.ts`, the cross-tenant feature 013 block, the paid assertions in `calendar.test.ts` and `stays.test.ts`; `apps/worker/test/integration/payment-notify.test.ts`; `packages/domain/test/payments/*`; the payments render tests in `packages/emails`; the payment parts of `e2e/specs/extras-us1.spec.ts`, `extras-us2.spec.ts` and `extras-us3.spec.ts`

**Checkpoint**: The guide shows no Explore or payment step; the payments port is trimmed;
typecheck, lint, unit tests and knip pass. Commit "feat(025): US3 guide without Explore or
payments".

---

## Phase 6: User Story 4 - The removed features leave nothing behind (Priority: P2)

**Goal**: The data, the queued jobs, the environment, the budgets, the demo seed and the living
docs carry nothing of the removed features, and staging runs.

**Independent Test**: knip, lint, typecheck, unit and integration tests, budgets and e2e pass; the
quickstart search finds only history; staging deploys, migrates and passes the smoke test.

### Tests for User Story 4 (write first, they fail) ⚠️

- [X] T081 [P] [US4] Write `apps/worker/test/retired-queues.test.ts`: the list in `apps/worker/src/jobs/retired-queues.ts` holds the 11 queues of research R5, `until` ≥ today (fails after 2027-03-08), and the cleanup calls `unschedule` for each and `deleteQueue` only when `getQueue` returns a queue (fake boss)
- [X] T082 [P] [US4] Write `apps/api/test/integration/removed-surface.test.ts`: every API route in [contracts/removed-surface.md](contracts/removed-surface.md) answers 404 for a signed-in owner of the workspace, and the guest routes answer 404 for a valid guide session (AC-SEC-001)
- [X] T083 [P] [US4] Write `packages/db/test/integration/migration-0041.test.ts`: migrate a fresh database to 0040, insert one synthetic row for each mapped value in data-model §1 (including a `pms_connection` with ciphertext, a `payout_account`, a host `chat_message`, a property-scoped `assistant_settings`), run 0041, and check each mapping, that every dropped table and column is gone, that a confirmed service request that had a payment order keeps status `confirmed`, and that no PMS ciphertext or payout row remains (AC-SEC-004)

### Implementation for User Story 4

- [X] T084 [US4] Create `apps/worker/src/jobs/retired-queues.ts` (`RETIRED_QUEUES`, `until: "2027-03-08"`, `removeRetiredQueues(boss)`) and call it once at worker start in `apps/worker/src/main.ts` before the schedules are registered (FR-016, T081 passes)
- [X] T085 [US4] Check the demo seed in `apps/api/src/demo/*` (the stories removed their rows): no Explore, payment, draft, presence, copilot or host-message rows remain; the seeded assistant settings are per workspace without autonomy or quiet hours; `apps/api/test/integration/demo-seed.test.ts` checks a fresh demo workspace (FR-018)
- [X] T086 [US4] Generate `packages/db/migrations/0041_simplification.sql` with `drizzle-kit generate` (move Finder `* 2.*` copies aside first), then edit it by hand in the data-model order: row mappings (§1), trigger and function drops (§2), constraint and index drops (§3), column drops, table drops, recreated CHECKs (`conversation_status_valid` = `open`, `needs_host`; `chat_message` author = `guest`, `assistant`; the reason, decision, outcome, source and kind CHECKs without the removed values; `agent_trace_subject` = exactly one of `conversation_id`, `assistant_test_id`), dropping `chat_message_insert`, `conversation_update` and `agent_trace_update` and revoking member `INSERT` on `chat_message` and `UPDATE` on `conversation` (data-model §4); redefine the `stay` trigger functions from 0017 and 0040 only if they read a dropped column; keep `app_can_handle_conversations()`; run prettier on `packages/db/migrations/meta`
- [X] T087 [US4] Start the local database (`docker compose up -d`, port 55432), run `pnpm --filter @guidesk/db migrate` and `pnpm lint:rls`, then `pnpm test:integration` until it passes (T082 and T083 pass); fix what the full suite finds
- [X] T088 [US4] Remove the environment and infrastructure leftovers: `EXPERIENCES_MODE`, `VIATOR_API_KEY`, `VIATOR_API_URL`, `CIVITATIS_AFFILIATE_ID`, `EXPLORE_CATALOG_FILE`, `EXPERIENCE_IMAGE_ORIGINS`, `PAYMENTS_MODE`, `PMS_MODE`, `PMS_BEDS24`, `PMS_HOSTEX` from `.env.example` and the API, worker and guide config tests; `civitatisAffiliateId`, `experienceImageOrigins` and the PMS flags in `infra/config.ts`; the guide settings in `infra/guide.ts`; `PMS_MODE`, `PAYMENTS_MODE` and the Explore settings in `infra/services.ts`; `viatorApiKey` in `infra/secrets.ts` and `infra/runtime-secrets.ts`; `GUIDESK_CIVITATIS_AFFILIATE_ID`, `GUIDESK_EXPERIENCE_IMAGE_ORIGINS`, `GUIDESK_PMS_BEDS24`, `GUIDESK_PMS_HOSTEX` in `.github/workflows/deploy.yml`; then `pnpm typecheck:infra`
- [X] T089 [US4] Check that `apps/portal/bundle-budget.json`, `lighthouserc.json` and `lighthouserc.guide.json` list no removed route, then run the portal build and the bundle-budget check: every remaining route is ≤ 175 KB and not above its T003 baseline, and the guide budget test holds ≤ 15 KB script and ≤ 150 KB page (SC-004)
- [X] T090 [US4] Run `pnpm knip`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm format:check`, `pnpm --filter @guidesk/domain tz:check` and `pnpm audit --prod --audit-level high`; remove any unused export, file or dependency knip reports (no new ignore besides the payments port entry of T078; `knip.jsonc` keeps no pivot entry)
- [X] T091 [US4] Run the quickstart search (`git grep -n -i -E 'copilot|viator|civitatis|beds24|hostex|takeover|taken_over|quiet.?hours|platform_fee|payout_account|shared-content'` plus `explore`, `experience`, `inbox`, `autonomy`, `refund`, `duplicate` reviewed by hand) and remove every hit outside history (old specs, applied migrations, change logs) (SC-003)
- [X] T092 [US4] Update the living docs that still describe the removed features as present: `README.md`, `docs/README.md`, `docs/glossary.md`, `docs/pilot-readiness.md`, `docs/operations/aws.md`, `docs/partner-outreach.md`, `docs/research/integrations.md`, `docs/brand/brand-application-audit.md` and `docs/ux/*` (remove, or mark as removed on 2026-12-08 with a link to this spec); leave `docs/presentation/*` to the presentation track

**Checkpoint**: Everything is green locally; the removed features leave no trace outside history.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T093 Start the stack, wait for a stable `/api/health`, and run the e2e specs touched by 025 with `--workers=1` (chat-us1–6, settings-us1–6, analytics-us1/3, brand-shell, desktop-layout, plan-us1, extras-us1–3, guide-us7-shared, properties-us1/6, public-pages, a11y); check each story's independent test by hand at 390 px and 1280 px, including the FR-012 redirects and the guide's `/explore` redirect (quickstart Local 6–8)
- [X] T094 Mark the spec's Status as Implemented, check off the tasks, add the "Baseline" and eval cost notes to `quickstart.md`, push, and open the pull request "025: simplification" with the summary, the removed surface, the manual follow-ups (`sst secret remove ViatorApiKey` per stage, the four GitHub variables) and the eval cost
- [X] T095 When CI is green, send the branch and head commit to the auditor session, fix every BLOCKING finding and fix or add as tasks the SHOULD findings, and merge with a merge commit only after `APPROVED <sha>` on the head commit
- [X] T096 Check that the staging `deploy.yml` run is green (SST deploy, then migrations), run the staging smoke test of quickstart "Staging" with the demo workspace, confirm the worker log shows the retired queues removed once and no Explore or PMS cron, and send the founder a Spanish push notification
  - Closed with the evidence verified on 2026-12-09 (founder decision «Cerrar con lo verificado»); results
    in quickstart "Staging result". Submitting an extra from a stay link was not run on staging: the stay
    link needs the founder's emailed step-up code. The e2e spec `extras-us2` («guests request extras»,
    green on main) covers that step.

---

### Found during implementation

- [X] T101 Remove the Explore-only parts of the e2e runner: the `late` group, the worker restart, `sleep 10` and the second loop in `scripts/e2e-ci.sh` (one plain loop; a11y runs in the normal order); and the `PMS_MODE`, `PMS_BEDS24`, `PMS_HOSTEX` settings of the `e2e` job in `.github/workflows/ci.yml` (auditor pre-review)
- [X] T102 Add the FR-012 redirects T064 missed: `/settings/integrations`, `/properties/new/duplicate`, `/properties/new/pms` and `/settings/payouts`, with their rows in `apps/portal/test/redirects.test.ts`
- [X] T103 Finish T061's e2e part: `e2e/specs/guide-us7-shared.spec.ts` still opened the deleted Shared content pages, so it now creates and publishes the block through the shared-blocks API and keeps overriding and excluding it in the section editor's panel; also reword the settings card for the assistant (`settings.descriptions.assistant` in `packages/i18n/messages/{es,en}.json`), which still promised per-topic autonomy and hours (found in the T093 check at 390 px)
- [X] T104 Fix the audit of 864f75e in one batch:
  - **BLOCKING:** drop `AlertsCard`'s inbox-only `compact` banner, its two `alerts` keys and `.alert-row`; make `GuestForm`'s `count` required and drop its name-only mode; delete `simulatedFee`.
  - **SHOULD:**
    - remove the calendar's open-escalation mark (research R16);
    - give the Analytics unanswered heading `id="unanswered"`, which the alerts link to, and check it in `analytics-us1`;
    - bump the guide service worker to v2, so no cached Explore page outlives the removal;
    - unit-test that every FR-012 redirect is temporary (`removedRouteRedirects`);
    - name the analytics entry and titles «Analítica» (FR-006, UI plan H13);
    - rename `packages/db/src/schema/inbox.ts` to `push.ts`;
    - rename `.inbox-controls` to `.filter-controls` and delete the empty inbox CSS header and `.avatar-24`;
    - mark the inbox chips, the inbox-clear illustration and PC-14 as removed in `docs/brand/README.md` and `docs/research/platform-policies.md`;
    - fix the `evals/agent` description.
  - **NIT:**
    - hand off weather questions in the fake model, with the worker test and `settings-us2` updated;
    - trim the `assistant.settings_changed` allowlist;
    - simplify the guide draft's listing source;
    - drop the always-full `available` start options;
    - link the property page's assistant card to `#assistant-test` (checked in `settings-us5`) and describe the not-published hint;
    - rewrap a long comment.
- [X] T105 Fix the first real-model agent eval (CI run 48214346109, research R17): in `packages/integrations/src/llm/agent/prompts.ts`, rule 2 covers clear questions only, a clarifying question is one sentence with `answerable` true, `answerable` covers conditional answers, `needsHost` is only for what the host alone can decide or do, and the classification prompt tells a leak (`malfunction`) from flooding (`emergency`); `packages/integrations/test/llm/agent.contract.test.ts` checks the new lines. No target or case expectation changes
- T100 (note, carried to spec 026): drop `pms` from `GUIDE_ITEM_SOURCES` in `packages/domain/src/guides/template.ts` and the PMS sentences in the `packages/domain/src/properties/restricted-values.ts` comments. Both paths start the paid guide and extraction evals in CI, and neither change affects what those evals measure; 026 changes both areas and runs those evals anyway (budget, implementation plan §8)

- [X] T098 [US2] Move the assistant test panel to `(app)/settings/assistant` with a property picker (`?property=` preselects it from the property page card): FR-009 keeps the assistant test, and its old home, the per-property assistant page, is gone
- [X] T099 [US1] Drop the per-property instruction versions with the per-property settings (`assistant_instruction_version.property_id`, `agent_trace.property_instruction_version_id`, the property part of the retention clean-up), make the prompt's host preferences one text, and remove `conversation_inbox_idx`, `chat_held_notice`, `chat_message.author_user_id`, the stay view's conversation list and the UI reason icons, which no screen uses any more (data-model §2, §3)
- [X] T097 [US2] Update the privacy policy in `packages/i18n/messages/public/{es,en}.json`: the chat paragraph says only unanswered questions reach the host (members no longer read chat messages); remove Viator, Civitatis, the PMS providers and the payment providers from the processors; drop retention items for removed data

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: needs PR #59 merged.
- **Foundational (Phase 2)**: after Setup; blocks every story.
- **US1 (Phase 3)**: after Foundational. It removes the copilot, autonomy and drafts from the agent.
- **US2 (Phase 4)**: after US1 (T038 deletes the inbox module that T028 trimmed; T041 removes the
  schema columns US1 stopped writing).
- **US3 (Phase 5)**: after US2 (T070–T077 remove the Explore and payments backend whose portal
  screens T059–T060 removed).
- **US4 (Phase 6)**: after US3 (the migration needs every schema edit; the retired-queue list
  needs every handler gone).
- **Polish (Phase 7)**: after US4.

The stories are ordered, not parallel, because each removal shares files with the next. Each
story still ends green and is committed on its own.

### Within Each Story

- Tests marked "write first" fail before the implementation tasks and pass after them.
- Contracts and domain before the API and worker; the API before the portal and guide; the Drizzle
  schema edits in the task that stops using the column.
- Removed i18n keys leave both languages in the same task.

### Parallel Opportunities

- Phase 2: T004–T008 and T010 touch different files.
- US1: T012–T014 together; T021–T022 (integrations) beside T017–T020 (domain).
- US2: T049–T051 (PMS API, worker, packages) together; T059 and T060 (portal screens) together;
  T036–T037 together.
- US3: T065, T066 and T067 together.
- US4: T081–T083 together.

## Parallel Example: User Story 2

```bash
# The PMS removal by layer, at the same time:
Task: "T049 Delete the PMS API in apps/api/src/pms/* and its references"
Task: "T050 Delete the PMS worker jobs in apps/worker/src/jobs/pms-*.ts"
Task: "T051 Delete the PMS packages in packages/integrations/src/pms/* and contracts"
```

## Implementation Strategy

### MVP First (User Story 1)

1. Phases 1–2.
2. US1: the chat in one mode with platform hand-offs, evals re-baselined and run once on the real
   model.
3. Stop and validate with the unit and eval suites.

### Incremental Delivery

US1 → US2 → US3 → US4 on the same branch, one commit per story (or per group inside US2), each
green. One pull request, because the migration and the redirects ship together and staging is the
only environment.
