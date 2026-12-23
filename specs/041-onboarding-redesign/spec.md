# Feature Specification: Onboarding in its own frame, and accounts with no workspace (041)

**Feature Branch**: `041-onboarding-redesign`

**Created**: 2026-12-22

**Status**: Draft

**Input**: The coordinator's onboarding brief of 2026-12-22, with three drawings the founder
approved that day («Sí, constrúyelo»): onboarding on a computer, onboarding on a phone, and the page
an account with no workspace sees. It also fixes the bug seen on staging after the reset: the
master administrator, who has no workspace, waited forever on Inicio and «Agregar propiedad», and
`/start` sent them to onboarding.

## Overview

| Part | What changes | Older requirements it changes |
|---|---|---|
| A | Onboarding gets its own frame and the drawn questions | 001 FR-005, FR-007; 015 portal shell (onboarding was inside it) |
| B | An account with no workspace lands somewhere that works and never waits forever | 001 FR-024, edge case «Last workspace removed»; 029 FR-003 |
| C | Twelve small fixes from the staging check of 2026-12-22 (findings 1 to 7 and 9 to 12; finding 8 is part B) | 004 US4 scenario 3; 018 calendar filters; 029 FR-004 welcome order; 032a FR-008 zone; 032a FR-014 house tabs; 035 FR-019 sign-out |
| D | After sign-in, a workspace that already has houses opens Inicio, not the questions (added 2026-12-23) | 001 FR-024; 032a FR-004 |

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A new host answers onboarding in its own frame (Priority: P1)

A host who just signed up sees «Cuéntanos de tus propiedades» on the sign-in page's split layout:
the questions on the left, and from 1024 px a white panel with «Lo que sigue». There is no portal
menu, phone bar or workspace switcher, only the logo and «Cerrar sesión».

**Why this priority**: It is the first screen after sign-up for every new host.

**Independent Test**: Sign up a new account, answer or skip the three questions by mouse and by
keyboard at 390, 768 and 1280 px, and reach the first-property step.

**Acceptance Scenarios**:

1. **Given** a new host on onboarding, **When** they use the arrow keys on the property-count
   cards, **Then** the choice moves from card to card and a screen reader reads it as a radio
   choice.
2. **Given** «¿Usas un programa para manejar tus reservas?», **When** they choose «Sí», **Then** a
   list of programs opens, with «Otro» (which asks for the name) and without «No uso ninguno».
3. **Given** «Sí» with no program chosen, **When** they press «Continuar», **Then** the answer is
   saved as no answer and they reach the first-property step, with no error.
4. **Given** «Sí» and a program, **When** they switch to «No», **Then** the program is cleared.
5. **Given** a phone, **When** onboarding opens, **Then** «Lo que sigue» is left out and the three
   cards still sit in one row.

---

### User Story 2 - An account with no workspace lands somewhere that works (Priority: P1)

Guidesk staff, a business access, or someone who left their last workspace sign in. They never
wait on a skeleton that never ends.

**Why this priority**: The master administrator hit the bug on staging right after the reset.

**Independent Test**: For each kind of account with no workspace, open `/start`, `/onboarding`,
Inicio and «Agregar propiedad», and check where each goes and what each shows.

**Acceptance Scenarios**:

1. **Given** staff with no workspace, **When** they open `/start` or `/onboarding`, **Then** they
   go to Administración.
2. **Given** a business access with no workspace, **When** they open `/start`, **Then** they go
   to the business panel, as before.
3. **Given** staff who are also a business access, with no workspace, **When** they open `/start`,
   **Then** they go to Administración.
4. **Given** anyone else with no workspace, **When** they open `/start` or `/onboarding`, **Then**
   they go to Inicio, which shows the empty state.
5. **Given** any account with no workspace, **When** it opens a host page that needs a workspace,
   **Then** it sees «Todavía no tienes propiedades aquí» with its actions, and the menu keeps only
   «Mi cuenta» and «Seguridad», which still open.
6. **Given** the empty state, **When** they create a workspace, **Then** they follow the normal
   first-time path: onboarding if they never answered it, Inicio if they did.
