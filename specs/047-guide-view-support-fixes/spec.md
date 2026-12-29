# Feature Specification: The guide in Admin, support access fixes, and guest copy (047)

**Feature Branch**: `047-guide-view-support-fixes`

**Created**: 2026-12-28

**Status**: Draft. Part A goes to the auditor before it is built; parts B and C are being built. The
founder closed the list on 2026-12-28 («Lista completa») and approved the drawing and the texts.

**Input**: The coordinator's brief of 2026-12-28 (`next-batch-3.md` in the shared notes), the drawing
`design-view-guide/ver-la-guia.png` («Sí, así», 2026-12-28), and spec 046's drawings 3 and 4
(`design-staff-support/`) for the support fixes.

## Overview

| Part | What changes | Older requirements it changes |
|---|---|---|
| A | «Ver la guía» in Admin → Cuentas → house sheet opens an Admin page with the published guide, read-only, without codes, the Wi-Fi password, the check-in note, chats or guest data | 046 FR-B04 (the house link and `#sin-conteo`) |
| B | Seven faults from the staging check of support access (2026-12-28): the passkey behind the entry dialog, the house page's missing styles, «Agregar propiedad», Extras' tabs, «Probar el chat», the banner, the reason's help text | 046 FR-C30, FR-C31, FR-C34, drawings 3 and 4 |
| C | Guest guide copy in both languages, and «See the steps with photos» only when an arrival step has a photo or a video | 026 FR-002, 028, 044 FR-C01 |

## Clarifications

### Session 2026-12-28

- Q: What does «Ver la guía» show now? → A: The published guide as a guest with a working stay
  link sees it, inside the host preview's phone frame, on an Admin page with a language switch and
  «Editar casa» (drawing, «Sí, así»). No reason or passkey to look: it is what every guest gets,
  without the hidden values. It never counts as an open.
- Q: Why not the house link? → A: Since spec 040 the house link shows only the house,
  «Abre el enlace que te envió tu anfitrión» and Emergencias. The coordinator's brief for 046 assumed
  otherwise; the build followed the brief.
- Q: Which language opens first? → A: The admin's language when the guide has it, else the guide's
  main language (the staging check in Spanish opened /en).
- Q: Which copy changes on the guest page? → A: The table in `next-batch-3.md` item 3, English from
  the founder and Spanish approved by the founder («Sí, así»), applied as written. The bottom tab
  stays «Benefits»/«Beneficios».
- Q: «Tus beneficios Guidesk» and "Your Guidesk Benefits" take two lines at 320 px beside the share
  button, even at 24 px in CI's font. → A: No text change. The title keeps one line from 390 px and
  may take two below it, broken between words, never cut and clear of the button; checked at 320,
  360, 390 and 1280 px in both languages, since many Android phones are 360 px wide (coordinator,
  2026-12-28).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Staff read a client's published guide (Priority: P1)

A Guidesk administrator helping a host opens «Cuentas», the account, the house, then «Ver la guía».
An Admin page shows the guide as guests read it, in the admin's language when the guide has it, with
a switch to the guide's other language. Codes, the Wi-Fi password and the check-in note are hidden;
no chat or guest appears. «Editar casa» starts the support entry for that house; «‹ {house}» goes
back to the house sheet.

**Why this priority**: The 046 button opened a page that shows only the house, so staff couldn't see
what guests read, which the sheet's text promised.

**Independent Test**: With a published house whose codes, Wi-Fi password (shared or not) and
check-in note are set, a stay with a guest name and a chat message, an administrator opens the page:
the guide's blocks show, none of those values is anywhere in the API's answer or the page, and the
house's open counts don't change.

**Acceptance Scenarios**:

1. **Given** a house with a published guide, **When** an administrator opens «Ver la guía», **Then**
   the Admin page shows «Guía de {house}», «Publicada el {date} · {account}», the language switch, the
   card «Es la guía publicada, solo para ver» with its three lines, «Editar casa», and the guide in
   the phone frame.
