# Feature Specification: UX V2b, part 1: the calendar, long forms and portal details (036a)

**Feature Branch**: `036a-ux-v2b-portal`

**Created**: 2026-12-15

**Status**: Draft

**Input**: User description: "V2 UX stage, part b (packages 6–10 of the UX/UI review of 2026-12-15,
approved by the founder on 2026-12-15), split in two. 036a is the host and admin portal: package 6
(the calendar: flexible day columns, names with an ellipsis and a legend on desktop; on phone open
at today, only arrivals and departures, filters in a «Filtros» sheet; the founder's month bar),
package 7 (long forms and the guide editor: Ajustes as an iOS-style index with one page per section
and a fixed «Guardar» bar, the house «Datos» in two columns on desktop, hidden file inputs that take
no space, the property summary with the name first), and the portal items of package 10 (narrow
label and value panels, 44 pt link rows, the security page, /properties/new on phone, the admin
passkey prompt). 036b is the guest guide and the public pages."

## Overview

The UX/UI review of 2026-12-15 (desktop D-01…D-22, phone M-01…M-22, guide and public G-01…G-19 and
P-01…P-08) grouped its 71 findings into ten shared fixes. V2a (spec 035, #128 and #129) shipped
packages 1–5. V2b is packages 6–10 and the founder's decisions 3, 4, 6 and 7. It is split by app so
each part is one reviewable change:

| Part | What changes | Findings |
|---|---|---|
| **036a portal** (this spec) | Package 6 calendar; package 7 forms, Ajustes and the guide editor; the portal items of package 10 | D-04, D-11, D-12, D-13, D-21, M-02, M-09, M-10, M-13, M-16, M-19, M-20, M-22 |
| 036b guide and public pages | Decision 3 distance slider; decision 4 and package 8 the guide's desktop layout; package 9 copy and no-stay cases (decision 6); the guide and public items of package 10 | G-01…G-17, G-19, P-01…P-03, P-05…P-08 |

G-18 (the Wi-Fi password on the property link is the host's own setting) needs no change. P-04 (the
legal pages don't mention businesses, points or WhatsApp) goes to the lawyer under OQ-35.

## Clarifications

### Session 2026-12-15

Decided by the founder on 2026-12-15, through the coordinator:

- All ten packages are approved as V2 («Sí, a todo»), in the order B6 → V2a → V2b → 034b. The fix
  for each finding is the one in the review reports.
- Decision 7: on phone the calendar opens at today, shows only arrivals and departures, and puts
  its filters in a «Filtros» sheet.
- The calendar's month bar (founder's words: «quita los botones del mes y solo deja los arrows con
  un ancho fijo para que no brinque dependiendo el ancho del texto»):
  - ‹ and › are plain chevron icon buttons, with no circle or border, each with a 44 px tap area,
    the labels «Mes anterior» and «Mes siguiente», and a visible focus ring.
  - The month name sits in a fixed-width slot between them, as wide as the longest month label in
    each language («Septiembre de 2026», «September 2026»), centred, with tabular figures. The arrows
    never move when the month changes. A change is announced to screen readers.
  - The month bar, the two selects and «Mostrar canceladas» share one bottom line.
  - The same bar on phone, with the filters in the «Filtros» sheet.
- V2b-«Hoy» → A, founder-confirmed 2026-12-15 («Enlace solo si hace falta»): «Hoy» is a plain text
  link, shown only when the visible month isn't the current one, in a slot that is kept when it is
  hidden, so nothing shifts.
- V1-era «Calendario» naming (V2a-1) stays.

Decisions made in this spec, from the review's own fixes (no founder question needed):

- Ajustes follows package 7 («como en iOS»): /settings is a list of sections, and each section opens
  its own page. On desktop the section pages also show the list as a sidebar (D-21 «a settings
  sidebar»), so moving between sections takes one click.
- The fixed «Guardar» bar is used on the two long forms: the house «Datos» and «Asistente». Pages
  whose actions are per row (Plan, Equipo, Seguridad) keep those actions.
- On a phone, «A mano» is the recommended way to add a house, whatever the onboarding path (M-20):
  the spreadsheet template is impractical on a phone.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A calendar month that fits and reads at a glance (Priority: P1)

A host opens Calendario on a desktop and sees the whole month for every house without scrolling
sideways. Each stay shows the guest's name, cut with «…» when the stay is short, and the details on
hover or focus. A legend explains the marks. The month bar keeps its arrows still whatever the
month's name.

**Why this priority**: It is the only High finding left (D-04): at 1440 px days 28–31 are hidden,
at 1280 px days 23–31, behind a scroll with no visible scrollbar. Names break mid-word («Isabell /
a») and the marks (✓, +1, ◷1) have no legend.

**Independent Test**: Open /calendar at 1280 and 1440 px with stays on the 1st and the 31st and a
one-night stay with a long name; move from a short month name to a long one.

**Acceptance Scenarios**:

1. **Given** a month with 31 days and three houses, **When** the host opens /calendar at 1280 or
   1440 px, **Then** every day column is visible with no sideways scroll, and each day shows its
   number and weekday initial, with weekends shaded.
2. **Given** a one-night stay for «Isabella Montenegro», **When** the timeline shows it, **Then** the
   bar shows the name on one line ending in «…», and hovering or focusing it shows the full name,
   dates, guests, channel and marks.
3. **Given** stays with marks, **When** the month is shown, **Then** a legend under the grid names
   each mark («Abrió el enlace», «Extras por aprobar», «Extras aprobados», «Puede ser un bloqueo»,
   «Cancelada»).
4. **Given** the month bar showing «Mayo de 2026», **When** the host moves to «Septiembre de 2026»
   and back, **Then** the ‹ and › buttons stay at the same position, and the new month is announced.
5. **Given** the current month is shown, **When** the page loads, **Then** «Hoy» is not visible and
   its space is kept; **Given** another month, **Then** «Hoy» is a plain link that returns to the
   current month.
6. **Given** the toolbar at 1440 px, **When** it renders, **Then** the month bar, «Propiedad»,
   «Canal» and «Mostrar canceladas» share one bottom line.
7. **Given** a window between 768 and 1279 px, **When** the timeline is wider than the page, **Then**
   it scrolls inside its own box with a visible scrollbar and the house column stays in place.

---

### User Story 2 - The calendar on a phone opens at today (Priority: P1)

On a phone, Calendario opens at today and lists only the days with an arrival or a departure. The
filters are in a «Filtros» sheet, so the first screen shows stays, not controls.

**Why this priority**: Today the phone list starts on the 1st with today about 2,850 px down; every
stay repeats on each day as «En curso», making the page about 4,400 px; the filters take the whole
first screen (M-09, decision 7).

**Independent Test**: At 390 px, open /calendar on the 16th of a month with stays before, on and
after today, one of them five nights long.

**Acceptance Scenarios**:

1. **Given** today is the 16th, **When** the host opens /calendar on a phone, **Then** the list is
   scrolled so today's entry (or the next day with an entry) is at the top under the month bar.
2. **Given** a five-night stay, **When** the list is shown, **Then** it appears once on its arrival
   day («Llega») and once on its departure day («Sale»), not on the nights between.
3. **Given** the phone page, **When** it loads, **Then** the month bar and a «Filtros» button are the
   only controls above the list; «Filtros» opens a sheet with Propiedad, Canal and «Mostrar
   canceladas», and the button shows how many filters are on («Filtros · 2»).
4. **Given** an entry with marks, **When** it is shown, **Then** each mark is a short text chip
   («Abrió el enlace», «2 extras por aprobar»), not an icon alone, and each row is at least 44 pt.
5. **Given** a day with no arrival or departure in the month, **When** the list is shown, **Then**
   that day is not listed; **Given** a month with none at all, **Then** the list says so.

---

### User Story 3 - Ajustes as a list of sections (Priority: P2)

A host opens Ajustes and sees a short list: Asistente, Plan, Equipo, Cuenta and Seguridad, each with
a one-line description. Each opens its own page. On desktop each section page keeps the list as a
sidebar. The long forms keep their «Guardar» in a bar fixed at the bottom of the screen.

**Why this priority**: Today /settings is one 2,043 px desktop page and a 4,100 px phone page with
three separate forms (D-21, M-10).

**Independent Test**: Open /settings at 390 and 1440 px as an owner and as an invitado; open each
section; change the assistant's tone and save from the fixed bar.

**Acceptance Scenarios**:

1. **Given** an owner, **When** they open /settings, **Then** they see the sections Asistente, Plan,
   Equipo, Cuenta and Seguridad as rows with a description and a chevron, and nothing else.
2. **Given** an invitado, **When** they open /settings, **Then** Plan and Equipo are not listed.
3. **Given** a row, **When** the host opens it, **Then** the section opens on its own page
   (/settings/assistant, /settings/plan, /settings/members, /settings/account, /settings/security)
   with one back control to Ajustes.
4. **Given** a section page at 1024 px or wider, **When** it renders, **Then** the list of sections
   is a sidebar on the left with the current one marked, and the section's content is on the right.
5. **Given** the Asistente page with a change, **When** the host scrolls, **Then** the «Guardar» bar
   stays fixed at the bottom of the screen (above the phone tab bar), and saving works as today.
6. **Given** an old link such as /settings#asistente, /settings#plan or /settings#equipo, **When** it
   is opened, **Then** the matching section page opens.

---

### User Story 4 - The house «Datos» form in sections (Priority: P2)

A host edits a house's «Datos» and sees each part (Horarios, Wi-Fi, Nota de check-in, Dirección,
Centro de salud) as a section with its title and a short description. On desktop the title is on
the left and the fields on the right. «Guardar» is always in reach in a fixed bar.

**Why this priority**: «Datos» is 2,899 px on desktop and 3,550 px on phone with «Guardar» only at
the very end; section titles are the size of field labels; fields sit on the gray page background
(D-11, M-10).

**Independent Test**: Open /properties/{id}/details at 390 and 1440 px, change the Wi-Fi name, and
save from the fixed bar without scrolling down.

**Acceptance Scenarios**:

1. **Given** the page at 1024 px or wider, **When** it renders, **Then** each section has its title
   (20 px) and description in a left column about 280 px wide and its fields on the right.
2. **Given** the page on a phone, **When** it renders, **Then** each section's fields sit in a white
   card under the section title.
3. **Given** a change anywhere on the page, **When** the host taps «Guardar» in the fixed bar,
   **Then** the whole house saves in one request as today, and errors still appear in the summary
   at the top with links to the fields.
4. **Given** a read-only member, **When** they open the page, **Then** there is no «Guardar» bar.

---

### User Story 5 - The guide editor's buttons line up (Priority: P2)

A host editing a block sees «Agregar al bloque» as an even grid of buttons, the cover photo's
«Cambiar» at its edge, and the text toolbar on one row.

**Why this priority**: Hidden file inputs still take up space, so the buttons come out in mixed
widths with odd gaps; «Cambiar» sits 53 px in from the photo's edge; the text toolbar wraps to three
rows on a phone (D-13, M-02).

**Independent Test**: Open a block in the guide editor at 390 and 1440 px.

**Acceptance Scenarios**:

1. **Given** «Agregar al bloque», **When** it renders, **Then** all its buttons have the same width
   in a 2-column grid on a phone and in one row on desktop, with even gaps.
2. **Given** an upload fails, **When** the error shows, **Then** it appears under the buttons and does
   not change their widths.
3. **Given** a block with a cover photo, **When** it renders, **Then** «Cambiar» and «Quitar foto»
   sit at the photo's edge with no gap from a hidden input.
4. **Given** the text toolbar on a 390 px phone, **When** it renders, **Then** it is one row that
   scrolls sideways, with a fade at the edge when more buttons are off-screen.

---

### User Story 6 - The property summary starts with the house (Priority: P2)

On a phone, a house's page opens with its name and status, not with the cover photo's editor. The
setup checklist shrinks to one line once some steps are done.

**Why this priority**: The name only appears at 805 px, under the photo and its description form;
the page is 4,900 px; finished setup steps keep their full size (M-13).

**Independent Test**: Open /properties/{id} at 390 px for a house with a photo and 3 of 4 steps done.

**Acceptance Scenarios**:

1. **Given** a house on a phone, **When** its page opens, **Then** the back link, the name and the
   status badges come first, then the photo.
2. **Given** a house with a photo, **When** the page renders, **Then** the photo shows with one
   «Editar foto» control; the description field, «Cambiar foto» and «Quitar» are in a sheet it
   opens.
3. **Given** 3 of 4 setup steps done, **When** the page renders, **Then** the checklist shows «3 de 4
   listos» and the next step's action; the full list opens on request.

---

### User Story 7 - Portal details (Priority: P3)

Small fixes the review found across the portal: label and value panels that break words, links too
small to tap, the security page, adding a house on a phone, and the admin passkey prompt.

**Why this priority**: Each is Low or Medium on its own (D-12, M-16, M-19, M-20, M-22, D-21 admin
form).

**Independent Test**: Visit each page named below at 390 and 1440 px.

**Acceptance Scenarios**:

1. **Given** the property's «Este mes» panel and Extras' «Cómo te llegan los pedidos» in a narrow
   side column, **When** they render, **Then** each label sits above its value, no word breaks
   alone on a line, and a phone number never breaks mid-digits (D-12).
2. **Given** a stand-alone link such as «Ver en Preguntas ›», «Cambiar en Ajustes ›», «Ver el
   registro de seguridad ›» or «Copiar enlace o mensaje en Compartir», **When** it renders, **Then**
   its tap area is at least 44 px tall (M-16).
3. **Given** the Seguridad page in Spanish, **When** it lists sessions, **Then** each shows the
   browser and system in Spanish («Chrome en macOS»), when it was last active («Activa hace 2
   horas»), and «Este dispositivo» first; «Cerrar las demás sesiones» comes before the list; each
   passkey shows its name and the date it was added (M-19).
4. **Given** a host on a phone at /properties/new, **When** the page renders, **Then** «A mano» is
   marked «Recomendado» and has the page's only filled button (M-20).
5. **Given** staff opening the admin on a device whose only step-up method is a passkey, **When**
   the prompt shows, **Then** «Usar mi passkey» is the filled button and the page title is not shown
   twice behind the dimmed background (M-22).
6. **Given** the admin «Nuevo comercio» form at 1440 px, **When** it renders, **Then** short fields
   (dates, postal code, phone, points, amounts) are sized to their content, Provincia, Cantón and
   Distrito have equal widths, help text is gray regular text, and «Guardar» is the filled button
   (D-21).

---

### Edge Cases

- A stay that starts before the month or ends after it keeps its squared corner at the edge and is
  listed on phone on the visible arrival or departure day only (a stay that both starts before and
  ends after the month has neither, so it is listed once, on the 1st, as «En casa»).
- A day with several arrivals and departures on phone lists all of them, departures first (the
  host prepares the house after the guest leaves).
- A cancelled stay shows only with «Mostrar canceladas», marked «Cancelada» as text.
- The fixed «Guardar» bar must not cover the last field: the page leaves room for it at the bottom,
  and focus moving into a field under the bar scrolls it into view.
- A sub-page opened directly on desktop (/settings/plan) shows the sidebar with Plan marked.
- An invitado opening /settings/plan or /settings/members directly gets the existing «not allowed»
  page or redirect, as today.
- The month slot must fit the longest month in both languages at 390 px together with both arrows
  and the «Hoy» slot (about 9.5 rem for the name).
- A browser without JavaScript still gets the server-rendered calendar month; the sheet and the
  scroll to today are progressive.

## Requirements *(mandatory)*

### Functional Requirements

**Calendar on desktop (package 6, D-04)**

- **FR-001**: From a 1280 px window (about 1220 px of viewport), the timeline MUST show every day of
  the month for every house without sideways scroll: a house column of 128 to 160 px, then one
  flexible column per day at least 24 px wide.
- **FR-002**: Where the box can't hold that, from 768 px, the timeline MUST scroll inside its own
  box with a visible scrollbar, keeping the house column in place.
- **FR-003**: Each day header MUST show the day number and its weekday initial; weekend columns MUST
  be shaded; today MUST be marked.
- **FR-004**: A stay bar or chip MUST show the guest's name on one line with «…» when it doesn't fit,
  and MUST show the full name, dates, guests, channel and marks on hover and on keyboard focus.
- **FR-005**: The calendar MUST show a legend of its marks under the grid; the marks themselves
  keep their accessible labels. Every bar with marks MUST show them: the name is cut before the
  marks, a short bar shows the name's first letters and the first mark, and the shortest a dot
  (founder, staging 2026-12-15).
- **FR-006**: «huéspedes» and other chip text MUST stay inside the chip.

**The month bar (founder decision)**

- **FR-007**: ‹ and › MUST be icon buttons with no circle or border, a 44 px tap area, the labels
  «Mes anterior» and «Mes siguiente», and a visible focus ring.
- **FR-008**: The month name MUST sit in a fixed-width, centred slot sized to the longest month label
  in the current language, with tabular figures, so the arrows never move; it stays a heading and a
  change is announced politely to screen readers.
- **FR-009**: «Hoy» MUST be a plain text link, shown only when the visible month is not the current
  one, in a slot kept when it is hidden (V2b-«Hoy» = A).
- **FR-010**: The month bar, the «Propiedad» and «Canal» selects and «Mostrar canceladas» MUST share
  one bottom line on desktop.

**Calendar on phone (decision 7, M-09)**

- **FR-011**: Below 768 px, the calendar MUST open scrolled to today, or to the next day with an
  entry when today has none, under the month bar.
- **FR-012**: The phone list MUST show a stay on its arrival day and its departure day only, with
  «Llega» and «Sale»; a stay that covers the whole visible month shows once, on the 1st, as «En
  casa».
- **FR-013**: The phone filters MUST be in a «Filtros» sheet opened from one button that shows how
  many filters are on.
- **FR-014**: Phone rows MUST be at least 44 pt tall and show marks as short text chips.
- **FR-015**: The unused catalog key `calendar.continues` MUST be deleted.

**Ajustes (package 7, D-21, M-10)**

- **FR-016**: /settings MUST be a list of sections (Asistente, Plan, Equipo, Cuenta, Seguridad), each
  a row with a title, a one-line description and a chevron; Plan and Equipo only for roles that see
  them today. *(2026-12-16, founder: two groups. Under the workspace's name: Asistente, Contactos y
  avisos, Plan, Equipo, Espacio de trabajo. Under «Tú»: Mi cuenta, Seguridad. From 1024 px /settings
  shows the first section with the list beside it.)*
- **FR-017**: Each section MUST be its own page: /settings/assistant, /settings/plan,
  /settings/members, /settings/account (with «Espacio de trabajo»), /settings/security, each with
  one back control to Ajustes. The redirects that today send the first three to anchors MUST be
  removed; /settings/workspace keeps sending to /settings/account#espacio. *(2026-12-16:
  /settings/contacts and /settings/workspace are pages too, and /settings/account#espacio opens the
  second; the back control is only for phones and tablets.)*
