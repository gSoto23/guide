# Feature Specification: Guide v2 (check-in card, house data, map, requests by WhatsApp)

**Feature Branch**: `026-guide-v2`

**Created**: 2026-12-08

**Status**: Draft

**Input**: Implementation plan step n2 ([commission-network-implementation.md](../../docs/plans/commission-network-implementation.md)
§4 and §5 "026 Guide v2"); UI plan ([commission-network-ui-integration.md](../../docs/plans/commission-network-ui-integration.md))
pages G1, G2, G3, G7, G8, the H4 template columns, H5 «Editar datos de la casa» and H10, with
§4.3, §5.1–§5.4 and the founder's decisions C4, C8, C13, C16, C19, C25, Q2, Q9 and Q14–Q20
(2026-12-08). Built on spec 025, which removed Explore, the inbox and extras payments.

## Clarifications

### Session 2026-12-08

The founder's decisions left three questions open. Each has a default that follows from the code
and the plans, chosen under the autonomy protocol (implementation plan §10) and sent to the
coordinator so the founder can change it.

- Q: Where does the nearest health center come from: the host enters it in the house data, or
  Guidesk keeps a list per zone? → A: The host enters it, optionally, in «Editar datos de la casa»:
  name, phone, opening hours as one short text, and its location (a pin or a pasted map link).
  Guidesk computes the straight-line distance from the house's pin and shows it rounded and labeled
  as straight-line («a 4 km en línea recta»), because in mountain areas the road can be much longer;
  «Cómo llegar» gives the route through the map apps. A list per zone kept by Guidesk needs the admin
  pages and is left for later.
- Q: How does a stay know its booking channel: from the calendar feed it came from, or from a
  field the host sets? → A: From the calendar feed it came from. A stay already points to its feed,
  and each feed is Airbnb, Booking.com, Vrbo or «Otro». Stays from an «Otro» feed and stays the host
  created in Guidesk count as direct and show the host's contact. The host sets no new field.
- Q: Where does the host set the extras request channels in this spec, before spec 032 redesigns
  the extras page (H10)? → A: On a «Cómo te llegan los pedidos» card on today's requests page. It
  holds the WhatsApp number and the email, each switched on or off, and the host's urgent contact
  phone, which defaults to the WhatsApp number. The settings apply to the whole workspace. Spec 032
  moves the card into H10 and adds the per-property override.

### Session 2026-12-09

- Q: Does «Pedir Uber» show Uber's logo? → A: No, for now (founder: «Sin logo por ahora»). It is a
  text link in the guide's neutral pill style, like Google Maps and Waze, with the same deep link.
  Showing Uber's logo needs Uber's Platform Partner Brand Desk approval first; if the founder gets
  it, a later spec adds the logo in black or white only, using the app icon, not the glyph. No
  placeholder or flag for the logo exists until then.
- Q: Does the WhatsApp button follow WhatsApp's brand green? → A: It follows Q19: a white label on
  `#008069`, `#075E54` pressed or hovered, for AA contrast. Meta's guidelines only forbid changing
  the logo's colors, and the white glyph stays white. 026 ships the label only; the glyph is a
  follow-up once the founder accepts Meta's brand terms (founder decision 2026-12-09, research R8).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The guest arrives with everything on the first screen (Priority: P1)

A guest opens the guide on the day of arrival. The first thing they see after the house photo is
the check-in card: check-in and check-out times, how to get in (for example «Caja de llaves» with
its code), and one note from the host. Below it are the Wi-Fi details and «Cómo llegar»: the written
address they can copy for the migration form, a map with the house's pin, and links to open Google
Maps, Waze or Uber with the house as the destination. Further down are the guide's blocks as photo
tiles. Access codes show only on the stay link; the property link shows the method without the code.

**Why this priority**: Arriving is the moment guests need the guide most, and the founder changed
G1 on 2026-12-08 so it answers "how do I get there and in" without scrolling through sections.

**Independent Test**: Open the fixture guide through a stay link and through the property link at
390 px and 1280 px. The stay link shows times, access method with code and Copiar, the note,
Wi-Fi, the address with Copiar, the map (or its placeholder) and the three map links; the property
link shows the same without any code.

