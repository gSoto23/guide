# Research: UX V2a (035)

Facts below come from reading the code on main 958164e. Line numbers are approximate.

## R1 Button styles

- **Today**: `button, .button` (globals.css ~L151) is full width and 48 px with no colour, so a bare
  `className="button"` (about 35 places, mostly admin) falls back to the browser's grey. Filled:
  `.button-primary`; bordered: `.button-secondary`; text: `.button-link`, `.link-button`,
  `.button-quiet`; red: `.button-danger` (filled) and `.button-danger-quiet` (outline).
  `button-small` is used in `calendar/stay-view.tsx` but never defined.
- **Decision**: the base `.button` gets the secondary look (white, border, green text), so a bare
  `button` is a secondary button. `.button-danger` stays filled red and is used only by the confirm
  dialog's confirm button (and the admin status dialog's); page destructive actions use
  `.button-danger-quiet`, restyled as red text with no fill. `.button-small` is defined (36 px).
  Row actions use `.button-secondary` or `.button-quiet`; the one filled button per screen stays
  `.button-primary`. *(2026-12-16, founder: on Extras › Pedidos only, «Aprobar» is tinted green,
  `.button-tint`. In Ajustes › Equipo, «Invitar» is that one filled button, and «Enviar invitación»
  takes its place while the form is open.)*
- **Pages to change** (from the code map): Compartir (`share/share-screen.tsx`,
  `share/stays-card.tsx`, `share/stay-message-dialog.tsx`), Preguntas
  (`questions/question-card.tsx`), Extras requests (`extras/extras-screen.tsx`), the guide editor
  (`guide/builder/guide-builder.tsx`, `block-editor.tsx`, `guide/item-card.tsx`,
  `guide/step-form.tsx`), Ajustes (`settings/team-card.tsx` «Enviar invitación» becomes
  secondary), /properties/new (`properties/start-options.tsx`, «Subir archivo» secondary), admin
  business detail (`admin/business-detail.tsx`), the extras catalog
  (`extras/property-extras.tsx`), stays (`properties/stays-list.tsx`, its inline confirm replaced
  by the app dialog), passkey «Quitar» (`security-settings.tsx`, now confirmed), the public home
  header button.
- **Alternatives**: a `<Button>` component for every button (rejected: 300+ call sites and no
  behaviour to share; the classes are the contract).

## R2 The «…» row menu

- **Today**: `guide/builder/more-menu.tsx` is a disclosure only for the builder; the shell «Más» is
  a popover in `shell/nav-link.tsx`. There is no row menu.
- **Decision**: `components/row-menu.tsx`: a button («Más acciones», with `aria-haspopup="menu"`
  and `aria-expanded`) and a `role="menu"` list of `menuitem` buttons; arrow keys, Home/End,
  Escape and outside click close it and return focus; it opens downward and flips up when it would
  leave the viewport. Items may be `danger` (red) and call `useConfirm`. The builder's `MoreMenu`
  is rewritten on it and its own CSS is deleted.
- **Admin confirm**: the app's `ConfirmProvider` is mounted in the admin layout too, so admin
  destructive actions that have no dialog of their own can use it.

## R3 Segmented controls

- **Today**: `div.segmented` sets `flex-wrap: wrap` (~L2306); variants for links
  (`.extras-tabs`, `.audit-tabs`, `.audit-kinds`, `.preview-modes`) and radios
  (`.segmented-choice`). The selected segment is filled green.
- **Decision**: one rule for all variants: `display: inline-grid; grid-auto-flow: column;
  grid-auto-columns: 1fr`, no wrap, 34 px, gray track, the selected segment a white pill with a
  shadow and dark text (`aria-pressed="true"`, `aria-current`, `:checked`). On phone a control wider
  than the screen scrolls inside its own track rather than wrapping. Users that break the
  4-short-options rule change type:
  - guide preview «Ver como» (`guide/preview/preview-modes.tsx`): a radio list on desktop and a
    `<select>` («Ver como») on phone;
  - Compras y auditoría (`admin/audit/purchases-audit.tsx`): page tabs (`role="tablist"`-free
    links with `aria-current="page"`, styled as underlined tabs like the property tabs); Compras /
    Canjes under them stays segmented;
  - Ajustes «Tono» (`settings/assistant-settings-card.tsx`): segmented at 34 px.
  - Admin Comercios status filter: moves out of the 352 px list column into the page's filter bar,
    where its four segments fit.

