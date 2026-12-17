# Feature Specification: The guide's bar and business map, and the host's Inicio, Compartir and Analítica (038)

**Feature Branch**: `038-guide-bar-host-screens`

**Created**: 2026-12-16

**Status**: Draft

**Input**: User description: "Batch 2, approved by the founder on 2026-12-16 from six pictures («Sí,
apruébalo»). A. Guide: Google Maps, Waze and Uber on each business page; a taller desktop bar whose
menu never moves; «Emergencia» instead of «SOS». B. Inicio, C. Compartir and D. Analítica
redesigned. E. Fixes: «Sesiones abiertas», a workspace pending deletion, a confirmation before
leaving a workspace, the buttons of «Confirma que eres tú», the house data form, and small notes
from the last audit."

## Overview

One batch, one PR, one staging deploy. It changes screens that already exist. It adds no role, no
migration and no third party.

| Part | Screens | Older requirements it changes |
|---|---|---|
| A | Guest guide: every page's bar; business page; «Canjear puntos» | 036b FR-008, FR-018, FR-027, FR-042, GH-3; ADR-0011 |
| B | «Inicio» | 032a FR-006 to FR-009; 035 FR-024 |
| C | A house's «Compartir» | 004 FR-037 to FR-044; 017 FR-019 |
| D | «Analítica» | 010; 032c FR-001 to FR-006; 035 FR-023, FR-027, FR-028 |
| E | Seguridad, Ajustes, Espacio de trabajo, Resumen, the identity dialog | 001 FR-013, FR-027; 036a FR-032 |

## Clarifications

### Session 2026-12-16

Decided by the founder, through the coordinator: the six pictures, and the brief that goes with
them. The pictures set the sizes and colours; the numbers in them are a demo's.

Decisions made in this spec, where the brief or a picture left room:

- **What a guide is missing** (Inicio) names the guide's block («Bienvenida y check-in»), not the
  topic inside it («Cómo entrar», as drawn). The block's score is stored; the topic needs the whole
  guide read again, about ten queries per house.
- **«Próximos 14 días»** shows ten houses at most, in Calendario's order, then a link to
  Calendario. The brief says one row per house, and a workspace can have hundreds.
- **The rest of «Por hacer»** is one line of links under the five rows, each to where that work is
  done: the other questions, the other guides, the payout details.
- **A possible block** is shown and marked as Calendario marks it, and no longer counts as an
  arrival: not in «Llegan hoy», the next arrival or the next day with arrivals (auditor,
  2026-12-16). A booking that comes through two calendars counts once, as in Calendario.
- **Adding a passkey** goes by the identity step, however old the sign-in is (founder, 2026-12-16:
  «Sí, agrégalo»). Until now it also needed a sign-in of the last day (FR-054).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A guest reaches a business, and the guide's menu stays put (Priority: P1)

A guest opens a business from «Beneficios», sees where it is, and opens the way there in Google
Maps, Waze or Uber. On a computer the menu stays in the same place on every page, and the button for
emergencies says «Emergencia».

**Why this priority**: guests see it, and it is how they get to the businesses that pay for Guidesk.

**Independent Test**: open a published house's guide at 390 and 1440 px, go through every page, and
open a business with a pin, one with only an address, and one with neither.

**Acceptance Scenarios**:

1. **Given** a business with a pin, **When** the guest opens its page, **Then** Google Maps, Waze and
   Uber sit under the map in the «Dirección» card, and there is no «Cómo llegar» pill.
2. **Given** a business with an address and no pin, **Then** only Google Maps and Waze show.
3. **Given** a 1440 px window, **When** the guest goes from Inicio to Beneficios, a business, Extras
   and Emergencia, **Then** each destination stays at the same place, to the pixel.
4. **Given** a phone 320 px wide, **Then** the bar shows its controls whole, with no sideways scroll.

---

### User Story 2 - A host knows what to do today (Priority: P1)

A host opens Inicio and sees, without opening anything else, what is urgent, which questions repeat,
which guides are incomplete, who arrives and leaves, and how each house is doing.

**Why this priority**: it is the first screen of every session.

**Independent Test**: sign in as owner, admin and invitado in a workspace with requests, repeated
questions, incomplete guides and stays; then in a new one.

**Acceptance Scenarios**:

1. **Given** three waiting requests for the same extra, **Then** the first row of «Por hacer» says
   how many, of what, and when the first one expires, in amber.
2. **Given** more than five tasks, **Then** five rows show and the line under them links to the rest.
3. **Given** an invitado, **Then** no money shows and the payout task doesn't either.
4. **Given** a new account, **Then** the first steps come first and no empty card follows.
5. **Given** 300 houses, **Then** Inicio answers with the same number of queries as with one.

---

