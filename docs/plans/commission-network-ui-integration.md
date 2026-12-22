# Commission Network: UI Integration Plan

**Status:** Draft for the founder's review · **Date:** 2026-12-08 · **Nothing is built from this yet.**

This plan explains how to build the 39 product pages of the commission-network redefinition
("Guidesk Benefits") with the design the app has today. It changes no code. The founder's rule
holds: no code until everything is defined.

> **Read this first.**
> - **The structure is fixed.** Every page keeps the sections, their order, the navigation, and the
>   actions of the pages doc. That includes the host and admin side menus, the provider tabs
>   Validar / Reservas / Compras / Estado, and the guide's sections and sheets. Where a mockup and the
>   design system disagree, this plan changes only the visual treatment (tokens, components,
>   spacing, type) and lists the case in §7 as a question for the founder.
> - **The pages may still change.** The partners are reviewing the pages doc. The founder approved
>   all 39 pages on 2026-12-08, the public pages W1–W3 included. Later the same day the founder
>   changed G1 (the check-in card, access methods, the written address and «Pedir Uber»). This
>   plan follows the live doc where it differs from the PDF export (46 pages).
> - **The conflicts are decided.** On 2026-12-08 the founder answered C1–C25 (§7.1), and §3–§8
>   follow those answers. Four decisions go beyond a visual change:
>   - **WhatsApp and Uber keep their brand color and logo (C4, C25).** They are the only
>     exceptions to the single action color (§1.5). WhatsApp uses its dark green `#008069` with
>     a white label (Q19).
>   - **G1, G5 and the pin pickers get a drawn Google map (C16, Q18).** It is a recorded
>     exception to the rule of no third-party scripts and iframes (§5.4).
>   - **The merchant scans with the phone's camera (C17).** The panel has no scanner of its own.
>   - **A purchase cannot be registered without a location (C18).**
> - **The open questions are answered, and nothing in §7 is open.** On 2026-12-08 the founder
>   answered Q1–Q20 (§7.2). Fifteen answers accept the proposal. Q18 and Q19 pick one of the
>   options laid out. Three answers change the pages:
>   - **Q3, shared blocks.** In H6 the host decides, block by block, whether a block is shared
>     with other houses of the account. Editing it in one house changes it in all of them. The
>     «Contenido compartido» page leaves the menu.
>   - **Q11, an offline purchase queue.** After an online validation, the cash-desk phone keeps a
>     purchase made without signal and sends it when the connection comes back, while the panel
>     is open (§4.1). A4 shows when it was made and when it arrived.
>   - **Q14, the check-in note.** The note in G1's check-in card is a house data field (H5), not
>     block text.
>
>   Two answers settle details of earlier decisions:
>   - **Q19, the WhatsApp button.** A white label and logo on WhatsApp's dark green `#008069`
>     (4.89:1, AA), and `#075E54` when pressed. The light `#25D366` is never behind text.
>   - **Q20, the picker CSP.** The Maps JavaScript API gets its CSP exception only on the picker
>     routes, and `'unsafe-eval'` only if the picker fails without it.
> - **How to update this plan.** Each page has a self-contained entry in §3. A later change to a page
>   touches only that page's entry, plus the "Pages" column of any §5 component it names and, if
>   it moves to another spec, its row in §8.

**Sources.**
- Pages doc «Guidesk: páginas del producto» (Claude Docs): G1–G9, H1–H14, P1–P6, A1–A7, W1–W3.
  The PDF snapshot of 2026-12-08 covers most pages. The live doc, read later on 2026-12-08, is the
  source for G1, G8, H4, H5, H6, P2 (no viewfinder) and the wording «código de acceso». Its
  revision after the answers to Q1–Q17 also updates G2, G4, G6, H7, P3, P5 and A4.
- The founder's answers to C1–C25 and Q1–Q20, relayed on 2026-12-08 by the session that
  coordinates this work. That includes Google Maps for C16.
- Google Maps Platform: the price list and the CSP guide for the Maps JavaScript API, both
  updated 2026-11-19 and read on 2026-12-08 (links in §5.4).
- Product definition «Guidesk: definición del producto» and the analysis of the 2026-12-07 meeting
  with the module verdicts (Claude Docs, 2026-12-08).
- Design today:
  - [Brand guide](../brand/README.md) and [Design system](../ux/design-system.md).
  - The specs: [017](../../specs/017-desktop-design-polish/spec.md) (desktop layer),
    [023](../../specs/023-apple-ios-redesign/spec.md) (Apple and iOS redesign) and
    [024](../../specs/024-remove-dark-mode/spec.md) (light theme only).
  - The CSS: `apps/portal/app/globals.css` and `apps/guide/styles/guide.css`.
- The planned specs n1–n10 in [`docs/presentation/interactive/app.js`](../presentation/interactive/app.js)
  (`FEATURES`).

**Page names.** Page IDs and Spanish screen labels are quoted as the pages doc writes them. Example
names and numbers (Casa Colibrí, Soda La Choza, LF-7K3Q) come from the mockups.

---

## Contents

