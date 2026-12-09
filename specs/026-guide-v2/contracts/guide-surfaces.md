# Guide surfaces: Guide v2

The guest guide (`apps/guide`) renders on the server from `GuestGuide` ([api.md](api.md)) and
upgrades with `guide.js` once `GET /guest/session` answers. Every text exists in Spanish (casual
and formal) and English.

## Home (`/g/{publicId}/{lang}`)

Order, top to bottom:

1. **Bar:** back, house name, language, emergency icon (unchanged).
2. **Check-in card** (G1):
   - «Entrada desde las 15:00 · Salida hasta las 11:00» in the property's zone;
   - one row per access method (`checkIn.rows`): icon, label, and for a row with `fieldId` a
     `.locked[data-field-id]` placeholder. On the property link the row reads «El código se ve con tu
     enlace de estadía» (FR-003);
   - the host's note in quotes, when set;
   - «Ver los pasos con fotos ›» when `stepsHref` is set.
3. **Wi-Fi cell:** network with Copiar; the password shows when public, otherwise as a locked
   placeholder; nothing when no Wi-Fi is set.
4. **«Cómo llegar»** (`address` and `map`):
   - the printed address with Copiar (copies `copyLine`);
   - the map box: a fixed 16:9 box; with `map.plusCode` and the guide's key, an `<iframe loading="lazy"
     referrerpolicy="strict-origin-when-cross-origin" title="Mapa de {casa}" allowfullscreen>`
     inside it; without it, the box is not drawn (FR-027);
   - pills: «Google Maps», «Waze», and «Pedir Uber» when `uberUrl` is set. Each opens in a new tab
     with `rel="noopener noreferrer"`.
5. **Block tiles:** two columns, photo (or a tinted icon), title; emergency is not a tile.
6. **Extras row** when the catalog is visible (unchanged).
7. **Install card** (R16): hidden without script and when installed.
8. **Tab bar:** Inicio, Extras (when visible), Chat. The Beneficios slot is not rendered (028).

## Section (`/g/{publicId}/{lang}/{sectionId}`)

- **Video:** `<video controls playsinline preload="metadata" poster="{first image of the block}">`
  with its caption below.
- **Photos:** unchanged (srcset).
- **Steps:** a numbered list; each step has an optional photo, a title and a line.
- **Documents:** a row per PDF with its title, «PDF · 1,2 MB» and «Abrir», which links to the guest
  media route (`target="_blank"`, `rel="noopener"`).
- **Footer:** «¿Te queda una duda? Pregúntale al asistente ›», which opens the chat sheet.

## Emergency (`/g/{publicId}/{lang}/emergency`)

1. **Call button:** the country's emergency number (unchanged).
2. **Address card:** printed address with Copiar and «Abrir en el mapa» (the Google Maps link). No
   map frame on this page.
3. **Health center card:** name, hours, «a 4,2 km en línea recta», and «Cómo llegar» (Google Maps
   link to the center's pin). With `phone`, a «Llamar» button. Not drawn when the host set none.
4. **Host's urgent contact:** «Llamar a tu anfitrión» (`tel:`) and, when WhatsApp is enabled, the
   WhatsApp button.
5. **Emergency section items:** unchanged.

## Extras (`/g/{publicId}/{lang}/extras`, `/g/{publicId}/{lang}/extras/{extraId}`)

- **Outside a stay** (no session, `public` or `ended`): the catalog with «Podrás pedirlos durante
  tu estadía» and no «Pedir».
- **Catalog:** photo, name, line, price and «Pedir», plus the line «El pago se coordina directo con
  tu host. Guidesk no cobra los extras».
- **«Pedir»** is a link to `/extras/{extraId}` (C19). With script it opens as a bottom sheet on
  phones and a dialog on desktop; without script it is that page, which says a request needs the
  stay link.
- **In a stay**, the request form: date, time, quantity, note, then the channel choice (WhatsApp
  first when enabled; email when enabled). With one channel, the sheet shows a single button.
- **Sending:** the client POSTs, and only after the request is saved navigates to `channelUrl`. The
  guide only serves GET, so asking needs script, as it does today; without script the page stays
  the out-of-stay view (research R17).
- **List of requests:** status chips Pendiente, Aprobado, Rechazado (with the reason), plus the
  existing cancelled and expired labels; «Abrir WhatsApp» or «Abrir correo» reopens the message.
- **No host channel enabled:** the sheet says «Tu anfitrión aún no activó los pedidos» and «Pedir»
  is disabled.

## Chat hand-off

Under the reply that hands off:
- for a channel stay: «Escríbele a tu anfitrión por {Airbnb|Booking.com|Vrbo}», «Abrir {canal}»
  (the link of research R3), and «Tu pregunta le llega a tu anfitrión para que complete la guía»;
- for a direct stay: the host's WhatsApp button (when enabled) or email link;
- outside a stay: «Escríbele a tu anfitrión por donde reservaste».

## WhatsApp button

- **Style:** one style everywhere in the guide and portal: white text and glyph on `#008069`,
  `#075E54` when pressed, at least 44 px tall, AA contrast (Q19).
- **Glyph:** until the official SVG is in the repo (research R8), the button renders the label only.

## Headers

| Response | CSP addition | Permissions-Policy |
|---|---|---|
| Home, with a pin and a key | `frame-src https://www.google.com` | unchanged (`geolocation=()`) |
| Every other guide response | none (no `frame-src`) | unchanged |

`Referrer-Policy: no-referrer` stays on the document; the iframe's own `referrerpolicy` sends the
origin to Google.

## Link formats

See research R7 for Google Maps, Waze, Uber, WhatsApp and email. Tests assert, for every link:
- no restricted value;
- no stay token or session id;
- for Uber, the coordinates and the house name only.