### User Story 3 - A host shares the guide (Priority: P2)

A host opens a house's «Compartir» and finds, in order, the house's link with its QR in view, each
stay's link, and the message to program in their booking platform.

**Why this priority**: sharing is what makes a guide useful; today the screen buries it in text.

**Independent Test**: open «Compartir» of a published and an unpublished house as owner and invitado.

**Acceptance Scenarios**:

1. **Given** a published house, **Then** the QR on the page is the house's own and opens its guide.
2. **Given** «Descargar QR», **When** it opens, **Then** it offers PNG and SVG.
3. **Given** a stay row, **When** the host copies its link, **Then** today's identity step, lock
   notice and confirmation code all behave as before.
4. **Given** an invitado, **Then** they see the house's link, the QR and the message, and no stays.

---

### User Story 4 - A host reads their numbers (Priority: P2)

A host opens Analítica, picks a house and a period beside the title, and reads four numbers, one
chart and what is behind them.

**Why this priority**: it shows the host what the guide gives them; it changes no data.

**Independent Test**: open Analítica as owner and invitado, with and without data, with a mouse and
with a keyboard.

**Acceptance Scenarios**:

1. **Given** the chart, **When** the host hovers it or moves with the arrow keys, **Then** the day
   and its number show.
2. **Given** an invitado, **Then** the fourth tile is purchases, not earnings.
3. **Given** more than eight topics, **Then** eight show on a computer, and a button shows them all.

---

### User Story 5 - A host's account screens say the truth (Priority: P1)

A host who signed in days ago sees their open sessions and can close one. A host whose workspace is
waiting to be deleted reads that, and can restore it.

**Why this priority**: both screens fail today, one of them in silence.

**Independent Test**: use a session older than a day, and a workspace pending deletion, on desktop.

**Acceptance Scenarios**:

1. **Given** a sign-in three days old, **Then** «Sesiones abiertas» lists the sessions.
2. **Given** the list fails to load, **Then** it says so, with «Reintentar».
3. **Given** a workspace pending deletion, **When** its owner opens Inicio or Ajustes, **Then** they
   read until when they can restore it, with a way to do it.
4. **Given** «Salir del espacio», **Then** the host confirms before leaving.

### Edge Cases

- A house name of 60 characters at 1024 px, in Spanish and English: it is cut with an ellipsis in
  the bar, and the destinations stay centred.
- A guide in one language: no language button; the destinations stay where they are.
- A house without Beneficios or without Extras: fewer destinations, the same on all its pages.
- A business with a pin and no address, and the reverse.
- Waiting requests for different extras: «Aprobar 4 pedidos».
- A question whose text has expired: it counts, and never takes a row of «Por hacer».
- A stay with no guest name: the row shows guests and channel only.
- A stay that starts before today and ends after the 14 days: its bar is cut on both sides.
- Two houses in different time zones: each one's «hoy» is its own.
- No opens in the period: the chart's empty state; one day only: a single marked point.
- A removed house in Analítica: today's note and choice stay.

## Requirements *(mandatory)*

### Functional Requirements

**A. The guest guide**

- **FR-001**: A business page MUST show Google Maps, Waze and Uber as the house's map does, inside
  the «Dirección» card: under the map, or under the address when there is no map. Uber only with a
  pin. The «Cómo llegar» pill goes; Instagram and TikTok stay.
- **FR-002**: The three links MUST be built on the server from the business's pin, or its address,
  and carry nothing about the guest, the stay or the house.
- **FR-003**: In «Canjear puntos», each shop's «Cómo llegar» MUST lead to the address on its
  business page.
- **FR-004**: «Se reserva mientras tu código vale» MUST sit next to the WhatsApp button.
- **FR-005**: From 1024 px the bar MUST be 72 px tall and white: the house's name on the left (20 px,
  bold), the destinations centred, language and emergency on the right. Its sides line up with the
  page's cards.
- **FR-006**: From 1024 px the destinations MUST NOT move between pages. The bar always shows the
  house's name; a sub-page's back link sits at the top of the page, above its title.
- **FR-007**: Everything that depends on the bar's height MUST follow it: sticky columns, the chat
  panel, the language menu, anchors. The language menu opens under its button.
- **FR-008**: The emergency button MUST say «Emergencia» / «Emergency» wherever it said «SOS», on a
  light red pill with a contrast of 4.5:1 or more.
- **FR-009**: On a phone the language button MUST show the globe and «ES» / «EN», and a sub-page's
  back link the chevron alone. Both keep their full spoken names. Everything fits at 320 px. From
  1200 px the button says «Español» / «English»; from 1024 to 1199 px, «ES» / «EN», so the bar fits
  a long house name (coordinator, 2026-12-16).
