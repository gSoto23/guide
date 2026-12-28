# Feature Specification: Benefits code and points

**Feature Branch**: `028-benefits-code`

**Created**: 2026-12-09

**Status**: Draft

**Input**: Implementation plan step n3 ([commission-network-implementation.md](../../docs/plans/commission-network-implementation.md)
§4, §5 "028 Benefits: code and points", §6 money rules and §7); UI plan
([commission-network-ui-integration.md](../../docs/plans/commission-network-ui-integration.md)) pages
G4 «Guidesk Benefits», G5 «Comercio» and G6 «Mis puntos», the Benefits card in G1, the guide
changes in §4.3, the code in H5 and H8 with «Extender», and the components `BenefitsCode`,
`QrImage`, `CategoryChips`, `BusinessCard`, `OfferCallout`, `SouvenirGrid`, `PointsBalance`,
`ExtendCodeControl` and the missing-purchase `ActionSheetForm`. The founder's decisions C1, C2,
C11, C12, C16, Q8 and Q12 (2026-12-08). [ADR-0014](../../docs/architecture/adr/0014-benefits-code-format-and-rate-limits.md)
(code format, entropy and lifecycle) and security controls SEC-01, SEC-04, SEC-14 and SEC-22 in
[security.md](../../docs/architecture/security.md). Built on spec 026 (guide v2, house data, map
view, address fields) and spec 027 (zones, businesses, offers, souvenirs). The founder's zone
decisions of 2026-12-09 (Clarifications) replace the distrito rule an earlier draft used.

## Clarifications

### Session 2026-12-09

The plans left these questions open. The first was put to the founder; the others have a default
that follows from the code and the plans, chosen under the autonomy protocol (implementation plan
§10) and sent to the coordinator so the founder can change it.

- Q: How does a property get its zone, and what does the guest see? Benefits and the code's prefix
  depend on it, and properties have no zone today. → A (the founder, 2026-12-09). A first answer
  made the zone come from the distrito; the founder replaced it the same day, verbatim: «creo este
  no es el camino, creo que tiene que ser con una cantidad de kms a la redonda, por que pensamos
  poder usar esta herramienta en el futuro en otros paises donde no se si existe el distrito», with
  location required («Sí, ubicación obligatoria (Recomendado)»), and then: «pensandolo bien quiero
  que sea radius 10km pero el huesped debe tener la opcion de hacer ese radio mas grande a 25, 50,
  100 y bien la opcion de ver por Categorias TODOS los negocios que existen por pais». So:
  - A zone is a circle: a name, a code prefix, a center (latitude and longitude) and a radius in
    km. La Fortuna's center is the town's central park, by the church, and its radius is 10 km.
    Zones are seeded in a migration; changing a radius or adding a zone is a data change.
  - A property or a business is in a zone when its pin is inside the circle, by straight-line
    distance; inside two circles, the nearest center wins. The zone is stored when the pin is
    saved, recomputed when the pin moves, and recomputed for every property and business when a
    zone's center or radius changes. Codes already issued keep their prefix.
  - Zones give the code its prefix and group businesses and houses for staff; they do not limit
    what the guest sees. The guest's Benefits list is measured from the house's pin: businesses
    within 10 km by default, with 25, 50 and 100 km and «Todo el país» to choose from.
  - A house outside every zone gets codes with its country's ISO code as the prefix (`CR-…`).
    ADR-0014's entropy bound holds per prefix, so it holds for a country prefix as well (the ADR's
    change log records it).
  - The pin is required on every property, in every country: on create, in «Editar datos de la
    casa» and in the spreadsheet import. Existing properties without a pin are not blocked: the
    portal asks «Marca la ubicación de la casa», and until then they have no code and no Benefits.
    The distrito is optional again: a detail of a Costa Rica address, nothing more.
  - A code is valid at every network business while it is valid, in any zone.
  - Benefits is hidden only when the house has no pin, or no business in the house's country is in
    the network with a current offer (Q12, revised).
- Q: How long is the guest's radius choice kept, and how long can the list get? → A (default, sent
  to the coordinator): the choice stays for the browser session on that phone, per guide link, and
  without script it lives in the page address. «Todos» shows up to 6 businesses per category, nearest
  first, each category with «Ver los N de {categoría} ›»; one category shows 24 per page with «Ver
  más». The radius search filters on an indexed bounding box before the exact distance.
- Q: A business has no country field. Where does its country come from? → A (default): spec 027's
  business address is a Costa Rica address, so every business's country is Costa Rica (`CR`),
  stored on the business; the admin form gains a country when the network leaves Costa Rica.
- Q: Which businesses does the missing-purchase sheet offer, now that the code works anywhere? → A
  (default): the 100 nearest businesses in the network in the house's country; the server accepts
  any business in the network in that country.
- Q: Which stay's code does the property link show on a changeover day, when one stay leaves and
  another arrives? → A: The departing stay's code until its checkout time, then the arriving
  stay's. The stay link always shows its own stay's code.
- Q: Does the property link show points and the missing-purchase report? → A: No. The security
  model (plan §7.1) gives the property link only the code, during a stay. Points, purchases and
  the report need the stay link; the property link says where to find them.
- Q: Until when can a guest report a missing purchase? → A: While their code is valid, including
  an extension. After that, the report form says the code has expired.
- Q: Where does the QR send the cashier before the provider panel exists (spec 029)? → A: The QR
  always encodes the validation address `/v/{code}` on the panel's origin, which is the portal's
  origin until spec 029 decides otherwise. It is drawn when the page is served, so a later change
  of origin needs no new codes.

### Session 2026-12-27

