# Research: Host portal v2, finish (032c)

Each decision lists what was chosen, why, and what else was considered. File references are as of
main `d2041c4`.

## R1. The guest page inside the preview

**Decision**: Move the guest page's components into a new workspace package,
`packages/guest-ui`, and render them in the portal's preview inside a same-origin blank `iframe`
through a React portal.

The package holds:
- today's `apps/guide/src/components/*`;
- the bodies of `HomePage` and `SectionPage`;
- the bar, tab bar and footer, without the `<html>` shell;
- the translator type;
- `guide.css`.

Within the apps:
- `apps/guide` keeps the document shell (`Layout`: `<html>`, `<head>`, scripts and asset URLs),
  the handler, the browser scripts and the other pages, and imports the parts from the package.
- In the portal, the preview's client component creates an `iframe` with no `src`. Once it
  loads, the component:
  - sets the frame document's `lang` and `body` class;
  - adds a `<link>` to the guest stylesheet;
  - renders `GuestHome` or `GuestSection` into the frame's body with `createPortal`.

**Rationale**:
- **One source.** The preview shows the guest page's own markup and stylesheet, so it cannot
  drift from what guests see (FR-019).
- **Isolation.** The guest page's `:root`, `html`, `body` and element rules stay inside the
  frame. The portal's rules stay out.
- **The phone layout is real.** The guest page's media queries read the frame's width, so a
  390 px frame shows the phone layout. A wrapper or a shadow root would read the portal's
  window.
- **No new origin, CSP exception or session.** The frame is same-origin and inherits the portal
  page's policy. The data comes from the member API the preview already calls.

The components are plain functions with no hooks or handlers, so they render the same in the
browser.

**Alternatives considered**:
- **Frame the real guest route on the guide origin.** It would need:
  - a member-authorized preview path on the guide;
  - lifting the guide's `frame-ancestors 'none'` and `X-Frame-Options: DENY`;
  - turning off opens, reveals and the chat;
  - faking session states;
  - new API work to serve drafts.
  That is more security surface for the same result.
- **Rebuild the guest home with portal components and CSS.** This duplicates about 1,000 lines
  of components and CSS, which would drift.
- **Render inline under a wrapper with a prefixed copy of `guide.css`.** The portal's element
  rules would still leak in, and media queries would follow the window.
- **Shadow DOM.** Media queries follow the window, and `:root` and `body` rules need rewriting.
- **Server-render the guest page to a string in a Next.js route handler.** Next restricts
  `react-dom/server` in the app router, and the portal server has no member session for the API.
  The portal's API calls run in the browser.

**The stylesheet**:
- The package's build turns `guide.css` into a module that exports the CSS text.
- A portal route handler (`/{locale}/guest-ui.css`) serves that text:
  - as `text/css`;
  - with a content hash in the query;
  - with long caching.
- `style-src 'self'` already allows it.
- The guide app keeps minifying the same file into its hashed asset (`build-assets.ts` reads it
  from the package).

**The translator**: the package exports `createGuestTranslator(locale, messages)`.
- The guide app passes its statically imported catalogs.
- The portal's server page passes only the chosen language's guest catalog as a prop. Catalogs
  stay out of the client bundle.

**Clicks inside the frame**: one native `click` listener on the frame document handles them.
- Links to a block page open that block in the preview, and «Volver» returns to the home.
- Links to Google Maps, Waze, Uber or `wa.me` open in a new tab with `noopener`.
- Everything else does nothing:
  - «Mostrar código», «Copiar»;
  - the tab bar;
  - Benefits and Extras links;
  - the chat entry and «Pregúntale al asistente».

## R2. Preview data and the three views

**Decision**: `GET …/properties/:pid/guide/preview` returns a `GuestGuide`, the guest page's own
data shape, for the chosen content (`source`: draft, published or a version number) and language.
It keeps `source`, `version`, `guidePublished`, `languages` and `view`, and drops the 032b
`sections`, `lockedFields` and `checkIn` fields.

- `GuestGuideService.toGuest()` moves into a builder that both the guest route and the preview
  call. The guest route keeps reading the published guide through `byPublicId`, so it still
  never serves a draft.
- **Benefits**: the preview asks only whether the guest page would show the card. That is
  `isListed` plus a country with offers, the same check as `guideSummary`. When it would, the
  preview returns a fixed sample: `{state: "active", code: "EJEMPLO", validUntil, qr}`. The
  validity is three days ahead, and the QR is drawn from the sample text. The preview never
  reads `propertyLinkCode` or `benefits/me`.
