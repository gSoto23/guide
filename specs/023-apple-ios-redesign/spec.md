# Feature Specification: Apple and iOS Style Redesign

**Feature Branch**: `023-apple-ios-redesign`

**Created**: 2026-12-07

**Status**: Draft

**Input**: Founder and partner feedback of 2026-12-07: the design does not look modern enough. The
founder approved the proposal canvas "Guidesk rediseño estilo Apple"
(https://claude.ai/artifact/5HY98BBDh8Z7cMWWptkpMz) and asked to implement it. The feedback asks for
an apple.com-style public home (one idea per screen, huge short headlines, the product as the
image, generous white space, alternating white and light gray sections, color only for actions,
two actions, subtle motion, a compare-style plans table, a glass top bar with the language picker
in the footer), an iOS-style guest guide and host app (system font, grouped lists, a bottom tab
bar, a large title, bottom sheets, an iMessage-style assistant, uniform line icons, automatic dark
mode, a lighter host sidebar, skeletons instead of "Cargando…"), and Apple rules (44 × 44 touch
targets, one font family, 12 px card radius, pill buttons, almost no shadows, minimal text). The
staging review of the guide "Rainforest Beehive House" adds: the language button showed the other
language's code, the photo did not load, the guide looked empty, and asks for a full-bleed photo
with the house name, a check-in and checkout block, round quick actions, grouped sections, an
address with a choice of map apps, a quieter emergency entry, detail pages with a back arrow, and a
near full-screen chat sheet with a one-line input and suggestion chips.

**Sources**: Proposal canvas (above) · [Design system](../../docs/ux/design-system.md) ·
[Brand guide](../../docs/brand/README.md) · Spec 004 (guest guide), 005 (chat), 014 (public home),
015 (shell, icons), 017 (desktop layer)

## Clarifications

### Session 2026-12-07

Answered with the recommended option under the founder's standing instruction to run all phases;
the founder can change any of them.

- Q: Apple gray (#F5F5F7, #F2F2F7) or the brand's piedra for light gray backgrounds? → A: The
  brand's piedra (#F5F4F2) and white, which the founder chose on 2026-11-24. The structure is Apple's
  (alternating sections, white cells on a gray group background); the warmth stays Guidesk's.
- Q: Inter or SF Pro? → A: The system font stack led by `-apple-system` (SF Pro on Apple devices),
  then Inter if the device has it, then the platform's system font. No downloaded fonts (CSP,
  performance budgets, no third-party assets).
- Q: The host greeting with a small photo on the guide home? → A: Out of scope: the guide has no
  host name, photo, or welcome message today (a host profile is a later feature). The home keeps a
  short welcome line in the new style.
- Q: A small map on the address? → A: No map image (it needs a third-party map service). The address
  opens a sheet to choose Apple Maps, Google Maps, or Waze.
- Q: Where does Emergency go once the red-bordered pill leaves the header? → A: A discreet red phone
  icon in the header of every guide page (spec 004 keeps emergency reachable from every page) and a
  red "Emergency" row at the end of the home list.
- Q: Which tabs does the guest tab bar show? → A: Home, Extras (when the property has visible
  extras), Nearby (Explore, when visible), and Ask (the chat, shown once the page script runs). On
  wide screens the same items sit in a floating glass bar.
- Q: Detail pages with icon cards (distance, road, parking, accessibility)? → A: Item content stays
  what the host wrote; every item becomes a card in the grouped style. Structured fact cards need
  structured content and wait for phase 4 (R7, R10).
- Q: What goes inside the phone frames on the public home? → A: Real screenshots of the redesigned
  guide (the fixture guide), stored as WebP images with the portal. The hero keeps its text as the
  largest element on first paint (Lighthouse LCP budget), with the phone below it.
- Q: How does the assistant section "type" its sample chat without new client JavaScript? → A: With
  CSS scroll-driven animation: messages appear one after another as the section scrolls into view.
  Browsers without support and people who prefer reduced motion see the whole conversation.
- Q: Where does "See an example guide" point? → A: A new stage setting `GUIDESK_DEMO_GUIDE_URL`
  (the demo workspace's published guide). Without it the link is hidden.
- Q: Chat intro: emergency and privacy behind an ⓘ button? → A: Yes (founder request). Emergency
  replies still show the call card, and the page header keeps the emergency icon.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A guest guide that feels like an iPhone app (Priority: P1)

A guest opens the guide link on a phone. The house photo fills the top with the house name in large
white letters, check-in and checkout sit in one block, round quick actions (Wi-Fi, arrival,
directions, checkout) are one tap away, and every section is a row in rounded groups like iPhone
Settings. A tab bar at the bottom reaches Home, Extras, Nearby, and Ask. Wi-Fi opens a bottom sheet
with a big "Copy password" button. The language button names the current language. Dark mode
follows the phone.

**Why this priority**: The guide is what guests and hosts see first; the staging review found it
confusing and plain.

**Independent Test**: Open the fixture guide at 390 px in light and dark mode: the hero, the
check-in block, quick actions, grouped rows, address sheet, emergency row, and tab bar show; Wi-Fi
opens a sheet that closes by tapping outside, the close button, Escape, or a swipe down; the
language button reads "Español" on the Spanish guide and opens a menu with English.

**Acceptance Scenarios**:

1. **Given** a guide with a cover, **When** the home opens, **Then** the cover spans the width with
   a dark gradient and the property name over it, and the header shows the name only after the
   title scrolls away.
2. **Given** a guide without a cover, **When** the home opens, **Then** the name shows as a large
   title on the page background.
3. **Given** a Spanish guide with English available, **When** the guest taps the language button,
   **Then** a menu lists Español (current, checked) and English (a link to the same page in
   English).
4. **Given** the page script did not run, **When** the guest taps Wi-Fi, **Then** the Wi-Fi section
   page opens (links work without scripts).
5. **Given** any guide page, **When** the guest looks at the header, **Then** an emergency control
   is there, and the home list ends with a red Emergency row.

---

### User Story 2 - An assistant that feels like Messages (Priority: P1)

The guest taps Ask. A sheet rises almost to the top: the assistant's name, a one-line welcome
("I answer with your host's information"), an ⓘ button for emergency and privacy details, gray
bubbles for the assistant and terracota bubbles for the guest, suggestion chips in one scrolling
row above a one-line input that grows as they type, and a send arrow inside the field.

**Why this priority**: The chat is the product's main promise; the old panel looked like a form.

**Independent Test**: Open the chat on the fixture guide: welcome line, ⓘ details hidden until
tapped, chips scroll sideways, the input starts at one line and grows to five, no character counter
until 1,800 characters, Enter sends, the send button sits inside the field, and focus shows a
terracota edge, not the browser's blue outline.

**Acceptance Scenarios**:

1. **Given** the chat opens, **When** it loads, **Then** emergency, platform, and privacy texts are
   behind the ⓘ button, which reports its expanded state.
2. **Given** an emergency reply, **When** it arrives, **Then** the call card shows inside the
   conversation as before.
3. **Given** a reply is pending, **When** the guest waits, **Then** a three-dot bubble shows and
   screen readers hear "typing".

---

### User Story 3 - A public home in the apple.com style (Priority: P1)

A host lands on the home page: a glass top bar 48 px tall; a centered hero "Your home answers on its
own." with a short gray paragraph, a "Start free" pill and a "See an example guide ›" link; a real
guide screenshot in an iPhone frame; five full-width sections, one per feature, alternating white
and piedra, with a black section for the assistant whose sample chat appears as it scrolls into
view; three steps; plans as a compare table with big names on top and thin row separators; a final
call to action; and a footer with the language picker. Terracota appears only on buttons and links.

**Why this priority**: Partners judged the product by this page.

**Independent Test**: Open `/es` and `/en` at 1440 px and 390 px: the order and texts above, no
card borders, no colored icon circles, no numbered red circles; Lighthouse LCP stays within budget.

**Acceptance Scenarios**:

1. **Given** `GUIDESK_DEMO_GUIDE_URL` is set, **When** the home renders, **Then** "See an example
   guide ›" links to it; **Given** it is unset, **Then** the link is absent.
2. **Given** reduced motion or no scroll-driven animation support, **When** the page loads, **Then**
   every section and chat message is visible without motion.

---

### User Story 4 - A lighter host app (Priority: P2)

A host signed in sees a white sidebar with a soft gray current item (no pink fill, no red bar),
larger page titles, pill buttons, cards without borders, a glass bottom bar on phones, and an
animated gray skeleton wherever a page used to say "Cargando…".

**Why this priority**: The host app follows the same language, but the guest and public surfaces
matter more for the pilot.

**Independent Test**: Sign in at 1280 px and 390 px: the sidebar and bottom bar look as described,
and opening Properties shows a skeleton before the list.

**Acceptance Scenarios**:

1. **Given** a page that loads data, **When** it waits, **Then** a skeleton with a hidden
   "Cargando…" status text shows, and motion stops under reduced motion.

### Edge Cases

- Long property names wrap in the hero and the large title; the compact header name ends with an
  ellipsis (the full name stays in the page title).
- A guide with only one language shows no language button.
- A guide with no sections that map to quick actions shows no quick action row.
- Browsers without `backdrop-filter` get a solid header and tab bar.
- Browsers without `<dialog>` keep the links to section pages (sheets are an enhancement).
- 200% zoom and 320 px: no horizontal scrolling; tab labels stay whole.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Guide and portal use one font family (the system stack above) with a type scale of
  34 px large titles, 20 px section headers, 17 px body, and 13 px captions on phones.
- **FR-002**: The guide home shows: hero (cover with gradient and name, or a large title), a short
  welcome line, the stay card when a stay session exists, one check-in and checkout block, up to four
  round quick actions, grouped section rows with line icons in the accent color and chevrons, an
  Extras and Explore group when visible, the address group with map app choices, a red Emergency
  row, and a one-line footer with privacy and the Guidesk credit.
- **FR-003**: The guide header is translucent with blur, shows a back link on inner pages, the
  property name once the large title scrolls out, the language button (current language name), and
  an emergency icon.
- **FR-004**: The language button opens a menu (HTML popover) listing every guide language with the
  current one marked; choosing another keeps the current page and sets the language cookie.
- **FR-005**: A bottom tab bar on phones (Home, Extras and Nearby when visible, Ask) and a floating
  glass bar from 48rem replace the floating Ask button.
- **FR-006**: Wi-Fi and directions open bottom sheets when the page script runs (tap outside, close
  button, Escape, or swipe down closes them); without the script their links open the section page
  or the address group.
- **FR-007**: The Wi-Fi sheet and section show a full-width "Copy password" button when the host made
  the password public.
- **FR-008**: Section pages show a large title, the host's items as cards, and the back link.
- **FR-009**: The chat is a near full-screen sheet on phones and a centered panel on wide screens,
  with the header, ⓘ details, bubbles, typing dots, chip row, auto-growing input, inner send button,
  and counter rules of User Story 2.
- **FR-010**: The guide follows the system's dark mode with contrast pairs that meet WCAG 2.2 AA.
- **FR-011**: The public home follows User Story 3 with the existing catalog texts rewritten short,
  in Spanish and English.
- **FR-012**: The portal shell, page titles, buttons, cards, and loading states follow User Story 4.
- **FR-013**: Touch targets are at least 44 × 44 px; cards use a 12 px radius; buttons are pills.

### Non-Functional Requirements

- **NFR-001**: No inline styles or scripts (CSP), no third-party fonts, scripts, or images.
- **NFR-002**: Guide budgets stay: page script ≤ 15 KB gzip, page total ≤ 150 KB, chat ≤ 30 KB.
- **NFR-003**: Portal routes stay within 175 KB; the home's LCP stays text and within 2.5 s.
- **NFR-004**: WCAG 2.2 AA in light and dark; motion respects `prefers-reduced-motion`.

## Success Criteria *(mandatory)*

- **SC-001**: The guide home, a section page, the Wi-Fi sheet, and the chat at 390 px light and dark
  match the approved canvas in layout and hierarchy.
- **SC-002**: The public home at 1440 px and 390 px matches the canvas order and style.
- **SC-003**: Typecheck, lint, unit tests, guide size check, portal bundle check, and the affected
  e2e and axe specs pass.

## Out of Scope

- Host profile on the guide (name, photo, welcome message).
- Map images, structured arrival facts, and road photos as their own fields.
- The staging photo upload bug (BUG-04) and the thin staging content (ENH-10, BUG-07).
- Emails and the QR poster.