- Founder decisions (2026-12-27, through the coordinator), replacing the code's validity and the
  host's extension:
  - A code is valid from its creation (the moment the stay is in the system) to the end of the day
    30 days after checkout, in the property's time zone, for every stay and with no host action. It
    follows later date changes: the end moves with checkout. No code is «upcoming» any more: before
    arrival it is active in the guide, at the till and in the host portal.
  - «Extender» is removed, with its route `PUT v1/workspaces/:ws/stays/:stayId/benefit-code`. The
    `benefit_code.extended_until` column and its data stay (no destructive migration) but no longer
    count. The stay page still shows every member the code, its state and «Vale hasta» with
    checkout + 30; an upcoming stay shows its code as active; «Estadía de hoy» is unchanged.
  - A stay session keeps Benefits after the guide closes, until the code's last day
    ([ADR-0017](../../docs/architecture/adr/0017-two-access-windows-on-a-stay-link.md)): the
    discounts list and a business page, the code and its QR, points and purchases, «¿Falta una
    compra?» and bookings at businesses work from the session's start to the end of checkout + 30;
    everything else keeps the stay window. A revoked or replaced link, or a cancelled or hidden
    stay, ends both at once.
  - A missing purchase may be dated from the day the code was created to today, and not after the
    code's last day.
  - A stay with no code says «Tu código aparecerá aquí cuando esté listo» (en: "Your code will
    appear here once it's ready") instead of «Tu código aparece durante tu estadía».
  This replaces the earlier wording of US1, US2 scenarios 2, 4, 5 and 6, US3 scenario 4, US5, US6,
  the extension Edge Case, FR-003, FR-012, FR-016, FR-023, FR-025, the Benefit code entity,
  AC-SEC-002, AC-SEC-006 and the 2026-12-09 answer on missing-purchase reports. The property link's
  code (the answers above on changeover days and points) already changed on 2026-12-21 (spec 040
  FR-H09).

## User Scenarios & Testing *(mandatory)*

The people in this spec are **guests**, who get one Guidesk Benefits code for their stay and use
it for discounts at the network's businesses, and **hosts**, who see the code beside each stay
(the extension was removed on 2026-12-27). Today the guide has no Benefits: spec 025 removed
Explore, and spec 027 gave staff the businesses, offers and souvenirs. This spec puts them in front
of guests, with the code a cashier will validate in spec 029 and the points that purchases will
earn there.

Later specs build on it: 029 validates the code at the till, registers purchases (which earn
points) and redeems points for souvenirs; 030 adds WhatsApp bookings from G5; 032 redesigns the
host pages around the code shown here; 033 reviews the missing-purchase reports in A4.

### User Story 1 - Every stay gets one Benefits code (Priority: P1)

When a stay is created by hand or imported from a calendar, it gets one Guidesk Benefits code,
such as `LF-7K3Q-M9XA`: the prefix of the house's zone (or of its country outside every zone) and
eight random characters that never look alike. The
code is valid from its creation to the end of the day 30 days after checkout in the property's
time zone (amended 2026-12-27). If the stay's dates change, the code follows them; if the stay is
cancelled or hidden, the code is revoked. Codes are never derived from the stay link, the
property link, a stay or an access code.

**Why this priority**: Everything else (the guide's code card, the cashier's validation in 029,
points) needs the code to exist. ADR-0014 fixes its format and the security model depends on it
being unguessable.

**Independent Test**: Create a manual stay and import one from a calendar for a property in La
Fortuna; each gets exactly one code in the right format with the right valid dates. Move a stay's
dates, cancel another, and read the codes again.

**Acceptance Scenarios**:

1. **Given** a property in the La Fortuna zone (prefix `LF`), **When** the host creates a stay from
   10 to 14 December, **Then** the stay has one code `LF-XXXX-XXXX` whose eight characters come from
   `23456789ABCDEFGHJKMNPQRSTVWXYZ`, valid from the moment it is created to 23:59:59 on 13 January
   (checkout + 30) in the property's time zone (amended 2026-12-27).
2. **Given** a calendar feed, **When** an import adds a stay, **Then** that stay gets a code the same
   way; **When** a later import moves its checkout to 16 December, **Then** the code is valid until
   the end of 15 January (amended 2026-12-27).
3. **Given** a stay with a code, **When** the stay is cancelled or hidden, **Then** the code is
   revoked and is never valid again, even if the stay comes back; a stay that comes back gets a new
   code.
4. **Given** a property with a pin outside every zone in Costa Rica, **When** a stay is created,
   **Then** its code is `CR-XXXX-XXXX`; a property in Panama outside every zone gets `PA-XXXX-XXXX`.
4a. **Given** a property without a pin, **When** a stay is created, **Then** no code is made; once the
   host marks the location, each of its current or future stays gets one at once.
5. **Given** two codes generated at the same moment, **When** they would collide, **Then** a new
   one is drawn, so every code is unique.
6. **Given** stays that existed before this feature, **When** it ships, **Then** every active stay
   whose checkout day is today or later, in a property with a pin, has a code; past stays get none.

---

### User Story 2 - The guest sees Benefits and their code (Priority: P1)

A guest opens their guide during the stay. The tab bar reads Inicio · Benefits · Extras · Chat,
and the home page has a Guidesk Benefits card with the code, their points and «Ver comercios con
descuento ›». The Benefits page (G4) shows the code as a QR with the code under it, «Válido hasta
el 13 de enero» (checkout + 30), «Un solo código para todos los comercios» and «Muéstralo en caja
antes de pagar», then «Cómo funciona» in three steps, their points, and the businesses near the
house: the distance chips (10 km, 25 km, 50 km, 100 km, Todo el país), the category chips (Todos,
Comida, Tours, Souvenirs) and a card per business with its photo, name, category, distance from the
house and offer, grouped by category and nearest first. Before arrival the code is already active,
and after the stay the stay link keeps Benefits until the code's last day (amended 2026-12-27,
ADR-0017). Where the house has no pin, or no business in its country is in the network, Benefits
does not appear at all.

