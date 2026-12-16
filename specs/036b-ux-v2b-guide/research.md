# Research: UX V2b, part 2 (036b)

Each decision follows the review's fix for its finding or the founder's words. Paths are relative
to the repo root.

## R1 – The «Llegada» block and its sheets (GH-1, GH-2, FR-032 to FR-036)

- **Decision**:
  - **The block.** A new `ArrivalBlock` in `packages/guest-ui/src/components/arrival.tsx` is a
    `<details class="arrival" open>`. Its `<summary>` holds the h2 «Llegada», and the browser
    gives it the expanded state. Inside is a `ul.group` of up to three `a.row` links. Each has an
    icon, the row's name, the summary (`arrivalSummaries(guide, t)`, a pure helper) and a chevron.
  - **Row links.** The rows point to a new «Llegada» page, `/g/{id}/{lang}/arrival#checkin`,
    `#wifi` or `#directions`, and carry `data-sheet="arrival-checkin"` and so on. `wireSheets`
    already opens `a[data-sheet]` as a modal `<dialog>`, which gives the focus trap, Esc and
    focus return. ✕, the backdrop and pull-down come from `wireSheet`.
  - **The sheets' content.** The three sheets sit at the end of the home and reuse today's parts,
    reshaped as `CheckInDetails`, `WifiDetails` and `DirectionsDetails`. The «Llegada» page
    renders the same three parts as sections, so it works without JavaScript and offline.
  - **The map frame.** In the «Cómo llegar» sheet, the map `iframe` is rendered with
    `data-src`, not `src`. The script sets `src` on the dialog's first open. On the «Llegada»
    page it keeps `src` and `loading="lazy"`.
  - **Body scroll.** While a sheet is open, `html` gets `overflow: hidden` through
    `:has(dialog[open].sheet)`, CSS only.
  - **The fold is not remembered.** No state is kept across loads.
- **Rationale**:
  - The guide is server-rendered and cached per link. A `<details>` folds with no script, and the
    sheet machinery already exists.
  - Remembering a fold would need script after the page is drawn (no inline script is allowed
    and pages are shared), so the block would jump on every load. The founder's goal, a small
    first screen, is met by the three one-line rows.
  - With the map frame out of the home's markup, there is no request to Google before «Cómo
    llegar» opens (AC-SEC-004), and the home's LCP and CLS improve.
- **Alternatives considered**:
  - Inline expansion of «Cómo llegar»: it brings back the tall card.
  - A sheet built only from script: no no-JS path.
  - A server-chosen default by stay date: pages are shared, so the server can't choose per guest.

## R2 – The shared code block and the home's arrangement (GH-1, GH-6, FR-037, FR-038)

- **Decision**:
  - **Moved into `guest-ui`.** `Sheet` moves from `apps/guide/src/pages/benefits-pages.tsx` to
    `packages/guest-ui/src/components/sheet.tsx`. Today's green `.code-card` section on
    «Beneficios» becomes `BenefitsCodeCard` in `benefits.tsx`: the label «Tu código de
    Beneficios», compact `BenefitsCode`, the «Mostrar el QR en caja» link with
    `data-sheet="code-sheet"`, and the points line with `data-benefits-stay`.
  - **One component in both places.** `BenefitsCodeCard` renders its own QR `Sheet`, and
    «Beneficios» and the home both use it. On the home it is followed by «Ver comercios ›».
    `BenefitsHomeCard` and its CSS are deleted.
  - **Order.** `GuestHome` renders the cover, `StayCard`, then `div.home-top` (ArrivalBlock and
    BenefitsCodeCard), then the tiles, extras and install. `.home-top` is one column, and two
    equal columns from 64rem; with no code card, Llegada spans the row.
  - **The host's preview.** It loads no guide script, so `guest-frame.tsx` and
    `preview-target.ts` learn one more rule: a click on `[data-sheet]` calls `showModal()` on
    the dialog with that id inside the preview's document, and `[data-close]` closes it. Today's
    sample code shows in the QR sheet.
