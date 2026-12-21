# 0011. Google Maps as a recorded third-party exception

- **Status:** Accepted
- **Date:** 2026-12-08
- **Deciders:** Founder
- **Related:** [UI integration plan §5.4, C4, C16, C25, Q18, Q20](../../plans/commission-network-ui-integration.md) ·
  [ADR-0010](0010-guest-guide-server-rendered-without-client-framework.md) ·
  [Security SEC-11, SEC-19, SEC-29](../security.md#4-controls) · [Performance §2](../performance.md#2-guest-guide-delivery) ·
  [Constitution VI and VII](../../../.specify/memory/constitution.md)

## Context and problem statement

The commission network needs places on a map:

- the guest sees the house in G1 «Cómo llegar» and each business in G5;
- hosts place their house's pin in H4 (manual entry) and H5 («Editar datos de la casa»);
- staff place each business's pin in A2.

Until now the design system allowed no third-party scripts, fonts, images or embeds, and the
guide sent links to map apps instead of a map. On 2026-12-08 the founder asked for a drawn map
(C16) and chose Google Maps over a self-hosted map stack (Q18). A new vendor needs an ADR
(constitution VII), and the change bends the CSP and the Permissions-Policy, so the limits must be
written down.

The same pages add two brand exceptions, decided the same day: the WhatsApp button (C4, Q19) and
«Pedir Uber» (C25). This ADR records them too, so every third-party exception sits in one place.

## Decision drivers

- A real map where the pages ask for one, with the smallest change to the guide's script budget
  (15 KB) and to its no-script, cache-friendly design (ADR-0010).
- No widening of the CSP outside the pages that need it.
- No leak of a stay token or a property link through the referrer.
- Low, predictable cost at pilot scale and at 50 zones.
- A solo developer: nothing to host or update beyond what is needed.
- The guide must keep working when the map does not load.

## Considered options

1. **Links only** (today): Google Maps, Waze and «Pedir Uber» links, no drawn map.
2. **Self-hosted MapLibre with PMTiles** built from OpenStreetMap data, served from our storage.
3. **Google Maps:** the Maps Embed API (an iframe) in the guide and the Maps JavaScript API in
   the pin pickers.

## Decision outcome

Chosen option: **(3) Google Maps**, because the founder chose it (Q18) and because it needs no map
code in the guide: the guest views are a server-built iframe, and the script runs only in the
portal pickers.

### Where it is allowed

| Surface | API | Pages and routes |
|---|---|---|
| Guest guide | Maps Embed API, an `<iframe>` | G1 «Cómo llegar» and G5 business detail only |
| Portal guide preview | Maps Embed API, the same `<iframe>` | H7 «Vista previa», which shows G1 (amendment 2026-12-14) |
| Portal pin pickers | Maps JavaScript API | H4 manual property entry, H5 «Editar datos de la casa», A2 business form only |

Nothing else may load Google Maps. G4 stays a list with distances, and G6 and G8 keep links.
Distances are computed on our server from the stored latitude and longitude, with no Google
call. Places Autocomplete and Geocoding are not used in v1, because both are billed per request.

### Guide (G1, G5)

- **The iframe.** Its URL is built on the server
  (`https://www.google.com/maps/embed/v1/place?key=…&q={lat},{lng}&zoom=…&language={lang}`), so
  the guide adds no script. It has `loading="lazy"`, a `title` with the place's name, and a
  placeholder of its final size with the written address (no layout shift). It is never the LCP
  element. Google's own attribution and «Ver mapa más grande» link stay; nothing is laid over the
  frame.
- **Referrer.** The guide sends `Referrer-Policy: no-referrer` (`apps/guide/src/headers.ts`), and a
  referrer-restricted key needs one. The iframe sets `referrerpolicy="origin"`, so Google gets only
  the guide's origin. The path, which holds the property link or comes after a stay-link exchange,
  never leaves.
- **CSP.** Today the guide sends `default-src 'none'` with no `frame-src`. The G1 and G5 responses
  add `frame-src https://www.google.com`, and nothing else. Guest views need no script exception.
- **Location.** The guide keeps `geolocation=()`. The map never asks for the guest's location;
  Uber asks for the pickup in its own app.

### Portal pickers (H4, H5, A2)

- **Loading.** The Maps JavaScript API loads only when a picker opens, with the CSP nonce, outside
  the route's first-load bundle. Our picker code is a small lazy chunk.
- **CSP, per route only (Q20).** `apps/portal/lib/csp.ts` builds one policy today. It gains a
  picker variant that `apps/portal/proxy.ts` sends on the picker routes only. Every other portal
  route keeps today's policy.
  - The variant starts from Google's CSP guide for the Maps JavaScript API (updated 2026-11-19,
    read 2026-12-08): Google's map hosts in `img-src` and `connect-src`, `frame-src` for Google,
    `font-src https://fonts.gstatic.com`, `style-src https://fonts.googleapis.com`,
    `worker-src blob:`, and `blob:` in `script-src`.
  - **No `'unsafe-eval'` at first.** The picker is built without it. It is added only if the
    picker fails without it, and then this ADR gets a dated amendment that says what failed.
  - **Hosts are narrowed** from Google's list to what the staging CSP reports show (for example
    `maps.googleapis.com` and `maps.gstatic.com`).
  - No other source rides on the exception.
