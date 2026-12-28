# Design System Foundations

> **Status:** v1.0, brand decided · **Owner:** Founder · **Last updated:** 2026-12-15 ·
> **Related:** [Brand guide](../brand/README.md) · [UX index](README.md) · [Principles and IA](principles-and-ia.md) · [Screens](screens.md) · [Wireframes](wireframes.html) · [Performance](../architecture/performance.md) · [ADR-0004 stack](../architecture/adr/0004-typescript-monorepo-stack.md)

> **Removed on 2026-12-08 ([spec 025](../../specs/025-simplification/spec.md)):** the copilot for the
> platforms' chats, the conversation inbox and host replies, autonomy per topic, quiet hours,
> Explore (Viator, Civitatis), online payments and payouts, the PMS integrations (Beds24, Hostex),
> property duplicate and «Contenido compartido». The sections that describe them are kept as
> history; the commission-network design is in the
> [implementation plan](../../docs/plans/commission-network-implementation.md).

The visual identity was decided on 2026-11-17: direction "Bienvenida" (terracota, sol, arena,
carbón; on 2026-11-24 the light backgrounds moved from cal and arena to blanco and piedra),
described in the [brand guide](../brand/README.md). On 2026-12-14 the founder chose palette D
«Selva» for the apps (V1-03): the iOS grouped gray page with white cards, near-black text, and a
forest green for every action. That day it replaced option 3 (the iOS neutrals with terracota
buttons) and then B «Grafito» (near-black buttons). On 2026-12-15 the logo, the app icons and the
illustrations moved to the same green and white, and terracota and sol were retired (V1-08). This
document turns it into
tokens, type, spacing, components, and rules that make the product accessible, bilingual, and
fast. The portal uses Tailwind CSS and shadcn/ui (ADR-0004), so the tokens are CSS custom
properties that map onto Tailwind's theme. The values live in `apps/portal/app/globals.css`;
[`docs/brand/build/tokens.py`](../brand/build/tokens.py) holds the same values and recomputes
every contrast pair below.

## 1. Scope