- **Rationale**: one component means the home and «Beneficios» can't drift apart (GH-6). The
  preview must show what guests see (032c).
- **Alternatives considered**: keeping two cards with shared CSS (they drifted once already).

## R3 – Whole text (GH-5, FR-039)

- **Decision**:
  - **Wrapping.** `overflow-wrap: anywhere` changes to `overflow-wrap: break-word` on `.value`,
    `.address-text`, `.map-placeholder`, `.document-text` and `.extra-description`, with
    `min-width: 0` on the flex child.
  - **Copy button.** `CopyButton` becomes icon-only: `button.copy-icon`, 44×44 px, with today's
    `aria-label`s («Copiar la contraseña del Wi-Fi») and no visible «Copiar». The value row is
    `grid-template-columns: minmax(0, 1fr) auto`.
  - **Hyphenated words.** Labels and summaries that contain hyphens («Check-in», «Check-out»,
    «Wi-Fi») go through the existing `wholeWords` helper, which wraps each hyphenated word in
    `white-space: nowrap`. The helper moves from `home.tsx` to `components/text.tsx` for reuse.
  - **No ellipsis.** No `text-overflow: ellipsis` or `hyphens: auto` on guide values. The bar's
    house name is not a value; it keeps its ellipsis (`.truncate-name`).
  - **The check.** A new e2e helper, `expectWholeWords(page, selector)`, walks the text nodes
    under the selector and builds a `Range` per word. Each word must have exactly one client rect,
    and no element may overflow its box. It runs on the home and on each open sheet at 390 and
    1440 px, and in `layout-sweep.spec.ts` for the guide pages.
- **Rationale**: `anywhere` lowers the min-content width, so a flex row shrinks the value and
  breaks «CasaDemoCompleta» even when a whole line is free. `break-word` breaks a word only when
  it can't fit a line on its own. A visible «Copiar» took about 90 px of a 358 px row.