- **Referrer.** The portal sends `strict-origin-when-cross-origin`, so the key restriction works
  as is.
- **Shortcuts.** «Pegar enlace» reads coordinates from a pasted Google Maps or Waze link, or typed
  coordinates, on our server with no billed Google call. «Usar mi ubicación» asks the browser once.
  Placing the pin works by tap or click, not only by drag (WCAG 2.5.7).

### Permissions-Policy

`apps/portal/next.config.ts` sends `geolocation=()` on every route today. Only these routes get
`geolocation=(self)`, through the same per-route rule the interview uses for the microphone:

- the picker routes («Usar mi ubicación»);
- the provider panel's purchase registration (P3) and «Vinieron: registrar» (P6), because a
  purchase needs a location (C18, [ADR-0013](0013-provider-panel-browser-page-with-offline-queue.md)).

### Keys

- **One key per stage** (UI plan §5.4), created by the founder in a Google Cloud project with
  billing on, stored as the SST secret `GoogleMapsApiKey` and passed to the guide renderer and the
  portal at run time, never committed.
- The key is restricted by HTTP referrer to the stage's guide and portal origins, and by API to the
  Maps Embed API and the Maps JavaScript API.
- Splitting it into an embed key and a picker key is a later option if the usage reports show a
  need; it would be a change to this ADR.
- The keys show in the page by design; the restrictions are what protect them.

### Cost

From Google's price list (<https://developers.google.com/maps/billing-and-pricing/pricing>),
updated 2026-11-19 and read on 2026-12-08:

| SKU | Used by | Free per month | After the free use |
|---|---|---|---|
| Embed | G1, G5 | Unlimited | No price listed |
| Dynamic Maps | The pickers in H4, H5 and A2 | 10,000 map loads | USD 7.00 per 1,000 up to 100,000, then lower tiers |
| Autocomplete Requests | Not used in v1 | 10,000 | USD 2.83 per 1,000 |
| Geocoding | Not used in v1 | 10,000 | USD 5.00 per 1,000 |

- Google adds up the usage of every project on the billing account.
- Pickers open only when a host or staff member sets up or edits a house or a business, so usage
  should stay far under 10,000 loads a month.
- **Guards:** a daily quota on the Maps JavaScript API, and a budget alert in Google Cloud.
- The spec that builds each part checks the price list again first.

### Privacy

Google Maps becomes a subprocessor, next to the Google sign-in already in use. The privacy page
(W3, Q17) and the subprocessor register (SEC-19) say:

- the G1 and G5 map is a Google frame that receives the guide's origin and the place's coordinates;
- Google may set its own cookies inside the frame;
- the pickers send the house's or the business's location to Google while the pin is placed.

### Fallback without a key or a map

- **Guide:** the placeholder stays with the written address; Copiar, Google Maps, Waze and
  «Pedir Uber» still work. With no key configured, the guide shows no iframe at all.
- **Pickers:** «Pegar enlace», «Usar mi ubicación» and the coordinates as text still set the pin.
- No pin yet: G1 hides the map and «Pedir Uber».

### Other recorded third-party exceptions

These are the only other exceptions to the rules of a single action color and no third-party
brand assets, scripts or embeds:

- **WhatsApp as `wa.me` links.** One `WhatsAppButton` for every WhatsApp action (G5, G7, G9, H8,
  P6): a white label and logo on WhatsApp's dark green `#008069`, and `#075E54` when pressed (C4,
  Q19). Guidesk never sends or reads those messages; the guest's own WhatsApp opens.
- **Uber as a deep link.** «Pedir Uber» in G1 is Uber's universal link
  (`https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=…`), built on the
  server from the pin, with no script, never carrying a code (C25).
- **Logos.** The WhatsApp and Uber logos are inline SVGs that we host, drawn with presentation
  attributes or classes (no `style` attribute), following each owner's brand guidelines.