- **FR-018**: From 1024 px, section pages MUST show the list of sections as a sidebar with the
  current section marked. *(2026-12-16: /settings too, with nothing to go back to.)*
- **FR-019**: Old links /settings#asistente, #plan and #equipo MUST open the matching page, and
  in-app links (Extras «Cambiar en Ajustes ›», the plan banner, Inicio) MUST point at the pages.

**Long forms (package 7, D-11, M-10)**

- **FR-020**: The house «Datos» and «Asistente» MUST keep «Guardar» in a bar fixed to the bottom of
  the viewport (above the phone tab bar), with room left so it never covers the last field; it is
  the page's one filled button.
- **FR-021**: From 1024 px, each «Datos» section MUST show its title (20 px) and description in a
  left column about 280 px wide and its fields on the right; on phone each section's fields sit in a
  white card.
- **FR-022**: Saving, validation, the error summary and conflict handling MUST work as today (one
  request for the whole house).

**Guide editor (package 7, D-13, M-02)**

- **FR-023**: Hidden file inputs MUST take no space; upload buttons MUST be direct members of their
  button row.
- **FR-024**: «Agregar al bloque» MUST be an even grid: 2 columns on a phone, one row from 1024 px
  (wrapping evenly if it must); an upload error shows under the grid.
- **FR-025**: The cover photo's «Cambiar» and «Quitar foto» MUST sit at the photo's edge.
- **FR-026**: On a phone the text toolbar MUST be one row that scrolls sideways with a fade showing
  more; «Ayuda con IA» rows MUST share one alignment.

