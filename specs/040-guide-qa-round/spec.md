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
| G | audit finding | The media sweep can list and delete its files on every stage | 003 R9; 027 retention |
| H | 3-codigo-reserva, 4-compartir (design D2) | One fixed link per house: an Airbnb reservation opens it; without a reservation it shows only the house's name, photo, area and Emergencias; Compartir gets one automatic message and a «Reservas» list | 004 FR-019 to FR-044, SEC-01; 028 R9 (the property link's code); 038 FR-022 to FR-026 |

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
  guardada de las …». On 2026-12-21 the founder confirmed the map loads on their iPhone on staging
  at c7fac57, so the fix is confirmed. They didn't say whether that banner was there when it
  failed before, so the original cause stays unconfirmed.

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

## Part H: one fixed link per house, opened by the reservation (design D2)

The founder approved the drawings `3-codigo-reserva` (without its code form) and `4-compartir`
(without «Si te pide un código…») on 2026-12-21, and option A of design D2. The auditor approved
D2 with conditions (`design-batch-3-review.md`), and C4 (30 devices per stay link) in its addendum.

**Amended 2026-12-27** (founder decision, through the coordinator;
[ADR-0017](../../docs/architecture/adr/0017-two-access-windows-on-a-stay-link.md)): one stay link
now has two access windows. The guide window is unchanged: the guide, its locked fields (revealed
only inside the stay window, 00:00 on the check-in day to 2 hours after checkout), «Llegada», the
blocks, the chat, extras and the stay's dates close 2 hours after checkout. The Benefits window is
new: the discounts list and a business page, the code and its QR, points and purchases, «Avisar de
una compra que falta» and bookings at businesses work from the session's start (before arrival
too) to the end of the day 30 days after checkout in the house's time zone, with the link and the
stay active. After the guide window, the stay link, the house link with `?r=`, and a device that
already had the session get a Benefits-only view. The public example stay keeps its own 24-hour
limits, and its Benefits close with its guide window. This changes US5 scenario 1, FR-H02, FR-H05
and FR-H09.

### User Story 4: An Airbnb guest opens the guide from the automatic message (Priority: P1)

The host programs one message in Airbnb with the house link and Airbnb's «Código de confirmación»
detail after `?r=`. The guest taps it and the guide opens, with nothing to type.

**Acceptance Scenarios**:

1. **Given** an Airbnb stay in the calendar with reference `HM12345678`, **When** a guest opens
   `/g/<house>?r=HM12345678` (any case), **Then** the address bar loses `r`, the guide opens with
   its codes as the stay link would show them, and the device counts against the stay's 30.
2. **Given** a reference that isn't in the calendar yet, **When** the guest opens the link, **Then**
   the page says «Estamos buscando tu reserva…», queues one refresh of the house's calendars, tries
   again after 30 s, 1, 2 and 4 minutes, and then says to open the link later or ask the host for
   the personal link.
3. **Given** a reference of another house, a reference that doesn't exist, or a house without an
   Airbnb calendar, **When** the guest opens the link, **Then** the answer is the same as in 2.
4. **Given** a stay whose link the host revoked, **When** the guest opens the link with its
   reference, **Then** the page is the one of User Story 5.

### User Story 5: The house link alone shows only the house (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a browser without a working session of this house (none, another house's, or an ended
   stay's past its Benefits window), **When** it opens the house link or any guide page, **Then** it
   sees «Abre el enlace que te envió tu anfitrión» with the house's name, photo, area, the language
   menu and Emergencias, and nothing else of the guide; every other page sends it there.
