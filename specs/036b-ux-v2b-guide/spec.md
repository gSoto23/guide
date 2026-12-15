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
extras, the skip link, the language button, scroll padding)."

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
  show the floating bottom tab bar.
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
  the sentence whole, with the explanation after the paragraph (G-07).
- **FR-017**: A business page MUST show its written address (address line, district, canton,
  province), a street map when it has a pin, and its hours summarized by matching days, with when
  it next opens or closes (G-10).
- **FR-018**: The emergency button MUST show a visible «SOS» label (G-12).
- **FR-019**: The Spanish guide and portal MUST say «Beneficios» for the program and «anfitrión»
  for the host; «Guidesk Benefits» appears only where V2b-2 allows (G-13, decision 6).
- **FR-020**: «Canjear puntos» MUST be hidden without a stay (G-14).
- **FR-021**: A «Recomendaciones locales» block MUST end with a «Ver comercios con descuento ›» row
  to «Beneficios» when the house has «Beneficios» (G-17).
- **FR-022**: The business sign-in MUST show text written for businesses and the «no access» line
  from V2b-1 (P-03).
- **FR-023**: The host sign-in MUST keep «Enviarme un código» enabled and show an inline error for
  an invalid address, say «correo», and have the document title «Entrar · Guidesk»; every Spanish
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
  44×44 px (G-11).
- **FR-028**: An extra card MUST open from a tap anywhere on it, with one link per card (G-15).
- **FR-029**: The skip link MUST read «Saltar al contenido»; the language button MUST expose its
  expanded state; the page MUST set a scroll padding equal to the sticky bar (G-16).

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

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **Information disclosure**: the in-page list update fetches «Beneficios» for the guest's own house
  link; it must not return another house's businesses, codes or the guest's code to a page without
  the stay.
- **Tampering**: the slider and chips send `r` and `c`; out-of-range values must fall back as today.
- **Information disclosure**: the business map and address come from public business data; the
  house's own address stays governed by the host's settings.

### Controls Applied

- The in-page update calls the same guide route with the same session and link checks as a full
  load; only the list part is returned. Codes stay where they are today (the code card), never in
  the list update.
- `r` and `c` keep the existing schema and fallback (an unknown `r` is 10).
- The business map uses the existing Maps Embed exception (ADR-0011) on business pages only, as
  today.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: A request for the list part with another house's link or an expired stay returns
  what a full page load returns for that link, nothing more.
- **AC-SEC-002**: `r=999` or `c=<script>` fall back to the defaults and are never echoed unescaped.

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
- V2b-1 and V2b-2 are option A, both founder-confirmed on 2026-12-15.
- The coordinator checks staging at 390 and 1440 px after the merge.
