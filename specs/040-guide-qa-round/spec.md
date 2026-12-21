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
| C | 4 (reset) | A command empties a test stage but one staff account, moved here from 039 US3 | 039 US3, FR-020 to FR-023 |
| D | 17 | The stay's days move into the Check-in row and its sheet; «Tu estadía» goes | 032c preview; 036b GH-1 |
| E | 16 | The host's calendar shows each stay's platform as an icon, and one house's month as one bar per week | 018 FR-004; 036a FR-005, FR-012 |
| F | 2-bloques | A block's page groups its steps, videos and documents, ends with the assistant and «Más de la guía», and the Wi-Fi block shows its rows with copy buttons | 026 R14, US4; 032b R2; 036b GH-1 |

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

## Part C: empty a test stage with one command

The coordinator's answer R1 (2026-12-21) moves the reset from PR B to this PR. This PR's code still
skips the old demo rows, so the order closes the window in which a new worker would treat them as
real: this PR merges and deploys, the coordinator runs the reset just before PR B merges, PR B
lands on an empty stage, then the coordinator runs the seed. The demo flag's removal and migration
0069 stay in PR B. The coordinator runs it on staging, nobody else.

### User Story 3: Empty a test stage (Priority: P1)

Before seeding, the coordinator empties a test stage. One account stays, a verified staff account
named by the SHA-256 of its email, with its sign-in methods, passkeys and staff role; everything
else goes, the queued jobs and the uploaded files included. A dry run counts first and changes
nothing.

**Acceptance Scenarios**:

1. **Given** a stage with data, **When** the reset runs with the stage's own name and the kept
   account's email hash, **Then** every other account and every workspace, house, guide, stay,
   business, access, code, purchase, statement, payout, session, security event and message is
   gone; the kept account, its sign-in methods, passkeys and staff role remain, and so does the
   admin log.
2. **Given** the same stage, **When** the dry run runs, **Then** it prints what the reset would
   delete per table and nothing changes.
3. **Given** the production stage, a stage name that doesn't match the stage it runs on, no stage
   name, or a kept email whose account is missing, unverified or not staff, **When** the reset
   starts, **Then** it stops before touching anything.
4. **Given** a reset that fails halfway, **When** it stops, **Then** nothing was deleted.

### Requirements

- **FR-C01**: A reset command MUST delete a stage's data in one transaction, users included. It
  keeps one account, named by the SHA-256 of its lower-case email (an email typed in the command
  would stay in AWS's records of the task), with its sign-in methods, passkeys and staff role, the admin
  log and its guard (R3) and the network's settings row. It never deletes the migrations' record.
- **FR-C02**: The reset MUST refuse production, a deployed stage that doesn't name itself, a run
  whose typed stage name differs from the stage it runs on, and a kept account that is missing,
  unverified or not staff.
- **FR-C03**: The reset MUST print what it deleted, as table names and row counts only, never the
  kept email. Its dry run prints the same counts and changes nothing.
- **FR-C04** (design D4, reviewed by the auditor): the reset runs as a one-off task of the worker
  while the worker service runs no task. After the commit it deletes every file under `uploads/`,
  `transcripts/` and `media/`; the buckets' other objects stay. Its list permission on the uploads
  bucket is limited to those prefixes and exists on non-production stages only. The dry run counts
  files per prefix and says whether a bucket keeps old versions of deleted objects. In the job
  queue it deletes the jobs waiting, retrying or running, and keeps the schedules.
- **FR-C05** (design D4, reviewed by the auditor): the real run needs `--confirm
  <stage>-<rows>-<objects>`, as the dry run prints it, and refuses, before deleting anything, a
  confirmation for another stage or counts that moved by more than 10 % or 50, whichever is larger.
  The transaction may run for 5 minutes.

## Part D: the stay's days in Check-in (item 17)

Approved 2026-12-21 with drawing `1-inicio-guia`.

- **FR-D01**: On a stay's guide, before and during the stay, the Check-in row's second line MUST
  read the stay's days and times, «14 dic, 15:00 → 17 dic, 11:00», in the guide's language. Without
  a stay it keeps the house's times.
- **FR-D02**: The Check-in sheet MUST show «Entrada, desde las 15:00» over «Lunes 14 de diciembre»
  and «Salida, hasta las 11:00» over «Jueves 17 de diciembre» for a stay, without the house's time
  cells; without a time the label is «Entrada» or «Salida» alone.
- **FR-D03**: The «Tu estadía» card MUST go, with its text key. The host's preview shows the same
  row and sheet with a sample stay.

## Part E: platform icons in the calendar (item 16)

Approved 2026-12-21 with drawing `5-calendario`; the founder supplied the Airbnb and Booking.com
files. ADR-0011 records them (amendment 2026-12-21).

- **FR-E01**: Every stay in the host's calendar (the timeline, one house's month, the phone list
  and «Próximas estadías») MUST show its platform's icon first: Airbnb's or Booking.com's file, or
  a neutral house for Vrbo, direct stays and any other channel. The platform's name MUST also be
  there as text or in the link's name, never the icon alone.