**Why this priority**: This is the guest-facing half of the commission network; without it no
guest can use a discount, and nothing reaches a business.

**Independent Test**: With a La Fortuna property, an active stay, two active businesses with offers
within 10 km and one 40 km away, open the stay link and the property link during the stay and
outside it, change the distance, then take every business out of the network and open the guide
again.

**Acceptance Scenarios**:

1. **Given** an active stay at a house with businesses in the network nearby, **When** the guest opens the stay link,
   **Then** the tab bar shows Inicio, Benefits, Extras (when the host has visible extras) and Chat,
   in that order, and the home page shows the Benefits card with the code, the points and «Ver
   comercios con descuento ›».
2. **Given** the same stay, checking out on 14 December, **When** the guest opens Benefits, **Then**
   they see the QR, the code, «Válido hasta el 13 de enero» (amended 2026-12-27), «Un solo código
   para todos los comercios», «Muéstralo en caja
   antes de pagar», «Cómo funciona» in three numbered steps, «Tus puntos · 0 puntos · Ver mis puntos
   ›», and the businesses within 10 km that are in the network and have a current offer.
3. **Given** the property link during the stay, **When** a guest opens Benefits, **Then** they see the
   same code and businesses, and in place of the points «Tus puntos se ven con tu enlace de estadía»;
   no access code appears anywhere on the property link.
4. *(Amended 2026-12-27.)* **Given** the stay link before the stay's dates, **When** a guest opens
   Benefits, **Then** the code is already active, with its QR and «Válido hasta el …»; **Given** a
   stay that has no code yet, **When** a guest opens Benefits, **Then** the code area says «Tu
   código aparecerá aquí cuando esté listo» and the businesses are still listed.
5. *Removed 2026-12-27:* a code the host extended (the extension is gone; every code is valid to
   checkout + 30).
6. *(Amended 2026-12-27.)* **Given** the stay link after the stay's window closed and before the end
   of 13 January, **When** the guest opens it, **Then** only Benefits and Emergencias remain, with
   the active code (ADR-0017); **Given** a code whose valid-until has passed, **When** a page shows
   it, **Then** the code area says «Venció el 13 de enero» and shows no QR.
7. **Given** the category chip «Tours», **When** the guest chooses it, **Then** only tour businesses
   are listed, and the chip works without script.
8. **Given** businesses with pins, **When** the list is shown, **Then** each card shows the
   straight-line distance from the house («800 m», «2,4 km»), and within each category the list is
   nearest first; a business without a pin appears only under «Todo el país», after the others.
8a. **Given** the distance chip «25 km», **When** the guest chooses it, **Then** the list shows the
   businesses within 25 km, the chip works without script, and the guest's later visits to Benefits
   on that phone and link keep 25 km until the browser session ends.
8b. **Given** «Todo el país», **When** the guest chooses it, **Then** every business in the network in
   the house's country is listed, grouped by category with the distance shown.
8c. **Given** no business within the chosen distance (in the chosen category), **When** the list is
   shown, **Then** it says so and offers the next distance and «Todo el país» as links; the list is
   never empty without a message.
8d. **Given** more than 6 businesses of one category under «Todos», **When** the list is shown,
   **Then** that category shows its 6 nearest and «Ver los N de {categoría} ›»; one category shows 24
   per page with «Ver más».
9. **Given** a house without a pin, or a house whose country has no business in the network with a
   current offer, **When** a guest opens the guide, **Then** there is no Benefits tab and no Benefits
   card, and `/benefits` and its sub-pages send the guest to the guide's home.
10. **Given** a phone that already opened Benefits during the stay, **When** it is offline, **Then**
    the guest can still open the code and its QR from the saved copy.
11. **Given** the old Explore address `/explore`, **When** a guest opens it, **Then** they land on
    Benefits (or on the home page where Benefits is hidden).

---

### User Story 3 - The guest opens a business and shows the code (Priority: P2)

