# Research: Guide v2

Decisions for the plan. Code facts come from a survey of `main` at fe5dbb6 (after spec 025). Vendor
facts come from the vendors' own pages, read on 2026-12-08.

## R1. Where the house data lives

**Decision:** New nullable columns on `property`, and the existing address columns keep their
meaning:
- `access_method` (`keybox`, `gate`, `gate_keybox`, `in_person`, `reception`).
- `check_in_note`: up to 200 characters.
- `wifi_network`: up to 64 characters. The password stays the `wifi_password` locked value with
  its public switch.
- `district_code`: the 5-digit Costa Rica territorial code, see R11.
- `latitude` and `longitude`: both or neither, within range.
- `health_center_name`, `health_center_phone`, `health_center_hours`, `health_center_latitude`,
  `health_center_longitude`.
- `gate_code_field_id`, `lockbox_code_field_id` and `wifi_password_field_id`: references to
  `restricted_value`, `ON DELETE SET NULL`.

For a Costa Rica house:
- otras señas is `address_line1` (≤ 200);
- `city` and `region` hold the cantón and provincia names, written by the API from
  `district_code`;
- `postal_code` is filled from the distrito unless the host edits it.

**Rationale:**
- The import, the duplicate-address check and every reader of the address keep working.
- The card designates exactly which codes it shows, so the reveal gate (R2) has an explicit list.
- The table already has table-level grants, so no new RLS work is needed.

**Alternatives considered:**
- Separate address and health-center tables: adds RLS and joins for one row per property.
- A flag on `restricted_value`: needs uniqueness rules per kind; references are simpler.

## R2. Revealing the card's codes