## R4 Filters and «Incluir demo»

- **Today**: `admin/demo.tsx` (`IncludeDemo`, `DemoBadge`) with two help texts; Resumen and
  Compras count demo when ticked, Cobros and Pagos list it but keep tiles real-only, and Comercios
  counts real only while listing everything (`businesses.service.ts` ~L81–122, no `includeDemo`).
  Cuentas lists demo accounts with a «Demostración» status. Souvenirs have no demo flag.
  `lib/admin/demo.ts` `withDemo()` adds `includeDemo=true` to the API path; the page keeps the box
  state in its URL (`?demo=1`).
- **Decision**:
  - One `FilterBar` (server component, CSS `.filter-bar`) in the page header: selects sized by
    `width: auto; min-width: 180px; max-width: 280px` (full width under 600 px), search, segmented
    control and the demo box in one wrapping row. Compras › Todas: «Mes», «Comercio» and «Código»
    move into it, above the list-detail split.
  - One help text `admin.demo.help`: unticked, demo rows are neither listed nor counted; ticked,
    they are listed, counted and totalled; payments and exports never include them.
  - API: `GET /v1/admin/businesses` takes `includeDemo` for both the list and the counts; Cobros and
    Pagos tiles follow it; `GET /v1/admin/accounts` takes it (unticked hides demo accounts);
    Resumen and Compras keep their behaviour. The bank list, «Pagado» and the collections export
    keep `NOT demo` (spec 031b).
  - The «Comercio» select in Compras asks for businesses with the same `includeDemo`.

## R5 Page shell and navigation

- **Today**: `shell/page-header.tsx` exists, but calendar, stay, security, account, security log,
  versions and /properties/new use a plain `<h1>`. Back links: `.back-link` draws its own «‹», and
  `properties.house.back` already contains «‹», hence «‹ ‹ Resumen»; «Volver a la propiedad» on
  share, poster and extras; «← Volver al calendario» on the stay page; none on the settings
  sub-pages. Admin `main.admin-content` keeps the base 16 px padding at every width. Host widths:
  `.page-wide` 75rem centred, `.page-narrow` 40rem centred, so the left edge moves between pages.
- **Decision**:
  - `PageHeader({ title, subtitle?, back?, actions? })` with `BackLink({ href, label })` (44 px
    target on phone); every page uses it. Catalog back labels lose their «‹».
  - One content box: left-aligned, `max-width: 70rem`, padding 32 px from 1024 px, 24 px from
    600 px, 16 px below; admin uses the same rules. `.page-narrow` keeps its width but aligns
    left.
  - Property pages: the layout's header shows the property name and the tabs; pages drop back
    links to sibling tabs («Volver a la propiedad», «‹ Resumen» on Datos, «Guía» on Vista
    previa). Guide sub-pages (Versiones, Traducciones, a block) keep «‹ Guía».
  - Phone tabs: a small client island scrolls the active tab into view on load, and CSS masks fade
    the row's edges while there is more to scroll.
  - «Más» menus: host and admin list «Cuenta» and «Cerrar sesión» (the sign-out uses the auth
    client like `security-settings.tsx`); `MoreButton` sets `aria-haspopup` and `aria-expanded`.
  - /properties: «Agregar propiedad» in the header actions; search and filter in the filter bar;
    `grid-template-columns: repeat(auto-fill, minmax(260px, 1fr))`.
  - Naming (V2a-1): `workspace.nav.calendar` and `properties.tabs.stays` become «Calendario».
  - 320 px: the workspace name may wrap to two lines.