From the list, the guest opens a business (G5): its photos, name, category · distance · «Abierto
ahora» or «Cerrado ahora», «Tu descuento» with the offer and its condition, «Mostrar mi código»,
its hours, its address with a map of its pin, and links for «Cómo llegar», Instagram and TikTok.
«Mostrar mi código» opens a sheet with the code large enough to read at a till and its QR. A
souvenir shop shows instead that points are redeemed there, how many points the guest has, its
souvenirs with photo, name and points, «Mostrar mi código para canjear» and «Canjéalos antes del
13 de enero» (the code's last day, amended 2026-12-27).

**Why this priority**: The guest decides where to go from this page, and «Mostrar mi código» is the
moment at the till. It builds on Story 2's list.

**Independent Test**: Open a food business and a souvenir shop from G4, during the stay and
outside it, on the stay link and the property link, with and without script.

**Acceptance Scenarios**:

1. **Given** a business with photos, hours, a pin and Instagram, **When** the guest opens it,
   **Then** they see the photos, name, category · distance · open-now label, «Tu descuento» with
   the offer and condition, «Mostrar mi código», the hours, the address with the map, «Cómo llegar»
   and an Instagram link pill.
2. **Given** the business's hours and the property's time zone, **When** the page is served at a
   time inside today's hours, **Then** it says «Abierto ahora», otherwise «Cerrado ahora»; with no
   hours set it says neither.
3. **Given** an active code, **When** the guest taps «Mostrar mi código», **Then** a sheet shows the
   code at cashier size and the QR, focus moves into it and returns when it closes, and without
   script the same content opens as a page.
4. **Given** no active code (none yet, or expired; amended 2026-12-27: a code is active before
   arrival), **When** the guest opens a business, **Then** «Mostrar mi código» is replaced by the
   line that says the code will appear once it's ready or that it expired.
5. **Given** a souvenir shop with two active souvenirs and one paused, **When** the guest opens it on
   the stay link, **Then** they see «Aquí canjeas tus puntos · Tienes N puntos», the two active
   souvenirs with photo, name and points, «Mostrar mi código para canjear» and «Canjéalos antes
   del …» with the code's valid-until date.
6. **Given** a business that is out of the network, in another country, or without a current offer,
   **When** a guest opens its address, **Then** they are sent back to Benefits.
7. **Given** a business with no pin, **When** the page is served, **Then** there is no map, only the
   written address and the links.

---

### User Story 4 - The guest checks their points (Priority: P2)

On the stay link, «Ver mis puntos» opens Mis puntos (G6): «Tienes N puntos», the rule «1 punto
por cada ₡1.000 de compra», the purchases that earned points (business, date · amount, +points),
«¿Falta una compra? Avísanos y la revisamos ›» and «Los puntos no son dinero ni se cambian por
colones». «Canjear puntos» lists where to redeem (the souvenir shops in the house's country,
nearest first, with «Cómo llegar»)
and the catalog with each souvenir's points and how many the guest is missing («Te faltan 30»).
Purchases are registered in spec 029; until then the balance is zero and the list is empty.

**Why this priority**: Points are what bring the guest back to the network. The page must exist
and be correct before purchases earn points, but it carries no value until 029.

**Independent Test**: Give a stay's code points entries in the database (two purchases and one
redemption), then open Mis puntos and Canjear puntos on the stay link and the property link.

**Acceptance Scenarios**:

1. **Given** a code with a purchase of ₡12.500 (+12) and one of ₡8.000 (+8), and a redemption of
   15 points, **When** the guest opens Mis puntos, **Then** it says «Tienes 5 puntos» and lists both
   purchases with business, date, amount and points, newest first.
2. **Given** a code with no entries, **When** the guest opens Mis puntos, **Then** it says «Tienes 0
   puntos» and «Todavía no hay compras registradas».
3. **Given** a balance of 90 and a souvenir of 120 points, **When** the guest opens Canjear puntos,
   **Then** the souvenir shows «Te faltan 30»; one of 80 points shows no shortfall.
4. **Given** the property link, **When** a guest opens Mis puntos or Canjear puntos, **Then** they see
   «Tus puntos se ven con tu enlace de estadía» and no balance or purchase.
5. **Given** any ledger, **When** the balance is computed, **Then** it is the sum of the entries and
   is never below zero.

---

### User Story 5 - The guest reports a missing purchase (Priority: P3)

