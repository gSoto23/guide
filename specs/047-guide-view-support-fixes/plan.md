# Implementation Plan: The guide in Admin, support access fixes, and guest copy (047)

**Branch**: `047-guide-view-support-fixes` | **Spec**: [spec.md](spec.md) | **Brief**: the
coordinator's batch 3 (founder: «Lista completa», 2026-12-28)

## Summary

Three parts in one PR, no migration and no new dependency:

- **A**: «Ver la guía» in Admin opens a read-only view of the published guide inside the host
  preview's phone frame, with the hidden values left out and a `guide.viewed` admin record per read.
  It replaces the property link, which since spec 040 shows only the closed house page.
- **B**: the seven faults from the coordinator's staging check of support access, plus the auditor's
  NIT 1 on #158 (count an entry only after the passkey check).
- **C**: the founder's guest copy and the photo-steps row only with a photo or a video.

## Part A design

### API

- `GuidePreviewService.staffView(workspaceId, propertyId, language)` in
  `apps/api/src/guest/guide-preview.service.ts`, next to the host preview it mirrors:
  1. One query on the owner handle for the target: the property in that workspace, both active, with
     a published guide (its languages and `published_at`). Not found otherwise, before any content
     read.
  2. The language: the asked one when the guide has it, else the main one.
  3. `GuestContext.run(() => publish.content(ws, pid, { source: "published", lang }))`, as the guest
     route, then `buildGuestGuide` with the stay view, signed media (`toGuestMedia` with
     `media.urls`), the sample benefits code (`sampleBenefits`) and `share: null`.
  4. `wifi.password` and `checkIn.note` set to null, as the `support` flag of the host preview.
- `GET /api/v1/admin/accounts/{workspaceId}/properties/{propertyId}/guide?lang=es|en` in
  `apps/api/src/admin/accounts.controller.ts`, `@AdminRoute()`, UUID pipes, the language through the
  guest language schema. After a successful build it writes `guide.viewed` (target `property`,
  `after: { workspaceId, language }`) through `AdminLogService.record` in its own transaction on the
  owner handle. `guide.viewed` joins `ADMIN_ACTIONS` in `packages/domain/src/admin/index.ts`; the
  column's check is a format check, so no migration.
- The answer, `StaffGuideView` in `packages/contracts/src/admin.ts`: the preview's `GuidePreview`
  shape plus `accountName`, `propertyName`, `languages` and `publishedAt`.
- The house sheet loses `guideUrl` (contract, `AccountsService.house()`, and `linkPublicId` in
  `accountHouseSheet()` in `packages/db/src/admin/accounts.ts`).

### Guide app

- `countOpen()` in `apps/guide/src/client/guide.ts` drops the `#sin-conteo` check: nothing links to a
  guide with it any more, and the Admin view runs no guide script.

### Portal

- Route `app/[locale]/(admin)/admin/accounts/[workspaceId]/properties/[propertyId]/guide/page.tsx`:
  reads the API on the server with the admin's cookies, `?lang=` validated, not found on 404.
- `components/admin/staff-guide-view.tsx` (client): the drawing's header, the language switch (only
  with two languages, links that keep the page), the read-only card, «Editar casa» opening
  `SupportEntryDialog` for that house, and `GuestPreviewFrame` with the preview's catalogs, Maps key
  and guest stylesheet. Two columns from 1024 px, the frame last on a phone.
- The sheet's «Ver la guía» becomes a same-tab `Link` to that page when `sheet.guide === "published"`;
  `NO_COUNT_FRAGMENT`, the ↗ and «(se abre en otra pestaña)» go; the note stays.
- «Cuentas» takes `?house=` with `?account=`, so the back link reopens the sheet.
- Texts under `admin.accounts.guideView` in `packages/i18n/messages/{es,en}.json`; the English is
  the coordinator's.

## Part B design

- `support-entry-dialog.tsx`: `waitForPasskey(setWaiting, request)` wraps the passkey request and
  the `Modal` gets `modal={!waiting}`, as `step-up-dialog.tsx` since PR #111. A unit test checks that
  only these two dialogs call `passkeyStepUp(` and that each passes `modal`.
- `globals.css`: the `.support-house*` grid (one column, two from 1024 px), the banner `sticky` at
  the top with the phone bar and the side menu below it (`--support-banner-height`, set by a
  `ResizeObserver` in `support-mode.tsx`), and the reason's help text at regular weight
  (`field-hint`). A unit test checks every `support-house*` class has a rule.
- `lib/support.ts` `addPropertyHref(locale, role)`; `property-list.tsx` uses it.
- `extras-header.tsx` renders no tabs in support; `guide-preview.tsx` renders no test chat there.
- `support-access.service.ts`: the rate-limit `consume` moves inside the transaction, after the
  `fresh` passkey check; a 429 rolls the transaction back, so the confirmation isn't spent.

## Part C design

- `guest.{en,es}.json` as the founder's table; `address.hint` and `benefits.oneCode` removed with
  their uses in `arrival.tsx` and `benefits.tsx`; the till notes become one paragraph.
- `content.tsx`: the access rows and `LockedNote` lose the `locked.fallback` line (the offline page
  and the confirmation-code form keep it); the unused `.locked-fallback` rules go.
- `guest-guide.builder.ts`: `stepsSectionOf(sections)` picks the arrival block with a step whose
  built media is an image or a video.

## Tests

- API integration (part A): the planted-value test (codes, the Wi-Fi password shared and not, the
  check-in note, a guest name, a booking code, a stay-link token, a chat message), staff only, the
  404s (unpublished, removed house, another account's house), published not draft, no open counted,
  one `guide.viewed` per read, the language rule. Part B: the FR-B08 rider. Part C: the steps row.
- Unit: `stepsSectionOf`; the portal guards for `passkeyStepUp` and the support-house classes;
  `addPropertyHref`; the guide-view page's helpers.
- E2E: `admin-support.spec.ts` (the picker while the passkey waits, the grid at 1280 and 390 px, the
  sticky banner, the blank form, no Extras tabs, no chat test); `admin-account-houses.spec.ts` (the
  guide view from the sheet, the switch, no open counted, axe); the guest specs' new texts.

## Constitution check

- II: no platform integration changes. III: the agent is untouched; support gets no chat test.
  IV: the domain stays free of providers. VI: the staff read is recorded in the admin audit log;
  restricted values (codes, the Wi-Fi password, the note) never leave the API. VII: replaced code
  (`#sin-conteo`, `guideUrl`, the removed texts and rules) is deleted; knip stays green.
  VIII: who looked at which guide is traceable from the admin logs.