| Fixed by recorded decisions | Still open |
|---|---|
| System font stack, no web fonts in the guide ([performance §2](../architecture/performance.md#2-guest-guide-delivery)) | Trademark search and domain for the name (OQ-11) |
| WCAG 2.2 AA contrast and target sizes (NFR-07) | Exact microcopy (legal review, OQ-35, may change disclosure wording) |
| Spanish and English with equal quality (NFR-06) | Host branding on Pro and Business guides (how far a host can recolor the guide) |
| ≤ 100 KB initial JavaScript per guide route; chat loads on tap | |
| Disclosure on every offer (PC-07); visible lock on restricted fields (SEC-01 to SEC-04) | |
| Brand palette, logo, app icon, radius, and elevation ([brand guide](../brand/README.md), 2026-11-17) | |

## 2. Color

Semantic tokens only: components never use raw hex values. Contrast ratios were computed with
the WCAG 2.x relative-luminance formula by `docs/brand/build/tokens.py`, which fails if any pair
drops below its minimum. Text needs 4.5:1; borders of controls, focus rings, and meaningful
icons need 3:1.

### 2.1 Light theme

Palette D «Selva» since 2026-12-14 (V1-03). The portal's token names, with the guide's names
(`packages/guest-ui/styles/guide.css`) where they differ.

| Token (portal · guide) | Value | Use | Contrast | Passes |
|---|---|---|---|---|
| `--color-bg` · `--bg` | `#F2F2F7` (gris; piedra `#F5F4F2` until 2026-12-14) | Page background; gray boxes inside white cards | — | — |
| `--color-surface` · `--cell` | `#FFFFFF` (blanco) | Cards, cells, sheets, inputs, menus | — | — |
| `--color-fill` · `--fill` | `#E9E9EE` | Unselected chips, segmented tracks, secondary buttons, placeholders, hovers | Never under muted text (4.32:1) | — |
| `--color-bar` · `--glass` | `rgb(249 249 249 / 0.96)` | Phone header and tab bar (with blur) | Muted labels 4.55:1 even over black | AA |
| `--color-text` · `--label` | `#1C1C1E` (grafito) | Body text | 15.25:1 on bg · 17.01:1 on surface · 14.06:1 on fill | AA, AAA |
| `--color-text-muted` · `--label-2` | `#6C6C70` | Secondary text, captions, inactive tabs | 4.69:1 on bg · 5.23:1 on surface | AA |
| — · `--label-3` | `#8E8E93` | Row chevrons, the sheet grabber (decorative) | 3.26:1 on surface | AA non-text |
| `--color-primary` · `--primary` | `#0B7A62` (selva) | The one filled button per screen, the selected chip and segment, the active tab, the code card | 4.74:1 on bg · 4.60:1 as the tab label over black content | AA |
| `--color-on-primary` · `--on-primary` | `#FFFFFF` | Text on primary | 5.28:1 on primary | AA |
| `--color-primary-strong` | `#095F4C` | Hover and pressed of the filled button | 7.63:1 with on-primary | AA, AAA |
| `--color-primary-tint` · `--tint-soft` | `#E3F3EE` (selva suave) | Selected states: the current navigation entry, a checked choice, a pressed tool; the guide's tinted button (G5 «Mostrar mi código») and the calendar's stay bars | 14.84:1 with text · 5.41:1 with tint · muted only 4.56:1, so never used | AA |
| `--color-tile` · `--tile` | `#EEEEF1` | Icon tiles (business categories, section icons, setup steps), avatars, photo placeholders, the provider's booking chip: neutral, so they never read as the success pill (V1-06) | 5.36:1 with tint | AA |
| `--color-tint` · `--tint` | `#0B6E58` (selva oscuro) | Green text: offers, today in the calendar, the current entry, icons on their tiles | 6.20:1 on surface · 5.56:1 on bg · 5.41:1 on primary-tint · 5.36:1 on tile | AA |
| `--color-link` · `--link` | `#0B6E58` | Links, always underlined in running text; «Ver todas» | 5.56:1 on bg · 6.20:1 on surface · 5.13:1 on fill · ≥ 5.28:1 on every banner background | AA |
| `--color-border-strong` · `--field-line` | `#7C7C80` | Input and control borders | 3.73:1 on bg · 4.16:1 on surface · 3.44:1 on fill | AA non-text |
| `--color-border` · `--separator` | `#E5E5EA` | Decorative dividers only | — | Not for controls |
| `--color-focus` · `--focus` | `#1E5BD6` | Focus ring, 2 px with 2 px offset | 5.34:1 on bg · 5.96:1 on surface | AA non-text |
| `--color-danger` · `--danger` | `#C3151B` | Errors, destructive actions, the danger pill | 5.47:1 on bg · 6.10:1 on surface · 5.19:1 on danger-bg | AA |
| `--color-on-danger` | `#FFFFFF` | Text on destructive buttons | 6.10:1 on danger | AA |
| `--color-danger-bg` | `#FDE8E8` | Error banners, the danger pill, emergency card | — | — |
| `--color-warning` · `--waiting` | `#8A5200` | Warning text, the waiting pill | 5.77:1 on warning-bg | AA |
| `--color-warning-bg` · `--waiting-tint`, `--notice` | `#FFF2D9` | Warning banners, the waiting pill, the guide's notices | — | — |
| `--color-success` · `--success` | `#1E7B3A` | Success text, the success pill | 4.69:1 on success-bg · 5.32:1 on surface | AA |
| `--color-success-bg` · `--success-tint` | `#E4F5E9` | Success banners, "Paid" | — | — |
| `--color-info` | `#0B5CC7` | Info text, the info pill | 5.38:1 on info-bg · 6.23:1 on surface | AA |
| `--color-info-bg` | `#E6EFFD` | Info banners | — | — |
| `--color-disclosure` · `--neutral` | `#55555A` | The neutral pill | 6.40:1 on disclosure-bg | AA |
| `--color-disclosure-bg` · `--neutral-tint` | `#EEEEF1` | The neutral pill | — | — |

### 2.2 Light theme only

The apps have no dark mode (founder decision 2026-12-07, feature 024). The portal, the public
pages, the guest guide, and the chat show the light theme whatever the device's appearance
setting, and declare `color-scheme: only light` (CSS and the `color-scheme` meta) so native
controls and forced dark themes stay light. The theme color is the page gris (`#F2F2F7`) in the
portal, the business app and the guide. The brand kit keeps its dark colors and the light-wordmark logo for dark
backgrounds made by hand (decks, social images); see docs/brand/README.md.

### 2.3 Color rules

- **Never color alone.** Every status pairs color with text and, where useful, an icon: "Locked",
  "Paid", "Emergency" (WCAG 1.4.1).
- **Illustration colors stay in illustrations.** The `--il-*` tokens (selva `#0B7A62`, its tint
  `#CDE9DE`, menta `#9AD5BF`, the ground `#E5E5EA`, the line `#8E8E93`, white) paint only the
  decorative illustrations and the small brand mark (brand guide §6); they never carry text,
  meaning, or focus.
- **One filled button per screen.** Selva marks the main action; everything else is a fill or a
  link. Green text uses selva oscuro (`--color-tint`), never the fill green.
- **Green actions are not the success pill.** The success tone (`#1E7B3A` on `#E4F5E9`) is another
  green and always a soft pill, never a filled button; check screens that put the two side by side.
- **Muted text never sits on the fill** (4.32:1) **or the soft green** (4.56:1, too close to the
  floor). Chips and segments use grafito text; a gray box
  inside a white card, the guide's map box, the guide chat's assistant bubble, and the hover or pressed state of a row
  with a gray detail use the page gris, where muted text keeps 4.69:1; inside a selected item the
  detail turns grafito.
- **Danger is not the primary.** Danger is the iOS red and the primary is selva, so a
  destructive button never looks like the primary one. Both always have a text label.
- **Text on a filled color uses its `on-` token:** `--color-on-primary` on primary,
  `--color-on-danger` on danger. Never hard-code white: the token is the checked pair.
- **Links are underlined.** `--color-link` differs from body text by less than 3:1, so the
  underline is what marks a link (WCAG 1.4.1). Never remove it from links in running text.
- **Disclosure is neutral.** Disclosures use the neutral disclosure tokens, not warning colors.
  They inform; they do not alarm.
- **Emergency is the only red surface in the guide.** Errors use red text and a red border, so
  the emergency card stays distinct.
- **Focus rings are blue on purpose,** to stand out from green buttons and links, and sit on the page
  background thanks to the 2 px offset, so they keep 3:1 contrast around any button.

### 2.4 Token audit of the portal (2026-11-17)

Hard-coded values found in `apps/portal/app/globals.css` while applying the tokens:

| Rule | Was | Now | Status |
|---|---|---|---|
| `.button-danger` | `color: #ffffff` (about 2:1 on the dark-mode danger fill) | `var(--color-on-danger)` | Fixed 2026-11-17 |
| No `a` rule | Browser default blue and purple links | `a { color: var(--color-link) }`, visited included | Fixed 2026-11-17 |
| `.switcher-menu` | `box-shadow: 0 8px 24px rgb(0 0 0 / 0.15)` | Should use `var(--shadow-sheet)` | Open (cosmetic) |
| `.switcher-option` | `border-radius: 8px` | Should use `var(--radius-sm)` | Open (same value) |

## 3. Typography

**Font stacks** (no downloads, per the performance budget):

```css
--font-sans: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif;
--font-mono: ui-monospace, "SF Mono", Menlo, Consolas, "Roboto Mono", "Liberation Mono", monospace;
```

**Scale** (rem-based, so it follows the user's font-size setting):

| Token | Size | Line height | Use |
|---|---|---|---|
| `--text-xs` | 0.8125rem (13 px) | 1.4 | Timestamps and legal footers only |
| `--text-sm` | 0.875rem (14 px) | 1.45 | Captions, chips, disclosures |
| `--text-md` | 1rem (16 px) | 1.5 | Body text, inputs (16 px stops iOS from zooming on focus) |
| `--text-lg` | 1.125rem (18 px) | 1.45 | Lead text, chat messages on the guide |
| `--text-xl` | 1.25rem (20 px) | 1.35 | Section titles on phones |
| `--text-2xl` | 1.5rem (24 px) | 1.3 | Page titles |
| `--text-3xl` | 1.875rem (30 px) | 1.25 | Guide home title on larger screens |
| `--text-code` | 2.5rem (40 px), mono, letter-spacing 0.2em | 1.2 | Revealed access codes |

**Weights:** 400 (body), 600 (labels, titles), 700 (codes and key numbers). **Line length:** at
most about 70 characters (guide content column max 40rem).

**Brand faces outside the product:** the wordmark is outlined in the logo files (no font needed),
and marketing headlines may use Fraunces SemiBold (SIL Open Font License 1.1). Neither is ever
loaded by the portal or the guest guide ([brand guide §4](../brand/README.md#4-typography)).

## 4. Spacing, layout, and shape

| Token | Value | Use |
|---|---|---|
| `--space-1` | 4 px | Icon gaps |
| `--space-2` | 8 px | Minimum gap between tap targets |
| `--space-3` | 12 px | Inside chips, compact lists |
| `--space-4` | 16 px | Page gutter on phones, card padding |
| `--space-5` | 24 px | Between groups |
| `--space-6` | 32 px | Between sections |
| `--space-7` | 48 px | Page top and bottom on large screens |

- **Breakpoints:** compact `< 600 px` (single column, bottom bar), medium `600–1023 px` (wider
  cards, still a bottom bar), expanded `≥ 1024 px` (portal sidebar, two-column layouts; §4.1).
- **Portal shell (feature 015):** under 1024 px, a top bar (logo, workspace switcher) and a bottom
  bar with Inbox, Requests, Properties, and More (Analytics, Shared content, Team, Settings); four
  columns keep every Spanish label whole at 320 px. From 1024 px, a 16.5rem sidebar with every
  destination. Main pages start with the page header (title, help line, primary action); lists and
  dashboards use up to 75rem, other pages 52rem, forms 40rem.
- **No cut text (feature 015):** labels never hyphenate or end in an ellipsis; they wrap between
  words. User-entered names and links wrap anywhere only when one word cannot fit. *Exception
  (founder decision 2026-11-23):* names in compact chrome (the workspace switcher, its menu, and
  the account link in the sidebar) stay on one line and end in an ellipsis (`.truncate-name`); the
  full name stays in the tooltip and the accessible name, and Settings shows it whole.
- **Content width:** guide content max 40rem, centered; portal content max 75rem.
- **Reflow:** every screen works at 320 CSS px wide and at 200% zoom, with no horizontal
  scrolling (WCAG 1.4.10).
- **Tap targets:** at least 44 × 44 CSS px, above WCAG 2.2's 24 px minimum, because guests use
  the guide one-handed at the door.
- **Shape:** `--radius-sm` 8 px (inputs, chips), `--radius-md` 12 px (cards, buttons),
  `--radius-lg` 16 px (sheets, dialogs), `--radius-full` (pills, avatars). The soft corners echo
  the logo's bubble.
- **Elevation:** flat. A 1 px border separates surfaces; only sheets and dialogs get
  `--shadow-sheet` (warm and light).
- **Safe areas:** fixed bars respect device safe areas (notches, home indicator).

### 4.1 The desktop layer (feature 017)

The phone design is the base; from 600 px and 1024 px the same components change shape so that a
desktop reads as a desktop product, not a stretched phone ([UI/UX audit](ui-ux-audit-2026-11.md),
[spec 017](../../specs/017-desktop-design-polish/spec.md)).

| Width | What changes |
|---|---|
| Under 600 px | Nothing: buttons span the column, fields stack, one column. |
| From 600 px | Buttons size to their label (the auth panel keeps full width); filters and tabs share one toolbar row; short fields share a row (city, state, postal code). |
| From 1024 px | Cards get a 1 px border and 24 px padding; requests, option cards, extras, and guide sections use two columns; settings three; the property page and Share use a main column and a 22rem side column; page titles grow to 28 px. |
| Guest guide from 768 px | The column becomes a card on the gris page backdrop; from 1024 px the home tiles use three columns with the icon above the title. |

**Page templates.** *List* (inbox, requests, properties, extras): page header, one toolbar row, then
rows or a grid. *Detail* (property, Share): header with actions, main column, side column. *Form*
(onboarding, new property, settings forms): 40rem column, actions at the end. *Hub* (settings, add
property): a grid of option cards with an icon in a tinted circle, a title, a one-line description,
and a chevron.

**Components added or reshaped:** segmented control for tabs (a fill track, the current item filled selva with white text,
V1-03); filter toolbar (`.toolbar-field` keeps each label visible);
status pills by meaning in the four tones of the UI plan §5.3 (waiting = warning, done = success,
closed = neutral, blocked or wrong = danger; V1-02, 2026-12-14), and a plain outline badge is a
label, never a status; option cards with
a chosen state (`:has(input:checked)`: selva edge and the soft green) and the brand `accent-color`; quiet
buttons for secondary actions next to one primary action; a quiet danger button for delete inside
lists; a chevron back link above sub-page titles; a CSS-only loading placeholder for empty pages and
a shell that renders before the account loads.

## 5. Core components

| Component | Purpose | Variants and states | Accessibility notes |
|---|---|---|---|
| **Top app bar** | Context and global actions | Guest: property name, language, Emergency. Host: workspace name and role, alerts. | Landmark `header`; Emergency is a labeled button, not an icon alone. |
| **Bottom navigation** | Primary destinations on phones | Guest: 3–4 items. Host: 5 items (3 for agents). Badge on Inbox. | `nav` landmark, current item marked with `aria-current`; never hides focused content (WCAG 2.4.11). |
| **Workspace switcher** | Change workspace in two taps | Trigger (name, role), sheet (list, role badges, create) | Announces the switch result; the current workspace is checked. |
| **Guide tile** | Entry to a section from the home screen | Default, with a lock badge, with "New" | Whole tile is one link; minimum 44 px tall. |
| **Stay card** | Dates and times for the guest's stay | Before arrival, during the stay, last day | Times include the property time zone label when it differs from the device. |
| **Locked field** | A restricted value in the guide | Locked (property link), Not yet (before window), Verify, Ready to show, Shown, Offline, Error | The reason is text, not only a lock icon. "Show code" is a button; the value is never in the page until tapped. |
| **Code input** | Verification code, email sign-in code | Default, error, paused with countdown | One field (not split boxes), so paste and screen readers work. `autocomplete="one-time-code"` for sign-in codes. No time pressure beyond the 10-minute validity, which is stated (WCAG 2.2.1, 3.3.8). |
| **Code display** | Shows a revealed access code | Large mono digits, copy button | Read digit by digit (an accessible label with spaced digits). |
| **Chat message** | One message in the guide chat or the inbox | Guest, Assistant, Host, System (holding reply) | Speaker label is text. Streaming text is announced once complete via a polite live region. |
| **Source link** | Shows which guide section an answer used | "From: Wi-Fi" | A real link to the section. |
| **Suggested question** | Quick start in an empty chat | Chip | Buttons, not decorative text. |
| **Emergency card** | Emergency numbers and contacts | In the chat, on G-11 | Phone numbers are `tel:` links with the number spoken in full. |
| **Offer card** | An extra or an experience | Extra (host), Experience (partner), Pinned tip with benefit | The disclosure pill is inside the card, before the action button in reading order. |
| **Disclosure pill** | Commission or benefit notice | Host service fee, Guidesk commission, host and Guidesk commission, host benefit | Text at least 14 px; opens the disclosure explainer (S-05). |
| **Status tracker** | Request progress | Requested, Confirmed, Paid, Not available, Refunded | Current step in text; does not rely on a progress bar alone. |
| **Draft card** | An agent draft waiting for the host | Default, edited, sending, failed | Approve, Edit, and Reject are separate buttons with clear labels; "Why this reply" expands inline. |
| **Reason chip** | Why a conversation needs the host | Emergency, Malfunction, Complaint, Refund, Booking change, Not sure, Draft ready, Extra requested | Text label always present. |
| **Autonomy control** | Per-topic autonomy | Segmented: Draft, Auto, Full auto. Locked rows for mandatory categories. | Radio group semantics; locked rows explain why. |
| **Completeness meter** | Guide completeness score | Percent plus the top 3 missing topics | The number and the list are text; the bar is decorative. |
| **Section status badge** | Draft review | Ready, Needs review, Missing, Machine translation | Text label. |
| **Voice recorder** | Voice-note answers in the interview | Idle, recording (timer), transcribing, transcript to edit | Keyboard operable; the transcript is always editable text. |
| **Upload item** | A file in the uploads list | Uploading, scanning, extracted, rejected (reason) | Status in text; no drag-only upload (WCAG 2.5.7). |
| **Policy check badge** | Copilot and template checks | Passed, Changed (what was removed) | Expandable explanation in plain words. |
| **Buttons** | Actions | Primary, secondary, tertiary, destructive; sizes 44 px and 48 px | Verb labels ("Show code", not "OK"); loading state keeps the label ("Showing…"). |
| **Form fields** | Data entry | Text, select, radio cards (onboarding), toggle, masked (locked fields) | Visible labels, not placeholders; errors next to the field and in a summary. |
| **Banner** | Page-level messages | Info, warning, error, offline | `role="status"` or `role="alert"` by severity. |
| **Toast** | Short confirmations | Success, neutral | Never the only place an error appears; stays at least 5 s; does not cover the bottom bar. |
| **Bottom sheet and dialog** | Short choices, confirmations | Sheet (phones), centered dialog (desktop) | Focus moves in and returns; Esc and back close it. |
| **Empty state** | Nothing yet | With one primary action | Explains why it is empty. |
| **Skeleton** | Loading | Shaped like the final content | Reserves the final size (CLS); announced as "Loading" once. |
| **QR poster** | Printable property QR | A4 and letter, Spanish and English | States "Public guide. Codes are never shown here." |

### 5.1 Shared patterns (spec 035, UX V2a)

The UX review of 2026-12-15 found the same control drawn several ways. [Spec 035](../../specs/035-ux-v2a/spec.md)
gives each one a single pattern; a page uses the pattern, not its own copy.

| Pattern | Rule | Code |
|---|---|---|
| **Buttons** | One filled `.button-primary` per screen. A bare `button` or `.button` is secondary (white, border, green text). `.button-small` is 36 px for rows and toolbars. Page deletes use `.button-danger-quiet` (red text, no fill); the filled `.button-danger` is only the confirm dialog's confirm. `.button-tint` (soft green) is only for «Aprobar» on Extras › Pedidos, and the secondary buttons in Extras' rows are white (2026-12-16). Disabled is a flat gray. | `globals.css` |
| **Row menu «…»** | Rare or destructive row actions go in one «Más acciones» menu: a `role="menu"` with arrow keys, Home and End, Escape and outside click; it flips up near the bottom; danger items ask through the app's confirm dialog. | `components/row-menu.tsx` |
| **Segmented control** | Two to four short options on one line, 34 px, gray track, the chosen one a white pill. More or longer options become a select (phone) or radios (desktop), as in the guide preview's «Ver como». | `div.segmented` |
| **Filter bar** | Every list's filters sit in one labelled group above the list (search, selects, segmented, «Incluir demo»). On admin pages «Incluir demo» means the same everywhere: ticked, the list and every count and total include the demo; exports and payouts never do. | `components/filter-bar.tsx`, `admin/demo.tsx` |
| **Page header and back link** | One `PageHeader` (title, help line, one action, optional back link) and one `BackLink` («‹ Calendario») above sub-page titles. Property tabs keep the current tab in view and fade the cut edge. | `shell/page-header.tsx`, `shell/back-link.tsx` |
| **Stat tile** | A label, the value, its period («últimos 30 días», the month) and an optional detail line; a tile that leads somewhere is a link. On Inicio and Analítica the line gives the number its context, and it is left out when there is nothing to say (2026-12-16). Earnings show «₡2 200 acumulados · se paga al llegar a ₡5 000» with a progress bar. | `components/stat-tile.tsx`, `earnings/next-payment.tsx` |
| **Money** | Colones as «₡12 500» (`formatColones`), dollars as «USD 85» or «USD 8,23» (`formatUsd`); catalogs never write the currency themselves. | `lib/provider/format.ts` |
| **Chart** | The opens chart has a y axis with round steps, gridlines, a soft area, the highest day's number, today's part dashed («Hoy, parcial») and «Ver como tabla». It is one `role="slider"`: the mouse, a finger or the arrows pick a day, with no tab stop per day (2026-12-16). | `analytics/daily-line-chart.tsx` |
| **Tables** | From 1024 px a list is a table in a white card: 48 px rows, text left, numbers and dates right (`.num`), the row's actions at its end (`.row-actions`). A phone shows the same rows as stacked cards. | `.data-table`, `.ledger-table` |
| **Dense rows** | Preguntas and Versiones are one row per item from 1024 px (`.row-list`). Extras' requests and extras are rows inside one white card from 1024 px, their columns in line from row to row; on a phone a request is its own card, and an extra's row opens «Editar» (2026-12-16). | `.row-list`, `.request-list`, `.extra-list` |
| **List and detail** | Admin lists with a detail (Comercios, Compras) put the filters above both panes; from 1024 px the list and the detail sit side by side and both scroll on their own; a phone shows one at a time with «Volver a la lista». | `.list-detail` |

### 5.2 More shared patterns (spec 036a, UX V2b portal)

[Spec 036a](../../specs/036a-ux-v2b-portal/spec.md) adds these; they follow the same rule.

| Pattern | Rule | Code |
|---|---|---|
| **Month bar** | Chevron icon buttons (44 px, «Mes anterior» and «Mes siguiente») around a month title in a slot as wide as the year's longest title, with tabular figures, so the arrows never move. «Hoy» is a plain link in a reserved slot, shown only off the current month. On a phone the same bar stays under the header, with the filters behind one «Filtros · N» button and its sheet. | `calendar/month-bar.tsx`, `calendar/calendar-filters.tsx` |
| **Save bar** | A long form's «Guardar» sits in a bar at the bottom of the screen (above the phone's tab bar) while the form is in view; it is the form's last child, so it ends with the form, and focused fields scroll clear of it. Inside a card it is the card's bottom edge. | `components/save-bar.tsx` |
| **Form section** | A long form is split into sections: the title (20 px) and a short description beside the fields from 1024 px (`17.5rem` column), above them on a phone, with the fields in a white card. | `components/form-section.tsx` |
| **Link row** | A link that stands on its own line («Ver en Preguntas ›», «Cambiar en Ajustes ›») is a 44 px tap target. | `.link-row` |
| **Settings index** | «Ajustes» is a list of sections (Asistente, Plan, Equipo, Cuenta, Seguridad), each its own page with a back link; from 1024 px the list stays beside the open section. Each role sees only its sections. | `settings/settings-list.tsx`, `settings/settings-frame.tsx` |
| **Narrow side lists** | Label and value lists in a side column narrower than 22.5rem put the label above the value; a phone number or a code breaks only when a whole line can't hold it. | `.facts-list` (container query) |
| **Width-scoped recommendation** | When the recommended choice depends on the screen («A mano» on a phone), the mark and the filled button are scoped with `-phone` and `-wide` classes, so each width shows one filled button. | `.button-primary-phone`, `.button-primary-wide` |

### 5.3 Guest guide patterns (spec 036b, UX V2b guide)

[Spec 036b](../../specs/036b-ux-v2b-guide/spec.md) gives the guest guide these patterns; the host's
preview renders the same components (`packages/guest-ui`).

| Pattern | Rule | Code |
|---|---|---|
| **«Llegada» block** | The home's first block: a folding group with three one-line rows (Check-in, Wi-Fi, Cómo llegar), each with its summary. A row opens its part in a bottom sheet with the script, and the «Llegada» page at that part without it. Focus moves into the sheet; Esc and ✕ return it to the row. | `components/arrival.tsx`, `components/sheet.tsx` |
| **Code card** | The guest's Beneficios code sits on the home in one card: the code, «Mostrar el QR en caja» (a sheet) and the points line. A stay with no code yet says «Tu código aparecerá aquí cuando esté listo» (2026-12-27; before, «Tu código aparece durante tu estadía»). | `.code-card`, `components/benefits.tsx` |
| **Code in a sentence** | A protected value inside a host's text is an inline chip (a lock and ••••, the field's name for screen readers) with «Mostrar código» on a stay link; the note follows the paragraph once («Tu anfitrión puede ver cuándo se vio el código.»). Outside a stay the chip stays masked and the note says why. | `.locked-chip`, `p.locked-note` |
| **Map links** | Under a map, the map apps are equal secondary buttons (Google Maps, Waze, Uber when it works there), each with its logo at 24 px and its name, and named by what it does («Abrir en Waze»). The room decides the shape: logo over name on a phone, beside it from 29rem, stacked under 18rem. Marks come from their slots in `MAP_MARKS` (V2b-3 = B, ADR-0011), never recoloured and with no tile or ring added; an empty slot leaves the name alone. | `components/map-links.tsx`, `@guidesk/ui` `MapMark` |
| **Distance slider** | Beneficios filters by distance with a five-stop slider (5, 10, 25, 50 km, the country) and category chips, in the page without a reload; the line reads «Hasta 50 km · 3 comercios», an empty stop offers the next («Ver hasta 25 km»). Vertical swipes scroll the page (`touch-action: pan-y`). Without the script the stops are links. | `DistanceSlider`, `client/benefits-filters.ts` |
| **Whole text** | Guide text never breaks inside a word or ends in an ellipsis, except the bar's house or page name; long values (network names, codes) wrap at a whole line. The e2e checks it with `expectWholeWords`. | `e2e/helpers/text.ts` |
| **Desktop guide** | From 1024 px the bar is 72 px tall and carries the house's name and Inicio, Beneficios, Extras and Chat, at the same place on every page; the back link goes over the page's title (2026-12-16). The tab bar goes; lists and a business page use two columns, with the discount card in view on the right; the chat is a side panel beside a page that stays usable. | `.topnav`, `guide.css` (64rem) |
| **Images** | Photos carry their stored width and height; `srcset` offers the small and large variants with `sizes` per place (card, wide, gallery), so a desktop never draws a small variant. A gallery of two or more photos gets ‹ › buttons with a mouse. | `components/image.ts` |
| **Sub-page bar** | Under 1024 px a sub-page's bar names the page in place of the house, with a 44 × 44 px back link; nothing overlaps from 320 px, so the language button is the globe with «ES» or «EN», and under 360 px the globe alone, and a long back label ends in an ellipsis; the skip link reads «Saltar al contenido»; the page keeps a scroll padding as tall as the bar. | `frame.tsx` |

## 6. Accessibility rules (WCAG 2.2 AA)

The guest guide must meet WCAG 2.2 AA (NFR-07, constitution). The portal follows the same rules.

1. **Contrast:** text 4.5:1 (3:1 for 24 px and up, or 18.66 px bold); controls, focus rings, and
   meaningful icons 3:1 (1.4.3, 1.4.11).
2. **Keyboard:** everything works with a keyboard and a switch device; logical focus order;
   visible focus (2.1.1, 2.4.3, 2.4.7).
3. **Focus not obscured:** fixed bars and the chat composer never cover the focused element
   (2.4.11).
4. **Target size:** 44 px design minimum (2.5.8 requires 24 px).
5. **No drag-only actions:** reordering sections and uploading files have button alternatives
   (2.5.7).
6. **Accessible authentication:** passkeys, Google, and email codes with paste and autofill; no
   puzzles; the bot challenge appears only on abuse signals (3.3.8, SEC-07).
7. **Consistent help:** Emergency in the guide and Help in the portal sit in the same place on
   every screen (3.2.6).
8. **Redundant entry:** never ask the guest or the host for the same information twice in a flow
   (3.3.7).
9. **Status messages:** holding replies, "Confirming your payment…", and saved confirmations use
   live regions; streaming chat is announced on completion (4.1.3).
10. **Language of parts:** each block carries its language (`lang="es"` or `lang="en"`), including
    untranslated host content (3.1.2).
11. **Timing:** no content disappears on a timer; the sign-in code validity is stated; the
    verification pause shows a countdown (2.2.1).
12. **Motion:** transitions ≤ 200 ms and turned off under `prefers-reduced-motion` (2.3.3 is AAA,
    adopted as good practice).
13. **Media:** videos have captions or a text equivalent; photos of access points have
    descriptive alternative text written by the host, with a prompt in the editor (1.1.1, 1.2.2).
14. **Errors:** described in text, next to the field, with a fix (3.3.1, 3.3.3).
15. **Zoom and reflow:** 200% text zoom and 320 px reflow without loss (1.4.4, 1.4.10).

**Testing:** automated checks (axe) in CI on the guide and portal, plus a manual pass with
VoiceOver (iOS) and TalkBack (Android) on each MVP flow before the pilot.

## 7. Internationalization

Spanish and English are required everywhere (NFR-06, constitution IX). Portuguese is pending
(OQ-05).

**Text length.** Spanish runs about 20–30% longer than English, and short labels grow even more:

| English | Spanish | Growth |
|---|---|---|
| Show code (9) | Mostrar código (14) | +56% |
| Request (7) | Solicitar (9) | +29% |
| Paste a guest message (21) | Pegar el mensaje del huésped (28) | +33% |
| Waiting for your host (21) | Esperando respuesta del anfitrión (33) | +57% |

**Rules:**

- **Design in Spanish first.** Mock-ups and wireframes test the longer language. Leave 30% spare
  width in labels and 50% for labels under 12 characters.
- **No fixed widths on text.** Buttons grow; long labels wrap to two lines before they truncate.
  Truncation is allowed only for user content (property names), with the full text available.
- **No text in images,** including the QR poster, which is generated per language.
- **Whole messages, never concatenated fragments.** Use ICU MessageFormat for plurals and
  variables ("{count, plural, one {# night} other {# nights}}").
- **Gender-neutral by design.** Prefer the host's name over "anfitrión" or "anfitriona" ("Ofrecido
  por Ana").
- **Register (provisional):** neutral Latin American Spanish, using "tú" in the interface. The
  agent follows the host's tone setting (FR-07.3). To confirm with pilot hosts.
- **Formats by locale, never by hand:** dates, times, numbers, and currency use the platform's
  `Intl` APIs with the guest's locale and the **property's** time zone. Money is shown with its
  currency code when the symbol is ambiguous (USD and CRC both appear in Costa Rica).
- **Language switch** lists languages in their own names: "English", "Español".
- **Machine translation is labeled** until the host reviews it (FR-03.5).
- **Disclosure wording** exists in both languages and needs legal review (OQ-35):

| Case | English | Spanish |
|---|---|---|
| Host add-on | Offered by Ana. Guidesk receives a service fee. | Ofrecido por Ana. Guidesk recibe una tarifa de servicio. |
| Affiliate experience | Guidesk earns a commission if you book. | Guidesk recibe una comisión si reservas. |
| Affiliate, host shares it (if OQ-08) | Ana and Guidesk earn a commission if you book. | Ana y Guidesk reciben una comisión si reservas. |
| Host tip with a declared benefit | Ana gets a benefit from this business. | Ana recibe un beneficio de este negocio. |

## 8. Performance constraints that shape the UI

From the [performance architecture](../architecture/performance.md) (guide: LCP ≤ 2.5 s, INP
≤ 200 ms, CLS ≤ 0.1, ≤ 100 KB initial JavaScript, ≤ 500 KB initial page weight):

| Constraint | UI consequence |
|---|---|
| Static-first guide on a CDN | Guide pages are server-rendered HTML that works before any script runs. Accordions use native `details` and `summary`. |
| ≤ 100 KB initial JavaScript | No UI framework widgets on first load beyond what the page needs. No carousels, parallax, animation libraries, or embedded maps. |
| Chat loads on tap | The Ask button is plain HTML; tapping it shows a skeleton chat while the code loads. Focusing the input warms the AI cache (no visible effect). |
| System fonts only | No font files; type hierarchy comes from size and weight. |
| Icons | An inline SVG sprite of about 20 icons; no icon fonts. |
| LCP | The first screen of the guide home is text and tiles. The property photo is small, compressed, and has fixed dimensions, so it never becomes a slow LCP element. |
| CLS ≤ 0.1 | Every image and skeleton reserves its final size; banners push nothing after load. |
| Restricted values never cached | Codes load on tap with a button-level loading state; the offline state is designed, not an error page. |
| Usable on slow 3G within 5 s | Arrival, Wi-Fi network name, and house rules are in the first HTML response. Photos and videos load later. |
| Maps | "Open in Google Maps", "Waze", or "Apple Maps" links, not map widgets. Waze is widely used in Costa Rica. |
| Affiliate offers | Plain links to partner pages, no partner scripts. |
| Portal on mobile (LCP ≤ 2.5 s, INP ≤ 200 ms) | The rich-text editor and the voice recorder load only when opened; the inbox paginates (keyset) instead of rendering everything. |
| Light theme only | `color-scheme: only light`, no dark token set and no theme script (feature 024). |

## 9. Voice and microcopy

- **Plain and warm.** Short sentences, verbs first: "Show code", "Paste a guest message".
- **Explain locks and limits.** Say why and what to do: "Codes appear during your stay. Check-in
  is Fri 12 Dec from 3:00 pm."
- **Name the speaker.** "Assistant" for the AI, the host's name for the host.
- **No pressure in offers.** No countdowns, scarcity claims, or pre-checked boxes (PC-08).
- **Errors without blame.** "That code didn't work" instead of "Invalid input".
- **Compliance in the words.** Templates and drafts contain no links before booking and no
  off-platform payment requests (PC-05, PC-06).

## 10. Tokens as code

The portal's `apps/portal/app/globals.css` holds these exact values; change both together, then
run `python3 docs/brand/build/tokens.py` to recheck every contrast pair.

```css
:root {
  --color-bg: #f2f2f7;
  --color-surface: #ffffff;
  --color-fill: #e9e9ee;
  --color-text: #1c1c1e;
  --color-text-muted: #6c6c70;
  --color-primary: #0b7a62;
  --color-primary-strong: #095f4c;
  --color-on-primary: #ffffff;
  --color-tint: #0b6e58;
  --color-link: #0b6e58;
  --color-primary-tint: #e3f3ee;
  --color-tile: #eeeef1;
  --color-border: #e5e5ea;
  --color-border-strong: #7c7c80;
  --color-focus: #1e5bd6;
  --color-danger: #c3151b;
  --color-on-danger: #ffffff;
  --color-danger-bg: #fde8e8;
  --color-warning: #8a5200;
  --color-warning-bg: #fff2d9;
  --color-success: #1e7b3a;
  --color-success-bg: #e4f5e9;
  --color-info: #0b5cc7;
  --color-info-bg: #e6effd;
  --color-disclosure: #55555a;
  --color-disclosure-bg: #eeeef1;
  --il-bg: #ffffff;
  --il-ground: #e5e5ea;
  --il-main: #0b7a62;
  --il-soft: #cde9de;
  --il-sun: #9ad5bf;
  --il-line: #8e8e93;
  --font-sans:
    system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif;
  --font-mono:
    ui-monospace, "SF Mono", Menlo, Consolas, "Roboto Mono", "Liberation Mono", monospace;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 24px;
  --space-6: 32px;
  --space-7: 48px;
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-full: 999px;
  --tap-min: 44px;
  --shadow-sheet: 0 8px 24px rgb(0 0 0 / 0.16);
  --radius: var(--radius-md);
  --space: var(--space-4);
  font-family: var(--font-sans);
  color-scheme: only light;
}
```

`--radius` and `--space` are aliases kept for the existing portal rules.