If a purchase is missing from Mis puntos, the guest taps «¿Falta una compra?». A sheet asks for
the business (the nearest ones in the house's country), the date, the approximate amount and an
optional note. Saving
says «Lo revisamos». Staff review the reports in A4 (spec 033).

**Why this priority**: It protects points and commission when a business forgets to register a
purchase, but it is only useful once 029 registers purchases.

**Independent Test**: Send a report from the stay link, send too many, and send one after the code
expired.

**Acceptance Scenarios**:

1. **Given** an active code on the stay link (with the guide's script), **When** the guest picks a business, a date within the
   code's dates (from the day the code was created, before arrival too; amended 2026-12-27), an
   amount of ₡15.000 and a note, and saves, **Then** the report is stored with the
   code, business, date, amount, note and status «pending», and the sheet says «Lo revisamos».
2. **Given** a date before the code was created or after its last day, a future date, an amount of
   zero or more than ₡5.000.000,
   or a business out of the network or in another country, **When** the guest saves, **Then** the
   field shows what to fix and
   nothing is stored.
3. **Given** a code that has expired, **When** the guest opens the sheet, **Then** it says the code
   expired and offers no form.
4. **Given** five reports from one code today, **When** the guest sends a sixth, **Then** it is refused
   with «Ya enviaste varios avisos hoy. Inténtalo mañana».
5. **Given** the property link, **When** a guest looks for «¿Falta una compra?», **Then** it is not
   offered.

---

### User Story 6 - The host sees a stay's code (Priority: P2)

*(Amended 2026-12-27: «Extender» is removed; every code is valid to checkout + 30 with no host
action.)* On a stay's page in the portal, the host sees «Código de beneficios LF-7K3Q-M9XA · Vale
hasta el 13 de enero» (checkout + 30), with its state; an upcoming stay shows its code as active.
On the property's page, «Estadía de hoy» shows the current stay's code. Every member of the
workspace sees codes.

**Why this priority**: Hosts answer «¿cuál es mi código?» without opening the guide. It needs
Story 1.

**Independent Test**: As an admin and as an agent, open a past, a current and an upcoming stay with
a code; open the property page during the stay.

**Acceptance Scenarios**:

1. **Given** a stay with a code, **When** a host opens the stay's page, **Then** they see the code,
   its state and «Vale hasta el …» with checkout + 30, and no «Extender» (amended 2026-12-27).
2. **Given** a stay checking out on 14 December, **When** any member opens it before arrival,
   **Then** the code shows as active with «Vale hasta el 13 de enero» (amended 2026-12-27).
3. *Removed 2026-12-27:* extending to a date outside checkout + 1 … checkout + 30.
4. *Removed 2026-12-27:* removing an extension.
5. *(Amended 2026-12-27.)* **Given** a code, **When** an import moves the checkout one week earlier,
   **Then** «Vale hasta» moves one week earlier too; an `extended_until` kept from before 2026-12-27
   plays no part.
6. **Given** a host of another workspace, **When** they ask for this stay's code, **Then** they get
   not found; **Given** an agent of this workspace, **When** they open the stay, **Then** they see
   the code like any member (amended 2026-12-27: there is nothing to extend).
7. **Given** a stay without a code because the property has no pin, **When** the host opens it,
   **Then** the page says «Marca la ubicación de la casa» for Benefits and links to «Editar datos de
   la casa».
8. **Given** an active stay today, **When** the host opens the property's page, **Then** «Estadía de
   hoy» shows its dates and its code with «Ver estadía ›».

---

### User Story 7 - Every house has a pin, and the pin gives the zone (Priority: P1)

Every property needs its location: creating a property, «Editar datos de la casa» and the
spreadsheet import refuse one without a pin, in any country. A property that already exists without
a pin keeps working, and the portal shows «Marca la ubicación de la casa» on it. The pin puts the
house in a zone when it falls inside one of Guidesk's circles (La Fortuna: 10 km around the town's
central park), and the zone appears under the property's name in the portal; the same rule gives a
business its zone, shown in the admin portal. The distrito stays in the Costa Rica address form,
optional.

**Why this priority**: Without a pin a house gets no code and no Benefits (Stories 1 and 2), and the
guest's list is measured from it. One rule for houses and businesses keeps their zones consistent.

**Independent Test**: With La Fortuna's circle seeded, create properties with pins inside it,
outside it and in another country; create one without a pin; move a pin; import a spreadsheet with
a row that has no map link; change the circle's radius in the data.

**Acceptance Scenarios**:

1. **Given** La Fortuna's circle (10 km around 10.47089, −84.64535), **When** the host saves «Editar
   datos de la casa» with a pin 3 km from the park, **Then** the property is in La Fortuna, and every
   active stay whose checkout day is today or later has an `LF` code.
2. **Given** any country, **When** the host creates a property, saves «Editar datos de la casa» or
   imports a spreadsheet row without a location, **Then** it is refused with «Marca la ubicación de la
   casa» (for the import, on that row, as an error), and nothing is saved for it.
3. **Given** an existing property without a pin, **When** the host opens it in the portal, **Then** they
   see «Marca la ubicación de la casa» with a link to «Editar datos de la casa», and the guide and
   portal otherwise work as before, without Benefits.
4. **Given** a Costa Rica address without a distrito, **When** it is saved with a pin, **Then** it is
   accepted; the distrito is optional.
5. **Given** a property moved from inside La Fortuna to 30 km away, **When** it is saved, **Then** it
   has no zone, its new stays get `CR` codes, and codes already made keep their `LF` prefix and stay
   valid.
6. **Given** a pin inside two circles, **When** it is saved, **Then** the property or business is in
   the zone whose center is nearest.
7. **Given** a business with a pin inside La Fortuna, **When** staff save it in the admin portal,
   **Then** its zone is La Fortuna, shown read-only; outside every circle the admin portal shows «Sin
   zona», and guests still see the business by distance.
8. **Given** staff change La Fortuna's radius in the data, **When** the change is saved, **Then** every
   property and business has the zone its pin now falls in, with no code change, and codes already
   made keep their prefix.

---

### Edge Cases

- **A stay's dates change** (amended 2026-12-27: there are no extensions): the code's end follows
  the new checkout, to the end of checkout + 30; an `extended_until` written before 2026-12-27 no
  longer counts.
- **Overlapping stays at one property** (a changeover day): each stay keeps its own code. The
  property link shows the departing stay's code until its checkout time and the arriving stay's
  after it. Two stays that overlap for more than a day (a host error) show the one that started
  first until it ends.
- **A calendar entry that may be an owner's block** («¿Es un bloqueo?», feature 002) or a stay
  marked as a duplicate of another feed's stay gets no code; it gets one when the host confirms it is
  a stay. A stay later marked as a duplicate loses its code, since the other copy has its own.
- **The property's zone changes** (its pin moves, or a zone's circle changes): existing codes keep
  their prefix and stay valid (a code's prefix records where it was made); new stays get the new
  prefix. Leaving every zone changes the prefix to the country's; it hides nothing.
- **A pin inside two circles**: the nearest center wins; at an equal distance, the prefix that sorts
  first.
- **A house in a country with no business in the network**: it gets codes (with the country's
  prefix) but its guide shows no Benefits until a business in that country joins.
- **A business without a pin** (from before 027 required one): it has no zone and no distance; it is
  listed only under «Todo el país», after the others.
- **A business leaves the network or its offer ends** while a guest is on its page: the next page
  load sends them back to Benefits; the list never shows a business without a current offer.
- **A souvenir shop with no active souvenirs**: it is listed with its discount, and the catalog says
  «Pronto habrá souvenirs aquí».
- **Thousands of codes per prefix**: generation stays unbiased and unique at 50,000 unexpired codes
  under one prefix, a zone's or a country's (ADR-0014).
- **Many businesses**: at 50 zones, «100 km» and «Todo el país» stay fast: an indexed bounding box
  before the exact distance, and capped, paged lists.
- **A guest with script turned off**: the property link's code, the QR, the chips, the business pages
  and «Mostrar mi código» work as plain pages. What belongs to one stay (its own code when it
  differs from the property link's, the points and the missing-purchase form) needs the guide's
  script on the stay link, as access codes do today.
- **The stay link opened on several phones**: each shows the same code and balance; nothing about the
  code is tied to one phone.
- **The map key is not set** (spec 026 no-key path): G5 shows the address and links without a map.
- **A business's photo was rejected or is still processing**: the card shows the category
  placeholder.
- **Points entries that would take the balance below zero** are refused when written (spec 029
  writes redemptions; this spec enforces the rule on the ledger).

## Requirements *(mandatory)*

### Functional Requirements

**The code**

- **FR-001**: Every active stay whose checkout day is today or later, in a property with a pin (and a
  zone or a country), MUST have exactly one Benefits code. It is created when the stay is created by
  hand, imported from a calendar or seeded in a demo account, and at once when the host gives the
  property its pin. Stays that existed before this feature get one on the same terms.
- **FR-002**: A code MUST be `{PREFIX}-{XXXX}-{XXXX}`: the prefix of the property's zone (2 or 3
  capital letters), or, outside every zone, the property's ISO 3166-1 country code,
  then 8 symbols from `23456789ABCDEFGHJKMNPQRSTVWXYZ` drawn from a cryptographic generator without
  modulo bias. Codes MUST be unique; a collision is drawn again. Codes MUST NOT be derived from the
  stay link, the property link, a stay ID or an access code (ADR-0014, SEC-22).
- **FR-003** (amended 2026-12-27): A code MUST be valid from its creation (the moment the stay is in
  the system) to 23:59:59 on the 30th day after checkout, in the property's time zone, for every
  stay and with no host action; it MUST follow later changes to the stay's dates (the end moves with
  checkout). A code is never «upcoming»: before arrival it is active. Until 2026-12-27 it ran from
  00:00 on the check-in day to the end of the checkout day, or of the extension day.
