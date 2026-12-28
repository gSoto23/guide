# Feature Specification: The batch after #156 (045)

**Feature Branch**: `045-batch-after-156`

**Created**: 2026-12-28

**Status**: In progress (one PR, one audit, one deploy; the founder closed the list on 2026-12-28,
«lista completa»)

**Input**: The coordinator's brief of 2026-12-28: four changes the founder approved that day, the
access email's design («Sí, así») and three technical follow-ups left after #156.

## Overview

| Part | What changes | Older requirements it changes |
|---|---|---|
| A | The reservation page's «Guía del huésped» no longer says «Sin abrir» under «La abrió el …» | 044 FR-A06 |
| B | The guest guide shows the year on stay and Benefits dates that are not in the current year | 040 item 17, 028, 030 |
| C | The admin portal hides «Portal de anfitrión» from an account with no workspace | 027 FR-006, 033 FR-029, 041 FR-010 |
| D | Adding a business access sends the person an email; «Reenviar correo» while it is pending | 027 FR-027, 029 R2 |
| E | Three technical follow-ups: the seed's purchases just after midnight, a missing guide placeholder, the house page's saved codes in one read | 037, 040, 044 |

## Clarifications

### Session 2026-12-28

- Q: The access email's copy? → A: As the approved design (`correo-acceso.png`, `m.html`): «Ya
  puedes entrar al panel de {comercio}», the role in bold with what it lets the person do (Caja:
  register the guests' purchases; Dueño: see the whole panel), «Entrar al panel», the sign-in note
  and «Si no esperabas este correo, puedes ignorarlo.» Spanish and English (founder, 2026-12-28).
- Q: Which dates get the year? → A: Every date the guest guide shows for the stay or for Benefits:
  the Check-in row and sheet, the code's «Disponible desde», an extra's requested day, the Benefits
  code's last day in every line that names it, the ended-stay notice, and the booking form and the
  guest's bookings. A date in the current year reads as before (founder, 2026-12-28).
- Q: The texts the design doesn't give? → A: After «Reenviar correo», «Le enviamos el correo de
  nuevo a {email}.» ("We emailed {email} again."); an access that stopped being pending, «Este
  acceso ya no está pendiente.» ("This access is no longer pending."), and too many resends use the
  existing rate-limit text; the Dueño line, «Te agregaron con el rol de **Dueño**. Puedes ver todo
  el panel del comercio.»; English translated from the design, with the subject "You can now sign
  in to {business}'s panel" (one rule for every name) and the card's help line "We email them a way
  in, with Google or a code. No password." (coordinator, 2026-12-28, within the approved design).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The host reads the guide card without a contradiction (Priority: P1)

A host opens a reservation whose guide was opened on a link that was later replaced, or a seeded
stay, and reads «La abrió el 21 de diciembre» with only the codes line under it.

**Independent Test**: `apps/portal/test/stay-view.test.ts` draws the card's line for an opened guide
with 0, 1 and 2 devices.

**Acceptance Scenarios**:

1. **Given** a stay whose guide was opened and whose current link has no device, **When** the host
   opens it, **Then** the line reads «Códigos no vistos» (or «Códigos vistos N veces») with no «Sin
   abrir».
2. **Given** an opened guide with 2 devices, **When** the host opens it, **Then** the line reads
   «Abierto en 2 dispositivos · …» as before.

### User Story 2 - The guest sees which year a date is in (Priority: P1)

A guest on the public example guide, whose stay ends next year, reads «22 nov → 22 dic 2027» and
«Válido hasta el 21 de enero de 2028», so the stay doesn't look finished.

**Independent Test**: Unit tests on the date helpers and the pages with the clock pinned; an e2e
with a stay that ends next year (es and en, 320 px with a font as wide as CI's).

**Acceptance Scenarios**:

1. **Given** a stay from 20 to 23 December of the current year, **When** the guest opens the
   guide, **Then** the Check-in row reads «20 dic, 15:00 → 23 dic, 11:00» as before.
2. **Given** a stay that ends in January of next year, **When** the guest opens the guide, **Then**
   the row reads «28 dic, 15:00 → 4 ene 2027, 11:00» and the Check-in sheet «Lunes 4 de enero de
   2027».
3. **Given** a Benefits code whose last day is next year, **When** the guest opens Beneficios,
   **Then** it reads «Válido hasta el 3 de febrero de 2027».

### User Story 3 - Staff without a workspace don't see a link that leads nowhere (Priority: P2)

A Guidesk administrator with no workspace opens the admin portal and sees no «Portal de
anfitrión», which only brought them back to Resumen.

**Independent Test**: `apps/portal/test/admin-frame.test.ts` draws the frame with and without a
workspace; `admin-access.test.ts` reads `hasWorkspace` from `GET /admin/me`.

### User Story 4 - A person added to a business panel learns about it (Priority: P1)

Staff add the partner's cashier on «Agregar persona»; the cashier gets an email with the business,
the role and «Entrar al panel», and staff read «Acceso agregado. Le enviamos un correo a …». If the
email got lost, staff use «Reenviar correo» while the access is pending.

**Independent Test**: `apps/api/test/integration/admin-accesses-email.test.ts` (queued after
commit, language, limits, refusals, logs), the emails package test, the portal access list test and
`e2e/specs/admin-businesses.spec.ts` with the email read from Mailpit.

**Acceptance Scenarios**:

1. **Given** a business in the network, **When** staff add «caja@example.com» as Caja, **Then** one
   email in Spanish reaches it and the screen says «Acceso agregado. Le enviamos un correo a
   caja@example.com.»
2. **Given** a removed access, **When** staff add the same address again, **Then** it is pending
   again and one email is sent.
3. **Given** an address with an account in English, **When** it is added, **Then** the email is in
   English; the answer to staff is the same as for an address with no account.
4. **Given** the address already got 5 access emails today, **When** staff add it to another
   business, **Then** the access is added, no email is queued and the screen says only «Acceso
   agregado.»
5. **Given** a pending access, **When** staff choose «Reenviar correo», **Then** one email is queued,
   the admin log records `access.email_resent` with ids only, and the screen says «Le enviamos el
   correo de nuevo a …».
6. **Given** an active access, a removed one or a business out of the network, **When** a resend is
   asked for, **Then** it is refused and nothing is sent.

### Edge Cases

- An add that fails or rolls back sends nothing: the email is queued only after the change commits.
- A role change, a removal and taking the business out of the network send nothing.
- Accesses that were pending before this change get no automatic email.
- A stay that crosses the year shows the year on the end that is in the other year only.
- The year is the house's, in its time zone, in the page script; around 31 December evening the
  first draw (the server's, in UTC) may show a year that the script then drops.

## Requirements *(mandatory)*

### Part A: the reservation page

- **FR-A01**: In the «La abrió el …» state, the line under it leaves out the device part when the
  current link's device count is 0 and keeps the codes part. With 1 or more devices it is unchanged.

### Part B: years on the guest guide's dates

- **FR-B01**: Every stay and Benefits date the guest guide shows carries its year when it is not in
  the current year, and only then: the Check-in row's two ends and the Check-in sheet's days; the
  code's «Disponible desde»; an extra's requested day; the Benefits code's «Válido hasta el»,
  «Venció el», «Canjéalos antes del»; the notice «Tus descuentos siguen activos hasta el …»; the
  booking form's days and its «Hasta el …» line, its date error, and the guest's bookings.
- **FR-B02**: The current year is the house's (its time zone) in the page script, and the
  server's (UTC) when the server draws the page; the host's preview follows the same rule.
- **FR-B03**: The Check-in row breaks only between its two ends, never inside one, so at 320 px in
  a font as wide as CI's it reads as two whole ends; the script stays within its 15 KB budget.

### Part C: the admin portal

- **FR-C01**: `GET /api/v1/admin/me` returns `hasWorkspace`: whether the account belongs to a
  workspace, with the same rule as `/me`'s `memberships`.
- **FR-C02**: The admin frame shows «Portal de anfitrión» in the sidebar foot and under «Más» only
  when `hasWorkspace` is true.

### Part D: the business access email

- **FR-D01**: Adding an access, and reopening a removed one, queues one email to its address through
  the outbox once the change has committed, unless the business is out of the network or a limit
  stops it. No token: the button goes to `{PORTAL_URL}/{locale}/provider/sign-in` and the email
  match stays the access rule.
- **FR-D02**: The email's copy follows the approved design (Clarifications), in the recipient's
  saved language when the address has an account, otherwise Spanish.
- **FR-D03**: Limits, counted on add and on resend: 5 access emails per address per day, 20 per
  staff member per hour; and 3 resends per access per day. On add, a limit stops only the email.
- **FR-D04**: The add's answer says whether an email was queued (`emailSent`); the screen reads
  «Acceso agregado. Le enviamos un correo a {email}.» or only «Acceso agregado.». Nothing in the
  answer depends on whether the address has a Guidesk account.
- **FR-D05**: `POST /api/v1/admin/businesses/:businessId/accesses/:accessId/resend`, staff only with
  the same passkey confirmation as the other access writes: a pending access of a business in the
  network gets one email; an active, removed or blocked one is refused (409 `access_not_pending`)
  and an access of another business is 404. A limit answers 429 `rate_limited`.
- **FR-D06**: «Reenviar correo» is the first item of the row's «…» while the access is pending and
  the business is in the network; afterwards the screen reads «Le enviamos el correo de nuevo a
  {email}.»
- **FR-D07**: The admin log records the resend as `access.email_resent` with ids only, and the
  business history names it. No email address reaches the admin log, an app log or an event.
- **FR-D08**: The access card's help line reads «Les enviamos un correo para entrar, con Google o
  con un código. Sin contraseña.»

### Part E: technical follow-ups

- **FR-E01**: The seed's purchases of today are never earlier than 00:05 in Costa Rica (so a device
  time up to 4 minutes earlier stays on today), and a run just after midnight still has purchases
  today (`seed.test.ts`). In the first minutes after midnight those few purchases sit minutes ahead
  of the seed's clock.
- **FR-E02**: The guide's script texts keep `{date}` in `notice.benefitsOnly`, as for its other
  dated texts, so its tests print no missing-value error.
- **FR-E03**: The house page's saved codes per empty slot come from one read, not reads at once on
  one transaction.

### Documentation

- **FR-F01**: `docs/qa/README.md` and `docs/qa/manual/60-equipo.md` say that «Agregar persona» sends
  an email and how to resend it, and that «Portal de anfitrión» only shows with a workspace.

## Success Criteria *(mandatory)*

- **SC-001**: No reservation shows «Sin abrir» under «La abrió el …».
- **SC-002**: A date in another year always shows it, in Spanish and English, and no date in the
  current year does; the Check-in row never breaks inside an end at 320 px.
- **SC-003**: An administrator with no workspace has no link that leads back to where they are.
- **SC-004**: Every new or reopened access of a business in the network gets one email within the
  limits, and staff can resend it while it is pending.

## Assumptions

- The access email's English copy is a translation of the approved Spanish design.
- The resend's confirmation and refusal texts follow the existing team invitation pattern.
- The public example guide's stay dates are data; nothing here changes them.