- **Views map to the guest page's states**:

  | View | State | Code slots | Stay card | Out-of-stay note |
  |---|---|---|---|---|
  | stay | `inside` | «••••» with an inert «Mostrar código» | sample dates | no |
  | property | `public` | the stay-link message | no | no |
  | outside | `ended` | the ended message | no | yes |

  The shared components gain an optional `state` prop. With it, they render the final text. The
  guest route omits it, and the browser script still fills the slots there, so the guest HTML
  stays the same and cacheable.
- **Not recorded**: the preview never calls `opens`, `reveals`, `session`, `verify`, extras,
  Benefits or the guest chat, so nothing is counted (FR-024).
- **Not sent**: a locked value never reaches the preview. The builder carries labels and field
  ids only, as the guest route does. A public Wi-Fi password is the only value shown, as for
  guests.

**Alternatives considered**:
- **Keep the 032b `GuidePreview` shape and add fields.** That is two shapes for one page, and the
  shared components read `GuestGuide`.
- **A sample code from a real stay.** It would leak a live code (spec 032b research R7).

## R3. The map in the preview

**Decision**:
- Draw the Maps Embed frame in the preview as the guest page does: `mapEmbedUrl(plusCode, key,
  lang)` with `referrerpolicy` as on the guest page.
- The preview page's server component reads the key with `mapsKeyOf(GOOGLE_MAPS_API_KEY)` and
  passes it as a prop, as the pin pickers do.
- The portal CSP gains `frame-src https://www.google.com` on the preview route only, through a
  new `isMapFramePath()` next to `isPickerPath()`. Unlike the pickers, this route gets no Maps
  script origins.
- ADR-0011 and security.md SEC-29 add the preview route to the exception (founder Q1, approved 2026-12-14).

**Rationale**:
- The blank frame inherits the page's policy, so the map frame needs `frame-src` there.
- The key is already used from the portal origin by the pickers, so its referrer restriction
  admits the portal.
- If the founder says no, only the CSP line and the prop go. The card then shows the guest
  page's no-map layout.

## R4. Analítica's numbers

**Decision**: one endpoint, `GET /workspaces/:ws/analytics?period=7|30|90[&propertyId]`, returns
the new summary (contracts/host-api.md). The client computes the ratios, as today.

- **Guide value**, read in the request's transaction under RLS, by day in each house's time zone
  (today's period bounds, current period only):
  - **Stays**: stays with `status = 'active'` and `check_in_date` within the period. **Opened**:
    those of them with `guide_opened_at` set.
  - **Stay opens**: the sum of `guide_open_daily.opens` where `link_kind = 'stay'`.
  - **Questions**: guest `agent_trace` rows, as today's `questions.total`.
  - **Answered**: decisions mapped to `automatic` by today's `questionOutcome` (answered or
    pointer).
  - **Unanswered**: rows whose reason is a key of `UNANSWERED_TRACE_REASONS` (`not_confident`,
    `monthly_limit`), Preguntas' rule.
- **Opens per day**: `guide_open_daily` grouped by `day`, both link kinds, with zero days filled
  on the server for every date between the earliest start and the latest end of the chosen
  houses' periods.
- **Network**: read with the system handle, filtered explicitly by `workspace_id`, as
  `PropertyMonthService` and `EarningsService` do. Workspace members have no grant on `purchase`
  (migration 0052).
  - Purchases come from the stay's benefit codes, with `cancelled_at IS NULL` and `received_at`
    within the period's Costa Rica days.
  - With a house filter, `benefit_code.stay_id → stay.property_id` must match.
  - The query returns `total_crc`, `guest_discount_bp` and `business_id` per purchase.
  - The API sums sales and computes savings with the domain's money functions (total minus
    what the guest pays), so rounding matches the business's own receipt.
  - Corrections update a purchase in place, so its current total is the corrected one.
- **Earnings**: only when `can(role, "earnings.manage")`. It is the sum of `host_earning.amount_crc`
  with `earned_at` within the Costa Rica days, read under RLS (owner and admin only), with the
  house filter on `property_id`. For an invitado, the field is absent from the response.
- **Top businesses**: up to five, by purchase count, with names read through the system handle
  as `EarningsService` reads them.
- **Topics and requests**: today's queries, current period only.

**Removed** with their code, contracts, strings and tests:
- previous-period values and `comparable`;
- `views`, `staysOpened` and `escalations`;
- the outcome bars;
- the per-house rows;
- the domain's comparability and previous-period helpers, if nothing else uses them.