- **FR-004**: Cancelling or hiding a stay MUST revoke its code for good. A stay that becomes active
  again MUST get a new code. A change of the property's zone or pin MUST NOT revoke codes.
- **FR-005**: The system MUST offer one shared way to read and normalize a typed code (lowercase,
  spaces and dashes accepted) and to refuse input that cannot be a code (wrong length, a symbol
  outside the alphabet, a prefix that is neither a zone's nor a country code) before any lookup.
  Spec 029 uses it at the till.
- **FR-006**: The code's QR MUST encode `{panel origin}/v/{code}` and MUST be drawn on the server as
  an SVG with the code as its text alternative; no QR library runs in the browser.

**Zones and pins**

- **FR-007**: A zone MUST have a name, a unique code prefix of 2 or 3 capital letters that is not an
  ISO 3166-1 country code, a center (latitude and longitude) and a radius in km. La Fortuna's prefix
  is `LF`, its center the town's central park by the church (10.47089, −84.64535) and its radius
  10 km. Zones are data, seeded in a migration: changing a radius or adding a zone MUST NOT need a
  code change. The design holds for 50 zones.
- **FR-008**: A property's zone and a business's zone MUST be the zone whose circle contains its pin,
  by straight-line distance, with the nearest center winning when circles overlap; there is no other
  way to set it. A pin outside every circle, or no pin, means no zone. The zone MUST be stored when
  the pin is saved, recomputed when the pin moves, and recomputed for every property and business
  when a zone's center or radius changes. Codes already issued keep their prefix.
- **FR-008a**: A property MUST have a pin when it is created (every route), when «Editar datos de la
  casa» is saved and on each spreadsheet import row, in every country; without one it is refused.
  Existing properties without a pin MUST keep working and MUST show «Marca la ubicación de la casa» in
  the portal. The distrito is optional, as before this spec.
- **FR-008b**: The admin portal's business form MUST have no zone field; it and the business list show
  the zone the pin gives, or «Sin zona».
- **FR-008c**: A business's country MUST be stored with it; every business is in Costa Rica (`CR`)
  until the business address offers other countries.
- **FR-009**: A house MUST count as having Benefits when it has a pin and at least one business in its
  country is in the network (active or warned) with a current offer.

**The guide**

- **FR-010**: When the house has Benefits, the guide MUST show the tab bar Inicio ·
  Benefits · Extras · Chat (Extras only when the host has visible extras) and the home page's
  Guidesk Benefits card; otherwise it MUST show neither, and every `/benefits` address MUST send the
  guest to the guide's home.
- **FR-011**: The Benefits page (G4) MUST show, in this order: the title and «Descuentos en comercios
  cerca de la casa»; the code card; «Muéstralo en caja antes de pagar»; «Cómo funciona» in three
  steps with plain numbers (C12); the points row (stay link) or where to see points (property
  link); the distance chips 10 km, 25 km, 50 km, 100 km and Todo el país, and the category chips
  Todos, Comida, Tours and Souvenirs, all as plain links (C11); and one card per business in the
  network with a current offer, with photo, name, category, distance and offer, grouped by category
  (Comida, Tours, Souvenirs) under «Todos».
- **FR-011a**: The default distance MUST be 10 km. The guest's choice MUST be kept for the browser
  session on that phone and guide link, and MUST live in the page address without script. «Todo el
  país» MUST list the businesses in the house's country. With no business in the chosen distance and
  category, the page MUST say so and link to the next distance and to «Todo el país».
- **FR-011b**: Lists MUST be capped and paged: under «Todos», at most 6 businesses per category with
  «Ver los N de {categoría} ›»; in one category, 24 per page with «Ver más». The distance search MUST
  filter on an indexed bounding box before computing the exact distance.
- **FR-012** (amended 2026-12-27): The code card MUST show, on the stay link, the stay's code during
  its validity, before arrival too; on the property link, the code of the stay that is active now
  (Edge Cases; since spec 040 FR-H09, the session stay's own code); with no code, «Tu código
  aparecerá aquí cuando esté listo», or «Venció el …» on the stay link once it has expired. After
  the stay window, the stay link keeps the code until its last day (ADR-0017).
- **FR-013**: Distances MUST be the straight line between the property's pin and the business's pin,
  shown in metres under 1 km and in kilometres with one decimal above, and each category MUST be
  sorted nearest first; businesses without a pin come last, under «Todo el país» only.
- **FR-014**: The business page (G5) MUST show what Story 3 lists, with the open-now label computed
  on the server from the business's hours and the property's time zone, the map only when the
  business has a pin and a map key exists, and Instagram and TikTok as text link pills without
  brand logos (C23). The booking button waits for spec 030.
- **FR-015**: A souvenir shop's page MUST show its active souvenirs with photo, name and points, the
  guest's balance (stay link) and the redeem-before date from the code.
- **FR-016**: «Mostrar mi código» MUST open the code at cashier size with its QR in a dialog with a
  page fallback, and MUST be replaced by the code's state when there is no active code (none yet, or
  expired; amended 2026-12-27).
- **FR-017**: Mis puntos and Canjear puntos (G6) MUST show what Story 4 lists on the stay link, and
  only where to see them on the property link.
- **FR-018**: A phone that opened Benefits MAY keep the code and its QR for offline use; access codes
  MUST still never be stored (SEC-04).
- **FR-019**: `/explore` and its sub-paths MUST send guests to Benefits where it is shown and to the
  home page elsewhere, until 8 March 2027.
- **FR-020**: Every page in this spec MUST meet WCAG 2.2 AA, read the code character by character to
  screen readers, follow the 023 design tokens with terracota as the only action color (C1), and
  draw highlight cards as white cells without colored borders (C2).

**Points**

- **FR-021**: Points MUST be kept in a ledger per code: entries that add points (from a purchase)
  or take them away (from a redemption), each with its source. The balance is the sum of the
  entries and MUST never go below zero; a write that would take it below zero MUST be refused.
- **FR-022**: Points MUST be `floor(total in colones / 1000)` of a purchase, one shared rule that spec
  029 uses when it registers purchases. Points have no colón value and are redeemed only at souvenir
  shops while the code is valid.

**Missing purchases**

- **FR-023** (amended 2026-12-27): On the stay link, while the code is valid (before arrival and
  after the stay too, ADR-0017), the guest MUST be able to report a missing purchase with a business
  in the network in the house's country (the sheet offers the 100 nearest), a date from the day the
  code was created to today and not after the code's last day (until 2026-12-27 the first day was
  the check-in day), an approximate amount from ₡1 to ₡5.000.000 in whole colones, and an optional
  note of up to 500 characters. The report is stored as pending for staff (spec 033).