**Acceptance Scenarios**:

1. **Given** a house with a keybox code and the stay link, **When** the guest opens the guide,
   **Then** the check-in card shows the times, «Acceso: caja de llaves», the code with Copiar and
   the hint that the code only shows with the stay link, and the host's check-in note.
2. **Given** the same house and the property link, **When** anyone opens the guide, **Then** the
   card shows the method and «El código se ve con tu enlace de estadía», and the page contains no
   code anywhere.
3. **Given** a house with both a gate and a keybox, **When** the guest opens the stay link,
   **Then** the card shows two rows, each with its own code.
4. **Given** a house whose method is «Llaves en persona» or «Recepción», **When** the guest opens
   the guide, **Then** the card shows the method only.
5. **Given** a house with a written address and a pin, **When** the guest opens «Cómo llegar»,
   **Then** they can copy the address as one line in the migration-form order, see a map with the
   pin, and open Google Maps, Waze and «Pedir Uber» with the house as the destination.
6. **Given** a house with an address but no pin, **When** the guest opens «Cómo llegar», **Then**
   there is no map and no «Pedir Uber», and Google Maps and Waze search the written address.
7. **Given** the map cannot load (no map key yet, blocked or offline), **When** the guest opens
   the guide, **Then** a placeholder of the same size shows the address and the links still work.
8. **Given** the guide's blocks, **When** the guest scrolls past «Cómo llegar», **Then** each block
   shows as a tile with its name and photo (or an icon without a photo) that opens the block.
9. **Given** the tab bar, **When** the guest looks at it, **Then** it shows Inicio, Extras (only
   when the host has visible extras) and Chat; there is no Nearby tab, and no Benefits tab until
   the Benefits spec adds it.

---

### User Story 2 - The host enters the house data once (Priority: P1)

A host opens a property and goes to «Editar datos de la casa». On one form they set check-in and
check-out times, the Wi-Fi, how guests get in (keybox, gate code, gate and keybox, keys in person,
or reception) with the codes, a short check-in note, the written address in Costa Rica's format
(provincia, cantón and distrito from lists, otras señas, and the postal code filled from the
distrito), and the house's pin on a map. The codes are saved as locked values that stay covered
until the host confirms their identity to see them. A host creating a property by hand gets the
same address fields and map.

**Why this priority**: G1 shows only what the host enters here; without it the new home is empty.

**Independent Test**: On a phone width, fill the form for a new property: choose «Portón y caja»,
enter both codes, write a note, pick provincia, cantón and distrito, see the postal code filled,
place the pin by tapping the map (or by pasting a Google Maps link when the map is unavailable),
save, and see the data in the property overview and in the guide.

**Acceptance Scenarios**:

1. **Given** the form, **When** the host picks a method that needs a code, **Then** a code field
   shows for each code that method needs, and saving without the code is allowed but flagged as
   missing in the overview.
2. **Given** saved codes, **When** the host returns to the form or the overview, **Then** the codes
   are covered and can be shown only after the host confirms their identity; a member with the
   «Invitado» role sees them covered with no way to show them.
3. **Given** a check-in note that contains a saved access code, **When** the host saves, **Then**
   the form warns that the note is public on the property link and the code would show there.
4. **Given** a check-in note longer than 200 characters, **When** the host types it, **Then** the
   form shows the limit and does not save it until it is shortened.
5. **Given** the address fields, **When** the host picks a provincia, **Then** the cantón list holds
   only that provincia's cantones, the distrito list only that cantón's distritos, and choosing a
   distrito fills its postal code, which the host can still edit; a preview line shows the address
   as the guide will print it.
6. **Given** the map picker, **When** the host taps or clicks a point, drags the marker, pastes a
   Google Maps or Waze link or coordinates, or uses «Usar mi ubicación», **Then** the pin moves
   there and its latitude and longitude show as text.
7. **Given** the map cannot load, **When** the host opens the picker, **Then** the paste and
   location shortcuts and the coordinates still let them set the pin.
8. **Given** a host creating a property «A mano», **When** they fill the first step, **Then** they
   can enter the address and the pin there as well.

---

### User Story 3 - Extras requests go to the host by WhatsApp or email (Priority: P2)

