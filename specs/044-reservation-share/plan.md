# Implementation Plan: The reservation page, the partners' feedback, and sharing the guide with the group (044)

**Branch**: `044-reservation-share` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

## Summary

One PR in five parts, from the coordinator's brief of 2026-12-27 and the auditor's conditions on
Parts B and C.

- **Part A** redraws `components/calendar/stay-view.tsx` as images 1 and 2. Where the stay stands
  is worked out once in `packages/domain/src/properties/stays.ts` from the house's time zone, and
  the calendar API returns it with the stay. The guide card reuses the Share screen's copy and
  message endpoints and `StayMessage` (identity check included), through the shared
  `components/share/stay-link-copy.tsx`; the code card keeps every state it had. The picker routes (Part B4) are reached by
  full page loads, and a portal test fails when a client link points to one.
- **Part B** changes the interview and the location card (image 3) and fixes the codes the
  interview saved where guests never saw them.
  - The entry code is one choice (`components/guide/code-kind.tsx`), shared by the interview,
    «Campos protegidos» and the found-code step. The field's label follows the kind.
  - The Wi-Fi is one question; `InterviewQuestion.wifi` carries the house's network, and the
    house's network counts the network topic as covered (`TopicRule` kind `house`).
  - `POST /properties/:id/house/code` (owners and admins, recent sign-in, second factor where the
    workspace needs one, 404 otherwise) locks the property row, updates the slot's field or
    creates and designates one, derives the access method (`accessMethodAfter`), keeps a Wi-Fi
    password's visibility and returns only the slot, the access method and the note warning.
    `POST …/house/code/saved` designates the one undesignated field of a slot's kind (option (a)).
    Both log `restricted_value.designated`. The database already keeps a slot to fields of its
    own kind (`property_card_codes_match`).
  - A door code, an alarm code or «Otro» goes through `POST /guide/locked-fields` with
    `placeInDraft`, which adds «{label}: [field]» at the end of the section's draft. The found-step
    code is removed from the answer before it is sent, so move-to-locked-field (which reads the
    answer) can't apply; `create` keeps the same guards.
  - «Campos protegidos» reads `guestsSee` (the field is in the published guide or in a house slot).
  - The maps link reader answers `link_without_point` for a Google Maps place link with no point,
    after at most one redirect and with no billed call.
- **Part C** adds `POST /v1/guest/share-link` and `guide_session.opened_by` (migration 0074) on
  the server, `GuestGuide.share` in the guide data, and the row and sheet in the guest guide
  (`packages/guest-ui/src/components/share.tsx`), wired by the page script. The link lives only in
  the script's memory while the sheet is open; the service worker never handles a POST.
- **Part D** lists every guest route with its gate in a test, completes the stay-windows matrix,
  stops counting a Benefits-only first open, removes the unused code-extension pieces, and fixes
  the guide editor's flaky layout sweep.
- **Part E** loads the «Cómo llegar» map by replacing the empty frame with a copy that already has
  `src` and `referrerpolicy`, in `openSheet()` and `wireMap()`.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 24

**Primary Dependencies**: NestJS (API), Next.js App Router and next-intl (portal), the guide's own
handler and page script. No new dependencies.

**Storage**: PostgreSQL; migration 0074 (`guide_session.opened_by`, nullable with a CHECK; the
`benefit_code` extension grant, policy and range check removed; no data dropped)

**Testing**: Vitest (domain, portal, guide, API integration against the repo's Postgres
container), Playwright (Chromium; WebKit for Part E), axe

**Constraints**: the guide's script budget (15 KB gzip), no inline styles or scripts (CSP), WCAG
2.2 AA, Spanish and English, the reservation code and code values in no log, span, job or event

## Constitution Check

- Principle VI: the two house code routes take the locked-field write guards plus
  `properties.manage`, never a field id from the client, and keep values out of logs, events,
  jobs, the model and errors (an integration test scans every table and the job queue). The share
  route answers the URL only, from the session cookie, with one 404 for every refusal, and logs
  no URL.
- Principle II: the guide stays optional; sharing never widens access (30 devices, door-code
  hours, the confirmation code and the TV ticket are unchanged).
- Principle VII: replaced code goes in the same PR (`LOCKED_FIELD_KINDS`, the old interview
  strings, the old map picker shortcuts, `noPin`).
- No third-party exceptions are added; Part E keeps the page's `no-referrer` and the CSP.

## Files

- Part A: `apps/portal/components/calendar/stay-view.tsx`, `benefit-code-block.tsx`,
  `components/share/stay-link-copy.tsx`, `stays-card.tsx`; `packages/domain/src/properties/stays.ts`,
  `packages/contracts/src/calendar.ts`, `apps/api/src/calendar/calendar.service.ts`;
  `test/stay-view.test.ts`, `test/picker-links.test.ts`, `e2e/specs/stay-page.spec.ts`
- Part B, domain and contracts: `packages/domain/src/properties/house-data.ts`,
  `guides/topics.ts`, `guides/completeness.ts`, `maps/read-link.ts`, `security-events.ts`;
  `packages/contracts/src/properties.ts`, `guides.ts`
- Part B, API: `apps/api/src/house/house.service.ts`, `house.controller.ts`,
  `locked-fields/locked-fields.service.ts`, `interviews/interviews.service.ts`,
  `guides/guide-view.service.ts`, `maps/maps.controller.ts`, `common/problem.ts`,
  `common/problem.filter.ts`; `test/integration/house-code.test.ts`, `maps-link.test.ts`
- Part B, portal: `components/guide/code-kind.tsx`, `interview-code-field.tsx`, `interview.tsx`,
  `locked-fields.tsx`, `components/properties/house-data-form.tsx`, `map-picker.tsx`,
  `core-facts-form.tsx`, `app/globals.css`; `e2e/specs/interview-codes.spec.ts`
- Part C: `apps/api/src/guest/share-link.service.ts`, `guest.controller.ts`,
  `sessions.service.ts`, `guest-guide.service.ts`; `packages/db/migrations/0074_*`;
  `packages/guest-ui/src/components/share.tsx`, `pages.tsx`, `styles/guide.css`;
  `apps/guide/src/client/guide.ts`, `pages/benefits-pages.tsx`, `pages/guide-pages.tsx`
- Part D: `apps/api/test/integration/guest-routes.test.ts`, `stay-windows.test.ts`
- Part E: `apps/guide/src/client/guide.ts`, `e2e/specs/arrival-map-webkit.spec.ts`
- Docs: `docs/security/security.md`, the threat model, `apps/api/src/guest/stay-link-secrets.ts`
  (header), the maps and house contract notes

## Complexity Tracking

| Item | Why | Simpler alternative rejected because |
|---|---|---|
| «Otro», door and alarm codes from the interview use `POST /guide/locked-fields` with `placeInDraft`, not move-to-locked-field. | The found-step code is taken out of the answer in the browser before the answer is sent (spec 022), so no answer holds it to move. | Sending the code in the answer to move it later would put it on the interview answer path, which the auditor's conditions rule out. |