1a. *(2026-12-27, ADR-0017.)* **Given** a browser whose stay session is past the stay's window but
   not past the end of checkout + 30, **When** it opens the house link or any guide page, **Then**
   every page except Benefits and Emergencias sends it to Benefits, only the Beneficios tab remains
   (no Inicio, Extras or Chat), and a banner says «Tu estadía ya terminó. Tus descuentos siguen
   activos hasta el {fecha}.» (en: "Your stay has ended. Your discounts stay active until
   {date}.").
2. **Given** the same browser, **When** it asks the API for the guide, its extras or its Benefits,
   or posts a chat message, **Then** it gets none of the guide's content.

### User Story 6: The host programs one message and follows each stay (Priority: P2)

**Acceptance Scenarios**:

1. **Given** a published house, **When** the host opens Compartir, **Then** «Mensaje automático»
   shows the Airbnb message with the house link and `?r=` followed by the «Código de confirmación»
   placeholder, the four steps to program it and how to test it; the Booking.com and Vrbo tabs say
   to send each stay its personal link, which «Reservas» below gives with «Copiar enlace» and
   «Mensaje» (as built: the tab points there rather than repeating the rows).
2. **Given** the house's upcoming stays, **When** the host reads «Reservas», **Then** an Airbnb
   stay with a reference says «Lista · Abre con el código de reserva» until it opens, and then when
   it opened, on how many devices and how many codes were seen; every other stay keeps «Copiar
   enlace» and «Mensaje».

### Requirements

- **FR-H01**: `/g/<publicId>?r=<code>` and `/g/<publicId>/<lang>?r=<code>` MUST serve the house's
  opening page before any redirect, with `no-store`, `no-referrer` and no third-party request. On
  the guide's other pages `r` stays the Benefits distance. The page's script removes `r` from the
  address bar, keeps the code in the tab's storage while it waits, and posts it to
  `POST guest/stay-sessions/reservation`. The code is never in an API path, a job, a rate-limit key,
  a security event, the admin log or the guide's logs.
- **FR-H02**: The API MUST uppercase the code and check `^HM[A-Z0-9]{8}$` before any lookup, then
  look only in that house for an active stay that isn't a duplicate or a possible block, with that
  reference and a window not yet closed (amended 2026-12-27: whose Benefits have not ended, to the
  end of checkout + 30; the public example stay keeps its guide window); with several, the earliest
  check-in. Past the stay's window, the session it opens is for Benefits only (FR-H05). A found
  stay opens a session exactly as its stay link would (same cookie, device limit, window, «ended»
  notice, confirmation-code switch, revoke and retention), creating the stay's link without an
  actor if it has none. A stay whose link was revoked or replaced gets «Abre el enlace…». A found
  stay replaces any session the device already holds, of this house or another (the last link the
  guest opens wins, as with a personal link); a code not found, or not a code, leaves that session
  alone, and the page then takes the device back to its guide.
- **FR-H03**: A well-formed code not found MUST answer `waiting` with the same status, shape and
  work for every case in User Story 4 scenario 3. It queues a refresh of the house's Airbnb
  calendars through the host's «Actualizar» path (priority 10, the same 5-minute gate per house,
  shared with the host), at most 6 per house per day; the job carries only the calendar's ids.
- **FR-H04**: Reservation lookups MUST be limited to 60 per hour per network address, apart from the
  stay link exchange's 60, on top of the guest routes' 120 per minute. There is no per-house lookup
  limit, so nobody can lock a house's guests out.
