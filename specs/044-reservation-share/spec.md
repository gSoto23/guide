# Feature Specification: The reservation page, the partners' feedback, and sharing the guide with the group (044)

**Feature Branch**: `044-reservation-share`

**Created**: 2026-12-27

**Status**: In progress (one PR, one deploy; the founder approved images 1 to 3 and the share
sheet of image 4 on 2026-12-27)

**Input**: The coordinator's brief of 2026-12-27 after the partners' first week, with the auditor's
conditions and the coordinator's decisions on them: the host's reservation page redrawn (images 1
and 2), four pieces of partner feedback on the interview and the location (image 3), a row in the
guest guide to share the stay's link with the group (image 4), the follow-ups left after #155, and
the iPhone map in the «Cómo llegar» sheet.

## Overview

| Part | What changes | Older requirements it changes |
|---|---|---|
| A | The reservation page: a header with where the stay stands, one dates card with the booking code, extras with «Aprobar», the guest guide's state with «Copiar enlace» and «Mensaje», the Benefits code card; two columns on a computer | 018 (the stay page), 036a (stay links on the page), 039 (stay page details) |
| B | The interview's Wi-Fi as one question; the entry code as one choice whose label follows it; codes saved in the interview reach the guest; «Usar mi ubicación actual» and «Usar enlace»; a shared Google link with no point gets its own answer | 020 FR-001/FR-002, 022, 026 FR-017/FR-021, 036b (Llegada reads the house's codes) |
| C | «Compartir con tu grupo» in the guest guide: the device's own stay link, to the people travelling together | 028 (stay links), 040 FR-H05, ADR-0017 |
| D | Follow-ups after #155: the guest routes listed by their gate, the stay-windows matrix completed, a Benefits-only first open not counted, the unused code-extension pieces removed, the guide editor's flaky sweep | 040, ADR-0017 |
| E | The map in the «Cómo llegar» sheet loads on iPhone Safari | 036b AC-SEC-004 |

## Clarifications

### Session 2026-12-27

- Q: Who may share the link? → A: A device whose guide session was opened by the stay link or by
  the reservation code. A TV session, or one of unknown origin, gets the same 404 as an unknown
  house and sees no row. Opening the stay link or `?r=` again raises an unknown or TV origin; the
  TV never lowers one. No backfill (coordinator).
- Q: A house that already has a gate code, a keybox code or a Wi-Fi password saved outside its
  house slot? → A: Option (a): the house page offers «Usarlo en la llegada» when there is exactly
  one such field; with several it links to «Campos protegidos». No data migration (coordinator).
- Q: A door code and «Otro»? → A: Saving one in the interview also leaves a block in its section's
  draft that names the field, so guests see it after the next publish. «Campos protegidos» marks
  set fields guests can't reach yet: «Tus huéspedes no lo ven todavía» (coordinator).
- Q: The security-log event for a shared link? → A: Yes, without the URL (coordinator).
- Q: The example stay? → A: It shows the row (its link is public) (coordinator).

### Session 2026-12-28

- Q: A stay that crosses the year makes its Extras row print both years («28 dic 2026 – 1 ene
  2027»), one more line at 1024 px in CI's font. → A: Keep both years; the layout check allows that
  one line (24 px) only when the stay's dates fall in different years and keeps 180 px on every
  other day, so it passes whatever day it runs (CI failed on 2026-12-28 without it; coordinator).
- Q: On Beneficios the share row pushed the first business below the first screen at 390 px
  (V1-09). → A: Option A: a compact «Compartir» beside the title opens the same sheet, so the
  businesses stay on the first screen; Inicio keeps the full row (founder, 2026-12-28).
- Q: CI's Linux font is about a fifth wider than a phone's, and «Guidesk Benefits» took two lines
  at 320 px even at the smaller size. → A: The title then goes down 2 px at a time to 24 px
  (1.5rem). Since spec 047's longer titles, it keeps one line from 390 px and may take two below
  it, broken between words, never cut and clear of the button; the check covers 320, 360, 390 and
  1280 px in both languages (coordinator, 2026-12-28).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The host sees where a reservation stands and acts on it (Priority: P1)

A host opens a reservation and sees, at a glance, who is coming and when, whether the guest has
opened the guide, what extras wait for an answer, and the Benefits code; they copy the guide's link
or send it in a message without leaving the page.