- **FR-E02**: One house's month MUST draw each stay's nights as one continuous bar per week, the
  icon first, «Name · N huéspedes», the marks at the end, in lanes so stays never cover each
  other. A stay that leaves the day another arrives shares its lane.
- **FR-E03**: The legend MUST name the platforms («Airbnb», «Booking.com», «Vrbo, directas y otros
  canales») above the marks.
- **FR-E04**: On a phone each entry MUST read «Llega Ana» over «Airbnb · Loft Escazú».
- **FR-E05**: «Próximas estadías» MUST read «24–28 dic · Daniel» over «Airbnb · 2 huéspedes», with
  the stay's own times only when they differ from the house's. Its source line («Sincronizado
  desde Airbnb», «Agregada a mano») goes, with its text keys.
- **FR-E06**: Stays added by hand, whose channel is stored as "Direct", MUST read «Directa» in the
  calendar and its channel filter, as they already did in «Próximas estadías».

## Part F: a block's page (drawing 2-bloques)

Approved 2026-12-21 with drawings `2-bloques-celular` and `2-bloques-computadora`.

- **FR-F01**: A block's page MUST show the host's text, photos, facts and places in the host's
  order, then «Paso a paso» with every step of the block in one numbered list: the number, the
  step's title and line, and its photo small at the right.
- **FR-F02**: Videos MUST sit under «Video» («Videos» for more than one) and PDFs under
  «Documentos», each PDF as a badge, its title, its size when known and «Abrir».
- **FR-F03**: Every block's page MUST end with the «¿Te queda una duda? / Pregúntale al
  asistente» card, which opens the chat once the page script runs, then «Más de la guía»: the next
  three blocks of the home, starting over at the first, never the block itself.
- **FR-F04**: The Wi-Fi block MUST open with the network and the password rows, each with its copy
  button, as in the home's Wi-Fi sheet; the big «Copiar contraseña» button goes, with its texts.
- **FR-F05**: From 64rem a block with videos or documents MUST show two columns: the text, photos
  and steps at the left; the videos, documents, the assistant and «Más de la guía» at the right.
  A block without them puts its photos at the right. The opening text and the photo after it MUST
  share one card, side by side.
- **FR-F06**: A block's photo MUST be a band (2:1 on a phone, 3:1 from 48rem, 4:1 from 64rem), so
  the content starts higher.
- The drawings show a video's length («1 min 20 s»). It is not stored, so it is left out.
- The emergency page keeps its own order (audit S9): it does not use these groups.

## Part G: the media sweep can list its files (audit finding, 2026-12-21)

Deleting a media prefix lists it first, and S3 refuses that list without `s3:ListBucket` on the
bucket, which neither the worker nor the API had; the API could not delete media either. So the
daily retention job stopped at its first media step and skipped every rule after it, and a staff
photo's files stayed after its removal.

- **FR-G01**: On every stage, production included, the worker and the API MUST be able to list the
  media bucket under `media/` only, and the API MUST be able to delete under `media/`.
- **FR-G02**: Each rule of the daily retention job MUST run on its own: one that fails does not
  stop the others, and the run then fails naming the failed rules, so it is retried and seen.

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
- **SC-005**: After a reset, zero rows remain outside the kept account's own rows, the admin log,
  the network's settings and the migrations' record.
- **SC-006**: The browser tests check the stay's days in the Check-in row on a guest's guide and
  in the host's preview, in both languages.
- **SC-007**: The browser tests check the icon and the platform's name on a bar, a phone entry and
  the legend, and that a stay across two weeks shows as two bars in one house's month.
- **SC-008**: The page tests check the order of a block's parts, the assistant card and «Más de la
  guía»; the browser tests open a block page on a phone and a computer with no axe violations.

## Assumptions

- Item 9 is fixed by FR-A01 and FR-A02 unless the founder's answer shows another cause. If it does,
  the cause gets its own requirement here before the review.
- No dependency, migration, permission or guest-data change. FR-B01 removes a field from a guest
  response; the guide deployed with this PR doesn't read it.