- **FR-H05**: The API MUST decide from the session row alone (this house, stay window open, stay
  link active) whether a request gets the guide. The guide data, extras and Benefits routes answer a
  request without such a session with the house's name, photo, area, languages and Emergencias
  (with the host's urgent phone and WhatsApp) only (the guide data) or not at all (the others); a
  chat message needs such a session. Once a device's session stops working, the house link says
  why: «Esta estadía ya terminó…» once the stay's window closed, «Este enlace ya no está activo.
  Pídele uno nuevo a tu anfitrión.» when the host revoked or replaced the link, or the stay was
  cancelled, before that. The stay link's exchange answers the same two notices.
  *Amended 2026-12-27 (ADR-0017):* this gate (`GuestSessions.access`) stays the default for every
  guest route: the guide data, reveals, verification, the chat (read and post) and extras (list and
  requests). Only the Benefits routes (the list, a business, `benefits/me`, missing-purchase
  reports and bookings) use a second gate, `GuestSessions.benefitsAccess`: this house, the link and
  the stay active, and not past the end of checkout + 30 in the house's time zone. So a new route
  fails closed. Past the stay's window and inside the Benefits window, the guide data answers
  `access: "benefits"` (the house view plus the stay's Benefits code, nothing else of the guide),
  `GET session` gives `benefitsUntil` and no stay dates, and «Esta estadía ya terminó…» waits until
  the Benefits end. A stay link opened then, on a new device too, still opens a session; its cookie
  lasts until the Benefits end. A revoked or replaced link, or a cancelled or hidden stay, closes
  Benefits at once too. The 30 devices, the rate limits and the TV's QR (the current stay only) do
  not change.
- **FR-H06**: Every guide page and sub-page, the guide data, extras and Benefits routes, the opening
  page and the «Abre el enlace…» page MUST send `private, no-store`, with or without a session. A
  test lists each route and checks both ways.
- **FR-H07**: The guide server MUST forward only the guest session cookie, and only to its own API
  origin.
- **FR-H08**: The service worker MUST keep a full guide page for offline reading only when the guide
  marks it so, never an API response, and MUST drop a house's saved pages and photos when the house
  answers with «Abre el enlace…» (an ended stay included).
- **FR-H09**: The house link MUST no longer show a Benefits code without a session. The guide's and
  Benefits' code is the session stay's own. The rule that picked the house's current stay stays only
  for the host's «Hoy» card. *Amended 2026-12-27:* the session stay's code shows from the booking,
  and after the stay's window until the end of checkout + 30 (FR-H05). A newer stay's link opened in
  the same browser replaces the older session (one cookie), so the newer stay's code wins.
- **FR-H09a**: The host's «Vista previa» MUST open on «Huésped durante su estadía» when its address
  names no view, so a host checking the guide sees all of it. «Cualquiera con el QR de la casa»
  stays one choice away (`view=property`), and every choice writes its view in the address.
- **FR-H10**: A stay link MUST allow at most 30 devices (one constant, which the host's status also
  reads). A TV's own cookie takes none; a phone that scans the TV's QR takes one.
- **FR-H11**: Compartir MUST show «Mensaje automático» (Airbnb, Booking.com and Vrbo tabs), «Enlace
  de la casa» and «Reservas» as in `4-compartir`, without «Si te pide un código…». The Booking.com
  tab says to approve the guide's domain in Booking.com's extranet first. «Pedir un código de
  confirmación» stays as it is (off by default) and adds that Airbnb's automated message can't
  carry those 6 characters, so the host sends them in each booking's chat.
- **FR-H12**: Door codes for Airbnb stays are protected by the house link plus the Airbnb
  confirmation code. This is an accepted risk (`docs/architecture/security.md` §6, ADR-0016): the
  founder accepted it in writing on 2026-12-21, with at most 30 devices per stay.

**Not in this PR.** The public demo stay and what closes it (a low AI cap, no messages to a business
or the host, no real requests, a device limit the public can't use up) come with the seed in PR B,
which creates that stay. Until then no stay link is public.

## Part I: the TV screen (design D3)

The founder approved the drawing `6-televisor` on 2026-12-21: the house QR becomes a private page
for the house's TV, replacing the QR download and the poster. The auditor approved D3 with changes,
then C1 to C4 (`design-batch-3-review.md`). The coordinator chose one pairing per window and
«Quitar» on each screen; the auditor allowed the first pairing without a window on a link that was
never paired.

### User Story 7: A guest scans the TV and the stay's guide opens (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a paired TV and a stay from its check-in time on its check-in day until its checkout
   time, in the house's time zone, **When** the TV shows its page, **Then** it shows the house's
   photo, the white logo, «Escanea para abrir tu guía» and a QR; scanning it opens that stay's
   guide as its stay link would, with no name of the guest anywhere on the TV.
2. **Given** no such stay, an unpublished guide, or a stay that is cancelled, a possible block or a
   duplicate, **When** the TV shows its page, **Then** it shows the photo, the zone, the name and
   «Te damos la bienvenida · Welcome», and no QR.
3. **Given** a photo of the QR taken more than 10 minutes earlier, **When** someone opens it,
   **Then** it opens nothing.

### User Story 8: The host sets up the TV (Priority: P1)

**Acceptance Scenarios**:

1. **Given** a house, **When** the host copies the TV link in Compartir › «Pantalla del televisor»,
   types it in the TV's browser and presses «Usar este televisor», **Then** that TV is paired,
   listed in Compartir with when it paired, and shows its page; a link preview or any other GET
   never pairs.
2. **Given** a link that was already paired once, **When** another browser opens it, **Then** it
   says to press «Conectar otro televisor» in Compartir first; after that press, for 10 minutes, one
   TV or one image-only screen can pair.
3. **Given** five paired screens, **When** a sixth tries, **Then** it can't, even if two try at once.
4. **Given** a listed screen, **When** the host presses «Quitar», **Then** that screen shows no QR
   again; **When** the host presses «Cambiar enlace» and confirms, **Then** the old link, every
   pairing and every open QR stop working, and the new link pairs its first TV without a window.

### Requirements

- **FR-I01**: Each house MUST have at most one active TV link: 16 random base32 characters (80
  bits), shown in groups of four, looked up only by the SHA-256 of its normalised form (no dashes,
  lower case) and kept as vault ciphertext bound to its row so «Copiar enlace» shows it again. It is
  created on the first «Copiar enlace».
- **FR-I02**: Pairing MUST never happen on a GET of the page. The page pairs on the «Usar este
  televisor» form (no script), posted to the API's path on the guide's origin, which answers with a
  redirect back to the page; that page alone sends its referrer to its own origin, so the post
  carries the origin the API checks, as the booking form does (spec 030 D16). A link that was never paired (no screen row,
  active or removed) pairs its first page freely; every other pairing, and any pairing of the image,
  needs the window. A paired browser holds `__Host-guidesk_tv` (32 random bytes, only its hash
  stored; HttpOnly, Secure, SameSite=Strict, 400 days).
- **FR-I03**: The window MUST be stored on the server (`pairing_open_until`, 10 minutes), opened
  only by the host's «Conectar otro televisor» with the same permission and recent sign-in as
  copying a stay link, and closed by the pairing it allows.
- **FR-I04**: A link MUST have at most 5 active screens, counted and inserted in one transaction with
  the link's row locked.
- **FR-I05**: The QR MUST be a ticket, `/t/<ticket>`: an HMAC (a key derived with HKDF from the
  existing secret under its own label; purpose and version inside the MAC; compared in constant time)
  over the screen, the stay and an expiry 10 minutes ahead. The page reloads every 60 s. `/t/` works
  as `/s/`: `no-store`, `no-referrer`, the ticket out of the address bar before any request and
  posted in a body. It opens a session on the stay's link (created without an actor if missing)
  when the screen and its link are still active and the stay is still the TV's, and counts in the
  30 devices and in its own 60 per hour per network address, apart from the stay link exchange's 60
  (the review of PR 150: a group of 10 on the house's Wi-Fi, each with the Airbnb app and a browser,
  must fit, and neither secret can be guessed).
- **FR-I06**: The TV MUST show the stay from its check-in time on its check-in day until its
  checkout time (the stay's times over the house's), in the house's time zone, for an active stay
  that is not a possible block or a duplicate, with the guide published; when two overlap, the
  arriving stay. Never a guest's name or dates.
- **FR-I07**: The page MUST be HTML with `<meta http-equiv="refresh" content="60">` (except while
  it shows «Usar este televisor»), no script and the QR as an inline SVG path. The image `/tv/<link>.png` MUST be 1920 × 1080, the logo with the QR
  or the photo and no text, built from the photo's processed variant, and kept per screen for up to
  60 s. Both answer `no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer` (the
  pairing page `same-origin`, FR-I02) and a CSP without scripts. The guide server sends the link to the API in a POST body, never in a path.
- **FR-I08**: Views MUST be limited to 600 per hour per network address for a valid link and 20 per
  hour for unknown links, then a 429 page.
- **FR-I09**: Compartir MUST show «Pantalla del televisor» as drawn, with «Copiar enlace», «Cambiar
  enlace» (confirmed), «Conectar otro televisor», and each screen's kind (page or image), when it
  paired, when it was last seen (written at most every 10 minutes, the time only) and «Quitar»,
  with how many of the 5 are used. The QR download and the poster go.
- **FR-I10**: Copying, changing, opening the window, each pairing and each «Quitar» MUST record a
  security event naming the house, never the link, a cookie or a ticket.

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
- No new dependency. Migration 0068 adds an index for the reservation lookup. Part G and Part C
  change permissions (the media list everywhere; the reset's list and versioning off production).
  Guest data changes: FR-B01 removes a field the deployed guide doesn't read; Part H gates the guide
  data, extras, Benefits and the chat behind a stay session, and renames the Benefits code field.