1. [Design baseline](#1-design-baseline)
2. [Shells per part](#2-shells-per-part)
3. [Page-by-page map](#3-page-by-page-map) (G1–G9, H1–H14, P1–P6, A1–A7, W1–W3)
4. [New shells and shell changes](#4-new-shells-and-shell-changes)
5. [New shared components](#5-new-shared-components)
6. [UI removals and their effect](#6-ui-removals-and-their-effect)
7. [Conflicts and open questions](#7-conflicts-and-open-questions)
8. [Build order and budgets](#8-build-order-and-budgets)

---

## 1. Design baseline

### 1.1 Tokens

The guide and the portal share values but not CSS. The guide
(`packages/guest-ui/styles/guide.css`) uses iOS-style role names; the portal
(`apps/portal/app/globals.css`) uses `--color-*` names. Light theme only (spec 024):
`color-scheme: only light` in both. Palette D «Selva» since 2026-12-14 (V1-03, the founder's
choice; that day it replaced option 3 and then B «Grafito»); every pair and ratio is in design
system §2.1.

| Role | Portal token | Guide token | Value | Used for |
|---|---|---|---|---|
| Page background | `--color-bg` | `--bg` | `#F2F2F7` gris | Pages; gray boxes inside cards |
| Surface | `--color-surface` | `--cell` | `#FFFFFF` blanco | Cards, cells, inputs, menus |
| Fill | `--color-fill` | `--fill` | `#E9E9EE` | Unselected chips, segmented tracks, placeholders, hovers; never under muted text |
| Bar | `--color-bar` | `--glass` | `rgb(249 249 249 / 0.96)` | Phone header and tab bar |
| Text | `--color-text` | `--label` | `#1C1C1E` grafito | Body |
| Muted text | `--color-text-muted` | `--label-2` | `#6C6C70` | Captions, inactive tabs |
| Action | `--color-primary`, `--color-primary-strong`, `--color-on-primary` | `--primary`, `--on-primary` | `#0B7A62` selva, `#095F4C` pressed, white (5.28:1) | One filled button per screen, the selected chip and segment, the active tab, G4's code card |
| Soft green | `--color-primary-tint` | `--tint-soft` | `#E3F3EE` selva suave | Current navigation entry, chosen option, pressed tool, calendar stay bars, G5's tinted code button |
| Tile | `--color-tile` | `--tile` | `#EEEEF1` | Icon tiles, avatars, photo placeholders, the booking chip (V1-06) |
| Green text | `--color-tint` | `--tint` | `#0B6E58` selva oscuro | Offers, today, the current entry, icons on their soft tile |
| Link | `--color-link` | `--link` | `#0B6E58`, underlined in running text | Links, «Ver todas» |
| Focus | `--color-focus` | `--focus` | `#1E5BD6` | Focus ring only (blue on purpose) |
| Danger | `--color-danger`, `--color-danger-bg` | `--danger` | `#C3151B`, `#FDE8E8` | Errors; the emergency surface |
| Warning | `--color-warning`, `--color-warning-bg` | `--waiting`, `--waiting-tint`, `--notice` | `#8A5200`, `#FFF2D9` | Waiting states, notices |
| Success | `--color-success`, `--color-success-bg` | `--success`, `--success-tint` | `#1E7B3A`, `#E4F5E9` | Done states |
| Info | `--color-info`, `--color-info-bg` | — | `#0B5CC7`, `#E6EFFD` | Info banners |
| Neutral status | `--color-disclosure`, `--color-disclosure-bg` | `--neutral`, `--neutral-tint` | `#55555A`, `#EEEEF1` | The neutral pill |
| Hairlines | `--color-border`, `--color-border-strong` | `--separator`, `--field-line` | `#E5E5EA`, `#7C7C80` | Dividers; control borders |
| Illustrations | `--il-*` | `--il-*` | `#0B7A62` selva, `#CDE9DE`, `#9AD5BF` menta, `#E5E5EA`, `#8E8E93`, white | The decorative illustrations and the small brand mark only (V1-08); terracota and sol, and with them `--color-accent`, were retired on 2026-12-15 |

- **Type:** the system font stack. Scale 34 px large titles in the guide (portal desktop h1
  34 px), 20 px section headers, 17 px body, 13 px captions. `--text-code` (40 px mono) for codes.
- **Space:** `--space-1..7` (4 to 48 px).
- **Shape:** `--radius-sm` 8, `--radius-md` 12 (cards), `--radius-lg` 16 (sheets), pills for
  buttons.
- **Other:** `--tap-min` 44 px, `--shadow-sheet` only on sheets and dialogs.
- **Tokens to add.**
  - The guide gets `--success`, `--success-tint` and `--warning` (text), mirroring the portal
    values. These are not new colors. Guide status pills (G7) then mean the same as portal ones.
  - Both apps get the WhatsApp button tokens (C4, Q19):
    - `--brand-whatsapp` `#008069`, WhatsApp's dark green, the button fill;
    - `--brand-whatsapp-pressed` `#075E54`, for the pressed and hover state;
    - `--brand-whatsapp-label` `#FFFFFF`, for the label and the logo glyph.

    White is 4.89:1 on `#008069` and 7.67:1 on `#075E54`, so both pass AA for normal text. The
    light WhatsApp green `#25D366` is never a background behind text (white on it is 1.98:1). It
    may appear only as a non-text accent with at least 3:1 against its neighbours. On blanco
    (1.98:1) and piedra (1.80:1) it does not reach that, so no v1 page uses it.
  - Both apps get `--brand-uber` (black, white label). Only the C4 and C25 buttons may use the
    brand tokens.
  - `docs/brand/build/tokens.py` checks every pair.

### 1.2 Layout rules

- **Portal breakpoints (017):**
  - Under 600 px: one column, buttons span the column.
  - From 600 px: buttons size to their label; filters share one toolbar row.
  - From 1024 px: the sidebar appears; pages use two columns or grids; cards get 24 px padding;
    the h1 grows.
- **Portal content widths:** lists and dashboards up to 75rem, other pages 52rem, forms 40rem.
- **Portal page templates (017):** *List* (header, toolbar, rows or grid), *Detail* (header, main
  column, 22rem side column), *Form* (40rem column), *Hub* (grid of option cards).
- **Guide:** a phone column (max about 46rem). From 48rem it becomes a card on the piedra
  backdrop, and the tab bar becomes a floating glass bar (023). Spec 017 drew home tiles in three
  columns from 1024 px. Spec 023 replaced the tiles with grouped rows; `BlockTile` brings the
  three-column grid back.
- **Everywhere:**
  - Reflow at 320 px and at 200 % zoom with no sideways scrolling. The exceptions are data tables
    and the calendar timeline.
  - Touch targets of 44 × 44 px; no cut text.

### 1.3 Shells that exist today

| Shell | Where | What it has |
|---|---|---|
| **Guide shell** | `apps/guide/src/components/layout.tsx` | Translucent glass bar (back link, name after the hero scrolls away, language popover, emergency icon). Bottom tab bar under 48rem, a floating glass bar from 48rem. Sheets as `<dialog class="sheet">` with grabber and swipe-down. The chat as a near full-screen sheet loaded on demand. Server-rendered HTML, one page script ≤ 15 KB gzip. |
| **Host shell** | `apps/portal/components/app-header.tsx`, `components/shell/*` | 16.5rem white sidebar from 1024 px (current item as a gray pill). Under 1024 px: a top bar with the workspace switcher and a glass bottom bar (three destinations and More). Page header, skeleton loading, pill buttons, borderless cards (023). |
| **Public shell** | `components/public/public-shell.tsx`, `home-sections.tsx` | A 48 px glass top bar. Alternating white and piedra sections, real guide screenshots in phone frames, a compare-table plans grid, the language picker in the footer (023). |
| **Auth panel** | `app/[locale]/(auth)/*`, `sign-in-form.tsx`, `verify-code-form.tsx` | A centered panel with Google, passkey and email code. One code field. Consent line. |

### 1.4 Components that exist today (reused below)

- **Guide:**
  - Layout and navigation: `.hero` cover with gradient and name, `.group`/`.cell`/`.row` grouped
    lists, the language `.menu` popover, `.tabbar`, `.sheet`.
  - Content: `.times` (check-in and check-out), `MapLinks` (`mapLinks()` builds Apple Maps,
    Google Maps and Waze links from the address text), `CopyValue`/`.copy-password`,
    `LockedField` (protected-value states; the kinds already include `gate_code` and
    `lockbox_code`), `Item` content cards.
  - Extras: `.extras`/`.extra` cards, the `.requests` list.
  - Other: `EmergencyPage` and the emergency card, the chat (bubbles, chips, source link, dots,
    ⓘ details), `.foot`.
- **Portal:**
  - Building blocks: `PageHeader`, `.card`, `.button` variants (primary, secondary, quiet,
    quiet danger), `.badge` and status pills by meaning (017).
  - Navigation and filters: segmented control `.tabs`/`div.segmented`, filter toolbar
    `.toolbar-field`, option cards and hubs.
  - Data display: `.metric`/`.metric-grid` (`analytics-card.tsx`), `BarList`, `.data-table`/
    `.table-scroll`, the calendar timeline (`calendar-view.tsx`, feature 018).
  - Feedback: `.alert` banners (info, success, warning, error), `LoadingSkeleton`, `EmptyState`.
  - Dialogs and actions: `StepUpDialog`, `CopyButton`, the workspace switcher.
  - Property and guide pieces: property cover and thumbnails (016), `SetupSteps` (022), the guide
    editor (tiptap, editor budget 130 KB), drag handle with keyboard reorder (022), `Interview` (022),
    `MediaUpload`, `GuidePreview`.
  - Sharing and settings: `ShareScreen` with QR SVG/PNG from the API, `RequestsScreen`,
    `PropertyExtras`, `PlanView` and the usage banner (011), `MembersSettings`, assistant settings
    (007).
- **Shared package `@guidesk/ui`:** line icons, including qr, camera, coin, calendar, chart,
  check, clock, gift, bag, pin, phone, message, chat, house, key, link, external, chevrons and info.
  Also illustrations and the guide renderer used by the preview.

### 1.5 Constraints every page inherits

- **Bundles and Lighthouse:**
  - Portal JS at most 175 KB gzip per route (`apps/portal/bundle-budget.json`); editor routes
    130 KB.
  - Lighthouse (`lighthouserc*.json`): LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms, accessibility ≥ 0.95.
    LCP must stay a text element painted in the first paint; see the 2026-11-24 LCP lesson: inline
    SVG logo, server-rendered `<h1>`.
- **Guide budgets:** page script ≤ 15 KB gzip, page total ≤ 150 KB, chat ≤ 30 KB.
- **Accessibility:** WCAG 2.2 AA. In particular:
  - target size and focus not hidden by the tab bars (2.4.11);
  - status messages (4.1.3) and color never alone (1.4.1);
  - accessible authentication (3.3.8) and no drag-only actions (2.5.7);
  - reduced motion and reflow (1.4.10).
- **Security and privacy:**
  - No third-party scripts, fonts or images, and no inline styles or scripts (CSP).
  - Links out to map apps, Uber, `wa.me`, `mailto:` and `tel:` are fine. Embeds are not, except
    the Google Maps Embed iframe (§5.4).
  - **Brand exceptions (the founder's decision, 2026-12-08).** These are the only two exceptions
    to two rules: the selva green as the single action color (terracota until V1-03), and no
    third-party brand assets.
    - Buttons that open WhatsApp use WhatsApp's dark green `#008069` with a white label and
      logo, and `#075E54` when pressed (C4, Q19).
    - «Pedir Uber» keeps the Uber logo and black (C25; replaced on 2026-12-15, see below).

    Both logos are inline SVGs that we host, drawn with presentation attributes or classes, never
    a `style` attribute. Each follows its owner's brand guidelines, which the spec checks when it
    builds the button. Instagram and TikTok stay text links (C23). Since 2026-12-15 (the
    founder's GH-3, spec 036b, ADR-0011) Google Maps, Waze and Uber are three equal gray buttons, each
    with its logo and its name.
  - **Google Maps (the founder's decision, 2026-12-08; §5.4).** G1 and G5 show a Google Maps
    Embed iframe. The pin pickers (H4, H5, A2) load the Maps JavaScript API. This is a recorded
    exception to the no-third-party rule, limited to those pages and routes. It needs an ADR
    for the new vendor (constitution VII).
  - Light only: no dark mode.
  - Spanish and English for every text.

---

## 2. Shells per part

| Part | Pages | Shell |
|---|---|---|
| Guest guide | G1–G9 | Guide shell (`apps/guide`), with a new four-tab bar (§4.3) |
| Host portal | H1 | Auth panel |
| | H2–H14 | Host shell with the new side menu (§4.4) |
| Provider panel | P1 | Auth panel, provider variant |
| | P2–P6 | **New provider shell** (§4.1), in `apps/portal` |
| Admin portal | A1–A7 | **Host shell frame with the "Guidesk Admin" menu** (§4.2), in `apps/portal` |
| Public pages | W1–W3 | Public shell (023) |

---

## 3. Page-by-page map

Each entry has the same fields:
- **Route**, **Shell**, and **Today**: the status of the screen today, which is *kept*,
  *changed*, *replaced* or *new*.
- **Structure:** the sections in the pages doc's order. They do not change.
- **Reuses** and **New:** components from §1.4 and §5.
- **Phone** and **Desktop:** the shape of the page on each.
- **Conflicts:** links to §7.

The guide routes sit under `/g/{publicId}/{lang}`; the stay link `/s/{token}` opens the same pages
with the stay's data. Portal routes sit under `/{locale}`.

### Guest guide

#### G1 Bienvenida
- **Route:** `/g/{publicId}/{lang}` (property link). Opened through `/s/{token}` (stay link), it
  also shows the access codes. The property link shows the access method without its code at any
  time, and outside a stay it shows the G8 out-of-stay state.
- **Shell:** Guide · **Today:** *Changed*. Today's 023 home has a hero, quick actions and grouped
  section rows. It becomes the check-in card, the arrival cells and the block tiles.
- **Structure** (live doc, 2026-12-08):
  1. The bar over the photo: language (ES | EN) and Emergencias.
  2. House photo, then name and zone. The name and zone are drawn over the photo, as in 023 (C6).
  3. «Instrucciones de check-in», a card:
     - «Entrada 3:00 p. m. · Salida 11:00 a. m.»;
     - «Acceso: caja de llaves» and the code (4821) with Copiar, and the hint «El código solo se ve
       con el enlace de estadía». The host picks one method per house: caja de llaves, código de
       portón, llaves en persona or presentarse en recepción. A house with a gate and a keybox shows
       both rows, each with its own code. Keybox and gate show a code; the other two show only the
       method. With the property link, every row shows the method without the code;
     - one note from the host («La caja está junto al portón verde.»). It comes from the «Nota
       de check-in» field of the house data (H5), not from block text (Q14);
     - «Ver los pasos con fotos ›», which opens the check-in steps as a G2 block page.
  4. Wi-Fi: network, password, Copiar.
  5. «Cómo llegar»:
     - «Dirección» with Copiar: the written address (otras señas, then distrito, cantón, provincia
       and código postal) and the hint «Para el formulario de migración»;
     - a map with the house's pin (C16, the founder's decision);
     - Google Maps, Waze and «Pedir Uber». Uber opens with the house as the destination and the
       guest's location as the pickup. «Pedir Uber» keeps the Uber logo and black (C25). Apple
       Maps leaves G1.
  6. Guidesk Benefits card: code, points, «Ver comercios con descuento ›».
  7. «Baja para ver tu guía».
  8. «Tu guía»: block tiles with name and background photo.
  9. «Instala la guía en tu teléfono».
  10. Footer: Privacidad · Hecho con Guidesk.
  11. Tab bar Inicio · Benefits · Extras · Chat.
- **Reuses:**
  - the glass bar with the language popover and emergency control, and the 023 `.hero` cover;
  - `CopyValue`, `.times` (inside the check-in card), grouped `.cell`s and `.foot`;
  - `LockedField` for the access codes. Today's `gate_code` and `lockbox_code` kinds and the
    stay-link reveal already exist;
  - `mapLinks()`, changed to build Google Maps and Waze links from the pin, or from the address when
    there is no pin.
- **New:** `CheckInCard` with `AccessMethodRow`, `AddressCard`, `MapView`, `MapPills` with
  `RideLink` (Uber), `BenefitsCode` (compact), the `BlockTile` grid, `InstallCard`, and the
  four-tab bar. G1 shows the map apps inline, so the 023 directions sheet is not needed here.
- **Phone:** one column. The check-in card is the first inset group of white cells on piedra,
  followed by Wi-Fi and «Cómo llegar». The map spans the column at 16:9, below the address. The
  three map pills share one row and wrap at 320 px. Tiles in two columns, 4:3, with the name
  bottom-left in white over a dark gradient.
- **Desktop:** the guide card on piedra (from 48rem), in two columns. The check-in card is on the
  left. Wi-Fi and «Cómo llegar» with its map are on the right. The Benefits card spans the width.
  Tiles in three columns from 64rem. The tab bar floats.
- **Budget:** the map is a Google Maps Embed iframe with `loading="lazy"` and a fixed size, below the
  fold on phones. It is never the LCP element and adds no script to the guide (§5.4, §8.2).
- **Conflicts:** C1, C2, C5, C6, C7, C16, C25 · **Questions:** Q14, Q15, Q17, Q18.

#### G2 Bloque
- **Route:** `/g/{publicId}/{lang}/{blockId}` (today's section page). The fixed «Bienvenida y
  check-in» block (H6) uses the same page at `/g/{publicId}/{lang}/check-in`, opened from G1's
  «Ver los pasos con fotos ›». That page shows the steps with photos; the note in G1's card is
  house data (Q14).
- **Shell:** Guide · **Today:** *Changed*. The section page with item cards becomes a block page;
  only filled parts render.
- **Shared blocks (Q3):** a block the host shares between houses renders like any other block.
  The guest sees no sign that it is shared.
- **Structure:**
  1. «‹ Volver».
  2. Block photo, name and text.
  3. Video with caption: a video the host uploads, with no YouTube or Vimeo player (Q9).
  4. Fotos: a strip of thumbnails.
  5. «Paso a paso»: numbered steps with photo, title and one line.
  6. Documentos: rows with «Abrir».
  7. «¿Te queda una duda? Pregúntale al asistente ›».
- **Reuses:** bar back link, `.hero` cover, the `Item` renderer, `.media`, grouped rows, the chat
  trigger.
- **New:** `StepList`, `PhotoStrip` (tap opens the image), `VideoBlock` (native `<video>` with
  a poster, both served from our storage), `AskCard`.
- **Phone:** as drawn.
- **Desktop:** card on piedra; photo strip of three at a larger size. Steps stay one column (they
  are a sequence) with a 96 px photo on the left.
- **Conflicts:** C1, C2 · **Questions:** Q3, Q9, Q14, Q15.

#### G3 Chat
- **Route:** none. A sheet opened by the Chat tab or any `AskCard` (today's `#ask` and
  `src/client/chat.ts`).
- **Shell:** Guide · **Today:** *Changed*. One mode: no drafts, no inbox.
- **Structure:**
  1. «Asistente» and «Responde con lo que puso tu host».
  2. «Preguntas frecuentes» chips.
  3. Bubbles, each answer with a source chip «Fuente: Piscina ›».
  4. When it does not know or the cap is reached: «No tengo esa información… Escríbele a tu host
     por Airbnb», a button naming the booking channel («Abrir Airbnb»), and «Tu pregunta le llega a
     tu host para que complete la guía».
  5. Emergency card: «Llamar al 911» and «Llamar al host».
  6. Input «Escribe tu pregunta» with Enviar.
- **Reuses:** the whole 023 chat sheet (grabber, header with ⓘ, bubbles, dots, chip row, growing
  input, inner send), the source link and the emergency card.
- **New:** `ChannelHandoffCard`. It names Airbnb, Booking or Vrbo from the stay's channel. For
  stays created in Guidesk it shows «Escríbele a tu host» with the host's contact.
- **Phone:** near full-screen sheet (023).
- **Desktop:** centered panel, about 30rem wide.
- **Budget:** chat ≤ 30 KB.
- **Conflicts:** C1, C8.

#### G4 Guidesk Benefits
- **Route:** `/g/{publicId}/{lang}/benefits`.
- **Shell:** Guide · **Today:** *New*. It takes the tab slot of today's Nearby/Explore (`/explore`).
- **Structure** (the founder's variant B, approved 2026-12-15 for V1-09: the code first, then the
  filter, then the businesses, which show on the first screen at 390 and 1280 px):
  1. «Guidesk Benefits» and «Descuentos en comercios de La Fortuna».
  2. Compact code card: «Tu código Benefits», «LF-7K3Q», «Válido hasta el 14 de diciembre», and
     «Mostrar el QR en caja». The button opens a sheet with the QR and the code at till size, «Un
     solo código para todos los comercios» and «Muéstralo en caja antes de pagar» (without script,
     the same on a code page). The card ends with «Tienes 120 puntos · Ver mis puntos» (the
     property link: «Tus puntos se ven con tu enlace de estadía»).
  3. «Comercios con descuento»: the distance chips (10, 25, 50, 100 km, Todo el país) and the
     category chips (Todos, Comida, Tours, Souvenirs).
  4. Business cards: photo, name, category · distance, offer.
  5. «Cómo funciona» in three steps, folded.
  6. «Mis reservas», in houses without extras (spec 030).
  7. When scrolled, the bar shows the code chip.
  8. Outside a stay, the code area says it appears during the stay.
- **Zone without businesses (Q12):** while the property's zone has no active businesses in the
  network, the Benefits tab does not appear and G1 hides its Benefits card. `/benefits` and its
  sub-pages then redirect to G1.
- **Reuses:** bar, tab bar, grouped cells, the chat chip style.
- **New:** `BenefitsCode` (compact, and large in the sheet) with `QrImage`, `HowItWorksSteps`,
  `CategoryChips` (plain links with `?c=` so they work without script), `BusinessCard`. The bar's
  code chip reuses 023's scroll-driven name fade, so it needs no script.
- **Phone:** the structure above.
- **Desktop:** the same order, then the business list in two columns.
- **Conflicts:** C1, C2, C11, C12, C16 · **Questions:** Q12.

#### G5 Comercio
- **Route:** `/g/{publicId}/{lang}/benefits/{businessId}`.
- **Shell:** Guide · **Today:** *New*. It replaces today's Explore experience page.
- **Structure:**
  1. «‹ Volver».
  2. Photos.
  3. Name, then category · distance · «Abierto ahora».
  4. «Tu descuento»: the offer and its condition.
  5. «Mostrar mi código».
  6. «Reservar por WhatsApp», when the business takes bookings. It is the `WhatsAppButton`: a
     white label and logo on WhatsApp's dark green (C4, Q19).
  7. Horario.
  8. Dirección, with a map of the business's pin (C16, the founder's decision).
  9. Cómo llegar · Instagram · TikTok.
  10. «Se reserva mientras tu código vale».

  A souvenir shop shows instead:
  1. «Tu descuento».
  2. «Aquí canjeas tus puntos · Tienes 120 puntos».
  3. «Souvenirs con puntos»: a grid of photo, name and points.
  4. «Mostrar mi código para canjear».
  5. «Canjéalos antes del 14 de diciembre».
- **Changed by the founder on 2026-12-16 (spec 038):** under the map, the house's three buttons
  (Google Maps, Waze and, with a pin, Uber) replace the «Cómo llegar» pill; the booking's note sits
  by the WhatsApp button.
- **Reuses:** bar back link, the hero photo, grouped cells, the 023 directions sheet behind «Cómo
  llegar».
- **New:**
  - `OfferCallout`.
  - An open-now label, computed on the server from hours and the property time zone.
  - `ShowCodeSheet`: `BenefitsCode` at cashier size, the code at `--text-code` and the QR.
  - `SouvenirGrid`.
  - `WhatsAppButton` and `MapView`.
  - External link pills for Instagram and TikTok: text and the external icon, with no brand logos
    (C23).
- **Phone:** as drawn; the map spans the column at 16:9 under the address.
- **Desktop:** the photos as a three-image strip; offer and actions on the left, hours, address,
  map and links on the right.
- **Conflicts:** C1, C2, C4, C16, C23 · **Questions:** Q18, Q19.

#### G6 Mis puntos
- **Routes:** `/g/{publicId}/{lang}/benefits/points` (Mis puntos) and `/benefits/points/redeem`
  (Canjear puntos).
- **Shell:** Guide · **Today:** *New*.
- **Structure, Mis puntos:**
  1. «‹ Mis puntos».
  2. Balance «Tienes 120 puntos» with the rule line.
  3. «Compras registradas»: business, date · amount, +points.
  4. «¿Falta una compra? Avísanos y la revisamos ›». It opens a sheet that asks for the
     business (from the zone's list), the date, the approximate amount and an optional note. The
     report reaches A4 (Q8).
  5. «Los puntos no son dinero ni se cambian por colones».
- **Structure, Canjear puntos:**
  1. «‹ Canjear puntos».
  2. «Dónde canjear»: the shop row with Cómo llegar.
  3. «Catálogo»: photo, name, points, «Te faltan 30».
  4. Notice «Canjéalos antes del 14 de diciembre · En caja muestra tu código y elige el souvenir».
- **Changed by the founder on 2026-12-16 (spec 038):** the shop's «Cómo llegar» opens the business's
  page at its address, where the map buttons are.
- **Reuses:** grouped rows, notice.
- **New:** `PointsBalance`, `PurchaseRow` (guest), `SouvenirRow` with the shortfall,
  `MissingPurchaseSheet` (the missing-purchase variant of `ActionSheetForm`).
- **Phone:** as drawn.
- **Desktop:** card; balance and purchases on the left, catalog on the right when both fit.
- **Conflicts:** C2 · **Questions:** Q8.

#### G7 Extras
- **Route:** `/g/{publicId}/{lang}/extras`, with the catalog and «Mis pedidos y reservas» at
  `#mine`. The request form opens as a sheet; without the script it falls back to
  `/extras/{extraId}`.
- **Shell:** Guide · **Today:** *Changed*. Today's extras pages lose the payment, the fees and the
  Paid and Refunded states.
- **Structure:**
  1. «Extras · Servicios que ofrece tu host».
  2. Extra cards: photo, name, one line, price, «Pedir».
  3. «El pago se coordina directo con tu host. Guidesk no cobra los extras».
  4. «Baja para ver tus pedidos».
  5. Request form: Fecha y hora; Nota para el host; Enviar por WhatsApp or Correo (the channels
     the host enabled); «Se abre un mensaje ya escrito para tu host».
  6. «Mis pedidos y reservas»: host requests and business bookings, each with its status
     (Aprobado, Pendiente, Rechazado with the reason, Confirmada).
  7. Outside a stay, «Pedir» is not offered (G8).
- **Changed by the founder on 2026-12-15 (V1, FD 9):** the extras still come first. When a request or
  a booking waits for an answer, «1 pedido pendiente ›» under the title links down to «Mis pedidos y
  reservas».
- **Reuses:** `.extras`/`.extra` cards, the request script, `.sheet`, the `.requests` list.
- **New:** `ActionSheetForm` (request variant), `ChannelChoice`, `MyRequestsList`, guide
  `StatusPill`. «Enviar por WhatsApp» is a `WhatsAppButton` (C4, Q19); «Correo» stays a selva or gray
  pill.
- **Phone:** as drawn; the form as a bottom sheet.
- **Desktop:** extras in two columns; the form as a centered dialog; the list under the catalog.
- **Conflicts:** C1, C3, C4, C19 · **Questions:** Q19.

#### G8 Emergencias y guía fuera de la estadía
- **Routes:** `/g/{publicId}/{lang}/emergency` (existing). The out-of-stay state is the G1 route
  opened with the property link outside a stay's dates.
- **Shell:** Guide · **Today:** *Changed*. The emergency page adds the health center and the host's
  urgent contact. The out-of-stay state gains its placeholders.
- **Structure, Emergencias:**
  1. «‹ Emergencias».
  2. «Emergencias en Costa Rica»: «Llamar al 911».
  3. «Dirección de la casa, para dictarla»: Copiar, «Abrir en el mapa».
  4. «Centro de salud más cercano»: name, hours · distance, Cómo llegar, Llamar.
  5. «Tu host · Contacto urgente»: Llamar.
- **Changed by the founder on 2026-12-16 (spec 038):** every page's button to here says «Emergencia»,
  not «SOS».
- **Structure, out of stay:**
  1. Bar with name and Emergencias.
  2. Photo.
  3. Check-in and check-out.
  4. «Acceso: caja de llaves · El código se ve con tu enlace de estadía»: the method without the
     code.
  5. Benefits card «Tu código aparece durante tu estadía · Ver comercios con descuento ›».
  6. «Extras · Podrás pedirlos durante tu estadía».
  7. «Los bloques y el chat se ven igual que durante la estadía».
- **Reuses:** `EmergencyPage`, the emergency card (`--danger-tint`, the only red surface in the
  guide), `CopyValue`, `MapLinks`, `LockedField` in its locked (property link) state.
- **New:** `HealthCenterCard`; `AddressCard` in its emergency variant (Copiar and «Abrir en el
  mapa»); `AccessMethodRow` in its property-link state (method only); the `PlaceholderCell` "not
  now" state.
- **Phone:** as drawn.
- **Desktop:** card; the emergency groups in one column, since emergency reads top to bottom.
- **Conflicts:** C2, C5, C13.

#### G9 Reservar en un comercio
- **Route:** `/g/{publicId}/{lang}/benefits/{businessId}/book`. It is a page without the script,
  and a sheet over G5 with it.
- **Shell:** Guide · **Today:** *New*.
- **Structure:**
  1. «‹ Reservar en Soda La Choza · Por WhatsApp, con tu código».
  2. «Tu descuento · 10 % en toda la cuenta · LF-7K3Q».
  3. Fecha, offering only dates while the code is valid, with «Hasta el 14 dic, mientras tu código
     vale».
  4. Hora.
  5. Personas: a − / + stepper.
  6. Nota para el comercio.
  7. «Abrir WhatsApp».
  8. «Se abre un mensaje ya escrito al comercio. Queda pendiente hasta que lo confirme».
  9. «El comercio verá tu número de WhatsApp».
  10. «Tus reservas: Extras › Mis pedidos y reservas».

  The second mockup phone is WhatsApp itself, not a Guidesk screen. Its prefilled message carries
  the booking data, the code and the link `/r/{shortId}`, and no guest name.
- **Reuses:** `.sheet`, form fields, `OfferCallout`.
- **New:**
  - `ActionSheetForm` (booking variant) and `Stepper`.
  - «Abrir WhatsApp» as a `WhatsAppButton`: the main action, full width, with a white label
    and logo on `#008069` (C4, Q19).
  - The WhatsApp message template in Spanish and English.
  - A `wa.me` link built on the server after the pending booking is saved. No script from
    WhatsApp is used.
- **Phone:** a near full-height sheet.
- **Desktop:** a centered 28rem dialog over G5. The link opens WhatsApp Web or the desktop app.
- **Conflicts:** C1, C4, C19 · **Questions:** Q19.

### Host portal

#### H1 Entrada
- **Routes:** `/{locale}/sign-in`, `/verify`, `/invite/{token}` and `/onboarding` (the first time:
  account name, start on Free).
- **Shell:** Auth panel · **Today:** *Kept*, with two help notes added to the verify step.
- **Structure:**
  - Sign in: «Guidesk · Entra a tu cuenta»; Continuar con Google; Entrar con passkey; «o con tu
    correo»; email; «Enviarme un código»; consent line.
  - Code: «Revisa tu correo · Te mandamos un código de 6 dígitos»; the code; Entrar; «Reenviar
    código en 0:45»; «¿Te invitaron a una cuenta?…»; «¿Es tu primera vez? Nombras tu cuenta y
    empiezas en Free».
- **Reuses:** `SignInForm`, `VerifyCodeForm`, `ConsentLine`, the onboarding form.
- **New:** the two notes.
- **Phone:** the panel full width.
- **Desktop:** a centered panel. The mockup puts both steps side by side only to show two states.
- **Conflicts:** C9.

#### H2 Inicio
- **Route:** `/{locale}/home` (new). Today's `/start` redirect sends signed-in hosts here.
- **Shell:** Host · **Today:** *New*. It replaces the inbox as the landing page.
- **Structure:**
  1. «Inicio» and the date.
  2. Four tiles: Llegan hoy, Por aprobar (pedidos de extras), Sin respuesta (preguntas del chat),
     Este mes (₡ ganados en la red).
  3. «Llegadas y salidas»: house, arrives or leaves, guests, channel.
  4. «Por hacer»: Aprobar 3 pedidos ›, Responder 4 preguntas ›, Terminar la guía de … ›, Agregar
     datos de pago ›.
  5. «Primeros pasos · 3 de 5»: a progress bar and Propiedad, Guía, Calendario, Compartir, Datos de
     pago. Hidden when done.
- **Changed by the founder on 2026-12-15 (V1, FD 14):** for a new account, with no house or no
  published guide, «Primeros pasos» goes first. It goes last for every other account.
- **Redesigned 2026-12-16 (founder, spec 038 FR-012 to FR-021):** each tile has a line of context;
  «Por hacer» shows the five most urgent tasks, with links to the rest; «Llegadas y salidas» adds
  the guest's first name and the next day with arrivals; new «Próximos 14 días» (from 1024 px) and
  «Tus casas». This replaces points 2 to 4 and the desktop below.
- **Reuses:** `PageHeader`, `.metric-grid`, `.card`, and `SetupSteps` (022) laid out as a
  horizontal checklist.
- **New:** `AttentionList`, `ArrivalsList`, `StepsProgress`.
- **Roles:** an invitado sees no «Este mes» tile and no payout step.
- **Phone:** tiles 2 × 2, then the lists stacked.
- **Desktop:** four tiles in a row; «Llegadas y salidas» (two thirds) next to «Por hacer» (one
  third); steps full width.
- **Conflicts:** C1.

#### H3 Propiedades
- **Route:** `/{locale}/properties` (kept).
- **Shell:** Host · **Today:** *Changed*. The list becomes a card grid with the guide state and the
  plan. The grid was built in 032a; the plan pill and «Plan de este mes» with each house's plan in
  034a ([specs/034-plans-billing](../../specs/034-plans-billing/spec.md)). Since 034b an owner with a
  card can always add a house and picks its plan, and a house's page shows its plan.
- **Structure:**
  1. «Propiedades» and «Nueva propiedad».
  2. Search «Buscar por nombre o zona».
  3. Chips: Todas (4), Guía sin terminar (1).
  4. Property cards: photo, name, zone · rooms, «Guía publicada» or «Guía al 60 %», plan pill.
  5. «+ Agregar propiedad · A mano o con Excel».
  6. «Plan de este mes»: USD 20, «2 Pro · 1 Business · 1 Free», «Respuestas: 212 de 450», «Ver
     plan ›».
- **Changed by the founder on 2026-12-15 (V1):** the search and the chips show only with more than 6
  houses, and a house without a cover photo gets a short band in place of the photo (FD 16).
- **Reuses:** `PropertyList` data, cover thumbnails (016), the list search, badges.
- **New:** `PropertyCard`, `AddTile`, `PlanSummaryCard`, `FilterChips`.
- **Phone:** one column; the add tile and the plan card after the list.
- **Desktop:** a three-column grid, as drawn.
- **Conflicts:** C1, C11, C13.

#### H4 Nueva propiedad
- **Routes:** `/{locale}/properties/new` (hub), `/new/blank` (A mano), `/new/csv` (accepts .xlsx
  and .csv; can be renamed `/new/excel` with a redirect).
- **Shell:** Host · **Today:** *Changed*. Five options become two (§6). The file review gains the
  guide basics.
- **Structure:**
  1. «Propiedades ›» and «Nueva propiedad».
  2. «A mano»: Empezar.
  3. «Con la plantilla de Excel» («Una fila por casa: Wi-Fi, horarios, acceso, dirección y
     reglas»): Descargar plantilla, Subir archivo.
  4. «Revisión del archivo · casas-colibri.xlsx»: Casa, Wi-Fi, Horarios, Código, Estado (Lista /
     Se crea sin código).
  5. «Crear 3 propiedades» and «Lo que falte se completa después en la guía».
  6. «¿Tienes más de 10 casas? El equipo de Guidesk te ayuda a cargarlas».
- **Template columns:**
  - The access columns: método de acceso, with the four values plus «portón y caja»; código de
    portón; código de caja.
  - The address columns: provincia, cantón, distrito, otras señas and código postal.
  - A map link or coordinates for the pin.
  - Today's `CSV_COLUMNS` (`packages/domain/src/properties/csv.ts`) have a street, city, region
    and postal code, with no access columns and no pin.
  - The review's «Código» column checks that a keybox or gate method has its code.
- **Codes in the file:** the codes travel in the uploaded file. The import stores them as locked
  fields and never keeps them in plain values. The error file leaves the code columns empty, as it
  already does for calendar links.
- **Removed (Q5):** «Leer el anuncio» moves into H6's AI help. «Duplicar» and the PMS import
  are removed with their routes (§6).
- **Reuses:** option cards (017 hub), `BlankProperty`, `CsvImport`, `CsvReview`, `ImportRun`.
- **New:** `LedgerTable` review columns; each check pairs a mark with text. «A mano» (`/new/blank`)
  gets `AddressFields` and the `MapPicker` (C16).
- **Phone:** the options stacked; the review as stacked rows.
- **Desktop:** two option cards side by side, the review table below.
- **Conflicts:** C1, C3, C16 · **Questions:** Q5, Q16, Q18, Q20.

#### H5 Propiedad
- **Route:** `/{locale}/properties/{propertyId}` (kept), plus the property tabs.
- **Shell:** Host · **Today:** *Changed*. The overview gains the property tabs and «Estadía de hoy»
  with the benefits code.
- **Structure:**
  1. «Propiedades ›», the name and the plan pill.
  2. Tabs: Resumen, Guía, Vista previa, Estadías, Extras, Compartir, Ajustes.
  3. Photo; check-in and check-out; Wi-Fi; «Acceso: caja de llaves · •••• Ver»; «Dirección escrita
     y pin en el mapa»; «Editar datos de la casa ›».
  4. Guía: «Publicada · 12 bloques · 92 %», «Falta: contacto urgente», «Editar guía».
  5. «Enlace de la propiedad»: link, Copiar, QR.
  6. «Estadía de hoy»: dates · channel · guests, «Código de beneficios LF-7K3Q», «Ver estadía ›».
  7. «Este mes en Casa Colibrí»: aperturas, preguntas respondidas, compras en la red, ₡ ganados.
- **Changed by the founder on 2026-12-15 (V1):** on the phone, while a stay is active, «Estadía de
  hoy» goes right after the tabs and the house's name, before the photo and the facts. The desktop
  keeps it in the side column.
- **On the phone, since 2026-12-16:** «Guía», «Este mes» and «Enlace de la propiedad» come before
  «Calendarios» and «Próximas estadías» (`visual-review.md` H5).
- **Moved by the founder on 2026-12-16:** «Calendarios» and «Próximas estadías» leave Resumen for
  the house's calendar (`/calendar?propertyId=`), under the month; «Estadía de hoy» stays.
- **Redesigned 2026-12-16 (founder):** no side column. The header (small cover, back link, name, the
  guide's state and the plan; «Ver como huésped» on a desktop), one notice (what a published guide
  lacks or has unpublished; until it is published, «Primeros pasos»), «Estadía de hoy», «Este mes»
  and «Compartir la guía» as equal cards, and one «Datos de la casa» card with the plan. This
  replaces points 1 and 3 to 7 above and the two phone notes.
- **Tab routes:**

  | Tab | Route |
  |---|---|
  | Resumen | this page |
  | Guía | `/guide` (H6) |
  | Vista previa | `/guide/preview` (H7) |
  | Estadías | `/calendar?property=` (H8) |
  | Extras | `/properties/{id}/extras` |
  | Compartir | `/share` (H11) |
  | Ajustes | `/properties/{id}/settings` (Q2) |

- **Ajustes tab (Q2):** the property's plan, the extras channel override, and «Quitar
  propiedad». House data is not here: it lives in «Editar datos de la casa».
- **«Editar datos de la casa»:** a form page at `/properties/{id}/details` (the 017 *Form*
  template, 40rem), with a back link to Resumen. It holds:
  - the check-in and check-out times;
  - Wi-Fi;
  - the access method with its codes;
  - the «Nota de check-in» (Q14): one short note that G1's check-in card shows, such as «La caja
    está junto al portón verde.» (proposal: up to 200 characters). It is public on the property
    link like the rest of the card, so it warns when it contains a saved access code, as H6 does
    for the steps (Q15);
  - the written address (provincia, cantón and distrito from lists, otras señas, and the código
    postal filled from the distrito, Q16) and the map pin.
- **Reuses:** `PropertyFacts`, `PropertyCover`, `RestrictedValues` with step-up for «Ver»,
  `CopyButton`, the 017 two-column property layout, `.metric-grid`; today's facts form and
  locked-field editor for the codes.
- **New:** `PropertyTabs`, `TodayStayCard` (with `BenefitsCode` inline), `GuideStatusCard`,
  `HouseDataForm` with `AccessMethodField`, `AddressFields` and `MapPicker` (§5.2).
- **Roles:** an invitado sees the access code covered and cannot show it, and sees no ₡ ganados.
- **Phone:** the tabs; one column in the order photo, facts, guide, link, today, month.
- **Desktop:** two columns, as drawn.
- **Conflicts:** C10, C16 · **Questions:** Q2, Q14, Q16, Q18, Q20.

#### H6 Constructor de la guía
- **Route:** `/{locale}/properties/{propertyId}/guide` (kept), as a two-pane builder. The block
  editor keeps `/guide/sections/{sectionId}` as its phone route.
- **Shell:** Host · **Today:** *Replaced*. Today's guide page is a checklist and section list with
  sub-pages (interview, uploads, versions, translations, locked fields). It becomes the block
  builder.
- **Structure:**
  1. «Casa Colibrí · Guía» and «92 % completa · cambios sin publicar»; Vista previa, Publicar.
  2. Left, «Bloques · arrastra para ordenar»:
     - «Bienvenida y check-in» (fija, siempre arriba): the check-in steps with photos, which G1
       opens through «Ver los pasos con fotos ›». It holds the steps only; the note in G1's card
       is house data (Q14);
     - block rows with handle, thumbnail and name, with hints like «falta 1 dato». A shared block
       also says «Compartido · 3 casas» (Q3);
     - «+ Agregar bloque».
  3. Right, «Editando: Piscina»:
     - background photo with Cambiar;
     - Nombre and Texto;
     - «Agregar al bloque»: Video, Pasos, Fotos, Documento;
     - «Ayuda con IA · 18 de 30 este mes»: Entrevista ›, Leer el anuncio ›, Borrador ›;
     - «No se descuenta de las respuestas del chat»;
     - «Compartir con otras propiedades» (Q3; the pages doc describes it and does not draw it).
- **Changed by the founder on 2026-12-15 (V1, FD 19):** the editing pane's order is photo, name,
  «Agregar al bloque», «Ayuda con IA», what guests ask and is still missing, then the block's
  content. A new item takes the focus where it was added.
- **«Más» menu (Q4):** in the builder header, next to Vista previa: Versiones, Traducciones and
  Datos protegidos. Each opens today's sub-page (`versions`, `translations`, `locked-fields`)
  restyled, with a back link to the builder. The host edits the English text in Traducciones.
  Uploads have no page of their own: files go into the block through «Agregar al bloque».
- **Shared blocks (Q3, answered on 2026-12-08).** The host decides per block whether it is shared
  with other houses of the account, for example the house rules or recycling. Editing a shared
  block in one house changes it in every house that uses it.
  - **In the editor:** a «Compartir con otras propiedades» switch. On, it lists the account's
    houses with checkboxes (this house checked and fixed) and «Todas las casas, también las
    nuevas». Above the fields, a line says «Compartido con 3 casas: los cambios se ven en todas».
    «Hacer una copia solo para esta casa» ends the sharing for this house and keeps the text as
    a normal block.
  - **Limits:** the fixed «Bienvenida y check-in» block cannot be shared, because its steps
    belong to one house. A shared block cannot hold a locked field (today's rule), which matches
    Q15. Each house places the shared block in its own order. An account has up to 50 shared
    blocks (today's `MAX_SHARED_BLOCKS`).
  - **Today's model (spec 003, FR-057–FR-062) fits.** A shared block is today's workspace-level
    shared block, with its own items, draft and published snapshot. A house left unticked is
    today's *exclude*. «Hacer una copia» is today's *override*. «Todas las casas, también las
    nuevas» is today's default, where every house inherits every shared block. One change: a
    block shared with chosen houses must not reach a new house. Proposal: a per-block «also new
    houses» flag, and when it is off, a new house starts with that block excluded. Today's
    compare view and «reset to shared» are not drawn; v1 drops them (proposal).
  - **Publishing and versions:** Publicar in any house also publishes the shared block's draft.
    The publish dialog names the other houses («También se publica en Casa Mango y Casa Ceiba»).
    Today's fan-out job (`shared-block.publish`) gives every published guide that uses the block
    a new version, without publishing that guide's own drafts. Each house's Versiones shows that
    version as «Bloque compartido actualizado».
  - **Translations:** as today, a shared block is written in Spanish and English and the
    `guide.translate` job fills the other language. The translation is shared too, so every
    house shows the same English text. It is edited in Traducciones of any of those houses.
  - **The guide:** G2 renders a shared block like any other block, with no label for guests.
  - **The old page:** the «Contenido compartido» menu entry is removed, and `/shared-content`
    redirects to `/properties` (proposal).
- **Reuses:**
  - the drag handle and keyboard reorder (022);
  - `SectionEditor` and `TextItemEditor`, within the 130 KB editor budget;
  - `MediaUpload` and `Uploads`;
  - `Interview` (022), and the listing extraction as «Leer el anuncio»;
  - `PublishDialog`, and the 011 usage style for the counter.
- **New:** `BlockList`, the `BlockEditor` layout, `AiHelpCard`, the add-to-block chips,
  `SharedBlockControl` (Q3) and the «Más» menu (Q4). The fixed block has no drag handle, cannot be
  deleted and cannot be shared. Its editor opens with «Pasos» already added and links to «Editar
  datos de la casa» for the times, the method, the codes and the check-in note.
- **Phone:** the block list first; a block opens the editor page with a back link; Publicar in a
  bottom action row.
- **Desktop:** two panes, the list at 22rem and the editor fluid, as drawn.
- **Conflicts:** C1, C2, C13 · **Questions:** Q3, Q4, Q5, Q14, Q15.

#### H7 Vista previa
- **Route:** `/{locale}/properties/{propertyId}/guide/preview` (kept).
- **Shell:** Host · **Today:** *Changed*. It adds the three view cases, the language pills and the
  test chat.
- **Structure:**
  1. «Casa Colibrí · Vista previa» and «Muestra los cambios sin publicar».
  2. «Ver como»: Huésped durante su estadía, Cualquiera con el QR de la casa, Huésped que ya se
     fue (the founder's names of 2026-12-16): radios beside the phone on a desktop, a select on a
     phone.
  3. Idioma: Español, English.
  4. «Probar el chat»: question, answer and source chip; «Escribe una pregunta de prueba». These
     questions do not count against the plan's reply cap. They have a small cap of their own
     (Q10; proposal: 30 a day per account).
  5. The phone preview. The stay-link case shows the access codes as the guest sees them. The
     property-link and out-of-stay cases show the method only.
- **Reuses:** `GuidePreview` (the `@guidesk/ui` renderer), option radios, the segmented control,
  and `AssistantTestPanel` (007) as the base of the test chat.
- **New:** `PreviewModes`, `TestChat` (the test panel restyled with bubbles in the guide's chat
  style; the inbox bubble styles go away with the inbox).
- **Phone:** controls first, then the preview full width without a frame; the test chat in a sheet.
- **Desktop:** controls and test chat on the left, the phone frame on the right, as drawn.
- **Questions:** Q10.

#### H8 Estadías y calendario
- **Route:** `/{locale}/calendar` (kept; the menu label becomes «Estadías»). Also
  `/calendar/stays/{stayId}` (kept, used on phones), a «Nueva estadía» form and a «Calendarios
  iCal» dialog.
- **Shell:** Host · **Today:** *Changed*. The 018 timeline gains the Calendario / Lista switch, an
  inline stay panel, the benefits code with Extender, and the iCal dialog with export (n9).
- **Structure:**
  1. «Estadías»; «Calendarios iCal»; «Nueva estadía».
  2. Calendario | Lista.
  3. «‹ 8 al 21 de diciembre ›».
  4. Timeline rows per house, with bars showing channel · guests (and «Directa, creada en
     Guidesk»).
  5. The stay panel:
     - «Casa Colibrí · 8 al 14 de diciembre», guests and times, «Airbnb · importada por iCal»;
     - Enlace de estadía: Copiar, WhatsApp, Correo, «Abre el código de acceso en la guía»;
     - Código de beneficios: LF-7K3Q, «Vale hasta…», Extender, «hasta 30 días más»;
     - «Airbnb sincronizado hace 12 min».
- **Reuses:** `CalendarView` timeline, `StaysList`, `StayView`, `StayForm`, `CalendarFeeds`,
  `StayMessageDialog`, the segmented control.
- **New:** `StayDetailPanel`, `ExtendCodeControl` (a date up to 30 days past check-out),
  `IcalDialog` (import feeds and the export URL).
- **WhatsApp (Q19):** «WhatsApp» in the stay panel, which sends the stay link, is the compact
  `WhatsAppButton`, the same button as every other WhatsApp action.
- **Phone:** the timeline scrolls sideways (`.calendar-scroll`); a bar opens the stay page.
- **Desktop:** the timeline with the panel under it, as drawn.
- **Conflicts:** C1, C2, C4, C10 · **Questions:** Q19.

#### H9 Preguntas sin respuesta
- **Route:** `/{locale}/questions` (new). It replaces the unanswered list in analytics and the
  inbox's role.
- **Shell:** Host · **Today:** *New*.
- **Structure:**
  1. Title and «Lo que el chat no supo…».
  2. Chips: Pendientes (4), Resueltas.
  3. «Todas las propiedades ▾».
  4. Question cards: the question; house · time · «se le pidió escribirte por Airbnb»; a reason
     pill (Sin información / Tope de respuestas); Responder.
  5. An open card: «Agregar la respuesta a la guía»; a Bloque select; the answer; «Guardar en la
     guía»; Descartar; «Se agrega al bloque y se publica».
- **Reuses:** the `UnansweredList` data, the toolbar, `.card`, selects.
- **New:** `QuestionCard` (closed, open, saving, saved, discarded), `FilterChips`, `StatusPill`
  (reason).
- **Phone:** one column; the open card full width.
- **Desktop:** a 52rem list.
- **Conflicts:** C1, C3, C11.

#### H10 Extras y pedidos
- **Route:** `/{locale}/extras` (new; `/requests` redirects here) and `/{locale}/extras/catalog`.
- **Shell:** Host · **Today:** *Changed*. Requests lose the payment states (013) and become approve
  or reject. The per-property catalog moves under this page.
- **Structure:**
  1. «Extras»; tabs Pedidos, Catálogo por propiedad.
  2. «Por aprobar (3)»: cards with name, price, house · date · channel, the guest's note, Aprobar,
     Rechazar (with a reason), «hace 20 min»; collapsed cards with «Ver ›».
  3. «Ver aprobados y rechazados ›».
  4. Side cards:
     - «Cómo te llegan · Cambiar»: the WhatsApp number and the email;
     - «Este mes»: 12 pedidos, 8 aprobados · 1 rechazado, ₡148 000 aprobados;
     - «Guidesk no cobra ni comisiona los extras…».
- **Reuses:** the `RequestsScreen` card grid (017), `PropertyExtras`, `ExtraForm`, `ExtrasCard`.
- **New:** `ReasonDialog` (reject), `ChannelSettingsCard`.
- **Phone:** the tabs; side cards under the list.
- **Desktop:** the list (two thirds) and the side (one third).
- **Conflicts:** C1, C3, C10.
- **Redesigned 2026-12-16 (founder):** no side column; tabs «Pedidos» and «Lo que ofreces»; «Este
  mes» as one strip, «Por aprobar» and «Historial», one row per request and per extra. The rules are
  in spec 032a, FR-028 to FR-034.

#### H11 Compartir y material impreso
- **Route:** `/{locale}/properties/{propertyId}/share` (kept). The PDF replaces `/share/poster`.
- **Shell:** Host · **Today:** *Changed*. QR, poster and platform message exist today. It adds the
  table tent, the TV image, the PDF and «Pedir impresión».
- **Structure:**
  1. «Casa Colibrí · Compartir» and «Así llega la guía al huésped…».
  2. «Enlace de la propiedad»: Copiar; «El enlace de estadía está en cada estadía».
  3. «Mensaje sugerido para Airbnb»: Español · English; «Copiar mensaje»; «Pégalo en los mensajes
     programados de Airbnb».
  4. «Material impreso»: previews of the table tent («Guidesk te da la bienvenida») and the
     «Imagen para la TV».
  5. «QR de la guía · Para pegar en la casa · Descargar QR».
  6. «Descargar PDF para imprimir».
  7. «Primeros socios · Guidesk te lo imprime y te lo lleva · Pedir impresión ›».
- **Changed by the founder on 2026-12-15 (V1, FD 25):** the link's card with «Copiar enlace» goes
  first; the reminder to schedule the message is a line in the message's card, not a banner.
- **Redesigned 2026-12-16 (founder, spec 038 FR-022 to FR-027):** «Enlace de la casa» with its QR in
  view and the rarer actions in «…», then «Enlaces por estadía», then «Mensaje para cada reserva»
  with numbered steps per platform. This replaces points 1 to 3 and 5.
- **Reuses:** `ShareScreen`, `CopyButton`, the QR endpoints, the 017 two-column share layout.
- **New:** `PrintKit` (previews and the PDF), the print request action.
- **Phone:** one column.
- **Desktop:** two columns, as drawn.
- **Conflicts:** C1.

#### H12 Ganancias y datos de pago
- **Route:** `/{locale}/earnings` (new). The payout data form opens as a dialog. Replaces
  `/settings/payouts`.
- **Shell:** Host · **Today:** *New*. Administrator only: hidden from the invitado's menu, and the
  route answers with a no-access view.
- **Structure:**
  1. «Ganancias» and «Tu parte de lo que tus huéspedes compran en la red»; «Diciembre 2026 ▾».
  2. Tiles: Generado este mes (₡12 800 · 24 compras), Próximo pago (₡9 400 · el 31 de diciembre),
     Pagado en 2026 (₡42 000 · 4 pagos).
  3. «Compras de tus huéspedes»: Fecha, Casa, Comercio, Compra, Tu parte, Estado (Comercio aún no
     paga / Por pagar el 31 dic / Pagado el 4 dic); «Ver todas ›».
  4. «Datos de pago»: «SINPE Móvil · 8••• ••34», «Guardado cifrado · también acepta IBAN»,
     «Cambiar ›».
  5. «Cómo se paga»: the rules.
- **Changed by the founder on 2026-12-15 (V1, FD 26):** a share under the minimum names the month it
  passes to, «Pasa a enero», here and in A6.
- **Reuses:** `.metric-grid`, `.data-table`, `StepUpDialog` (changing payout data), the masked
  display from today's `PayoutsView`.
- **New:** `LedgerTable` (host mode), `PayoutDetailsForm` (IBAN or SINPE Móvil, encrypted),
  `StatusPill` for payout states.
- **Phone:** tiles stacked; the ledger as stacked rows.
- **Desktop:** as drawn.
- **Conflicts:** C3, C20.

#### H13 Analítica
- **Route:** `/{locale}/analytics` (kept), with the property and period filters.
- **Shell:** Host · **Today:** *Changed*. Escalation, autonomy and Explore metrics go away; the
  network section is added.
- **Structure:**
  1. «Analítica»; «Todas las propiedades ▾ · Últimos 30 días ▾».
  2. «Valor de la guía»: Aperturas por reserva, Preguntas respondidas %, Preguntas sin respuesta.
  3. «Aperturas de la guía por día»: a line chart.
  4. «Red de comercios»: Compras, Ventas en la red, Ahorraron, Tus ganancias.
  5. «Comercios donde más compran tus huéspedes»: bars.
- **Redesigned 2026-12-16 (founder, spec 038 FR-028 to FR-031):** house and period beside the title;
  four tiles (opens, stays that opened it, questions answered, earnings); one chart card; the topics
  beside the network and the extras. An invitado sees the network's purchases in the fourth tile.
  This replaces points 1 to 5.
- **Reuses:** `AnalyticsView`, `.metric`, `BarList`, the period segmented control.
- **New:** `DailyLineChart` (inline SVG, with a table alternative for screen readers).
- **Roles:** an invitado sees no «Tus ganancias».
- **Phone:** tiles 2 × 2; the chart full width.
- **Desktop:** as drawn.
- **Conflicts:** C24.

#### H14 Ajustes
- **Route:** `/{locale}/settings` (replaced). The sub-pages `/settings/account`, `/security` and
  `/security-log` are kept.
- **Shell:** Host · **Today:** *Replaced*. The settings hub of icon cards becomes one page with
  three cards; plan, assistant and members fold into it. Built in 032c; the plan per house, the
  total and the reply cap of the mix in 034a. 034b adds the card (added and changed on the gateway's
  page), a plan list per house for the owner, the month's estimate and the unpaid months.
- **Structure:**
  1. «Ajustes» and «Asistente, plan, equipo, cuenta y seguridad».
  2. Asistente:
     - Tono: Cercano / Formal;
     - Instrucciones;
     - Contactos: contacto urgente, correo de la casa;
     - Idiomas de la guía;
     - «El chat responde solo con la guía…».
  3. Plan por propiedad:
     - «USD 20 al mes» and a plan per house;
     - «Respuestas de IA: 212 de 450 este mes» with a bar;
     - «Tarjeta •••• 4242 · Cambiar».
  4. Equipo: «+ Invitar»; members with their role; the note on what an invitado can do (no access
     codes, no Ganancias).
  5. Cuenta and Seguridad: two rows under the three cards, linking to the existing pages (Q6).
     The workspace name and logo move into Cuenta, and `/settings/workspace` redirects there.
- **Reuses:** assistant settings (007, without autonomy), `PlanView` and the usage banner,
  `MembersSettings`, `AccountSettings`, `SecuritySettings`.
- **New:** `PlanPerPropertyList` (mixed plans), `CardOnFileRow` (n8), the tone segmented control.
- **Phone:** cards stacked.
- **Desktop:** two columns, as drawn.
- **Redesigned 2026-12-16 (founder):** a list of seven sections in two groups, each its own page with
  one row per setting; from 1024 px the list stays beside the section. Contacts and who to notify
  leave Asistente for «Contactos y avisos», and «Espacio de trabajo» leaves Cuenta. This replaces
  points 1 to 5, the phone and the desktop above; see specs 032c FR-011 to FR-018 and 036a FR-016 to
  FR-018 and FR-032.
- **Conflicts:** C1 · **Questions:** Q6.

### Provider panel

#### P1 Entrada
- **Routes:** `/{locale}/provider/sign-in` and `/{locale}/provider/welcome` (the first time).
- **Shell:** Auth panel, provider variant; the welcome uses the provider shell · **Today:** *New*,
  reusing the auth forms.
- **Structure, sign-in:**
  1. «Guidesk para comercios».
  2. «Entra a tu panel · Con el correo que registró Guidesk».
  3. Google, passkey, «o con tu correo», «Enviarme un código».
  4. «¿Tu comercio aún no tiene acceso?…».
  5. «Se abre en el navegador, sin instalar nada».
- **Structure, first time:**
  1. Business name, category · zone, «Activo en la red».
  2. «Tu oferta en la red»: 10 % de descuento al huésped, its condition, «Según tu contrato con
     Guidesk». No commission rate (founder decision, 2026-12-10).
  3. «En caja, así funciona»: three steps.
  4. Notice «Registra cada compra · Si no, la primera vez recibes un aviso y la segunda sales de la
     red».
  5. «Ponla en la pantalla de inicio».
  6. «Empezar a validar».
  7. The tab bar.
- **Changed by the founder on 2026-12-15 (V1, FD 30):** on the welcome, «Empezar a validar» comes
  before the home-screen instructions.
- **Reuses:** `SignInForm`, `VerifyCodeForm`, `ConsentLine`.
- **New:** `OfferCallout` (provider summary), `HowItWorksSteps`, `Notice`, and `InstallCard` in
  its shortcut variant. «Ponla en la pantalla de inicio» adds a home-screen shortcut that opens in
  the browser, not an installed app (Q13).
- **Phone:** as drawn.
- **Desktop:** a centered 28rem panel for sign-in; a 36rem column for the welcome.
- **Conflicts:** C1, C2, C3, C9, C12 · **Questions:** Q13.

#### P2 Validar código
- **Route:** `/{locale}/provider` (the Validar tab) and `/{locale}/provider/validate/{code}` (the
  result). The guest's QR encodes `/v/{code}`, which redirects to the result. The merchant scans it
  with the phone's own camera; the panel has no scanner (C17). If that browser is not signed in,
  the merchant signs in and comes back to the result.
- **Shell:** Provider · **Today:** *New*.
- **Structure, scan** (live doc, after C17):
  1. «Validar código · Soda La Choza».
  2. «Escanea con la cámara del teléfono»: «Apunta la cámara al QR del huésped y toca el enlace:
     el código se valida aquí», with a still drawing of a phone and a QR. The page does not use
     the camera.
  3. «o escribe el código»: the field and Validar.
  4. «Si no es válido»: «LF-2M9P · No es válido · Venció el 3 de diciembre: sin descuento».
  5. «Solo sirve para descuentos y puntos; no abre la puerta ni muestra el nombre».
- **Structure, result:**
  1. Check mark, «Código válido» and the code.
  2. Rows: Vale hasta, Casa en, «Reserva aquí» (only when there is one).
  3. «Sin el nombre del huésped».
  4. «Aplica tu oferta en caja…».
  5. «Registrar la compra».
  6. «Validar otro código».
  7. «Si no registras, queda en Compras como validado sin registrar».
  8. At a souvenir shop, also «Canjear puntos».
- **Reuses:** the single code-field pattern (uppercase, mono).
- **New:** `ScanHint` (the camera instructions, an inline SVG drawing), `CodeEntry`,
  `ValidationResult` (valid, expired, not found, not yet valid, network error), a booking hint
  row.
- **Phone:** as drawn.
- **Desktop:** a centered 28rem column.
- **Conflicts:** C1, C2, C3, C17 · **Questions:** Q13.

#### P3 Registrar compra
- **Routes:** `/{locale}/provider/validate/{code}/purchase` and the Compras tab
  `/{locale}/provider/purchases`.
- **Shell:** Provider · **Today:** *New*.
- **Structure, register:**
  1. «‹ Registrar compra».
  2. Código: «LF-7K3Q · Válido hasta el 14 dic», read only.
  3. «Monto total, antes del descuento» in ₡.
  4. «Con tu 10 %, el huésped paga ₡16 200».
  5. «Foto de la factura»: thumbnail, «Foto tomada · 12:40 p. m.», «Tomar otra».
  6. «Guidesk guarda la hora y la ubicación». The location is required (C18).
  7. «Registrar compra».
  8. «El huésped gana 1 punto por cada ₡1 000».
- **Changed by the founder on 2026-12-15 (V1, FD 31):** on the saved page, «Validar otro código» is
  the main button and «Ver en Compras» the secondary one. A purchase kept on the phone has no second
  banner there; the page turns into «Compra registrada» once it is sent.
- **Location (C18):**
  - At the first purchase, the panel asks for the location once, with a one-line reason.
  - If the permission is denied, or the location is unavailable or times out, «Registrar compra»
    is blocked. A `Notice` explains how to turn location on in iOS and in Android, with
    «Reintentar». The amount and the photo stay filled in.
  - A computer at the cash desk without location services cannot register a purchase. The panel
    is used on the phone.
  - Today the portal sends `geolocation=()` on every route, so the provider's purchase routes need
    `geolocation=(self)` (§5.4).
- **Without signal (Q11, answered on 2026-12-08):** «Guardar y enviar al volver la conexión».
  - The code is validated online first (P2). If the signal drops after that, «Registrar compra»
    keeps the purchase on the phone: the amount, the invoice photo, the device time and the
    location (still required, C18; the phone's GPS works without data).
  - The form ends with «Guardada en el teléfono · Se envía sola al volver la conexión con el panel
    abierto», not «Compra registrada».
  - The panel sends it on its own while it is open. §4.1 has the design and the limits.
- **Structure, Compras tab:**
  1. «Compras · Hoy, 12 de diciembre».
  2. «Compra registrada · LF-7K3Q · ₡18 000 · 12:40 p. m. · El huésped ganó 18 puntos».
  3. «Corregir · Hasta 30 min después».
  4. «Validados sin registrar»: «LF-9QX2 · Validado a las 10:05 a. m. · Registrar ›».
  5. «Registradas hoy · 3»: code, amount, time · con factura.
  6. «Total de hoy ₡50 300». No commission (founder decision, 2026-12-10).
  7. «Por enviar · 2» (Q11), only when purchases wait on this phone: code, amount, the time it was
     made, and «Enviar ahora». A sent purchase moves to «Registradas hoy».
- **New:**
  - `PurchaseForm` with `InvoicePhotoInput` and `LocationGate`.
  - `PurchaseQueue` and `OfflineQueueBanner` (Q11).
  - `PurchaseRow` and `PendingValidationRow`.
  - The correction window, shown as text with the time left.
  - Day totals.
- **Phone:** as drawn.
- **Desktop:** two columns: the success notice and pending items on the left, today's list and
  totals on the right.
- **Conflicts:** C2, C18 · **Questions:** Q11, Q17.

#### P4 Canjear puntos
- **Route:** `/{locale}/provider/validate/{code}/redeem` (souvenir shops only).
- **Shell:** Provider · **Today:** *New*.
- **Structure, choose:**
  1. «‹ Canjear puntos · Tienda Colibrí · LF-7K3Q».
  2. «Puntos disponibles 120 puntos · Vale hasta el 14 dic».
  3. «Catálogo acordado con Guidesk»: photo, name, points, a checkbox, «No alcanza».
  4. «2 souvenirs · 80 puntos · Quedan 40».
  5. «Canjear 80 puntos».
  6. «Al confirmar, entrega los souvenirs».
- **Structure, done:**
  1. «Canje registrado · LF-7K3Q · 80 puntos».
  2. The items, and «Le quedan 40 puntos».
  3. Notice «Entrega los souvenirs al huésped · Guidesk lo reconoce en el estado de cuenta del
     comercio», with no amount (founder decision, 2026-12-10).
  4. «Validar otro código».
  5. «¿También compró algo? Registrar una compra con su 5 % ›».
- **New:** `RedeemChecklist` (checkbox cards, disabled «No alcanza»), a running summary,
  `ValidationResult` (done state).
- **Phone:** as drawn.
- **Desktop:** the catalog as a two-column grid; the summary sticks at the side.
- **Conflicts:** C1, C2.

#### P5 Estado de cuenta
- **Routes:** `/{locale}/provider/statement` and `/{locale}/provider/statement/history` (Meses
  anteriores).
- **Shell:** Provider · **Today:** *New*.
- **Structure, this month:**
  1. «Estado de cuenta · Soda La Choza · diciembre 2026».
  2. «Total a pagar del mes, hasta hoy ₡14 300 · Se cobra al cerrar el mes» (the commissions
     minus the souvenir credits; «Guidesk te paga» when negative).
  3. Tiles: Compras 14, Ventas con Guidesk ₡286 000.
  4. «Compras registradas»: date · code, amount, «Factura ›». No commission column.
  5. «Ver las 14 compras ›».
  6. «¿Una compra mal registrada? Avísale a Guidesk».
- **Structure, Meses anteriores:**
  1. Month cards: «Noviembre 2026 · Pagado», Compras 19, A pagar ₡21 450, «Pagado el 4 dic por
     SINPE Móvil», «Factura electrónica ›».
  2. «Cómo se cobra».
  3. «Tiendas de souvenirs · Los canjes se descuentan de tu cobro».
- **Roles (founder decision, 2026-12-10, replacing Q7):** Estado is the Dueño's only, and so is
  «Meses anteriores». The Caja has no Estado tab and sees no commission or amount owed anywhere;
  the API refuses Estado to a Caja. No page shows a commission rate, a commission per purchase,
  the credits as their own figure or the split between Guidesk and the host.
- **Late purchases (Q11):** a purchase sent late from the offline queue counts in the month it
  was made. If that month's statement is already closed, it goes into the next one with a note.
- **Reuses:** `.metric`.
- **New:** `LedgerTable` (provider mode), `MonthStatementCard`, `InvoicePhotoViewer`.
- **Phone:** as drawn.
- **Desktop:** the summary and month history on the left, the purchases table on the right.
- **Conflicts:** C2, C3, C20 · **Questions:** Q7.

#### P6 Reservas
- **Routes:** `/{locale}/provider/bookings` and `/{locale}/provider/bookings/{bookingId}`. The
  WhatsApp link `/r/{shortId}` lands on the booking after sign-in, keeping the return URL.
- **Shell:** Provider · **Today:** *New*.
- **Structure, a new booking:**
  1. «‹ Reserva nueva · Llegó por WhatsApp hoy a las 3:05 p. m.».
  2. «13 dic · 7:00 p. m.», 4 personas, the note, Código LF-7K3Q, «Vale hasta 14 de diciembre».
  3. «Sin el nombre del huésped».
  4. Confirmar, «Proponer otra hora», «No hay espacio».
  5. «El huésped ve tu respuesta en su guía…» and «Si no respondes antes de la hora, queda como sin
     confirmar».
- **Structure, the tab:**
  1. «Reservas · Soda La Choza · 12 de diciembre».
  2. «Por responder (1)»: «Responder ›».
  3. «Próximas»: Confirmada / «Propuesta: 1:00 p. m.».
  4. «Pasadas sin compra»: «Confirmada, sin compra registrada»; «Vinieron: registrar» and «No
     llegaron».
  5. «Guidesk ve las reservas confirmadas que no terminaron en compra».
- **New:** `BookingResponse` and `ProposeTimeSheet`, `BookingRow`, `PastBookingCard` (leads to the
  `PurchaseForm`).
- **Buttons (C4):** «Confirmar» is the main action, «Proponer otra hora» second, and «No hay
  espacio» quiet danger. Any button that opens WhatsApp is a `WhatsAppButton`: white on
  `#008069` (Q19).
- **Location (C18):** «Vinieron: registrar» registers a purchase, so it needs the location like P3.
- **Phone:** as drawn.
- **Desktop:** the list on the left; the chosen booking on the right (master-detail).
- **Conflicts:** C1, C2, C3, C4, C18 · **Questions:** Q19.

### Admin portal

All admin routes sit under `/{locale}/admin` and use the admin frame (§4.2).

#### A1 Resumen
- **Route:** `/{locale}/admin` · **Today:** *Built in spec 033a* ([specs/033-admin-rest](../../specs/033-admin-rest/spec.md)). It replaces the founder's report commands.
- **Structure:**
  1. «Resumen» and «La red en La Fortuna · diciembre 2026, al día 12».
  2. Tiles: Compras del mes 96, Ventas en la red ₡2 450 000, Comisiones ₡122 500, Comercios en la
     red 13 de 14.
  3. «Pendientes», each with a count and a sub-line: Cobros vencidos de noviembre, Avisos de
     códigos, Facturas por revisar, ¿Falta una compra?, Comercios que no registran.
  4. «Ventas por comercio · diciembre»: bars for the top four and «Otros 9 comercios».
  5. «Para hosts ₡49 000 · Guidesk ₡73 500 antes del costo de los canjes».
- **Reuses:** `.metric-grid`, `BarList`, `AttentionList` (from H2).
- **Phone:** tiles 2 × 2, then Pendientes, then the bars.
- **Desktop:** as drawn: tiles in a row, then Pendientes and the bars side by side.
- **Conflicts:** C24.

#### A2 Comercios y ofertas
- **Routes:** `/{locale}/admin/businesses`, `/admin/businesses/{id}` and `/admin/businesses/new`.
  **Today:** *New*.
- **Structure:**
  1. «Comercios y ofertas»; «Nuevo comercio».
  2. Chips: Todos 14, Activos 12, Avisados 1, Fuera 1.
  3. The list: name, category, status.
  4. The detail:
     - name and status; «Comida · La Fortuna · contrato firmado el 2 dic»;
     - Dirección, Horario, Redes y fotos, and Reservas («WhatsApp · hora y personas»);
     - the offer card: «Oferta: 10 % de descuento al huésped», «Comisión de Guidesk 3 %», «Parte
       del host 2 %», «El comercio paga 5 %», and the condition;
     - «Accesos al panel · + Agregar»: email and role (Dueño / Caja);
     - «Mandar aviso» and «Sacar de la red».
- **Changed by the founder on 2026-12-15 (V1, FD 33 to 35):** the detail's order is the offer,
  «Accesos al panel», Dirección, Horario, Redes y fotos, Reservas and Historial. «Horario» is one
  line with equal days grouped: «Lun–Vie 08:00–17:00 · Sáb 09:00–13:00 · Dom cerrado».
- **New:**
  - `MasterDetail` layout.
  - `BusinessForm`: category, zone, address (`AddressFields` and `MapPicker`, shared with H5),
    hours, photos, social links, and the booking fields.
  - `OfferEditor`: percentages, checked so the parts add up.
  - `AccessList`: one access per email, with a role.
  - Status actions with a confirmation dialog.
- **Phone:** the list, then the detail as a page.
- **Desktop:** master-detail, as drawn.
- **Conflicts:** C3, C11, C16, C23 · **Questions:** Q16, Q18, Q20.

#### A3 Catálogo de souvenirs
- **Route:** `/{locale}/admin/souvenirs` · **Today:** *New*.
- **Structure:**
  1. «Catálogo de souvenirs» and «Nuevo souvenir»; «Lo que el huésped ve en puntos…».
  2. The table: Souvenir, Tienda, Puntos, Costo acordado, Canjes, Estado (Activo / Pausado).
  3. «Canjes de diciembre hasta hoy: 18 · costo para Guidesk ₡49 500».
  4. «Pagos a tiendas».
  5. «Reglas de los puntos».
- **New:** `LedgerTable` (admin mode), `SouvenirForm` (dialog).
- **Phone:** stacked rows; the two cards below.
- **Desktop:** as drawn.
- **Conflicts:** C3, C20.

#### A4 Compras y auditoría
- **Route:** `/{locale}/admin/purchases`, with the tab routes `/warnings`, `/invoices`, `/missing`
  and `/all`. **Today:** *Built in specs 033a and 033b*
  ([specs/033-admin-rest](../../specs/033-admin-rest/spec.md),
  [specs/033b-staff-corrections](../../specs/033b-staff-corrections/spec.md)), with «Levantar
  pausa» on a paused business's warning, and staff corrections, cancellations and reversals.
- **Structure:**
  1. Tabs: Avisos (3), Facturas por revisar (6), ¿Falta una compra? (2), Todas las compras.
  2. «Avisos de códigos · Solo avisan: nadie suspende el código».
  3. Warning cards: code, the rule, the businesses; «Ver compras ›»; «Marcar revisado».
  4. A reviewed card: «Revisado: familia de 6, estadía de 12 días».
  5. «Café Volcán: 4 validados y 1 reserva sin compra ›».
  6. Side, «Factura por revisar»:
     - business · code, date · amount, and the photo;
     - «Monto en la foto ₡17 500 ✓» and «Ubicación En el comercio ✓». Every purchase has a
       location (C18). The check compares it with the business's pin;
     - «Factura correcta» and «Pedir aclaración»;
     - «Le llega al comercio por correo».
  7. **A purchase sent late (Q11):** both times, «Hecha 12:40 p. m. · Llegó 3:15 p. m.», and a
     «Llegó tarde» flag when it arrived more than 2 hours after it was made (proposal). A device
     time before the validation, or after the arrival, is flagged too. Flags only ask for a
     review; nothing is rejected on its own.
  8. The «¿Falta una compra?» tab lists the guests' reports from G6 (Q8).
  9. **Staff changes (033b):** a live purchase's panel offers «Corregir monto» (the new amount
     and a reason, with «Comisión ₡6 000 → ₡600 · Puntos del huésped por esta compra 75 → 7»
     before saving) and «Anular compra» (a reason); both ask for the passkey and email the
     owners. «Cambios de Guidesk» lists each change, newest first, with the reason, who and when.
     «Todas las compras» has a «Compras · Canjes» switch; a redemption's panel lists its souvenirs
     and offers «Revertir canje» («Le devuelve 30 puntos al huésped»), then «Revertido por
     Guidesk».
- **New:** `AuditWarningCard` (with a note dialog for «Marcar revisado»), `InvoiceReviewPanel`
  (zoomable photo, checks paired with text), `MissingPurchaseItem`; in 033b `CorrectDialog` and
  `RedemptionPanel`.
- **Phone:** the tabs and the list; the invoice review as a page.
- **Desktop:** two columns, as drawn.
- **Conflicts:** C2, C10, C18 · **Questions:** Q8, Q11.

#### A5 Cobros a comercios
- **Route:** `/{locale}/admin/collections` · **Today:** *New*. 034b adds «Empezar a cobrar los
  planes»: the first month the host plans are charged, with a note and the passkey.
- **Structure:**
  1. «Cobros a comercios»; «Noviembre 2026 ▾»; «Estados de cuenta enviados el 1 de diciembre ·
     vencen el día 10».
  2. Tiles: Comisiones · 13 comercios ₡318 400; Cobrado · 10 comercios ₡279 900; Vencido · 2
     comercios ₡25 400.
  3. The table: Comercio, Comisión, Canjes, Total, Estado (Pagado el 3 dic / Guidesk le paga /
     Vencido and «Recordar ›»).
  4. «Ver los 13 comercios ›»; «Exportar para contabilidad».
  5. «Recordatorios»: «Correo el día 11 y el 15; después, llamada».
  6. «Factura electrónica»: «Espera la entidad legal (OQ-01)».
- **New:** `LedgerTable` (with negative totals), `MarkPaidDialog` (date, method), the reminder
  action, a CSV export.
- **Phone:** stacked rows.
- **Desktop:** as drawn.
- **Conflicts:** C3, C14, C20.

#### A6 Pagos a hosts
- **Route:** `/{locale}/admin/payouts` · **Today:** *New*.
- **Structure:**
  1. «Pagos a hosts»; «Pago del 31 de diciembre ▾»; «A 45 días hábiles de cada compra…».
  2. Tiles: Listo para pagar · 12 hosts ₡68 400; Espera a un comercio ₡6 200; Menos de ₡5 000 · 4
     hosts ₡7 300.
  3. The table: Host, Datos de pago (masked), Compras, Monto, Estado (Listo / Espera a Café Volcán /
     Pasa a enero / Faltan datos and «Pedir datos ›»).
  4. «Ver los 12 hosts listos ›».
  5. «Exportar lista para el banco» and «Marcar como pagados».
  6. «Guidesk paga por transferencia o SINPE…».
- **New:** a bank-list export; a batch «Marcar como pagados» with step-up and confirmation; the
  request-data action.
- **Phone:** stacked rows; the actions in a bottom row.
- **Desktop:** as drawn.
- **Conflicts:** C3, C14, C20.

#### A7 Cuentas y planes
- **Route:** `/{locale}/admin/accounts` · **Today:** *New*. It replaces the plan, top-up and demo
  commands. Built in 027 (US6); 034a gives each house its plan, the volume prices per account
  (Pro and Business), the plan for houses past the 2 Free ones and the custom reply cap, in one
  save. 034b adds «Tarjeta falló» and «Sin tarjeta» with a filter, and the account's card and
  charges with «Reintentar» and «Condonar».
- **Structure:**
  1. «Cuentas y planes» and «42 cuentas · 118 propiedades»; «Buscar cuenta o correo».
  2. The table: Cuenta, Casas, Planes, Respuestas del mes, Estado (Al día / Llegó al tope / Tarjeta
     falló / Demostración).
  3. «Ver las 42 cuentas ›».
  4. «Recarga de respuestas»: «Casa Lapa llegó a 50 de 50»; +50, +100, «Otra cantidad»; «El precio
     de las recargas está por definir».
  5. «Límites y herramientas»: Ayuda con IA por propiedad (30 al mes), Precio por volumen (Editar
     ›), Cuenta de demostración (Crear ›).
- **Changed by the founder on 2026-12-15 (V1, FD 39):** the list filters by state, «Todas», «Tarjeta
  falló» and «Llegó al tope», so the accounts with no replies left stand out.
- **New:** `TopUpControl`, a volume-price dialog, the demo-account action, the plan `StatusPill`.
- **Phone:** stacked rows; the cards below.
- **Desktop:** as drawn.
- **Conflicts:** C3, C20.

### Public pages

> The founder approved W1–W3 on 2026-12-08, with the proposals drawn in them: «Ver una guía de
> ejemplo» and the footer line in W1, and «sin mensualidad ni costo de entrada» and the form
> fields in W2. The partners are still reviewing the whole pages doc. W3 stays a draft for the
> lawyer (OQ-35).

#### W1 Inicio
- **Route:** `/{locale}` (kept) · **Shell:** Public · **Today:** *Changed*. Today's page is the 023
  apple.com-style home.
- **Structure:**
  1. Header: Cómo funciona, Planes, Para comercios, ES | EN, Entrar, Empezar gratis.
  2. Hero:
     - «Para hosts de casas de alquiler en La Fortuna»;
     - «Tu casa, siempre lista para responder.», with a paragraph;
     - «Empezar gratis» and «Ver una guía de ejemplo»;
     - «Gratis hasta 2 propiedades, sin tarjeta»;
     - a phone showing the guide with the Benefits card.
  3. «Cómo funciona»: three steps.
  4. «Lo que recibe tu huésped»: four items.
  5. «Planes · El plan se elige por casa y se puede combinar»: Free, Pro, Business, and «Todos los
     planes incluyen…».
  6. The example strip «tu huésped compra ₡30 000…».
  7. Footer: links, «No está afiliado a Airbnb, Booking ni Vrbo», Español | English.
- **Reuses:** the 023 glass bar, hero, phone frame, steps, compare-table plans
  (`lib/public/plans.ts` with the new plans), footer, `GUIDESK_DEMO_GUIDE_URL`.
- **New:** new screenshots of G1 and G4 (WebP, 390 × 932, as in 023).
- **Phone:** one idea per screen.
- **Desktop:** 023 widths.
- **Budget:** the LCP must stay the hero text.
- **Conflicts:** C22.

#### W2 Para comercios
- **Route:** `/{locale}/businesses` (new) · **Shell:** Public · **Today:** *New*.
- **Structure:**
  1. Hero: «Para comercios de La Fortuna»; «Clientes nuevos que llegan con un código.»; a
     paragraph; «Quiero sumarme»; «Empezamos con 10 a 15 comercios…»; a phone showing G5.
  2. «Cómo funciona en caja»: three steps.
  3. «Lo que pagas» and «Lo que recibes».
  4. «Las reglas de la red».
  5. «Quiero sumarme»: Nombre del comercio, Categoría, Tu nombre, WhatsApp o correo, «¿Algo que
     debamos saber?», Enviar, «El equipo de Guidesk te escribe».
  6. Footer.
- **New:** `JoinForm`: a server action that emails the team. No third-party form service; rate
  limited; consent line.
- **Conflicts:** C12, C22.

#### W3 Privacidad y términos
- **Routes:** `/{locale}/privacy` and `/{locale}/terms` (kept) · **Shell:** Public · **Today:**
  *Changed*: the texts are updated for the network, still drafts for the lawyer (OQ-35).
- **Structure:**
  1. «Privacidad y términos» and «Borrador para la revisión legal (OQ-35) · actualizado el…».
  2. «Política de privacidad», 9 points, and «Términos de uso», 9 points, side by side.
  3. The note on where they are linked from.
  4. Footer.
- **Reuses:** `LegalDocument`.
- **Text (Q17, accepted on 2026-12-08):** the privacy text says four things:
  - G1's «Pedir Uber» and map links open other apps with the house's location, but only when the
    guest taps them;
  - the business's location is saved with each purchase (C18);
  - Google Maps is a subprocessor for the G1 and G5 map and the pin pickers (§5.4);
  - a purchase registered without signal waits on the business's phone, with its invoice photo
    and location, until it is sent (Q11).
- **Phone:** the two columns stack, privacy first.
- **Desktop:** two columns, as drawn.
- **Conflicts:** C22 · **Questions:** Q17.

---

## 4. New shells and shell changes

### 4.1 Provider panel shell (new)

- **Where:** `apps/portal`, route group `app/[locale]/(provider)/provider/*` with its own layout
  `ProviderShell`.
- **Why the portal, not the guide app:** it already has the passwordless sign-in (Google, passkey,
  email code), next-intl, the CSP nonce and the budget checks. The guide app has no sign-in.
- **Look:** phone first, in the guide's iOS look. Piedra page (`--color-surface`), white grouped
  cells (`--color-bg`), large titles, pill buttons, glass bars. The provider uses it at the cash
  desk with one hand, like the guest.
- **Phone (under 1024 px):**
  - A top bar with the business name (one line, ellipsis rule for compact chrome) and the
    category · zone on a second line.
  - A glass bottom tab bar with four tabs, each a line icon and a label:
    - **Validar** (qr), the default tab;
    - **Reservas** (calendar);
    - **Compras** (bag);
    - **Estado** (coin), for a Dueño only (founder decision, 2026-12-10).
  - Four columns keep the Spanish labels whole at 320 px, as the host bar already shows.
  - Sub-pages (P3, P4, a booking) show a back link and keep the tab bar.
- **From 1024 px:**
  - A 15rem left rail with the same four entries (the host sidebar pattern), the business at the
    top and the account at the bottom.
  - Content up to 52rem. Validar stays a centered 28rem task column.
  - Compras, Estado and Reservas use two columns (summary and list, or master and detail).
- **No install (Q13, after C17).** The panel stays a browser page, as the definition says («sin
  instalar nada»). On iOS, a link from the camera opens in Safari, not in an installed web app,
  and the two keep separate storage. «Ponla en la pantalla de inicio» (P1) adds a shortcut that
  opens Validar in the browser, so the shortcut and the camera links share one sign-in.
- **Deep links:** `/v/{code}` (the guest's QR, opened by the phone's camera) and `/r/{shortId}`
  (the WhatsApp booking link) keep their return URL through sign-in.
- **Location:** the panel asks for the location at the first purchase. Registering a purchase is
  blocked without it (C18).
- **Offline purchase queue (Q11, answered on 2026-12-08).** The founder wants «Guardar y enviar al
  volver la conexión».
  - **What stays online.** The panel needs the network to open, and the code is always validated
    online first (P2). The queue covers only the register step (P3, and «Vinieron: registrar» in
    P6): the signal drops after the validation, before or while the purchase is sent.
  - **What is kept.** The validation id that the server issued, the code, the amount, the invoice
    photo, the device time and the location, all captured when the merchant taps «Registrar
    compra». The location is still required (C18). The photo is downscaled before it is stored
    (proposal: a long edge of 1600 px and at most 500 KB).
  - **Where.** IndexedDB in the browser, in a store of the provider panel keyed by the validation
    id, so one validation holds at most one pending purchase. The queue belongs to one phone, one
    browser and one business.
  - **Limits (proposal).** At most 20 pending purchases or 10 MB on one phone. At the limit,
    «Registrar compra» says «Hay 20 compras por enviar: conéctate para enviarlas» and keeps no
    more.
  - **When it sends.** iOS Safari has no Background Sync, so there is no service-worker sync. The
    panel sends while it is open: when a page loads, on the browser's `online` event, and every
    30 seconds while something waits (proposal). It sends one purchase at a time, oldest first.
    The server ignores a second send for the same validation id, so a retry after a lost answer
    is safe.
  - **What the merchant sees.** «Guardada en el teléfono · Se envía sola al volver la conexión con
    el panel abierto» after saving. A banner on every tab, «2 compras por enviar» with «Enviar
    ahora». The Compras tab lists them under «Por enviar». A sent purchase moves to «Registradas
    hoy», announced in a status region.
  - **What the server stores.** The device time (when the purchase was made) and the received time
    (when it arrived), both on the purchase. The guest's points and the 30-minute correction
    window start when it arrives. The statement month follows the device time (P5).
  - **Checks.** A4 shows both times and flags «Llegó tarde» when the purchase arrived more than 2
    hours after it was made (proposal). It also flags a device time before the validation, or
    after the arrival, because the phone's clock may be wrong. Flags only ask for a review. The
    code's validity is judged at the validation, which was online.
  - **Conflicts.** If the same validation was registered from another phone in the meantime, the
    server refuses the queued one. Its row says «Ya se registró desde otro teléfono» with
    «Descartar».
  - **If the phone is wiped.** A purchase still in the queue is lost if the phone is reset, the
    browser data is cleared, or Safari deletes the site's storage after seven days of use without
    a visit. Signing out warns when purchases wait and offers to send them first. The validation
    itself is on the server, so it stays in Compras as «Validado sin registrar» and the merchant
    can register it again online. A4 already sees validations without a purchase.
- **Roles (A2 gives one access per email, as Dueño or Caja; Q7 answered on 2026-12-08):**
  - Both roles get the same four tabs and pages, Estado included, because the pages doc draws one
    panel. Both validate, register, redeem, answer bookings, and correct their own purchase
    within 30 minutes.
  - Owner-only: «Meses anteriores» (closed statements and electronic invoices).
  - Every purchase records who registered it; there is no screen for that in v1.
- **More than one business:** a person with access to two businesses gets the workspace-switcher
  pattern in the top bar.

### 4.2 Admin portal frame (new)

- **Where:** `apps/portal`, route group `app/[locale]/(admin)/admin/*`.
- **Frame:** the host shell components (sidebar, glass bottom bar, page header, skeletons), with an
  `ADMIN_DESTINATIONS` list: **Resumen, Comercios, Souvenirs, Compras, Cobros, Pagos a hosts,
  Cuentas**, in that order.
  - The logo carries an «Admin» pill.
  - The sidebar foot shows «Equipo Guidesk · Admin Guidesk» (the account).
  - There is no workspace switcher.
- **Access:** a Guidesk staff role, separate from workspace roles, checked on the server.
  `StepUpDialog` guards money actions: mark paid, export the bank list, take a business out of
  the network.
- **Phone:** a bottom bar with Resumen, Comercios, Compras and Más (the rest). The admin portal is
  desktop first; on phones, tables become stacked rows.
- **Desktop:** content up to 75rem; master-detail from 1024 px (A2, A4).

### 4.3 Guide changes

- **Tab bar:** Inicio · Benefits · Extras · Chat replaces Home · Extras · Nearby · Ask.
  - Benefits shows when the property's zone has active businesses in the network, during the
    stay and outside it. In a zone with none yet, the tab and G1's Benefits card do not appear
    (Q12, answered on 2026-12-08).
  - Extras shows when the host has visible extras.
  - Chat opens the 023 sheet.
- **Benefits section (new):** G4 `/benefits`, G5 `/benefits/{businessId}`, G6 `/benefits/points`
  and `/benefits/points/redeem`, G9 `/benefits/{businessId}/book`.
- **Benefits code:** it shows during the stay's dates on the property link and the printed QR, not
  only on the stay link.
- **Access codes:** the keybox and gate codes show only on the stay link. The property link shows
  the access method without the code (G1, G8). This keeps today's locked-field rule.
- **Extras › «Mis pedidos y reservas»:** one list at `/extras#mine`, merging host requests and
  business bookings, each with its own status vocabulary (§5, `StatusPill`).
- **One sheet form for both requests:** the extras request (G7) and the WhatsApp booking (G9) share
  `ActionSheetForm`. Each has a page fallback without script, and saves a pending item before
  opening WhatsApp or email.
- **Home:** G1 replaces the quick actions and section rows with:
  - the check-in card;
  - Wi-Fi;
  - «Cómo llegar»: the address with Copiar, Google Maps, Waze and «Pedir Uber»;
  - the Benefits card;
  - the block tiles.

  Apple Maps leaves the guide's map links.
- **Maps:** G1 «Cómo llegar» and G5 show a Google Maps Embed iframe with one pin (C16, Q18, §5.4). G4 stays a list with
  distances, and G6 and G8 keep their links.
- **Brand buttons:** the WhatsApp buttons (G5, G7, G9) and «Pedir Uber» (G1) keep their brands'
  color and logo (C4, C25). WhatsApp uses its dark green `#008069` with a white label (Q19).
- **Emergency:** reachable from every page (the bar control), plus the health center and the host's
  urgent contact.
- **Removed:** Nearby/Explore and the extras payment (§6).

### 4.4 Host side menu

| Today (feature 015/018) | New (pages doc) | Route |
|---|---|---|
| Bandeja (with badge) | **Inicio** | `/home` (H2) |
| Solicitudes | **Propiedades** | `/properties` (H3) |
| Propiedades | **Estadías** | `/calendar` (H8) |
| Calendario | **Preguntas** | `/questions` (H9) |
| Analítica | **Extras** | `/extras` (H10) |
| Contenido compartido | **Ganancias** (administrator only) | `/earnings` (H12) |
| Equipo | **Analítica** | `/analytics` (H13) |
| Ajustes | **Ajustes** | `/settings` (H14) |

- One flat group, in the order above. The sidebar foot keeps the account («Colibrí Rentals ·
  Administrador»).
- The invitado's menu hides Ganancias.
- **Phone bar** (four columns): **Inicio · Propiedades · Estadías · Más**, with the rest under Más
  (Q1, answered on 2026-12-08).
- **Contenido compartido** leaves the menu. Sharing is a choice on each block in H6 (Q3), and
  `/shared-content` redirects to `/properties`.
- `components/shell/destinations.ts` gets the new list; `currentDestination()` maps the new routes,
  and the property sub-pages map to Propiedades.

---

## 5. New shared components

The guide components live in `apps/guide` (guide tokens) and the portal ones in `apps/portal`
(`--color-*`). Code that both need, such as QR rendering and status vocabularies, goes in
`packages/ui` or `packages/domain`. Every component meets the §1.5 constraints; states are
listed so each can be tested and drawn.

### 5.1 Guest guide

| Component | Pages | States and notes |
|---|---|---|
| `BenefitsCode` | G1 (compact cell), G4 (full card), G5 `ShowCodeSheet` (cashier size), G8 (placeholder), G9 (inline line); H5, H8 portal display | **Active**: code, «Válido hasta…». **Extended**: new date. **Not during a stay**: «aparece durante tu estadía». **Expired**: «Venció el…». **Offline**: cached code with its SVG QR. The code is read character by character by screen readers and uses `--text-code` at cashier size. |
| `QrImage` | G4, G5 sheet; H5, H11; printed PDF | An SVG rendered on the server (the existing API QR endpoints), with no client library. Two payloads: the validation URL `/v/{code}` (guest) and the property guide URL (printed). It always has a text alternative (the code or the link). |
| `BlockTile` | G1 | **With photo**: white name over a dark gradient. **Without photo**: white tile, the section line icon in selva oscuro on a `--tile` gray square (V1-06), and the name. The whole tile is one link, at least 44 px tall. |
| `CheckInCard` | G1; H7 preview | The times, the `AccessMethodRow`s, the host's note (the «Nota de check-in» house data field, Q14), and «Ver los pasos con fotos ›» (shown only when the fixed block has steps). **No method set**: times and note only. **No note**: the note line is left out. **Outside a stay**: G8 draws the times as a pair and the method as a muted row. |
| `AccessMethodRow` | G1, G8; H7 preview | One row per method: «Caja de llaves», «Código de portón», «Llaves en persona», «Recepción». **Stay link, keybox or gate**: the code in `--text-code` style at row size, read character by character, with Copiar and the hint «El código solo se ve con el enlace de estadía». **Property link**: the method and «El código se ve con tu enlace de estadía», no code. **Method without code** (in person, reception): the method only. **Gate and keybox**: two rows, each with its own code. **Code missing**: the method only. The code comes from the `LockedField` reveal, never from block text. Copy feedback goes in a status region. |
| `AddressCard` | G1; G8 (emergency variant) | The written address in Costa Rica order (otras señas; distrito, cantón, provincia, código postal), with Copiar. Copiar copies one line in the order of the migration form. **G1**: the hint «Para el formulario de migración». **G8**: «Abrir en el mapa» instead of the hint. **No address**: G1 hides the card and keeps the map pills. |
| `MapPills` + `RideLink` | G1 | **Changed by the founder on 2026-12-15 (GH-3, spec 036b):** three equal gray buttons with logo and name, «Google Maps», «Waze» and «Uber»; the links below stay the same. Before: links, not buttons. **Google Maps** and **Waze** are gray pills that open at the pin, or search the written address when there is no pin. **«Pedir Uber»** is black with the Uber logo, an inline SVG that we host, following Uber's brand guidelines (C25). Its link is Uber's universal link (`https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=…&dropoff[longitude]=…&dropoff[nickname]=…`), built on the server from the pin, with no script. It opens the Uber app, or Uber's mobile site when the app is missing. Uber asks the guest for the pickup, so the guide never asks for the guest's location. **No pin**: «Pedir Uber» is hidden. The link never carries a code. The spec that builds it checks the parameters and the logo rules against Uber's docs of that time. |
| `MapView` (Google Maps Embed) | G1, G5 | An `<iframe>` of the Maps Embed API in place mode at the stored latitude and longitude, with `loading="lazy"`, `referrerpolicy="origin"` and a `title` (the place's name). It is drawn on the server, so it adds no script. It keeps Google's own attribution and «Ver mapa más grande» link, which open Google Maps; nothing is laid over the iframe. **Before it loads**: a placeholder box of the final size (CLS) with the address. **No pin**: no map, only the address and the link pills. **Offline or blocked**: the placeholder stays, and Google Maps, Waze and «Pedir Uber» below still work. The written address is the text equivalent. Never the LCP element. H7 preview shows the placeholder, not the iframe. |
| `WhatsAppButton` (guide and portal) | G5, G7, G9; H8; P6; every other WhatsApp action | A `wa.me` link styled as a pill: the label and the WhatsApp logo glyph in white (`#FFFFFF`) on WhatsApp's dark green `#008069` (4.89:1), and `#075E54` when pressed or hovered (7.67:1) (C4, Q19). The logo is an inline SVG that we host, following WhatsApp's brand guidelines. The light `#25D366` is never behind text. At least 44 px. **Main action** (G9 «Abrir WhatsApp»): full width. **Secondary** (G5 «Reservar por WhatsApp», G7 «Enviar por WhatsApp»): label width. **Compact** (H8 stay panel, P6 rows): label width at row height, still 44 px tall. It keeps its place in the page's order of importance. It is the one button for every WhatsApp action, so they all look the same. The pages-doc mockups stay line wireframes, where it is a green outline; the build uses this button. |
| `WifiCell` | G1 | Network, password and Copiar, with copy feedback in a status region. |
| `CategoryChips` | G4 | Links with `aria-current`. **All**, **one category**, and **empty** («No hay comercios en esta categoría»). |
| `BusinessCard` | G4 | Photo or initials fallback; category · distance; offer line; the souvenir variant shows «y canje de puntos». |
| `OfferCallout` | G5, G9; P1, P2 (provider summary); A2 (`OfferEditor` shows the same text) | The offer and its condition. Emphasis comes from size, not a colored border (C2). |
| `SouvenirGrid` / `SouvenirRow` | G5, G6; P4 (`RedeemChecklist`); A3 (table) | **Affordable**, **«Te faltan N»**, **paused** (hidden from guests). |
| `PointsBalance` | G4 (row), G6; P4 | The number in large type, the rule line, the validity. |
| `ActionSheetForm` (request, booking and missing-purchase variants) | G6, G7, G9 | Closed, open, invalid field, saving, saved (then opens WhatsApp or email), unavailable (outside a stay or code expired), no channel set up by the host. It is a `<dialog>` with a page fallback. Focus moves in and returns; Escape and swipe-down close it. **Missing purchase** (G6, Q8): the business (from the zone's list), the date, the approximate amount and an optional note; saved says «Lo revisamos» and opens no channel. |
| `Stepper` | G9 | −/+ buttons of 44 px with an accessible value; minimum 1, maximum from the business setting. |
| `MyRequestsList` + guide `StatusPill` | G7 | Rows of name, date or detail, and a pill. A rejection shows its reason under the row. |
| `ChannelHandoffCard` | G3 | Airbnb, Booking, Vrbo, or direct (the host's contact). It covers both cases: not in the guide, and cap reached. |
| `HealthCenterCard` | G8 | Name, hours, distance, «Cómo llegar», «Llamar» (a `tel:` link). |
| `InstallCard` | G1; P1 (shortcut variant) | **G1**: **install prompt available** (Android), **iOS instructions sheet**, **hidden** once installed. **P1**: «Ponla en la pantalla de inicio» adds a shortcut that opens the panel in the browser, with no standalone app (Q13). The spec checks that the iOS shortcut opens in Safari, so it shares the sign-in with camera links. |
| `PlaceholderCell` | G8 | The muted "not now" cell with the lock icon (C13). |

### 5.2 Portal (host, provider, admin)

| Component | Pages | States and notes |
|---|---|---|
| `StatusPill` (one vocabulary file shared with the guide) | G7; H3, H4, H9, H12; P1, P2, P3, P5, P6; A2, A3, A5, A6, A7 | Five tones: **neutral**, **waiting** (warning tint), **success** (success tint), **danger** (danger text on danger-bg; staff screens only), **info**. Text always names the state. The mapping is in §5.3. |
| `MetricTile` (extends `.metric`) | H2, H5, H12, H13; P5; A1, A5, A6 | A value, a label and a sub-line, with an optional status pill. **Loading** shows a skeleton of the same size (CLS). **Empty** shows «—» with a hint. |
| `AttentionList` | H2 «Por hacer», A1 «Pendientes» | Rows with a count, a sub-line and a chevron link. **Empty**: «Nada pendiente». |
| `LedgerTable` (statement tables) | H4 review, H12; P3 (day list), P5; A3, A5, A6, A7 | A real `<table>` from 1024 px; stacked label and value rows below it. **Loading**, **empty**, **totals row**, **negative values** (A5), **row action** (Recordar, Pedir datos), **export**. Amounts use `Intl` colón format. |
| `Notice` (extends `.alert`) | P1, P2, P3, P4, P6; A4; H6 (AI help) | Tones: warning, success, info, danger. A tinted fill with an icon, no colored border. Role `status` or `alert` by severity. |
| `FilterChips` / segmented | H3, H9; A2; and `CategoryChips` in the guide | The current chip filled selva with white text (V1-03), the others on `--color-fill`, and a count in the label. |
| `PropertyTabs` (sub-navigation) | H5 (and the pages it links to) | Seven links with `aria-current` (C10). |
| `ScanHint` + `CodeEntry` | P2 | **ScanHint**: «Escanea con la cámara del teléfono» and the two lines under it, with an inline SVG drawing. It never opens the camera, so there is no in-app scanner and no QR decoder (C17). **CodeEntry**: one field that accepts a typed or pasted code and normalizes case and dashes. States: **empty**, **typed**, **checking**, then `ValidationResult`. |
| `ValidationResult` | P2, P3 (Compra registrada), P4 (Canje registrado) | **Valid**, **expired** (with the date), **not found**, **not yet valid**, **done**, **network error** (retry). Announced in a status region. |
| `PurchaseForm` + `InvoicePhotoInput` + `LocationGate` | P3; P6 («Vinieron: registrar») | **Empty**, **amount entered** (shows what the guest pays), **photo taken**, **uploading** (progress), **registered**, **saved on the phone** (no signal after the validation, Q11: «Guardada en el teléfono · Se envía sola…»), **queue full**, **failed** (keeps the amount and photo, retry). The photo uses `<input type="file" accept="image/*" capture="environment">` and is downscaled in the browser before upload, with no library. **LocationGate** (C18): **asking** once, with a one-line reason, at the first purchase; **granted**; **denied**, **unavailable** or **timed out**: «Registrar compra» is disabled and a `Notice` shows how to turn location on in iOS and in Android, with «Reintentar». The amount and the photo stay filled in. A purchase is never saved without a location. |
| `PurchaseQueue` + `OfflineQueueBanner` | P3 (the banner on every provider tab); P6 | The offline queue of §4.1 (Q11), in IndexedDB through the browser API, with no library. **Empty**: nothing shows. **Waiting**: «N compras por enviar» and «Enviar ahora». **Sending**. **Sent**: the row moves to «Registradas hoy», announced in a status region. **Full** (20 purchases or 10 MB): «Registrar compra» explains it. **Refused** (registered from another phone): the reason and «Descartar». **Signing out with purchases waiting**: a warning that offers to send them first. |
| `InvoicePhotoViewer` | P5 «Factura ›»; A4 | A zoomable image in a dialog, with the amount and time as text beside it. |
| `RedeemChecklist` | P4 | Checkbox cards; «No alcanza» is disabled and says why; a running total. |
| `BookingResponse` + `ProposeTimeSheet` | P6 | **Por responder**, **confirmed**, **proposed time**, **no space**, **unconfirmed**, **past without purchase** (Vinieron / No llegaron). |
| `PrintKit` | H11 | Previews of the table tent, the TV image and the QR; «Descargar PDF» (PDF, A4 and letter; the TV image as a 1920 × 1080 PNG); «Pedir impresión». The PDF is built on the server from the same template as the previews (n10 chooses the engine). |
| `PayoutDetailsForm` | H12 | IBAN or SINPE Móvil. The value is masked after saving and needs step-up to change. |
| `HouseDataForm` | H5 «Editar datos de la casa»; H4 (the same fields as template columns) | Times, Wi-Fi, `AccessMethodField`, the «Nota de check-in» (Q14; one short text, proposal: up to 200 characters, with a warning when it contains a saved access code), `AddressFields`, `MapPicker`. **Saved**, **invalid field** (an error by the field and a summary at the top), **saving**. The *Form* template (40rem). |
| `AccessMethodField` | H5 | Radio cards: Caja de llaves, Código de portón, Portón y caja, Llaves en persona, Recepción. A code field shows for each method that needs one. The codes are saved as locked fields (`lockbox_code`, `gate_code`), masked after saving, and need step-up to show. **Invitado**: covered, with no «Ver». |
| `AddressFields` | H5; A2 (the business address, same fields) | Provincia, cantón and distrito as linked selects from a static official list, loaded only on this route. Otras señas is a text area. The código postal is filled from the distrito and can be edited. A preview line shows the address as G1 will print it (Q16). |
| `MapPicker` (Maps JavaScript API; replaces the link-only `MapPinField`) | H4 «A mano», H5 «Editar datos de la casa»; A2 | A Google map with a draggable marker, or a marker placed with one tap or click (WCAG 2.5.7 needs a way that is not a drag). The Maps JavaScript API loads only when the picker opens, with the CSP nonce, outside the route's first-load budget. Shortcuts: «Pegar enlace» (a Google Maps or Waze link, or coordinates, read on our server with no billed Google call) and «Usar mi ubicación» (the browser asks once, for a host standing at the house). Both move the marker. The latitude and longitude also show as text. No Places Autocomplete and no Geocoding in v1: both are billed per request. **No pin yet**, **pin set**, **link not understood**, **location denied** (the shortcut explains it, the map still works), **map unavailable** (script blocked, key error or offline: only the shortcuts and the coordinates). **No pin**: G1 hides the map and «Pedir Uber». |
| `PlanPerPropertyList`, `PlanSummaryCard`, usage meter | H3, H14; A7 | Mixed plans per house; the meter reads «212 de 450» as text, and the bar is decoration. |
| `TopUpControl` | A7 | +50, +100, «Otra cantidad» (a number field); confirmation; the price is still to be defined. |
| `DailyLineChart` | H13 | Inline SVG drawn from data, with a visually hidden data table; no chart library. |
| `MasterDetail` layout | H6, H8; P6; A2, A4 | A list and a detail side by side from 1024 px; under it, the detail is a page with a back link. |
| `ReasonDialog` (confirm with reason) | H10 (reject); A2 (aviso, sacar de la red); A4 (aclaración, revisado) | The reason is required where the guest or business sees it. |
| `TestChat` | H7 | Built on today's `AssistantTestPanel` (007): bubbles in the guide's chat style with the source chip. Its questions do not count against the plan's reply cap; they have their own small cap (Q10; proposal: 30 a day per account). **Cap reached**: «Llegaste al tope de preguntas de prueba de hoy» and the field disabled. |
| `SharedBlockControl` | H6 | The «Compartir con otras propiedades» switch of the block editor (Q3). **Off**: a block of this house only. **On**: the account's houses as checkboxes (this house checked and fixed), «Todas las casas, también las nuevas», and the line «Compartido con N casas: los cambios se ven en todas». «Hacer una copia solo para esta casa» ends the sharing for this house. **Fixed block**: no control. **Block with a locked field**: the switch is disabled with the reason (Q15). **Limit reached** (50 shared blocks): disabled with the reason. The block list shows «Compartido · N casas». |
| `QuestionCard` | H9 | Closed, open, saving, saved, discarded. |
| Shells: `ProviderShell`, `AdminShell` | P2–P6; A1–A7 | See §4.1 and §4.2. |

### 5.3 Status vocabulary (one table, both apps)

| Domain | Waiting | Success | Neutral | Danger (staff only) |
|---|---|---|---|---|
| Guest extras requests (G7, H10) | Pendiente | Aprobado | Rechazado (with reason) | — |
| Business bookings (G7, P6) | Pendiente, Por responder, Propuesta: hora | Confirmada, Vinieron | No hay espacio, Sin confirmar, No llegaron | — |
| Code check (P2) | No válido aún | Código válido | — | Vencido, No existe (provider result) |
| Purchases (P3) | Validado sin registrar | Compra registrada, Canje registrado | Corregida | — |
| Host payouts (H12, A6) | Comercio aún no paga, Por pagar el…, Espera a…, Faltan datos | Pagado el…, Listo | Pasa a enero | — |
| Statements (P5, A5) | Por cobrar | Pagado | Guidesk le paga | Vencido |
| Businesses (A2, P1) | Avisado | Activo | Fuera de la red | — |
| Accounts (A7) | Llegó al tope | Al día | Demostración | Tarjeta falló |
| Guide state (H3, H5) | Guía al N % | Guía publicada | — | — |
| Unanswered reason (H9) | Tope de respuestas | — | Sin información | — |
| Souvenirs (A3) | — | Activo | Pausado | — |

Tones in palette D «Selva» (V1-03), the same pairs in both apps: waiting `#8A5200` on `#FFF2D9` (5.77:1),
success `#1E7B3A` on `#E4F5E9` (4.69:1), neutral `#55555A` on `#EEEEF1` (6.40:1), danger `#C3151B`
on `#FDE8E8` (5.19:1), and info `#0B5CC7` on `#E6EFFD` (5.38:1) for banners. The success green is
not the brand green: it is always a soft pill, never a filled button.

### 5.4 Google Maps (C16, decided 2026-12-08)

The founder wants a drawn map (C16) and chose Google Maps over running our own map stack (Q18). The
guest views use the Maps Embed API and the pin pickers use the Maps JavaScript API. Distances stay
on our server, computed from the stored latitude and longitude, with no Google call.

**Rules it bends, and what each needs.**
- **The design system and §1.5:** no third-party scripts, fonts, images or embeds. Google Maps is
  the one recorded exception, limited to G1 and G5 (an iframe) and the picker routes (a script and
  its fonts).
- **`docs/architecture/performance.md` §2:** "Third-party scripts: none on the guide besides
  essentials". The guide gets an iframe and no script; the script runs only on portal routes.
- **Constitution VII:** a new vendor needs an ADR. Google Maps Platform gets one before n2.
- **Constitution VI:** the spec carries a Security considerations section for the integration.

**Cost.** The figures come from Google's official price list
(<https://developers.google.com/maps/billing-and-pricing/pricing>), last updated 2026-11-19 and
read on 2026-12-08:

| SKU | Used by | Free per month | After the free use |
|---|---|---|---|
| Embed (9C10-8313-F21F) | G1, G5 | Unlimited | No price listed |
| Dynamic Maps (FAF4-3B2D-51B2) | The pickers in H4, H5 and A2 | 10,000 map loads | USD 7.00 per 1,000 up to 100,000, then lower tiers |
| Autocomplete Requests (4EF4-B17C-B31A) | Not used in v1 | 10,000 | USD 2.83 per 1,000 |
| Geocoding (BAC8-4E68-E261) | Not used in v1 | 10,000 | USD 5.00 per 1,000 |

- Google adds up the usage of every project on the billing account each month.
- Hosts and staff open a picker only when they set up or edit a house or a business, so usage
  should stay far under 10,000 loads a month.
- Guards: a daily quota on the Maps JavaScript API and a budget alert in Google Cloud.
- The spec checks the price list again before it builds.

**Account and key.**
- A Google Cloud project with billing turned on. Google asks for a billing account even for free
  use. The founder creates it.
- One API key per stage, kept as a stage secret and passed to the guide renderer and the portal at
  run time. It is restricted two ways:
  - by HTTP referrer, to the portal and guide domains of that stage;
  - by API, to the Maps Embed API and the Maps JavaScript API only.
- The key shows in the page by design, so the restrictions are what protect it.

**Guide (G1, G5).**
- **CSP:** add `frame-src https://www.google.com` on the G1 and G5 responses only. Today
  `apps/guide/src/headers.ts` sends `default-src 'none'` with no `frame-src`. The guest views
  need no script exception: the embed is a lazy iframe, and `frame-src` for its host is the only
  change (Q20).
- **The iframe:** its URL is built on the server
  (`https://www.google.com/maps/embed/v1/place?key=…&q={lat},{lng}&zoom=…&language={lang}`),
  so the guide has no map script.
- **Referrer:** the guide sends `Referrer-Policy: no-referrer`, and a referrer-restricted key needs
  one. The iframe sets `referrerpolicy="origin"`, so Google gets only the guide's origin. The path,
  with the property id or a stay token, never leaves.
- **Location:** the guide keeps `geolocation=()`. The map never asks for the guest's location.
- **Cookies:** Google may set its own cookies inside the frame, and W3 says so (Q17).

**Portal (H4 «A mano», H5 details, A2).**
- **CSP, picker routes only (Q20, answered on 2026-12-08).** The starting point is Google's CSP guide for the Maps
  JavaScript API
  (<https://developers.google.com/maps/documentation/javascript/content-security-policy>),
  updated 2026-11-19 and read on 2026-12-08. On top of the nonce and `'strict-dynamic'` we already
  send, it lists:
  - `'unsafe-eval'` and `blob:` in `script-src`;
  - Google's map hosts in `img-src` and `connect-src`;
  - `frame-src *.google.com`;
  - `font-src https://fonts.gstatic.com` and `style-src https://fonts.googleapis.com`;
  - `worker-src blob:`.

  The founder accepted the exception on these terms:
  - **Per route, never global.** Today `apps/portal/lib/csp.ts` builds one policy. It gains a
    picker variant that `proxy.ts` chooses for the picker routes only: H4 «A mano», H5 «Editar
    datos de la casa» and A2. Every other portal route keeps today's policy.
  - **`'unsafe-eval'` only if needed.** The spec first builds the picker without it. It adds
    `'unsafe-eval'` only if the picker fails without it, and writes down in the spec and the ADR
    that it was needed and what failed.
  - **Narrowed hosts.** It starts from Google's list and narrows the Google hosts to what the CSP
    reports show in staging, such as `maps.googleapis.com` and `maps.gstatic.com`.
  - **Only what the map needs.** No other source rides on the exception.
- **Referrer:** the portal sends `strict-origin-when-cross-origin`, so the key restriction works
  as is.
- **Location:** `apps/portal/next.config.ts` sends `geolocation=()` on every route today. The
  picker routes («Usar mi ubicación») and the provider's purchase routes (C18: P3, and P6
  «Vinieron: registrar») need `geolocation=(self)`. They can use the per-route rule the interview
  already uses for the microphone.

**Privacy (W3, Q17).** Google Maps becomes a subprocessor, next to the Google sign-in we already
use. The text says three things:
- the G1 and G5 map is a Google frame that receives the guide's origin and the place's
  coordinates;
- Google may set cookies in it;
- the pickers send the house's or business's location to Google while a host or staff member
  places the pin.

---

## 6. UI removals and their effect

These follow the definition («Se quita») and the n1 scope. Delete the code where the definition
says so (the copilot); elsewhere remove the UI and keep data only as the spec decides.

| Removed | Screens and routes that disappear | Nav entries that disappear | Effect on the new pages |
|---|---|---|---|
| **Copilot** (deleted: portal, code and data) | `/{locale}/inbox/copilot`; the copilot panel and its policy-check badges | The copilot entry inside the inbox | None. It has no successor. |
| **Conversation inbox** and «Respondo yo» | `/inbox`, `/properties/{id}/conversations`, `/conversations/{id}`; draft cards, reason chips, the alerts banner inside the inbox, `/properties/{id}/assistant` (per-property overrides of autonomy, tone, quiet hours and contacts) | **Bandeja** (sidebar and phone bar, with its badge) | H2 Inicio becomes the landing page. Unanswered questions go to H9. The push opt-in moves to Ajustes › Cuenta (avisos). The autonomy control and quiet hours leave the assistant settings (H14 keeps tone, instructions, contacts and languages). |
| **Explore** (Viator and Civitatis) | Guide: `/explore` and `/explore/{ref}`, experience cards, the commission disclosure pills. Portal: `/properties/{id}/explore`, `/settings/explore`. The Explore clicks in analytics. | Guide tab **Cerca/Nearby**; the Explore card in settings | The Benefits tab takes the slot. Host recommendations become blocks (definition). |
| **Extras payment** and the 10/7/5 % fee | Guide: the pay step, the Paid and Refunded states, the fee disclosure. Portal: `RequestPayment`, `RefundPanel`, `/settings/payouts` (gateway payout accounts), the fee rows in the plan page. | The payouts card in settings | G7 and H10 become request and approval only. H12 replaces the payout page with network earnings and payout data. The payments module is kept for plan billing (n8). |
| **Apple Maps link** (G1 change, 2026-12-08) | The Apple Maps row of the 023 directions sheet and of `mapLinks()` | — | G1 keeps Google Maps and Waze and adds «Pedir Uber». Without those apps installed, the links open the providers' websites |
| **Agent role** | The «Agente» label in team and invitations | — | It becomes «Invitado» (H14), with no access codes and no money. |
| **Not drawn in the pages doc** (decided with Q3–Q6 on 2026-12-08) | `/shared-content` (Q3: sharing moves into the H6 block editor); `/settings/integrations` (Beds24 and Hostex, off; with PMS removed by Q5, n1 can delete it); `/properties/new/listing` (Q5: «Leer el anuncio» moves into H6's AI help), `/new/duplicate` and `/new/pms` (Q5: removed); the guide sub-page `uploads` (Q4: files go inside the block); `/settings/workspace` (Q6: merged into Cuenta); `/properties/{id}/analytics` (covered by the H13 filter); `/share/poster` (replaced by the PDF) | **Contenido compartido**, **Equipo** (it moves into H14), **Solicitudes** (it becomes Extras) | The guide sub-pages `versions`, `translations` and `locked-fields` stay, reached from H6's «Más» menu (Q4). The routes listed here are removed in n1 or n7, with a redirect where there is a successor. |

For every removed route: delete it from `apps/portal/bundle-budget.json`, `lighthouserc.json` and
`lighthouserc.guide.json` (`/es/shared-content` and the guide's `/explore` URL; the extras detail
page stays as the request form's fallback) and from the e2e and axe specs. Add a redirect where a route has a successor (`/requests` → `/extras`,
`/inbox` → `/home`, guide `/explore` → `/benefits`, `/shared-content` → `/properties`,
`/settings/workspace` → `/settings/account`, `/properties/new/listing`, `/new/duplicate` and
`/new/pms` → `/properties/new`, `/guide/uploads` → `/guide`).

---

## 7. Conflicts and open questions

**Everything here is decided.** By 2026-12-08 the founder had answered C1–C25 (C3 got no answer,
so its proposal stands) and Q1–Q20. Nothing in §7 is open.

### 7.1 Where a mockup and the design system disagree

The structure never changes. Each case proposed a visual adaptation and asked the founder a
question. The founder answered all 25 on 2026-12-08:
- 19 cases are accepted as proposed. C3 got no answer, so its proposal stands.
- C4, C16, C17, C18 and C25 were decided differently.

The «Treatment» column is now what gets built. Since V1-03 (palette D, 2026-12-14) and V1-08
(2026-12-15), «terracota» in this table reads as the selva green and «piedra» as the grays of §1.1.

| # | Pages | The mockup shows | The design system says | Treatment (as decided) | Decision, 2026-12-08 |
|---|---|---|---|---|---|
| **C1** | All | Blue for primary actions, links, chosen chips, the current tab, send buttons and source chips; most buttons outlined | Terracota is the only action color (023). One filled primary pill per screen; secondary pills on a gray fill; links in `--color-link`, underlined; blue only for the focus ring | Map blue to the brand: the main action becomes a filled terracota pill; other actions become gray pills; chevron links «… ›» become text links; the current tab gets terracota text. The only exceptions are the WhatsApp and Uber buttons (C4, C25) | Accepted |
| **C2** | G1, G2, G4–G9; H6, H8; P1–P6; A4 | Cards with colored outlines: blue for highlights, amber for warnings, green for success, red for emergency | 023 cards have no border; color only on actions; statuses are tinted fills with text; emergency is the only red surface in the guide | Highlight cards (code, Benefits, «Tu descuento», AI help) become white cells where size and weight give the emphasis. Warning cards get a warning-bg fill and icon; success cards a success-bg fill with a check; emergency keeps the danger-bg fill | Accepted |
| **C3** | G7; H3, H4, H9, H12; P1–P6; A2–A7 | Pills colored freely: blue «Aprobado» and «Confirmada», red «Rechazado», green «Activo» and «Pagado», amber «Avisado» and «Faltan datos» | Status pills by meaning (017): waiting = warning, done = success, closed = neutral; text always | Use the five tones of §5.3. A guest-facing rejection is neutral with its reason (no red in front of the guest); red only for staff alerts (Vencido, Tarjeta falló) | No answer: the proposal stands |
| **C4** | G5, G7, G9; P6 | WhatsApp-green buttons («Reservar por WhatsApp», «Abrir WhatsApp», «Confirmar») | Color only for actions, in terracota; no third-party brand assets | **A recorded exception to the single action color (§1.5).** Every button that opens WhatsApp keeps the WhatsApp green and the WhatsApp logo. The logo is an inline SVG that we host, and the button follows WhatsApp's brand guidelines. The button is WhatsApp's dark green `#008069` with a white label and logo (4.89:1), and `#075E54` when pressed (Q19). The light `#25D366` is never behind text. The order of importance does not change. In G9, «Abrir WhatsApp» is the main action. In P6, «Confirmar» comes first, «Proponer otra hora» second and «No hay espacio» third, as quiet danger. Any P6 button that opens WhatsApp is a `WhatsAppButton` | **No.** WhatsApp keeps its green and logo: white on `#008069` (Q19) |
| **C5** | G1, G8 (bar) | A red-outlined «Emergencias» pill in the bar | 023 moved Emergency to a red phone icon in the bar, plus a red «Emergencias» row at the end of the home | Keep the 023 icon, with the accessible name «Emergencias», on every page. The home gets the red row after the Benefits card or after the tiles. Same reach, quieter look | Accepted: the red 023 icon stays |
| **C6** | G1 | Photo, then name and zone; the check-in card, Wi-Fi and «Cómo llegar» inline; no quick actions | 023 home: the name over the photo with a gradient; round quick actions open Wi-Fi and directions sheets | Keep the G1 content and order. Draw the name over the photo as in 023; drop the round quick actions, because G1 shows their content inline | Accepted: the name goes over the photo (023) |
| **C7** | G1 | Block tiles in two columns with a background photo | 023 home: grouped rows with line icons | The definition decided tiles. Treatment: 12 px radius, a dark gradient and white name, a 4:3 ratio, an icon fallback without photo; three columns on desktop | Accepted |
| **C8** | G3 | The chat as a full page with the tab bar visible and «Chat» current | 023: a near full-screen sheet on phones, a centered panel on desktop | Keep the 023 sheet: the same content, closes back to where the guest was, and the tab bar stays below it | Accepted: the chat stays a sheet (023) |
| **C9** | H1, P1 | Six separate boxes for the email code | Design system: one code field (paste, screen readers, `one-time-code`) | One field drawn as six slots (letter-spacing and a slotted background), still a single input | Accepted |
| **C10** | H5, H8, H10; A4 | Underlined text tabs | 017 segmented control for tabs | Segmented control for two to four tabs (H8 Calendario/Lista, H10, A4, H9 chips). For H5's seven property tabs: an underlined sub-navigation with a terracota underline on desktop, scrolling sideways on phones (the same exception as the plans table) | Accepted |
| **C11** | G4; H3, H9; A2 | Filter chips outlined in blue when chosen | 017: a piedra track, the chosen chip white with a terracota edge | The 017 segmented look for every filter chip | Accepted |
| **C12** | G4; P1; W1, W2 | Numbered steps in blue circles | 023 removed numbered colored circles | Plain numbers in muted bold beside each step, or a grouped list | Accepted |
| **C13** | G8; H3 (add tile); H6 (add block) | Dashed outlines for placeholders and "add" tiles | Flat surfaces; a 1 px border only where it separates | G8 placeholders as muted cells with a lock icon (`LockedField` look). "Add" tiles as piedra tiles with a plus icon and a terracota label | Accepted |
| **C14** | A5, A6 | KPI numbers colored green, red or amber | Color never alone; tiles show numbers in text color | Numbers in text color, a status pill under each label | Accepted |
| **C15** | A1–A7 | The text «Guidesk» with an outlined blue «Admin» pill | The inline SVG logo (LCP lesson); neutral pills | The logo plus a neutral «Admin» pill (disclosure tokens) | Accepted |
| **C16** | G1, G4, G5, G6, G8; H4, H5; A2 | Distances («1,2 km»), and «dirección con su punto en el mapa» for businesses (A2) and houses (H5) | No third-party scripts or images, so no embedded map | **A drawn map.** `MapPicker` in H4 (A mano), H5 («Editar datos de la casa») and A2: drag the pin or tap to place it; «Pegar enlace» and «Usar mi ubicación» stay as shortcuts. A read-only `MapView` with one pin in G1 «Cómo llegar» and in G5. G4 stays a list with distances computed on the server. G8 and G6 keep their links. Built with Google Maps (Q18, §5.4): the Embed API in the guide, the Maps JavaScript API in the pickers. The CSP changes per route only (Q20): the picker routes get what the Maps JavaScript API needs, with `'unsafe-eval'` only if the picker fails without it, and G1 and G5 get only `frame-src` for the embed host | **No.** A drawn map, with Google Maps (Q18 and Q20 answered) |
| **C17** | P2 | A live camera viewfinder in the page | No third-party scripts; 175 KB per route; text LCP | **Only the phone's own camera.** The panel has no scanner of its own: no `BarcodeDetector` and no QR decoder. P2 says «Escanea con la cámara del teléfono» and keeps the typed short code. The QR encodes the `/v/{code}` URL, and the camera opens it in the phone's browser on the P2 result. If that browser is not signed in, the merchant signs in and comes back to the result | **«Solo cámara del teléfono».** It changes Q13 |
| **C18** | P3, P6; A4 | «Guidesk guarda la hora y la ubicación»; A4 checks «Ubicación: En el comercio ✓» | Browser location needs a permission prompt on the cashier's phone | **Location is required.** The panel asks once, with a one-line reason, at the first purchase. If permission is denied or the location is unavailable, registration is blocked. The panel shows how to turn location on (iOS and Android) and a «Reintentar» button. A4 always has a location. W3 says that the business's location is saved with each purchase (Q17) | **«Exigir ubicación»** |
| **C19** | G7, G9 | G9 drawn as its own page with a back arrow; the G7 form drawn inline above the list | 023 uses bottom sheets for short tasks; links work without script | Each keeps a URL (deep link, back, no-script fallback) and opens as a bottom sheet (phones) or a dialog (desktop) when the script runs | Accepted |
| **C20** | H4, H12; P3, P5; A3, A5, A6, A7 | Wide tables in a desktop window | 017 chose stacked cards on phones over tables | `LedgerTable`: a real table from 1024 px, stacked rows below | Accepted |
| **C21** | All | Small page titles | 023 large titles (34 px guide, 28–34 px portal) | Keep the 023 scale | Accepted |
| **C22** | W1, W2, W3 | The language picker in the header; plans as three cards; bordered step cards; privacy and terms side by side | 023: the language in the footer; plans as a compare table; no card borders; two legal routes | Keep the drawn order and content in 023 components: compare-table plans, steps without borders. Keep the drawn ES \| EN in the header, because the approved page shows it there, and keep Español \| English in the footer. W3 as one page shown at both routes with anchors | Accepted: plans as the 023 comparison table |
| **C23** | G5; A2 | Instagram and TikTok as pills | No third-party brand assets | Text links with the external icon, no logos | Accepted |
| **C24** | H13; A1 | Blue bars and a blue line | Bars are decoration next to text numbers (010) | The existing `BarList` style and a terracota line with text values | Accepted |
| **C25** | G1 | «Pedir Uber» drawn as a pill beside Google Maps and Waze | No third-party scripts or brand assets; links out are fine | **A recorded exception, of the same kind as C4.** «Pedir Uber» uses the Uber logo and black, following Uber's brand guidelines. The logo is an inline SVG that we host, and the button is a plain deep link with no script. Google Maps and Waze stay gray pills. **Changed on 2026-12-15 (GH-3):** the three are equal gray buttons with logo and name | **No.** Uber keeps its logo and black |

### 7.2 Gaps the pages doc leaves open

The founder answered all of Q1–Q20 on 2026-12-08. Fifteen answers accept the proposal. Q18 and
Q19 pick one of the options laid out. Q3, Q11 and Q14 change the proposal. §3–§8 follow the
answers.

| # | Pages | Question | Answer |
|---|---|---|---|
| **Q1** | Host shell | Which destinations go in the four-column phone bar? | **Answered on 2026-12-08: accepted.** Inicio · Propiedades · Estadías · Más, with the rest under Más (§4.4) |
| **Q2** | H5 | What is in the property's «Ajustes» tab (not drawn)? | **Answered on 2026-12-08: accepted.** The property's plan, the extras channel override, and remove property. House data lives in «Editar datos de la casa» on Resumen |
| **Q3** | H6; G2 | Does shared content (`/shared-content`) stay? | **Answered on 2026-12-08: changed.** «Decidir si el bloque se comparte con otras propiedades». Sharing stays, as a choice on each block instead of a page of its own. In H6 the host turns on «Compartir con otras propiedades» and picks the account's houses, for example for the house rules or recycling. Editing a shared block in one house changes it in every house that uses it. It maps onto today's shared blocks (spec 003). H6 has the mapping and how the guide, translations and versions treat a shared block; §5.2 has `SharedBlockControl`. The «Contenido compartido» menu entry is removed, and `/shared-content` redirects to `/properties` |
| **Q4** | H6 | Where do versions, translations, locked fields and uploads live in the block builder? Where does the host edit the English text? | **Answered on 2026-12-08: accepted.** A «Más» menu in the builder header (Versiones, Traducciones, Datos protegidos). The English text is edited in Traducciones. Uploads go inside the block («Agregar al bloque») |
| **Q5** | H4 | Do «Leer el anuncio», «Duplicar» and «PMS» leave the add-property page? | **Answered on 2026-12-08: accepted.** «Leer el anuncio» moves into H6's AI help (drawn). Duplicate and PMS are both removed (PMS integrations are off) |
| **Q6** | H14 | How are Cuenta and Seguridad reached (described, not drawn)? Does the workspace page merge into Cuenta? | **Answered on 2026-12-08: accepted.** Two rows under the three cards link to the existing pages. The workspace name and logo merge into Cuenta |
| **Q7** | P5, §4.1 | Does the Caja role see Estado? | **Answered on 2026-12-08: accepted.** Yes: Dueño and Caja get the same four tabs. «Meses anteriores» is for the Dueño only. **Changed on 2026-12-10 by the founder («Solo el total a pagar del mes»):** Estado is the Dueño's only; the Caja's panel has no Estado tab. **Changed again on 2026-12-21 by the founder (spec 039 FR-081):** Estado shows the commission, its rate and each purchase's commission, never Guidesk's or the host's part; still the Dueño's only |
| **Q8** | G6; A4 | What does «¿Falta una compra?» ask the guest? | **Answered on 2026-12-08: accepted.** A sheet: the business (from the list), the date, the approximate amount and an optional note. It reaches A4 |
| **Q9** | G2 | Is the block video an upload only (no YouTube or Vimeo embeds, which are third-party)? | **Answered on 2026-12-08: accepted.** Upload only. The host uploads the video, which plays with a poster from our storage. No YouTube or Vimeo player |
| **Q10** | H7 | Do test-chat questions count against the reply cap? | **Answered on 2026-12-08: accepted.** No. They have a small cap of their own (proposal: 30 a day per account; the spec sets the number) |
| **Q11** | P3; A4 | What happens if the cash-desk phone is offline? | **Answered on 2026-12-08: changed.** An offline queue: «Guardar y enviar al volver la conexión». The code is still validated online first. P3 then keeps the purchase on the phone (amount, invoice photo, device time, location) in IndexedDB and sends it when the connection comes back, while the panel is open, because iOS Safari has no Background Sync. The server stores the device time and the received time. A4 shows both and flags «Llegó tarde» after 2 hours (proposal). §4.1 has the design, the limits (20 purchases or 10 MB per phone) and what happens if the phone is wiped |
| **Q12** | G4, §4.3 | Is the Benefits tab shown when the property's zone has no network yet? | **Answered on 2026-12-08: accepted.** No. In a zone with no active businesses, the Benefits tab does not appear |
| **Q13** | §4.1; P1, P2 | Does the provider panel install as its own app («Guidesk Comercios»)? | **Answered on 2026-12-08: accepted.** No, changed after C17. The merchant scans the guest's QR with the phone's camera. On iOS, a link opened from the camera goes to Safari, not to an installed web app, and the two keep separate storage, so an installed app would not share its sign-in with the camera links. The panel stays a browser page with no install, as the definition says («sin instalar nada»). P1's «Ponla en la pantalla de inicio» becomes a shortcut that opens in the browser |
| **Q14** | G1, H5, H6 | Where does the host write the one note G1 shows in the check-in card? | **Answered on 2026-12-08: changed.** In a «Nota de check-in» field of «Editar datos de la casa» (H5), with the other house data, not in block text. The steps with photos stay in the fixed «Bienvenida y check-in» block (H6) |
| **Q15** | G2, H6 | Can the check-in steps mention the access code? | **Answered on 2026-12-08: accepted.** No. The code lives only in house data as a locked field, because block text is public on the property link. H6 warns when a step's text contains the saved code, and the step can say «usa el código de tu tarjeta de check-in». The check-in note (Q14) gets the same warning |
| **Q16** | H4, H5; A2 | How is the written address entered? | **Answered on 2026-12-08: accepted.** Provincia, cantón and distrito as lists; the código postal filled from the distrito; otras señas as free text. The same fields for houses (H5, the H4 template) and businesses (A2) |
| **Q17** | G1, W3; P3 | What does the privacy text add? | **Answered on 2026-12-08: accepted.** Lines in W3. First, map and Uber links open other apps with the house's location, only when the guest taps them. Second, the business's location is saved with each registered purchase, because registering needs it (C18). Third, Google Maps becomes a subprocessor, next to the Google sign-in we already use. The G1 and G5 map is a Google frame that receives the page's origin and the place's coordinates, and Google may set its own cookies there (§5.4). The guide never asks for the guest's location: Uber asks for it in its own app. Fourth, a purchase saved without signal waits on the business's phone, with its invoice photo and location, until it is sent (Q11) |
| **Q18** | G1, G5; H4, H5; A2 | How is the drawn map built (C16)? | **Answered on 2026-12-08: Google Maps (option B).** The founder chose it over (A), a self-hosted map from OpenStreetMap data with MapLibre. Guest views use the Maps Embed API; the pickers use the Maps JavaScript API. Distances stay on our server. §5.4 has the cost, the key, the CSP and the privacy text. Q20 follows from it |
| **Q19** | G5, G7, G9; H8; P6 | Which label color goes on the WhatsApp green (C4)? | **Answered on 2026-12-08: option (a).** The label and the WhatsApp logo glyph are white (`#FFFFFF`) on WhatsApp's dark green `#008069`. That is 4.89:1, which passes WCAG 2.2 AA for normal text and meets the constitution's rule for guest surfaces. Pressed or hover: `#075E54` (7.67:1). The light `#25D366` is never a background behind text (white on it is 1.98:1). It may appear only as a non-text accent with at least 3:1 against its neighbours. The same `WhatsAppButton` serves every WhatsApp action: G5 «Reservar por WhatsApp», G9 «Abrir WhatsApp», the G7 extras request, H8's stay link and P6. The pages-doc mockups stay line wireframes, where the button is a green outline. «Pedir Uber» has no such problem: white on black passes |
| **Q20** | H4, H5; A2 | Google's CSP guide for the Maps JavaScript API lists `'unsafe-eval'` and `blob:` in `script-src`, `worker-src blob:` and Google Fonts. Do we accept them on the picker routes? | **Answered on 2026-12-08: accepted.** Yes, per route and never in the global policy: only on the picker routes (H4 «A mano», H5 «Editar datos de la casa», A2), and only what the map needs. The spec first tries without `'unsafe-eval'`, adds it only if the picker fails without it, and writes down that it was needed. It starts from Google's list and narrows the Google hosts with the staging CSP reports. Guest views (G1, G5) keep the lazy Maps Embed iframe and need no script exception, only `frame-src` for the embed host. Every other portal route keeps today's policy (§5.4) |

---

## 8. Build order and budgets

### 8.1 Suggested order

It follows the planned specs n1–n10 in `docs/presentation/interactive/app.js`. Shared components
are built with the first spec that needs them. Two changes to the list are proposed:
- **split n5** into n5a and n5b;
- **add the WhatsApp bookings** (agreed after the list was written) as n4b, or as **n11** if it
  should keep its own number.

| Order | Spec | Pages | Shells and components it introduces | Depends on | Why here |
|---|---|---|---|---|---|
| 1 | **n1 Simplificación** | — (removals of §6) | Redirects (§6); an interim host menu without Bandeja, Contenido compartido and Explore; H4 without Duplicar and PMS (Q5) | — | Clears the code paths the new pages replace; shrinks bundles |
| 2 | **n2 Guía v2** | G1, G2, G3, G7 (host requests only), G8; the house data of H5 («Editar datos de la casa») and the new H4 template columns | `BlockTile`, `CheckInCard`, `AccessMethodRow`, `AddressCard`, `MapView`, `MapPills` with `RideLink`, `WifiCell`, `WhatsAppButton` (G7) and the brand tokens, `ActionSheetForm` (request), `MyRequestsList`, guide `StatusPill` and success tokens, `ChannelHandoffCard`, `HealthCenterCard`, `InstallCard`, the four-tab bar (Benefits hidden until n3); `HouseDataForm` with `AccessMethodField`, the «Nota de check-in» field (Q14), `AddressFields` and `MapPicker`; `VideoBlock` with uploads only (Q9); the Google Maps setup of §5.4 (key, the per-route CSP of Q20, Permissions-Policy); H10 approve/reject with a reason so G7 statuses are real | n1; a Google Cloud project with billing, the Maps Embed and Maps JavaScript APIs and the restricted key, set up by the founder (§5.4); the ADR for Google Maps | The guide is the hook and what the pilot runs on. G1 needs the access method, the address and the pin, so the house data form comes with n2 inside today's property page; n7 moves it under the H5 tabs. It also needs a block photo field and the fixed «Bienvenida y check-in» block with steps; until H6 (n7) arrives, today's section editor gets both |
| 3 | **n5a Portal admin (base)** | A2, A3, A7 (accounts list, top-ups, demo) | `AdminShell`, `MasterDetail`, `LedgerTable` (admin), portal `StatusPill`, `FilterChips`, `ReasonDialog`; `AddressFields` and `MapPicker` reused from n2 | n1, n2 (the map) | Benefits shows nothing until Guidesk loads businesses, offers and souvenirs |
| 4 | **n3 Benefits: código y puntos** | G4, G5, G6; the code in H5 and H8 (with Extender) | `BenefitsCode`, `QrImage`, `CategoryChips`, `BusinessCard`, `OfferCallout`, `SouvenirGrid`, `PointsBalance`, `ExtendCodeControl`, the missing-purchase variant of `ActionSheetForm` (Q8); the zone check that hides Benefits (Q12); `MapView` in G5 (from n2) | n2, n5a | The code must exist before anyone can validate it |
| 5 | **n4 Panel del proveedor** | P1–P5 | `ProviderShell` (a browser page, no install), `ScanHint`, `CodeEntry`, `ValidationResult`, `PurchaseForm`, `InvoicePhotoInput`, `LocationGate`, `PurchaseQueue` and `OfflineQueueBanner` with the device and received times on the server (Q11), `RedeemChecklist`, `Notice`, `MetricTile`, `InvoicePhotoViewer` | n3 | Purchases produce points, commissions and earnings |
| 6 | **n4b / n11 Reservas por WhatsApp** | G9, the booking rows of G7, P6; the A2 booking fields; the A4 audit line | `ActionSheetForm` (booking), `Stepper`, `BookingResponse`, `ProposeTimeSheet`, `WhatsAppButton` (reused from n2), the `/r/{id}` link | n4 | Builds on the provider shell and the code |
| 7 | **n6 Ganancias y pagos al host** | H12, A5, A6 | `PayoutDetailsForm`, `LedgerTable` (host and collections), `MarkPaidDialog`, exports | n4 (and the accounting advisor's review, OQ-01) | Money flow after purchases exist |
| 8 | **n7 Portal del host v2** (can split into n7a: shell, H2, H3, H5, H9, H10; and n7b: H4, H6, H7, H13, H14) | H2–H7, H9, H10, H13, H14, the final host menu (§4.4) | `AttentionList`, `ArrivalsList`, `StepsProgress`, `PropertyCard`, `PlanSummaryCard`, `PropertyTabs`, `BlockList`/`BlockEditor`, `AiHelpCard`, `TestChat` with its own cap (Q10), `QuestionCard`, `DailyLineChart`, `PlanPerPropertyList`; `SharedBlockControl` and the shared-block changes (Q3), with the `/shared-content` redirect; the builder's «Más» menu (Q4); the Ajustes tab (Q2); Cuenta with the workspace name and logo (Q6) | n2 (blocks), n3, n6 (for earnings numbers) | The host's daily screens; the tiles fill in as data exists |
| 9 | **n5b Portal admin (rest)** | A1, A4 | `AuditWarningCard`, `InvoiceReviewPanel` with both purchase times and the «Llegó tarde» flag (Q11), `MissingPurchaseItem` (Q8), `AttentionList` | n4, n4b, n6 | Audits need purchases, bookings and missing-purchase reports |
| 10 | **n8 Planes nuevos y cobro** | The plan and card parts of H14 and H3; A7 volume pricing | `CardOnFileRow`, the usage meter | n7; OQ-01 and the gateway account | Blocked on the legal entity and the gateway |
| 11 | **n9 iCal de exportación** | H8 «Calendarios iCal» (export) | `IcalDialog` | n1 | Small and independent: can run in parallel at any time |
| 12 | **n10 Material impreso** | H11 | `PrintKit`, the PDF and the TV image | n2 (the final guide look), n3 (the QR) | Needed before the first partners get printed material; can run in parallel with n4 |
| 13 (parallel) | **Públicas** (W1–W3, as their own spec) | W1, W2, W3 | `JoinForm`, new screenshots | n1. W1 also needs n3, for its G1 and G4 screenshots. W3 needs the lawyer (OQ-35) before launch | Approved on 2026-12-08. W2 and W3 can run any time after n1. W2 helps recruit the first 10 to 15 businesses, so it can come early |

### 8.2 Budgets and checks every spec carries

- **Portal JS ≤ 175 KB gzip per route.**
  - Add every new route to `apps/portal/bundle-budget.json`: `/es/home`, `/es/questions`,
    `/es/extras`, `/es/earnings`, `/es/provider`, `/es/provider/purchases`,
    `/es/provider/statement`, `/es/provider/bookings`, `/es/properties/{id}/details`, `/es/admin`,
    and each `/es/admin/*`.
  - The provincia, cantón and distrito list is static data loaded only on the routes with
    `AddressFields` (H5 details, A2).
  - Remove the routes deleted in §6.
  - The provider panel has no scanner and no QR decoder (C17), so `/es/provider` carries no camera
    code.
  - The Maps JavaScript API is Google's script, loaded at run time only when a picker opens (H4
    «A mano», H5 details, A2). It is not in our bundle, so `bundle-budget.json` keeps measuring
    the route's first load and stays green. Our own picker code is a small lazy chunk.
  - `/es/properties/{id}/details`, `/es/properties/new/blank` and the A2 form stay in the budget
    file with their first-load numbers.
  - Editor routes (H6) keep the 130 KB editor budget. `SharedBlockControl` and the «Más» menu
    are small and load with the editor.
  - The offline queue (Q11) is our own small code on the provider routes, using IndexedDB through
    the browser API, with no library and no service worker.
- **Lighthouse (median of runs):** LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms, accessibility ≥ 0.95.
  - Portal config: add `/es/home`, `/es/provider/sign-in` and `/es/provider`.
  - Guide config: add `/es/benefits` and `/es/benefits/{businessId}`; remove `/explore`.
  - The LCP stays text painted in the first paint: a server-rendered `<h1>` and the inline SVG
    logo. Images such as tiles, photos, maps and QR codes must not become the LCP element.
  - The guide map is a lazy iframe below the fold on phones, so Lighthouse's mobile run does not
    load it. On desktop, «Cómo llegar» can be in the first view. The cross-origin iframe runs in
    its own process in Chrome, so it should not add to TBT. CI keeps measuring the first load. If
    the desktop run goes over, the map waits for the page's `load` event.
  - The portal pickers are not on the Lighthouse URL list, and the script loads only after the
    picker opens.
  - Skeletons reserve the final size.
- **Offline queue (Q11, proposal):** at most 20 pending purchases or 10 MB per phone, and photos
  stored at a long edge of 1600 px and at most 500 KB. The e2e specs cover: the signal dropping
  after a validation, sending on load, on the `online` event and on the 30-second timer, a repeat
  send for the same validation id, a full queue, a purchase refused because another phone
  registered it, and signing out with purchases waiting.
- **Guide budgets:** page script ≤ 15 KB gzip, page total ≤ 150 KB, chat ≤ 30 KB
  (`pnpm --filter @guidesk/guide size:check`). The QR is inline SVG, and chips and filters are
  links, so Benefits adds no script. Sheets reuse the existing sheet code. The map is a Google
  iframe, not our script. `size:check` measures our own files, so the 15 KB and 150 KB budgets do
  not change.
- **WCAG 2.2 AA:**
  - Targets of 44 px, and focus not hidden by tab bars or sheets (2.4.11).
  - Status messages in live regions (4.1.3): validation results, copy feedback, saves.
  - Color never alone, using the §5.3 vocabulary (1.4.1).
  - The typed code as the alternative to scanning with the phone's camera.
  - Keyboard reorder for blocks, and tap-to-place for the map pin (2.5.7).
  - Brand buttons pass AA: white on `#008069` (4.89:1), and on `#075E54` when pressed
    (7.67:1), for WhatsApp (Q19), and white on black for Uber. `tokens.py` checks these pairs.
  - Passwordless sign-in for every role (3.3.8).
  - Reduced motion and reflow at 320 px.
  - Axe e2e specs for every new route.
- **No third-party scripts, fonts or images, with one recorded exception:**
  - Google Maps (C16, Q20, §5.4), with a CSP change per route only: the Embed iframe on G1 and
    G5, and the Maps JavaScript API (with
    its fonts) on the picker routes only;
  - WhatsApp only as `wa.me` links, and Uber only as a deep link;
  - the WhatsApp and Uber logos as inline SVGs that we host, the only brand exceptions (C4, C25);
  - QR codes rendered by our server, and no QR decoder (C17);
  - photos served from our own storage.
- **Light theme only** (024), and Spanish and English for every text.

---

*Change log:*
- 2026-12-08: first version, from the pages doc PDF of 2026-12-08 (W1–W3 pending, partners
  reviewing).
- 2026-12-08, later: from the live pages doc.
  - The founder approved W1–W3.
  - G1 gains the «Instrucciones de check-in» card with the access methods, and «Cómo llegar» with
    the written address, Copiar, and «Pedir Uber»; Apple Maps leaves.
  - G2 opens the check-in steps. G8 shows the method without the code.
  - H4 gains access and address columns, H5 gains «Editar datos de la casa», and the fixed block
    in H6 becomes «Bienvenida y check-in».
  - «Código de la puerta» becomes «código de acceso».
  - New components: `CheckInCard`, `AccessMethodRow`, `AddressCard`, `MapPills` with `RideLink`,
    `HouseDataForm`, `AccessMethodField`, `AddressFields` and `MapPinField`.
  - New: C25, Q14–Q17. Updated: C6, C16, C22, Q2 and the n2 and public rows of §8.1.
- 2026-12-08, conflicts decided. The founder answered C1–C25, and §7.1 now has a decision column.
  - 19 cases are accepted as proposed, and C3 stands without an answer.
  - C4 and C25: WhatsApp and Uber keep their brand color and logo, as recorded exceptions in §1.5,
    with the `WhatsAppButton` and the brand tokens.
  - C16: a drawn map, with `MapView` in G1 and G5 and `MapPicker` (it replaces `MapPinField`) in
    H4, H5 and A2. Q18 asks how to build it.
  - C17: no in-app scanner. P2 follows the live doc; `QrScanner` became `ScanHint`, and Q13 now
    says no install.
  - C18: location is required to register a purchase, with `LocationGate`; Q17 adds the
    business's location.
  - New: Q19 (the label color on the WhatsApp green). Updated: §8.1 rows n2, n5a, n3, n4 and n4b,
    and the §8.2 budget notes for the lazy map chunk.
- 2026-12-08, Google Maps. The founder chose Google Maps for C16 (option B), and Q18 is answered.
  - `MapView` is a Maps Embed iframe in G1 and G5. `MapPicker` uses the Maps JavaScript API,
    loaded when the picker opens.
  - New §5.4: the cost, checked on Google's price list (Embed has no listed limit; Dynamic Maps
    gives 10,000 free loads a month, then USD 7.00 per 1,000), the key, the CSP for each app, the
    referrer, the location permission and the privacy text.
  - §1.5 and §8.2 record the exception and how the budgets stay green.
  - New: Q20 (the CSP that Google's guide asks for on the picker routes). Found while checking the
    repo: the portal blocks geolocation on every route today, which C18 and «Usar mi ubicación»
    need to change.
- 2026-12-08, open questions answered. The founder answered Q1–Q17, and §7.2 now has an answer
  column with an «Answered on 2026-12-08» line on each.
  - 14 answers accept the proposal: Q1, Q2, Q4–Q10, Q12, Q13 and Q15–Q17. Q9 is upload only.
  - Q3 changed: shared content becomes a per-block «Compartir con otras propiedades» choice in H6,
    mapped onto today's shared blocks, with `SharedBlockControl`. The «Contenido compartido» menu
    entry is removed.
  - Q11 changed: an offline purchase queue in IndexedDB (§4.1), with `PurchaseQueue` and
    `OfflineQueueBanner`, both purchase times on the server, and the «Llegó tarde» flag in A4.
  - Q14 changed: the check-in note is a «Nota de check-in» field in «Editar datos de la casa»
    (H5); the fixed block keeps only the steps.
  - Q19 is open with two options that pass AA, because the founder's pick (white on `#25D366`,
    1.98:1) fails. Q20 stays open with its proposal.
  - Updated: §3 (G1, G2, G4, G6, H4, H5, H6, H7, H14, P3, P5, A4, W3), §4.1, §4.3, §4.4, §5.1,
    §5.2, the §6 row of pages not drawn, §8.1 rows n1, n2, n3, n4, n7 and n5b, and §8.2.
- 2026-12-08, Q19 and Q20 answered; §7 is fully decided.
  - Q19, option (a): the `WhatsAppButton` has a white label and logo on WhatsApp's dark green
    `#008069` (4.89:1), and `#075E54` when pressed (7.67:1). The light `#25D366` is never behind
    text. The same button serves every WhatsApp action, H8's stay link included. Updated: the
    header, the §1.1 tokens (`--brand-whatsapp`, `--brand-whatsapp-pressed`,
    `--brand-whatsapp-label`), §1.5, G5, G7, G9, H8, P6, §4.3, §5.1, C4 and §8.2.
  - Q20, accepted: the Maps JavaScript API's CSP exception is per route, on the picker routes
    only, with `'unsafe-eval'` only if the picker fails without it and the Google hosts narrowed
    with the staging CSP reports. G1 and G5 need only `frame-src`. Updated: C16, §5.4 and §8.
- 2026-12-10, commission visibility in the provider panel, decided by the founder: «Solo el total
  a pagar del mes».
  - No commission rate or amount on the welcome (P1), in Compras (P3) or on a purchase; the
    redemption done page (P4) shows no amount. Estado (P5) is the Dueño's only, with the month's
    total to pay and no rate, commission per purchase or Guidesk–host split. The Caja has no Estado
    tab. Updated: P1, P3, P4, P5, Q7 and §4.1. Spec 029 records it in its Clarifications.