- **FR-010**: The host's preview and the public home's drawing MUST show the same bar as the guide.
- **FR-011**: The space before «›» in guest texts MUST NOT break the line.

**B. Inicio**

- **FR-012**: Each tile MUST carry one line of context when there is one: the next arrival; when the
  first request expires (amber); how many different questions; purchases this month. Without it, no
  line.
- **FR-013**: «Por hacer» MUST show one row per task, with icon, title, detail and button, in this
  order: requests to approve, the two most repeated questions, guides to finish or complete, payout
  details. On a phone the whole row is the link.
- **FR-014**: «Por hacer» MUST show five rows at most, and link to every task it leaves out.
- **FR-015**: A guide is a task while it is unpublished or under 100 %. Its row says its score and,
  below 100 %, the block that is most incomplete.
- **FR-016**: «Llegadas y salidas» MUST show today and tomorrow with the guest's first name, guests
  and channel, and then the next day with arrivals, in one line.
- **FR-017**: From 1024 px «Próximos 14 días» MUST show one row per house, read-only, each stay
  linking to its page. Cancelled, hidden and duplicated stays don't show; a possible block is marked.
  A screen reader gets the same stays as a list.
- **FR-018**: «Tus casas» MUST show up to six houses with photo, name, guide state, «ocupada hasta»
  or the next arrival, and the opens of the month; then «Ver propiedades». With no photo, what
  Propiedades shows. When the last two don't fit on one line, each takes its own, without the «·».
- **FR-019**: A new account MUST see the first steps first, and no card without content.
- **FR-020**: Money, purchases and the payout task MUST reach owners and admins only, decided by the
  API.
- **FR-021**: Dates MUST be each house's own. The number of queries MUST NOT grow with the houses.

**C. Compartir**

- **FR-022**: The page MUST be titled «Compartir» and show, in order: «Enlace de la casa» with the
  house's QR, «Enlaces por estadía», and «Mensaje para cada reserva».
- **FR-023**: «Descargar QR» MUST open PNG and SVG. «Crear un enlace nuevo» MUST be in the «…» menu,
  with today's confirmation.
- **FR-024**: A stay row MUST show dates, guest's first name and channel, its state, «Copiar enlace»,
  «Mensaje» and «…». The stay link shows only where it shows today. For an opened link, a line says
  the day a guest first opened it, the devices and the codes seen.
- **FR-025**: «Pedir un código de confirmación» MUST be the last row of that card, as a switch.
- **FR-026**: The message MUST keep its full text, with the language beside its title, and the steps
  to program it in Airbnb, Booking.com and Vrbo, numbered, with the menu names used today.
- **FR-027**: An invitado MUST see what they see today, and nothing more. An unpublished house keeps
  its state.

**D. Analítica**

- **FR-028**: The house and the 7, 30 or 90 days MUST sit beside the title, and stay in the address.
- **FR-029**: Four tiles: opens with the average per day; stays that opened the guide, as a share,
  with how many and the opens per stay; questions answered, with a link to the unanswered; earnings
  with the purchases. Without permission for earnings, the fourth is purchases.
- **FR-030**: The chart MUST be a line with a soft fill, no dot per day, the highest day labelled and
  today dashed as partial. The day and its number show on hover and with the keyboard. «Ver como
  tabla» stays.
- **FR-031**: Below, two columns: the topics (eight on a computer, four on a phone, then «Ver los N
  temas»), and beside them «Red de comercios» and «Extras». Empty states, the removed house's note
  and the UTC note stay.

**E. Fixes**

- **FR-050**: The API MUST list the caller's open sessions without any session key, address or
  device hash, however old the sign-in is.
- **FR-051**: Closing one session, or all the others, MUST go by its id, only for the caller's own,
  and ask for the identity step of the last 10 minutes. This is new: until now the server asked for
  none. Seeing the list asks for nothing (auditor, 2026-12-16).
- **FR-052**: The library's own session endpoints MUST be closed.
- **FR-053**: When a list in «Seguridad» fails to load, it MUST say so, with «Reintentar».
- **FR-054**: A person MUST be able to add a passkey right after confirming who they are, however old
  the sign-in is (founder, 2026-12-16). The identity step stays as it is: within the last 10 minutes,
  and with a passkey or the authenticator app when the account has one. The library's open routes MUST
  be listed in a test, so an update that adds one is reviewed.
- **FR-055**: In a workspace pending deletion, Inicio, Ajustes and each section of Ajustes that
  belongs to the workspace MUST say until when it can be restored, with the way to do it.
- **FR-056**: Leaving a workspace MUST ask for confirmation.
- **FR-057**: The two buttons of «Confirma que eres tú» MUST be 8 px apart.
- **FR-058**: In Resumen, «Cómo entrar» MUST line up with «Wi-Fi», its «(1 código guardado)» MUST NOT
  break, and «Guardar cambios» and «Cancelar» MUST share a line from 768 px.