**Property summary (package 7, M-13)**

- **FR-027**: On a phone the property page MUST open with the back link, the name and the status
  badges, before the photo. *(2026-12-16: the photo is small and sits beside them, at every width.)*
- **FR-028**: The photo's description, «Cambiar foto» and «Quitar» MUST move into a sheet opened by
  one «Editar foto» control; adding a first photo stays one tap.
- **FR-029**: Once at least one setup step is done, the checklist MUST collapse to «N de 4 listos»
  with the next step's action, and expand on request. *(2026-12-16: the checklist goes away once the
  guide is published, even without a calendar, which is optional.)*

**Portal details (package 10)**

- **FR-030**: Label and value lists in side columns narrower than about 360 px MUST put labels above
  values; phone numbers and codes MUST not break inside (D-12). *(2026-12-16: Resumen has no side
  column; «Datos de la casa» puts every label above its value.)*
- **FR-031**: Stand-alone links (a link that is a paragraph of its own, or a tile's detail link)
  MUST have a tap area at least 44 px tall (M-16).
- **FR-032**: Seguridad MUST show sessions with the browser and system in the page's language, the
  last-active time, «Este dispositivo» first and «Cerrar las demás sesiones» before the list; each
  passkey MUST show its name and the date it was added (M-19). *(2026-12-16: «Cerrar las demás» sits
  beside the title; this device and the most recent one show, the rest behind «Ver las {n}
  restantes»; the last entries of the log show with a link to the whole log, equal ones in a row
  counted together («3 veces»), while the log keeps every event with its time. With the
  authenticator app on, its row says «Activada» and has no action, because the sign-in library
  refuses a second setup; moving the app to another phone needs its own spec.)* *(Spec 038 FR-050 to
  FR-054: the sessions come from the API's own list, whatever the age of the sign-in; a list that
  can't load says so, with «Reintentar».)*
- **FR-033**: Below 768 px, /properties/new MUST recommend «A mano» and give it the only filled
  button; from 768 px the recommendation follows the onboarding path as today, and the recommended
  card has the only filled button (M-20).
- **FR-034**: When the admin step-up offers only a passkey, «Usar mi passkey» MUST be the filled
  button, and the gate's title MUST not show twice behind the dialog (M-22).
- **FR-035**: The admin business form MUST size short fields to their content, give Provincia,
  Cantón and Distrito equal widths, use the shared gray help text, and make «Guardar» the filled
  button (D-21).

**Cross-cutting**

- **FR-036**: All new and changed text MUST exist in Spanish and English; changed pages MUST meet
  WCAG 2.2 AA and stay within the portal bundle budget.
- **FR-037**: Replaced code MUST be deleted in the same change (plan §2.2), and the layout sweep
  (spec 035 R13) MUST still pass on every route it visits, with /properties/new and the admin
  business form added.

### Key Entities

- **Calendar entry (phone)**: an arrival or a departure of one stay on one day, with the guest's
  name, the house, the channel and the stay's marks; a stay covering the whole month is one «En
  casa» entry on the 1st.
- **Settings section**: one of Asistente, Plan, Equipo, Cuenta, Seguridad, with its title, its
  description, its page and the roles that see it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At 1224, 1280 and 1440 px of viewport, /calendar shows all 31 days of a 31-day month
  for every house with no sideways scroll.
- **SC-002**: Moving between any two months, the ‹ and › buttons keep the same position to the
  pixel, in Spanish and English, at 390 and 1440 px.
- **SC-003**: On a phone, the first screen of /calendar shows today's entries (or the next ones),
  and a month with ten five-night stays lists 20 entries, not 50.
- **SC-004**: /settings is at most one screen tall on a phone, and the «Datos» page's «Guardar» is
  visible without scrolling at any scroll position.
- **SC-005**: In «Agregar al bloque», every button has the same width at 390 and 1440 px.
- **SC-006**: On a phone, the house's name is in the first screen of its page.
- **SC-007**: The automated layout sweep and accessibility checks pass on every changed page at 390,
  1280 and 1440 px.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **Information disclosure**: the security page shows sessions with their browser, system,
  approximate place and last-active time; only the signed-in user's own sessions may appear.
- **Spoofing**: the admin passkey prompt changes style only; it must keep requiring a fresh passkey
  (step-up) before the admin opens.
- **Elevation of privilege**: settings sections move to their own pages; an invitado must not reach
  Plan or Equipo by typing the address.

### Controls Applied

- Sessions and passkeys come from the existing user-scoped endpoints; the last-active time is the
  session's own update time, read for the caller's sessions only.
- The step-up flow, its methods and its checks are unchanged; only the button's style and the
  gate's heading change.
- The section pages use the same role checks the cards use today; the API keeps enforcing roles.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: An invitado opens /settings/members or /settings/plan directly; they don't see the
  section and no team or plan data is fetched for them.
- **AC-SEC-002**: A user's security page lists only their own sessions, with no other user's device.

### Official Channels and Optional Guide

036a changes no channel, integration or guest page.

## Assumptions

- The fixes are those in the review reports; where a report offers two options, the spec picks the
  one that serves both phone and desktop (the 2-column grid rather than an action sheet for
  «Agregar al bloque»; labels above values rather than stat tiles for narrow panels).
- The calendar keeps its current data: no new API is needed for the phone list, the legend or the
  hover details. The month stays in the page's state, not the address.
- A session's last-active time is its update time, which the auth library refreshes while it is in
  use; it is approximate («hace 2 horas»), which is enough for this page.
- Translating the device label needs the browser and system as separate parts; the stored English
  label is not shown as is.
- No new dependencies and no migration.
- The coordinator checks staging at 390 and 1440 px after the merge, including the month bar
  between a short and a long month.