- **The WhatsApp glyph (amendment, 2026-12-10).** The founder downloaded Meta's WhatsApp brand
  pack and accepted its terms («Lo descargo yo»). Only the white digital glyph,
  `Digital_Glyph_White_RGB_2026.svg`, is in the repository, byte for byte, in
  `packages/ui/assets/whatsapp/`.
  - `WhatsAppGlyph` (and the chat's hand-off button) draws its two paths with its white fill and
    viewBox; a unit test compares them with the file and checks the file holds only shapes.
  - It sits beside the label on every `WhatsAppButton`, and on «Reservar por WhatsApp» (spec 030),
    at 20 px with more than a quarter of that
    clear on every side, hidden from assistive technology; «WhatsApp» stays in the label, in the
    button's font. Meta's guidelines page sets no clear space or minimum size, so these are ours.
  - Meta's page allows no change to the glyph or its colors: the white variant is official and
    unchanged, and only the button's `#008069` is ours (white on it is about 4.9:1).
  - Meta's page does not address a glyph beside a call to action such as «Pedir por WhatsApp».
    Its rule against combining the WhatsApp name or logos with other words is read as forbidding a
    merged mark; the glyph stays a separate element with its own clear space. This reading is
    recorded as a risk; if Meta objects, the button goes back to its label.
  - Meta's guidelines require no attribution, ™ or ® notice, or credit line, so none is added.
  - The repository is public, so committing the file publishes Meta's SVG byte for byte. The
    auditor asked the founder to confirm that the brand terms allow this, and the founder chose to
    keep the file as it is («Dejar el archivo tal cual», 2026-12-10). If Meta's terms or Meta itself
    say otherwise, the file goes and its sha256 and path data stay, with the test on the path data.

Instagram, TikTok, Google Maps and Waze links stay text links without logos (C23). Block videos
are host uploads only, with no YouTube or Vimeo player (Q9).

### Consequences

- Good: the drawn map the founder asked for, with no map script in the guide and no change to the
  guide's 15 KB and 150 KB budgets, which measure our own files.
- Good: the CSP and Permissions-Policy exceptions are per route and testable.
- Good: no map stack to host or update.
- Bad: a new subprocessor, and Google cookies inside the guide's map frame.
- Bad: cost exposure beyond 10,000 picker loads a month, held by a quota and a budget alert.
- Bad: if Google's CSP needs `'unsafe-eval'`, the picker routes run with it.
- Bad: the founder must create the Google Cloud project and key before spec 026 can show maps;
  until then the no-key fallback ships.

### Confirmation

- Header tests: `frame-src https://www.google.com` only on G1 and G5; the picker CSP variant only on
  the picker routes; `geolocation=(self)` only on the routes listed above; every other route keeps
  today's headers.
- An e2e test checks the iframe's `referrerpolicy="origin"` and that the no-key fallback works.
- Lighthouse CI keeps the text LCP on G1 and G5; the bundle check keeps the picker routes' first
  load under 175 KB.
- The Google Cloud budget alert and the daily quota exist before the first staging deploy with keys.
- Revisit this ADR if usage nears the free tier, if Google changes its prices or CSP needs, or if
  `'unsafe-eval'` turns out to be required.

## Amendment 2026-12-09: as built in spec 026

Spec 026 built the G1 frame and the H4 and H5 pickers
([research R6 and R10](../../../specs/026-guide-v2/research.md)). Where the build differs from the
text above, this section wins.

- **The Embed URL** is built on the server as
  `https://www.google.com/maps/embed/v1/place?key={key}&q={plus code}&zoom=16&language={lang}`
  (`apps/guide/src/components/home.tsx`). The pin goes as an Open Location Code computed from the
  stored latitude and longitude (`packages/domain/src/maps/plus-code.ts`), because Google documents
  plus codes for `q` and does not document `lat,lng`.
- **The frame's referrer policy** is `strict-origin-when-cross-origin`, Google's recommendation,
  not `origin`. On HTTPS both send Google only the guide's origin, so the path with the property
  link or the stay exchange still never leaves. The e2e and header tests check this value.
- **The picker CSP's hosts are narrowed** to `https://maps.googleapis.com` and
  `https://maps.gstatic.com` in `script-src`, `img-src` and `connect-src`, plus
  `https://fonts.googleapis.com` in `style-src`, `https://fonts.gstatic.com` in `font-src`,
  `blob:` in `worker-src` and `frame-src https://www.google.com` (`apps/portal/lib/csp.ts`). The
  variant applies only to `/properties/{id}/details` and `/properties/new/blank` (`isPickerPath`),
  which are also the only routes with `geolocation=(self)` so far.
- **`'unsafe-eval'` is not in the picker CSP.** Whether the picker needs it is checked once on
  staging after the founder sets the `GoogleMapsApiKey` secret. CI and local runs have no key and
  take the no-key path. If it is needed, a dated amendment here says what failed.
- **No Uber logo.** On 2026-12-09 the founder decided «Sin logo por ahora»: «Pedir Uber» is a text
  link in the guide's neutral pill style, with the same deep link. Uber's Platform Partner Brand
  Desk must approve any use of its logo first; a later change adds it, in black or white and using
  the app icon, only after that approval. Only the WhatsApp logo remains a hosted SVG.
- **No key yet:** until the founder sets the staging key, the guide shows the written address and
  the link pills with no frame, and the pickers set the pin from «Pegar enlace», «Usar mi
  ubicación» or typed coordinates.

## Amendment 2026-12-14: the host's guide preview (spec 032c)

Spec 032c shows the host the guest page itself in H7 «Vista previa»
([research R1 and R3](../../../specs/032c-host-portal-v2-finish/research.md)), so G1's «Cómo
llegar» map appears there too. The founder approved this on 2026-12-14 (032c question 1: show
the real map, and list the preview here). The Maps keys are still a founder gate; until they exist,
the preview falls back as the guide does, to the address and the map pills.

- **The same frame.** The preview renders the guide's own G1 markup, with the same Embed URL and
  `referrerpolicy="strict-origin-when-cross-origin"`. Google gets only the portal's origin, which
  the key's referrer restriction already lists. The preview's addresses hold a property ID and no
  token.
- **CSP.** The portal adds `frame-src https://www.google.com` on
  `/{locale}/properties/{id}/guide/preview` only (`isMapFramePath` in `apps/portal/lib/csp.ts`),
  with no Maps script, font or image host. Every other portal route keeps its policy; the picker
  routes keep theirs.
- **Cost.** Embed loads are free, so a host's previews add no billed use.
- **No key:** the preview shows the written address and the link pills, as the guide does.

## Amendment 2026-12-15: map app logos (spec 036b GH-3, V2b-3)

The founder asked for Google Maps, Waze and Uber as logos only under the map (GH-3) and chose
V2b-3 option B on 2026-12-15: all three icons now. After seeing them on staging the same day, the
founder changed GH-3: each logo sits inside a button with the app's name. This supersedes C23 for Google Maps and Waze
(«stay text links without logos») and the 2026-12-09 «Sin logo por ahora» for Uber.

- **Uber without approval.** Uber's Platform Partner Brand Desk has not approved this use. The
  founder decided to show the icon anyway. This is a recorded risk: if Uber objects, the Uber
  button goes back to «Uber» as text with the same deep link. Google Maps and Waze follow the same
  rule if their owners object.
- **Sources (founder decision, 2026-12-15).** Google's brand pages allow linking to Maps with
  text or a button, but list the Maps logo and pin as protected marks and offer no public
  download; Waze offers only a brand-usage request form. The founder supplied the three files
  instead, downloaded from SVG Repo (svgrepo.com), not from the owners, and took that risk under
  V2b-3 = B. They are kept unchanged, the SVG Repo comment included, so the source stays visible:

  | Repo file | Supplied as | SHA-256 | Content |
  |---|---|---|---|
  | `google-maps.svg` | `google-maps-svgrepo-com.svg` | `d8357ec300e8…26001e` | The current Google Maps pin, five filled shapes, no tile |
  | `waze.svg` | `waze-svgrepo-com.svg` | `3f5b1ab4e871…fdffa3` | The black outline glyph, no tile |
  | `uber.svg` | `uber-svgrepo-com.svg` | `bf2c63aca773…e5d700b` | The white «Uber» wordmark on a black rounded tile |

  The founder first sent the pre-2020 folded-map icon, then replaced it the same day with the
  current pin; the old file is not in the repo. The implementer drew and fetched none of them.
- **One slot per mark.** Each file sits byte for byte in `packages/ui/assets/maps/`.
  `MAP_MARKS` in `packages/ui/src/brands/map-marks.ts` holds each file's bytes as a
  `data:image/svg+xml;base64,` address, and a unit test checks they equal the file and that the
  file is self-contained (no script, handler, embedded content or outside reference; any `href`
  or `url()` must point inside the file). An empty slot leaves the app's name alone in its
  button, so removing a mark is its file and its entry.
- **Drawing.** `MapLinks` draws each mark as an image (both pages' `img-src` already allow
  `data:`), so the file is used as it is: its ids and title stay inside it and it can run
  nothing. The three are equal secondary buttons with the mark at 24 px and the app's name; the
  button adds no tile or ring around the mark, and Uber's file keeps its own black tile. No mark
  is recoloured. The image's text alternative is empty, and the link's name says what it does («Abrir en Google Maps», «Abrir en Waze», «Pedir un Uber»). No words
  that suggest a partnership.
- **Merge gate.** Met on 2026-12-15: the three files are in.

## Amendment 2026-12-16: the same buttons on a business's page (spec 038 FR-001, FR-002)

The founder asked on 2026-12-16 for Google Maps, Waze and Uber on every business's page (G5), as the
house has them. GH-3 and V2b-3 had limited the three marks to the house's map.

- **Same component.** `MapLinks` draws them under the business's map, with the same files, sizes and
  spoken names as the house's. No file is added or changed, and the recorded risk of 2026-12-15
  covers this page too: if an owner objects, its mark goes from both places at once.
- **What shows.** With a pin, the three. With an address and no pin, Google Maps and Waze. With
  neither, none.
- **Links.** Our server builds them (`mapLinks()` in `packages/domain/src/maps`) from the business's
  own pin, address and name. Nothing about the guest, the stay or the house goes in them. They open
  with `rel="noopener noreferrer"`.
- **Frames and CSP don't change**: G5 already has the Embed frame.
- **«Canjear puntos» (G6)** now leads to the address on the business's page, not to Google Maps.
  G8 keeps its links.

## Amendment 2026-12-21: platform icons in the host's calendar (spec 040 item 16)

The founder asked for each stay's platform as an icon in the host's calendar and chose the
platforms' own icons, as with Uber (founder's call, 2026-12-21). This is the same kind of recorded
risk as the map logos, in the host's portal only: no guest page shows them.