- **FR-024**: Reports MUST be limited to 5 per code per day and 20 per code in all.

**Host portal**

- **FR-025** (amended 2026-12-27): The stay page MUST show the code, its state and «Vale hasta …»
  (checkout + 30) to every member; an upcoming stay shows its code as active. *Removed 2026-12-27:*
  «Extender» for owners and admins (a last day from checkout + 1 to checkout + 30) and «Quitar la
  extensión», with the route `PUT v1/workspaces/:ws/stays/:stayId/benefit-code`. The
  `extended_until` column and its data stay, but no longer count.
- **FR-026**: The property page MUST show the active stay's code under «Estadía de hoy».
- **FR-027**: A stay without a code because its property has no pin MUST say «Marca la ubicación de
  la casa», with a link to «Editar datos de la casa».

**Data, access and removal**

- **FR-028**: Codes, points entries and missing-purchase reports MUST be tenant data with row-level
  security: a host workspace reads its own stays' codes and nothing else; guests read only through
  their link; staff read through the admin role.
- **FR-029**: All money MUST be whole colones; all inputs MUST be checked with the shared contracts.
- **FR-030**: The removed-route entry for Explore and any code the Benefits pages replace MUST be
  deleted in this spec (plan §2.2).

### Key Entities

- **Zone** (from 027): gains its code prefix, its center and its radius.
- **Property** (from 003): gains its zone, stored from its pin.
- **Business** (from 027): its zone is stored from its pin, no longer chosen; gains its country.
- **Benefit code**: one per stay; the code, the zone it was made in (none for a country prefix),
  the stay, when it was created, and whether it was revoked. Its validity is computed from its
  creation and the stay's checkout (amended 2026-12-27; the old extension date is kept but no longer
  read).
- **Points entry**: one line in a code's ledger: the code, the points (positive or negative), the
  source (a purchase or a redemption, written in 029) and when.
- **Missing-purchase report**: the code, the business, the date, the approximate amount, the note,
  the status (pending, then reviewed in 033) and when it was sent.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100 % of active, current or future stays in a property with a pin have exactly one
  code, checked after manual creation, calendar import, demo seeding, a pin set for the first time
  and a pin moved.
- **SC-002**: A chi-square test over 100,000 drawn codes finds no bias in any of the 8 positions at
  the 0.0001 level, every symbol of the alphabet appears, and no code is repeated in the database.
- **SC-003**: A guest on a phone sees their code and QR within 2 taps of opening the guide (the home
  card shows the code; one tap opens Benefits).