**Independent Test**: Open an upcoming stay, a stay in the house today, an Airbnb stay with no name
and an ended one, in Spanish and English, at 390 px and 1280 px: the header, the dates card, the
extras, the guide card and the code card read as in images 1 and 2, in their order on a phone, and
axe reports nothing.

**Acceptance Scenarios**:

1. **Given** a stay arriving in 3 days, **When** the host opens it, **Then** the header shows the
   guest's name, the house, the guests and the channel, and «Llega en 3 días», counted in the
   house's time zone.
2. **Given** a stay with no guest name from Airbnb, **When** the host opens it, **Then** the title is
   «Reserva de Airbnb» and the button reads «Agregar nombre».
3. **Given** a pending extra, **When** the host taps «Aprobar», **Then** it moves to the approved
   total without a reload.
4. **Given** a stay whose window closed, **When** the host opens it, **Then** the guide card reads
   «Cerrada», says its link only opens Benefits until the date, and has no buttons.

### User Story 2 - The interview saves the Wi-Fi and the codes where guests read them (Priority: P1)

A host answers «¿Cuál es el Wi-Fi de la casa?» and «¿Con qué código entran?» in the interview; the
guest's Llegada and Wi-Fi blocks offer what they typed, and the house page no longer says it's
missing.

**Independent Test**: Through the interview, save a door code, a gate code, a keybox code, the
Wi-Fi and an «Otro» code; then a guest with a stay link sees each one (e2e
`interview-codes.spec.ts`).

**Acceptance Scenarios**:

1. **Given** the Wi-Fi question, **When** the host opens it, **Then** «Nombre de la red» holds the
   house's network and «Contraseña» is empty, with «Mostrar».
2. **Given** the entry question, **When** the host picks «Portón», **Then** the field reads «Código
   del portón»; there is no «Nombre (opcional)» and no «Clave».
3. **Given** a keybox code saved in the interview, **When** the house had no access method, **Then**
   it becomes «Caja de llaves»; with a gate code too, «Portón y caja de llaves»; «En persona» and
   «Recepción» never change.
4. **Given** a door code saved in the interview, **When** the host opens «Campos protegidos»,
   **Then** it reads «Tus huéspedes no lo ven todavía» until the next publish.
5. **Given** a shared Google link that names a place but carries no point, **When** the host pastes
   it, **Then** they read «Ese enlace no trae el punto exacto. Abre el mapa y toca dónde está la
   casa.»

### User Story 3 - The guest shares the guide with the people travelling with them (Priority: P2)

Whoever made the booking taps «Compartir con tu grupo» and sends the stay's link; every phone opens
the same stay, with the same Benefits code, so everybody's purchases add to the same points.

**Independent Test**: A stay-link session opens the sheet, copies the link, and a second device
opening it sees the same Benefits code (e2e); a TV session, the house link and offline show no row.

**Acceptance Scenarios**:

1. **Given** a session opened by the stay link, **When** the guest opens the sheet, **Then** it shows
   «Compartir» (where the browser can share), «Copiar enlace» and the warning that the link also
   opens the Wi-Fi and the house's codes.
2. **Given** the house asks for a confirmation code, **When** the sheet opens, **Then** it says the
   others will need it; the shared text never holds it.
3. **Given** Benefits-only mode, **When** the sheet opens, **Then** its texts speak of the discounts.

### User Story 4 - The map in «Cómo llegar» loads on iPhone (Priority: P2)

A guest on iPhone Safari opens «Cómo llegar» and sees the map, as on the «Llegada» page.

**Independent Test**: In WebKit, the request to Google's embed carries the guide's origin as its
referrer when the sheet opens and when the page comes back online (Google stubbed).

### Edge Cases

- A stay that starts or ends around midnight in the house's time zone counts its days there, not
  in the host's (Costa Rica and Madrid tested).
- Two writes to the same house slot at once make one field: the row is locked for the write.
- A slot can only ever hold a field of its own kind (the database refuses anything else).
- The network alone, with no password saved, is refused: the question asks for both.
- A link replaced with «Cambiar enlace» stops sharing on the old device; a cancelled stay, a revoked
  link and the end of the Benefits window give the same 404.

## Requirements *(mandatory)*

### Functional Requirements

**Part A: the reservation page** (images 1 and 2)

- **FR-A01** The header shows the guest's name (or «Reserva de {channel}» with «Agregar nombre»), a
  line with the house, the guests and the channel, and a pill: «Llega en N días», «Llega hoy», «En
  la casa · sale en N días», «Sale hoy», «Terminó el D mmm» or «Cancelada», counted in the house's
  time zone. On a phone the title takes the whole width.
