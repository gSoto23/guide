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

### Edge Cases

- Staff WITH a workspace keep today's behavior: `/start` opens the host portal.
- A workspace waiting for deletion is still a workspace: its notice stays as spec 038 FR-055 says.
- «Otro» with no name typed is saved as no answer, since the API needs the name with «Otro».
- Signed-out visitors on onboarding still go to sign-in.

## Requirements *(mandatory)*

### Functional Requirements

**Part A: onboarding (drawings 1 and 2)**

- **FR-001**: Onboarding MUST have its own frame, the sign-in page's split layout: the form on the
  left and, from 1024 px, a white panel on the right; below 1024 px, the form only. The logo and
  «Cerrar sesión» sit on top of the form. No portal menu, phone bar or workspace switcher.
- **FR-002**: «¿Cuántas propiedades administras?» MUST show three cards in one row at every width
  (1 o 2 · De 3 a 10 · Más de 10) with decorative house glyphs. The cards are real radios: arrow
  keys move the choice, focus is visible, and the chosen card differs by more than color (a
  thicker border, and the system highlight in forced colors).
- **FR-003**: «¿Usas un programa para manejar tus reservas?», with the hint «Por ejemplo, Hostaway,
  Guesty o Smoobu.», MUST offer the radios «No» and «Sí». «No» is saved as `none`. «Sí» shows the
  list of programs with «Otro» (then a field for its name) and without «No uso ninguno». «Sí» with
  no program, or «Otro» with no name, is saved as `null`, never an error. Choosing «No» clears the
  program.
- **FR-004**: «¿En qué país están?» MUST keep the current list of countries, with the placeholder
  «Elige un país».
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
- **FR-014**: «Crear espacio» MUST use the existing creation (a name, then «Crear»); the new
  workspace then takes the normal first-time path through `/start`.
- **FR-015**: A failed `/me`, other than being signed out, MUST NOT look like «no workspace»: the
  page says «No pudimos cargar tu cuenta. Revisa tu conexión e inténtalo de nuevo.» with
  «Reintentar».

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

## Assumptions

- «Cerrar sesión» and «Omitir por ahora» keep the portal's underline for text buttons (spec 035),
  which the drawings leave out.
- The empty state's menu shows the shell's icons next to «Mi cuenta» and «Seguridad», as every
  other menu entry does; the drawing shows the words only.
