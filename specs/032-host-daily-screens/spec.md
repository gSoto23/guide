# Feature Specification: Host daily screens (032a)

**Feature Branch**: `032-host-portal-v2`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: "032 Host portal v2, part a: host daily screens (n7a of
docs/plans/commission-network-implementation.md §4 and §5 «032 Host portal v2»; UI plan
docs/plans/commission-network-ui-integration.md H2 Inicio, H3 Propiedades, H5 Propiedad with its
tabs and the property «Ajustes» tab (Q2), H9 Preguntas sin respuesta, H10 Extras y pedidos, §4.4
the final host menu (Q1); conflicts C1, C2, C3, C10, C11, C13; §6 removals). Part b (H4 cleanup,
H6 builder, H7 preview with the test chat, H13, H14) is a later spec."

## Overview

The host portal still opens on screens built before the commission network: a requests list as
the landing page, a property list without the guide's state, a property page without tabs, and
unanswered questions buried in analytics. The pages doc, approved by the founder on 2026-12-08,
redraws the host's daily screens around four jobs: see what needs attention today, find a house
and its guide, answer what the chat could not, and handle extras requests.

This spec builds the first half of the host portal v2 (plan §5 «032 Host portal v2», split as the
plan allows):

- the final host menu (§4.4): Inicio, Propiedades, Estadías, Preguntas, Extras, Ganancias,
  Analítica, Ajustes, with the phone bar Inicio · Propiedades · Estadías · Más;
- **H2 Inicio**, the new landing page;
- **H3 Propiedades**, a card grid with the guide's state;
- **H5 Propiedad**, with seven property tabs, «Estadía de hoy» and the month in the house, and
  the property's «Ajustes» tab;
- **H9 Preguntas sin respuesta**, where the host turns a question the chat could not answer into
  guide content;
- **H10 Extras y pedidos**, the requests and the per-property catalog on one page.

Part b (spec 032b) rebuilds the guide builder (H6), the preview with its test chat (H7), the
add-property hub (H4 cleanup), analytics (H13) and settings (H14). Per-property plans and the card
on file come with spec 034.

## Clarifications

### Session 2026-12-11

Six questions went to the coordinator with recommendations; the founder answered «todas como
recomienda» (all as recommended).

- Q: Does 032 ship as one PR or two? → A: Two. This is 032a; 032b is H4 cleanup, H6, H7, H13,
  H14 and the removal of the `/shared-content` redirect.
- Q: What does H3's plan card show before per-property plans (034)? → A: The workspace's plan
  and «Respuestas: X de Y este mes»; the property's «Ajustes» tab holds the extras channel
  override and «Quitar propiedad».
- Q: When is a question «Resuelta»? → A: Only when the host saves or discards it; one card per
  question, newest first, no grouping of repeats.
- Q: What happens to other unpublished changes when the host saves an answer? → A: The card
  warns; «Guardar en la guía» publishes everything, «Guardar sin publicar» keeps it as a draft.
- Q: Which totals do the tiles show? → A: H2 «Este mes» is the host's share generated this month
  (owners and admins); «Llegadas y salidas» covers today and tomorrow; H10 «Este mes» shows the
  counts and the approved amounts per currency.
- Q: Is the per-house extras contact built in 032a? → A: Yes: an optional WhatsApp number and
  email in the house's «Ajustes» tab, each falling back to the workspace's, edited by owners and
  admins only, used only for that house's extras requests.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Start the day from Inicio (Priority: P1)

A host signs in and lands on Inicio. Four tiles tell them how many guests arrive today, how many
extras requests wait for approval, how many questions the chat could not answer, and how much
they earned in the network this month. Below, they see today's and tomorrow's arrivals and
departures, a short to-do list that links to each place, and, until they finish, the five first
steps of setting up Guidesk.

**Why this priority**: Inicio replaces the removed inbox as the landing page. Without it the host
lands on a list that no longer matches the product.

**Independent Test**: Sign in as a host with two houses, a stay arriving today, two pending
requests, one unanswered question and one purchase this month; check the four tiles, the lists
and the links.

**Acceptance Scenarios**:

1. **Given** a signed-in owner, **When** they open the portal's start address, **Then** they land
   on Inicio with the date, the four tiles and the two lists.