- **FR-A02** One card holds arrival, nights and departure with their times, and the booking code
  with «Copiar» when there is one.
- **FR-A03** Extras: waiting ones first, the first with a filled «Aprobar» (one filled button per
  view, spec 035 R13) and the others outlined; «Ver en Extras»; the approved total stays. None: one
  muted line.
- **FR-A04** «Guía del huésped» says the guide's state in plain words and offers «Copiar enlace» and
  «Mensaje» through the Share screen's own routes and components (the identity check included).
  After the stay's window: «Cerrada», «Su enlace solo abre Beneficios, hasta el …», no buttons.
- **FR-A05** «Código de Beneficios» as drawn, with every state it had (missing pin, expired,
  revoked, the members who can't manage).
- **FR-A06** On a computer two columns (1.45fr / 1fr); on a phone: dates, waiting extras, guide,
  code, then extras when none wait.

**Part B: the partners' feedback** (image 3)

- **FR-B01** The interview asks the Wi-Fi once: «Nombre de la red», prefilled with the house's
  network, and «Contraseña». Skipping it skips both. Once a password is saved, the same form may
  change the network alone. The house's network counts the «Nombre de la red» topic as covered.
- **FR-B02** The entry code is one choice, «Caja de llaves», «Puerta», «Portón», and the field's
  label follows it («Código de la caja de llaves»). No «Nombre (opcional)», no «Clave». The same
  wording in «Campos protegidos» and in the step that offers to save a code found in an answer,
  where «Otro» asks «¿Para qué es?».
- **FR-B03** «Usar mi ubicación actual», with «Usa tu ubicación actual solo si estás en la casa.»,
  and «Usar enlace» beside the link field, laid out as image 3.
- **FR-B04** The pages with the location picker are opened with a full page load, so their own
  Permissions-Policy and CSP apply; a test fails when a client link points to one.
- **FR-B05** A gate code, a keybox code or a Wi-Fi password saved in the interview goes to the
  house's slot through `POST …/house/code`: owners and admins with a recent sign-in and a second
  factor where the workspace needs one; anyone else gets 404. The slot is named, never a field id;
  a filled slot's field is updated, an empty one gets exactly one new field; the access method is
  derived on the server (FR-B06); a Wi-Fi password keeps its visibility and a new one is private;
  the arrival note's code warning is kept; the value goes nowhere but the encrypted field.
- **FR-B06** The access method follows a saved code only when it is empty or the other half of
  «Portón y caja de llaves»; «En persona» and «Recepción» never change.
- **FR-B07** A house with a gate code, a keybox code or a Wi-Fi password saved outside its slot
  sees on its house page «Tienes un código de la caja de llaves guardado que tus huéspedes no ven.»
  with «Usarlo en la llegada» (`POST …/house/code/saved`, same guards; the server picks the one
  field); with several, a link to «Campos protegidos».
- **FR-B08** A door code, an alarm code or «Otro» saved in the interview is a protected field with a
  block «{label}: [field]» at the end of its section's draft; guests see it after the next publish.
  One block per code: a door or alarm code saved again changes the field its section's draft
  already names, never a second block («Otro» is always a new field). «Campos protegidos» marks set
  fields guests can't reach, «Tus huéspedes no lo ven todavía», and says what to do: publish when
  the draft names it, «Usarlo en la llegada» in «Datos de la casa» or add it to the guide for a gate
  code, a keybox code or the Wi-Fi password, and add it to the guide otherwise (state from the
  server, no values).
- **FR-B09** A Google Maps link (or a short link's one redirect) that names a place but carries no
  point answers `link_without_point`: «Ese enlace no trae el punto exacto. Abre el mapa y toca dónde
  está la casa.» No billed call, no second redirect.

**Part C: share the guide with the group** (image 4)

- **FR-C01** A row «Compartir con tu grupo» / «Todos suman a los mismos puntos» sits under the
  Benefits card on the guide's home. On Beneficios it is a compact «Compartir» on the title's line
  (image 5, option A), so the businesses keep the first screen above the tab bar (V1-09); its name
  for screen readers is «Compartir con tu grupo», its target at least 44 px, and the title never
  takes two lines for it: where the phone's font leaves no room, the button keeps only its icon,
  then the title drops one size, then 2 px at a time down to 24 px for wider fonts. It shows in the
  same cases as the row. In Benefits-only mode
  (ADR-0017) its texts speak of the discounts: the sheet's title is «Comparte tus descuentos con tu
  grupo» and the shared text «{house}: los descuentos de nuestra estadía.», since the link no longer
  opens the guide.
- **FR-C02** The row opens a sheet with «Compartir» (Web Share; hidden where the browser has none),
  «Copiar enlace», and the warning «Envíalo solo a quienes viajan contigo: también abre el Wi-Fi y
  los códigos de la casa.»; when the house asks for a confirmation code, the sheet says so. The link
  is fetched when the sheet opens.
- **FR-C03** What is shared is the session's own stay link: the property's name, one line and the
  link, never the confirmation code, the Airbnb code or a door code.
- **FR-C04** `POST /v1/guest/share-link` answers the URL only, from the session cookie: the
  session's own active stay link, inside the Benefits window, for a session opened by the stay link
  or the reservation code; one 404 for every refusal; it never creates, revives or touches a link;
  `no-store`; never kept by the service worker or the device; rate limited; a security-log event
  `guide.stay_link_shared` without the URL.
- **FR-C05** `guide_session.opened_by` (`stay_link`, `reservation`, `tv`, or unknown) is set by the
  server from the route that opened the session; the stay link and `?r=` raise an unknown or TV
  origin, the TV never lowers one; no backfill; no new grant.
- **FR-C06** No row without a stay session, on the TV, offline, or when the session may not share.
  The host preview draws it inactive.
- **FR-C07** Nothing widens: 30 devices per link, door-code hours, the confirmation code and the TV
  ticket stay as they are.

**Part D: follow-ups after #155**

- **FR-D01** Every guest route is listed with its gate in a test; a new route without an entry fails
  it. The ungated device lookup is renamed so its callers say they check their own window.
- **FR-D02** The stay-windows matrix covers the media route and verify.
- **FR-D03** A first open that shows Benefits only doesn't count as a guide open.
- **FR-D04** The unused code-extension pieces go (`benefit_code`'s UPDATE grant on
  `extended_until`, its owner/admin update policy and the guard's extension check); the column and
  its data stay.
- **FR-D05** The guide editor's flaky layout sweep (two filled buttons at 1280/1440 px) is explained
  and fixed. *Cause (2026-12-27):* on desktop the editor opens «Bienvenida y check-in», and a block
  with no steps opens its step form (032b FR-006), whose «Guardar paso» was filled; whenever the
  draft had something to publish, «Publicar» was filled too (035 FR-005), against 035 FR-001. On
  main's CI the sweep's guide most likely reached that state when a background job (the fake
  model's translation of the helper's Spanish items, or the first draft its first read starts)
  changed the draft after the helper's publish, which depends on the worker's timing; a house never
  published is in that state from the start. *Fix:* while «Publicar» is filled, the forms inside the editor (steps, recommendations,
  a new block, sharing a block) use the secondary style; the sweep now also checks a guide never
  published at 1280 and 1440 px.

**Part E: the iPhone map**

- **FR-E01** The «Cómo llegar» sheet loads its map by replacing the empty frame with a copy that
  already has `src` and `referrerpolicy`, when the sheet opens and when the page comes back online
  or shows the worker's saved copy. The page's `no-referrer` and the CSP stay; the frame loads only
  when the sheet opens.

### Key Entities

- **House code slot**: `property.gate_code_field_id`, `lockbox_code_field_id`,
  `wifi_password_field_id`, each holding one protected field of its own kind.
- **Guide session origin**: `guide_session.opened_by`, what opened the device's session.

## Success Criteria *(mandatory)*

- **SC-001** Every code kind saved in the interview is visible to a guest with a stay link (after
  the next publish for door, alarm and «Otro» codes), with no second field made for a slot.
- **SC-002** No code value appears in the interview's answers, jobs, model input, session state,
  logs, events or responses (integration test over every table and the job queue).
- **SC-003** The reservation page passes axe at 390 px and 1280 px in both languages.
- **SC-004** A guest's group shares one Benefits code from two devices.
- **SC-005** The «Cómo llegar» map request carries the guide's origin in WebKit.

## Assumptions

- Field labels stored before this spec keep their wording; new fields take the guide's default
  label in its main language.
- The partner's own unreadable Google link is not known yet; the no-point answer covers place-name
  and `ftid` links.