2. **Given** the admin portal in Spanish and a guide in English and Spanish, **When** the page opens,
   **Then** the guide is in Spanish; «Inglés» shows it in English.
3. **Given** a guide only in English, **When** the page opens in Spanish, **Then** the guide is in
   English and the switch is not shown.
4. **Given** a house whose guide is not published, **When** its sheet opens, **Then** there is no
   «Ver la guía»; a direct address shows «Esta guía no está publicada.».
5. **Given** a host, a business user or a signed-out visitor, **When** they call the route, **Then**
   they get the admin portal's not-found answer.

---

### User Story 2 - Support access works as drawn (Priority: P1)

The founder entered «Casas de prueba» on staging with their passkey and found seven faults (none
saved anything). After this spec: LastPass's passkey picker can be clicked while the entry waits for
the passkey; the house page is drawing 4 (two columns on a computer); «Agregar propiedad» opens the
blank form; Extras shows no «Pedidos» or «Historial» tabs; the preview shows no «Probar el chat»;
the banner with «Salir» stays in view; the reason's help text is muted and regular.

**Independent Test**: The support e2e enters with a virtual passkey, checks the dialog is not modal
while the passkey request waits and modal again after a failure, and checks each of the other six
on the pages.

**Acceptance Scenarios**:

1. **Given** the entry dialog with a reason, **When** «Entrar con mi passkey» waits for the passkey,
   **Then** the dialog stays open but not modal; **When** the passkey fails, **Then** it is modal
   again with the error.
2. **Given** support on a house, **Then** «Datos y fotos», «Guía», the codes and «Clave del Wi-Fi»
   are cards in two columns from 1024 px and one column on a phone, each with its title over its
   muted line, without bullets.
3. **Given** support on «Propiedades», **When** «Agregar propiedad» is chosen, **Then** the blank
   form opens.
4. **Given** support on Extras, **Then** the «Pedidos», «Lo que ofreces» and «Historial» tabs are
   not shown.
5. **Given** support on «Vista previa», **Then** «Probar el chat» is not shown, on a computer or a
   phone.
6. **Given** support on a long page, **When** it scrolls, **Then** the banner and «Salir» stay at
   the top.
7. **Given** the entry dialog, **Then** «Queda en el historial. Si cambias algo, el dueño recibe un
   correo.» is muted and in regular weight, as drawing 3.

---

### User Story 3 - Guests read the founder's copy (Priority: P2)

Guests see «Getting there», «Physical Address», «Your Guidesk Code», «Discount QR code», «Your
Guidesk Benefits» and the new share texts, and the Spanish the founder approved. «See the steps with
photos» shows only when an arrival step has a photo or a video.

**Independent Test**: The guest UI tests read each changed key in both languages; a guide whose
arrival steps have no photo or video has no steps row, and one step with a photo brings it back.

**Acceptance Scenarios**:

1. **Given** a stay guest in English, **Then** «Cómo llegar»'s sheet is titled «Getting there»,
   labels the address «Physical Address» and has no «For the immigration form» line.
2. **Given** the access rows or a code's notes, **Then** «Your access details are also in your
   booking messages.» is gone; the offline page and the confirmation-code form keep it.
3. **Given** the Benefits card and the code page, **Then** they read «Your Guidesk Code», «Discount
   QR code», «Show your QR code before you pay to get a discount», and «One code for every business»
   is gone.
4. **Given** an arrival block with written steps only, **Then** the Llegada sheet has no «See the
   steps with photos» row, and the steps stay reachable from the block's tile in «Your guide».

### Edge Cases

