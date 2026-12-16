# Research: UX V2b, part 1 (036a)

Each decision follows the review's fix for its finding. Paths are relative to the repo root.

## R1 – The timeline fits from 1280 px (D-04, FR-001 to FR-006)

- **Decision**: the timeline grid is `10rem repeat(N, minmax(1.5rem, 1fr))` and loses its fixed
  `min-width: 56rem` from 1280 px. Between 768 and 1279 px it keeps a minimum width and scrolls
  inside `.calendar-scroll` with a visible scrollbar; the house column is `position: sticky; left:
  0`. Day headers show the number and the narrow weekday from `Intl.DateTimeFormat(locale,
  { weekday: "narrow" })`; weekend columns are shaded by one gradient per month on every row's
  track (equal columns make the stops exact), and today's header is marked. Bars and month-grid
  chips are one line (`white-space: nowrap; text-overflow: ellipsis`). Hovering or focusing a bar
  shows one shared details box (`position: fixed`, from the bar's rectangle), closed on scroll and
  Escape; the bar's accessible name carries the same lines, marks included. A `CalendarLegend`
  under the grid lists the five marks with their labels.
- **Rationale**: at 1280 px the content column is about 990 px; 160 px for houses leaves about 26
  px per day for 31 days, so 24 px always fits. A tooltip inside the bar would be cut by the
  timeline's own scroll box below 1280 px, so the details box is drawn over the page.
- **Alternatives considered**: a popover on click (an extra click before navigating, and the bar is
  already a link); hiding names on short stays (loses the main information).

## R2 – The month bar (founder decision, V2b-«Hoy», FR-007 to FR-010)

- **Decision**: a `MonthBar` component: two icon buttons (inline SVG chevrons, `.icon-button`: no
  border, 44×44 px, focus ring), and between them a `.month-slot` grid where the twelve month labels
  of the shown year are stacked in the same cell (`grid-area: 1 / 1`), all `visibility: hidden` and
  `aria-hidden` except the current one inside the `h2` with `aria-live="polite"`. The slot's width
  is therefore the widest label in the current language and font, with no measuring. Text is
  centred with `font-variant-numeric: tabular-nums`. «Hoy» is a `button.button-link` after the
  bar; on the current month it gets `visibility: hidden` (kept in layout, out of the accessibility
  tree and the tab order). The toolbar uses `align-items: flex-end`, and the bar's height matches a
  select's, so the bottoms line up.
- **Rationale**: stacking real labels follows the font and the language exactly, including «de
  2026» and future years; no width constant to maintain.
- **Alternatives considered**: a fixed `ch` width (font-dependent, wrong for proportional
  digits); measuring with JavaScript (a layout shift on first paint).

## R3 – The phone calendar (decision 7, M-09, FR-011 to FR-015)

- **Decision**: `agenda()` in `apps/portal/lib/calendar.ts` returns entries only for a stay's
  arrival day and departure day inside the month, and one «En casa» entry on the 1st for a stay
  that covers the whole month. Departures sort before arrivals on the same day. After the first
  render the view scrolls today's day (or the next day with an entry) to the top with
  `scrollIntoView`, with a `scroll-margin-top` for the sticky month bar. The filters move into a
  `CalendarFilters` sheet (the existing `Modal`) opened by «Filtros», whose label adds the number of
  filters on. Marks render as `.calendar-tag` text chips. `calendar.continues` is deleted.
- **Rationale**: decision 7 as approved; the list for ten five-night stays drops from 50 to 20
  rows.
- **Alternatives considered**: a week strip (a new pattern to learn; the review asked for a list).

## R4 – Ajustes as an index (package 7, D-21, M-10, FR-016 to FR-019)

- **Decision**: `app/[locale]/(app)/settings/layout.tsx` wraps every settings route in
  `SettingsShell`: on a section page from 1024 px a sidebar (`SettingsSidebar`, the same list as the
  index, current item `aria-current="page"`) plus the page; on /settings itself and on phone, the
  page only. `/settings` renders `SettingsIndex`: grouped rows (title, one-line description,
  chevron) built from `settingsSections(role)`. New pages `/settings/assistant`, `/settings/plan`,
  `/settings/members` render today's cards as pages, each with `PageHeader` and `back` to Ajustes.
  `lib/redirects.ts` loses the three anchor redirects; the index, on mount, replaces `#asistente`,
  `#plan` or `#equipo` with the matching page. Links to `/settings#…` in the portal are updated.
- **Rationale**: the iOS Settings pattern the founder approved; the sidebar answers D-21 without a
  second navigation model.
- **Alternatives considered**: tabs on one page (still one long page on phone); a desktop page that
  shows the first section beside the list (it would load a form on phone for nothing).

## R5 – Fixed «Guardar» and form sections (D-11, M-10, FR-020 to FR-022)

- **Decision**: `SaveBar` is the form's last child, `position: sticky; bottom: 0` (plus the phone
  tab bar's height below 768 px), with the primary «Guardar» and an optional status. Being sticky
  inside the form, it ends with the form, so it never covers content after it; `scroll-padding-
  bottom` keeps focused fields above it. `FormSection` renders a section's `h2` (20 px) and
  description and a `fieldset` with a visually hidden legend for its fields; from 1024 px it is a
  `17.5rem 1fr` grid, on phone the fields sit in a white card. «Datos» moves from `page-narrow` to
  the standard page width so the two columns fit.
- **Rationale**: sticky keeps the bar in the form's flow; no extra state.
- **Alternatives considered**: `position: fixed` (needs manual padding and breaks inside modals).

## R6 – The guide editor (D-13, M-02, FR-023 to FR-026)

- **Decision**: `MediaUploadButton` renders the visually hidden input (`position: absolute`) and
  the button as siblings, with no wrapper, and reports errors to its parent, which shows them under
  the row. `.add-to-block .actions` becomes `grid-template-columns: repeat(2, minmax(0, 1fr))` on
  phone and `repeat(auto-fit, minmax(7.5rem, 1fr))` from 1024 px. `CoverUpload` uses the same
  input pattern. The text toolbar is `flex-wrap: nowrap; overflow-x: auto` below 768 px with a
  `mask-image` fade on the side that has more. The «Ayuda con IA» rows share `justify-content`.
- **Rationale**: the wrapper and its `1fr 1fr` grid cause the gaps; removing it fixes every upload
  button at once.
- **Alternatives considered**: one «Agregar» button with an action sheet (hides the options that
  hosts use most).

## R7 – The property summary (M-13, FR-027 to FR-029)

- **Decision**: in `property-facts.tsx` the header (back link, name, badges) comes before the cover
  in the DOM; from 1024 px the cover stays in the side column. `PropertyCover` shows the photo with
  one «Editar foto» button opening a `Modal` with the description, «Cambiar foto» and «Quitar»; with
  no photo it keeps the single «Agregar foto». `SetupSteps` with at least one step done renders a
  `<details>` whose summary is «N de 4 listos» and the next step's action beside it.
- **Rationale**: DOM order gives screen readers the same order as the eye; the sheet keeps the
  page short.

## R8 – Portal details (package 10, FR-030 to FR-035)

- **Decision**:
  - **D-12**: asides get `container-type: inline-size`; `.facts-list` and `.channel-summary` stack
    label over value under `@container (max-width: 22.5rem)`; values that are phones or codes get
    `white-space: nowrap`.
  - **M-16**: a `.link-row` class (`inline-flex`, `align-items: center`, `min-height:
    var(--tap-min)`) on stand-alone links: «Ver en Preguntas ›», «Cambiar en Ajustes ›», «Ver el
    registro de seguridad ›», «Copiar enlace o mensaje en Compartir» and the like.
  - **M-19**: `describeUserAgent` becomes `deviceParts(userAgent)` in
    `packages/domain/src/auth/device.ts` (browser and system or `null`), and the API builds its
    stored label from it. Seguridad formats `t("device", { browser, os })` from each session's
    `userAgent`, falling back to the stored label; sorts this device first, then by `updatedAt`;
    shows «Activa {relative}» with the relative formatter already used in Extras; moves «Cerrar las
    demás sesiones» above the list; passkeys show their name (or «Passkey») and «Agregada el
    {date}».
  - **M-20**: `start-options.tsx` marks «A mano» as recommended below 768 px and the path's choice
    from 768 px; the recommended card's main action is the filled button at each width (two CSS
    classes that apply the primary look in their range).
  - **M-22**: `StepUpDialog` gives the single method's button the primary style; `AdminGate`
    renders only the dialog while it is open, so its heading is not repeated behind the backdrop.
  - **D-21**: `business-form.tsx` puts short fields in `.field-short` (max 12rem), uses
    `.field-hint` for help text, and makes «Guardar» primary; `.field-row-3` uses equal columns.
- **Rationale**: each is the review's own fix at the smallest scope.
