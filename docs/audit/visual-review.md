# V1 visual review

The visual review V1 of [the implementation plan](../plans/commission-network-implementation.md)
(§5, V1). Each finding is classed as *fix* (the build differs from the mockup or the style),
*founder decision* (a new conflict between them) or *accepted*.

- **Status:** the palette check is done and decided. V1-01 (#113) and V1-02 (#115) are merged;
  V1-03 (the tokens, palette D «Selva») is in review. The screenshot set of every page follows, with the
  information-order notes (§3).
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
| V1-03 | Every page | The tokens move to palette D «Selva» (§1): the portal swaps to a gray page with white cards like the guide, selva replaces terracota on filled buttons, selected chips, segments and tabs, the darker green takes links, offers and icon tiles, G4's code card turns green with a visible «Tu código» label, the status pills take the new pairs, and the brand and token docs follow. An axe contrast pass over the 46 page shots at 390 and 1280 px in Selva finds no failures once six muted-on-fill spots are fixed (the calendar's guest count, the selected block's hint, two hovers, and from the audit the map's address placeholder and the current workspace's role line, which the shots cannot reach); the items axe cannot decide are text over photos and over the translucent bars. The focus ring keeps its 2 px offset on every green fill, so it is measured against the page or the card, never against the green (1.13:1). | fix (founder decision, palette D) | `fix-v1-grafito` (PR #116, built as B and then moved to D), after V1-02 |
| V1-04 | H8, H9 | Some status labels differ from §5.3's wording (H8 «Por responder» and «Confirmada», H9's reason labels). The tones are right; the words are not renamed in V1-02. | founder decision | listed for the founder's screen review |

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
- **Timing:** the current V1 changes finish first (#113, V1-02, V1-03). Then the founder reviews
  every page with the screenshot set and these notes, on the same private page, and structural
  changes are built only after that review.