- A guide published, then the house removed: the staff route answers not found.
- The account's workspace closed or deleted: not found, like the guest route.
- A guide whose published version has media not ready: the page shows what the guest page shows.
- The admin's portal in English and a guide only in Spanish: the guide in Spanish, no switch.
- A support access open in another tab: the guide page doesn't use it and isn't changed by it.
- The admin's session needs a new passkey sign-in (12 hours): the admin portal's usual step-up.
- The new titles are longer: the Benefits title keeps one line from 390 px and may take two below
  it, broken between words (checked at 320 and 360 px in CI's wider font).

## Requirements *(mandatory)*

### Part A: the guide in Admin

- **FR-A01**: The house sheet shows «Ver la guía» whenever the house's guide is published, as a link
  to the Admin page in the same tab (the ↗ and «(se abre en otra pestaña)» go: it no longer opens a
  new tab). The sheet's note keeps its second sentence; its first becomes «Se abre la guía
  publicada.» / "Opens the published guide." (the coordinator, 2026-12-28). The property link is no
  longer needed, so follow-up 2 of #158 goes away and the sheet's `guideUrl` is removed.
- **FR-A02**: A new staff read, `GET /api/v1/admin/accounts/{workspaceId}/properties/{propertyId}/guide?lang=es|en`,
  behind `AdminRoute` like every Admin read (staff flag from the database, passkey sign-in within
  12 hours). It answers not found unless the house belongs to that account, the house and the
  workspace are active, and the guide is published. The query is strict: only `lang`; any other
  option (`source`, `view`, a version) is refused (422). The answer is `Cache-Control: no-store`.
- **FR-A03**: It builds the guest page from the published version only, never the draft or another
  version, as the guest route does (`PublishService.content` with `source: "published"` inside
  `GuestContext.run`, then `buildGuestGuide`), scoped by both ids after the check in FR-A02. It is
  the stay view: every block, the Llegada rows, «Cómo llegar», Emergencias, the extras row and the
  Benefits card with the host preview's sample code `EJEMPLO` when the house shows the card (never a
  stay's code), and no «Compartir con tu grupo» row (`share: null`: there is no stay). The guide's
  `publicId` is the preview's placeholder `preview`, never the house link's id.
- **FR-A04**: The answer never carries a hidden value: the guest page never carries a locked code
  (only whether it is set); the staff read then sets `wifi.password` to null (also when the host
  shared it, since `public_value` is stored in clear) and `checkIn.note` to null, as support mode does
  (046 FR-C15, B2), with the same helper. No stay, guest, chat, booking code or stay link is read.
- **FR-A05**: Media are the published version's, with the portal's signed addresses, as the host
  preview uses (the guest media route needs a stay session).
- **FR-A06**: Opening it counts nothing: no `guide_open_daily` row, no guest session, no reveal, no
  chat reply. The Admin page renders the guide inside the preview's same-origin frame, where the
  guide's own script never runs, so the `#sin-conteo` fragment and its check in the guide script are
  removed.
- **FR-A07**: Each successful read writes one admin record, `guide.viewed`, target `property` and the
  house's id, with `{ workspaceId, language, version }` after (the language shown and the published
  version number), in the request's transaction, after the build and before the answer. The action
  list needs no migration (`admin_action_action_format` checks the format only); its history label
  is «Vio la guía publicada de una casa» / "Viewed a house's published guide". Nothing appears in the
  host's security log: staff saw what every guest sees, without the hidden values.
- **FR-A08**: The Admin page (drawing): «‹ {house}» back to «Cuentas» with the account and the house
  sheet open; «Guía de {house}»; «Publicada el {date} · {account}» (the published date in Costa Rica
  time, as the sheet's dates); «Idioma» with the guide's languages as a segmented switch, shown only
  with two languages; the card «Es la guía publicada, solo para ver» with its three lines; «Editar
  casa», which opens the support entry dialog for that house (reason and passkey, 046 FR-C30); and
  the phone frame. Two columns from 1024 px; one column on a phone, the frame last. The frame's
  links follow the host preview's rules (blocks and the home inside it, maps in a new tab, the rest
  inert). The back link's screen-reader name is the sheet's «Volver a {house}»; while loading, on an
  error and on not found the page reuses the sheet's «Cargando la casa…», «No pudimos cargar esta
  casa…» and the preview's «Esta guía no está publicada.», with «‹ Cuentas» back. The Maps Embed
  frame is allowed on this path only, frame-src and no Maps script (ADR-0011, `isMapFramePath`).