**Decision:** `GuestReveals` accepts a field when either:
- the published snapshot references it (today's gate); or
- it is one of the property's three designated fields.

Everything else stays as it is: device session, `inside` window, verification, 30 reveals an hour,
`restricted_value.guest_revealed`. The card renders the existing `.locked[data-field-id]`
placeholders, so the client reveal flow is reused unchanged.

**Rationale:**
- Codes show only on the stay link (a device session in the window).
- The property link never holds a code: the HTML has placeholders only, and the data is
  CDN-cached and public.

**Alternative considered:** freezing the designation into the snapshot. Rejected because a code
changed by the host would need a republish to show.

## R3. The booking channel

**Decision:**
- The channel comes from `stay.calendar_feed_id → calendar_feed.channel`: Airbnb, Booking.com or
  Vrbo. An `other` feed or a manual stay counts as `direct`.
- The guest session response adds `channel` only in the `before` and `inside` states.
- The chat's hand-off texts in `packages/domain/src/agent/replies.ts` gain channel-aware variants:
  «Escríbele a tu anfitrión por Airbnb.», and «Escríbele a tu anfitrión.» for direct stays.
- The worker picks the variant from the conversation's stay.
- The client draws the `ChannelHandoffCard` under the reply:
  - an «Abrir Airbnb/Booking.com/Vrbo» link, or the host's contact for direct stays;
  - «Tu pregunta le llega a tu anfitrión para que complete la guía».
- The links are the platforms' own pages:
  - Airbnb: `https://www.airbnb.com/guest/messages`;
  - Booking.com: `https://secure.booking.com/mytrips.html`;
  - Vrbo: `https://www.vrbo.com/trips`. Vrbo has no documented messages page; its listing pages
    link to Trips.

**Rationale:**
- No new host field.
- Free-text `stay.channel` labels stay internal.
- Naming the channel in the reply needs the agent eval run once (R15).

## R4. Extras statuses and channel

**Decision:**
- Keep the stored statuses and show them as:
  - `waiting` → Pendiente;
  - `confirmed` → Aprobado;
  - `declined` → Rechazado.
- `cancelled`, `host_cancelled` and `expired` keep their labels.
- Rejecting needs a reason: a reason code, plus text when the code is `other`. The guest sees the
  reason's label or the text.
- The portal buttons become «Aprobar» and «Rechazar».
- A new nullable `service_request.channel` (`whatsapp`, `email`) records the channel the guest
  chose. Older rows keep null.
- The domain and contracts reason lists gain `stay`, the reason the DB already allows.

**Rationale:** The spec asks for three visible states and a required reason. Renaming the stored
values would touch the worker, analytics, emails and migrations for no user-visible gain.

## R5. Request channels and urgent contact

**Decision:** A new table `workspace_contact`, one row per workspace, with:
- `whatsapp_number`: digits with the country code, 8–15 digits;
- `whatsapp_enabled`;
- `email` and `email_enabled`;
- `urgent_phone`, which defaults to the WhatsApp number when empty;
- `version`, `updated_by` and `updated_at`.

RLS follows migration 0027's pattern: forced RLS, a system policy, a member read policy, and
writes through a SECURITY DEFINER helper for owners and admins.

API: `GET` and `PUT /workspaces/:ws/contact`, with the `workspace.settings` capability and an
optimistic `version`.

Phone input:
- accepts `+506 8888 8888`, `8888-8888` (Costa Rica assumed for 8 digits) and other countries
  with `+`;
- stored as digits only.

The guide gets:
- `contact.whatsapp` and `contact.email` only when enabled;
- `contact.urgentPhone` always when set (public, like the emergency page).

**Rationale:**
- This is not an assistant setting.
- Spec 032 adds a per-property override in a table of its own.

## R6. The map frame in the guide

**Decision:**
- **Frame URL:** the Maps Embed API in place mode,
  `https://www.google.com/maps/embed/v1/place?key={key}&q={plus code}&zoom=16&language={lang}`.
  - The pin is sent as an Open Location Code (plus code) computed on the server from latitude and
    longitude. Google documents plus codes for `q`; it does not document `lat,lng`.
  - Encoding is about 40 lines in `packages/domain/src/maps/plus-code.ts`, tested against the
    reference vectors.
- **Iframe attributes:** `loading="lazy"`, `referrerpolicy="strict-origin-when-cross-origin"`
  (Google's recommendation; on HTTPS a cross-origin request carries the origin only), `title`,
  `allowfullscreen`.
- **Layout:** a placeholder box of the final size holds the address, and the frame sits inside it.
- **Headers:** `frame-src https://www.google.com` is added only to responses whose page draws the
  frame: the home, when a pin and a key exist. The emergency page links to the map instead
  (FR-015). The guide keeps
  `geolocation=()`.
- **Who builds it:** the API returns the plus code; the guide builds the URL with its own key
  (`GOOGLE_MAPS_API_KEY`, plain env), so the API holds no Maps key and the guide alone decides
  whether to draw the frame and send `frame-src`.
- **No key:** an empty or `unset` key means none, and no frame is drawn (FR-027).

**Rationale:** No script on the guide; the documented `q` form; the key restriction works with
the origin.

**Alternatives considered:**
- `q=lat,lng`: works in practice but is undocumented.
- `view` mode: has no marker.

## R7. Map, ride and message links

**Decision:** Built on the server by pure functions in `packages/domain/src/maps/links.ts`.
- **Google Maps:** `https://www.google.com/maps/search/?api=1&query={lat}%2C{lng}`, or the encoded
  printed address when there is no pin.
- **Waze:** `https://waze.com/ul?ll={lat}%2C{lng}&navigate=yes`, or `?q={address}`.
- **Uber:** `https://m.uber.com/looking?pickup=my_location&drop[0]={encoded JSON}`, where the JSON
  is `{"latitude":…,"longitude":…,"addressLine1":"{house name}"}`. This is the universal link in
  Uber's current docs; the older `/ul/?action=setPickup` form is no longer documented. Shown only
  with a pin.
- **WhatsApp:** `https://wa.me/{digits}?text={encoded}`.
- **Email:** `mailto:{email}?subject=…&body=…`.
- **Apple Maps** leaves the guide.

None of the links carries a code or a stay token, and tests assert it.

**Brand rules, recorded for the founder:**
- **Uber:** the logo is black or white only, and the Uber glyph is not for partners. Anything that
  shows Uber's logo needs Platform Partner Brand Desk approval (about 3 to 5 business days) before
  launch. On 2026-12-09 the founder decided «Sin logo por ahora», so 026 ships no Uber logo (R8).
- **WhatsApp:** Meta's guidelines say only that the logo's colors must not change. They don't cover
  the unchanged white glyph on the founder's `#008069` (Q19); the build follows Q19.

## R8. Logo assets

**Decision:**
- **WhatsApp (founder decision 2026-12-09, «Fusionar la 026 con solo texto (Recomendado)»):** 026 ships `WhatsAppButton`
  with its label only, keeping Q19's colors (white on `#008069`, `#075E54` pressed), size and
  position. The official glyph, an SVG hosted by Guidesk and taken only from Meta's WhatsApp brand
  page, is a follow-up (plan.md Follow-ups): that page's logo pack sits behind a terms checkbox
  that only the founder accepts.
- **Uber (founder decision 2026-12-09, «Sin logo por ahora»):** «Pedir Uber» is a text link in the
  guide's neutral pill style, like Google Maps and Waze, with the same deep link (R7). It has no
  Uber logo, glyph, black style, placeholder or flag. Uber's Platform Partner Brand Desk must
  approve any use of the logo first. If the founder gets that approval, a later spec adds the logo
  in black or white only, using the app icon, not the glyph.

**Rationale:** A logo drawn from memory would break the owners' guidelines. Downloading a file
needs the founder's approval.

## R9. Reading a pasted map link («Pegar enlace»)

**Decision:** `POST /maps/link {text}` returns `{latitude, longitude}` or `link_not_understood`.
It reads, in order:
- plain coordinates (`9.93, -84.08`, with a comma or a space);
- Google Maps: `!3d…!4d…` (the pin), `?q=` or `query=` with `lat,lng`, then `@lat,lng` (the map
  center, the weakest);
- Waze: `ll=` or `latlng=`.

Short links:
- only `https://maps.app.goo.gl/…` and `https://goo.gl/maps/…`;
- one request with `redirect: "manual"` and a 3-second timeout, reading only the `Location`
  header;
- the result is parsed as text, with no further request.

Anything else answers `link_not_understood` with no request. No Google API is called.

The handler's resolver is injectable, so tests never reach the network. A counter records outcomes
without the URL.

**Rationale:** It makes no billed call, and it is not open to server-side request forgery: fixed
hosts, no redirects followed, no body read.

## R10. The pin picker

**Decision:**
- **Component:** `MapPicker` in the portal, on `/properties/[id]/details` and
  `/properties/new/blank`.
- **Loading:** on «Abrir mapa», a nonced `<script>` loads
  `https://maps.googleapis.com/maps/api/js?key=…&loading=async&callback=…`. With
  `'strict-dynamic'`, the loader's own scripts are trusted.
- **Map:** the classic `google.maps.Marker`, draggable. A click or tap on the map moves it, so the
  pin can be placed without dragging (WCAG 2.5.7). `AdvancedMarkerElement` needs a map ID from
  Google Cloud, a further founder step; `Marker` is deprecated but not scheduled for removal.
- **Types:** a minimal local declaration, with no `@types/google.maps`.
- **CSP:** `proxy.ts` sends a picker variant on those two paths only. It adds:
  - `https://maps.googleapis.com` and `https://maps.gstatic.com` to `script-src`, `img-src` and
    `connect-src`;
  - `https://fonts.googleapis.com` to `style-src`;
  - `https://fonts.gstatic.com` to `font-src`;
  - `frame-src https://www.google.com`;
  - `worker-src blob:`.

  It starts without `'unsafe-eval'`. The staging outcome is written in ADR-0011.
- **Permissions:** `next.config.ts` sends `geolocation=(self)` on the two routes. The links to them
  are plain `<a>`, so the page's headers apply on load (the interview precedent).
- **Shortcuts:** «Pegar enlace» (R9) and «Usar mi ubicación» (`navigator.geolocation`, asked once
  on click) work with or without the map.
- **No key:** the picker shows the shortcuts and the coordinates.

## R11. The Costa Rica address list

**Decision:** `packages/domain/src/properties/cr-divisions.ts`, generated by
`packages/domain/scripts/generate-cr-divisions.ts` from a checked-in CSV.
- **Source:** the Instituto Geográfico Nacional's district layer ("DTA (Límite Distrital)", data
  version 2026-04-10), attributed in NOTICE.md.
- **Contents:** 7 provincias, 84 cantones and 494 distritos with official names.
- **Postal codes:** the postal code is the territorial code (provincia, cantón, distrito digits),
  confirmed by cross-checks.
- **Codes to check by hand** in the Correos lookup before launch, which may still list the old
  numbers. The postal code stays editable meanwhile:
  - Monteverde 61201 (formerly 60109);
  - Puerto Jiménez 61301 (formerly 60702);
  - the new distritos Puente Salas 40207, Pijije 50405 and Cabagra 60310.
- **Exports:** the API imports it through the package root. The portal imports it through a new
  subpath export, `@guidesk/domain/cr-divisions`, loaded on demand on address pages only.
- **Validation:** a test checks the counts, unique codes, and that every distrito sits in its
  cantón and provincia.

## R12. Printing the address

**Decision:** One helper, `printAddress(property)`, in `packages/domain/src/properties/address.ts`:
- **Costa Rica order:** «otras señas; distrito, cantón, provincia, código postal».
- **Copy line:** one line in the migration form's order.
- **Other houses:** today's join.

It replaces the four places that join the address today (guest guide service, guide view service,
stay messages, assistant pipeline).

## R13. The spreadsheet template

**Decision:** The template stays a CSV file, written with a byte-order mark and `;` for Spanish,
so it opens in Excel; the H4 «plantilla de Excel» is this file.

New columns:
- `accessMethod` (the five values in Spanish and English);
- `gateCode` and `lockboxCode`;
- `provincia`, `canton` and `distrito` (names, matched without accents or case);
- `otrasSenas`, `postalCode` and `mapLink`.

As built, the address reuses the existing column keys, so files written before spec 026 still
read:

| Key | Spanish header | English header | Old headers kept as aliases |
| --- | --- | --- | --- |
| `region` | Provincia | Province or state | Provincia o región / State or region |
| `city` | Cantón | Canton or city | Ciudad / City |
| `district` (new) | Distrito | District | — |
| `addressLine1` | Otras señas | Address details | Calle y número / Street and number |
| `accessMethod` (new) | Método de acceso | Access method | — |
| `gateCode` (new) | Código de portón | Gate code | — |
| `lockboxCode` (new) | Código de caja | Lockbox code | — |
| `mapLink` (new) | Enlace del mapa o coordenadas | Map link or coordinates | — |

Row rules:
- a distrito is matched only when the country is blank or CR; a match sets the official
  provincia and cantón names, the district code, a blank postal code to the district code, and a
  blank country to CR; no match is the warning `unknown_district`;
- an unknown method is the error `invalid_access_method`; only the codes the method uses are
  kept (`code_missing` and `code_not_used` are warnings); a code over 200 characters is
  `too_long`; errors in the method and code columns, like the calendar link, leave the row
  creatable;
- a map link that `readMapLink` cannot read (short links included) is the warning
  `link_not_understood`;
- at import the codes become locked values listed in Llegada, designated on the property.

Code handling:
- codes are encrypted into new `import_item` columns (`gate_code_ciphertext`,
  `lockbox_code_ciphertext`), blanked in `row_values`, and never logged;
- the error file leaves both code columns empty;
- the template's instruction row changes from "never type codes" to "the codes are stored
  encrypted and never shown again".

The «Código» review column reads Lista or «Se crea sin código».

**Rationale:** The sandbox rejects ZIP-based files, and no spreadsheet library is in the repo.
Reading `.xlsx` would add a dependency and a parser in the sandbox for no gain over a file Excel
opens.

## R14. Blocks: steps, documents, video, tiles

**Decision:**
- **New item kinds:**
  - `step`: an optional image (`media_id`) and the item text as two short paragraphs, the title
    (≤ 60) and the line (≤ 160);
  - `document`: a PDF media object (new media kind `document`, ≤ 10 MB, type checked by the
    sandbox), with a title (≤ 80).
- **Videos:** the caption is the video item's text, and the poster is the block's first image.
  Videos are not re-encoded and there is no frame extraction.
- **Tiles:** the block's first image is the tile photo.
- **Serving:** documents go through the guest media route as a 302 to a signed URL, with
  `Content-Disposition: inline`.
- **Check-in steps:** the check-in block is the `arrival` section kind, and G1's «Ver los pasos
  con fotos ›» shows when it has at least one `step` item.
- **Warnings:** step text gets the same code warning as the note (FR-019).

## R15. Paid evals

**Decision:** 026 touches three paths that trigger paid suites:
- `packages/domain/src/guides/`: `template.ts` kinds and sources;
- `packages/domain/src/agent/`: `replies.ts`;
- `packages/domain/src/properties/restricted-values.ts`.

So the guide, agent and extraction suites each run once on the real model, about USD 1.05. As
before:
1. The branch is pushed without a PR, and the auditor reviews it.
2. Findings are fixed in one batch.
3. Then the PR opens.

The running total goes from about USD 2.55 to about 3.60 of 20.

## R16. The install card

**Decision:**
- Where the browser fires `beforeinstallprompt`, «Instalar» calls `prompt()`.
- On iOS Safari, a sheet shows the share-sheet steps.
- The card hides in `display-mode: standalone` or after installing, and stays out of the HTML when
  script is off.

The manifest stays as it is.

## R17. Stay-aware parts in a cached page

**Decision:** The guide HTML stays public and CDN-cached (`s-maxage=60`), and it renders the
property-link view:
- the method without code;
- the extras catalog with «Podrás pedirlos durante tu estadía»;
- the generic hand-off.

After `GET /guest/session` answers `before` or `inside`, `guide.js` upgrades the page:
- reveal buttons on the card's code rows;
- «Pedir» on extras;
- the channel in the hand-off.

The distance to the health center is computed on the server with the haversine formula, and
printed «a 4,2 km en línea recta» (one decimal under 10 km, whole kilometers above).

**Rationale:**
- Codes can't leak through the cache, because the HTML never holds them.
- With no script, the out-of-stay view is the safe default.
