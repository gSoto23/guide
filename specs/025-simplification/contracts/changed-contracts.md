# Contracts that change shape

All in `packages/contracts` unless noted. Removed fields are removed, not made optional.

| Contract | Change |
|---|---|
| `chat.ts` `NEEDS_HOST_REASONS` | without `draft_ready`, `taken_over` |
| `chat.ts` `ConversationSummary`, `ConversationDetail`, `MemberChatMessage`, `sendDraftSchema`, `chatReplySchema` | removed (inbox) |
| `chat.ts` `MemberTrace` | without the autonomy fields |
| Guest chat messages | `author` is `guest` or `assistant`; no host author name |
| `assistant.ts` | without `ASSISTANT_LEVELS`, `AutonomyByTopic`, `autonomyByTopicSchema`, `LOCKED_CATEGORIES`, `quietHoursSchema`, `follows.autonomy`; settings are per workspace: tone, instructions, contacts, languages; the test outcome loses `draft` |
| `inbox.ts` | removed; `pushSubscriptionSchema`, `PushSubscriptionBody`, `PushStatus` move to `push.ts` |
| `explore.ts` | removed; `exploreQuerySchema` → `guestLanguageQuerySchema` in `guest.ts` |
| `guest.ts` | `GuestGuide` without `explore`; `guestOpenSchema` kind without `explore` |
| `analytics.ts` | without the Explore and click fields and the `drafted`/`withHost`/`takenOver` outcomes |
| `extras.ts` | `GuestServiceRequest`, `MemberServiceRequest` without `payment` |
| `calendar.ts` `StayTotal` | without `paid` |
| `payments.ts` | removed |
| `pms.ts` | removed |
| `properties.ts` | without `pmsProviderSchema`, `sourceProvider`, `pmsStatus`, `pmsProviders`, the `pms` and `duplicate` sources, `duplicateOf`, `duplicateDraft*` |
| `values.ts` | without `EXPLORE_CATEGORY_VALUES`, `PMS_PROVIDER_VALUES`, the `pms` and `duplicate` start options |
| `imports.ts` | without the PMS provider |
| `me.ts` `PMS_VALUES` | unchanged (onboarding survey) |
| `packages/integrations` `PaymentPort` | `provider`, `createCheckout`, `verifyEvent` only; checkout events only |
| `packages/integrations` agent answer input | without `channel` and `bookingStatus` |