- **FR-059**: The security log MUST name a device in the reader's language. Styles and comments that
  nothing uses go.
- **FR-060**: New recovery codes MUST add a line to the person's security log and send the email that
  the other factor changes send. Every factor change MUST store the device and the approximate place,
  as sign-ins do: the same columns, kept as long and seen by the same people. The codes MUST NOT be in
  the log, the email or the application's logs. A failed email MUST NOT undo the change or its line,
  and turning on the authenticator app, which gives the first codes, MUST send one email only
  (coordinator, 2026-12-16).
- **FR-061**: A time MUST NOT split across lines («6:54 p. m.»), on any screen or in an email. Where a
  column is narrow, the date and the time take a line each.
- **FR-062**: In the guide's «Mis pedidos y reservas», a request's actions MUST be 12 px apart, also
  when they wrap. In Resumen's edit form, «Código postal» MUST be over its field, in line with the
  one beside it.
- **FR-063**: When a person signs in with a passkey on a browser where they already had a session,
  as the identity step does, the new session MUST replace that one, and no other. Another person's
  passkey MUST NOT close anything.

### Key Entities *(include if feature involves data)*

- **Inicio summary**: the day's tiles with their context, tasks in order with what is left out, the
  movements, the next day with arrivals, the 14-day rows, up to six houses.
- **Open session**: an id, whether it is this one, browser and system, approximate place, last
  activity. Never its key.

No new stored data. No migration.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At 1024, 1280 and 1440 px, in both languages, each destination's position differs by
  0 px between any two guide pages.
- **SC-002**: No changed screen scrolls sideways at 320, 375, 768, 1024, 1280 or 1440 px.
- **SC-003**: Inicio makes the same number of queries with 1 house and with 300, and answers within
  500 ms with 300 houses on the test database.
- **SC-004**: Every task Inicio shows today is still reachable from it in one tap.
- **SC-005**: No accessibility errors on the changed screens (WCAG 2.2 AA, automated), and the chart
  can be read with the keyboard alone.
- **SC-006**: A session of any age up to 30 days sees its list of sessions.
- **SC-007**: The budgets hold: 175 KB per portal route; 15 KB of script, 150 KB per page and 30 KB
  of chat in the guide; the performance job passes.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent actions, or uploads)*

### Threats (STRIDE)

| Threat | Where | Control |
|---|---|---|
| Spoofing | Someone at an open laptop closes the owner's other sessions | The identity step (FR-051) |
| Spoofing | Someone at an open laptop adds a passkey of their own | The identity step, with the second factor when there is one (FR-054) |
| Tampering | A session id of another person | The delete filters by the caller; 404 |
| Information disclosure | Session keys in the page | FR-050, FR-052 |
| Information disclosure | Money or payout state to an invitado | Decided by the API (FR-020, FR-029) |
| Information disclosure | Guest data in a map link | FR-002 |
| Denial of service | A workspace with hundreds of houses on Inicio | FR-021, SC-003 |

### Controls Applied

SEC-05 (sessions listed and revocable), SEC-01 (codes only in the stay view), constitution VI (least
data, roles at the API). Every read runs under the workspace's row security, except purchases, which
Analítica already reads with the system handle.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: Given another person's session id, when a host asks to close it, then the API
  answers 404 and that session keeps working.
- **AC-SEC-002**: Given no identity step in the last 10 minutes, when a host closes a session, then
  the API answers 403 and closes nothing.
- **AC-SEC-003**: Given an invitado, when they read Inicio or Analítica, then the answer has no
  earnings, no purchases count on Inicio, and no payout task.
- **AC-SEC-004**: Given an invitado, when they read «Compartir», then the answer has no stays and no
  guest names.
- **AC-SEC-005**: Given a business page opened from a stay link, then no map link has the stay, the
  guest, the house or a code.
- **AC-SEC-006**: Given a sign-in two days old, when a person adds a passkey without the identity step,
  or with an email code while the account has a passkey or the authenticator app, then the API answers
  403 and adds nothing.

### Official Channels and Optional Guide

No platform is contacted: the steps for Airbnb, Booking.com and Vrbo are text the host follows. The
guide stays optional, and the message keeps saying so.

## Assumptions

- Every member already reads guests' names and stays in Calendario, and the questions in Preguntas;
  showing them on Inicio gives no role anything new. «Compartir» shows stays to owners and admins
  only, as today.
- The purchases of the month are the ones behind the month's earnings, so Inicio and Ganancias agree.
- The «Donde más compran» list stays at five, as the API gives it.
- The partner manual is updated by its own session after the merge.