7. **Given** `/me` fails for a reason other than being signed out, **When** a host page opens,
   **Then** it says the account could not be loaded and offers «Reintentar», never the empty state.

### User Story 3 - What the staging check found is fixed (Priority: P2)

The coordinator checked staging at b96fbdcf as an administrator, a host and a business, in desktop
Chrome at about 1233 × 680, and listed twelve findings (`staging-findings-2026-12-22.md` in the
shared notes). The founder could not find «Cerrar sesión» in the admin frame; the calendar showed
no houses because of a filter saved in another workspace; the rest are small layout and text
fixes.

**Independent Test**: Each finding's check below, at the width the coordinator saw it.

**Acceptance Scenarios**:

1. **Given** the admin, host or business frame at 1280 × 640, **When** the menu is scrolled to its
   top or its end, **Then** the account and «Cerrar sesión» stay in sight at the sidebar's foot; at
   200 % zoom the phone's menu reaches «Cerrar sesión».
2. **Given** a house filter saved in one workspace, **When** the host switches workspace or the
   house is removed, **Then** the calendar shows every house of the current workspace and the
   filter reads «Todas las propiedades».
3. **Given** a business welcome at 1233 × 680, **When** it opens, **Then** «Empezar a validar» is
   in sight under the header and the menu marks «Validar».

### User Story 4 - A host whose workspace has houses goes straight to Inicio (Priority: P1)

Added 2026-12-23, approved by the founder that day («Sí, quítalas»). On staging the test host, owner
of «Casas de prueba» with three houses, landed on «Cuéntanos de tus propiedades» after signing in,
because `/start` asked everyone who never answered or skipped it; a partner invited to that
workspace would too, and both of its buttons lead to creating a first house.

**Independent Test**: Sign in as an owner whose workspace has a house and who never answered, and as
an Administrador invited to it, and check that both land on Inicio with no answer saved for them.

**Acceptance Scenarios**:

1. **Given** an owner whose current workspace has a house that isn't removed, and who never
   answered or skipped onboarding, **When** they sign in, **Then** they land on Inicio, and their
   onboarding is still unanswered.
2. **Given** an Administrador or invitado of a workspace with houses, **When** they open `/start`
   or sign in, **Then** they land on Inicio.
3. **Given** a new account whose workspace is empty, or has only removed houses, **When** they sign
   in, **Then** they get the questions, as before; once answered or skipped, Inicio.
4. **Given** the houses can't be read, **When** `/start` decides, **Then** it does as before: the
   questions unless answered or skipped, never a blank screen or a loop.

### Edge Cases

- Staff WITH a workspace keep today's behavior: `/start` opens the host portal.
- A workspace waiting for deletion is still a workspace: its notice stays as spec 038 FR-055 says.
- «Otro» with no name typed is saved as no answer, since the API needs the name with «Otro».
- Signed-out visitors on onboarding still go to sign-in.
- A business sign-out with purchases still on the phone warns first and offers «Enviar ahora»,
  in the sidebar's foot and in the phone's account menu alike.
- A calendar link with `?propertyId=` of a house that is gone drops it the same way a saved filter
  does.

## Requirements *(mandatory)*

### Functional Requirements

**Part A: onboarding (drawings 1 and 2)**

- **FR-001**: Onboarding MUST have its own frame, the sign-in page's split layout: the form on the
  left and, from 1024 px, a white panel on the right; below 1024 px, the form only. The logo and
  «Cerrar sesión» sit on top of the form, the words ending at the form's right edge. No portal
  menu, phone bar or workspace switcher. From 1024 px the title is the drawing's 32 px, and the
  questions start where the title does.
- **FR-002**: «¿Cuántas propiedades administras?» MUST show three cards in one row at every width
  (1 o 2 · De 3 a 10 · Más de 10) with decorative house glyphs. The cards are real radios: arrow
  keys move the choice, focus is visible, and the chosen card differs by more than color (a
  thicker border, and the system highlight in forced colors).