## R6 Stat tiles

- **Today**: `.metric-grid/.metric` (home, analytics, admin Resumen), `.home-tile`,
  `.summary-tiles`, and plain `.metric` without a card (Ganancias, Cobros, Pagos, the provider
  statement).
- **Decision**: `StatTile({ label, value, period?, href?, tone? })` and `StatTiles` (an `ul`): a
  card of about 96 px on desktop and 80 px on phone, 16 px padding, four in a row from 1024 px and
  two per row below. A tile with `href` is one link. The old classes and their CSS are deleted.
  /home puts «Por hacer» first on phone (CSS order) as 44 px rows with chevrons.

## R7 Money

- **Today**: `formatColones` (`lib/provider/format.ts`, «₡4 475»), `formatPrice` (`lib/extras.ts`,
  es-CR currency, «USD 85,00»), a local `money()` in `calendar/stay-view.tsx` («85,00 US$»),
  `usdAmount` (`lib/plan.ts`, a bare number for «USD {amount}» strings) and `usd()` in
  `lib/public/plans.ts`.
- **Decision**: `lib/provider/format.ts` (already the home of `formatColones` and its 30 callers) exports `formatColones(locale, amount)` and `formatUsd(locale,
  cents)`; a `formatMoney(locale, amount, currency)` wraps them for extras prices, which carry a
  currency. Dollars read «USD 85» for whole amounts and «USD 8,23» otherwise; colones are whole.
  Catalog strings that wrapped `usdAmount` keep their text but take the formatted amount
  («{amount} al mes»). The other helpers are deleted.

## R8 Earnings

