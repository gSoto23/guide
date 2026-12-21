# Feature Specification: The guest guide's QA round: sheets on a phone, the old directions link (040)

**Feature Branch**: `040-guide-qa-round`

**Created**: 2026-12-21

**Status**: Draft

**Input**: The founder's QA round of 2026-12-21, through the coordinator's brief. This spec is PR A,
the guest guide's half. It holds the items that were ready on 2026-12-21. The approved items (one
fixed link per house, the TV screen instead of the QR and the poster) join it when the coordinator
says go, so the round has two reviews in all.

## Overview

| Part | Founder's item | What changes | Older requirements it changes |
|---|---|---|---|
| A | 9 | On an iPhone, a sheet opens without a box around its ✕, and a saved copy shows its map once the phone is online | 023 FR-006; 026 FR-006; 036b FR-036 |
| B | follow-up of 038 | The guest API drops `links.directions`, which nothing reads since 038 | 038 research R2 |

## Part A: sheets on a phone

### What the simulator showed

Checked on 2026-12-21 in the iOS Simulator (iPhone 17 Pro, iOS 26.5, Safari), with the guide's
fixture house served locally and a placeholder maps key, so Google answered with its "invalid key"
frame and the placeholder showed under it.

- **The box around the ✕: reproduced.** Tapping «Cómo llegar» on the home opens the sheet with a
  blue square ring around the ✕. The sheet opened with `showModal()`, which focuses the first
  control, the ✕. iOS Safari draws `:focus-visible` on a control that a script focuses after a tap,
  and the ✕ is a square button whose circle is drawn inside it, so the ring is a square box. Desktop
  Chromium draws no ring there, which is why a desktop check at 393 px showed none.
- **No map under the address: not reproduced on a fresh page.** The frame loaded in the home's
  «Cómo llegar» sheet and on the «Llegada» page. One path was found where it stays missing while
  the phone is online: when the network takes over 4 s, the service worker answers with the saved
  copy, whose frames carry `data-src` instead of `src` (026 FR-006). The sheets restore `src` when
  they open, but the «Llegada» page and a business page only did so on an `online` event, which
  never comes when the phone was online all along. That copy shows the banner «Sin conexión. Copia
  guardada de las …». Whether that is what the founder saw is an open question for the coordinator.

### User Story 1: A sheet opens cleanly on a phone (Priority: P1)

A guest taps a row on the guide's home, such as «Cómo llegar». The sheet slides up with its title
and its ✕, and nothing is boxed. A keyboard user who opens the same sheet hears its title, and Tab
reaches the ✕ with a visible ring around its circle.

**Acceptance Scenarios**:

1. **Given** the home on an iPhone, **When** the guest taps «Cómo llegar», **Then** the sheet opens
   and no ring or box shows around the ✕.
2. **Given** any sheet opened from the keyboard, **When** it opens, **Then** focus is on its title,
   which shows no ring, **And** Tab moves to «Cerrar», which shows a ring that follows its circle.
3. **Given** an open sheet, **When** the guest presses Esc or the ✕, **Then** it closes and focus
   returns to the row that opened it (036b FR-036, unchanged).

### User Story 2: A saved copy shows its map once the phone is online (Priority: P2)

A guest on a slow network gets the saved copy of the «Llegada» page or a business page. The phone
is online, so the map loads under the address, as it does in a sheet.

**Acceptance Scenarios**:

1. **Given** the saved copy of a page with a map and the phone online, **When** the page loads,
   **Then** the frame loads.
2. **Given** the phone offline, **When** a page with a map loads, **Then** the frame doesn't load
   and the placeholder with the address shows (026 FR-006, unchanged).
3. **Given** the home, **When** it loads, **Then** no request goes to Google until «Cómo llegar»
   opens (036b AC-SEC-004, unchanged).

### Requirements

- **FR-A01**: Every guide sheet (the home's rows, the code sheet, «¿Falta una compra?», the
  booking form and the extras request) MUST open with focus on its title, which shows no focus
  ring. The ✕ MUST keep a visible focus ring for the keyboard, drawn round to follow its circle.
  023 FR-006 and 036b FR-036 left the first focus to the browser; their other rules stay.
- **FR-A02**: A page's map frame outside an unopened sheet MUST load at page load when the device
  is online, the saved copy included. While the device is offline it MUST NOT load. This changes
  026 FR-006's "when the page came from the offline copy" to "while the device is offline", the rule
  the sheets already followed.

## Part B: the old directions link

`GuestBenefitsBusiness.links.directions` was kept one release for the guide deployed before `map`
(038 research R2). 038 is deployed, and nothing reads it.

- **FR-B01**: `GET v1/guest/guides/:publicId/benefits/businesses/:businessId` MUST answer `links`
  with `instagram` and `tiktok` only. The map links stay in `map`.
- **FR-B02**: The contract, the API, its test and the guide's fixture MUST lose the field in the
  same PR (plan §2.2).

## Edge Cases

- A sheet without a title: none exists today. The helper focuses nothing extra then, and the
  dialog's default focus applies.
- A phone that reports online with no internet (a captive portal): the frame tries to load, as the
  sheets already did; the address and the three map links sit outside the frame and keep working.
- The chat panel is a dialog of its own, not a sheet. It keeps its own focus rule.

## Success Criteria

- **SC-001**: In the iPhone simulator, opening each home sheet by a tap shows no box around the ✕.
- **SC-002**: The browser tests check, for the guide's sheets, that the title has focus when a
  sheet opens and that Tab reaches «Cerrar» with a round ring.
- **SC-003**: A saved copy served while online shows the map frame on the «Llegada» page.
- **SC-004**: No code, type or fixture names `links.directions` after this PR.

## Assumptions

- Item 9 is fixed by FR-A01 and FR-A02 unless the founder's answer shows another cause. If it does,
  the cause gets its own requirement here before the review.
- No dependency, migration, permission or guest-data change. FR-B01 removes a field from a guest
  response; the guide deployed with this PR doesn't read it.
