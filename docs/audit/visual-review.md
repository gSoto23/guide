# V1 visual review

The visual review V1 of [the implementation plan](../plans/commission-network-implementation.md)
(§5, V1). Each finding is classed as *fix* (the build differs from the mockup or the style),
*founder decision* (a new conflict between them) or *accepted*.

- **Status:** done. V1-01 (#113), V1-02 (#115), V1-03 (#116, palette D «Selva»), V1-05 to V1-07
  (#118) and V1-08 (#119, the logo in Selva colours) are merged. The information-order notes (§3)
  and the coverage of the 39 pages (§4) are written. The final screenshot set was taken on `main`
  at `a3347a8` on 2026-12-15 (46 screens at 390 and 1280 px, axe and contrast clean) and shared
  with the founder, with the notes and the G4 proposal, as a private page. The founder approved the
  last two decisions on 2026-12-15 («Sí, ambas»): the §5.3 status wording (V1-04) and G4's
  variant B order (V1-09), built together in V1-09.
- **Started:** 2026-12-14, on `main` at `d901841` (after the media CSP fix, #110).

## 1. Palette check

Done before the screenshot set, as the plan asks. A private page showed the founder the current
palette and two alternatives, each with screenshots of 10 pages (host, admin and guest) at 390 and
1280 px. The screenshots came from a local demo workspace with synthetic data.

- **Contrast:** every text pair in use passes WCAG AA, in both the portal and the guide
  stylesheets.
  - The lowest are terracota on white and white on terracota, both 5.49:1.
  - Status pills run 5.59 to 8.55:1, and muted text 6.29 to 6.92:1.
  - Field borders are 4.05:1, above the 3:1 rule for components.
  - Lower ratios are on decorative marks, on large text or on the dark home sections, which pass on
    their own backgrounds.
- **Status tones:** 6 of the 11 rows of UI plan §5.3 use its four tones. The others don't:
  - success appears in terracota (guest «Aprobado» and «Confirmada», H3 «Guía publicada», H5
    «Publicada»);
  - waiting appears in info blue (H3 «Guía al N %») and in grey (guest extras «Pendiente»);
  - guest extras «Rechazado» is red, where §5.3 says neutral;
  - «Vencido» is amber in P5 and A5, and «Por pagar» is neutral where §5.3 says waiting;
  - P2 and P3 results, P5 «Corregida» and H5 «N % completa» are plain text;
  - the H8 stay view draws every extras status with the plain badge.
- **Options shown:**
  1. no change;
  2. the same tokens, with one status pill set in the four §5.3 tones, and terracota for actions
     only (023);
  3. cooler iOS system neutrals plus the unified pills. They pass AA too, but lose the warm brand
     and touch every page.
- **Founder decision, 2026-12-14: option 3**, the iOS neutrals. The founder first chose option 2,
  then changed to option 3 the same day.
  - The neutral and status tokens move to cooler iOS system values: surfaces, text, borders, and
    the status tones.
  - The status pills move to one set in the four §5.3 tones, and every family listed above is
    fixed.
  - Terracota stays the brand and action color, for actions only. The palette stays light only.
  - Every text pair must still pass AA, and the new ratios are recorded.

  It ships as two V1 pull requests, each with before and after screenshots at 390 and 1280 px:
  the status pills (V1-02) and the tokens (V1-03).
- **Founder decision, 2026-12-14 (later): palette B «Grafito»**, which supersedes option 3 for
  V1-03. The founder reopened the palette («no siento que se vea como una aplicacion moderna
  estilo apple») and chose B from four Apple-style palettes on a private canvas; the logo stays.
  - The iOS grouped gray page (`#F2F2F7`) with white cards and near-black text (`#1C1C1E`).
  - Grafito filled buttons, the selected chip and the active tab (`#1C1C1E`, 17.01:1 with white),
    one filled button per screen.
  - Terracota `#B83A1F` for links, offers and icons on their soft tile (5.73:1 on white, 5.14:1
    on the page); sol labels the guide's dark code card (9.87:1).
  - Status pills: success 4.69:1, waiting 5.77:1, danger 5.19:1, info 5.38:1, neutral 6.40:1.
  - Muted text `#6C6C70` (4.69:1 on the page) never sits on the fill `#E9E9EE` (4.32:1); control
    borders `#7C7C80` keep 3:1 on white, the page and the fill.

  V1-02 shipped with the option 3 pill set as tokens; V1-03 moves those tokens to B's values.
- **Founder decision, 2026-12-14 (last): palette D «Selva»**, which supersedes B for V1-03
  («un cambio desicidimos que sea selva»). B's neutrals, pills, focus ring and the portal's gray
  page with white cards stay; the actions change:
  - Selva `#0B7A62` for the filled button (one per screen), the selected chip and segment, the
    active tab and the guide's code card, with white text (5.28:1); `#095F4C` pressed (7.63:1).
  - The darker green `#0B6E58` for links, offers and tinted text (6.20:1 on white, 5.56:1 on the
    page) and the soft green `#E3F3EE` for icon tiles and selected entries (5.41:1).
  - Terracota stays only in the logo and the illustrations. The code card's label, code and lines
    are white.
  - Risk to watch: the brand green sits near the success pill's green (`#1E7B3A` on `#E4F5E9`);
    the pill stays soft and pill-shaped, so it should not read as a button.

## 2. Findings

| ID | Page | Finding | Class | Where |
| --- | --- | --- | --- | --- |
| V1-01 | A2–A6, P1–P6 | On desktop, admin and the provider panel stay in a 480 px column. Their `<main>` is the content column itself, so the base `main` rule capped it. The admin business detail was 72 px wide (staging, 2026-12-15). | fix | `fix-v1-admin-provider-width`: admin gets the host's wide width (75rem) and the panel its normal width (52rem); a desktop-layout e2e test measures both; merged as #113 (7ccebec) |
| V1-02 | Portal and guide statuses | Status pills don't follow the four §5.3 tones (§1). The builder and setup statuses (reviewed, «Lista para la guía», «Listo», calendar feeds, imports, translations, versions) used terracota or blue outlines too. | fix (founder decision, option 3) | `fix-v1-status-pills`: four tone classes in the portal and two tone pairs in the guide; `badge-ready` and `badge-warning` are deleted, so terracota marks actions only |
| V1-03 | Every page | The tokens move to palette D «Selva» (§1): the portal swaps to a gray page with white cards like the guide, selva replaces terracota on filled buttons, selected chips, segments and tabs, the darker green takes links, offers and icon tiles, G4's code card turns green with a visible «Tu código» label, the status pills take the new pairs, and the brand and token docs follow. An axe contrast pass over the 46 page shots at 390 and 1280 px in Selva finds no failures once six muted-on-fill spots are fixed (the calendar's guest count, the selected block's hint, two hovers, and from the audit the map's address placeholder and the current workspace's role line, which the shots cannot reach); the items axe cannot decide are text over photos and over the translucent bars. The focus ring keeps its 2 px offset on every green fill, so it is measured against the page or the card, never against the green (1.13:1). | fix (founder decision, palette D) | merged in #116 (built as B and then moved to D), after V1-02 |
| V1-04 | H8, H9 | Some status labels differ from §5.3's wording (H8 «Por responder» and «Confirmada», H9's reason labels). The tones are right; the words are not renamed in V1-02. | founder decision (approved 2026-12-15: «Sí, ambas») | built in V1-09: H8's stay panel shows an extra's status with the Extras (H10) labels, Pendiente, Aprobado and Rechazado, and its action and total read «Aprobar», «Total aprobado» and «Abrir en Extras»; H9's reasons read «Tope de respuestas» and «Sin información»; es and en, tones unchanged. Business bookings keep their own §5.3 row. The staging check (2026-12-15) found H8's calendar badges' hidden labels still read «solicitud por responder» and «extra confirmado»; 033a renames them «extra pendiente» and «extra aprobado» |
| V1-05 | G5 | Two greens stack: the Selva filled button «Mostrar mi código» sits right above «Reservar por WhatsApp» in WhatsApp's green (`#008069`), so the page has two filled green buttons that read as one family. Proposed: «Mostrar mi código» becomes a secondary button (the soft green fill with the darker green text), so WhatsApp stays the only filled one. | founder decision (approved 2026-12-14: «sí, ambos») | merged in #118: a tinted `.button-tinted` in the guide |
| V1-06 | H3, H5, A2 and every icon tile | The soft green `#E3F3EE` (icon tiles, photo placeholders, selected entries) is nearly the success pill's background `#E4F5E9`, so «Guía publicada», «Lista para la guía», «Listo» and «Activo» read like the tiles beside them. Proposed: icon tiles and placeholders take the neutral fill `#EEEEF1` with green icons, and the soft green stays only for selected states. | founder decision (approved 2026-12-14) | merged in #118: `--color-tile` · `--tile`; the calendar's stay bars keep the soft green (outlined badges, and a neutral bar would vanish on the white grid) |
| V1-07 | P4 | The souvenir rows on «Canjear puntos» are cramped: the catalog has two columns inside the form's two-thirds column from 768 px, and each row puts the checkbox, the photo, the name, the points and «No alcanza» on one line, so names wrap to three to five lines and the pill spills out of its card at 1280 and squeezes the name at 390. Hidden until now because the screenshot set opened the page without its validation. | fix | merged in #118: one souvenir per row, the points and «No alcanza» on a second line |
| V1-08 | Every page with the logo, the icons or an illustration | The logo stays terracota and sol while the apps are green: the founder wants it «verde con blanco en lugar de terracota con amarillo», part of the Selva brand (2026-12-15, the recommended variants of the «Logo en Selva» board). | founder decision | merged in #119: the same shapes in selva and white through `docs/brand/build`: logo, mark, wordmark, app icons, favicon, link-preview images; illustrations in the selva greens with white doors; terracota and sol retired, `--color-accent` removed; the public home's guide screenshots retaken |
| V1-09 | G4 | The founder's order for G4 (§3): the code first, then the filter (distance and category), then the businesses, which must show on the first screen without scrolling at 390 and 1280 px. | founder decision (approved 2026-12-15: variant B) | V1-09: a compact code card (the code and its date, «Mostrar el QR en caja», which opens the QR at till size with «Un solo código para todos los comercios» and «Muéstralo en caja antes de pagar» in a sheet, or a code page without script, and the points line «Tienes N puntos · Ver mis puntos»), then «Comercios con descuento» with the chips and the businesses, then «Cómo funciona» folded and «Mis reservas». An e2e check keeps the first business above the tab bar at 390 × 844 and 1280 × 800. Built with V1-04 |

## 3. Information order

The founder added this criterion on 2026-12-14: besides matching the mockup, does the order and
display of information let the user understand what the page is for and how to use it?

- For every page: what shows without scrolling at 390 and at 1280 px, whether the main task or
  information is above the fold, and whether explanations push the actions down. Each page gets a
  short note and, where it helps, an «Orden propuesto».
- A proposal that departs from the approved mockup is a *founder decision*, not a *fix*.
- **G4 Benefits** comes first, by the founder's direction. Today it follows the approved order
  (UI plan §3 G4): the code card, «Muéstralo en caja», «Cómo funciona», «Tus puntos», «Baja para
  ver los comercios», the category chips, then the businesses, so on a phone the filters and the
  businesses are below the fold. The founder wants the code first, then the filters (distance and
  category), then the businesses; «Cómo funciona» and «Tus puntos» move below the list or become
  compact. It is prepared as a proposal with a mockup, and built only after the founder's review.
- **Timing:** V1-01 to V1-03 are merged. The founder reviews every page with the screenshot set and
  these notes on one private page, and structural changes are built only after that review.

The notes per page come from the Selva screenshot set (local demo workspace, synthetic data), read
against UI plan §3: the first screen and the whole page at 390 × 844 and at 1280 × 800. Colours are
out of scope. G9's note uses the earlier V1 review shot, with the same order and an older palette,
because the demo business has booking turned off.

Legend:
- **Verdict:**
  - *clear*: the main task or information is above the fold at both widths, and nothing pushes it
    down.
  - *ok with notes*: the main task is above the fold, but something costs space or a second task is
    buried.
  - *needs reorder*: the main task is below the fold at one width or both.
- **Tags:**
  - *fix*: the build departs from §3, and §3's order solves it.
  - *founder decision*: the proposal departs from §3.
- **References:**
  - **FD n** is founder decision question n in the coverage (§4).
  - «The notes» are the V1 review notes behind the page's row in the coverage (§4), which already
    hold an order note for most pages.
  - **New** marks an item that is in neither.

### Guest guide

Cross-page: at 1280 the floating tab bar covers whichever row meets the fold (G1, G2, G4, G5). That
is §3's design, and the bar moves out of the way on scroll. It only matters when the main action
lands on that line, as on G2.

#### G1 Bienvenida · ok with notes
- **390:** photo with name and zone, «Tu estadía», the check-in times, Wi-Fi with «Copiar», the
  «Cómo llegar» heading.
- **1280:** photo (about 45 % of the fold), «Tu estadía», then the top of the check-in and Wi-Fi
  rows under the tab bar.
- **Why:** The arrival task is above the fold on the phone. At 1280 the photo pushes check-in to the
  fold line. So does «Tu estadía», which repeats the times. An access code would land below the
  fold. The demo house has no access row.
- **Orden propuesto:** in the notes: FD 1 puts the dates in the check-in card's first line, and
  FD 6 makes the desktop photo shorter.

#### G2 Bloque · ok with notes
- **390:** photo with the block name, «Llegada», «Dirección» with Google Maps · Waze · «Pedir Uber»,
  the steps, «Código de la puerta» with «Mostrar código».
- **1280:** the same, but the photo takes about 45 % of the fold, and «Mostrar código» sits under
  the tab bar on the fold line.
- **Why:** Good on the phone. At 1280 the photo pushes the page's one action to the edge.
- **Orden propuesto:** —. If the founder approves FD 6, the shorter desktop photo applies here too.

#### G3 Chat · clear
- **390:** the sheet with «Asistente · Loft Escazú», the intro bubble, then the suggestion chips and
  «Escribe tu pregunta» at the bottom.
- **1280:** the same as a centered panel.
- **Verdict:** clear. Who answers is at the top, and the input is within thumb reach.

#### G4 Guidesk Benefits · needs reorder
- **390:** title, the code card (QR, «DEM-8N9S-T359», «Válido hasta el 17 de diciembre», two
  lines), «Cómo funciona» in three steps, the «Tus puntos» heading.
- **1280:** the same in one column. The chips and the businesses start about one screen down.
- **Why:** The code comes first, but the filters and the businesses, the browsing task, are below
  the fold at both widths.
- **Orden propuesto:** Proposal prepared separately: code → filters → businesses, then points and a
  folded «Cómo funciona» (variant B: a compact code card with a «Mostrar el QR en caja» button and
  the points line).
- **Decided:** 2026-12-15, variant B (V1-09). The notes above describe the final set, taken before
  it.

#### G5 Comercio · clear
- **390:** photos, name, «Comida · a 550 m · Cerrado ahora», «Tu descuento» with «Mostrar mi
  código», «Reservar por WhatsApp», the «Horario» heading.
- **1280:** the same in one column.
- **Verdict:** clear. The discount, the code and booking are above the fold at both widths. FD 8
  covers the lower half: the seven-row week comes before «Dirección», and «Se reserva mientras tu
  código vale» sits far from its button.

#### G6 Mis puntos · clear
- **390:** «Tienes 0 puntos» with the rule, «Tus puntos» (empty), «¿Falta una compra? Avísanos y la
  revisamos», «Canjear puntos ›», «Los puntos no son dinero…».
- **1280:** the same.
- **Verdict:** clear. The balance comes first, then the history, then the actions. «Canjear
  puntos» is not in the set.

#### G7 Extras · needs reorder
- **390:** title, subtitle, the payment notice, «Mis pedidos y reservas» with its first two items.
- **1280:** the same, plus a third item.
- **Why:** The page's task is to pick an extra and tap «Pedir». The first extra starts about 1.5
  screens down at both widths, behind the status list and the notice.
- **Orden propuesto** (*fix*, §3 order, in the notes):
  1. Title.
  2. Extra cards with «Pedir».
  3. «El pago se coordina directo con tu host…».
  4. «Mis pedidos y reservas».

  FD 9 adds a «1 pedido pendiente ›» link under the title.

#### G8 Emergencias y guía fuera de la estadía · ok with notes
- **Emergencias, 390:** «Llamar al 911», «Dirección de la casa» with «Copiar» and «Abrir en el
  mapa», «Tu anfitrión» with call and WhatsApp, the start of the host's notes.
- **Emergencias, 1280:** all of it.
- **Property link, 390:** photo, check-in times, Wi-Fi, «Cómo llegar» with the address.
- **Property link, 1280:** photo, check-in and Wi-Fi, the top of «Cómo llegar».
- **Why:** Emergencias is clear: it reads top to bottom with 911 first. The property link shot was
  taken during a stay, since it shows the benefits code. It leads with arrival information, which
  is right before arrival, and it has G1's cost of a tall desktop photo. The misplaced «Los bloques
  y el chat…» line is a known fix. The out-of-stay state is not in the set.
- **Orden propuesto:** —. FD 6 would apply here too.

#### G9 Reservar en un comercio · needs reorder
- This note uses the earlier V1 review shot, because the Selva shot is G5 with booking turned off.
- **390:** the whole sheet, with «Abrir WhatsApp» at the bottom edge.
- **1280:** the dialog is caught mid-animation. The notes found the button out of view.
- **Why:** The form reads well, but four explanation lines sit between «Nota para el comercio
  (opcional)» and the button.
- **Orden propuesto:** in the notes (*fix*, §3 order: the explanations go after «Abrir WhatsApp»).
  FD 11 asks whether the consent line stays above the button.

### Host portal

Cross-page (*fix*, **new**): at 390, a two- to four-line intro and full-width labelled selects
(«Propiedad», «Canal», «Mes», «Periodo») take 150–350 px before the content on H8, H9, H10, H12 and
H13. §3 draws these filters as compact «▾» controls in the title row (H9, H12, H13). One-line
subtitles and the same compact control for H8's and H10's added filters would lift the first card
or tile on every list page.

#### H1 Entrada · clear
- **390:** logo, illustration, «Entra a Guidesk», Google, passkey, email and «Enviarme un código»,
  the consent line.
- **1280:** the same form on the left of a split screen.
- **Verdict:** clear. All three ways in are above the fold. FD 13 is about the split screen, not
  about order.

#### H2 Inicio · needs reorder
- **390, demo account:** title, date, then «Llegan hoy 0», «Por aprobar 3» and «Sin respuesta 25»
  as full-width tiles.
- **390, new account:** title, date, three «0» tiles.
- **1280:** three tiles in a row and «Este mes» alone on a second row, with «Llegadas y salidas»
  and «Por hacer» on the fold line. For a new account, «Primeros pasos» is below the fold.
- **Why:** «Por hacer», the page's action list, is about 1.5 screens down on the phone, behind tall
  tiles. For a new account, the only real task («Primeros pasos») is below the fold at both widths.
- **Orden propuesto:**
  - Working account (*fix*): §3's 2 × 2 tiles bring «Llegadas y salidas» and «Por hacer» near the
    phone fold.
  - New account: FD 14, in the notes: «Primeros pasos» → «Por hacer» → tiles → «Llegadas y
    salidas».

#### H3 Propiedades · ok with notes
- **390:** title with «3 propiedades · sin límite», the search, the chips, then one card whose empty
  photo fills half of it.
- **1280:** search and chips, two cards, the plan card, the «Agregar propiedad» tile.
- **Empty account:** «Crea tu primera propiedad» with «A mano» and «Con la plantilla» is above the
  fold at both widths, so it is clear.
- **Why:** Clear on desktop. On the phone, one house fills the screen and adding a house is about
  two screens down. The header «Nueva propiedad» is missing (*fix*), and the placeholder is tall
  (FD 16).
- **Orden propuesto** (*founder decision*, **new**, low): show the search and the chips only when
  the account has more than about six houses. With fewer, the cards start under the title.

#### H4 Nueva propiedad · clear
- **390:** back link, illustration, «Nueva propiedad», «A mano» with «Empezar», then «Con la
  plantilla» with «Descargar plantilla» and «Subir archivo» on the fold line.
- **1280:** both option cards side by side.
- **Verdict:** clear. The illustration costs about 150 px on the phone, but no action falls below
  the fold.

#### H5 Propiedad · needs reorder
- **390:** tabs (cut at «Estadías»), «Todas las propiedades», the «Agrega una foto de portada»
  notice and button, the name and its pills, the top of «Primeros pasos».
- **1280:** tabs, then the name and «Primeros pasos» on the left. On the right: the photo prompt,
  «Guía», and the «Estadía de hoy» heading.
- **Why:** The page is «this house at a glance». On the phone, the guide state, today's stay and the
  property link are 4–5 screens down. In front of them come the setup steps, two data cards,
  «Calendarios» and «Próximas estadías». The photo prompt also sits above the house name.
- **Orden propuesto** (*fix*, restores §3, in the notes):
  1. Name and pills.
  2. Tabs.
  3. Photo. The photo prompt goes in this slot.
  4. One facts block with «Editar datos de la casa ›».
  5. «Guía».
  6. «Enlace de la propiedad».
  7. «Estadía de hoy».
  8. «Este mes».

  «Calendarios» and «Próximas estadías» move to Estadías. FD 17 hides «Primeros pasos» once only
  optional steps remain. Optional *founder decision* (**new**): on the phone, while a stay is
  active, «Estadía de hoy» comes right after the tabs.
- **Done since:** on the phone, «Estadía de hoy» comes right after the name while a stay is active
  (2026-12-15), and «Guía», «Este mes» and «Enlace de la propiedad» come before «Calendarios» and
  «Próximas estadías» (2026-12-16). Those two stay on this page until the founder decides if they
  move to Estadías.

#### H6 Constructor de la guía · ok with notes
- **390:** tabs, «Loft Escazú · Guía», «49 % completa», «Vista previa», «Publicar», «Más», the first
  five blocks.
- **1280:** the same header and block list. The editor shows the photo, «Bienvenida y check-in»,
  the house-data note, and the start of «Lo que los huéspedes preguntan y aún falta aquí».
- **Why:** Choosing a block and publishing are above the fold at both widths. In the editor at
  1280, «Agregar al bloque» and «Ayuda con IA» are about three screens down, under the missing-data
  list and every item of the fixed block.
- **Orden propuesto:** FD 19 sets the editor order: photo → name → «Agregar al bloque» → «Ayuda con
  IA» → items. This note extends FD 19: put the missing-data list right after «Ayuda con IA»,
  because its links open the interview.

#### H7 Vista previa · ok with notes
- **390:** tabs, «‹ Guía», the title, «Ver como» (three stacked options), «Idioma», «Contenido». The
  preview starts on the second screen.
- **1280:** the controls on the left and the phone preview on the right.
- **Why:** Clear on desktop. On the phone the controls fill the whole fold before any preview shows.
- **Orden propuesto:** FD 21, in the notes.
- **Fixed on 2026-12-16:** from 1024 px, «Ver como» ran over the phone. It is now one option per
  row inside its column, and at 1024 px the page no longer scrolls sideways.

#### H8 Estadías y calendario · needs reorder
- **Calendar, 390:** «Calendario», a four-line intro, the month and «Hoy», the «Propiedad» and
  «Canal» selects, «Mostrar canceladas», the 1 December rows.
- **Calendar, 1280:** the intro, the toolbar, and the timeline from day 1 to day 24. Clear.
- **Stay, 390:** «← Volver al calendario», «Camila · Casa Brisa», «Fechas» with a full-width
  «Copiar», «Huésped» with «Editar huésped».
- **Stay, 1280:** all four cards, including «Enlace de estadía» and «Código Guidesk Benefits».
- **Why:**
  - Calendar: on the phone the agenda opens on 1 December, so today is about 2.5 screens down. The
    intro says the same as the «Solo lectura…» line at the bottom.
  - Stay page: sending the stay link and the benefits code are the reasons to open it, and on the
    phone both are below the fold.
- **Orden propuesto:**
  - Calendar: keep §3. FD 22 covers the phone agenda: open at today, list each stay once, put the
    filters behind «Filtros». The intro goes, since the bottom line says the same (*fix*: §3 has
    no intro).
  - Stay page (*fix*, **new**, the order of §3's stay panel):
    1. One summary block: dates, guests, channel.
    2. «Enlace de estadía» with Copiar, WhatsApp and Correo.
    3. «Código Guidesk Benefits» with «Extender».
    4. «Servicios».

    The booking code and «Editar huésped» become small rows inside the summary.

#### H9 Preguntas sin respuesta · ok with notes
- **390:** title, a three-line intro, «Pendientes (25)» and «Resueltas», the «Propiedad» select,
  the first card with «Responder».
- **1280:** two cards with «Responder» and «Descartar».
- **Why:** The first action is above the fold. The list repeats one question 25 times, about
  7 600 px on the phone.
- **Orden propuesto:** FD 23 (group identical questions), in the notes.

#### H10 Extras y pedidos · needs reorder
- **390:** title, intro, tabs, «Propiedad», «Por aprobar (3)», then the first card's eight detail
  lines.
- **1280:** two cards and the side cards. «Aprobar» is below the fold.
- **Why:** Approving or rejecting is below the fold at both widths, because every detail line comes
  before the buttons.
- **Orden propuesto** (*fix*, §3, in the notes): compact cards with name · price → house · date ·
  channel → the guest's note → «Aprobar» / «Rechazar».

#### H11 Compartir y material impreso · needs reorder
- **390:** tabs, «Volver a la propiedad», a two-line title, the subtitle, the blue banner, then
  «Enlace de la propiedad» with its explanation and the URL. «Copiar enlace» is below the fold.
- **1280:** the link card with «Copiar enlace» beside the message card.
- **Why:** Clear on desktop. On the phone, the title, subtitle, banner and card text push the main
  action down.
- **Orden propuesto:** FD 25, in the notes: the link card with «Copiar enlace» comes first, and the
  banner becomes a line in the message card.

#### H12 Ganancias y datos de pago · clear
- **390:** title, «Mes», the three tiles, the first purchase.
- **1280:** the tiles, the purchases table, the top of «Datos de pago».
- **Verdict:** clear. «Próximo pago» is above the fold at both widths. The «Mes» select could join
  the title row (see the cross-page note).

#### H13 Analítica · ok with notes
- **390:** title, a three-line intro, «Propiedad» and «Periodo» stacked, «Valor de la guía» with two
  tiles.
- **1280:** the filters, three tiles, the chart.
- **Why:** Clear on desktop. On the phone the intro and the two selects take about 350 px, so the
  third tile and the chart fall below the fold.
- **Orden propuesto:** —. *Fix*: §3 puts both filters on one line in the title area (see the
  cross-page note).

#### H14 Ajustes · ok with notes
- **390:** title, then the «Asistente» card (tone and the start of «Instrucciones»).
- **1280:** «Asistente» and «Plan» side by side.
- **Why:** Fine on desktop. On the phone, «Plan», «Equipo», «Cuenta» and «Seguridad» are 2.5 to 4.5
  screens down, and nothing above the fold says they exist.
- **Orden propuesto:** FD 28 (a short index or collapsed rows), in the notes.

### Business panel

#### P1 Entrada · clear
- **390:** logo, illustration, «Entra a tu panel», Google, email and «Enviarme un código», the help
  lines.
- **1280:** the same form on a split screen.
- **Verdict:** clear. The first-time welcome is not in this set. FD 30 covers its order, and FD 29
  the illustration.

#### P2 Validar código · clear
- **Scan, 390 and 1280 (Dueño and Caja):** «Escanea con la cámara del teléfono», «o escribe el
  código», the field and «Validar», all above the fold.
- **Results:** «No es válido» with «Vencido» or «No existe», the reason, and «Validar otro código»,
  all above the fold.
- **Valid result:** «Código válido», the code, «Vale hasta» and «Casa en», the offer and «Tiene 60
  puntos», then «Registrar la compra» and «Canjear puntos», all above the fold at 390.
- **Verdict:** clear.

#### P3 Registrar compra · needs reorder
- **Form, 390:** the code card, «Monto total, antes del descuento», «Tomar la foto», «Guidesk
  guarda la hora y la ubicación», and the location banner at the fold line.
- **Form, 1280:** the same, a little further down.
- **Compras, 390 and 1280 (Dueño and Caja):** «Validados sin registrar» first (in the final set
  the owner has two validated codes, each with «Sin registrar» and «Registrar», and the till a bare
  «—»), then
  «Registradas hoy · 0» and «Total de hoy ₡0».
- **Why:** «Registrar compra», the till's main action, is below the fold at both widths. Compras is
  clear: pending items come first, which is right for a till.
- **Orden propuesto** (*fix*, in the notes): a compact form.
  1. The code on one line.
  2. The amount.
  3. «Con tu 10%…».
  4. The photo, with «Tomar otra» beside it.
  5. The location line.
  6. «Registrar compra».
  7. The points line.

  FD 31 covers the saved page.

#### P4 Canjear puntos · ok with notes
- **390:** title and code, «Puntos disponibles 60 puntos · Vale hasta el 17 dic», and «Catálogo
  acordado con Guidesk» with the four souvenirs, one per row; the summary, «Canjear N puntos» and
  «Al confirmar, entrega los souvenirs» are about one screen down.
- **1280:** the balance card, the catalog on the left and the summary with «Canjear N puntos» on
  the right, all above the fold.
- **Why:** the order is right (balance, catalog, summary and action). The cramped rows found in
  this review (names on three to five lines, «No alcanza» spilling out of its card) are fixed by
  V1-07 (#118). On the phone the summary is below the catalog, which is fine for a short catalog.

#### P5 Estado de cuenta · ok with notes
- **390:** title, «diciembre de 2026», «Total a pagar del mes, hasta hoy ₡3 480» with «Compras» and
  «Ventas con Guidesk ₡29 000», the first purchase.
- **1280:** the same summary, the purchases table, the «Cómo se cobra» heading.
- **Why:** The amount owed comes first. But «₡29 000» is the same size and reads as the headline
  (*fix*, in the notes). At 1280 «Meses anteriores» is below the fold.
- **Orden propuesto:** the notes' 1280 layout in two columns (*fix*, §3).

#### P6 Reservas · clear
- **390 and 1280:** «Por responder (0)», «Próximas», «Pasadas sin compra», each empty, then the
  closing line. At 1280 the right pane says «Elige una reserva de la lista.»
- **Verdict:** clear. The order is §3's. The empty-state issues are known fixes: a shop that takes
  no bookings still sees the tab, and the detail pane is empty.

### Admin

#### A1 Resumen · built in 033a, awaits the V1 check
- Built in spec 033a (2026-12-15). Its screenshots at 390 and 1280 px and the information-order
  note come when 033 merges, by the founder's order (V1 → 033).

#### A2 Comercios y ofertas · needs reorder
- **List, 390:** title, «Nuevo comercio», chips on two rows, the first three businesses.
- **List, 1280:** the list and the empty detail pane. The list is clear.
- **Detail, 390:** «Todos los comercios», the name and pills, the sub-line, three full-width buttons
  («Editar», «Mandar aviso», «Sacar de la red»), «Dirección».
- **Detail, 1280:** the header buttons, «Dirección», «Horario», the «Redes y fotos» heading.
- **Why:** The offer is the detail's core: what the business gives, the commission and the split. It
  starts nearly three screens down, after the address, a seven-row hours table and the photo
  manager.
- **Orden propuesto** (in the notes):
  - FD 33 moves «Oferta» up to right after the header.
  - FD 34 moves «Accesos al panel» up.
  - FD 35 puts «Horario» on one line.
  - *Fix*: «Mandar aviso» and «Sacar de la red» move to the end, as in §3.

#### A3 Catálogo de souvenirs · clear
- **390:** title, intro, «Nuevo souvenir», the first rows.
- **1280:** the whole table, with «Nuevo souvenir» at the top right.
- **Verdict:** clear. The missing cards belong under the table once they are built.

#### A4 Compras y auditoría · built in 033a, awaits the V1 check
- Built in spec 033a (2026-12-15): the four tabs, the invoice panel and «Levantar pausa». Its
  screenshots at 390 and 1280 px and the information-order note come when 033 merges.

#### A5 Cobros a comercios · ok with notes
- **390:** title, intro, «Mes», «Incluir demo» and its note, «Este mes aún no tiene estados de
  cuenta.», the tiles, «Exportar para contabilidad».
- **1280:** the same, plus «Recordatorios».
- **Why:** The page is easy to understand, but the filter block (about 200 px) comes before the
  figures. The empty message also appears twice (a known fix).
- **Orden propuesto** (in the notes): the month control goes in the title area (*fix*), and FD 36
  puts «Incluir demo» just above the table.

#### A6 Pagos a hosts · ok with notes
- **390:** title, intro, «Incluir demo» and its note, «Pago del 31 de diciembre», the tiles, the
  empty line, the disabled export button with its explanation.
- **1280:** all of that, plus «Lotes anteriores».
- **Why:** The page's subject, which payout date, comes after the demo toggle. The 45-day rule is
  missing (a known fix).
- **Orden propuesto** (in the notes): the payout date and the rule go in the title area (*fix*), and
  FD 38 puts «Incluir demo» above the table.

#### A7 Cuentas y planes · clear
- **390:** title, intro, «3 cuentas · 3 propiedades», the search, the first two accounts.
- **1280:** the search, the table, «Límites y herramientas».
- **Verdict:** clear. FD 39 (surfacing accounts at «Llegó al tope») is about content, not order.

### Public pages

#### W1 Inicio · deferred (P3)
On the phone the hero is centred vertically, so about half the first screen is empty. FD 40 and the
notes' P3 order cover it.

#### W2 Para comercios · not built

#### W3 Privacidad y términos · deferred (P3)
The title, the date, the summary and the clickable index are above the fold at both widths. The
draft marker is not on the first screen (in the notes).

### Summary

**Counts (39 page IDs):**

| Verdict | Pages |
|---|---|
| clear (11) | G3, G5, G6, H1, H4, H12, P1, P2, P6, A3, A7 |
| ok with notes (13) | G1, G2, G8, H3, H6, H7, H9, H13, H14, P4, P5, A5, A6 |
| needs reorder (10) | G4, G7, G9, H2, H5, H8, H10, H11, P3, A2 |
| deferred (2) | W1, W3 |
| not built (3) | A1, A4, W2 |

**The pages that matter most:**
1. **G4 Benefits:** the founder's priority. Variant B was approved on 2026-12-15 and built in V1-09.
2. **P3 Registrar compra:** the till's main action is below the fold at both widths (*fix*).
3. **G7 Extras:** the guest sees requests, not what to request (*fix*, plus FD 9).
4. **H5 Propiedad:** the house overview sits behind 4–5 screens of setup (*fix*, FD 17, and one new
   FD).
5. **H10 Extras y pedidos:** «Aprobar» is below the fold at both widths (*fix*).
6. **H2 Inicio:** the action list and a new account's steps are buried (*fix*, plus FD 14).
7. **H8 Estadías:**
   - The phone agenda opens on past days (FD 22).
   - On the phone stay page, the stay link is below the fold (*fix*).
8. **H11 Compartir:** «Copiar enlace» is below the fold on the phone (FD 25).

**New «Orden propuesto» founder decisions** (not in the coverage list):
1. **H5, phone:** while a stay is active, put «Estadía de hoy» right after the tabs, before the
   photo and the facts. §3 puts it fifth. → **Build**
   (2026-12-15): after the back link, the name and the status, which 036a put first.
2. **H3:** show the search and the chips only for accounts with more than about six houses. §3
   always shows them. → **Build** (2026-12-15): with more than 6.

**New fixes from this pass** (no decision needed):
- The order of the H8 stay page, from §3's stay panel.
- On host pages at 390: compact filters in the title row and one-line subtitles (H8, H9, H10, H12,
  H13).
- H8's four-line intro is removed, because the «Solo lectura…» line already says it.
- On H5, the photo prompt moves into the photo slot.

**Extensions of existing FDs:**
- FD 6 (the shorter desktop photo) would also apply to G2 and to the property link.
- FD 19 would place H6's missing-data list right after «Ayuda con IA».

Everything else points to existing notes and FD numbers.

## 4. Coverage

Every page ID of the UI plan §3 (39: G1–G9, H1–H14, P1–P6, A1–A7, W1–W3), with its status in the screenshot set and a verdict against the approved mockup, colours aside. *FD* marks a founder decision; the information-order notes are in §3.

| ID | Page | Status | Verdict vs mockup | Open items |
|---|---|---|---|---|
| G1 | Bienvenida | checked, shots missing: Maps «Cómo llegar» (staging only) | matches with variants | FD: «Tu estadía» card, tap to show code, 24 h vs 12 h, «Servicios extra» row, «Baja para ver…» copy, shorter desktop photo; fix: Wi-Fi name breaks at 1280 |
| G2 | Bloque | checked, shots missing: block with media (video, photos, steps, documents) | matches with variants | fix: stray «.» after inline code field |
| G3 | Chat | checked, shots missing: conversation (source chip, handoff card, emergency card) | matches with variants | FD: «anfitrión» vs «host» |
| G4 | Guidesk Benefits | checked 390 + 1280 | differs | fix: desktop two-column layout; order: variant B (FD 2026-12-15), built in V1-09 with the businesses above the fold |
| G5 | Comercio | checked, shots missing: souvenir variant, Maps (staging only) | differs | fix: empty «Dirección» card, WhatsApp button full width, desktop one column, «Cerrado ahora» at 21:03 (time zone, verify); FD: proposed section order |
| G6 | Mis puntos | checked, shots missing: «Canjear puntos» | differs | fix: list heading «Tus puntos», desktop one column, bar title cut at 390 |
| G7 | Extras | checked, shots missing: request sheet | differs | fix: «Mis pedidos» before catalog, «Todavía no se ha cobrado nada» copy, WhatsApp link not the button, desktop one column, page title, empty space; FD: «1 pedido pendiente ›» link |
| G8 | Emergencias y guía fuera de la estadía | checked, shots missing: property link dated outside any stay | matches with variants | fix: «Los bloques y el chat…» note wrong during a stay and misplaced; FD: host note and Wi-Fi password on property link |
| G9 | Reservar en un comercio | checked, shots missing: 1280 dialog after it finished opening | differs | fix: no «Tu descuento · code» line, four explanation lines above the button, «Beneficios › Mis reservas» copy, dialog height at 1280; FD: consent line above the button |
| H1 | Entrada | checked, shots missing: code step and help notes | matches with variants | FD: desktop split screen vs centered panel (low) |
| H2 | Inicio | checked 390 + 1280 | differs | fix: «Primeros pasos» broken for a new account; tiles 2×2 phone and 4 in a row desktop, nested cards, no sub-lines, 50/50 vs 2/3 split, «Por hacer» rows; FD: new-account order |
| H3 | Propiedades | checked 390 + 1280 | differs | fix: no «Nueva propiedad» header button, no «· rooms», empty-state back link, chip alignment; FD: plan card in side column, shorter placeholder without photo; plan pill deferred (034) |
| H4 | Nueva propiedad | checked, shots missing: CSV/file review | matches with variants | fix: «Con la plantilla de Excel» label |
| H5 | Propiedad | checked 390 + 1280 | differs | fix: header order, pills, two facts cards, calendars and stays belong to Estadías, «Enlace» order, «Código de beneficios» label, wrapping tiles, Acceso wrap; FD: hide «Primeros pasos» when only optional steps remain |
| H6 | Constructor de la guía | checked 390 + 1280 | differs | fix: editor width, «Agregar al bloque» chips, «Ayuda con IA» alignment, cut placeholder («Quitar foto» contrast fixed in V1-03); FD: «Publicar» top row on phone, editor pane order |
| H7 | Vista previa | checked 390 + 1280 | matches | FD: «Contenido» toggle wording (low), phone order |
| H8 | Estadías y calendario | checked 390 + 1280 | differs | fix: title «Calendario», no iCal/Nueva estadía, no Calendario/Lista switch, month range and 1280 overflow, bar badges, stay panel, phone agenda, «6 huéspedes» label, stay link actions, «Venció» text; extras labels done in V1-09 (V1-04); FD: phone agenda vs timeline; iCal export deferred (P1 track) |
| H9 | Preguntas sin respuesta | checked, shots missing: open card (Bloque select, «Guardar en la guía») | matches with variants | fix: handoff line on cards (if seed has channel); FD: group identical questions |
| H10 | Extras y pedidos | checked, shots missing: «Catálogo por propiedad» tab | differs | fix: cards fully expanded (Aprobar below fold), desktop label wrap, WhatsApp number wrap |
| H11 | Compartir y material impreso | checked 390 + 1280 | matches with variants | fix: title pattern, stay link actions belong in H8; FD: «Código de confirmación» placement, phone order; print material deferred (P2 track) |
| H12 | Ganancias y datos de pago | checked 390 + 1280 | matches | fix: table header alignment; FD: «Pasa al próximo pago» wording |
| H13 | Analítica | checked 390 + 1280 | matches | fix: «Confirmadas» vs «Aprobado» |
| H14 | Ajustes | checked 390 + 1280 | matches with variants | fix: «workspace» in Spanish copy, meter bars; FD: «Idiomas de la guía» per property, phone index; per-house plan deferred (034) |
| P1 | Entrada | checked 390 + 1280 | matches with variants | fix: «o»/«Tu email» vs «correo», host tagline on desktop; shell fix (all P): tab order must be Validar · Reservas · Compras · Estado, no visible account menu/«Salir», spacing; FD: door illustration, welcome order |
| P2 | Validar código | checked 390 + 1280 | matches with variants | fix: pill alignment on invalid results, «No existe» omits typed code |
| P3 | Registrar compra | checked 390 + 1280 | matches with variants | fix: no back link, «Registrar compra» below fold (compact form), bare «—», correction window missing, «con factura» clipped at 390, «12 puntos» copy, not-found copy; FD: saved-page order |
| P4 | Canjear puntos | checked 390 + 1280 | matches with variants | fix (V1-07, merged in #118): one souvenir per row with the points and «No alcanza» on a second line, in place of the mockup's two-column grid on desktop |
| P5 | Estado de cuenta | checked 390 + 1280 | matches with variants | fix: «¿Una compra mal registrada?» lead-in, desktop two-column layout, amount to pay not the headline figure; Caja without Estado accepted |
| P6 | Reservas | checked, shots missing: booking detail and rows with data («Marisquería Brisa») | matches with variants | fix: page opens for a business without bookings, «Elige una reserva» shown on empty list |
| A1 | Resumen | not built (planned in spec 033); no section in notes | n/a | none |
| A2 | Comercios y ofertas | checked 390 + 1280 | matches with variants | fix: chip counts 0, chip wrap, «Nuevo comercio» as link, status buttons first and destructive one strongest, phone detail header and back link, empty «Historial», «Antes/Después» labels; FD: offer, Accesos and Horario order |
| A3 | Catálogo de souvenirs | checked 390 + 1280 | differs | fix: «Canjes», «Pagos a tiendas», «Reglas de los puntos» missing, scope gap proposed for 033; table alignment |
| A4 | Compras y auditoría | not built (planned in spec 033); no section in notes | n/a | none |
| A5 | Cobros a comercios | checked, shots missing: table, «Recordar ›», «Ver los N comercios ›» (recapture with «Incluir demo») | matches with variants | fix: duplicate empty message; FD: where «Incluir demo» sits |
| A6 | Pagos a hosts | checked, shots missing: table, «Pedir datos ›», «Marcar como pagados» (recapture with demo and after export) | matches with variants | fix: 45-business-day rule missing, tile labels wrap at 390; FD: payment-method line, where «Incluir demo» sits |
| A7 | Cuentas y planes | checked, shots missing: account panel behind «Abrir» (plan, recarga) | matches with variants | fix: repeated sentence; FD: surface accounts at «Llegó al tope» |
| W1 | Inicio | deferred (rework in P3); shots missing: middle sections (blank in full-page shots, copy read from i18n file) | differs | deferred: header, hero, sections, footer vs §3; FD: top-aligned phone hero |
| W2 | Para comercios | not built (phase P3); no section in notes | n/a | none |
| W3 | Privacidad y términos | deferred (rework in P3) | differs | deferred: one page, draft marker, length, Q17 content (Google Maps first), linking note; config: contact email unset locally |

Admin frame (all A pages): fix: sidebar «Pagos» should read «Pagos a hosts»; FD: «hosts» vs «anfitriones» on staff screens. Host cross-page: fix: one MetricTile, one back-link style, property tabs off-screen at 390; FD: role vocabulary (Dueño / Administrador / Invitado).

### Counts

Status (39 pages): checked 390 + 1280: 18 · checked, shots missing: 16 · not built: 3 (A1, A4, W2) · deferred: 2 (W1, W3).
Verdict (36 built pages): matches 3 (H7, H12, H13) · matches with variants 19 · differs 14.
Pages with no section in the notes: A1, A4, W2.

Tags, counted as items in the notes (cross-page and frame items counted once; W1 and W3 deferred items counted per area; approximate for *accepted*, which the notes often bundle):

| Tag | Guest | Host | Business | Admin + public | Total |
|---|---|---|---|---|---|
| fix | 21 | 49 | 20 | 14 | 104 |
| founder decision | 11 | 17 | 3 | 9 | 40 |
| accepted | 16 | 27 | 12 | 17 | 72 |
| deferred | 0 | 3 | 0 | 9 | 12 |

Deferred host items: per-house plans (spec 034), H8 iCal export (P1 track), H11 print material (P2 track). Per-house plans were tagged founder decision in the host notes; they are counted as deferred here, not in the list below.

### Founder decision questions

**All answered.** Specs 035, 036a and 036b, or earlier ones, settled 16. The founder answered the
other 24, and the two new ones of §3, on 2026-12-15 («Sí, todas»): 15 to build, done together in the
PR «V1 founder answers», and 11 to leave as they are. Each line ends with its answer.

Guest
1. G1 Keep the separate «Tu estadía» card, or move the stay dates into the check-in card's first line? → *Settled earlier.*
2. G1/G2 Keep «Mostrar código» (tap to reveal), or show the access code directly? → **Leave:** tap to reveal.
3. Guide-wide: one time format, 24 h («15:00») or 12 h («3:00 p. m.»)? → **Leave:** 24 h in the guide.
4. G1 Keep the extra «Servicios extra ›» row? → *Settled earlier.*
5. G1/G4/G7 Is «Baja para ver…» UI copy or only a mockup annotation? → *Settled earlier.*
6. G1 Shorter photo on desktop so the access code is above the fold? → *Settled earlier.*
7. Guide-wide: «anfitrión» or «host» in guest copy? → *Settled earlier.*
8. G5 Adopt the proposed section order (departs from §3)? → *Settled earlier.*
9. G7 Add a «1 pedido pendiente ›» link under the title? → **Build:** the extras first, then the orders, with the link.
10. G8 Should the property link show the host check-in note and the Wi-Fi password? → **Leave:** no change.
11. G9 Keep «El comercio verá tu número de WhatsApp» above the button as consent? → **Leave:** yes.

Host
12. Role vocabulary: Dueño vs Administrador / Invitado, and «propietarios» in H14 copy. → **Build:** «Dueño» everywhere; the last «propietarios» are gone.
13. H1 Keep the split-screen sign-in on desktop (§3: centered panel)? → **Leave:** yes.
14. H2 For a new account, put «Primeros pasos» first? → **Build:** yes, until a guide is published.
15. H3 Keep the plan card in the side column on desktop? → **Leave:** yes.
16. H3 Shorter photo placeholder when a property has no cover photo? → **Build:** yes.
17. H5 Hide «Primeros pasos» when only optional steps remain? → *Settled earlier.*
18. H6 Keep «Publicar» in a top row on the phone (leans accept)? → *Settled earlier.*
19. H6 Editor pane order: photo, name, «Agregar al bloque», «Ayuda con IA», items? → **Build:** yes, with the missing-data list after «Ayuda con IA».
20. H7 «Contenido» Borrador/Publicada toggle: subtitle and chat label can contradict; keep as is? (low) → **Leave:** as is.
21. H7 Phone order: «Ver como» as compact control, then preview? → *Settled earlier.*
22. H8 Phone: keep the day-by-day agenda, or use the timeline? → *Settled earlier.*
23. H9 Group identical questions («× 9 · 3 casas»)? → *Settled earlier.*
24. H11 Keep «Código de confirmación» here, or move to property Ajustes? → **Leave:** stays here.
25. H11 Phone order: link card with «Copiar enlace» first? → **Build:** yes; the reminder banner is a line in the message card.
26. H12 Wording for «Pasa al próximo pago» (§5.3: «Pasa a enero»)? → **Build:** the month's name, as in A6.
27. H14 Keep «Idiomas de la guía» per property only? → **Leave:** yes.
28. H14 Phone: a short index or collapsed rows? → *Settled earlier.*

Business
29. P1 Keep or drop the door/chat illustration on the phone? → **Leave:** keep.
30. P1 Welcome order: «Empezar a validar» before the home-screen instructions? → **Build:** yes.
31. P3 Saved page: «Validar otro código» primary, «Ver en Compras» secondary, no duplicate banner? → **Build:** yes.

Admin and public
32. Staff screens: «hosts» or «anfitriones»? → *Settled earlier.*
33. A2 Detail order: Oferta right after the header (§3: after Reservas)? → **Build:** yes.
34. A2 Move «Accesos al panel» up, before Dirección? → **Build:** yes.
35. A2 Compact «Horario» to one line? → **Build:** yes.
36. A5 Where does «Incluir demo» sit (proposed: above the table)? → *Settled earlier.*
37. A6 Restore the payment-method line (transfer or SINPE)? → **Leave:** not restored.
38. A6 Where does «Incluir demo» sit? → *Settled earlier.*
39. A7 Surface accounts at «Llegó al tope» on the page? → **Build:** a filter by state with «Tarjeta falló» and «Llegó al tope».
40. W1 Top-align the phone hero (P3)? → *Settled earlier.*

## 5. Follow-ups

- ~~`--color-accent` (the portal's sol) has no use in the portal stylesheet.~~ Removed with sol in
  V1-08 (audit NIT on #116).
- After a brand change, a returning visitor can see the old logo once. The portal serves
  `/brand/guidesk-logo.svg` (the header logo) with `max-age=0, s-maxage=86400,
  stale-while-revalidate=86400`, so the CDN answers the first request with its stale copy, and the
  guide serves `/icons/*` with `max-age=86400`. Seen once on staging after V1-08, gone on reload.
  A versioned file name (or `?v=`) on the header logo and the guide icons would avoid it; worth
  doing with the next change to those files.