2. **Given** a stay arriving today and one leaving tomorrow, **When** the host opens Inicio,
   **Then** «Llegadas y salidas» lists both under «Hoy» and «Mañana» with the house, arrives or
   leaves, the number of guests and the channel.
3. **Given** two requests waiting and one unanswered question, **When** the host opens Inicio,
   **Then** «Por hacer» shows «Aprobar 2 pedidos ›» and «Responder 1 pregunta ›», each linking to
   its page.
4. **Given** a host who has a property and a guide but no calendar, no shared link and no payout
   details, **When** they open Inicio, **Then** «Primeros pasos · 2 de 5» shows the progress and
   the three missing steps link to where each is done.
5. **Given** an invitado, **When** they open Inicio, **Then** they see no «Este mes» tile and no
   payout step or to-do.
6. **Given** a host who has done all five first steps, **When** they open Inicio, **Then** the
   first-steps card is not shown.

---

### User Story 2 - Find a house and its guide's state (Priority: P1)

The host opens Propiedades and sees each house as a card with its cover photo, name, zone and the
guide's state («Guía publicada» or «Guía al 60 %»). They search by name or zone, filter to guides
not finished, and open a house. The page also shows the workspace's plan and how many AI replies
were used this month.

**Why this priority**: the property list is the way into every house; the guide's state tells the
host where work is left.

**Independent Test**: With four houses, one with an unfinished guide, search by a zone and use the
«Guía sin terminar» chip; open a card.

**Acceptance Scenarios**:

1. **Given** four houses, **When** the host opens Propiedades, **Then** they see four cards and
   the chips «Todas (4)» and «Guía sin terminar (1)».
2. **Given** a published guide, **When** its card shows, **Then** it reads «Guía publicada»; an
   unpublished or incomplete guide reads «Guía al N %» with its completion percentage.
3. **Given** the search «Fortuna», **When** the host types it, **Then** only houses whose name or
   zone contains it remain, and an empty result says so.
4. **Given** the list, **When** the host uses «+ Agregar propiedad», **Then** they reach today's
   add-property page.
5. **Given** the plan card, **When** it shows, **Then** it names the workspace's plan and
   «Respuestas: X de Y este mes», and links to the plan page.

---

### User Story 3 - Work on one house from its page (Priority: P1)

The host opens a house. Seven tabs move between its summary, guide, preview, stays, extras,
sharing and settings. The summary shows the photo, check-in and check-out, Wi-Fi, the access
method with the code covered (shown after step-up), the address and pin, the guide's state with
what is missing, the property link with copy and QR, today's stay with its benefits code, and the
month in this house.

**Why this priority**: the property page is where the host goes most after the list; the tabs
replace scattered links.

**Independent Test**: Open a house with a stay today and a purchase this month; move through each
tab; reveal the code after step-up; check the invitado's view.

**Acceptance Scenarios**:

1. **Given** a house, **When** the host opens it, **Then** they see the tabs Resumen, Guía, Vista
   previa, Estadías, Extras, Compartir and Ajustes, with Resumen current.
2. **Given** each tab, **When** the host chooses it, **Then** it opens that house's page (the
   guide, the preview, its extras, its share page, its settings) with the tabs still shown and
   that tab current; Estadías opens the calendar filtered to the house.
3. **Given** a keybox code, **When** an owner chooses «Ver», **Then** step-up runs and the code
   shows; an invitado sees it covered with no «Ver».
4. **Given** a guide with no urgent contact, **When** the summary shows, **Then** the guide card
   reads its state, block count and completion, and «Falta: contacto urgente».
5. **Given** a stay today, **When** the summary shows, **Then** «Estadía de hoy» shows its dates,
   channel, guests and benefits code, and links to the stay; with no stay today it says so.
6. **Given** this month's activity, **When** the summary shows, **Then** «Este mes en {casa}»
   shows guide opens, answered questions, network purchases and, for owners and admins only, ₡
   earned.
7. **Given** the Ajustes tab, **When** an owner opens it, **Then** they can change the house's
   extras channel override and remove the house; an invitado cannot remove it.

---

### User Story 4 - Turn an unanswered question into guide content (Priority: P2)