A guest asks for an extra (an airport transfer, a late check-out). They pick a date and time, write
a note, and choose «Enviar por WhatsApp» or «Correo», whichever the host enabled. The request is
saved first, then a message already written opens in WhatsApp or the email app. The host approves
or rejects it in the portal, giving a reason when they reject. The guest sees each request's status
under «Mis pedidos»: Pendiente, Aprobado, or Rechazado with the reason. The guide says the payment
is arranged with the host; Guidesk does not charge extras.

**Why this priority**: Hosts already answer guests on WhatsApp; this puts extras where hosts work,
and the statuses keep the guide honest about what was approved.

**Independent Test**: As a guest on the stay link, request a priced extra by WhatsApp: the request
appears as Pendiente in «Mis pedidos» and in the host's list before the WhatsApp link opens; the
host rejects it with a reason; the guest sees Rechazado and the reason.

**Acceptance Scenarios**:

1. **Given** a host who enabled WhatsApp and email, **When** a guest sends a request, **Then** both
   channel buttons show, the request is saved as Pendiente (or Aprobado when the extra is
   pre-approved), and then a prefilled message opens in the chosen channel.
2. **Given** a host who enabled no channel, **When** a guest opens an extra, **Then** the form says
   requests are not available yet and offers no send button.
3. **Given** a pending request, **When** the host approves it, **Then** the guest sees Aprobado;
   **When** the host rejects it, **Then** a reason is required and the guest sees Rechazado with that
   reason.
4. **Given** the guide outside a stay, **When** a guest opens Extras, **Then** the catalog shows
   with «Podrás pedirlos durante tu estadía» and no «Pedir».
5. **Given** a browser where the page script does not run, **When** a guest opens Extras, **Then**
   the catalog shows as outside a stay, with no «Pedir»: the stay is known only through the script,
   so the cached page never offers a request it cannot check (research R17).

---

### User Story 4 - Block pages show the host's photos, steps, video and documents (Priority: P2)

A guest opens a block (for example «Piscina» or «Bienvenida y check-in»). They see its photo, name
and text, a video the host uploaded (played from Guidesk, never a third-party player), a strip of
photos, numbered steps with a photo each, documents to open, and a link to ask the assistant. Only
the parts the host filled show. G1's «Ver los pasos con fotos ›» opens the check-in block.

**Why this priority**: Blocks carry the house's instructions; the tile home links into them.

**Independent Test**: Open a fixture block with a video, three photos, four steps and one document:
each part renders in order, the video plays with its poster, an empty part does not render.

**Acceptance Scenarios**:

1. **Given** a block with an uploaded video, **When** the guest opens it, **Then** the video plays
   from Guidesk with a poster and caption, and no third-party player loads.
2. **Given** a block without photos or steps, **When** the guest opens it, **Then** those parts are
   left out.
3. **Given** the check-in block has steps, **When** the guest taps «Ver los pasos con fotos ›» in the
   check-in card, **Then** the check-in block opens; without steps the link does not show.
4. **Given** a host writing a check-in step that contains a saved access code, **When** they save,
   **Then** the editor warns that block text is public on the property link.

---

### User Story 5 - The chat's hand-off names the booking channel (Priority: P2)

When the chat cannot answer, or the guest has used up the replies, the hand-off names where the
guest booked: «Escríbele a tu host por Airbnb» with «Abrir Airbnb», or Booking.com, or Vrbo. For a
stay created directly in Guidesk it shows the host's contact. The question still reaches the
host's unanswered questions.

**Why this priority**: Spec 025 sends guests to "the booking platform"; naming it removes a step.

**Independent Test**: Ask the fixture chat an unanswerable question on a stay link whose stay came
from an Airbnb calendar: the hand-off names Airbnb and offers «Abrir Airbnb».

**Acceptance Scenarios**:

1. **Given** a stay imported from an Airbnb, Booking.com or Vrbo calendar, **When** the chat hands
   off, **Then** the hand-off names that channel and offers a button that opens it.
2. **Given** a stay created by the host in Guidesk, **When** the chat hands off, **Then** it shows
   «Escríbele a tu host» with the host's contact.