- **Today**: `earnings-view.tsx` shows `tiles.next` with `nextRolls` and `MIN_PAYOUT_CRC`
  (`lib/earnings.ts`, 5 000; the domain's `planHostShares` decides `rollsOver`).
- **Decision**: when `rollsOver`, one line «₡2 200 acumulados · se paga al llegar a ₡5 000» and a
  `<progress>` (value = amount, max = minimum) with an accessible label; otherwise «Próximo pago
  ₡X · {date}». No API change.

## R9 The opens chart

- **Today**: `analytics/daily-line-chart.tsx` draws a baseline, a polyline, a circle per day and
  five date ticks; no y-axis or gridlines; today is a normal point.
- **Decision**: `chartGeometry` adds y ticks (0, half, a rounded maximum) with gridlines; the last
  segment is drawn dashed when the last day is today in Costa Rica, with a «Hoy (parcial)» label;
  each point has a `<title>` for hover; the table alternative stays and gets a visible «Ver como
  tabla» toggle for keyboard users. KPIs name their period («últimos 30 días»); /home's tile says
  «Sin respuesta · pendientes».

## R10 Tables and list-detail

- **Today**: `.data-table`, `.ledger-table` (desktop) and `.ledger-rows` (phone); text columns
  often right-aligned; `.master-detail` (Comercios) and `.audit-master` (Facturas, Compras,
  Canjes) with short dashed placeholders.
- **Decision**: one table rule: `th` and `td` left by default, `.num` right (amounts, counts,
  dates), 48 px rows, the table inside `.card`, actions in a right-aligned last cell. One
  `.list-detail` layout replaces both master-detail styles: from 1024 px both panes are
  `height: calc(100dvh - var(--header-offset))` with their own scroll; the empty pane is a centred
  empty state; with an empty list the detail pane is not rendered. Under 1024 px the detail is its
  own view with a `BackLink` (the existing `data-view` switch). Preguntas, Extras requests and
  Versiones get a `.row-list` style (56 px rows, one line per item, actions on the right) from
  1024 px; phone keeps cards, and Extras requests on phone use a `dl` grid with «Vence» next to the
  status.

## R11 Question groups

- **Today**: `questions.service.ts` lists pending traces (no resolution, 90 days) with the guest
  message `m.body`; save picks a section of that house, creates a text item through
  `GuidesService.createItem`, optionally publishes, and inserts a `question_resolution`; discard
  inserts one with `discarded`. Saving needs `properties.manage`. Non-custom section kinds are
  unique per guide (`guide_section_kind_uq`).
- **Decision**:
  - The key is computed in SQL: lower case, accents folded with `translate()`, punctuation and
    runs of spaces collapsed with `regexp_replace`, trimmed (`packages/domain/src/questions/key.ts`
    holds the same function for tests and the TS side). Questions without text are their own
    group.
  - `GET /v1/questions?status=pending&grouped=true` returns groups: key, the latest text, count,
    house count and names, the latest date, the trace ids. Pages of 50 groups, ordered by the
    latest question.
  - `POST /v1/questions/groups/answer` `{ traceIds, sectionKind | sectionId, text, publish,
    confirmCodes }`: for each house in the group, the block of that kind (or, for one-house groups,
    the chosen custom block); houses without it are returned as `skipped`. Each house goes through
    the existing save path in the same transaction, with the same advisory lock per trace.
  - `POST /v1/questions/discard` `{ traceIds }` resolves them all as discarded.
  - Both need `properties.manage` (discard keeps its current role rule) and read under RLS; a trace
    of another account is a 404 for the whole call.
  - The portal: a group row («¿Tienen un adaptador…?» · «10 veces · 3 casas» · «Responder»),
    checkboxes for bulk discard, and the answer form with a block select of the default kinds.
- **Alternatives**: a stored generated column on `chat_message` (rejected: a large table rewrite
  for a list of at most a few hundred rows); grouping by meaning with the model (rejected: a paid
  call per question, V2a-2).

## R12 The reply month in Costa Rica time

- **Today**: `packages/domain/src/plans/index.ts` `monthBounds(now)` is the UTC month;
  `packages/db/src/plan-limits.ts` `monthlyAiReplies` sums `chat_usage_daily` from the UTC
  month's first day; `apps/worker/src/jobs/assistant-pipeline.ts` writes and reads
  `chat_usage_daily.day` as `(now() AT TIME ZONE 'utc')::date` and
  `date_trunc('month', now() AT TIME ZONE 'utc')`; `packages/db/src/ai-help.ts` uses the UTC
  month; `apps/worker/src/jobs/plan-usage-tick.ts` emails the date with « UTC»; the pilot report
  uses UTC days; the daily guide AI, extraction and test-chat limits reset at UTC midnight
  (`domain/src/guides/limits.ts`, `domain/src/properties/limits.ts`). Costa Rica helpers exist in
  `domain/src/money/business-days.ts` (`COSTA_RICA_TIME_ZONE`, `costaRicaDate`).
- **Decision**: `monthBounds` returns the Costa Rica month (1st 00:00 at UTC−06:00, so 06:00 UTC);
  the worker and db SQL use `AT TIME ZONE 'America/Costa_Rica'` for the day and the month; the
  daily limit keys and resets use the Costa Rica date and next midnight; the usage emails format in
  Costa Rica time without «UTC»; H14 and the banner format `resetsAt` as a date in Costa Rica
  time («1 de enero»). Existing `chat_usage_daily` rows keep their day (V2a-3); from the deploy, new
  replies land on Costa Rica days.

## R13 Checks

- **Today**: one Playwright project (Pixel 7), viewports set per test (390, 1280; 1440 nowhere);
  axe in `a11y.spec.ts`; `desktop-layout.spec.ts` checks a few widths.
- **Decision**: `e2e/specs/layout-sweep.spec.ts` visits the host and admin routes of the demo seed
  at 390, 1280 and 1440 px and asserts, on each: at most one visible `.button-primary`; no
  sideways scroll (`scrollWidth <= innerWidth`); every `.segmented` on one line (height under
  40 px); every visible `select` at least as wide as its selected text. It also saves screenshots
  to the run's output (not committed) for the 390-px admin pass. Existing specs are updated for
  moved actions (row menus), new texts and the «Calendario» name. axe runs on the changed pages at
  390 and 1280 px.