- **FR-A09**: The page's address is `/{locale}/admin/accounts/{workspaceId}/properties/{propertyId}/guide`
  with `?lang=`; «Cuentas» takes `?account=` and `?house=` so the back link reopens the sheet.

### Part B: support access fixes

- **FR-B01**: The entry dialog stays open but not modal while the passkey request waits, and is modal
  again when it ends (failure, cancel or the API's refusal), as the step-up dialog since PR #111
  (`modal={!waiting}`). Only these two dialogs call `passkeyStepUp`; a unit test fails if another
  component calls it without passing `modal`.
- **FR-B02**: The support house page is drawing 4: the house's name, then cards in a grid, two
  columns from 1024 px and one below, each card a white surface with its title (semibold) over a
  muted line, no list bullets, the whole card the link for «Datos y fotos» and «Guía». The classes it
  uses are defined in the stylesheet, and a unit test checks that each class `support-house.tsx`
  names exists in `globals.css`.
- **FR-B03**: In support, «Agregar propiedad» on «Propiedades» links to `/{locale}/properties/new/blank`.
- **FR-B04**: In support, Extras shows no tabs («Pedidos» needs orders, which support can't read, and
  «Historial» the same); the title, «Nuevo extra» and the house filter stay.
- **FR-B05**: In support, «Vista previa» shows no test chat: not beside the frame on a computer and no
  «Probar el chat» button on a phone (the assistant-test routes are closed to support, 046 route
  table).
- **FR-B06**: The banner stays at the top of the window while the page scrolls, over the page; the
  phone's top bar and the computer's side menu sit below it, not under it.
- **FR-B07**: The reason's help text in the entry dialog is muted and regular weight, as drawing 3.
- **FR-B08** (rider): the entry counts toward the 10-entries-an-hour limit only after the passkey
  check passes, so a stolen cookie can't use up a staff member's entries (auditor's NIT 1 on #158).

### Part C: guest copy and the steps row

- **FR-C01**: `guest.en.json` and `guest.es.json` change as the table in `next-batch-3.md` item 3:
  `address.title` (en «Getting there»), `address.label`, `benefits.codeLabel`, `benefits.showQr`,
  `benefits.codePageTitle`, `benefits.showAtTill`, `share.body`, `share.warning`, `benefits.title`,
  `benefits.how3`; `address.hint` and `benefits.oneCode` are removed with their uses.
- **FR-C02**: `locked.fallback` is removed from the access rows and the code notes; it stays on the
  offline page and in the confirmation-code form.
- **FR-C03**: The same name everywhere the guest sees the code: `benefits.qrLabel` («QR code of your
  Guidesk Code» / «Código QR de tu código Guidesk») and `share.warningBenefits` («…your Guidesk
  Code.» / «…tu código Guidesk.»), and the QA manual. The bottom tab stays «Benefits»/«Beneficios».
- **FR-C04**: «See the steps with photos» (`checkIn.stepsSectionId`) is set only when the arrival
  block has a step whose photo or video can show. Written steps without one stay reachable from the
  arrival block's tile in «Your guide», which every block but Emergencias has.
- **FR-C05**: The longer titles fit in CI's font (the layout sweep). The Benefits title keeps one
  line from 390 px; below 390 px it takes two lines at most, broken between words, never cut and
  clear of the share button (checked at 320, 360, 390 and 1280 px in both languages).

### Documentation

- `docs/qa/manual/60-equipo.md` (the guide view, the support fixes) and the guest pages of the
  manual that name the changed texts; `docs/qa/README.md`.
- `docs/architecture/security.md`: SEC-27's staff reads gain the guide view and its admin record.

## Security considerations *(part A)*

### What changes

Staff could already read a house's sheet (counts and names only, 046 FR-B02). Part A adds a staff
read of a house's published guide content: the text guests read, the house's address and map, its
Emergencias and contacts, the access method's rows and whether each code is set. Every guest with a
stay link reads the same, so the content is not secret from Guidesk; the hidden values are.

### Assets and controls

| Asset | Control | Test |
|---|---|---|
| Door, gate and lockbox codes | The guest page never carries a locked value (only `set`) | planted codes absent from the answer |
| Wi-Fi password | Set to null after the build, also when shared (`public_value` in clear) | planted password absent, shared and not shared |
| Check-in note | Set to null after the build | planted note absent |
| Stays, guests, booking codes, stay links | Never read: the build takes no stay | planted guest name, booking code and stay-link token absent |
| Chats | Never read | planted chat message absent |
| Draft and older versions | `source: "published"` only | a draft-only text is absent |
| Another account's house | Not found unless the house is in that workspace (one query on both ids, before any read) | another account's house id gives 404 |
| Guide opens and analytics | The API records nothing; the frame runs no guide script | `guide_open_daily` and sessions unchanged |
| Who looked | `guide.viewed` admin record per read | one row per read, with the staff user |

### Threats

- **A non-staff caller** (host, business user, guest, signed out): `AdminGuard` answers not found.
- **A staff member reads another account's guide by changing the ids**: allowed by design (staff
  read every account), but recorded (`guide.viewed`) and never with hidden values.
- **A staff member without a passkey sign-in in the last 12 hours**: 403 `step_up_required`, as
  every Admin read.
- **Residual risk, part A's own**: a code a host typed into guide text, the address or the Wi-Fi
  network name, or showed in a step photo, is visible to staff as it is to guests with a stay link.
  The owner is not told; the `guide.viewed` record shows who read which house and when.
- **Host content shown in Admin**: the guest UI renders no raw HTML; recommendation links are
  http(s) only; the frame opens only allowlisted https hosts (`preview-target.ts`); the portal CSP
  uses nonces, and the page draws no inline style on the server (#154).
- **A cached answer**: `Cache-Control: no-store`.
- **The signed media addresses**: the published version's media only, short-lived, as the preview.

### Tests the audit will look for

1. The planted-value test: codes, the Wi-Fi password not shared and shared, the check-in note, a
   guest name, a booking code, a stay-link token, a chat message and the house link's id never
   appear in the answer, in each guide language.
2. Staff only: a host (owner of that account), a business user and a signed-out caller get 404;
   staff without a recent passkey get 403 `step_up_required`.
3. Not found for an unpublished guide, a removed house, another account's house id.
4. The published version, not the draft.
5. No open counted: `guide_open_daily`, guest sessions, `support_access` and `security_event` rows
   are unchanged after reads; a `source`, `view` or version option is refused.
6. One `guide.viewed` record per read with the staff user, the house and the language.
7. The language: the asked one when the guide has it, else the main one.

## Success Criteria *(mandatory)*

- **SC-001**: Staff can read any published guide of an account in two clicks from the house sheet,
  with no hidden value in the answer (planted-value test).
- **SC-002**: The seven staging faults of 2026-12-28 are gone, each with a test.
- **SC-003**: Every changed guest text reads as the founder's table in both languages, and fits at
  320 px (the Benefits title in two lines at most below 390 px).
- **SC-004**: Screenshots of every changed screen (desktop and 390 px, es and en) match the drawings
  before the audit.

## Assumptions

- No migration: `guide.viewed` is a new value of a text column checked by format only.
- The admin's portal language is the page's `locale`.
- The page's English texts are the coordinator's (the drawing is in Spanish).
