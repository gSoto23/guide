# Removed surface

Everything here answers 404 (API), redirects (pages, see the spec's FR-012), or stops running
(jobs) after 025. The integration test `removed-surface.test.ts` calls each API route with a
signed-in member of the right workspace and expects 404.

## API routes

| Feature | Routes (under `/api/v1`) |
|---|---|
| Copilot | `POST`, `GET :runId` on `workspaces/:ws/properties/:pid/copilot` |
| Inbox | `GET workspaces/:ws/inbox`; `POST workspaces/:ws/inbox/suggestions/dismiss`; `POST …/conversations/:cid/done`, `POST …/reopen`, `POST …/drafts/:draftId/reject`, `PUT …/takeover`, `POST …/presence` |
| Conversations | `GET workspaces/:ws/properties/:pid/conversations`, `GET …/conversations/:id`, `POST …/drafts/:draftId/send`, `POST …/replies` |
| Assistant overrides | `GET`, `PUT workspaces/:ws/properties/:pid/assistant` (the workspace settings and `tests` routes stay) |
| Explore | `GET`, `PUT workspaces/:ws/explore`; `GET`, `PUT workspaces/:ws/properties/:pid/explore`; guest `GET guides/:publicId/explore`, `GET guides/:publicId/experiences/:ref/go` |
| Payments | `GET workspaces/:ws/payouts`, `POST workspaces/:ws/payouts/onboarding`, `POST workspaces/:ws/payment-orders/:orderId/refunds`, `POST payments/events/:provider`, `GET simulated-provider/checkout`, `GET simulated-provider/onboarding`; guest `POST guides/:publicId/extras/requests/:requestId/checkout` |
| PMS | `GET`, `POST workspaces/:ws/pms-connections`; `GET :id/listings`, `POST :id/imports`, `POST :id/refresh`, `DELETE :id` |
| Duplicate | `GET workspaces/:ws/properties/:pid/duplicate-draft` |

## Worker jobs and schedules

Removed handlers: `copilot.draft`, `explore.refresh` (cron `*/30 * * * *`), `explore.references`
(cron `0 5 * * 1`), `payment.notify`, `pms.import`, `pms.refresh`, `pms.listings`, `pms.revoke`,
`pms.refresh.schedule` (cron `*/15 * * * *`), `media.copy`, `chat.quiet-digest` (cron). The
worker unschedules and deletes these queues once (research R5).

## Push kinds and emails

- Push kind `quiet_summary` goes; `needs_host`, `test` and `service_request` stay.
- Emails removed: payment paid, payment disputed, PMS reconnect, the quiet digest.
- Emails kept with new links: `chat.needs_host`, `chat.limit_reached` (research R3).

## Security event types no longer emitted

`assistant.autonomy_changed`, `conversation.replied`, `conversation.taken_over`,
`conversation.handed_back`, `conversation.draft_rejected`, `conversation.marked_done`,
`conversation.reopened`, `explore.settings_changed`, `payment.refunded`, `payment.disputed`,
`payment.event_refused`, `payouts.onboarding_started`, `payouts.status_changed`,
`integration.connected`, `integration.disconnected` (if no iCal use is found). Stored rows stay
readable (research R9).

## Environment, secrets and variables

- Env: `EXPERIENCES_MODE`, `VIATOR_API_KEY`, `VIATOR_API_URL`, `CIVITATIS_AFFILIATE_ID`,
  `EXPLORE_CATALOG_FILE`, `EXPERIENCE_IMAGE_ORIGINS`, `PAYMENTS_MODE`, `PMS_MODE`, `PMS_BEDS24`,
  `PMS_HOSTEX`.
- SST secret `ViatorApiKey` (infra); the stage value is removed outside the repo.
- GitHub variables `GUIDESK_CIVITATIS_AFFILIATE_ID`, `GUIDESK_EXPERIENCE_IMAGE_ORIGINS`,
  `GUIDESK_PMS_BEDS24`, `GUIDESK_PMS_HOSTEX` leave `deploy.yml`; their values are deleted in the
  repository settings.