The host opens Preguntas and sees the questions the chat could not answer, newest first, each
with the house, the time and why («Sin información» or «Tope de respuestas»). They open one,
choose the block the answer belongs to, write the answer and save it to the guide, or discard the
question. Saved and discarded questions move to «Resueltas».

**Why this priority**: it closes the loop on the chat. Every saved answer means the next guest
gets it without the host.

**Independent Test**: With two unanswered questions for one house, save an answer to «Wi-Fi» and
discard the other; check the guide's published content, the chips and Inicio's counter.

**Acceptance Scenarios**:

1. **Given** unanswered questions, **When** the host opens Preguntas, **Then** «Pendientes (N)»
   lists them newest first with house, time and reason; «Resueltas» lists the saved and discarded
   ones.
2. **Given** a property filter, **When** the host picks a house, **Then** only its questions show.
3. **Given** an open question and a guide with no other unpublished changes, **When** the host
   picks a block, writes an answer and chooses «Guardar en la guía», **Then** the answer is added
   to the end of that block, the guide is published, the question moves to «Resueltas» as
   «Guardada en la guía», and the card says «Se agregó al bloque y se publicó».
4. **Given** a guide with other unpublished changes, **When** the host opens a question, **Then**
   the card says the guide has other unpublished changes; «Guardar en la guía» publishes them
   together, and «Guardar sin publicar» only adds the answer to the draft.
5. **Given** an open question, **When** the host chooses «Descartar», **Then** it moves to
   «Resueltas» as «Descartada» and nothing changes in the guide.
6. **Given** an invitado, **When** they open Preguntas, **Then** they see the questions and may
   discard them (they handle guest conversations today), but cannot save to the guide (only
   owners and admins edit guides).

---

### User Story 5 - Approve or reject extras on one page (Priority: P2)

The host opens Extras. «Pedidos» lists the requests waiting for approval with the extra, price,
house, date, channel and the guest's note; the host approves or rejects with a reason. They see
the decided requests, change how requests reach them, see this month's numbers, and switch to
«Catálogo por propiedad» to edit each house's extras.

**Why this priority**: requests already exist (spec 026); this moves them under the new menu with
the catalog and the month's numbers.

**Independent Test**: With three pending requests across two houses, approve one, reject one with
a reason, open the decided list, change the WhatsApp number, and edit one house's catalog.

**Acceptance Scenarios**:

1. **Given** three pending requests, **When** the host opens Extras, **Then** «Por aprobar (3)»
   shows them oldest first with Aprobar and Rechazar.
2. **Given** a pending request, **When** the host rejects it, **Then** a dialog asks for a reason
   from today's list or a short text, and the guest sees the reason (spec 026).
3. **Given** decided requests, **When** the host opens «Ver aprobados y rechazados», **Then** they
   see them with status pills by meaning (approved = done, rejected = closed).
4. **Given** «Cómo te llegan», **When** the host changes the WhatsApp number or email, **Then** new
   requests use them.
5. **Given** this month, **When** «Este mes» shows, **Then** it gives the number of requests, how
   many were approved and rejected, and the approved amounts per currency.
6. **Given** «Catálogo por propiedad», **When** the host picks a house, **Then** they edit its
   extras as today.
7. **Given** the old address of the requests page, **When** someone opens it, **Then** they are
   sent to Extras.

---

### User Story 6 - Move around with the new menu (Priority: P1)

The host's side menu shows Inicio, Propiedades, Estadías, Preguntas, Extras, Ganancias (owners and
admins), Analítica and Ajustes in one flat group. On a phone, the bottom bar shows Inicio,
Propiedades, Estadías and Más; Más holds the rest. Any page of a house marks Propiedades as
current.

**Why this priority**: every story above is reached through the menu.

**Independent Test**: As an owner and as an invitado, on desktop and at 320 px, check the entries,
the current mark on each page and the Más sheet.

**Acceptance Scenarios**:

1. **Given** an owner on desktop, **When** the menu shows, **Then** it lists the eight entries in
   order, and the account foot stays.
2. **Given** an invitado, **When** the menu shows, **Then** Ganancias is absent.
3. **Given** a phone at 320 px, **When** the bar shows, **Then** it has four columns with whole
   labels, and Más opens Preguntas, Extras, Ganancias (if allowed), Analítica and Ajustes.