- **No approval.** Neither Airbnb nor Booking.com has approved this use, and nothing in the product
  says or suggests that they did, or that Guidesk is their partner. If either objects, its slot is
  emptied and its stays get the neutral mark; the platform's name never leaves the calendar.
- **Sources (founder, 2026-12-21).** The founder supplied both files, downloaded from SVG Repo
  (svgrepo.com), not from the platforms. The implementer drew and fetched neither. Both are black
  outline glyphs on a 192 × 192 box, with no tile:

  | Repo file | Supplied as | SHA-256 supplied | SHA-256 in the repo |
  |---|---|---|---|
  | `airbnb.svg` | `airbnb.svg` | `d0a13da6634b…864669` | `e889d368a1eb…234ebc` |
  | `booking.svg` | `booking.svg` | `357605ce4449…419059` | `5bcce2a69642…00ac37` |

- **Cleaned, not redrawn.** Unlike the map logos, the files in the repo are not byte for byte the
  supplied ones. The implementer removed what an image doesn't need and kept every drawn shape and
  its numbers: the XML prolog, the fixed 800 px size, Airbnb's clip path (a rectangle as big as
  the box, so it clipped nothing) and Booking.com's one-stop gradient, which draws plain black, now
  written as `#000000`. The SVG Repo comment stays, so the source stays visible. With no ids or
  references left, the files reference nothing at all.
