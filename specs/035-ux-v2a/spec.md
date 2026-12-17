# Feature Specification: UX V2a, shared components and the High bugs (035)

**Feature Branch**: `035-ux-v2a`

**Created**: 2026-12-15

**Status**: Draft

**Input**: User description: "V2 UX stage, part a (packages 1–5 of the UX/UI review of 2026-12-15,
approved by the founder on 2026-12-15): 1 button hierarchy; 2 filters, selects and segmented
controls, including the «Incluir demo» rule; 3 page header and navigation; 4 stat tiles and
panels (one currency format; earnings «₡2 200 acumulados · se paga al llegar a ₡5 000» with a
progress bar; analytics axes, today dashed); 5 dense lists and tables on desktop, list-detail
panes. Fix the High bugs D-03 (counts) and the D-01/D-02 cuts here. Admin pages at phone width get
a 390-px pass with the same checks. The reset-date follow-up («31 dic, 18:00») goes here: the reply
month moves to Costa Rica time, with billing days on the same clock."

## Overview

On 2026-12-15 the coordinator reviewed 38 staging pages on desktop (1440 and 1280 px), the host
portal on phone (390 and 320 px), and the guest guide and public pages. The review found 71 issues
in three reports: desktop D-01…D-22, phone M-01…M-22, guide and public G-01…G-19 and P-01…P-08.
Most of them come from ten shared causes, each fixed once in a component or in the shared styles.
The founder approved all ten as a «V2 UX» stage, in two parts, and set the order: the B6 copy change
(#127), then V2a (packages 1–5), then V2b (packages 6–10), then 034b.

V2a is the shared components and the misleading bugs:

| Package | What changes | Findings |
|---|---|---|
| 1 Button hierarchy | One filled button per screen; row actions secondary; the rest in a «…» menu; destructive actions in red text, last, always confirmed | D-08, D-09, M-01, M-05, M-06, M-08, M-12, P-07 |
| 2 Filters, selects, segmented controls | Selects as wide as their text; filters in one row; segmented controls that never wrap, with a white selected pill; one «Incluir demo» rule; counts that match the list | D-01, D-02, D-03, D-05, D-17, M-07 |
| 3 Page header and navigation | One page header and one back control; one content width and margin in both portals; the active property tab always visible on phone; Cuenta and Cerrar sesión in «Más» | D-10, D-18, D-22, M-03, M-11, M-17, M-18 |
| 4 Stat tiles and panels | One compact stat tile; one money format; earnings progress; analytics chart axes and a dashed today | D-06, D-07, D-19, D-20, M-04, M-14, M-15 |
| 5 Dense lists and tables | Table rows on desktop; repeated questions grouped; list-detail panes at full height | D-14, D-15, D-16, M-12, M-21 |

V2a also takes two items that are not in the packages:

- **The reply month in Costa Rica time.** H14 says «Se renuevan el 31 dic 2026, 18:00» because the
  month of AI replies starts at midnight UTC and the page shows it in Costa Rica time. Hosts expect
  «1 ene». The month moves to Costa Rica's calendar, and 034b's billing days use the same clock.
- **Admin pages at 390 px.** The phone review could not open admin pages (the passkey step-up), so
  V2a checks them at 390 px with the same checks.

V2b (calendar, long forms and the guide editor, the guide's own desktop layout, copy and no-stay
cases, public pages and accessibility details, the distance slider) has its own spec. Findings
G-18 (the Wi-Fi password on the property link is the host's setting, no change) and P-04 (legal
pages, for the lawyer under OQ-35) are out of V2.

## Clarifications

### Session 2026-12-15

Decided by the founder on 2026-12-15, through the coordinator («Sí, a todo»):

- All ten fix packages are approved as V2, in the order B6 copy → V2a (1–5) → V2b (6–10) → 034b.
  The High bugs D-03 (counts) and D-01/D-02 (cut controls) are fixed in V2a.
- Decision 5, «Incluir demo»: totals and counters never count demo data unless the box is ticked.
  The rule is the same on every admin page, and counts always match the visible list.
- Decision 8: repeated questions are grouped («19 veces · 3 casas») with one answer. This also
  settles V1 question 23 (docs/audit/visual-review.md).
- The reset date: prefer moving the reply month to Costa Rica time, with billing days on the same
  clock (034b).
- Each finding's fix is the one in the review reports; the founder approved them with the
  packages. Decisions 3 (distance slider), 4 (the guide's desktop layout), 6 («Beneficios» and
  «correo») and 7 (the phone calendar) belong to V2b.

New questions, sent through the coordinator on 2026-12-15, each with a recommendation. The founder
approved all three as recommended on 2026-12-15 («Sí, las tres»):

- V2a-1: What name does the stays page use? → A (founder-confirmed 2026-12-15): «Calendario» everywhere
  (menu, tab bar, page title, back links), because the page is the month grid and the founder's
  decision 7 calls it the calendar. English: "Calendar".
- V2a-2: Which questions count as «the same question»? → A (founder-confirmed 2026-12-15): questions with
  the same text once case, accents, punctuation and extra spaces are ignored, across all houses in
  the account. A question asked in two languages stays in two groups; grouping by meaning would
  need a paid AI call on every question. The group shows how many times and in how many houses,
  and one answer goes to each of those houses' guides.
- V2a-3: When does the reply month switch to Costa Rica time? → A (founder-confirmed 2026-12-15): at the
  deploy. Replies already counted stay where they were counted, so the month in progress moves by
  at most its last 6 hours, and nothing is reset or granted twice. The daily limits hosts see (guide
  AI help, document extraction, test chat) move to Costa Rica's midnight at the same time, so there
  is one clock.

After the merge (#128), the coordinator's staging check on 2026-12-15 passed with four notes, and
the auditor left two notes on #128. They are fixed in a follow-up PR on the same spec:

- Souvenirs lists the demo shops' souvenirs: staging has six. FR-012 assumed Souvenirs had no demo
  data, so the page gets the shared «Incluir demo» box, and the shop's «Demo» chip gets its gap.
- Analítica's «Preguntas sin respuesta» counts the questions asked in the period, so it names the
  period like its neighbours (FR-028). Inicio and Preguntas keep the all-time pending count.
- Compras y auditoría: the «Código» hint sits on the label's line, so «Mes», «Comercio» and
  «Código» line up; a code error shows under the row.
- Extras requests on a phone show the status and «Vence» under the title, not beside it.
- The Preguntas tick boxes already have a 44 px tap area (their label); an e2e check now says so.
- A question answered or discarded on its own card leaves the bulk selection, and a failed bulk
  discard says so instead of «No pudimos cargar…». The cap of 1,000 questions per call stays a
  follow-up.

Kept from spec 031b: exports and money actions («Exportar lista para el banco», «Pagado», the
collections export) never include demo data, whatever «Incluir demo» says. V2a changes what the
box shows and counts, not what money actions do.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - One clear action per screen (Priority: P1)

A host or staff member opens any portal page and sees at most one filled button: the page's main
action. Actions on each row are bordered or tinted buttons, and the less common ones are in a «…»
menu. Actions that remove, cancel, revoke or unpublish are red text, placed last or in the menu,
and always ask for confirmation in the app's own dialog.

**Why this priority**: Today Preguntas shows 19 filled «Responder», Compartir 5, and on phone each
extra has six full-width buttons. «Sacar de la red» and «Quitar» are the loudest controls on their
pages, while «Cancelar estadía», «Revocar» and «Despublicar» look like «Editar». Users cannot tell
the main action from a dangerous one.

**Independent Test**: Visit each host and admin page at 390, 1280 and 1440 px and count visible
filled buttons; trigger every destructive action and check it asks for confirmation first.

**Acceptance Scenarios**:

1. **Given** the Preguntas page with pending questions, **When** it loads, **Then** no row has a
   filled button; each row's «Responder» is a secondary button.
2. **Given** a property's Compartir page with several stays, **When** it loads, **Then** each stay
   has one compact «Copiar enlace» button and a «…» menu holding the rest; «Revocar» in that menu
   is red and asks for confirmation.
3. **Given** the extras catalog on phone, **When** it loads, **Then** each extra shows its card
   (tap opens «Editar») and one «…» menu with Ocultar, Mover arriba, Mover abajo, Copiar a otras
   propiedades and Eliminar; Eliminar is red and confirmed.
4. **Given** a guide block in the editor, **When** the host opens the block's «…» menu, **Then**
   «Quitar» is there in red and asks for confirmation; no filled red button is on the page.
5. **Given** a published guide with no pending changes, **When** the editor loads, **Then** the
   header shows «Publicada ✓» (not a filled «Publicar») and one «…» menu that opens downward, with
   «Despublicar» in red; with pending changes it shows a filled «Publicar cambios».
6. **Given** the admin business detail, **When** it loads, **Then** «Sacar de la red» is red text,
   last, and asks for confirmation; the page has no filled red button.
7. **Given** the public home on phone, **When** it loads, **Then** only the hero's «Empieza
   gratis» is filled, and the header's button is at least 44 px tall.

---

### User Story 2 - Filters that fit, and counts that match (Priority: P1)

Staff and hosts filter lists with selects as wide as their longest option, in one toolbar row
above the list, and with segmented controls that never wrap. Every count next to a filter equals
the number of rows the list shows. On every admin page, «Incluir demo» works the same way:
unticked, demo data is neither listed nor counted; ticked, it is listed and counted.

**Why this priority**: D-03 is misleading: «Todos 2 / Activos 2» sits above a list of 8 businesses.
D-05 is misleading too: the same box says «las cifras también la cuentan» on two pages and «Los
totales nunca cuentan la demo» on two others. D-01 cuts «Todos los comercios» and D-02 wraps
«Fuera 0» onto a second line.

**Independent Test**: With demo and real businesses in the database, open each admin page with
the box unticked and ticked, and compare every count and total with the visible rows.

**Acceptance Scenarios**:

1. **Given** 6 demo and 2 real businesses, **When** staff open Comercios with «Incluir demo»
   unticked, **Then** the list shows 2 businesses and the filter says «Todos 2»; **When** they tick
   it, **Then** the list shows 8 and the filter says «Todos 8».
2. **Given** any admin page with «Incluir demo», **When** it loads, **Then** the box sits in the
   page header's toolbar with the same help text on every page.
3. **Given** Compras › Todas las compras at 1280 px, **When** it loads, **Then** «Mes», «Comercio»
   and «Código» sit in one row above the list and its detail, and «Todos los comercios» is not
   cut.
4. **Given** Comercios at 1280 px and at 390 px, **When** it loads, **Then** the status filter is
   on one line, with equal segments, and the selected one is a white pill on gray.
5. **Given** the guide preview, **When** it loads, **Then** «Ver como» is a radio list on desktop
   and one pop-up button («Ver como: Estadía ▾») on phone, never three stacked lines.
6. **Given** Ajustes, **When** it loads, **Then** the «Tono» control is 32–36 px tall.
7. **Given** Compras y auditoría, **When** it loads, **Then** its sections are page tabs (not a
   segmented control), and Compras / Canjes under them is a segmented control.

---

### User Story 3 - Know where you are (Priority: P2)

Every page has the same header: a title, an optional subtitle, actions on the right, and a back
control only when the page has a real parent. Content starts at the same left edge and keeps the
same width and margin in the host and admin portals. On phone, the active property tab is always in
view and an edge shadow shows there are more tabs. «Cuenta» and «Cerrar sesión» are in the «Más»
menu.

**Why this priority**: Each property tab has a different header and back link («‹ Todas las
propiedades», «‹ ‹ Resumen», «Volver a la propiedad», none); content starts at 296, 440 or 536 px;
on phone the active tab can be off screen and sign-out is five screens deep.

**Independent Test**: Visit every property tab and every top-level page at 390 and 1440 px and
compare the header, the back control and the content's left edge.

**Acceptance Scenarios**:

1. **Given** any property page, **When** it loads, **Then** the header shows the property name,
   the tabs and the page title, with the content's left edge in the same place on every tab and no
   back link to a sibling tab.
2. **Given** a sub-page (stay detail, /settings/security, a guide block), **When** it loads,
   **Then** one back control («‹ Calendario», «‹ Ajustes», «‹ Guía») sits above the title.
3. **Given** the property Compartir page on phone, **When** it loads, **Then** the «Compartir» tab
   is visible and marked as current, and the tab row shows an edge shadow where more tabs are.
4. **Given** a host on phone, **When** they open «Más», **Then** the menu lists «Cuenta» and
   «Cerrar sesión», and the «Más» button announces that it opens a menu and whether it is open.
5. **Given** /properties at 1440 px, **When** it loads, **Then** «Agregar propiedad» is at the top
   right, search and filter share one row, and the grid shows 3 or more columns.
6. **Given** a 320-px screen, **When** the host portal loads, **Then** the workspace name and the
   role are readable (two lines allowed), not cut to «Demo · Guide…».

---

### User Story 4 - Numbers you can read at a glance (Priority: P2)

Every number summary uses the same compact stat tile, every amount of money uses the same format,
the earnings page says plainly how much has built up and when it is paid, and the analytics chart
has axes, with today drawn dashed because the day is not over.

**Why this priority**: /home's four cards are 188 px tall in a 3 + 1 grid and push «Llegadas y
salidas» below the fold; money shows as «USD 85,00», «85,00 US$» and «₡4 475»; «Próximo pago
₡2 200» next to «menos de ₡5 000» does not say whether the host will be paid; the chart's last
point looks like a collapse.

**Independent Test**: Open /home, /analytics, /earnings and admin Resumen, Cobros and Pagos at 390
and 1280 px and check the tiles, the money strings, the earnings line and the chart.

**Acceptance Scenarios**:

1. **Given** /home at 1280×800, **When** it loads, **Then** the four tiles sit in one row, about
   96 px tall, and the «Llegadas y salidas» and «Por hacer» headings are visible without
   scrolling.
2. **Given** /home at 390 px, **When** it loads, **Then** «Por hacer» comes first as rows at least
   44 px tall, and the tiles form a 2×2 grid; each tile opens its filtered list.
3. **Given** amounts in colones and dollars anywhere in the portal, **When** they render in
   Spanish, **Then** colones read «₡4 475» and dollars «USD 85» or «USD 8,23»; «US$» never
   appears.
4. **Given** a host with ₡2 200 earned and a ₡5 000 payout minimum, **When** they open
   Ganancias, **Then** it says «₡2 200 acumulados · se paga al llegar a ₡5 000» with a progress
   bar at 44 %.
5. **Given** /analytics, **When** it loads, **Then** the opens chart has y-axis ticks and
   gridlines, today's segment is dashed and labelled as partial, each day's value shows on hover, and
   the table alternative stays.
6. **Given** /analytics and /home, **When** they show unanswered questions, **Then** each count
   names its period («Sin respuesta · últimos 30 días»), so the two pages no longer seem to
   disagree.
7. **Given** admin Resumen, **When** it loads, **Then** the month select and «Incluir demo» sit in
   the header toolbar, and «Pendientes» lists its checks as rows with count badges, non-zero rows
   highlighted and zero rows dimmed.

---

### User Story 5 - Dense lists that fit on a desktop screen (Priority: P2)

On desktop, long lists are table rows inside a white card: text on the left, numbers on the right,
headers aligned like their cells. Repeated questions are one row with a count and one answer.
List-detail pages fill the screen height, each pane scrolls on its own, and an empty list shows no
detail placeholder.

**Why this priority**: Preguntas is 19 cards of about 210 px (4 825 px of page), mostly the same
question; tables right-align text and misalign headers; the list-detail placeholder is a short box
at the top, and «Elige un canje» shows next to «No hay canjes».

**Independent Test**: Seed 19 pending questions, 10 of them the same, in 3 houses; open Preguntas
at 1440 and 390 px; open Ganancias, Souvenirs, Cuentas and each list-detail admin page.

**Acceptance Scenarios**:

1. **Given** the same question asked 10 times in 3 houses, **When** the host opens Preguntas,
   **Then** it shows one row «¿Tienen un adaptador…?» with «10 veces · 3 casas» and one
   «Responder».
2. **Given** that group, **When** the host answers it once, **Then** the answer is added to each
   of the 3 houses' guides and the 10 questions are marked answered.
3. **Given** several groups, **When** the host selects some and chooses «Descartar», **Then** all
   their questions are discarded after one confirmation.
4. **Given** Ganancias, Souvenirs and Cuentas at 1440 px, **When** they load, **Then** text
   columns are left-aligned, number and date columns right-aligned, headers aligned like their
   cells, rows about 48 px, inside a white card.
5. **Given** Extras requests and Versiones at 1440 px, **When** they load, **Then** each item is
   a row about 56 px tall with its item, property, date, status and actions.
6. **Given** a list-detail admin page at 1440 px, **When** the list is longer than the screen,
   **Then** the list and the detail each fill the viewport height and scroll on their own;
   **When** the list is empty, **Then** only a centred empty state shows, with no «Elige…» box.
7. **Given** an extras request on phone, **When** it renders, **Then** its fields are a key-value
   grid with the deadline («Vence») next to the status.

---

### User Story 6 - The reply month follows Costa Rica's calendar (Priority: P2)

The month of AI replies starts at midnight on the 1st in Costa Rica, not at midnight UTC, so H14
says «Se renuevan el 1 de enero». The cap, the counters, the plan card, the usage tick and the
pilot report all use the same month.

**Why this priority**: Hosts read «Se renuevan el 31 dic 2026, 18:00» and think the date is wrong.
034b will bill by day on the same clock.

**Independent Test**: Count replies just before and after midnight UTC and midnight Costa Rica on
the last day of a month, and check which month each one counts in and what H14 says.

**Acceptance Scenarios**:

1. **Given** December, **When** a host opens Ajustes › Plan, **Then** it says «Se renuevan el 1 de
   enero» with no time.
2. **Given** a reply at 31 December 20:00 Costa Rica time (1 January 02:00 UTC), **When** it is
   counted, **Then** it counts in December.
3. **Given** a reply at 1 January 00:30 Costa Rica time, **When** it is counted, **Then** it
   counts in January, and a host who hit December's cap can use the chat again.

---

### User Story 7 - Admin pages work at phone width (Priority: P3)

Staff can use every admin page on a 390-px phone: nothing scrolls sideways, no control is cut,
segmented controls stay on one line, list-detail pages show the list and then the detail as its
own view with a back control, and touch targets are at least 44 px.

**Why this priority**: The phone review could not open admin pages. Staff use them mostly on
desktop, so this is a check and a fix of what it finds, not a phone design.

**Independent Test**: Visit every admin route at 390 px in the local e2e run and check the same
conditions as the phone review.

**Acceptance Scenarios**:

1. **Given** each admin route at 390 px, **When** it loads, **Then** the page does not scroll
   sideways and no select, segmented control or button text is cut.
2. **Given** Compras at 390 px, **When** staff pick a purchase, **Then** the detail opens as its
   own view with «‹ Compras», and going back keeps the list's scroll position.

### Edge Cases

- A screen with no main action has no filled button at all.
- A row with a single action shows it as a secondary button, with no «…» menu.
- A destructive action in a «…» menu still asks for confirmation; cancelling leaves nothing
  changed and returns focus to the menu button.
- A select whose longest option is wider than 280 px shows the selected text with an ellipsis and
  the full text in the list of options.
- A segmented control with more than 4 options, or with long labels, becomes a select.
- «Incluir demo» is remembered per staff member for the session, and the URL carries it so a link
  opens the same view.
- Pagination or «Ver más» on admin lists counts the same rows as the filter counts.
- A question group whose houses are no longer all in the account (one was deleted) counts only the
  houses that remain; answering adds the answer only to them.
- An invitado sees the groups but cannot answer or discard them, as with single questions today.
- A house in the group has no block of the kind the host picks (the host removed it): that house's
  questions stay pending and the result says which house was skipped. Custom blocks can be picked
  only when the group has one house.
- A question asked again after the group was answered starts a new group.
- An amount of zero shows as «₡0» or «USD 0»; a negative correction shows with a minus sign.
- An earnings balance at or above the minimum says «se paga el …» with the next payment date
  instead of the progress bar.
- The analytics chart on a period with no data shows an empty state, not an empty axis.
- A reply counted under the old UTC rule is not moved: it stays in the day and month it was
  counted in (V2a-3).
- At 320 px, the header and the tab row stay usable; text may wrap to two lines.

## Requirements *(mandatory)*

### Functional Requirements

**Buttons (package 1)**

- **FR-001**: Each portal screen MUST show at most one filled (primary) button, for its main
  action; pages without a main action show none.
- **FR-001b**: Every button MUST use one of the shared styles (filled, secondary, quiet, link,
  destructive); none falls back to the browser's default look.
- **FR-002**: Actions on list rows MUST be secondary (bordered or tinted) buttons; a row with more
  than two actions MUST show at most one visible button plus a «…» menu with the rest.
- **FR-003**: Destructive actions (remove, delete, cancel, revoke, unpublish, take off the network,
  sign out of all sessions) MUST be red text, placed last or in the «…» menu, and MUST ask for
  confirmation in the app's own dialog; none is a filled button.
- **FR-004**: The «…» menu MUST be keyboard and screen-reader usable (button with menu semantics,
  arrow keys, Escape closes and returns focus) and MUST open within the viewport.
- **FR-005**: The guide editor header MUST show «Publicar cambios» (filled) only when the draft
  differs from the published guide, and «Publicada ✓» otherwise, with the other actions in one
  «…» menu.
- **FR-006**: The extras catalog MUST open «Editar» by tapping the card and MUST move Ocultar,
  the two moves, Copiar a otras propiedades and Eliminar into the item's «…» menu.
- **FR-007**: The public home MUST show one filled button per screen and a header button at least
  44 px tall on phone.

**Filters and segmented controls (package 2)**

- **FR-008**: Selects MUST size to their content, at least 180 px and at most 280 px wide on
  desktop, and full width on phone.
- **FR-009**: On list pages, all filters (selects, search, segmented control, «Incluir demo») MUST
  sit in one toolbar row above the list, or above the list-detail split, wrapping only between
  controls.
- **FR-010**: Segmented controls MUST never wrap, MUST be 32–36 px tall with equal segments, and
  MUST show the selected segment as a white raised pill with dark text on a gray track; controls
  with more than 4 or long options MUST be a select or a radio list instead.
- **FR-011**: Page-level navigation between sections (Compras y auditoría) MUST use tabs, not a
  segmented control.
- **FR-012**: «Incluir demo» MUST be one shared control in the page header of every admin page
  that lists or totals data that can be demo (Resumen, Comercios, Compras y auditoría, Cobros, Pagos,
  Cuentas, Souvenirs), with one help text: unticked, demo data is neither
  listed nor counted; ticked, it is listed, counted and totalled.
- **FR-013**: Every count shown next to a filter or a tab MUST equal the number of rows that the
  list shows for that filter, with the same «Incluir demo» state.
- **FR-014**: Exports and money actions MUST keep ignoring demo data, whatever «Incluir demo»
  says (spec 031b).

**Header and navigation (package 3)**

- **FR-015**: Every portal page MUST use one page header: title, optional subtitle, actions on the
  right, and a back control only when the page has a real parent.
- **FR-016**: The back control MUST be one component, «‹ {parent}», at least 44 px tall on phone;
  back links to sibling tabs MUST be removed.
- **FR-017**: Host and admin pages MUST share one content width (left-aligned, at most about
  1120 px) and the same side padding (32 px on desktop).
- **FR-018**: Property pages MUST share one header (property name, tabs, page title, actions); on
  phone, the active tab MUST scroll into view and the row MUST show an edge shadow where more tabs
  are.
- **FR-019**: The phone «Más» menu MUST list «Cuenta» and «Cerrar sesión» (the admin menu too),
  and the «Más» button MUST expose that it opens a menu and whether it is open.
- **FR-020**: The stays page MUST use one name in the menu, the tab bar, the page title and the
  back links (V2a-1).
- **FR-021**: /properties MUST show «Agregar propiedad» at the top right, search and filter in one
  row, and a grid of cards at least 260 px wide that fills the width.
- **FR-022**: The admin sidebar MUST not underline the «Admin» badge or «Portal de anfitrión»;
  disabled buttons MUST keep a legible label; a page MUST show one empty message per empty list;
  and an action with nothing to act on MUST be disabled.

**Stat tiles, money and charts (package 4)**

- **FR-023**: One stat tile component MUST be used for every number summary in both portals:
  label, value, optional period and optional link, about 96 px tall on desktop and 80 px on phone,
  in one row on desktop and a 2×2 grid on phone. *(2026-12-16, spec 038 FR-012 and FR-029: a tile may
  also have one line of context, and is as tall as it needs.)*
- **FR-024**: /home MUST show «Llegadas y salidas» and «Por hacer» without scrolling at 1280×800;
  on phone, «Por hacer» comes first as rows at least 44 px tall.
- **FR-025**: Each currency MUST have one formatter used everywhere: colones in whole units
  («₡4 475»), dollars as «USD 85» for whole amounts and «USD 8,23» otherwise, in the member's
  number format.
- **FR-026**: Ganancias MUST show the built-up balance and the payout minimum as one line with a
  progress bar («₡2 200 acumulados · se paga al llegar a ₡5 000»), and the next payment date once
  the minimum is reached.
- **FR-027**: The analytics opens chart MUST have y-axis ticks and gridlines, draw the current
  (partial) day dashed with a label, show each day's value on hover, and keep the table
  alternative for keyboard and screen-reader users. *(2026-12-16, spec 038 FR-030: a soft fill under the
  line, the highest day labelled, no dot per day, and each day's number with the keyboard too.)*
- **FR-028**: Every KPI that depends on a period MUST name the period.
- **FR-029**: Admin Resumen MUST put the month select and «Incluir demo» in the header toolbar and
  show «Pendientes» as rows with count badges, non-zero rows highlighted.

**Lists and tables (package 5)**

- **FR-030**: One table style MUST be used for tabular data: text left, numbers and dates right,
  headers aligned like their cells, rows about 48 px, inside a white card, with the row's actions
  aligned with the row's text.
- **FR-031**: On desktop, Preguntas, Extras requests and Versiones MUST show items as rows about
  56 px tall; on phone they stay cards, with a request's status and «Vence» under its title.
  *(2026-12-16: an Extras request is a row about 95 px tall with its note; `extras-layout.spec.ts`
  limits the height. It had grown to 541 px at 1440 px beside the side column, which is gone; see
  spec 032a FR-029.)*
- **FR-032**: Preguntas MUST group pending questions with the same normalized text across the
  account's houses (V2a-2), showing «N veces · M casas», one «Responder» and one «Descartar».
- **FR-033**: Answering a group MUST add the answer, in one step, to the block of the chosen kind in
  each of the group's houses, publish each house's guide when the host asks, and mark those
  questions answered; it MUST need the same role as answering one question today.
- **FR-034**: The host MUST be able to select several groups and discard them with one
  confirmation. A question settled on its own card leaves the selection; a failed discard says so.
- **FR-035**: List-detail pages MUST fill the viewport height on desktop with each pane scrolling
  on its own, show a centred empty state, and show no detail placeholder when the list is empty;
  on phone the detail is its own view with a back control.
- **FR-036**: Extras requests on phone MUST show their fields as a key-value grid with the
  deadline next to the status. *(2026-12-16: replaced by the card in spec 032a FR-029: name and
  price, «Para» and «Vence», the house and stay, the note, and both buttons at full width.)*

**Reply month and phone width**

- **FR-037**: The month of AI replies MUST start at 00:00 on the 1st in Costa Rica
  (America/Costa_Rica) for the cap, the per-day usage, the AI-help cap, the plan card, the usage
  banner, the usage emails and the pilot report, from the deploy (V2a-3).
- **FR-038**: H14 and the usage banner MUST show the renewal as a date only («Se renuevan el 1 de
  enero»); the usage emails MUST show it in Costa Rica time, with no «UTC».
- **FR-038b**: The daily limits hosts see (guide AI help, document extraction, test chat) MUST
  reset at midnight Costa Rica time (V2a-3).
- **FR-039**: Every admin page MUST meet at 390 px: no sideways scroll, no cut control text,
  segmented controls on one line, touch targets at least 44 px.

**Cross-cutting**

- **FR-040**: All new and changed text MUST exist in Spanish and English; all changed pages MUST
  meet WCAG 2.2 AA and stay within the portal bundle budget.
- **FR-041**: Code replaced by the shared components MUST be deleted in the same change (plan
  §2.2).

### Key Entities

- **Question group**: a view over pending unanswered questions with the same normalized text in
  one account: the text, how many questions, which houses, the latest date.
- **Reply month**: the calendar month in Costa Rica time that the AI reply cap and counters use.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On every host and admin page at 390, 1280 and 1440 px, at most one filled button is
  visible, checked by an automated sweep.
- **SC-002**: On the same pages and widths, no element scrolls sideways, no segmented control
  wraps, and no select's selected text is cut when it is under 280 px wide.
- **SC-003**: On every admin page, every count equals the rows listed, with «Incluir demo» both
  unticked and ticked, checked against seeded demo and real data.
- **SC-004**: /home at 1280×800 shows the four tiles and the «Llegadas y salidas» and «Por hacer»
  headings without scrolling.
- **SC-005**: Preguntas with 19 pending questions, 10 of them the same, is at least 60 % shorter
  on desktop than today.
- **SC-006**: No rendered page shows «US$»; colones and dollars match FR-025 on every money page.
- **SC-007**: Every destructive action asks for confirmation before anything changes.
- **SC-008**: Automated accessibility checks find no new violations on changed pages at 390 and
  1280 px.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **Tampering**: answering a question group writes to several houses' guides at once; a caller
  could try to include a question or a block from another account, or answer without the role.
- **Information disclosure**: «Incluir demo» moves into the URL; demo and real data are both staff
  data, but the parameter must not widen what a non-staff caller sees.
- **Denial of service**: grouping runs on every Preguntas load.
- **Repudiation**: destructive actions that move into menus must keep their admin log entries.

### Controls Applied

- The group answer needs `properties.manage`, as one answer does today, and reads the group's
  questions and blocks in the request's transaction, so row-level security keeps them to the
  account; it goes through the guide's own services (item creation, publish), one house at a time.
- «Incluir demo» stays a staff-only parameter on staff-only endpoints; exports and money actions
  ignore it (FR-014).
- Grouping is done in one indexed query per account and page; no AI call is made (V2a-2).
- Staff actions keep step-up and the admin log unchanged; only their placement and style change.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: An invitado calls the group answer endpoint and gets 403; a host names a question
  from another account in a group action and gets 404, and nothing is written.
- **AC-SEC-002**: A host passes `includeDemo=1` to a host endpoint; nothing changes.
- **AC-SEC-003**: Staff tick «Incluir demo» and export the bank payout list or mark a batch
  «Pagado»; no demo payout is in the file or marked paid.

### Official Channels and Optional Guide

V2a changes no channel or integration. The guest guide is untouched in V2a.

## Assumptions

- The fixes are the ones in the review reports; where a report offers two (for example a «…» menu
  or plain red text), the spec picks the one that serves both phone and desktop.
- The app's own confirm dialog (spec 032c) is reused for every confirmation.
- Costa Rica has no daylight saving time; its offset is UTC−6 all year.
- The coordinator checks staging at 390 and 1440 px against the findings after each merge.
- No new dependencies; any migration only adds (an index for grouping, if needed).
