# Research: Host daily screens (032a)

## R1. Where unanswered questions come from and how they are resolved

- **Decision**: a question is an `agent_trace` row of a guest conversation (`conversation_id` set)
  whose `reason` is `not_confident` («Sin información») or `monthly_limit` («Tope de
  respuestas»), with the guest's text from `chat_message` through `guest_message_id`. Its
  resolution is a new row in `question_resolution`, keyed by the trace id: one row per question,
  so a second resolve conflicts and gets 409. Pending means no row and an active property;
  questions older than 90 days are not listed.
- **Rationale**: the traces already exist for every question and analytics lists them today
  (`AnalyticsService.unanswered`, `not_confident` only). A keyed side table adds the resolution
  without touching the agent's append-only traces, and makes "resolve once" a primary-key rule.
- **Alternatives**: a `resolved_at` column on `agent_trace` (rejected: traces are written by the
  agent path and read by evals; mixing host state into them couples two features); grouping
  repeated questions (rejected by default, spec Assumptions).

## R2. Saving an answer into the guide

- **Decision**: `POST …/questions/{traceId}/save` with `{ sectionId, text, publish, confirmCodes }`
  runs in the request's transaction: it checks the section is one of the question's house guide's
  own sections (not a shared block), adds a text item at the end through `GuidesService`'s
  existing item creation, records the resolution, and when `publish` is true calls
  `PublishService.publish` for that house. If publishing is refused (its own checks), the whole
  save rolls back and returns the publish problem, so the card can offer «Guardar sin publicar».
  An answer that contains one of the house's saved access codes returns 409
  `contains_access_code` unless `confirmCodes` is true, reusing the guide editor's code check
  (spec 026 Q15).
- **Rationale**: one call keeps the item, the resolution and the publish atomic, and reuses the
  guide's own services and checks (no second publishing path).
- **Alternatives**: three portal calls (add item, publish, resolve): rejected, a failure between
  them leaves a resolved question with no published answer. Adding to shared blocks: left out,
  since an edit there changes every house (032b's builder handles shared blocks).

## R3. Other unpublished changes

- **Decision**: `GET …/questions/{traceId}` returns the question, the house guide's own blocks
  (id, title, order) and `guide.hasUnpublishedChanges`. The card shows the warning and the two
  buttons from that flag.
- **Rationale**: `guide.has_unpublished_changes` is already kept by the guide services.

## R4. Inicio summary

- **Decision**: one read, `GET /workspaces/{id}/home`, returns the four tile counts, today's and
  tomorrow's arrivals and departures (each house's time zone), the to-dos and the five first
  steps, shaped by the caller's role. `earnings` and the payout step are present only for
  `earnings.manage`. The month's share comes from a `monthGenerated` method added to
  `EarningsService` and used by both Ganancias and Inicio, so the numbers cannot drift. At most 8
  queries.
- **First steps**: Propiedad = an active property; Guía = a published guide; Calendario = a
  calendar feed or a stay; Compartir = a guide opened by a guest (`guide_open_daily` or
  `stay.guide_opened_at`); Datos de pago = `payout_details` saved.
- **Alternatives**: the portal composing five existing reads (rejected: five round trips on the
  landing page and role logic in the client).

## R5. Property page tabs and the month in the house

- **Decision**: a new `properties/[propertyId]/layout.tsx` renders `PropertyTabs` above every
  property sub-page: an underlined sub-navigation (C10) that scrolls sideways on phones, with the
  current tab from the path. Estadías links to `/calendar?property={id}` (outside the layout).
  Resumen is rebuilt from `PropertyFacts`, `PropertyCover`, `RestrictedValues`, `CopyButton` and
  the QR endpoint, plus `GuideStatusCard`, `TodayStayCard` and `PropertyMonthCard`. A new read,
  `GET …/properties/{id}/month`, returns guide opens, answered questions, network purchases and,
  for `earnings.manage`, the share generated from the house this month (property's time zone).
  Today's stay comes from the stays read for today, with the code from spec 028's stay code.
- **Removed**: the summary's `AnalyticsCard` (per-house analytics moves to H13's filter in 032b;
  its route `/properties/{id}/analytics` goes with 032b), `AssistantCard` and `ExtrasCard`
  (replaced by the tabs), and `PropertyBenefitsCard` if `TodayStayCard` covers its content.

## R6. The property's «Ajustes» tab and the extras channel override

- **Decision** (pending the coordinator's answer to question 6): a new
  `/properties/{id}/settings` page with «Quitar propiedad» (today's `RemovePropertyDialog`) and a
  per-house extras contact: optional WhatsApp number and email in `property_extras_contact`, each
  falling back to the workspace's (`workspace_contact`). The guest's extras request uses the
  house's contact first; the guide's urgent phone and host contact stay the workspace's.
- **If the answer is no**: the tab holds only «Quitar propiedad», and the table is not built.

## R7. Extras page

- **Decision**: `/extras` (Pedidos) and `/extras/catalog` (Catálogo por propiedad, a house
  select over today's `PropertyExtras`), with the 017 segmented tabs. The pending list, decide
  and reject flows reuse `RequestsScreen`'s data and `ReasonDialog`; «Cómo te llegan» reuses
  `ChannelSettingsCard`. A new read, `GET …/requests/summary?month=`, returns the month's
  counts and approved amounts per currency. `/requests` redirects to `/extras` through
  `lib/redirects.ts`.

## R8. Menu

- **Decision**: `components/shell/destinations.ts` lists home, properties, calendar (label
  Estadías), questions, extras, earnings (earnings.manage), analytics, settings; `inBar` for the
  first three; `currentDestination()` maps property sub-pages to properties and stays to
  calendar. `/start` sends hosts to `/home`. The requests and team entries go; the team page
  stays linked from the settings hub.

## R9. Analytics' unanswered list

- **Decision**: H9 replaces it. `UnansweredList`, the analytics unanswered endpoint and its
  contract are deleted; the analytics view's unanswered count links to `/questions`.
- **Rationale**: no unused or duplicate code (plan §2.2).
