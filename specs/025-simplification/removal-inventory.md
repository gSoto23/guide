# Spec 025 removal inventory

Taken from `main` on 2026-12-08 (after PR #57). It extends the implementation plan's §5.1 table; [research.md](research.md) records the decisions on the "Risky or unclear" items.
Paths are from the repo root. `portal:` = `apps/portal/`, `(app)` = `apps/portal/app/[locale]/(app)`, `i18n:` = `packages/i18n/messages/{es,en}.json` (portal), `guest-i18n:` = `packages/i18n/messages/guest.{es,en}.json`, `public-i18n:` = `packages/i18n/public/{es,en}.json`.
Excluded: node_modules, dist, .next, .turbo, `* 2.*`/`* 3.*`, docs/product, docs/architecture, .specify.
The latest migration is `0040_stay_guest_details.sql` (41 journal entries), so the drop migration is **0041**. Existing migrations are never edited.
Cross-check: `docs/plans/commission-network-implementation.md` §5.1 already has a coarse version of this table. Differences are flagged under "Risky or unclear".

---

## 1. Host copilot (spec 006 US3)

### API
- `apps/api/src/inbox/inbox.controller.ts`: class `CopilotController` (`v1/workspaces/:workspaceId/properties/:propertyId/copilot`, `POST /`, `GET :runId`), lines ~141–170.
- `apps/api/src/inbox/inbox.service.ts`: `createCopilot`, `getCopilot`, `COPILOT_PER_HOUR`.
- `apps/api/src/inbox/inbox.module.ts`: the controller registration. The whole module goes with feature 3.
- `apps/api/src/common/problem.ts:75` and `problem.filter.ts:78`: `copilot_paused`.
- `apps/api/src/tenancy/cross-tenant.ts`: the `copilot_run: copilotRun` entry.
- `apps/api/src/analytics/analytics.service.ts`: the copilot mention or comment.
### Contracts
- `packages/contracts/src/inbox.ts`: `COPILOT_MESSAGE_MAX`, `copilotRequestSchema`, `CopilotRequest`, `CopilotDraft`.
### DB
- Table `copilot_run`: created in 0028; RLS, policies, grants and trigger `copilot_run_matches_property` in 0029.
- `agent_trace.copilot_run_id`: FK, index `agent_trace_copilot_idx`, and CHECK `agent_trace_subject` (one of conversation/copilot), all in 0028. Column grant `GRANT SELECT (copilot_run_id) ON agent_trace` in 0029.
- Schema: `packages/db/src/schema/inbox.ts` (`copilotRun`, `COPILOT_RUN_STATUSES`, `COPILOT_OUTCOMES`, `BOOKING_STATUSES`); `packages/db/src/schema/chat.ts` (`copilotRunId`, the subject check); comment in `packages/db/src/plan-limits.ts`.
- **0041 must:**
  - delete `agent_trace` rows where `copilot_run_id IS NOT NULL`;
  - drop CHECK `agent_trace_subject` and recreate it as `conversation_id IS NOT NULL`, or make `conversation_id` NOT NULL;
  - drop index `agent_trace_copilot_idx`, the FK and column `copilot_run_id` (dropping the column also drops its column grant);
  - drop trigger `copilot_run_matches_property` and its function, then table `copilot_run` (its policies go with it).
### Portal / guide
- `(app)/inbox/copilot/page.tsx`, `portal:components/inbox/copilot-view.tsx`.
- The copilot link inside `portal:components/inbox/inbox-view.tsx`.
- Copilot styles in `portal:app/globals.css`.
- The copilot section in `portal:components/public/home-sections.tsx`.
- `portal:test/shell-nav.test.ts` (copilot path).
### Worker
- `apps/worker/src/jobs/copilot-draft.ts` (whole file); `apps/worker/src/main.ts:66,253–258` (queue and work).
- `apps/worker/src/jobs/retention.ts`: `COPILOT_RUN_DAYS`, the `copilot_run` delete, the `copilotRuns` count, metric `retention.copilot_runs`.
### Packages
- domain:
  - `packages/domain/src/agent/copilot.ts` (whole file: `COPILOT_CAUTIONS`, `cautionFor`, `copilotEmergencyDraft`, `copilotCodeDraft`, `BookingStatus`) and its export in `agent/index.ts`.
  - `agent/contacts.ts`: `removeContactDetails`, `withoutBenefitRecommendations`, `isLinkWord`, `isEmailWord` are copilot-only, except that `evals/agent/src/score.ts` uses `removeContactDetails`.
  - `jobs.ts`: `copilotDraft: "copilot.draft"`, `CopilotDraftJob`.
- integrations:
  - `src/llm/agent/schemas.ts`: `channel?: "guide_chat" | "platform"`, `bookingStatus`.
  - `src/llm/agent/prompts.ts`: rule 12 and the channel line. This changes the system prompt and its cache prefix.
  - `src/llm/agent/fake.ts`: the platform branch.
- emails: the copilot mention in `packages/emails/src/plans/notices.ts`.
### Tests / fixtures
- api:
  - `apps/api/test/integration/inbox.test.ts` (copilot cases), `security-review-006.test.ts` (copilot parts);
  - the `cross-tenant.test.ts` feature 006 block (~697–840, copilot rows);
  - `analytics.test.ts` (copilot exclusion).
- worker: `inbox-worker.test.ts`, `security-review-006.test.ts`, the copilot rows in `retention.test.ts`, the plan-limits test, and the `channel: "platform"` assertions in `explore-pointer.test.ts` and the extras-pointer test.
- db: `packages/db/test/integration/host-inbox-rls.test.ts`.
- domain: `packages/domain/test/agent/contacts.test.ts` (copilot helpers), the copilot tests.
- integrations: `agent.contract.test.ts` (platform case), `agent-fake.test.ts`.
- e2e: `e2e/specs/inbox-us3.spec.ts` (whole file), copilot parts of `plan-us1.spec.ts` and `a11y.spec.ts`.
### i18n
- i18n: namespace `copilot`; `inbox.copilot`; `errors.copilot_paused`.
- public-i18n: `home.copilot`.
### Env / SST / infra / GitHub vars
- None.
### Bundle budget / Lighthouse
- `apps/portal/bundle-budget.json:48` `/es/inbox/copilot`.
### Evals
- `evals/agent/cases/copilot.json` (18 cases).
- `evals/agent/src/run.ts` `runCopilotCase`.
- `evals/agent/src/score.ts`: the copilot and copilotSafety metrics and gates.
- `evals/agent/src/cases.ts`: the `copilot` and `copilotKnowledge` fields.
### CLI
- None.
### Docs
- `docs/glossary.md`, `docs/pilot-readiness.md`.
- `docs/presentation/budget.md`, `docs/presentation/interactive/*`.
- `docs/research/integrations.md`, `docs/research/platform-policies.md`.
- `docs/ux/{design-system,principles-and-ia,screens,ui-ux-audit-2026-11,user-flows}.md`, `docs/ux/wireframes.html`.

---

## 2. Explore (spec 009: Viator, Civitatis, catalog, explore.refresh)

### API
- `apps/api/src/explore/*` (whole directory):
  - `explore-core.module.ts`;
  - `explore-selection.ts` (`ExploreSelection`);
  - `explore.controller.ts`: `WorkspaceExploreController` (`v1/workspaces/:ws/explore` GET and PUT) and `PropertyExploreController` (`.../properties/:pid/explore` GET and PUT);
  - `explore.module.ts`, `explore.service.ts`.
- `apps/api/src/app.module.ts`: `ExploreModule`.
- Guest side:
  - `apps/api/src/guest/explore.service.ts` (`GuestExploreService`).
  - `guest.controller.ts`: `exploreList` (`GET guides/:publicId/explore`) and `experienceRedirect` (`GET guides/:publicId/experiences/:ref/go`).
  - `guest.module.ts`: the `ExploreCoreModule` import.
  - `guest-guide.service.ts` ~201–238: the `explore` visibility through `ExploreSelection`, plus host tips.
  - `opens.service.ts`: kind `"explore"` → `explore_open_daily`.
- `analytics.service.ts`: `exploreOpens`, `explore_open_daily`, `experience_click_daily`, `explore` in the response.
- Demo:
  - `demo/content.ts` `DEMO_EXPERIENCE_REFS` and the explore text;
  - `demo/history.ts` clicks and exploreOpens;
  - `demo/seed.ts` exploreSettings, exploreOpenDaily, experienceClickDaily.
- **SHARED, keep or rename:** `PUBLIC_EXPLORE_CACHE` in guest.controller and `exploreQuerySchema` are reused by the extras guest routes.
### Contracts
- `packages/contracts/src/explore.ts` (whole file except `exploreQuerySchema`, which must move, for example to `guest.ts` or `extras.ts`) and its export in `index.ts`.
- `values.ts`: `EXPLORE_CATEGORY_VALUES`.
- `guest.ts`: `explore: { visible }` and the `guestOpenSchema` kind `"explore"`.
- `analytics.ts`: the explore fields.
### DB
- Tables (0030; RLS, policies and grants in 0031):
  - `experience`, `experience_destination`, `experience_partner_reference`, `experience_refresh`;
  - `experience_click_daily`, `explore_open_daily`, `explore_settings`.
- Triggers and functions (0031): `explore_settings_matches_property`, `explore_open_daily_matches_property`, `experience_click_daily_matches_property`.
- Schema: `packages/db/src/schema/explore.ts` and its export in `schema/index.ts`.
- **0041 must:** drop the 3 triggers and their functions, then the 7 tables (with CASCADE or in FK order; policies and grants go with them). Check that no view or analytics function reads `explore_open_daily` or `experience_click_daily` (none found).
### Portal / guide
- Portal:
  - `(app)/properties/[propertyId]/explore/page.tsx`, `(app)/settings/explore/page.tsx`;
  - `portal:components/explore/{explore-card,property-explore,workspace-explore}.tsx`;
  - `ExploreCard` in `(app)/properties/[propertyId]/page.tsx`;
  - the `explore` section (compass) in `(app)/settings/page.tsx`;
  - the explore section of `components/analytics/analytics-view.tsx`;
  - a comment in `property-facts`;
  - `globals.css`.
- Guide (`apps/guide/src`):
  - `pages/explore-pages.tsx`;
  - `handler.tsx` explore routes (~158–191, 265–269);
  - `api-client.ts` `fetchExplore` and `ExploreResult`;
  - `config.ts` `experienceImageOrigins` (`EXPERIENCE_IMAGE_ORIGINS`) and the partner `img-src` in `headers.ts`;
  - `layout.tsx` explore tab (`exploreHref`, Tab `"explore"`), the explore tile in `pages/guide-pages.tsx` ~358–375;
  - `client/guide.ts` `wireExplore`;
  - `fixtures/guide.ts` `fixtureExplore` and `explore: { visible }`;
  - the Feature 009 block in `styles/guide.css` (~1136).
- Guide `/explore` needs a redirect. The plan says → `/benefits`, which does not exist in 025. See Risky.
### Worker
- `apps/worker/src/jobs/explore-refresh.ts`: `EXPLORE_REFRESH_CRON "*/30 * * * *"`, `EXPLORE_REFERENCES_CRON "0 5 * * 1"`, the handlers, the startup `boss.send`.
- `apps/worker/src/jobs/explore-pointer.ts` (`exploreUrlFor`, `ExploreKnowledgeDeps`).
- `assistant-pipeline.ts`: the `explore` dep and the `exploreUrlFor` call.
- `main.ts`:
  - imports at 70–74;
  - `exploreKnowledge` (`loadCuratedCatalog`, `createExperiencePartner`) at 208–224 and 239, passed to chatReply and assistantTest;
  - `exploreDeps` and the queues and schedules at 271–283.
### Packages
- domain:
  - `src/explore/index.ts` and its export;
  - `agent/knowledge.ts` `exploreUrl` and the "## Explore" section;
  - `jobs.ts` `exploreRefresh` and `exploreReferences`, plus their QUEUE_POLICIES entries (71–72);
  - `security-events.ts` `explore.settings_changed`.
- integrations:
  - `src/experiences/*` (curated, fixtures, port, viator.adapter), `catalog/experiences.json`;
  - `settings.ts`: the `experiences` block and `EXPERIENCES_MODE`, `VIATOR_API_KEY` (line 108, 252), `VIATOR_API_URL`, `CIVITATIS_AFFILIATE_ID`, `EXPLORE_CATALOG_FILE` with their validations;
  - `llm/agent/prompts.ts` rule 13;
  - the exports in `index.ts`.
- ui: the `compass` icon in `packages/ui/src/icons` registry and sections if nothing else uses it, plus the icons test.
### Tests / fixtures
- api:
  - `explore.test.ts`, `explore.perf.test.ts`, `security-review-009.test.ts`;
  - the cross-tenant feature 009 block (~843–940);
  - `analytics.test.ts` and the analytics perf test, `demo-seed.test.ts`;
  - unit `config.test.ts` (`EXPERIENCES_MODE`);
  - fixture `apps/api/test/fixtures/explore-catalog.json`.
- db: `packages/db/test/integration/explore-rls.test.ts`.
- domain: `packages/domain/test/explore/explore.test.ts`.
- integrations: `experiences.contract.test.ts`.
- worker: `explore-refresh.test.ts`, `explore-pointer.test.ts`.
- guide: `explore.test.tsx`; the explore parts of `brand.test` and `headers.test`.
- e2e: `explore-us1/2/3.spec.ts` (whole files); explore parts of `a11y.spec.ts` and `public-pages.spec.ts`.
### i18n
- i18n:
  - namespace `explore`;
  - `settings.sections.explore`, `settings.descriptions.explore`;
  - `analytics.sections.explore`, `analytics.metrics.exploreOpens`, `analytics.metrics.clicks`, `analytics.partners`, `analytics.clicksNote`.
- guest-i18n: namespace `explore`, `tabs.explore`.
### Env / SST / infra / GitHub vars
- Env: `EXPERIENCES_MODE`, `VIATOR_API_KEY`, `VIATOR_API_URL`, `CIVITATIS_AFFILIATE_ID`, `EXPLORE_CATALOG_FILE`, `EXPERIENCE_IMAGE_ORIGINS`.
- Infra:
  - `infra/config.ts:35` `civitatisAffiliateId` and `:46` `experienceImageOrigins`;
  - `infra/guide.ts:33–34`;
  - `infra/services.ts:69–71`;
  - `infra/secrets.ts:26,37` `viatorApiKey`;
  - `infra/runtime-secrets.ts:17,57`.
- SST secret `ViatorApiKey`: run `sst secret remove` per stage.
- GitHub vars: `GUIDESK_CIVITATIS_AFFILIATE_ID`, `GUIDESK_EXPERIENCE_IMAGE_ORIGINS` (`.github/workflows/deploy.yml:67–68`); delete them in the repo settings too.
### Bundle budget / Lighthouse
- `apps/portal/bundle-budget.json:49–50` (`/es/properties/{id}/explore`, `/es/settings/explore`).
- `lighthouserc.guide.json:12` (`/g/demo…/es/explore`).
### Evals
- `evals/agent/cases/conversations.json`: explore-es-tours, explore-en-things-to-do, explore-none-without-page.
- `evals/agent/cases/guides/casa-colibri.json` `exploreUrl`.
- `score.ts` explore metric and gate; `cases.ts` `exploreUrl`.
### CLI
- None.
### Docs
- `README.md`, `docs/README.md`.
- `docs/brand/brand-application-audit.md`, `docs/glossary.md`, `docs/open-questions.md` (OQ-34).
- `docs/operations/aws.md:148`, `docs/partner-outreach.md` (Viator and Civitatis sections), `docs/pilot-readiness.md:87,242`.
- `docs/presentation/*`.
- `docs/research/{competitive-landscape,monetization-partners,platform-policies}.md`.
- `docs/ux/*`.
- Historical specs: `specs/009-tours-affiliate/*` (keep as history, or mark superseded).

---

## 3. Conversation inbox, «Respondo yo» takeover, per-topic autonomy (specs 005/006/007)

KEEP: the unanswered-questions flow, the guest chat in single mode (answers only from the guide), assistant settings tone, instructions and contacts, and push.
### API
- `apps/api/src/inbox/*` (whole directory, with copilot):
  - `InboxController` (`v1/workspaces/:ws/inbox`: `GET /`, `POST suggestions/dismiss`);
  - `ConversationActionsController` (`.../conversations/:cid`: `POST done`, `POST reopen`, `POST drafts/:draftId/reject`, `PUT takeover`, `POST presence`);
  - `InboxService` (inbox, suggestions, dismissSuggestion, markDone, reopen, rejectDraft, takeover, presence).
- `apps/api/src/conversations/*` (whole directory):
  - `ConversationsController`: `GET conversations`, `GET conversations/:id`, `POST drafts/:draftId/send`, `POST replies`;
  - `ConversationsService`: list, detail, sendDraft, reply, assertWarnings, draftSections.
- `app.module.ts`: InboxModule, ConversationsModule.
- `apps/api/src/chat/chat-messages.ts` `toMemberMessage`. Check for other callers before deleting.
- `apps/api/src/guest/guest-chat.service.ts`: the `taken_over` branch and the host-authored message handling.
- `apps/api/src/assistant/assistant.service.ts` and controller:
  - autonomy groups (`DEFAULT_GROUPS`, `GROUP_KEYS` autonomy), the autonomy and quiet-hours validation;
  - per-property overrides: `v1/.../properties/:pid/assistant` GET/PUT. Keep `POST tests` and `GET tests/:testId` on the same controller.
- Problem codes `draft_closed`, `reply_warnings`, `conversation_done` (`problem.ts:66,67,74`; `problem.filter.ts:71,72,77`).
- `cross-tenant.ts` `agent_draft`.
- KEEP `apps/api/src/push/*`.
### Contracts
- `inbox.ts`:
  - drop `INBOX_TABS`, `inboxQuerySchema`, `InboxItem`, `TrustSuggestion`, `InboxPage`, `takeoverSchema`, `dismissSuggestionSchema`;
  - **keep** `pushSubscriptionSchema`, `PushSubscriptionBody`, `PushStatus`. Rename the file to `push.ts`.
- `chat.ts`:
  - `ConversationSummary`, `MemberChatMessage`;
  - `MemberTrace` autonomy fields;
  - `ConversationDetail` (draft, canReply, takenOver, doneAt, replying);
  - `sendDraftSchema`, `chatReplySchema`;
  - `NEEDS_HOST_REASONS` `draft_ready` and `taken_over`.
- `assistant.ts`:
  - `ASSISTANT_LEVELS` (22), `AutonomyByTopic`, `autonomyByTopicSchema`, `LOCKED_CATEGORIES`;
  - `follows.autonomy`, AssistantTestOutcome `"draft"`;
  - `quietHoursSchema` (55–63, 74, 92): see Risky.
### DB
- Tables:
  - `conversation_presence` (0028; function and trigger `conversation_presence_matches` in 0029);
  - `assistant_suggestion_dismissal` (0028; trigger `assistant_suggestion_dismissal_matches_property` in 0029);
  - `agent_draft` (0023; RLS and grants in 0024).
- `conversation` columns:
  - `done_at`, `done_by`, `taken_over_by`, `taken_over_at`;
  - CHECK `conversation_done_consistent` (0028), CHECK `conversation_taken_over_consistent` (0029);
  - `conversation_status_valid` with `'done'` (0028);
  - index `conversation_inbox_idx` (0028);
  - the column grants for them (0029).
- Policy `chat_message_insert`: host and assistant member inserts (0024, widened in 0025). Restrict it to guest/system, or drop the member branch.
- `agent_trace` columns:
  - `sent_by`, `edited` (0023) and `GRANT UPDATE (sent_by, edited)` (0024);
  - `autonomy` (NOT NULL, `draft|auto|full_auto`, 0023);
  - `autonomy_source` (0026; grants 0027).
- `assistant_settings.autonomy` jsonb (0026), the `own_groups` CHECK listing `'autonomy'` (0026), the UPDATE grant on it (0027). Quiet-hours columns too, if decided (Risky).
- Enum and check values:
  - `NEEDS_HOST_REASON_VALUES` `draft_ready`, `taken_over` (`schema/chat.ts:47,53`). Keep `check_failed`? It only comes from the draft branch of `decideAfterAnswer`, so it dies with autonomy.
  - `TRACE_DECISIONS` `drafted` (`chat.ts:67`); inbox `drafted` (`inbox.ts:27`); `DRAFT_STATUSES`; `ASSISTANT_TEST_OUTCOMES` `draft` (`assistant.ts:33`).
- Schema files: `packages/db/src/schema/{chat,inbox,assistant}.ts`, `packages/db/src/assistant-settings.ts`.
- **KEEP** SQL function `app_can_handle_conversations` (0024). The service catalog RLS (0033) and the assistant tests (0027) use it.
- **0041 must:**
  - drop table `conversation_presence` (+ trigger and function), table `assistant_suggestion_dismissal` (+ trigger), table `agent_draft`;
  - backfill `conversation.status 'done'` → `'closed'` (or the live equivalent), then recreate `conversation_status_valid` without `'done'`;
  - drop CHECKs `conversation_done_consistent` and `conversation_taken_over_consistent`, index `conversation_inbox_idx`, and columns `done_at`, `done_by`, `taken_over_by`, `taken_over_at`;
  - delete or convert `chat_message` rows authored by a host member, if the decision is to drop host bubbles;
  - recreate policy `chat_message_insert` without the member branch;
  - drop `agent_trace.autonomy`, `autonomy_source`, `sent_by`, `edited`;
  - map `needs_host_reason` `draft_ready`/`taken_over` and `decision 'drafted'` (for example to `not_confident`/`escalated`) before recreating their CHECKs;
  - remove the `autonomy` key from `assistant_settings` and drop column `autonomy`;
  - recreate the `own_groups` CHECK without `'autonomy'`;
  - recreate `assistant_test.outcome`'s CHECK without `'draft'` after mapping rows.
### Portal / guide
- Portal:
  - `(app)/inbox/page.tsx`, `portal:components/inbox/inbox-view.tsx` (uses `AlertsCard`, KEPT, which moves to settings/account);
  - `(app)/properties/[propertyId]/conversations/page.tsx`, `.../conversations/[conversationId]/page.tsx`;
  - `portal:components/conversations/{conversation-list,conversation-view}.tsx` (`conversation-view` imports `GuestForm` from calendar, which is kept);
  - `(app)/properties/[propertyId]/assistant/page.tsx` (per-property overrides);
  - `portal:components/assistant/assistant-settings-form.tsx` (autonomy and quiet sections);
  - `portal:components/assistant/assistant-card.tsx` (40–54: `summary.automatic`, quiet line; links to the per-property page);
  - `portal:lib/assistant.ts` (TOPICS, LEVELS, LOCKED);
  - `portal:components/shell/destinations.ts` (the inbox entry and the conversations regex);
  - the inbox icon and badge in `(app)/layout.tsx`;
  - `globals.css`.
- Inbound links to fix:
  - `components/properties/property-facts.tsx:214`;
  - `components/calendar/stay-view.tsx:221`;
  - `components/analytics/unanswered-list.tsx:62`, which the kept unanswered flow needs re-pointed;
  - `assistant-test-panel.tsx`, which uses the `conversations.reasons` i18n.
- Redirect `/inbox` → plan says `/home`, which does not exist in 025 (Risky). Redirect the conversation routes to the property page.
- Guide: the host-message bubble and "respondo" text in the chat UI (guest-i18n).
### Worker
- `assistant-pipeline.ts`: `levelFor`, `takenOver` and `silent`, the `drafted` outcome and `draft`, `traceSettings.autonomy`.
- `chat-reply.ts`:
  - the agentDraft insert and supersede (~247–252), `takenOver`, `previousWasClarify`;
  - `notifyNeedsHost` links to `/conversations` (~386, 425).
- `notification-push.ts` URLs to `/inbox` and `/conversations` (~36, 52, 91).
- `quiet-digest.ts` link (~125), and the whole job if quiet hours go (Risky).
- `retention.ts`: presence delete, `PRESENCE_GRACE_MS`.
- `assistant-test.ts`: the draft outcome.
### Packages
- domain:
  - `agent/policy.ts`: `decideAfterAnswer` levels and draft branches (113–117), `NEEDS_HOST_REASONS` `draft_ready`/`check_failed`?/`taken_over` (33–40), `Autonomy`;
  - `agent/settings.ts`: `AUTONOMY_TOPICS`, `AUTONOMY_LEVELS`, `AutonomyMap`, `uniformAutonomy`, `normalizeAutonomy`, `levelFor`, `isAutonomyLevel`, `isAutonomyTopic`, `SETTINGS_GROUPS` `"autonomy"`, the autonomy part of `resolveAssistantSettings`;
  - `agent/checks.ts` `memberReplyWarnings`;
  - `agent/replies.ts`: the taken_over/«respondo» text;
  - `analytics/index.ts` `taken_over`;
  - `security-events.ts`: `assistant.autonomy_changed` (78), `conversation.replied` (79), `conversation.taken_over`, `handed_back`, `draft_rejected`, `marked_done`, `reopened` (83–87).
- emails: the `taken_over` reason text in `packages/emails/src/chat/{notices,push}.ts`.
- ui: `packages/ui/src/icons/reasons.ts` and the registry `taken_over` entry, plus the icons test.
### Tests / fixtures
- api:
  - `inbox.test.ts`, `inbox.perf.test.ts`, `conversations.test.ts`;
  - `security-review-006.test.ts`, the `taken_over` parts of `security-review-005.test.ts`;
  - `assistant-settings.test.ts` and its perf test (autonomy, overrides);
  - the cross-tenant feature 005 block (~597–695) and feature 006 block.
- worker:
  - `inbox-worker.test.ts`, `chat-reply.test.ts` and its perf test;
  - `test/chat-helpers.ts` (autonomy option, agentDraft);
  - `agent-settings.test.ts`, `assistant-test.test.ts`, `security-review-005/006/007`.
- db: `host-inbox-rls.test.ts`; the draft and member-insert parts of `guide-chat-rls.test.ts`; the autonomy parts of `agent-settings-rls.test.ts`.
- domain: policy, settings, checks, analytics tests.
- e2e:
  - `inbox-us1,2,4,5,6.spec.ts` (whole);
  - `chat-us1` (setAutonomy), `chat-us2`, `chat-us3`, `chat-us4`, `chat-us6` (conversations page, autonomy);
  - `settings-us1`, `settings-us2`, `settings-us6`, and `settings-us5:21` (GET `/conversations` API);
  - `analytics-us1`, `analytics-us3` (open conversation link);
  - `brand-shell` ("Bandeja"), `desktop-layout` (`/es/inbox`), `plan-us1`, `extras-us3` (`/es/inbox`), `a11y`.
- e2e helpers: `e2e/helpers/guest.ts` `setAutonomy`, `allTopics`, `Level`.
### i18n
- i18n:
  - namespaces `conversations`, `inbox`, `conversationGuest`;
  - `workspace.nav.inbox`, `assistant.autonomy`, `assistant.summary.automatic` (and `summary.quiet`, quiet keys, if decided);
  - `analytics.reasons.taken_over`, `analytics.reasons.draft_ready`, `analytics.openConversation`;
  - `stayView.conversations`, `stayView.openConversation`;
  - `errors.draft_closed`, `errors.reply_warnings`, `errors.conversation_done`;
  - KEEP `alerts`.
- guest-i18n: the «respondo» and host strings.
### Env / SST / infra / GitHub vars
- None. VAPID stays.
### Bundle budget / Lighthouse
- `bundle-budget.json:43,44,46,47` (`/conversations`, `/conversations/{id}`, `/properties/{id}/assistant`, `/es/inbox`). `/es/settings/assistant` (45) stays.
### Evals
- `evals/agent/cases/conversations.json`: 11 cases at level `full_auto`, plus the default `auto`.
- `run.ts`: `settings.level ?? "auto"`, `decideAfterAnswer(answer, level, …)`.
- Re-baseline the score gates.
### CLI
- None.
### Docs
- `docs/glossary.md`, `docs/pilot-readiness.md`, `docs/ux/*`, `docs/presentation/*`.

---

## 4. Extras checkout, guest payments, payouts, refunds, disputes, 10/7/5 % fee (spec 013)

KEEP: the extras catalog and requests without payment (prices stay as display: `extra.price`, `service_request.price`).
**Minimal kept part (decision):**
- Keep `packages/integrations/src/payments/{port,factory,simulated.adapter}.ts`, `packages/integrations/test/payments/simulated.test.ts` and the 3 exports in `packages/integrations/src/index.ts:42–44`.
- Trim `PaymentPort` in 025 to what plan billing needs: `provider`, `createCheckout`, `verifyEvent`. Drop `createOnboarding`/`OnboardingInput` and `refund`/`RefundInput`/`RefundResult`, plus the payout and dispute variants of `PaymentEvent`.
- Everything in `apps/api/src/payments/*` goes. 034 re-adds a billing module.
- If knip (Phase 0) flags the unused exports, add a dated ignore entry pointing to 034.
### API
- `apps/api/src/payments/*` (whole directory):
  - `payment-adapter.ts` (`PAYMENT_ADAPTER`, `PAYMENTS_MODE`, `paymentsMode`, `paymentAdapterFor`);
  - `payments.controller.ts`: `PaymentsController` (`GET payouts`, `POST payouts/onboarding`, `POST payment-orders/:orderId/refunds`), `PaymentEventsController` (`POST v1/payments/events/:provider`), `SimulatedProviderController` (`GET v1/simulated-provider/checkout|onboarding`);
  - `payments.service.ts`, `payments.module.ts`.
- `app.module.ts:27,71`.
- Guest:
  - `guest.controller.ts` `extrasCheckout` (`POST extras/requests/:requestId/checkout`);
  - `guest/extras.service.ts`: the `PaymentsService` injection (18, 119), `withPayment`, `checkout` (142), the `guestPayments` calls (125, 213), the `payment` field of `guestRequest`;
  - `guest.module.ts:17,21` PaymentsModule.
- Extras:
  - `extras/service-requests.service.ts`: `PaymentsService` (22, 65), `memberPayments` (123, 252), `assertCancellable` (206), the `payment` field (146, 173);
  - `extras/extras.module.ts:2,11` PaymentsModule.
- `calendar/calendar.service.ts` `totalsOf` (273–303): the `paid` total and the `payment` input.
- `config.ts` `PAYMENTS_MODE` and its refines.
- Problem codes `not_payable`, `already_paid`, `invalid_event`, `not_refundable`, `amount_too_large`, `refund_first`, `payments_off`, `expired` (`problem.ts:86–93`; `problem.filter.ts:87–94`). `expired` is thrown only by `payments.controller.ts:154`; invitation expiry uses a status, not the code.
- `cross-tenant.ts` `payment_order`.
### Contracts
- `packages/contracts/src/payments.ts` (whole file) and its export in index.
- `extras.ts`: imports `GuestPayment` and `RequestPayment`; `payment` fields on `GuestServiceRequest` and `MemberServiceRequest`.
- `calendar.ts:70–71` `StayTotal.paid`.
### DB
- Tables (all in 0036, with policies `*_system` and `*_read` and `GRANT SELECT ON payout_account, payment_order, payment_refund`): `payout_account`, `payment_order`, `payment_refund`, `payment_event`.
- Column `workspace.platform_fee_bps` + CHECK `workspace_platform_fee_bps_range` (0036).
- Schema: `packages/db/src/schema/payments.ts`; `tenancy.ts` `platformFeeBps`.
- **0041 must:**
  - drop tables `payment_refund`, `payment_order`, `payment_event`, `payout_account` (FK order; policies and grants go with them);
  - drop CHECK `workspace_platform_fee_bps_range` and column `workspace.platform_fee_bps`.
### Portal / guide
- Portal:
  - `(app)/settings/payouts/page.tsx`;
  - `portal:components/payments/{payouts-view,refund-panel,request-payment}.tsx`;
  - `portal:lib/payments.ts` (formatMoney and parseAmount; only the payments components use them);
  - `RequestPayment` in `components/extras/requests-screen.tsx`;
  - `paymentState` and the paid total in `components/calendar/stay-view.tsx`;
  - the `payouts` (coin) section in `(app)/settings/page.tsx`;
  - the fee row in `portal:lib/public/plans.ts` (`PLAN_PLATFORM_FEE_BPS`), and `home.plans.fee`/`feesNote` in the public pages.
- Guide: payment keys in `apps/guide/src/pages/extras-pages.tsx` (~58–71, 345; `extras.status.confirmed_payable`), the payment flow in `client/guide.ts` (~379–513, 539).
### Worker
- `apps/worker/src/jobs/payment-notify.ts`; `main.ts:80,310–316`.
### Packages
- domain:
  - `src/payments/index.ts` (whole: `PLAN_PLATFORM_FEE_BPS`, `MAX_PLATFORM_FEE_BPS`, `platformFeeBps`, `PAYABLE_CURRENCIES`, `toMinor`, `splitAmounts`, `ORDER_STATUSES`, `CHECKOUT_TTL_MS`, `isRefundable`, …) and its export;
  - `permissions.ts` capability `payments.refund`;
  - `security-events.ts` `payment.refunded`, `payment.disputed`, `payment.event_refused`, `payouts.onboarding_started`, `payouts.status_changed` (101–105), and `feeBps` in the `workspace.plan_changed` metadata;
  - `jobs.ts` `paymentNotify` (41).
- emails: `packages/emails/src/payments/notices.ts` (`renderPaymentPaid`, `renderPaymentDisputed`) and its export.
- integrations: trim as above.
### Tests / fixtures
- api:
  - `payments-checkout.test.ts`, `payments-refunds.test.ts`, `payments.perf.test.ts`;
  - helper `payments-helpers.ts`;
  - `security-review-013.test.ts`;
  - the cross-tenant feature 013 block (~1153–1195);
  - the paid assertions in the calendar and stays tests.
- worker: `payment-notify.test.ts`.
- domain: `payments.test.ts`.
- integrations: `payments/simulated.test.ts`: keep, trim.
- portal: `test/public-helpers.test.ts:88–115`.
- db: `plan-cli.test.ts:87,102,136,140–153`.
- emails: the payments render tests.
- e2e: `payments-us1.spec.ts`, `payments-us3.spec.ts` (whole); `public-pages.spec.ts:52–53` (10/7/5).
### i18n
- i18n:
  - namespace `payments`;
  - `settings.sections.payouts`, `settings.descriptions.payouts`;
  - `requests.payment`, `stayView.paymentState` (and the paid total label);
  - `errors.not_refundable`, `errors.amount_too_large`, `errors.refund_first` (and the other payment codes, if present).
- guest-i18n: `extras.payment`, `extras.status.confirmed_payable` (251), the payment error codes.
- public-i18n: `home.plans.fee`, `home.plans.feesNote`.
### Env / SST / infra / GitHub vars
- `PAYMENTS_MODE` (API config; `infra/services.ts:119` `"off"`).
- Tilopay mentions in comments: `infra/config.ts:14`, `infra/network.ts:3`. Keep, since 034 billing uses Tilopay.
- No SST secret exists for Tilopay yet.
### Bundle budget / Lighthouse
- `bundle-budget.json:56` `/es/settings/payouts`.
### Evals
- None.
### CLI
- `packages/db/src/plans/admin.ts`: `feeBps`, `parseFeePercent`, `platform_fee_bps` in the SELECT and UPDATE.
- `packages/db/src/cli/plan.ts`: `--fee-percent` (usage line 34, handling ~58).
### Docs
- `docs/pilot-readiness.md`, `docs/presentation/*` (10/7/5 fees), `docs/glossary.md`, `docs/ux/*`.
- `docs/open-questions.md` OQ-01 and OQ-37 (Tilopay): reword them for billing.

---

## 5. PMS integrations (Beds24, Hostex, PMS_* flags). iCal stays.

### API
- `apps/api/src/pms/*` (whole directory): `PmsController` (`v1/workspaces/:ws/pms-connections`: `GET`, `POST`, `GET :id/listings`, `POST :id/imports`, `POST :id/refresh`, `DELETE :id`), `PmsService`, `PmsModule`.
- `app.module.ts`: PmsModule.
- `integrations.module.ts` `PMS_ADAPTERS`.
- `imports/import-runs.service.ts`: the pms provider join, the pms item retry, `JOB_QUEUES.pmsImport`.
- `properties.service.ts`:
  - startOptions (flags `pmsBeds24`, `pmsHostex`, `pmsProviders`);
  - restricted values from PMS (~905–928);
  - `property-mapper` `pmsStatus`.
- `stays.service.ts`: the `pms_connection` outdated check.
- `listing-content`: the pms source.
- `cross-tenant.ts` `pms_connection`.
- Problem codes `invalid_credential`, `provider_unavailable` (`problem.ts:33,35`; `problem.filter.ts:42,44`; thrown only by `pms.service.ts`).
- `jobs/job-queue.service.ts` `JobQueue.call` (request and reply). Only `pms.service.ts:276,419` call it, so it becomes dead code.
### Contracts
- `packages/contracts/src/pms.ts` (whole file) and its export.
- `values.ts`: `PMS_PROVIDER_VALUES`, `START_OPTION_VALUES` `"pms"`.
- `properties.ts`: `pmsProviderSchema`, `sourceProvider`, `pmsStatus`, `pmsProviders`, restricted value source `"pms"`.
- `imports.ts`: provider.
- **KEEP** `me.ts` `PMS_VALUES` (onboarding survey answer).
### DB
- Table `pms_connection` (0016; policy `pms_connection_manage` and grants in 0017; vault ciphertext column `credential_ciphertext`).
- `property` columns:
  - `source_provider`, `pms_connection_id`, `external_id`, `pms_status` (0016);
  - index `property_pms_connection_idx`, unique `property_external_uq`;
  - CHECKs `property_source_provider_valid`, `property_pms_status_valid`.
- `import_run.pms_connection_id`; `stay.pms_connection_id` + unique `stay_pms_uid_uq`.
- `'pms'` values in the CHECKs of:
  - `property.source`, `listing_content.source`;
  - `stay.source`, `stay.guest_details_source` (0040);
  - `import_run.kind`;
  - `restricted_value.source`, `guide_item.source` (0018).
- `packages/db/src/schema/pms.ts`; `enums.ts:7` `PMS_PROVIDERS`; the matching fields in `properties.ts`, `imports.ts`, `stays.ts`, `guides.ts`.
- The stay triggers in 0017 and 0040 mention PMS stays. Check their function bodies before dropping columns.
- **0041 must:**
  - convert rows with source `'pms'`: property → `'blank'` or the closest, stay → `'manual'`, import_run → delete, and so on;
  - drop and recreate each listed CHECK without `'pms'`;
  - drop `stay_pms_uid_uq` and `stay.pms_connection_id`, then `import_run.pms_connection_id`;
  - on `property`: drop `property_external_uq`, `property_pms_connection_idx`, the two CHECKs, and columns `pms_status`, `external_id`, `pms_connection_id`, `source_provider`;
  - drop table `pms_connection` and delete its vault rows;
  - redefine any trigger function that reads the dropped columns.
### Portal / guide
- Pages and components:
  - `(app)/properties/new/pms/page.tsx`, `(app)/settings/integrations/page.tsx`;
  - `portal:components/integrations-settings.tsx`;
  - `portal:components/properties/{pms-connect,pms-flow,pms-listing-select}.tsx`.
- PMS references in kept files:
  - `start-options.tsx`, `start-option-icons.tsx`;
  - `import-run.tsx` (`reconnect_pms`, `not_found_in_pms`);
  - `property-facts.tsx` and `property-list.tsx` (`notFoundInPms`);
  - `setup-steps.tsx` (`source === "pms"`);
  - `restricted-values.tsx`, `listing-content.tsx` (`source.pms`);
  - `lib/guide/labels.ts`.
- The `integrations` section in `(app)/settings/page.tsx`.
- Redirect `/properties/new/pms` → `/properties/new`. `/settings/integrations` → `/settings`.
### Worker
- `apps/worker/src/jobs/{pms-calls,pms-import,pms-refresh,pms-common}.ts`:
  - `PMS_SCHEDULE_QUEUE "pms.refresh.schedule"`, `PMS_SCHEDULE_CRON "*/15 * * * *"`;
  - `main.ts:26–36, 359–392`.
- **SHARED:**
  - `recordEvent` in `pms-common.ts` is used by `csv.ts` and `purge-properties.ts`. Move it, for example to `jobs/events.ts`.
  - `pms-common` imports `reconcileDuplicates` from `calendar-refresh` (stays).
- `services.ts` `pms` adapters.
### Packages
- domain:
  - `start-options.ts` (`SUPPORTED_PMS`, pms ordering);
  - `stays.ts` (`planPmsStays`, `PmsReservationInput`, `PmsStay`, the PMS branch of `markDuplicates`);
  - `jobs.ts` `pmsImport`, `pmsRefresh`, `pmsListings`, `pmsRevoke` (9–12) and their policies (61–62);
  - `core-facts` `PROPERTY_SOURCES` `'pms'`;
  - `security-events.ts` `integration.connected`, `integration.disconnected` (39–40), PMS only? Verify that no iCal use exists.
  - KEEP `onboarding.ts` `PMS_OPTIONS` (survey).
- integrations:
  - `src/pms/*` (amenities, beds24/*, hostex/*, factory, fixtures, port);
  - `packages/integrations/fixtures/beds24/*`, `fixtures/hostex/*`;
  - `settings.ts` `PMS_MODE`, `PMS_BEDS24`, `PMS_HOSTEX` and the `pms` and flags fields.
- emails: `properties/notices.ts` `renderPmsReconnect`, reasons `reconnect_pms` and `provider_error`. `renderImportFinished` is shared with CSV and stays.
- vault: the test uses `pms_connection` as a sample location (`packages/vault/test/vault.test.ts:92,246`). Switch it to another table name; the vault code itself is generic.
### Tests / fixtures
- api:
  - `pms-connections.test.ts`;
  - cross-tenant feature 002 PMS rows (lines 22, 192, 226–228);
  - `test/property-helpers.ts` `insertPmsConnection`;
  - PMS parts of `property-lifecycle`, `security-review-002`, `refresh-now`, `stays.test`, `csv-import`, `listing-content`, `guide-documents`;
  - unit tests `config`, `job-queue` (`call`), `problem.filter`.
- db: PMS parts of `property-onboarding-rls.test.ts`.
- domain: start-options, stays, core-facts tests. Onboarding stays.
- integrations: `pms/beds24.contract`, `hostex.contract`, `latency.perf`.
- worker: `pms-jobs.test.ts`, `pms-import.perf.test.ts`, the pms import part of `security-review-002`; span test.
- emails: `properties.test` (reconnect).
- i18n: `catalogs.test.ts` expects `invalid_credential`.
- e2e: `properties-us4-pms.spec.ts` (whole). `us1-signup` survey stays.
### i18n
- i18n:
  - `properties.options.pms`, `properties.providers`, `properties.pms`;
  - `properties.list.notFoundInPms`, `properties.detail.notFoundInPms`, `properties.source.pms`;
  - `stayView.sources.pms`;
  - `settings.integrations`, `settings.sections.integrations`;
  - `errors.invalid_credential`, `errors.provider_unavailable`;
  - the import-run `reconnect_pms` and `not_found_in_pms` strings.
### Env / SST / infra / GitHub vars
- `.env.example:74–75` `PMS_MODE`, `:85–86` `PMS_BEDS24` and `PMS_HOSTEX`.
- Infra: `infra/config.ts:49–54` (flags; comment at :14); `infra/services.ts:54,65` `PMS_MODE "live"`; `infra/network.ts:3` comment.
- GitHub vars: `GUIDESK_PMS_BEDS24`, `GUIDESK_PMS_HOSTEX` (`deploy.yml:69–70`).
### Bundle budget / Lighthouse
- `bundle-budget.json:26` (`/es/properties/new/pms`) and `:30` (`/es/settings/integrations`).
### Evals
- None.
### CLI
- None.
### Docs
- `docs/research/integrations.md`, `docs/pilot-readiness.md` (OQ-26), `docs/open-questions.md`, `docs/ux/*`, `docs/presentation/*`, `docs/glossary.md`.

---

## 6. Property duplicate

NOT this feature: `stay.duplicate_of_id`, `markDuplicates` and `reconcileDuplicates` (stay dedup), `duplicate_feed`, CSV duplicate rows, the extras "duplicate" error.
### API
- `properties.controller.ts` `GET :propertyId/duplicate-draft` (`duplicateDraft`).
- `properties.service.ts`:
  - the duplicate branch of `create` (~350–415);
  - `copyGuide` (~541+); check whether a shared-block path also uses it;
  - `duplicateDraft` (~938);
  - the `duplicatedFromId` and cover copy;
  - the `JOB_QUEUES.mediaCopy` send (694–695).
- The `properties.module.ts` comment.
### Contracts
- `properties.ts`: source enum `"duplicate"`, `duplicateOf`, `duplicateDraftQuerySchema`, `duplicateDraftSchema`, `DuplicateDraft`.
- `values.ts`: the `"duplicate"` start option and source.
### DB
- `property.duplicated_from_id` + FK (0016).
- `'duplicate'` in the `property.source` and `listing_content.source` CHECKs.
- `restricted_value.source` and `guide_item.source` `'copy'`: shared with shared-block copy and `guide_item.copied_from_block` (0020). KEEP.
- **0041 must:** map `property.source 'duplicate'` → `'blank'` (and the same for listing_content), recreate both CHECKs without `'duplicate'`, and drop the FK and column `duplicated_from_id`.
### Portal / guide
- `(app)/properties/new/duplicate/page.tsx`, `portal:components/properties/duplicate-property.tsx`.
- `property-facts.tsx:347–349` (duplicate action); `start-options.tsx`, `start-option-icons.tsx`.
- Redirect `/properties/new/duplicate` → `/properties/new`.
### Worker
- `apps/worker/src/jobs/media-copy.ts` (only duplicate uses it); `main.ts:62,197–201`.
- The comment at `infra/services.ts` ~195.
### Packages
- domain: `start-options` duplicate; `core-facts` `'duplicate'`; `jobs.ts` `mediaCopy: "media.copy"` (23) and `MediaCopyJob`.
### Tests / fixtures
- api:
  - `property-lifecycle.test.ts` (duplicate parts, ~4–290, 537–546, 563–650);
  - `cross-tenant.test.ts:213`, `security-review-002.test.ts:123`;
  - the source in `property-helpers.ts`.
- worker: `media-copy.test.ts`.
- domain: start-options, core-facts.
- e2e: the duplicate part of `properties-us6-lifecycle.spec.ts`; `a11y.spec.ts` "duplicate".
### i18n
- i18n: `properties.duplicate`, `properties.options.duplicate`, `properties.detail.duplicate`, `properties.source.duplicate`.
### Env / SST / infra / GitHub vars
- None.
### Bundle budget / Lighthouse
- `bundle-budget.json:28` (`/es/properties/new/duplicate`).
### Evals
- None.
### CLI
- None.
### Docs
- `docs/ux/*`, `docs/glossary.md`.

---

## 7. /shared-content page and its menu entry

KEEP: the data model (`shared_block`, `guide_shared_link`, `guide_item.copied_from_block`), `apps/worker/src/jobs/shared-block-publish.ts`, `portal:components/guide/shared-blocks-panel.tsx` (it uses `/properties/{id}/guide/shared-blocks`, a different API).
### API
- None removed.
- `apps/api/src/shared-blocks/*` (`v1/workspaces/:ws/shared-blocks`, 12 routes) loses its only UI caller. Keep it for 032 (H6 per-block sharing). See Risky (knip, dead endpoints).
### Contracts
- None.
### DB
- None. 0041 drops nothing here.
### Portal / guide
- `(app)/shared-content/page.tsx`, `(app)/shared-content/[blockId]/page.tsx`.
- `portal:components/shared-content/{shared-content,block-editor}.tsx`.
- `portal:components/shell/destinations.ts:28` (the `shared` entry) and `:51` (the `/shared-content` mapping).
- Redirect `/shared-content` and `/shared-content/*` → `/properties`. Nothing redirects today: `portal:proxy.ts` handles only CSP and i18n, and `portal:next.config.ts` has only headers and the `/api` rewrite. Add `redirects()` to next.config, or keep a stub page that calls `redirect()`.
### Worker
- None.
### Packages
- None.
### Tests / fixtures
- `portal:test/shell-nav.test.ts` (the shared entry).
- e2e:
  - `guide-us7-shared.spec.ts` navigates to "Contenido compartido". Rewrite it to publish through the section editor panel, or drop the page steps.
  - nav names in `brand-shell.spec.ts`;
  - the shared-content URL in `a11y.spec.ts`.
### i18n
- i18n: namespace `sharedContent` (only the two removed components use it), `workspace.nav.shared`.
### Env / SST / infra / GitHub vars
- None.
### Bundle budget / Lighthouse
- `bundle-budget.json:39–40` (`/es/shared-content`, `/es/shared-content/{id}`).
- `lighthouserc.json:17` (`/es/shared-content`).
### Evals
- None.
### CLI
- None.
### Docs
- `docs/ux/*`, `docs/glossary.md` (if they mention the page).

---

## 8. Agent role (note only; the label becomes «Invitado» later)

- `packages/domain/src/permissions.ts`: `conversations.handle: ["owner","admin","agent"]`, `INVITABLE_ROLES ["admin","agent"]`.
- Callers of `conversations.handle`: analytics, assistant tests, extras requests, payments payouts GET (removed in 4), conversations and inbox (removed in 3). After 025 it gates only analytics, assistant tests and extras requests. Consider renaming it in a later spec.
- SQL `app_can_handle_conversations()` (0024): `role IN ('owner','admin','agent')`. 0027 and 0033 use it.
- i18n: `workspace.roles.agent` and the team and invitations strings.
- The `integrations.manage` capability is already unused. It becomes obviously dead with PMS; drop it in 025.
- The `payments.refund` capability goes with feature 4.

---

## Shared / keep

- Push:
  - `apps/api/src/push/*`, table `push_subscription`;
  - `portal:lib/push.ts`, `portal:components/notifications/alerts-card.tsx` (move it to settings/account);
  - `apps/worker/src/jobs/notification-push.ts` and `notify.ts` (re-point the URLs);
  - `NotificationPushJob` kinds `needs_host`, `quiet_summary`, `test`, `service_request`;
  - VAPID secrets, the `web-push` dep;
  - contracts `pushSubscriptionSchema`, `PushSubscriptionBody`, `PushStatus` (move them out of `inbox.ts`).
- Guest chat and the unanswered flow:
  - tables `conversation`, `chat_message`, `agent_trace`, `chat_usage_daily`;
  - `AnalyticsService.unanswered` (reason `not_confident`/`UNANSWERED_REASON`);
  - `components/analytics/unanswered-list.tsx` (re-point its link).
- SQL `app_can_handle_conversations`; capability `conversations.handle`.
- Workspace assistant settings: tone, instructions, contacts, languages; `assistant-test` routes and panel; `settings/assistant` page.
- `exploreQuerySchema` and `PUBLIC_EXPLORE_CACHE`: move or rename them for the extras guest routes.
- `recordEvent` (from pms-common, used by csv and purge-properties): move it.
- iCal and stays: `reconcileDuplicates`, `markDuplicates` (non-PMS branch), `stay.duplicate_of_id`.
- CSV: `renderImportFinished`, `import_run`, `import_item`.
- Onboarding PMS survey: `me.ts` `PMS_VALUES`, `onboarding.ts` `PMS_OPTIONS`, `us1-signup` e2e.
- `GuestForm` (calendar), `suggestionKeys` (chat intro), the extras catalog and requests, `workspace.billing`, the `plans` CLI (minus `--fee-percent`).
- Payments port, trimmed (see feature 4).
- Shared-block data model, API, publish job and the guide editor panel.
- `guide_item.source 'copy'` and `restricted_value.source 'copy'`.

## Dependencies that become unused

- External npm: **none**.
  - `web-push`, `nodemailer`, `@opentelemetry/api` are still used.
  - The PMS, Viator and payments adapters use only `fetch`, `node:crypto` and `node:fs`.
- Internal:
  - `JobQueue.call` (`apps/api/src/jobs/job-queue.service.ts`) and its unit test;
  - `toMemberMessage` (`apps/api/src/chat/chat-messages.ts`), if no kept caller remains;
  - `removeContactDetails` and its siblings in `domain/agent/contacts.ts` (only evals would still use one);
  - `portal:lib/payments.ts`;
  - the `compass` and `coin` icons, if no other use;
  - `integrations.manage` capability;
  - the `services.pms` wiring in worker `services.ts`;
  - `fixtures/beds24`, `fixtures/hostex`;
  - `catalog/experiences.json`;
  - `apps/api/test/fixtures/explore-catalog.json`.

## Risky or unclear

1. **pg-boss state persists.** Run `unschedule` and `deleteQueue` once, at worker start or in a one-off script, for:
   - schedules `explore.refresh`, `explore.references`, `pms.refresh.schedule`;
   - queues `copilot.draft`, `payment.notify`, `pms.import`, `pms.refresh`, `pms.listings`, `pms.revoke`, `media.copy`.
   Otherwise the crons keep firing into queues that have no worker.
2. **Enum data before the CHECKs change.** 0041 must backfill: `'pms'` (6 CHECKs), `'duplicate'`, `conversation.status 'done'`, `needs_host_reason` `draft_ready`/`taken_over`/`check_failed`, decision `drafted`, `assistant_test.outcome 'draft'`. Also: `agent_trace.autonomy` is NOT NULL, and `agent_trace_subject` must be rebuilt.
3. **Dead links in live notifications.**
   - Worker: `chat-reply.ts` ~386/425, `notification-push.ts` ~36/52/91, `quiet-digest.ts` ~125.
   - Portal: `unanswered-list.tsx:62`, `stay-view.tsx:221`, `property-facts.tsx:214`.
   - The implementation plan wants an "interim detail view" for unanswered items. That is a new screen, not a removal; decide its shape.
4. **Redirect targets that do not exist yet in 025:** plan `/inbox` → `/home` (H2 is built in 032), guide `/explore` → `/benefits` (028). Interim targets: `/properties` and the guide home. Every redirect needs an end date (plan §025). bundle-budget requires HTTP 200, so redirected routes must leave `bundle-budget.json` and the Lighthouse configs.
5. **Quiet hours.** The UI plan §6 removes quiet hours with autonomy ("H14 keeps tone, instructions, contacts and languages"), and the implementation plan §5.1 lists `quiet-digest.ts` under the inbox. The brief says only that per-topic autonomy goes. If quiet hours go, also remove:
   - `quietHoursSchema`, the assistant_settings quiet columns or keys;
   - `quiet-digest.ts`, `chatQuietDigest` and its `QUIET_DIGEST_CRON` schedule;
   - the `quiet_summary` push kind, the quiet i18n, the `assistant-card` quiet line.
   Needs a decision.
6. **Per-property assistant overrides.** The plan deletes `/properties/{id}/assistant` (overrides of tone, quiet hours and contacts). The brief keeps tone, instructions and contacts, at workspace level presumably. Removing the page while keeping the override API and data leaves dead code; dropping the overrides needs migration work on `assistant_settings` property rows. Decide.
7. **Agent role timing conflict.** The implementation plan (§5.1 "n1 items") puts the «Invitado» label rename in 025. The brief says later. The role value stays either way.
8. **Payments kept part vs "no unused code".** Plan §2.2 and knip (Phase 0) will flag the kept port, factory and simulated adapter, since there is no consumer until 034. Options: a dated knip ignore, or delete now and restore from git in 034. I chose the trimmed port plus an ignore.
9. **Shared-blocks workspace API** (12 routes) has no UI after 025. Keep it for 032, but it looks like dead code to knip and route audits. The cross-tenant and RLS tests keep covering it.
10. **Guest chat host bubbles.** With takeover and member replies gone, host-authored `chat_message` rows and the guide's host-bubble UI are dead. Decide: keep them read-only for history, or migrate.
11. **Agent prompt and evals.** Removing prompt rules 12 and 13 and the channel line changes the cached system prompt. The `evals/agent` gates (copilot, explore, full_auto cases) must be re-baselined, and the CI job `evals-agent` (`.github/workflows/ci.yml:183`) will fail until they are.
12. **Explore tab also showed host tips** (recommendation guide items) via `guest-guide.service.ts` ~201–238. Removing the tab hides them until 026/028 gives them a home.
13. **Analytics shape.** Removing `explore` and `drafted`/`withHost`/`automatic` outcomes changes the analytics contract and the demo seed (`apps/api/src/demo/*`). The demo seed must stop writing explore, payments and draft rows.
14. **Copilot-only helpers used by evals.** `evals/agent/src/score.ts` imports `removeContactDetails`. Move the helper into evals, or keep it in domain.
15. **Out of the 025 list but in the UI plan §6 removal table:** `/settings/workspace`, `/properties/new/listing`, `/guide/uploads`, `/share/poster`, `/properties/{id}/analytics`, Apple Maps links, the «Equipo» nav entry. Not inventoried here; confirm which spec owns them.
16. **SST/GitHub cleanup is manual.** Run `sst secret remove ViatorApiKey` per stage (it prints nothing). Delete the GitHub vars `GUIDESK_CIVITATIS_AFFILIATE_ID`, `GUIDESK_EXPERIENCE_IMAGE_ORIGINS`, `GUIDESK_PMS_BEDS24`, `GUIDESK_PMS_HOSTEX`. Delete the vault-encrypted `pms_connection` credentials with the table.
17. **`PlanSummary` has no fee field.** Only the public plans grid (`lib/public/plans.ts`) and `public-i18n` carry the 10/7/5 row. The CLI `--fee-percent` is the only admin path.
18. **`security-events.ts` types.** Remove the event names for removed features, but historical `security_event` rows keep them. Keep the old names readable, or allow unknown types in the account export and audit views.
