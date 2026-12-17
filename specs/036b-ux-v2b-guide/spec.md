# Feature Specification: UX V2b, part 2: the guest guide and public pages (036b)

**Feature Branch**: `036b-ux-v2b-guide`

**Created**: 2026-12-15

**Status**: Draft

**Input**: User description: "V2 UX stage, part b, second half: the guest guide and the public
pages. Decision 3 (the distance slider on «Beneficios», filtering in the page); decision 4 and
package 8 (the guide's own desktop layout from 1024 px: a top bar, two-column lists, the business
detail in two columns, chat as a side panel, gallery arrows, images at the size they're shown);
package 9 and decision 6 (copy and no-stay cases: «Beneficios» and «correo», the hidden-code
sentence, the preview note, points without a stay, the business address and hours, the emergency
button, a link from «Recomendaciones locales», the business sign-in, the sign-in page, links to the
business sign-in and the legal pages from the guide); the guide and public items of package 10
(pricing on a phone, the landing's top space, legal line length, the sub-page top bar, whole-card
extras, the skip link, the language button, scroll padding)." Added on 2026-12-15: the founder's six
decisions on the guide home (GH-1 to GH-6: one small «Llegada» block with sheets, logo buttons under
the map, the Selva icon, no cut text, the «Beneficios» code block on the home).

## Overview

036a (the portal half of V2b) covers the calendar, long forms and portal details. This part covers
everything a guest or a visitor sees: the guest guide at 390 and 1440 px and the public pages
(landing, sign-in, the business sign-in, legal pages). Findings, from the guide and public report
of 2026-12-15:

| Area | Findings |
|---|---|
| Decision 3: the distance slider | G-01, G-02, G-03, G-04, G-05 |
| Decision 4 and package 8: the guide on desktop | G-08, G-09, G-19 |
| Package 9 and decision 6: copy and no-stay cases | G-06, G-07, G-10, G-12, G-13, G-14, G-17, P-03, P-05, P-08 |
| Package 10: public pages and accessibility | P-01, P-02, P-06, G-11, G-15, G-16 |
| The founder's guide home decisions (2026-12-15) | GH-1 to GH-6 |

Out of scope: G-18 (the Wi-Fi password on the property link is the host's setting), P-04 (legal
content, for the lawyer under OQ-35), P-07 (fixed in V2a).

## Clarifications

### Session 2026-12-15

Decided by the founder on 2026-12-15, through the coordinator:

- All ten packages are approved («Sí, a todo»); the fix for each finding is the one in the report.
- Decision 3: «Beneficios» filters distance with a slider of five stops (10, 25, 50, 100 km, «Todo
  el país»), applied in the page. It reads «Hasta 50 km · 3 comercios». The thumb looks 28 pt in a
  44 pt tap area; vertical swipes scroll the page (no change by accident); the value applies on
  release; screen readers hear «50 km». An empty stop says «No hay comercios a menos de 10 km» with
  «Ver hasta 25 km». The category chips also filter in the page.
- Decision 4: from 1024 px the guide has a top bar (Inicio · Beneficios · Extras · Chat), lists in
  two columns, the business detail in two columns with the discount card in view, and chat as a
  side panel.
- Decision 6: the Spanish interface says «Beneficios» (not «Benefits») and «correo» (not «email»);
  «Guidesk Benefits» stays only as a brand name where needed.
- G-18 needs no change. P-04 goes to the lawyer.

Decisions made in this spec, from the review's fixes:

- The emergency button shows a visible «SOS» next to its icon (G-12), so it doesn't read as «hang
  up» or «call the host».
- «Canjear puntos» is hidden without a stay (G-14), not shown disabled.
- A protected field inside a sentence shows as an inline chip that keeps the sentence whole
  («El código es 🔒 se ve con tu enlace de estadía.»), not a block (G-07).
- Legal pages opened from the guide show a plain header (logo and language), without the host
  sign-up links (P-08).

New questions, sent through the coordinator on 2026-12-15, each with a recommendation. The founder
approved both recommendations on 2026-12-15 («Sí, las dos»):

- V2b-1: What does the business sign-in offer a business that isn't in the network yet (P-03)? → A
  (founder-confirmed 2026-12-15): «¿Tu comercio aún no está en la red? Escríbele a tu contacto de Guidesk.»,
  with no link, the same wording the business portal already uses; businesses join through
  Guidesk's own outreach. B: a link to a contact email the founder gives. The page's side text
  changes from the host tagline to one for businesses: «Huéspedes de las casas cercanas, directo a
  tu comercio.»
- V2b-2: Where does Spanish still say «Guidesk Benefits» (decision 6)? → A (founder-confirmed
  2026-12-15): nowhere in the guest guide or the host portal. The guide's tab, page title, home card and code
  card say «Beneficios» («Tu código de Beneficios»); the portal says «compras con código de
  Beneficios». «Guidesk Benefits» stays only on the public landing page as the program's name. B:
  keep «Guidesk Benefits» as the guide page's title and home card title, «Beneficios» elsewhere.

Six decisions on the guest guide, from the founder on 2026-12-15 with desktop screenshots of the
staging guide, through the coordinator (founder-confirmed 2026-12-15):

- GH-1: The home's arrangement changes. Today «Instrucciones de check-in» and «Wi-Fi / Cómo llegar»
  are two tall cards that fill the first screen. The first screen is rebuilt around GH-2 and GH-6,
  at 390 px and from 1024 px (decision 4).
- GH-2: Under the cover, one small «Llegada» block with three one-line rows: Check-in, Wi-Fi and
  Cómo llegar. Each row has an icon and a short summary («Entrada 15:00 · Salida 10:00», «Red
  CasaDemoCompleta», «Santa Teresa»). The block can be folded. Check-in and Wi-Fi open in a sheet
  like the «Beneficios» code sheet.
- GH-3: Under the map, Google Maps, Waze and Uber are shown as their logos only, with no text. This
  reverses the 2026-12-09 «Sin logo por ahora» for Uber. V2b-3 below covers what each logo needs
  first.
  - **Changed by the founder on 2026-12-15**, after seeing the logos on staging: «No me gusta cómo
    se ven los logos, quiero que los logos estén dentro de 3 botones con el texto de cada uno».
    They are three equal secondary buttons, each with its logo and its name. The logo is beside the
    name where there is room and over it on a phone; on a very narrow screen the buttons stack. The
    three files stay as they are.
- GH-4: The guide's browser tab still shows the old terracota icon. The guide must show the Selva
  mark (#119) everywhere: the favicon, the Apple touch icon and the install icons.
- GH-5: No text is cut or broken mid-word, like «CasaDemoComplet / a» under «Red» or «Check- /
  out by 10:00».
- GH-6: The home shows the same green code block as «Beneficios»: «Tu código de Beneficios», the
  code, «Válido hasta …», «Mostrar el QR en caja» (opening the same sheet) and the points line.
  Without a code it shows the same states as «Beneficios», and without a stay «Canjear puntos»
  stays hidden.

Decisions made in this spec for GH-1 to GH-6 (the coordinator left them to the implementer):

- «Llegada» is open by default on every link and every load. The guest can fold it while on the
  page; it opens again on the next load. The Wi-Fi row matters through the whole stay, so a date
  rule (open only around arrival day) would hide it when it's used most. Remembering a fold across
  loads would need script after the page is drawn: every guest of a link shares the same cached
  page, and the guide allows no inline script. The block would then jump closed on each load,
  which is worse than staying open.
- «Cómo llegar» opens in a sheet like the other two rows. The sheet has the address with «Copiar»,
  the map, and the logo buttons under the map. The map loads only when the sheet opens. An inline
  map would bring back the tall card GH-1 rejects, and the sheet keeps Google's frame off the first
  screen.
- The three sheets are the guide's existing sheet (today's QR sheet): a bottom sheet below 768 px
  and a centred dialog above. Without JavaScript, each row links to a «Llegada» page that holds the
  same three parts.
- «Copiar» becomes an icon button with a spoken name («Copiar la contraseña del Wi-Fi»), so the
  value gets the rest of the row. Values wrap only at spaces. «Check-in» and «Check-out» are kept
  whole, never broken at their hyphen.
- From 1024 px, «Llegada» and the code block sit side by side under the cover, then «Tu guía».
  Below 1024 px they stack in that order.
- On the home, the code block is followed by «Ver comercios ›» (today's link). The block is one
  component shared with «Beneficios».
- The guide's icons get content-hashed names, like its scripts and styles, and a one-year cache.
  A changed icon is then a new address that no browser, CDN or service worker can hold back.

Question sent through the coordinator on 2026-12-15; the founder answered B the same day:

- V2b-3: GH-3 asks for logos only, but none can be used yet. ADR-0011 records that Uber's Platform
  Partner Brand Desk must approve any use of the Uber logo first. The repository has no Google Maps
  or Waze mark, and each must come unchanged from its owner's official brand files, which only the
  founder downloads and accepts the terms for (as with WhatsApp's glyph).
  - → A (recommended): the founder downloads the official Google Maps and Waze icons and writes to
    Uber's Brand Desk. Google Maps and Waze show as icons now. Uber shows «Uber» as text in the same
    button until Uber approves, then its icon replaces the text with no other change.
  - B: all three icons now, including Uber's without approval; the risk is recorded in ADR-0011.
  - C: the three stay text buttons until every file and approval is in.
  - **Answer (2026-12-15): B.** All three icons show under the map now, Uber's without its Brand
    Desk's approval. That use is recorded as a risk in ADR-0011: if Uber objects, its button goes
    back to «Uber» as text, and the same holds for Google or Waze. Only the founder supplies the
    files; the implementer draws and fetches none. Each mark has one slot
    (`packages/ui/src/brands/map-marks.ts`) and one file (`packages/ui/assets/maps/`), so a swap
    or a removal is that file and that entry. An empty slot shows the app's name. The files gate
    the merge, not the build.
  - **Files (founder decision, 2026-12-15).** The founder supplied the three files from SVG Repo
    (svgrepo.com), not from the owners, and takes that risk under B. They are used unchanged, the
    SVG Repo comment included; ADR-0011 records their names and hashes. Google Maps is the
    current pin (the founder replaced an older folded-map file the same day). The three show as
    one row of 44 px tiles with the same corners and 1 px ring: Uber's file has its own black tile,
    and the pin and Waze's glyph, which have none, sit on a white tile. No mark is recoloured.
    (The tiles went the same day, with the change to GH-3 above: each logo is now 24 px inside its
    button.)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Choosing a distance without losing your place (Priority: P1)

A guest on «Beneficios» drags or taps the distance slider. The list updates in place: the page
doesn't reload, jump to the top or lose focus, the chosen distance stays visible, and a line says
how many businesses are in range. Categories work the same way.

**Why this priority**: Today each distance or category is a link that reloads the page: it jumps
to the top, focus drops, photos flash, the selected chip can be off-screen, and 10–100 km show the
same list with nothing to say so (G-01 to G-05, decision 3).

**Independent Test**: At 390 and 1440 px, with businesses at 5, 30 and 80 km and one category
empty under 10 km, move the slider and the categories by touch, mouse and keyboard.

**Acceptance Scenarios**:

1. **Given** «Beneficios» at 390 px, **When** it loads, **Then** a slider with five labelled stops
   («10», «25», «50», «100 km», «Todo el país») shows the current choice above it on the right:
   «Hasta 10 km · 1 comercio».
2. **Given** the slider, **When** the guest drags the thumb to 50 km and releases, **Then** the list
   shows the businesses within 50 km without reloading; the scroll position and focus stay; the
   count line reads «Hasta 50 km · 2 comercios» and is announced politely; the address shows
   `r=50`.
3. **Given** the guest swipes up or down across the slider, **When** the page scrolls, **Then** the
   distance doesn't change.
4. **Given** keyboard focus on the slider, **When** the guest presses → or End, **Then** it moves one
   stop or to «Todo el país», and a screen reader hears «25 km» or «Todo el país», never a number
   like «2».
5. **Given** a stop with no business, **When** it applies, **Then** the list says «No hay comercios a
   menos de 10 km» with a «Ver hasta 25 km» button that moves the slider there.
6. **Given** a category chip, **When** the guest picks «Tours», **Then** the list filters in the same
   way, and the chip row is labelled and shows a fade when more chips are off-screen.
7. **Given** the guest leaves and comes back to «Beneficios» during the visit, **When** the page
   opens, **Then** the last distance is still chosen.
8. **Given** JavaScript is off, **When** the guest uses the filters, **Then** they still work as
   links with a page load.

---

### User Story 2 - The guide on a desktop screen (Priority: P1)

A guest opening the guide on a laptop sees a desktop layout: a top bar with Inicio, Beneficios,
Extras and Chat, lists in two columns, a business page in two columns with the discount card in
view, and chat as a panel at the side.

**Why this priority**: Today desktop shows the phone layout in a 704 px column; the floating tab bar
covers content; businesses and extras go one per row (G-08, decision 4). The gallery can't be paged
with a mouse (G-19) and photos look soft on retina screens (G-09).

**Independent Test**: Open the guide at 1440 and 1024 px as a stay guest: home, «Beneficios», a
business, extras, an extra, a block page, and the chat.

**Acceptance Scenarios**:

1. **Given** the guide at 1024 px or wider, **When** any page loads, **Then** a top bar holds the
   house name, Inicio, Beneficios, Extras and Chat (current page marked), the language button and
   the emergency button; there is no floating bottom tab bar.
2. **Given** «Beneficios» or Extras at 1440 px, **When** the list renders, **Then** it is two
   columns of cards.
3. **Given** a business page at 1440 px, **When** it renders, **Then** photos, description, address
   and hours are on the left, and the discount card with the guest's code (or how to get one) stays
   in view on the right while scrolling.
4. **Given** the chat at 1024 px or wider, **When** the guest opens it, **Then** it opens as a panel
   at the right side, the page stays visible and scrollable beside it, and it closes with its
   button or Esc, returning focus to «Chat».
5. **Given** a business gallery with several photos on desktop, **When** the guest hovers it,
   **Then** previous and next arrows page through it; they are keyboard reachable.
6. **Given** a cover, an extra's photo or a business photo, **When** it is shown, **Then** the file
   the browser picks is at least as wide as the image is drawn at the screen's pixel density, up to
   the largest variant.
7. **Given** a phone (below 1024 px), **When** the guide renders, **Then** it keeps today's phone
   layout and bottom tab bar.

---

### User Story 3 - Words and empty states that make sense (Priority: P2)

A guest reads the guide in Spanish without English words, sentences that break around a hidden
code, notes meant for the host, or buttons that lead nowhere. A business page says where it is and
when it opens.

**Why this priority**: G-06, G-07, G-10, G-12, G-13, G-14 and G-17 (package 9, decision 6).

**Independent Test**: Open the guide in Spanish with a property link (no stay) and with a stay
link; open a business with a pin and regular hours.

**Acceptance Scenarios**:

1. **Given** a property link with no stay, **When** home loads, **Then** the note «Los bloques y el
   chat se ven igual que durante la estadía.» is not shown (it stays in the host's preview).
2. **Given** a block whose text says «El código es {door}.» and no stay, **When** it renders,
   **Then** the sentence stays whole with an inline locked chip in place of the code, and the line
   explaining how to see it follows the paragraph.
3. **Given** a business with a pin, an address line and hours 07:00–17:00 every day, **When** its
   page renders, **Then** it shows the written address (the address line, then district, canton
   and province), a street map, and «Todos los días 07:00–17:00»; when it's closed it says when it
   opens next («Abre mañana a las 07:00»).
4. **Given** the top bar, **When** it renders, **Then** the emergency button shows «SOS» beside its
   icon.
5. **Given** Spanish, **When** any guide page renders, **Then** it says «Beneficios» and
   «anfitrión», never «Benefits» or «host» (V2b-2).
6. **Given** «Mis puntos» without a stay, **When** it renders, **Then** «Canjear puntos» is not
   shown.
7. **Given** a «Recomendaciones locales» block, **When** it renders, **Then** it ends with a row
   «Ver comercios con descuento ›» that opens «Beneficios».

---

### User Story 4 - Public pages for visitors and businesses (Priority: P2)

A visitor sees the landing's plans as cards on a phone, the headline without a blank screen above
it, and legal pages at a readable width. A business finds its own sign-in from the public pages and
sees text written for it. The sign-in page says «correo» and tells the visitor what's wrong instead
of disabling the button.

**Why this priority**: P-01, P-02, P-03, P-05, P-06, P-08.

**Independent Test**: Open the landing, /sign-in, /provider/sign-in, /privacy and /terms at 390 and
1440 px, and /privacy from the guide's footer.

**Acceptance Scenarios**:

1. **Given** the landing at 390 px, **When** the plans section renders, **Then** each plan is a
   stacked card with its price and features, nothing cut, no sideways scroll.
2. **Given** the landing at 390 px, **When** it loads, **Then** the headline starts within the top
   quarter of the screen and the phone mockup begins inside the first screen.
3. **Given** the business sign-in, **When** it renders, **Then** its side text is written for
   businesses and the «no access» line follows V2b-1.
4. **Given** the host sign-in with an incomplete address, **When** the visitor taps «Enviarme un
   código», **Then** the button was enabled and an inline error says what to fix; the page says
   «correo»; the browser tab reads «Entrar · Guidesk».
5. **Given** any public page, **When** the footer renders, **Then** it links to the business
   sign-in («Para comercios»).
6. **Given** a guest opening «Privacidad» from the guide, **When** it renders, **Then** the header
   shows only the logo and the language, without the host sign-up links.
7. **Given** a legal page at 1440 px, **When** it renders, **Then** lines are about 68 characters
   at most and the table of contents stays visible beside the text while scrolling.

---

### User Story 5 - Accessibility details in the guide (Priority: P3)

Keyboard and screen reader users get a skip link that says what it does, a language button that
says whether its menu is open, headings that don't hide under the sticky bar, a top bar that says
which page they're on, and extras that can be opened from anywhere on the card.

**Why this priority**: G-11, G-15, G-16 (package 10).

**Independent Test**: Tab through the guide at 390 and 1440 px with a screen reader.

**Acceptance Scenarios**:

1. **Given** any guide page, **When** the first Tab is pressed, **Then** the skip link reads
   «Saltar al contenido».
2. **Given** the language button, **When** its menu opens or closes, **Then** its expanded state is
   announced.
3. **Given** a heading or field reached by an in-page link or focus, **When** it scrolls into view,
   **Then** it isn't hidden under the sticky top bar.
4. **Given** a sub-page (a block, a business, an extra), **When** it renders on a phone, **Then** the
   top bar shows the page's title and a back button at least 44×44 px.
5. **Given** an extra card in the list, **When** the guest taps anywhere on it, **Then** the extra
   opens; there is still one link per card for screen readers.

---

### User Story 6 - Arrival and the code at a glance (Priority: P1)

A guest opening the guide sees, under the cover, one small «Llegada» block with Check-in, Wi-Fi
and Cómo llegar on one line each, and next to it the same code block as on «Beneficios». The
details open in a sheet, and nothing is cut.

**Why this priority**: The founder's GH-1, GH-2, GH-5 and GH-6. Two tall cards fill the first
screen and push the code and the guide below it, and values break mid-word.

**Independent Test**: At 390 and 1440 px, with a stay link on arrival day and with a property link:
open each row, copy the Wi-Fi password, close each sheet with Esc and with ✕, fold the block, open
another page and come back.

**Acceptance Scenarios**:

1. **Given** the home at 390 px with times, a keybox code, Wi-Fi and a pin, **When** it loads,
   **Then** under the cover a «Llegada» block shows three rows, each with an icon and ›: «Check-in ·
   Entrada 15:00 · Salida 10:00», «Wi-Fi · Red CasaDemoCompleta» and «Cómo llegar · Santa Teresa».
   The block is at most about 220 px tall.
2. **Given** the Wi-Fi row, **When** the guest taps it, **Then** a bottom sheet titled «Wi-Fi» shows
   the network and the password (or how to see it), each with a copy button. Focus moves into the
   sheet and stays there, Esc or ✕ closes it, and focus returns to the row.
3. **Given** the check-in row on a stay link, **When** the guest taps it, **Then** the sheet shows
   the times, each access method with its code (revealed as today) or the hidden-code line, the
   host's note and the steps link.
4. **Given** «Cómo llegar», **When** the guest taps it, **Then** the sheet shows the address with
   «Copiar», the map, and under the map the Google Maps, Waze and Uber buttons (V2b-3). They are
   named «Abrir en Google Maps», «Abrir en Waze» and «Pedir un Uber», and each is at least 44×44 px.
5. **Given** the guest folds «Llegada», **When** they look at the home, **Then** the three rows are
   hidden and the heading says the block is closed; on the next load it is open again.
6. **Given** the home, **When** it renders, **Then** the code block matches «Beneficios»: «Tu código
   de Beneficios», the code, «Válido hasta …», «Mostrar el QR en caja» opening the same QR sheet,
   and the points line. «Ver comercios ›» follows it.
7. **Given** a property link with no code for the house, **When** the home renders, **Then** the code
   block shows the same no-code state as «Beneficios» and no «Canjear puntos».
8. **Given** 1440 px, **When** the home renders, **Then** «Llegada» and the code block sit side by
   side under the cover, followed by «Tu guía».
9. **Given** the network «CasaDemoCompleta» and, in English, «Check-out by 10:00», **When** the home
   and its sheets render at 390 and 1440 px, **Then** no word is cut, broken mid-word or replaced by
   «…».
10. **Given** JavaScript is off, **When** the guest taps a row, **Then** the «Llegada» page opens at
    that part.

---

### User Story 7 - Logo buttons under the map and the Guidesk icon (Priority: P2)

A guest sees the map apps as their logos under the map, and the guide's tab and installed icon
show the current Guidesk mark.

**Why this priority**: The founder's GH-3 and GH-4.

**Independent Test**: Open «Cómo llegar» at 390 and 1440 px; open the guide in a browser that
visited it before the deploy and look at the tab.

**Acceptance Scenarios**:

1. **Given** «Cómo llegar» with a pin, **When** it renders, **Then** under the map three buttons
   of the same size show the logo and the whole name of each app, at 320, 375 and 1440 px (GH-3 as
   changed). Each has its spoken name and a 44 px target, and each opens its app as today.
2. **Given** the guide in a browser tab after the deploy, **When** it loads, **Then** the tab shows
   the Selva icon without the guest clearing anything. The install icons and the Apple touch icon
   are Selva too.
3. **Given** the icons change later, **When** the guide deploys, **Then** their addresses change, so
   no browser, CDN or service worker cache serves the old ones.

---

### Edge Cases

- A house without a pin: «Beneficios» has no distance (as today); the slider doesn't show.
- «Todo el país» with no business at all keeps today's empty message, without a «Ver hasta» button.
- A slider change while the previous one is loading: only the latest result is shown.
- The in-page update fails (offline): the list stays, and a short message offers to retry; the
  links still work.
- A business with irregular hours shows its days grouped where they match («Lun–Vie 08:00–17:00 ·
  Sáb 09:00–13:00 · Dom cerrado»).
- A business with no address line shows district, canton and province only; with no pin, no map.
- The chat side panel at exactly 1024 px leaves at least 600 px for the page.
- Right-to-left is not supported (Spanish and English only).
- Images whose originals are smaller than a variant keep the original size; the page never asks
  for a width it doesn't have.
- A row with nothing to show is left out of «Llegada»:
  - no Wi-Fi set: no Wi-Fi row;
  - no times, access rows, note or steps: no check-in row;
  - no address and no pin: no «Cómo llegar» row;
  - none of the three: no «Llegada» block.
- The Wi-Fi password hidden on the property link (the host's setting, G-18): the summary shows the
  network, and the sheet shows the password's hidden-code line.
- Fallback summaries:
  - no times: the check-in summary is the first access method («Caja de llaves»);
  - no zone: the «Cómo llegar» summary is the address's first line;
  - no network, only a password: the Wi-Fi summary is «Contraseña».
- No pin: the «Cómo llegar» sheet has the address only, with no map and no buttons (as today).
- The house has no «Beneficios»: there is no code block, and from 1024 px «Llegada» takes the full
  width.
- A summary longer than one line wraps at spaces; it is never cut.
- The host's preview shows the same block and sheets as a guest would see them (032c), and records
  nothing.

## Requirements *(mandatory)*

### Functional Requirements

**Distance and categories (decision 3)**

- **FR-001**: «Beneficios» MUST filter distance with a single slider of five evenly spaced stops
  (10, 25, 50, 100 km, «Todo el país»), each labelled under the track.
- **FR-002**: The chosen value and the number of businesses in range MUST show above the track on
  the right («Hasta 50 km · 3 comercios»; «Todo el país · 12 comercios»).
- **FR-003**: The thumb MUST look about 28 pt with a 44 pt tap area; tapping a label or the track
  MUST jump to that stop; dragging MUST snap to stops; vertical swipes MUST scroll the page; the
  value MUST apply on release.
- **FR-004**: The slider MUST be one tab stop; arrows move one stop and Home and End jump to the
  ends; its name is «Distancia desde la casa» and its value is spoken as «50 km» or «Todo el país»;
  its focus ring is never clipped.
- **FR-005**: A distance or category change MUST update the list without reloading the page,
  keeping the scroll position and focus, announcing the new count politely, and updating the
  address without a new history entry; the last distance stays remembered for the visit.
- **FR-006**: An empty stop MUST say «No hay comercios a menos de {km} km» with a «Ver hasta {next}
  km» button, except at «Todo el país».
- **FR-007**: The category chips MUST have a visible label, filter in the page like the slider,
  and show a fade when more chips are off-screen; without JavaScript both filters work as links.

**The guide on desktop (decision 4, package 8)**

- **FR-008**: From 1024 px the guide MUST show a top bar with the house name, Inicio, Beneficios,
  Extras and Chat (current page marked), the language button and the emergency button, and MUST NOT
  show the floating bottom tab bar. *(2026-12-16, spec 038 FR-004 and FR-005: the bar is 72 px
  tall, the destinations stay centred on every page, and the house's name is always on its left.)*
- **FR-009**: From 1024 px, «Beneficios» and the extras list MUST be two columns, and the content
  area MUST be wider than today's 704 px column (up to about 72 rem).
- **FR-010**: From 1024 px a business page MUST be two columns, with the discount card staying in
  view on the right.
- **FR-011**: From 1024 px the chat MUST open as a side panel that leaves the page visible and
  usable, closes with its button or Esc, and returns focus to «Chat».
- **FR-012**: On desktop a business gallery MUST have previous and next controls (G-19).
- **FR-013**: Every guide image MUST declare the widths it really has, and the extras list and
  business photos MUST offer the small and large variants, so the chosen file matches the drawn
  size (G-09).
- **FR-014**: Below 1024 px the phone layout and bottom tab bar MUST stay as today.

**Copy and no-stay cases (package 9, decision 6)**

- **FR-015**: The preview note MUST show only in the host's preview, never on a guest's property or
  stay link (G-06).
- **FR-016**: A protected field inside a sentence MUST render as an inline locked chip that keeps
  the sentence whole, with the explanation after the paragraph (G-07), and in every state the line
  that the access details are also in the booking messages (spec 004 FR-030).
- **FR-017**: A business page MUST show its written address (address line, district, canton,
  province), a street map when it has a pin, and its hours summarized by matching days, with when
  it next opens or closes (G-10).
- **FR-018**: The emergency button MUST show a visible «SOS» label (G-12). *(2026-12-16, spec 038
  FR-006: the label is «Emergencia» / «Emergency», on a light red pill.)*
- **FR-019**: The Spanish guide and portal MUST say «Beneficios» for the program and «anfitrión»
  for the host; «Guidesk Benefits» appears only where V2b-2 allows (G-13, decision 6).
- **FR-020**: «Canjear puntos» MUST be hidden without a stay (G-14).
- **FR-021**: A «Recomendaciones locales» block MUST end with a «Ver comercios con descuento ›» row
  to «Beneficios» when the house has «Beneficios» (G-17).
- **FR-022**: The business sign-in MUST show text written for businesses and the «no access» line
  from V2b-1 (P-03).
- **FR-023**: The host sign-in MUST keep «Enviarme un código» enabled and show an inline error for
  an invalid address (it waits only for the page's script, so an early tap never reloads the page
  and loses the address), say «correo», and have the document title «Entrar · Guidesk»; every Spanish
  public and portal page MUST say «correo» (P-05, decision 6).
- **FR-024**: Public pages MUST link to the business sign-in from the footer; legal pages opened
  from the guide MUST show a header without host sign-up links (P-08).

**Public pages and accessibility (package 10)**

- **FR-025**: Below 768 px the landing's plans MUST be stacked cards (P-01), and the hero's top
  space MUST let the headline start in the top quarter and the mockup enter the first screen
  (P-02).
- **FR-026**: Legal pages MUST cap lines at about 68 characters and, from 1024 px, keep the table of
  contents beside the text (P-06).
- **FR-027**: Guide sub-pages MUST show the page's title in the top bar and a back button at least
  44×44 px (G-11). From 320 px up, the title, the back
  button's label and the actions MUST NOT overlap or leave the screen. On a phone a sub-page's
  language button shows its globe alone, with the same spoken name; the home keeps the language's
  name. *(2026-12-16, spec 038: from 1024 px the bar keeps the house's name and the back link is
  above the title; on a phone's sub-page the back link is its chevron, with its full spoken name; the
  language reads «ES» or «EN» beside the globe, and the globe alone under 360 px.)*
- **FR-028**: An extra card MUST open from a tap anywhere on it, with one link per card (G-15).
- **FR-029**: The skip link MUST read «Saltar al contenido»; the language button MUST expose its
  expanded state; the page MUST set a scroll padding equal to the sticky bar (G-16).

**The guide home (GH-1 to GH-6, founder 2026-12-15)**

- **FR-032**: Right under the cover (or the house name), the home MUST show one «Llegada» block
  with up to three rows: Check-in, Wi-Fi, Cómo llegar. Each row is one line with an icon, the row's
  name, a short summary and ›. Rows with nothing to show are left out, and so is the block when all
  three are.
- **FR-033**: The summaries MUST be the check-in times («Entrada 15:00 · Salida 10:00», else the
  first access method), the network («Red CasaDemoCompleta», else «Contraseña») and the zone
  («Santa Teresa», else the address's first line). A summary MUST NOT show a code or a password.
- **FR-034**: «Llegada» MUST fold and unfold from its heading, which says whether it is open. It is
  open by default on every load.
- **FR-035**: Each row MUST open a sheet:
  - Check-in: the times, each access method with its code or the hidden-code line, the host's
    note and the steps link.
  - Wi-Fi: the network and the password, each with a copy button.
  - Cómo llegar: the address with a copy button, the map, and the logo buttons.

  The map frame MUST load only when its sheet opens.
- **FR-036**: The sheets MUST be the guide's existing sheet: a bottom sheet below 768 px and a
  dialog above. Focus moves in and stays inside, Esc and ✕ close it, focus returns to the row, and
  the page behind doesn't scroll. Without JavaScript, each row MUST link to a «Llegada» page with the
  same three parts and the same access rules.
- **FR-037**: The home MUST show the same code block as «Beneficios», from one shared component:
  «Tu código de Beneficios», the code, «Válido hasta …», «Mostrar el QR en caja» opening the same QR
  sheet, and the points line. It has the same states (active, coming with the stay, expired, none)
  and is followed on the home by «Ver comercios ›». Without a stay «Canjear puntos» stays hidden
  (FR-020).
- **FR-038**: From 1024 px, «Llegada» and the code block MUST sit side by side under the cover, then
  «Tu guía». Below 1024 px they stack in that order (decision 4).
- **FR-039**: A guide value, label or summary MUST NOT be cut with «…», hyphenated, or broken
  inside a word where a break at a space fits.
  - Each value gets the row's width beside an icon-only copy button with a spoken name and a 44 px
    target.
  - Values break only at spaces; a single word wider than the row wraps anywhere, as a last resort.
  - «Check-in» and «Check-out» MUST NOT break at their hyphen.
- **FR-040**: Under the map, Google Maps, Waze and Uber MUST be three buttons of the same size and
  style, each with its logo (V2b-3) and its name, never cut or wrapped (GH-3 as changed). Each has a
  spoken name («Abrir en Google Maps», «Abrir en Waze», «Pedir un Uber») and a target of at least
  44×44 px. Each uses the mark file the founder supplied, unchanged (no recolouring), with no
  words that suggest a partnership. ADR-0011 MUST record each mark, with its source, as a
  third-party exception.
- **FR-041**: The guide's favicon, Apple touch icon and install icons MUST be the Selva mark (#119).
  They MUST be served under content-hashed names with a long cache, so a changed icon reaches every
  browser on its next load.
- **FR-042** (founder 2026-12-16): Below 1024 px the bar's visible pills MUST stand 10 px from the
  top edge (plus the device's safe area), 8 px apart, and «SOS» MUST end where the page's cards do:
  at 16 px, or at the safe area when it is larger. Both stay at least 44 × 44 px to the touch, at
  rest and once scrolled, on the home and on sub-pages. From 1024 px nothing changes. The first
  business of «Beneficios» MUST still end above the tabs at 390 × 844 px. *(2026-12-16, spec 038: the
  pill says «Emergencia», and from 1024 px FR-004 and FR-005 there set the bar.)*

**Cross-cutting**

- **FR-030**: All new and changed text MUST exist in Spanish and English; changed pages MUST meet
  WCAG 2.2 AA; the guide MUST stay within its budgets (guide script 15 KB gzip; each page's script,
  styles and HTML 150 KB; chat 30 KB) and its Lighthouse gates (LCP 2.5 s, CLS 0.1); the portal
  within its bundle budget.
- **FR-031**: Replaced code MUST be deleted in the same change (plan §2.2).

### Key Entities

- **Benefits list result**: the businesses in range for a distance and category, with the total in
  range (new: the count shown on the slider line).
- **Hours summary**: a business's weekly hours grouped by matching days, plus the next opening or
  closing time in the house's time zone.
- **Arrival summary**: the three «Llegada» rows and their one-line summaries, built from the
  guide's existing check-in, Wi-Fi and address data. No new data is stored.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Changing distance or category on «Beneficios» never reloads the page, never moves the
  scroll position, and always shows the chosen value and the count, at 390 and 1440 px.
- **SC-002**: At 1440 px, «Beneficios» shows at least twice as many businesses in the first screen
  as today, and nothing is covered by a floating bar.
- **SC-003**: No Spanish guide, portal or public page shows «Benefits» outside V2b-2's exception,
  «host» or «email».
- **SC-004**: On the landing at 390 px, all three plans are readable with no sideways scroll.
- **SC-005**: Automated accessibility checks find no violation on changed guide and public pages
  at 390 and 1280 px, and the guide's size and Lighthouse gates pass.
- **SC-006**: At 390 × 844 px with a cover, the first screen holds the three «Llegada» rows and the
  top of the code block.
- **SC-007**: An automated check finds no value or summary on the guide home or in its sheets that
  is cut, hyphenated or broken mid-word, at 390 and 1440 px.
- **SC-008**: After the deploy, a browser that visited the guide before shows the Selva icon in its
  tab without clearing its cache.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **Information disclosure**: the in-page list update fetches «Beneficios» for the guest's own house
  link; it must not return another house's businesses, codes or the guest's code to a page without
  the stay.
- **Tampering**: the slider and chips send `r` and `c`; out-of-range values must fall back as today.
- **Information disclosure**: the business map and address come from public business data; the
  house's own address stays governed by the host's settings.
- **Information disclosure**: the «Llegada» sheets and page show what the home shows today. A
  summary could leak a code or the Wi-Fi password if built carelessly.
- **Third parties**: the logo buttons and the map frame reach Google, Waze and Uber.

### Controls Applied

- The in-page update calls the same guide route with the same session and link checks as a full
  load; only the list part is returned. Codes stay where they are today (the code card), never in
  the list update.
- `r` and `c` keep the existing schema and fallback (an unknown `r` is 10).
- The business map uses the existing Maps Embed exception (ADR-0011) on business pages only, as
  today.
- The «Llegada» page has the same link, session and reveal checks as the home. Codes stay masked
  without a stay, and reveals are recorded as today. Summaries are built only from times, method
  names, the network name and the zone or address.
- The map frame is added only when «Cómo llegar» opens. The logo files are hosted by Guidesk (no
  request to a brand's servers), and the links keep `rel="noopener noreferrer"`.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: A request for the list part with another house's link or an expired stay returns
  what a full page load returns for that link, nothing more.
- **AC-SEC-002**: `r=999` or `c=<script>` fall back to the defaults and are never echoed unescaped.
- **AC-SEC-003**: On a property link with the Wi-Fi password hidden, neither the home HTML, a
  summary, nor the «Llegada» page contains the password.
- **AC-SEC-004**: The home makes no request to Google until «Cómo llegar» opens.

### Official Channels and Optional Guide

No platform integration changes. The guide stays optional; nothing about access to the house
depends on «Beneficios», the slider or the desktop layout.

## Assumptions

- The guide keeps rendering on the server; the in-page update asks the same route for the list part
  and swaps it, so no client-side rendering library is added.
- The count line counts the businesses in range for the chosen category (all categories under
  «Todas»), not just the ones shown on the first page.
- The business street map is the same Maps Embed the house's «Cómo llegar» uses.
- No new dependency and no migration; the count may need a new field in the guest Benefits
  response.
- V2b-1 and V2b-2 are option A, and V2b-3 is option B, all founder-confirmed on 2026-12-15. The
  three logos wait for their files, which gate the merge.
- The code block and the sheet move into the shared guest UI package, so the guide and the host's
  preview draw them the same way.
- The «Llegada» page is a new guide route under the house link, for no-JavaScript use and offline
  reading.
- The logo files come from the founder (V2b-3); the implementer downloads none.
- The coordinator checks staging at 390 and 1440 px after the merge.