- **Vrbo, direct stays and every other channel** get the neutral house icon from our own set. No
  Vrbo file was supplied, and none is needed for the name to show.
- **One slot per mark.** Each file sits in `packages/ui/assets/platforms/`. `PLATFORM_MARKS` in
  `packages/ui/src/brands/platform-marks.ts` holds its bytes as a `data:image/svg+xml;base64,`
  address, and a unit test checks they equal the file and that the file is self-contained (no
  script, handler, style, id, `href`, `url()` or outside address). A stay's channel picks its slot
  by the exact name feeds give it («Airbnb», «Booking.com»).
- **Drawing.** `PlatformMark` draws a filled slot as an image (the portal's `img-src` already allows
  `data:`), at 16 px on a bar and 20 px in a list, with an empty text alternative. The platform's
  name is always beside it as text or in the link's name, never the icon alone, and the legend
  names each one. No mark is recoloured or put on a tile.
- **Merge gate.** Met on 2026-12-21: both files are in.

## Pros and cons of the options

| Option | Pros | Cons |
|---|---|---|
| Links only | No vendor, no CSP change, no cost | No drawn map; the founder rejected it (C16) |
| MapLibre with PMTiles | No subprocessor, no per-load cost, full CSP control | A map stack to build, host and update (tiles, styles, fonts, a JavaScript library in the guide or a static image service); more work for one developer |
| Google Maps (Embed and Maps JavaScript API) | No map code in the guide; familiar to guests and hosts; free Embed; a free tier for the pickers | New subprocessor and cookies; per-route CSP exceptions; cost beyond the free tier; keys to manage |

---

*Change log:*
- 2026-12-08: first version, for the commission network.
- 2026-12-09: amendment for spec 026 as built (Embed URL, referrer policy, narrowed picker hosts,
  no Uber logo).
- 2026-12-14: amendment for spec 032c: the map frame in the host's guide preview.
- 2026-12-15: amendment for spec 036b: the map app logos (V2b-3 = B), Uber's without approval; then
  each logo inside a button with the app's name (GH-3 as changed).
- 2026-12-16: amendment for spec 038: the same three buttons on a business's page (G5).