- **FR-003**: «¿Usas un programa para manejar tus reservas?», with the hint «Por ejemplo, Hostaway,
  Guesty o Smoobu.», MUST offer the radios «No» and «Sí». «No» is saved as `none`. «Sí» shows the
  list of programs with «Otro» (then a field for its name) and without «No uso ninguno». «Sí» with
  no program, or «Otro» with no name, is saved as `null`, never an error. Choosing «No» clears the
  program.
- **FR-004**: «¿En qué país están?» (English: "Which country are they in?", about the
  properties) MUST keep the current list of countries, with the placeholder «Elige un país» in the
  drawing's gray until a country is chosen. English says "Over 10" for «Más de 10», so the three
  cards keep one line at 390 px.
- **FR-005**: The title MUST be «Cuéntanos de tus propiedades» and the subtitle «Tres preguntas
  cortas y opcionales para preparar tu cuenta.»
- **FR-006**: «Continuar» MUST span the form's width, with «Omitir por ahora» centered below it.
  The API, its contract and the path rule (`derivePath`) do not change.
- **FR-007**: The right panel MUST show the welcome illustration and «Lo que sigue» with three
  steps; phones leave it out. Each sentence was checked against the product: the first step said
  «Wi-Fi», which the new-property form does not ask, so it reads «Nombre, dirección, ubicación y
  horarios.» The other two hold: the guide has AI help to write it and translates itself, and
  guests open it in the browser.
- **FR-008**: Every text MUST exist in Spanish and English. While the account loads, the frame,
  title and subtitle stay in place and only the questions wait.
- **FR-009**: Signed-out visitors MUST still go to sign-in.

**Part B: accounts with no workspace (drawing 3)**

- **FR-010**: `/start` with no workspace MUST send Guidesk staff to Administración, a business
  access to its panel, and anyone else to Inicio. Staff who are also a business access go to
  Administración, their main work; the empty state still offers them the business panel. Anyone
  with a workspace, staff included, keeps today's behavior.
- **FR-011**: Onboarding opened with no workspace MUST send the person where `/start` would, since
  its next step needs a workspace.
- **FR-012**: Every host page that needs a workspace MUST show the empty state instead of its
  skeleton. This is decided once for the whole portal, not page by page. The pages that work with
  no workspace stay open: «Mi cuenta», «Seguridad», its log, Ajustes' list and `/start`. The menu
  keeps only «Mi cuenta» and «Seguridad», with no workspace switcher.
- **FR-013**: The empty state MUST say «Todavía no tienes propiedades aquí». Staff read «Entraste
  como administrador de Guidesk. Para manejar propiedades propias, crea un espacio de trabajo.»
  and get «Ir a Administración» (primary) and «Crear espacio» (secondary). Anyone else reads
  «Para manejar propiedades, crea un espacio de trabajo.», with «Crear espacio» as the primary
  action and no admin button or sentence. A business access also gets «Ir al panel de comercio».
- **FR-014**: «Crear espacio» MUST use the existing creation (a name, then «Crear», with
  «Cancelar» beside it to go back to the buttons); the new workspace then takes the normal
  first-time path through `/start`. Below 1024 px, where the phone bar has only «Mi cuenta» and
  «Seguridad», the empty state also offers «Cerrar sesión»; from 1024 px the sidebar's foot does
  (FR-017).
- **FR-015**: A failed `/me`, other than being signed out, MUST NOT look like «no workspace»: the
  page says «No pudimos cargar tu cuenta. Revisa tu conexión e inténtalo de nuevo.» with
  «Reintentar».

**Part C: the staging check of 2026-12-22**

- **FR-016**: From 1024 px the admin frame MUST keep the account and «Cerrar sesión» in sight at
  the sidebar's foot while the menu above it scrolls, at 1280 × 640 and, through the phone's «Más»
  menu, which scrolls within the window, at 200 % zoom (finding 1).
- **FR-017**: The host frame MUST have the same foot from 1024 px, so signing out no longer goes
  through Ajustes → Seguridad (finding 1). An account with no workspace has «Cerrar sesión» in the
  foot too, with no account row (FR-012).