4. **Given** any page under a house, **When** it shows, **Then** Propiedades is current.
5. **Given** the old menu entries Solicitudes and Equipo, **When** the menu shows, **Then** they
   are gone; the team page stays reachable from Ajustes.

---

### Edge Cases

- A workspace with no properties: Inicio shows zero tiles, empty lists with a sentence each, and
  the first steps; Propiedades shows only the add tile and the plan card.
- A house with no cover photo: its card shows the existing placeholder.
- A question whose house was removed: it leaves Pendientes (it cannot be answered there) but stays
  counted in history; a removed house's questions do not show in the filter.
- A question whose block was deleted between opening and saving: the save fails with «Ese bloque
  ya no existe» and the host picks another.
- Two hosts resolving the same question at once: the first wins; the second sees that it was
  already resolved and the list refreshes.
- An answer that contains a saved access code: the save warns, as the guide editor does for
  public text (spec 026 Q15), and the host confirms or edits.
- A host on the plan's reply cap: questions with «Tope de respuestas» show; answering them adds
  guide content but does not raise the cap.
- Requests in two currencies in one month: «Este mes» shows one line per currency.
- An invitado opening Ganancias by address: the existing no-access view (spec 031).
- Arrivals at midnight: «Hoy» and «Mañana» follow each house's time zone.
- The phone bar at 320 px in English: labels stay whole.

## Requirements *(mandatory)*

### Functional Requirements

**Menu and landing**

- **FR-001**: The host menu MUST list, in one flat group and in this order: Inicio, Propiedades,
  Estadías, Preguntas, Extras, Ganancias, Analítica, Ajustes. Ganancias MUST be hidden from
  invitados.
- **FR-002**: On phones the bottom bar MUST show Inicio, Propiedades, Estadías and Más; Más MUST
  hold the other entries the role may see.
- **FR-003**: Every page under a property MUST mark Propiedades as current; Estadías MUST be
  current on the calendar and stay pages.
- **FR-004**: The portal's start address MUST send a signed-in host to Inicio; the menu entries
  Solicitudes, Equipo and Contenido compartido MUST be removed. The team page MUST stay reachable
  from Ajustes.
- **FR-005**: The old requests address MUST redirect to Extras, keeping the locale.

**H2 Inicio**

- **FR-006**: Inicio MUST show the date and four tiles: «Llegan hoy» (stays arriving today),
  «Por aprobar» (pending extras requests), «Sin respuesta» (pending unanswered questions) and
  «Este mes» (the host's share generated this month in colones, the same number as Ganancias'
  «Generado este mes»). «Este mes» MUST show only to owners and admins. *(2026-12-16, spec 038
  FR-012: each tile adds a line of context when there is one.)*
- **FR-007**: «Llegadas y salidas» MUST list today's and tomorrow's arrivals and departures in the
  house's time zone, grouped by day, each with house, arrives or leaves, guests and channel,
  linking to the stay. *(2026-12-16, spec 038 FR-016 to FR-018: with the guest's first name and the next
  day with arrivals, followed by «Próximos 14 días» on a computer and «Tus casas».)*
- **FR-008**: «Por hacer» MUST list, only when they apply: approve N requests, answer N
  questions, finish the guide of a house whose guide is not published (one line per house, at
  most three, then «y N más»), and add payout details (owners and admins only, when none are
  saved). Each line MUST link to where it is done. *(2026-12-16, spec 038 FR-013 to FR-015: five rows
  at most, with the two most repeated questions by their text and links to everything left out.)*
- **FR-009**: «Primeros pasos» MUST show five steps: Propiedad (a house exists), Guía (a guide
  is published), Calendario (a house has a calendar or a stay), Compartir (a guest opened a
  guide) and Datos de pago (payout details saved), with «N de 5» and a progress bar, linking each missing step, and MUST be hidden once
  all apply. Invitados MUST see four steps, without Datos de pago.

**H3 Propiedades**

- **FR-010**: Propiedades MUST show each active property as a card with cover, name, zone (the
  district and canton, or the city), and the guide's state: «Guía publicada» when the guide is
  published, else «Guía al N %» with the guide's completion. «Guía sin terminar» means not
  published.