**Rationale**:
- These are the definitions recommended in Q3 and Q4.
- Reading per-purchase rows keeps one rounding rule. A busy account has a few thousand purchases
  in 90 days.

**Alternatives considered**:
- **SQL sums of savings**: they would copy the rounding rule into SQL.
- **A daily network rollup**: not needed at this volume.
- **Opens per stay from `guide_session`**: a new definition the founder did not ask for.

## R5. The daily chart

**Decision**:
- `DailyLineChart` is an inline SVG drawn in the portal. Next to it:
  - a visible summary line with the total and the busiest day;
  - a visually hidden table of date and opens.
- It uses the terracotta line of C24, with points on hover and focus.
- The chart's width follows its container through a `viewBox`. With 90 days it shows one point
  per day and labels five dates.

**Rationale**:
- There is no chart library in the repo, and none is allowed.
- The plan's C24 asks for a terracotta line with text values.
- A table gives screen readers the same numbers (WCAG 1.1.1, 1.3.1).

## R6. One «Ajustes» page

**Decision**:
- `/{locale}/settings` renders `SettingsView`, with:
  - `AssistantSettingsCard`: today's assistant form plus the channel fields from
    `ChannelSettingsCard`, and one «Guardar»;
  - `PlanCard`: today's `PlanView` content, with «Detalles del plan» as a `<details>`;
  - `TeamCard`: today's `MembersSettings`;
  - the «Cuenta» and «Seguridad» rows.
- **Saving the Asistente card**: «Guardar» sends `PUT /assistant` and then `PUT /contact`. Each
  keeps its own version and errors:
  - a conflict on either shows today's «settings changed» message, and the host's text is kept;
  - a validation error marks its field.
- **Roles**: the cards read `canManage` from `useWorkspace()`. Invitados get a read-only
  Asistente and no Plan or Equipo. The API checks are unchanged:
  - `GET /plan` and the members endpoints are refused to invitados today;
  - `GET /assistant` and `GET /contact` are open to them.
- **Card anchors**: `#asistente`, `#plan` and `#equipo`. «Cuenta» gains `#espacio`.
- **Redirects** go in `lib/redirects.ts` (until 2027-03-08), with the hash in the destination:
  - `/settings/assistant` → `/settings#asistente`
  - `/settings/plan` → `/settings#plan`
  - `/settings/members` → `/settings#equipo`
  - `/settings/workspace` → `/settings/account#espacio`
  - `/properties/:id/analytics` → `/analytics?propertyId=:id`
  Next keeps the hash in the `Location` header, and the e2e checks the landing.
- **Links updated**:
  - the usage banner, `PlanLink`, `members-settings`, the property list and plan summary card;
  - the invitation accept flow;
  - the house's «Ver analítica»;
  - the API's locked-fields email links to `/settings/members` and `/settings/security-log`.
- **«Espacio de trabajo» in Cuenta**: today's `WorkspaceSettings`, without its `AssistantCard`,
  is rendered under `AccountSettings`.
- **Extras**: `ChannelSettingsCard` becomes a read-only summary with «Cambiar en Ajustes ›».
- **Deleted**:
  - the hub page;
  - the assistant, plan, members and workspace pages;
  - `AssistantCard`;
  - the hub-only strings and icons.

**Alternatives considered**:
- **One endpoint for both saves**: a new API for a UI grouping, with two versions to merge.
- **Query strings instead of anchors**: they need scroll code. Anchors work natively.

## R7. The app's confirm dialog

**Decision**:
- A `ConfirmDialog` built on the existing `Modal` (focus trap, Escape, return focus), with a
  `useConfirm()` hook that returns a promise.
- Each of the nine `window.confirm` calls becomes
  `if (!(await confirm({ title, body, action, tone }))) return;`. These are:
  - members remove, account delete, version restore;
  - locked fields: delete, referenced, public Wi-Fi;
  - item delete, unpublish, block delete.
- A lint rule (`no-restricted-globals`/`no-restricted-properties` for `confirm`) keeps them out
  of the portal.

**Rationale**: a small API. Each call site changes by one line, and `Modal` already passes the
a11y e2e.

## R8. «Cambios sin publicar» from a real difference

**Decision**:
- `recompute` sets `hasUnpublishedChanges` as follows:
  - when the guide has a published version: true only when the draft snapshot and the published
    snapshot differ;
  - otherwise: today's rule (true for an ever-published guide, false for a draft).
- **Comparison**: both snapshots are normalized before hashing. Each list's `position` is
  replaced by its rank, so moving a block away and back gives the same hash.