- **FR-018**: The business panel MUST have the same foot from 1024 px, with the person's name and
  role; on a phone the person's initials at the end of the top bar MUST open a menu with who is
  signed in and «Cerrar sesión». Either way, with purchases still on the phone, «Cerrar sesión»
  MUST warn first and offer «Enviar ahora» and «Salir de todos modos» (finding 9; 029 US4).
- **FR-019**: The business in the top bar MUST be a button with a chevron, listing the person's
  businesses and nothing else, only when there is more than one; with one it is plain text
  (finding 9).
- **FR-020**: The calendar's saved filters MUST belong to a workspace. When the filtered house does
  not come back (another workspace's, or removed), the calendar MUST drop the house filter, save
  that, and load again (finding 2).
- **FR-021**: A calendar bar without room for its platform's mark and about three letters MUST
  leave the name out rather than show one or two letters; its details and accessible name keep it
  (finding 3). A one-night bar MUST still show its platform's mark, centered and as large as fits
  with about 2 px each side, with the dot in the corner when the stay has marks; it is never blank
  or only a dot (coordinator's review of the screenshots, 2026-12-22).
- **FR-022**: A stay message without codes MUST write each locked field as «•••• (está en tu enlace
  de estadía)», "•••• (in your stay link)" in English, for every kind of field, so the host's own
  sentence reads «El código es •••• (está en tu enlace de estadía).» (finding 4; amends 004 US4
  scenario 3, which wrote the field's label there).
- **FR-023**: A house's place MUST name each place once: «Escazú», not «Escazú, Escazú», on the
  property card and on the guest guide's cover (finding 5).
- **FR-024**: The house tabs MUST sit at the same height on every tab of a house: the line for the
  house's name keeps its height on Resumen and while the name loads, and a long name ends in «…»
  (finding 6).
- **FR-025**: The guide editor's drag handles MUST be centered on their row's photo and title,
  within 1 px (finding 7).
- **FR-026**: The business welcome MUST show «Empezar a validar» right under the header, before the
  cards, in sight at 1233 × 680; the menu MUST mark «Validar» on the welcome (finding 10; the order
  of 029 FR-004 otherwise stays).
- **FR-027**: Reservas from 1024 px MUST show «Elige una reserva de la lista.» in the panel's card
  when no booking is open, and a row's status pill, such as «Propuesta: 24 dic · 19:00», MUST read
  on one line at 1024, 1233 and 1440 px (finding 11).
- **FR-028**: Compras → Canjes with no redemptions on any day shown MUST say «Todavía no hay
  canjes.» once (finding 12).

**Part D: after sign-in (founder, 2026-12-23)**

- **FR-029**: `/start` MUST send someone with a workspace to Inicio when the workspace it opens
  already has a house that isn't removed, whatever their role, even if they never answered or
  skipped onboarding; it MUST NOT save an answer for them. With no house, it keeps the old way:
  onboarding until answered or skipped, then Inicio. It reads the houses at the same time as the
  answer and doesn't wait for them once the answer is known, so signing in is no slower; a read
  that fails counts as no house. Staff and business accounts with no workspace go where FR-010
  says, and onboarding opened by its address stays as it is.

### Key Entities

No data changes. An account has no workspace when `/me` lists no memberships; `/me` then reports
no current workspace either.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: No account, of any kind, waits on a loading skeleton for more than the time `/me`
  takes to answer.
- **SC-002**: Onboarding and the empty state have no axe violations and no sideways scroll at 390,
  768 and 1280 px.
- **SC-003**: Every route keeps its JavaScript budget.
- **SC-004**: In all three frames, «Cerrar sesión» is in the window without scrolling the page at
  1280 × 640, and reachable in the phone menu at 200 % zoom.

## Assumptions

- «Cerrar sesión» and «Omitir por ahora» keep the portal's underline for text buttons (spec 035),
  which the drawings leave out.
- The empty state's menu shows the shell's icons next to «Mi cuenta» and «Seguridad», as every
  other menu entry does; the drawing shows the words only.