- **FR-011**: A search MUST filter cards by name or zone, ignoring case and accents. Chips MUST
  offer «Todas (N)» and «Guía sin terminar (N)». (2026-12-15, V1 FD 16 and H3: both show only with
  more than 6 houses.)
- **FR-012**: An add tile MUST lead to today's add-property page.
- **FR-013**: A plan card MUST show the workspace's plan and the AI replies used this month out of
  its limit, linking to the plan page. Per-property plans and prices are out of scope (spec 034).

**H5 Propiedad**

- **FR-014**: Every property page MUST show the property's name and seven tabs: Resumen, Guía,
  Vista previa, Estadías, Extras, Compartir, Ajustes, each opening the existing page for that
  house (Estadías opens the calendar filtered to it). The current tab MUST be marked, and the
  tabs MUST scroll sideways on phones. *(2026-12-16: the founder moved «Calendarios» and «Próximas
  estadías» from Resumen to that filtered calendar. They sit under the month, shown only with one
  house chosen, with every action they had; «Calendarios» is for owners and admins, as before.
  «Conectar calendario», the failing-calendar email and the old addresses
  `/properties/{id}#calendars-title` and `#stays-title` open them there. A removed house, which the
  calendar does not list, keeps «Próximas estadías» on its own page.)*
*(2026-12-16: the founder approved a new order for Resumen. FR-015 to FR-019 keep their first text,
and each says what changed. At every width: the header, one notice, the cards, and one card with the
house's data; from 1024 px nothing sits in a side column, and the three cards share one row from
1200 px. On a phone «Compartir la guía» comes before «Este mes». A removed house keeps its message,
«Restaurar», its data to read, and its stays.)*

- **FR-015**: Resumen MUST show the cover, check-in and check-out, Wi-Fi, the access method with
  any code covered, the written address and whether a pin is set, and a link to «Editar datos de
  la casa». Showing a code MUST require step-up, as today, and MUST NOT be offered to invitados.
  *(2026-12-16: «Datos de la casa» is the only card: «Horarios y capacidad», whose «Editar» opens the
  facts in place, «Acceso y ubicación», whose «Editar» opens the house-data page, and the plan for
  owners and admins. A missing value reads «Falta agregarlo» and leads to where it goes; an invitado
  reads «Sin definir». The time zone's technical name shows only in the form. The cover is small,
  beside the name, and is one «Editar foto» button.)*
- **FR-016**: Resumen MUST show a guide card with the state, the number of blocks, the completion
  and up to three missing items, linking to the guide. *(2026-12-16: no card. The header says the
  guide's state, with the plan for owners and admins. One notice shows what a published guide lacks,
  «Tu guía está publicada, pero va al N %» with up to three topics, and whether it has changes its
  guests don't see; a complete guide with nothing to publish has none. Until it is published,
  «Primeros pasos» takes that place. The test chat is in «Vista previa».)*