- **Alternatives considered**: U+2011 non-breaking hyphens in the catalogs (font coverage varies,
  and they're invisible in reviews); moving «Copiar» under the value at 390 (taller rows).

## R4 – Map buttons as logos (GH-3, V2b-3, FR-040)

> **Changed on 2026-12-15 (GH-3 as changed by the founder):** each button shows its logo and its
> name. `MapLinks` draws three equal `.button-secondary` links, with the mark at 24 px. The space the
> row has picks the shape (a container query, since the host's preview is narrow on a wide screen):
> logo over name, beside it from 29rem, stacked under 18rem. The text below is the first version.

- **Decision**:
  - **The component.** `MapLinks` in `packages/guest-ui/src/components/map-links.tsx` replaces
    `MapPills`. It is three `a.map-link` of at least 44×44 px, each with a `visually-hidden` name
    («Abrir en Google Maps», «Abrir en Waze», «Pedir un Uber»), `target="_blank"` and
    `rel="noopener noreferrer"`.
  - **The marks (V2b-3 A).** The founder adds the official Google Maps and Waze icons, byte for
    byte, under `packages/ui/assets/maps/`. `GoogleMapsMark` and `WazeMark` draw them inline at
    28 px, unchanged, `aria-hidden`. A unit test compares the drawn paths and viewBox with the
    files and checks they hold only shapes, as the WhatsApp glyph test does.
  - **Uber until approved.** «Uber» shows as text in the same button, in the button's font.
    Approval swaps in the mark with no other change.
  - **Where it's used.** `MapLinks` is used in the «Cómo llegar» sheet and the «Llegada» page,
    and for the address fact inside blocks (`content.tsx`), so a guest sees one style.
  - **ADR-0011.** A dated amendment records the two marks, their source and terms (the founder's
    download) and the Uber state. C23 («Google Maps and Waze links stay text links») is
    superseded by GH-3.
- **Rationale**: GH-3 asks for logos only. ADR-0011 already requires Uber's approval and official
  files; recolouring or redrawing a mark is not allowed.
- **Alternatives considered**: drawing look-alike icons (not the official marks, and a trademark
  risk); B and C of V2b-3 (founder's choice; both are a file swap here).

## R5 – The Selva icon in every tab (GH-4, FR-041)

- **Decision**:
  - **Hashed names.** `build-assets.ts` hashes the five icons like the scripts:
    `assets/favicon.{hash}.svg`, `assets/icon-192.{hash}.png` and so on, recorded in
    `assets-manifest.json`. `Assets` gains an `icons` map.
  - **Links.** `layout.tsx` links the hashed favicon and Apple touch icon, and `manifest()` in
    `handler.tsx` lists the hashed install icons. They are served immutable like `/assets/`.
  - **Old names.** The fixed `/icons/*` names stay, because installed guides' old manifests point
    at them. They are served with `CACHE.revalidate` instead of a day.
  - **Service worker.** `sw-rules.ts` stops treating `/icons/` as cache-first static (they go to
    the network), and `sw.ts` moves to `v5`, so no saved copy of the terracota files survives.
  - **Test.** `router.test.ts` checks that the manifest and the page head point at hashed names
    that exist in the build.
- **Rationale**: the Selva files did ship in #119 (`docs/brand/icons/*` are `#0B7A62`). The stale
  tab comes from a fixed name with a day's cache, cache-first in the service worker, and
  browsers' own favicon caches, which key on the address. A new address on each change defeats
  all three.
- **Alternatives considered**: another service worker bump alone (doesn't touch the browser's
  favicon cache); `?v=` query strings (the service worker matched by path).

## R6 – The distance slider and filters in the page (decision 3, FR-001 to FR-007)

- **Decision**:
  - **Markup.** `DistanceChips` becomes `DistanceSlider`, a `div.distance` holding:
    - the line `p.distance-value` («Hasta 50 km · 3 comercios»), `aria-live="polite"`;
    - a native `<input type="range" min="0" max="4" step="1">`, `hidden` until the script runs,
      named «Distancia desde la casa», with `aria-valuetext` («50 km», «Todo el país»);
    - under the track, five evenly spaced stop links (today's `benefitsHref`). Without JavaScript
      these links are the control.
  - **The thumb.** CSS draws a 28 px thumb in a 44 px tall input, with `touch-action: pan-y` so
    vertical swipes scroll the page. The focus ring is drawn on the input's box, so nothing clips
    it.
  - **When a value applies.** The `change` event fires on release and after a key press; `input`
    only moves the value line. Tapping a stop link moves the slider and applies the value without
    navigating.
  - **Swapping the list.** On a change, the script fetches the same route with `part=list` added,
    with an `AbortController` so only the latest answer counts.
    - The handler sees `part=list` and returns only the `section[data-benefits-list]` HTML, with
      the same link and session checks and the same cache header.
    - The script parses it with `DOMParser` and swaps the section, keeping the scroll position.
      Focus stays on the slider or chip.
    - It updates the address with `history.replaceState` and keeps `rememberedRadius`
      (sessionStorage, already there).
  - **Offline.** If the fetch fails, the list stays and a line «No se pudo actualizar.
    Reintentar» appears; the links still work.
  - **Empty stops.** `EmptyScope` keeps its sentence. Its «Ver hasta 25 km» button moves the
    slider; there is none at «Todo el país».
  - **Categories.** The chips get a visible label «Categoría» (`aria-labelledby`), the same
    in-page behaviour, and a right-edge fade (`mask-image`) while `data-more` is set. The script
    sets `data-more` from `scrollWidth` and `scrollLeft`.
  - **The count.** The sum of `groups[].total` under «Todos», or `groups[0].total` under a
    category. The API is unchanged.
  - **Cache key.** The guide router forwards the whole query string into the cache key; `r` and
    `c` depend on that already, so `part=list` is cached apart from the full page. A handler test
    checks that a list part is never served for a full page request.
- **Rationale**:
  - A native range input gives the keyboard, Home and End, the screen reader role and
    `aria-valuetext` without custom ARIA.
  - HTML from the server keeps one renderer: `BusinessCard` isn't duplicated in script, which
    keeps guide.js small.
  - The count already exists in the response.
- **Alternatives considered**:
  - A custom slider with `role="slider"`: more script, more risk.
  - Rebuilding cards from JSON: duplicates `BusinessCard` in the client.
  - A request header instead of `part`: the CDN cache key doesn't include headers.

## R7 – The guide on desktop (decision 4, package 8, FR-008 to FR-014)

- **Decision**:
  - **The bar.** `Bar` in `frame.tsx` gains a `nav.topnav` (Inicio, Beneficios, Extras and a Chat
    button), shown from 64rem. The tab bar is hidden from 64rem. Both Chat buttons carry
    `data-ask` (the `#ask` id goes), and `wireAsk` binds every `[data-ask]` and returns focus to
    the button that opened the chat.
  - **Columns.** From 64rem, `.main` is 72rem wide. `.business-list` and `.extras` become
    `repeat(2, minmax(0, 1fr))`. The business page is `minmax(0, 1fr) 22rem`, and the discount
    card is `position: sticky; top: calc(var(--bar-height) + 1rem)`.
  - **Chat as a side panel.** From 64rem, `chat.ts` opens the dialog with `show()`, not
    `showModal()`, as a fixed 24rem panel at the right under the bar. `html.chat-open` gives the
    page `padding-right: 24rem`, which leaves 600 px at 1024 px. Esc closes it through a
    `keydown` listener on the dialog. Below 64rem it stays modal, as today.
  - **Gallery.** `.business-photos` gets ‹ › buttons, `hidden` until the script runs, shown on
    `(hover: hover) and (min-width: 64rem)`. They scroll one photo with `scrollBy`.
  - **Images.**
    - The guest photo contract gains the variants' stored widths (`width`, `smallWidth`).
    - Network photos gain `smallUrl`, `width` and `smallWidth`, which `network_image` already
      stores.
    - `srcset` lists each variant at its real width. `sizes` matches the drawn width: tiles,
      extras, business cards and gallery.
- **Rationale**: decision 4 as written. Non-modal `show()` is what keeps the page usable beside
  the chat. The stored widths are the true widths: a small original is never enlarged, so
  `640w` could be wrong.
- **Alternatives considered**: a second chat component for desktop (two code paths); fixed 640w
  and 1600w descriptors (G-09's cause).

## R8 – Copy and no-stay cases (package 9, decision 6, FR-015 to FR-021)

- **Decision**:
  - **The preview note (FR-015).** `GuestHome` renders «Los bloques y el chat se ven igual…» only
    inside the preview (`useGuestView()` is set only there). The guide's `outOfStay()` and its
    markup are deleted.
  - **The inline chip (FR-016).** The guide renderer's `lockedField` callback renders an inline
    `LockedChip` (🔒 and the field's name, visually hidden), which on a stay link is a button
    that reveals the code in place. After a paragraph that holds a locked field, one
    `p.locked-note` explains how to see it. `.locked` stays for the block-level fields.
  - **The business page (FR-017).**
    - The API adds `addressLines`, the printed lines from `printHouseAddress`.
    - It also adds `hoursSummary`: groups of matching days plus `next`, which is `opens` or
      `closes`, with the day as `today`, `tomorrow` or a weekday, and the time. These come from a
      new `summarizeHours` beside `isOpenNow` in `packages/domain/src/benefits/hours.ts`, in the
      house's time zone.
    - The page shows the lines, the street map (as today) and «Todos los días 07:00–17:00 · Abre
      mañana a las 07:00».
  - **«SOS» (FR-018).** The emergency button shows «SOS» next to its icon.
  - **Wording (FR-019, V2b-2).**
    - Guest es: `tabs.benefits`, `benefits.title`, `benefits.homeCard`, `codeLabel` («Tu código
      de Beneficios»), `qrLabel`, `benefits.back` and `errors.business_out` say «Beneficios».
      `extras.paidDirect` says «anfitrión», and `extras.byEmail` and `reopen.email` say
      «correo».
    - Portal es: «compras con código de Beneficios», «anfitrión», and «correo» in every «email»
      string.
    - The booking WhatsApp message (`packages/domain/src/bookings/message.ts`) keeps «Guidesk
      Benefits». It is what the business reads, naming the program as the landing does, not the
      guide's interface.
  - **«Canjear puntos» (FR-020).** It gets `data-benefits-stay hidden`, like the other stay-only
    parts.
  - **«Recomendaciones locales» (FR-021).** `GuestSection` ends a `local_recommendations` section
    with a row «Ver comercios con descuento ›» to «Beneficios» when `guide.benefits` exists.
- **Rationale**: each item is the review's fix. The hours summary is pure, so it is tested in the
  domain package.
- **Alternatives considered**: computing «Abre mañana» in the guide (the API already owns
  `openNow` and the time zone).

## R9 – Public pages (package 10, V2b-1, FR-022 to FR-026)

- **Decision**:
  - **Landing (FR-025).**
    - Below 48rem the plans render as `ul.plan-cards`, one card per plan with its price and
      features. The table shows from 48rem, and only one of the two is displayed.
    - The `min-height: calc(100svh …)` rule on `.home-hero-text` below 899 px is deleted, and the
      hero's top padding becomes `clamp(1.5rem, 5vw, 8rem)`.
  - **The business sign-in (FR-022).**
    - `(auth)/layout.tsx` reads the route group variant: `/provider/sign-in` shows
      `auth.providerTagline`, «Huéspedes de las casas cercanas, directo a tu comercio.».
    - `provider.signIn.noAccessYet` becomes V2b-1's sentence.
  - **The host sign-in (FR-023).**
    - `SignInForm` keeps «Enviarme un código» enabled.
    - On submit, an invalid address sets `aria-invalid` and an inline `p.field-error`, linked by
      `aria-describedby`, «Escribe un correo completo, como nombre@ejemplo.com».
    - `generateMetadata` sets «Entrar · Guidesk».
  - **Footer and legal pages (FR-024, FR-026).**
    - `PublicShell`'s footer gains «Para comercios» to `/{locale}/provider/sign-in`.
    - The guide links to legal pages with `?from=guide`, and those pages then render
      `PublicShell` with `header="plain"` (the logo and language only).
    - `.legal` is `max-width: 68ch`. From 64rem the page is a grid with the table of contents in a
      sticky aside.
- **Rationale**: each item is the review's fix. A query parameter keeps the legal pages one route.
- **Alternatives considered**: a separate legal route for guests (two copies of the documents).

## R10 – Accessibility details (package 10, FR-027 to FR-029)

- **Decision**:
  - **Skip link.** It reads «Saltar al contenido» (`nav.skip`).
  - **Language button.** It keeps its popover. A `toggle` listener sets `aria-expanded`, and the
    server renders `aria-expanded="false"`.
  - **Scroll padding.** `html { scroll-padding-top: calc(var(--bar-height) + 1rem) }`.
  - **Sub-page bars.** `Bar` takes the page's title on sub-pages (block, business, extra) in place
    of the house name. The back link is 44×44 px.
  - **Extra cards.** Each card's single link stretches over the card with
    `.card-link::after { position: absolute; inset: 0 }`, so the whole card opens the extra with
    one link per card.
- **Rationale**: the review's fixes, with no new script beyond the toggle listener.
- **Alternatives considered**: a script click handler on the card (the stretched link needs no
  script and keeps the link's semantics).

## R11 – Budgets and order

- **Decision**:
  - **Story order.** US6 and US7 first (the founder's), then US1, US2, US3, US4 and US5.
  - **Gates after each story.** `pnpm --filter @guidesk/guide size:check` and `build`. If guide.js
    passes 14.5 KB gzip, the Benefits filter script moves into `benefits-filters.js`, loaded only
    by «Beneficios» the way chat is.
  - **Lighthouse.** `perf:lighthouse:guide` runs once at the end with fixtures that include the
    «Llegada» rows, a code and the slider (`apps/guide/src/fixtures/guide.ts`).
- **Rationale**: about 3.6 KB of headroom is enough by the estimate, but only just.