- **SC-004**: The Benefits and business pages keep the guide's performance budgets: LCP under 2.5 s
  and CLS under 0.1 on a mid-range phone over 4G, and the guide's script budget is not exceeded.
  With 50 zones' worth of businesses (2,500), the list at 100 km and «Todo el país» answers in under
  300 ms at the API.
- **SC-005**: No guide page on the property link contains an access code, a points balance or a
  purchase, checked for every Benefits page during and outside a stay.
- **SC-006**: Axe reports no violations on G4, G5 (both variants), the code sheet, G6, Canjear
  puntos, the missing-purchase sheet, the stay page's code block and the location prompt, at 375 and
  1280 px.
- **SC-007**: Every endpoint in this spec has an authorization test for each role (guest with the
  stay link, guest with the property link, host admin, host invitado, another workspace, staff,
  signed out).

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **S**: Someone guesses a valid code to get discounts or redeem another guest's points.
- **I**: The property link, printed or kept by a former guest, shows the current guest's code
  (accepted by the founder, 2026-12-08: the code opens no door) and must show nothing else of the
  stay (points, purchases, access codes).
- **I**: A host of one workspace reads another workspace's codes, or a guest reads another stay's
  points, by changing an ID.
- **T**: A guest floods missing-purchase reports to bury real ones in A4.
- **I**: The code leaks in a `Referer` header from the guide.
- **E**: A host tries to put a property in a zone its pin is not in. (Until 2026-12-27 also: an
  invitado extends a code beyond the 30-day limit; the extension is gone.)
- **I** (2026-12-27, ADR-0017): a stay session that outlives the guide's stay window reaches more
  than Benefits.
- **I**: The house's pin is its exact location; the guest pages already show it on the stay link
  and the property link's map rules do not change. The distance on a business card reveals no more
  than the business's own address.

### Controls Applied

- **SEC-22**: Codes follow ADR-0014: 8 random symbols from a 30-symbol alphabet, a cryptographic
  generator without bias, uniqueness, never derived from links or IDs. Validation and its limits are
  spec 029; this spec offers no way to test whether a code exists.
- **SEC-01**: The property link shows only the active stay's code; access codes, points, purchases
  and the report form need the stay link.
- **SEC-04**: The code and its QR may be saved for offline use; access codes never are.
- **SEC-14**: Row-level security on codes, points entries and reports, with cross-tenant tests.
- **SEC-11**: Guide pages keep a referrer policy that never sends the path to another origin.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: Given the property link, when any Benefits page or endpoint is requested during or
  outside a stay, then the response contains no access code, no points balance, no purchase and no
  report form. Mis puntos may carry the empty form's labels inside an inert `<template>`: it holds
  no data, is not in the page, and only the stay link's script turns it into a form (research R8).
- **AC-SEC-002** (amended 2026-12-27): Given a host of workspace A, when they request a stay code of
  workspace B by its ID, then they get not found and nothing changes. The extension route no longer
  exists.
- **AC-SEC-003**: Given the stay link of stay 1, when the guest asks for the points or reports of
  stay 2 by any parameter, then only stay 1's data is ever returned.
- **AC-SEC-004**: Given a code, when it is checked against the stay link token, the property link
  token, the stay ID and the access codes, then it shares no derivation with any of them (the
  generator takes no input).
- **AC-SEC-005**: Given a code, when a guest sends six missing-purchase reports in one day or
  twenty-one in all, then the extra ones are refused.
- **AC-SEC-006** (amended 2026-12-27): Given any host, when they send a zone with the property, then
  it is not accepted (the zone only ever comes from the pin). No host can change a code's dates: the
  extension is removed.
- **AC-SEC-007**: Given no anonymous endpoint, when someone tries to learn whether a code exists, then
  there is no request that answers it (the only lookup by code is spec 029's signed-in validation).
- **AC-SEC-008** (2026-12-27, ADR-0017): Given a stay session after the stay window closed and
  before the end of checkout + 30, when it asks for the guide, a reveal, the chat, extras or the
  stay's dates, then it gets only the house view and its Benefits code, and nothing else; only the
  Benefits routes answer it.

### Official Channels and Optional Guide

- Not affected: no platform integration changes. Benefits is optional; access to the property never
  depends on the code, a purchase or a registration.

## Assumptions

- La Fortuna is the only zone at launch: prefix `LF`, center 10.47089, −84.64535 (the town center
  by the central park and the church, as two geocoders give it, within about 100 m), radius 10 km.
  New zones and radius changes come in a migration until an admin page for zones exists.
- Houses outside every zone use their country's ISO code as the prefix (`CR`, `PA`, …). ADR-0014's
  bound of 50,000 unexpired codes applies to each prefix, so a country prefix is watched like a
  zone's; spec 029's format check accepts zone prefixes and country codes.
- Purchases, validations and redemptions (and the points they write) are spec 029. Here the ledger,
  the balance rule and the points rule exist, and tests write entries directly.
- The panel's origin is the portal's origin until spec 029's plan decides; the QR is drawn on each
  request, so a change needs no new codes.
- The host pages keep their current layout; spec 032 redesigns them around the code block added
  here.
- G5's «Reservar por WhatsApp» and G9 are spec 030; A4's review of missing-purchase reports is spec
  033.
- The recommendation "benefit" question and the guest-facing disclosure line from feature 003 are
  not part of this spec; their removal follows the constitution change in the host portal spec.
- The demo accounts created in spec 027 get codes on their stays automatically; the demo house is in
  La Fortuna, so its guide shows Benefits wherever the network has businesses in Costa Rica.
- A business's written address is optional in spec 027 and stays optional; its pin gives its zone.
  A business outside every circle shows «Sin zona» in the admin portal and is still shown to guests
  by distance.