- `draftSnapshot`, the normalization and `hashOf` move from `PublishService` into
  `apps/api/src/guides/snapshot-hash.ts`. Publish's "same content" check uses the same function.
- **Shared blocks**: `shared_block.hasUnpublishedChanges` uses the same rule against its
  `published_snapshot`.
- The other places that write the flag go through these functions:
  - `shared-blocks.service.ts`
  - `block-drafts.ts`
  - the seed

**Rationale**:
- No migration, and one source of truth.
- Loading the published snapshot is one indexed read per edit.
- Normalizing ranks covers the staging case. Position numbers may be renumbered by an order
  change.

**Alternatives considered**:
- **Storing a published hash on `guide`**: a migration plus a backfill for one read.
- **Undo history**: it would not cover edits made by hand back to the old text.

## R9. The stored guide score (N2)

**Decision**:
- After any of these, each affected house's `guide.completeness` and its sections' scores are
  recomputed in the same transaction through `GuidesService.recompute(ctx, { draftChanged })`:
  - a shared block is published, shared, unshared or deleted (`SharedBlocksService`);
  - a house fact that `FACT_KEYS` counts changes (`PropertiesService.update`).
- A shared-block change sets `draftChanged: true`. A fact change sets `draftChanged: false`,
  because facts are read live by guests and are not in the snapshot.
- The 032b read-time fallback (`liveCompleteness` in the house list) stays for active houses.
- *As built:* a publish or a delete of a shared block recomputes with `draftChanged: false`. Both
  reach published guides through the fan-out, so comparing at once would flag every house until
  the worker runs, and nothing would clear it after. A change of a block's houses changes only
  their drafts, so it recomputes with `draftChanged: true`.
- *After the #104 audit (B1):* a manager's open of the guide clears a stored flag when the draft
  equals the published version, and so does a publish of the same content. This covers a block
  whose fan-out has since run, and flags from older writes. The AI jobs no longer set the flag:
  they add only unreviewed items, which never reach the snapshot.
- *After staging Day 1 (F3):* a manager's open now sets the flag both ways, so a flag that older
  code left off corrects itself. The fan-out puts a section's shared blocks after its own items,
  by position and then ID, as `buildSnapshot` does; it used to add a block where it was
  published, so blocks published in the other order left a live guide that differed from its
  draft.
- *After staging Day 2:* a shared block's flag follows the same rule as a guide's. The translation
  job refreshes it after storing a translation; a house's publish compares each block's draft with
  its published copy; and a manager's open corrects the stored flags. A translation stored after
  the block's publish used to leave the block reading as published, so houses kept the copy
  without it.

**Rationale**:
- The house grid and «Guía sin terminar» read the stored value. Refreshing it at write time
  keeps one score.
- At most 50 houses are affected by one shared block.

## R10. One name per block

**Decision**:
- The guest catalog's `sections.*` and the portal's `analytics.topics.*` take the builder's
  names (`guide.sections.*`) in both languages.
- A catalog test in `packages/i18n/test` checks for every standard block kind that
  `guest.{lang}.sections[kind]`, `{lang}.guide.sections[kind]` and `{lang}.analytics.topics[kind]`
  are equal where they exist.
- The worker's `SECTION_TITLES` already reads the guest catalog, so the chat's chip and pointer
  reply follow with no code change. The preview's test chat shows the title the worker stored.
- English uses the builder's English names. The custom fallback «Más información» stays.
- Tests that assert the old names are updated:
  - worker `chat-reply.test.ts`;
  - e2e `chat-us1`, `chat-us6`, `guest-us1/2/3/5` and `settings-us5`.
- Old copies in `docs/ux` and the presentation are out of scope; they are historical design
  records.

**Rationale**:
- These are the approved UI plan's names (Q2 recommendation).
- A test is cheaper than a shared-catalog refactor, and it fails as soon as they drift.

## R11. Paid evals

**Decision**: change no file under these paths:
- `packages/domain/src/agent/`
- `packages/integrations/src/llm/agent/`
- `evals/agent/`
- `packages/domain/src/guides/`
- `packages/integrations/src/llm/guide/`
- `evals/guide/`
- `packages/domain/src/properties/restricted-values.ts`

Snapshot normalization lives in the API (R8), not in `packages/domain/src/guides/`. If a change
there becomes necessary, CI's guide evals run once (~USD 0.5), and the cost is logged in this
spec's quickstart.

**Rationale**: the founder's budget (USD 20 in all, about USD 7.52 used). Only what CI triggers
is spent.
