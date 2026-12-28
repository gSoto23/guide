# Implementation Plan: The batch after #156 (045)

**Branch**: `045-batch-after-156` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md)

## Summary

One PR in five parts, from the coordinator's brief of 2026-12-28. No migration, no new dependency.

- **Part A** changes the line under «La abrió el …» in `components/calendar/stay-view.tsx`: a pure
  `openedLine` gives the parts to show, so the test checks the rule without drawing the page.
- **Part B** adds the year where a date is not in the current year.
  - `packages/domain/src/time-text.ts` gets `yearShown(date, year)`, the format option that adds
    the year only for a date outside `year`; `stayDay` and `stayEnds` take the year, and each end
    of the Check-in row keeps its words together (no-break spaces), so the row breaks at the arrow.
  - The page script reads the house's year from its session (`todayIn(session.timeZone)`) for the
    Check-in row and sheet, the code's «Disponible desde», an extra's day, the ended notice,
    Benefits (`client/benefits.ts`) and bookings (`client/bookings.ts`, `client/my-bookings.ts`).
  - The server draws with its own (UTC) year: `benefitsDay` in `packages/guest-ui`, the booking
    form's days in `apps/guide/src/components/booking.tsx`, and the preview's sample stay in
    `packages/guest-ui/src/components/arrival.tsx`.
  - guide.js has 324 bytes of its 15 KB left on main; the change shares one helper so it stays in.
- **Part C** adds `hasWorkspace` to `AdminMe` (`apps/api/src/admin/admin.controller.ts`, the same
  membership read as `/me`), and `components/admin/admin-frame.tsx` draws «Portal de anfitrión»
  only with it.
- **Part D** sends the access email.
  - `packages/emails/src/network/access-invitation.tsx`: `renderAccessInvitation(locale, …)` as the
    approved design, Spanish and English.
  - `apps/api/src/admin/accesses.service.ts`: `add` decides after the insert whether an email goes
    (business in the network, limits) and queues it with `requestDb.afterCommit` →
    `outbox.enqueueEmail`, so a rolled-back add sends nothing. The recipient's language is read in
    that task with the service handle (no account → Spanish), so the request's answer can't depend
    on it. `resend` checks the access is pending and the business in the network, counts the
    per-access limit, and logs `access.email_resent` with ids only. Limit keys hold a hash of the
    address, never the address.
  - `BusinessAccessAdded` (`BusinessAccess` plus `emailSent`) is the add's answer.
  - `components/admin/access-list.tsx`: the add's two results, «Reenviar correo» first in the «…»
    while pending and not blocked, the new help line. The history names `access.email_resent`.
- **Part E**: the seed's cap in `apps/api/src/seed/benefits-history.ts` (a pure `purchaseInstant`
  with its unit test); `"notice.benefitsOnly"` in the raw placeholders of
  `apps/guide/src/pages/guide-pages.tsx`; `HouseService.savedCodes` reads every empty slot's
  candidates in one query.

## Constitution Check

| Principle | Check |
|---|---|
| I. Guest first | The year makes a long stay's dates unambiguous; the row keeps whole ends at 320 px. |
| II. Official channels, optional guide | No platform integration changes. |
| III. Agent from the guide | Not touched. |
| IV. Domain core independent | The year rule is in `@guidesk/domain/time-text`; the email adapter and queue are unchanged. |
| V. Accessibility and i18n | Spanish and English for every new text; the menu item is a menu item; dates read whole to screen readers. |
| VI. Security and privacy | No token in the email; the address stays out of the admin log, app logs and rate-limit keys; staff-only route with the passkey confirmation; the answer doesn't reveal accounts. |
| VII. Tested, no unused code | Unit, integration and e2e tests per part; nothing replaced is left behind. |
| VIII. Traceable | `access.email_resent` in the admin log and the business history. |

## Risks

- Dates are now year-aware, so tests that assert a fixed 2026 date pin the clock to 2026-12-10.
- The e2e runs in late December cross the year; the assertions compute whether the year shows.