- **FR-017**: Resumen MUST show the property link with copy and QR. *(2026-12-16: the card is
  «Compartir la guía»; a phone shows its buttons without the link's text.)*
- **FR-018**: Resumen MUST show «Estadía de hoy» for the stay that covers today, with dates,
  channel, guests and its benefits code, linking to the stay; with none, a sentence and a link to
  the house's stays.
- **FR-019**: Resumen MUST show «Este mes en {casa}»: guide opens, questions the chat answered,
  network purchases with a Benefits code from this house, and, for owners and admins only, the
  host's share generated from this house. *(2026-12-16: the title is «Este mes»: the house's name is
  at the top. If the month can't be read, the other two cards share the row.)*
- **FR-020**: The Ajustes tab MUST hold the house's extras channel override and «Quitar
  propiedad» (today's removal with its warnings). Only roles that may remove properties today may
  remove it.

**H9 Preguntas sin respuesta**

- **FR-021**: Each guest question the chat could not answer (no guide information, or the reply
  cap reached) MUST be listed in Preguntas with its house, time and reason. Questions asked
  before this spec MUST be listed too, for the last 90 days.
- **FR-022**: Preguntas MUST offer «Pendientes (N)» and «Resueltas» and a property filter, newest
  first, 50 per page.
- **FR-023**: Opening a pending question MUST let the host pick a block of that house's guide and
  write an answer of 1 to 2,000 characters.
- **FR-024**: «Guardar en la guía» MUST add the answer as a text item at the end of the block and
  publish the guide. When the guide has other unpublished changes, the card MUST say so before
  saving, «Guardar en la guía» MUST publish them together, and «Guardar sin publicar» MUST add the
  answer to the draft only.
- **FR-025**: «Descartar» MUST resolve the question without changing the guide.
- **FR-025a**: Owners, admins and invitados MUST see Preguntas and may discard; only owners and
  admins (who may edit guides) MUST be offered «Guardar en la guía» and «Guardar sin publicar».
- **FR-026**: A question MUST become resolved only by the host's save or discard, recording who,
  when and how (saved or discarded). A resolved question MUST NOT return to pending.
- **FR-027**: The «Sin respuesta» tile and «Por hacer» MUST count pending questions of active
  properties only.

**H10 Extras y pedidos**

*(2026-12-16: the founder approved a redesign of both tabs. FR-028 to FR-034 keep their first text,
with what changed in a note after each.)*

- **FR-028**: Extras MUST have two tabs: «Pedidos» and «Catálogo por propiedad». *(2026-12-16: the
  second is «Lo que ofreces». The tabs sit on the title's line from 1024 px and under it at full
  width on a phone; both show how many requests wait, nothing at 0; each has its own intro from
  1024 px. No side column.)*
- **FR-029**: «Por aprobar (N)» MUST list pending requests oldest first with extra, price, house,
  date, channel, the guest's note and the time since it arrived, with Aprobar and Rechazar.
  Rejecting MUST ask for a reason, as today. *(2026-12-16: one row per request inside one white card
  from 1024 px, about 95 px tall with a note; cards on a phone, without the time since it arrived.
  The quantity shows only above 1, with the price «c/u», and the channel only when it is email or
  when both channels are on. «Vence hoy, 6:35 p. m.» on the day, otherwise the short date. «Aprobar»
  is tinted green. The reason form opens under its row and ends with «Enviar rechazo». The property
  filter shows with more than one active house. After an answer the keyboard goes on from the
  request now in its place.)*
- **FR-030**: «Ver aprobados y rechazados» MUST list decided requests, newest first, with status
  pills by meaning. *(2026-12-16: «Historial», beside «Por aprobar (N)» from 1024 px and under the
  waiting list on a phone, loaded when it first opens.)*
- **FR-031**: A side card «Cómo te llegan» MUST show and change the workspace's WhatsApp number and
  email for requests, as today's channel settings do. *(2026-12-16: one line under the list says
  where requests arrive, by one channel, both or none, with «Cambiar en Ajustes». The urgent phone
  is only in Ajustes.)*
- **FR-032**: A side card «Este mes» MUST show this month's requests, approved and rejected
  counts, and the approved amounts per currency. *(2026-12-16: one strip above the list from
  1024 px, and a card under it on a phone.)*
- **FR-033**: A note MUST say that Guidesk does not charge or take a commission on extras.
  *(2026-12-16: «Guidesk no cobra comisión por los extras.», beside the channel line.)*
- **FR-034**: «Catálogo por propiedad» MUST let the host pick a house and edit its extras as today.
  *(2026-12-16: «Lo que ofreces», one white card with a row per extra: photo, name with «Oculto»
  when hidden, rules, price, «Editar» and «…». Beside extras with a photo, one without shows a
  neutral tile with an icon; when none has a photo there is no column. The rules don't repeat the
  name («Salida tardía»). The same rows are in the house's own «Extras» tab. On a phone the row
  opens «Editar», its rules leave out «Sin anticipación» and what the guest picks, and «Agregar un
  extra» comes after the list.)*

**Across the screens**

- **FR-035**: Status pills MUST use the five tones by meaning (UI plan §5.3): waiting = warning,
  done = success, closed = neutral; the text always names the state.
- **FR-036**: The screens MUST follow the 023 style: one filled primary action per screen, other
  actions as gray pills, chevron links as text links, filter chips with the segmented look (C1,
  C11), highlight cards as plain cells (C2), and the add tile as a piedra tile with a plus (C13).
- **FR-037**: Every new text MUST exist in Spanish and English.
- **FR-038**: Replaced components, routes and menu entries MUST be deleted in the same change,
  with the bundle budgets and page-check lists updated.

### Key Entities

- **Unanswered question**: a guest question the chat could not answer, with its house, time,
  reason (no information, reply cap), and resolution (none, saved to the guide, discarded; who
  and when). It never stores the guest's identity beyond what the chat already keeps.
- **Property card**: a read view of a property with its cover, zone, rooms and guide state.
- **Inicio summary**: counts and lists computed for the workspace and the viewer's role; nothing
  new is stored.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A host reaches any of the eight menu destinations in one tap on desktop and at most
  two on a phone.
- **SC-002**: From Inicio, every to-do and first step opens the page where it is done in one tap.
- **SC-003**: A host turns an unanswered question into published guide content in under one
  minute, and the next guest who asks gets the answer from the guide.
- **SC-004**: Every new or changed screen has zero WCAG 2.2 AA violations at 375 px and 1280 px.
- **SC-005**: Every screen keeps its labels whole at 320 px in Spanish and English.
- **SC-006**: Pages stay within the portal's bundle budgets.
- **SC-007**: An invitado never sees an access code, «Este mes» earnings or Ganancias on any of
  these screens.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **I**: An invitado reads earnings through Inicio or the property summary.
- **I**: A member of another workspace lists or resolves this workspace's questions or requests.
- **T**: A host saves an answer into a block of another house or another workspace.
- **I**: An access code reaches public guide text through a saved answer.
- **R**: A question is resolved with no record of who did it.

### Controls Applied

- **SEC-14 (tenant isolation)**: the questions' resolution data lives in workspace-scoped rows
  under forced row-level security; every read and write runs in the member's workspace.
- **SEC-28 (authorization per role)**: earnings tiles and the payout step are for owners and
  admins; removing a house keeps today's role rule; each new endpoint has a role matrix test
  (owner, admin, invitado, another workspace).
- **SEC-05 (host account protection)**: showing an access code keeps today's step-up.
- **SEC-16 (audit log)**: resolving a question records who, when and how.
- **SEC-04 (no caching of restricted data)**: the property summary keeps codes out of cached
  responses, and codes stay out of logs and analytics.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: Given an invitado, when they call the Inicio or property-summary reads, then
  the responses carry no earnings amounts.
- **AC-SEC-002**: Given a member of workspace B, when they list, open or resolve a question of
  workspace A, then they get not found and nothing changes.
- **AC-SEC-003**: Given a question of house X, when the host saves its answer into a block of
  house Y, then the save is refused.
- **AC-SEC-004**: Given an answer containing a saved access code, when the host saves it, then the
  save warns first and needs the host's confirmation.
- **AC-SEC-005**: Given a resolved question, when anyone tries to resolve it again, then it is
  refused and the first resolution stays.

### Official Channels and Optional Guide

- Not affected: the screens read existing data and the guide stays optional for guests.

## Assumptions

The defaults below were sent as recommendations and confirmed by the founder on 2026-12-11 (see
Clarifications):

- **Split**: 032 ships as two PRs; this is 032a. Part b is H4 cleanup, H6, H7, H13, H14 and the
  removal of the `/shared-content` redirect.
- **Plans before 034**: plans are per workspace today, so H3's plan card shows the workspace's
  plan and replies used, and the property's «Ajustes» tab holds only the extras channel override
  and «Quitar propiedad».
- **Resolved questions**: only the host's save or discard resolves a question; no automatic
  resolving and no grouping of repeats.
- **Other unpublished changes**: «Guardar en la guía» publishes them together after saying so;
  «Guardar sin publicar» is the alternative.
- **Totals**: H2's «Este mes» is the host's share generated this month; «Llegadas y salidas»
  covers today and tomorrow; H10's «Este mes» shows counts and approved amounts per currency.

Other assumptions:

- Guide opens per house per day, the chat's per-question reason, the host's share per house,
  extras requests and their channel settings already exist (specs 010, 007, 031, 026).
- Invitados keep today's permissions: they handle guest conversations and extras requests, but
  do not edit guides, catalogs or properties.
- The calendar (H8), Ganancias (H12) and the provider and admin portals are unchanged.
- Questions older than 90 days are not listed.