3. **Given** the property link with no current stay, **When** the chat hands off, **Then** it keeps
   the generic text of spec 025 (the booking platform's messages).
4. **Given** an emergency, **When** the chat replies, **Then** the emergency card with «Llamar al
   911» and «Llamar a tu anfitrión» (the guide's word for the host, as on the emergency page) comes first.

---

### User Story 6 - Emergencies and the guide outside a stay (Priority: P2)

From any page, the guest opens Emergencias: «Llamar al 911», the house's address to read out with
Copiar and «Abrir en el mapa», the nearest health center (name, hours, distance, «Cómo llegar»,
«Llamar») and the host's urgent contact. When someone opens the property link outside a stay, the
guide shows the house, the times, the access method without code, «Extras · Podrás pedirlos durante
tu estadía» and a note that blocks and chat work the same as during the stay.

**Why this priority**: Emergencies must work on every visit; the out-of-stay view keeps the
property link safe to share (printed material comes later).

**Independent Test**: Open the emergency page of the fixture guide: the four groups render with
working links. Open the property link with no current stay: the placeholders show and no code or
request button appears.

**Acceptance Scenarios**:

1. **Given** a house with an address and a health center, **When** the guest opens Emergencias,
   **Then** the page shows 911, the address with Copiar and «Abrir en el mapa», the health center
   with hours, distance, directions and a call link, and the host's urgent contact with a call link.
2. **Given** a house without a health center, **When** the guest opens Emergencias, **Then** that
   group is left out and the rest still shows.
3. **Given** the property link outside a stay, **When** anyone opens the guide, **Then** the access
   method shows without code, Extras shows «Podrás pedirlos durante tu estadía», and the blocks and
   chat stay available.

---

### User Story 7 - The Excel template carries access and address (Priority: P3)

A host with several houses downloads the Excel template, fills one row per house with the access
method and codes, the address columns and a map link or coordinates, and uploads it. The review
shows, per house, whether it is ready or will be created without its code. The codes are stored as
locked values and never written back in plain text, including in the error file.

**Why this priority**: Hosts with many houses (the founder's pilot group) load them by file.

**Independent Test**: Upload a template with three rows (one keybox with code, one gate without
code, one reception): the review shows Lista, «Se crea sin código» and Lista; after creating, the
codes are covered in each property and the error file has empty code columns.

**Acceptance Scenarios**:

1. **Given** a row with a keybox or gate method and its code, **When** the review runs, **Then** the
   «Código» column says Lista; without the code it says «Se crea sin código».
2. **Given** a row with provincia, cantón and distrito names, **When** they match the official
   list, **Then** the address is stored with the distrito's postal code when the row has none.
3. **Given** a row with an unknown distrito or an unreadable map link, **When** the review runs,
   **Then** the row shows the problem and the house can still be created without that field.
4. **Given** an error file is produced, **When** the host downloads it, **Then** every code column
   is empty.

### Edge Cases

- A stay link for a past or future stay: codes follow today's locked-field rules for the stay's
  window; outside it the stay link shows the method without code.
- A house with no access method set: the check-in card shows the times and the note only.
- A house with no note: the note line is left out.
- A house with no address and no pin: «Cómo llegar» shows only what exists; with neither, the
  section is left out.
- A pasted link that is a short link: it is read only from known map hosts; anything else is
  "link not understood".
- The guest's browser blocks the map frame: best effort; the address and the links sit outside the
  frame and keep working (FR-006).
- Desktop first view includes «Cómo llegar»: the map still never becomes the largest painted
  element at load, and it waits for the page load if the desktop budget needs it.
- An extra request whose WhatsApp or email did not open (no app): the request stays saved and
  shown as Pendiente; the guest can open the channel again from «Mis pedidos».
- The host changes the enabled channels: open requests keep their status.
- A rejected request without a reason cannot be saved.
- Uber link with a house whose name has special characters: the nickname is encoded; the link
  never carries a code or a stay token.

## Requirements *(mandatory)*

### Functional Requirements

**Guest home (G1)**

- **FR-001**: The guide home MUST show, in this order: the bar (language, Emergencias), the house
  photo with name and zone, the check-in card, Wi-Fi, «Cómo llegar», the block tiles, the install
  card and the footer, with the tab bar of FR-010.
- **FR-002**: The check-in card MUST show check-in and check-out times, one row per access method
  (Caja de llaves, Código de portón, Llaves en persona, Recepción; a gate and keybox house shows two
  rows), the host's check-in note when set, and «Ver los pasos con fotos ›» when the check-in block
  has steps.
- **FR-003**: Access codes MUST show only on the stay link, within the stay's access window, with
  Copiar and a hint; the property link MUST show the method and «El código se ve con tu enlace de
  estadía», and no response on the property link may contain a code.
- **FR-004**: «Cómo llegar» MUST show the written address in Costa Rica order (otras señas;
  distrito, cantón, provincia, código postal) with Copiar (one line, migration-form order) and the
  hint «Para el formulario de migración»; a map with the house's pin when a pin exists; and links
  to Google Maps, Waze and «Pedir Uber». Apple Maps MUST leave the guide.
- **FR-005**: Google Maps and Waze MUST open at the pin, or search the written address when there
  is no pin. «Pedir Uber» MUST open Uber with the pin as the destination and Uber's own pickup
  choice, MUST show only when a pin exists, and MUST be a text link in the same neutral style as
  the other links, with no Uber logo or glyph (founder decision 2026-12-09, replacing C25's logo
  and black). The guide
  MUST never ask for the guest's location.
- **FR-006**: The map MUST load lazily below its placeholder, reserve its final size, never be the
  page's largest painted element at load, keep the provider's attribution, and fall back to the
  placeholder with the address when it cannot load (no key, blocked, offline). With no key, with
  no network, or when the page came from the offline copy, the frame MUST NOT load and the
  placeholder shows (spec 040 FR-A02: the saved copy loads it while the device is online). A frame that a browser setting or an extension blocks is best effort: the
  address and the three links sit outside the frame, so they keep working.
- **FR-007**: Block tiles MUST show each block's name over its photo (or an icon on a plain tile
  without a photo), the whole tile being one link of at least 44 px.
- **FR-008**: The install card MUST offer installation where the browser supports it, show iOS
  instructions on iOS, and hide once installed.

**Guest pages (G2, G3, G7, G8)**

- **FR-009**: A block page MUST render only the parts the host filled: photo, name and text; a
  host-uploaded video with poster and caption; a photo strip; numbered steps with photo, title and
  line; documents with «Abrir»; and «¿Te queda una duda? Pregúntale al asistente ›». No third-party
  video player may load.
- **FR-010**: The tab bar MUST show Inicio, Extras (only when the host has visible extras) and Chat,
  with room for the Benefits tab that spec 028 adds; Chat opens the chat sheet (C8).
- **FR-011**: The chat hand-off MUST name the stay's booking channel (Airbnb, Booking.com, Vrbo) with
  a button that opens it, show the host's contact for stays created in Guidesk, and keep spec 025's
  generic text when no stay applies. The emergency card MUST come first for emergencies.
- **FR-012**: The extras page MUST show the catalog with photo, name, line, price and «Pedir»; the
  line «El pago se coordina directo con tu host. Guidesk no cobra los extras»; a request form (date
  and time, note, the channels the host enabled); and «Mis pedidos» with each request's status
  (Pendiente, Aprobado, Rechazado with its reason). The form MUST open as a sheet on phones and a
  dialog on desktop (C19). Without the page script the catalog shows as outside a stay (R17), so
  there is no form to fall back to.
- **FR-013**: Sending a request MUST save it before opening the channel, then open a prefilled
  WhatsApp message (`wa.me`) or email to the host. The prefilled text MUST name the house, the
  extra, the date and time and the note, and MUST NOT contain access codes or the stay link.
- **FR-014**: Outside a stay, Extras MUST show «Podrás pedirlos durante tu estadía» and no «Pedir»;
  the home MUST show the access method without code and the out-of-stay placeholders (C13).
- **FR-015**: The emergency page MUST show «Llamar al 911», the house address with Copiar and «Abrir
  en el mapa», the nearest health center (name, hours, the distance from the house's pin when both
  pins exist, «Cómo llegar», «Llamar») when the host set one, and the host's urgent contact with
  «Llamar» when set. Emergencias MUST be reachable from every guide page. Every straight-line
  distance the guide shows MUST say so («a 4 km en línea recta» / "4 km in a straight line"), and the
  route MUST come from «Cómo llegar» in the map apps.

**Host portal (H4, H5, H10)**

- **FR-016**: The property overview MUST show the times, Wi-Fi, «Acceso: {method} · •••• Ver», the
  address and pin status, and «Editar datos de la casa ›», which opens a form page.
- **FR-017**: The house data form MUST hold the times, Wi-Fi, the access method (Caja de llaves,
  Código de portón, Portón y caja, Llaves en persona, Recepción) with a code field per code the
  method needs, the «Nota de check-in» (up to 200 characters), the written address, the pin, and an
  optional nearest health center (name, phone, hours, location). Field errors MUST show by the field
  and in a summary at the top.
- **FR-018**: Codes MUST be stored as locked values, covered after saving, shown only after the
  host's identity check, and never shown to the «Invitado» role.
- **FR-019**: The check-in note and the check-in block's step text MUST warn when they contain a
  saved access code of that house (Q15).
- **FR-020**: Provincia, cantón and distrito MUST be linked lists from the official list of Costa
  Rica, loaded only on the pages that edit an address; choosing a distrito MUST fill its postal code,
  which stays editable; a preview line MUST show the address as the guide prints it.
- **FR-021**: The pin picker MUST let the host place the pin with one tap or click, drag the
  marker, paste a Google Maps or Waze link or coordinates (read by Guidesk without a billed map
  call), or use «Usar mi ubicación»; it MUST show the coordinates as text, load the map only when
  the picker opens, and keep the shortcuts working when the map cannot load.
- **FR-022**: Creating a property «A mano» MUST offer the same address fields and pin picker.
- **FR-023**: The requests screen MUST let the host approve a pending request, or reject it with a
  required reason the guest sees, and MUST show the request's channel and status.
- **FR-024**: The host MUST be able to set, for the whole workspace, the channels guests use for
  extras requests (a WhatsApp number and an email, each switched on or off) and an urgent contact
  phone that defaults to the WhatsApp number, on a «Cómo te llegan los pedidos» card on the requests
  page; the guide MUST offer only the enabled channels.
- **FR-025**: The Excel template MUST add the columns método de acceso (the five values), código de
  portón, código de caja, provincia, cantón, distrito, otras señas, código postal, and a map link or
  coordinates; the review MUST add a «Código» column (Lista, «Se crea sin código»); the import MUST
  store codes as locked values and the error file MUST leave every code column empty.

**Shared**

- **FR-026**: Every button that opens WhatsApp, in the guide and the portal, MUST use one style: a
  white label and the WhatsApp logo on `#008069`, `#075E54` when pressed or hovered, at least 44 px
  tall (C4, Q19). The WhatsApp logo MUST be hosted by Guidesk and follow Meta's brand guidelines.
  No Uber logo is shown (FR-005).
- **FR-027**: Without a map key for the stage, every map surface MUST use its no-key path (guide:
  placeholder with address and links; picker: shortcuts and coordinates) with no broken frame or
  console error, so the feature ships before the founder sets the key.
- **FR-028**: All new texts MUST exist in Spanish and English.

### Key Entities

- **House data** (per property): check-in and check-out times; Wi-Fi; access method (one of five);
  access codes (gate, keybox) as locked values; check-in note (≤ 200 characters); written address
  (provincia, cantón, distrito, otras señas, código postal); pin (latitude, longitude).
- **Costa Rica address list**: provincias, cantones and distritos with their postal codes (static,
  official).
- **Extras request**: extra, date and time, note, channel used (WhatsApp, email), status (pending,
  approved, rejected and the existing cancelled and expired states), rejection reason.
- **Request channels** (per workspace): WhatsApp number, email, each enabled or not; urgent contact
  phone.
- **Stay booking channel**: Airbnb, Booking.com, Vrbo (from the stay's calendar feed), or direct
  (an «Otro» feed or a stay created in Guidesk).
- **Health center** (per property, optional, entered by the host): name, hours, phone, location.
- **Block media**: host-uploaded video with poster and caption, photos, steps, documents.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On a 390 px phone, a guest with the stay link reaches the access code, the Wi-Fi
  password and the copyable address within the first two screens, with no navigation.
- **SC-002**: Over every fixture guide and both languages, 0 property-link responses contain an
  access code, and 0 prefilled WhatsApp or email messages contain a code or a stay link.
- **SC-003**: A host completes the house data form (method, codes, note, address, pin) in under 5
  minutes on a phone, including when the map cannot load.
- **SC-004**: 100 % of guest requests are visible in the host's list before the channel opens, and
  a status change shows to the guest on their next visit.
- **SC-005**: The guide keeps its budgets (page script ≤ 15 KB, page ≤ 150 KB, chat ≤ 30 KB), and
  its Lighthouse runs keep LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms and accessibility ≥ 0.95 with the
  map present; every portal route stays ≤ 175 KB first-load JS.
- **SC-006**: Every new screen meets WCAG 2.2 AA, including placing the pin without dragging and
  copy feedback announced to screen readers.
- **SC-007**: With no map key set, the guide, the picker and the import work end to end with 0
  errors shown to users.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **I**: An access code leaks through the property link, the check-in note, block text, the
  prefilled message, the Uber link, the Excel error file or the map frame's referrer.
- **I**: The map key is copied and used elsewhere.
- **T / E**: A widened page policy on the picker lets other scripts run on portal pages.
- **S / D**: «Pegar enlace» makes the server fetch an attacker's URL (server-side request forgery).
- **D**: Guests flood a host with requests or messages.
- **I**: The map frame passes the guide's path (property id or stay token) to the map provider.

### Controls Applied

- **SEC-06 / restricted values**: codes stay locked values with step-up to show, the role rule for
  «Invitado», and today's stay-link reveal limits; warnings on the note and step text (FR-019).
- **SEC-11 (web hardening)**: the map frame source is allowed only on guide pages that show a map;
  the picker policy applies only to the picker routes, starts without `'unsafe-eval'`, and narrows
  map hosts to what staging reports; location permission only on the picker routes.
- **ADR-0011 (third-party exception)**: one key per stage, restricted by referrer to the stage's
  guide and portal origins and by API to the embed and the picker; the frame sends only the origin.
- **Link building**: map, Uber and WhatsApp links are built on the server from stored data,
  encoded, and never carry codes or tokens.
- **Link reading**: pasted links are parsed as text; a short link is resolved only for known map
  hosts, one redirect at most, with a timeout, never following other hosts.
- **Rate limits**: request creation keeps today's per-session limits.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: Given the property link, when every guide page, partial and API response is
  fetched, then none contains a code.
- **AC-SEC-002**: Given a pasted link to an internal address or an unknown host, when the picker
  reads it, then the server makes no request to it and answers "link not understood".
- **AC-SEC-003**: Given any portal route other than the picker routes, when its response headers are
  read, then its page policy is unchanged and it allows no map hosts or location.
- **AC-SEC-004**: Given the guide page with the map, when its frame loads, then the request carries
  only the guide's origin as referrer.
- **AC-SEC-005**: Given an Excel upload with codes, when an error file is produced or a row fails,
  then no code appears in the file, the logs or the import records in plain text.

### Official Channels and Optional Guide

- Not affected: calendars stay iCal; the guide stays optional and access never depends on it (the
  codes also reach guests through the host's usual messages).

## Assumptions

- The founder creates the Google Cloud project and sets the `GoogleMapsApiKey` stage secret; until
  then the no-key path (FR-027) is what staging shows.
- The Benefits tab, card and code (G1 items 6 and the tab) come with spec 028; this spec leaves room
  for them and shows nothing in their place.
- The H5 property tabs, the «Estadía de hoy» card, the H10 page redesign and the per-property
  extras channel override come with spec 032; this spec adds the house data page, the overview
  rows that link to it, approve/reject with reason and the workspace request channels.
- Printed material (H11) and the iCal export are separate tracks.
- The address list is Costa Rica's official provincia, cantón and distrito list with postal codes;
  houses outside Costa Rica are out of scope for the pilot.
- The health center, booking channel and request channels follow the Clarifications above.
