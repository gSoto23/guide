# Feature Specification: Admin base (staff access, businesses and offers, souvenirs, accounts)

**Feature Branch**: `027-admin-base`

**Created**: 2026-12-09

**Status**: Draft

**Input**: Implementation plan step n5a ([commission-network-implementation.md](../../docs/plans/commission-network-implementation.md)
§4, §5 "027 Admin base", §2.3, §6 and §7); UI plan ([commission-network-ui-integration.md](../../docs/plans/commission-network-ui-integration.md))
pages A2 «Comercios y ofertas», A3 «Catálogo de souvenirs» and A7 «Cuentas y planes», the admin
frame (§4.2), and the founder's decisions C3, C11, C15, C16, C20, C23, Q12, Q16, Q18 and Q20
(2026-12-08). Security controls SEC-15, SEC-16, SEC-27, SEC-28 and SEC-29 in
[security.md](../../docs/architecture/security.md). Built on spec 026, which added the shared
address fields and map picker.

## Clarifications

### Session 2026-12-09

The plans left three questions open. Each has a default that follows from the code and the plans,
chosen under the autonomy protocol (implementation plan §10) and sent to the coordinator so the
founder can change it. The founder accepted all three as written on 2026-12-09, together with the
removal of the plan and demo commands (FR-038).

- Q: How does the first staff member get the role, and who can grant it later? → A: A terminal
  command that the founder runs on the stage, by email, like today's demo command (grant and
  remove). No page grants the role, so a stolen staff session cannot make more staff. Each grant
  and removal goes to the security log.
- Q: Is the AI-help cap only a setting in this spec, or is it enforced here? → A: Enforced here.
  A setting nothing reads would be unused code (plan §2.2). One AI-help action is starting an
  interview or asking to draft a block again («Redactar de nuevo»); each counts once against the
  property's cap for the month. The first draft a new property gets is not counted. Reading a
  document, photos or a listing happens before a property exists today, so it keeps its daily limit
  only; spec 032 moves «Leer el anuncio» into the block editor's AI help, under the cap, and shows
  the counter there («18 de 30 este mes»).
- Q: Do the business accesses get an invitation email in this spec? → A: No. The provider panel
  opens in spec 029, so an email now would lead nowhere. Accesses are recorded as pending, and 029
  sends the invitations.
- Q: Which admin writes ask for the passkey again within 10 minutes (standards A-03 asks it of
  every admin write, SEC-27 only of money actions and taking a business out)? → A: The founder
  chose «Dinero y accesos» on 2026-12-09 (auditor review, relayed by the coordinator): offers and
  commissions, plans and limits, top-ups and corrections, business accesses, the AI-help cap, demo
  accounts and «Sacar de la red». The business profile, photos and souvenirs keep the 12-hour
  passkey sign-in only; that exception to A-03 is recorded in the plan's Complexity Tracking.

### Session 2026-12-10

- Founder decision (2026-12-10, through the coordinator), redemption points: the guest earns
  points with every purchase, and souvenirs are redeemed only at the points Guidesk's admins
  define. To «¿Cuántos puntos de canje?» the founder answered «El admin decide cuántos». Staff make
  a «souvenirs» business a redemption point by giving it active souvenirs: one for now, more as
  zones and countries grow, with no rule of one per zone or per country. A business counts as a
  redemption point only while it is in the Souvenirs category and has an active souvenir, so staff
  cannot move a shop with active souvenirs to another category (spec 029 FR-030, tasks F9).

## User Scenarios & Testing *(mandatory)*

The people in this spec are **Guidesk staff**: the founder and the team that recruits businesses,
sets their offers and looks after host accounts. Today they run a handful of terminal commands
for plans, reply top-ups and demo accounts, and the commission network has no place to live. This
spec gives staff an admin portal of their own, with the network's businesses, their offers and
their people, the souvenir catalog, and the host accounts.

Later specs build on it: 028 shows the businesses and offers to guests, 029 opens the provider
panel to the accesses created here, and 031 and 033 add the money pages and the rest of the admin
menu.

### User Story 1 - Staff sign in to their own admin portal (Priority: P1)

A staff member signs in with a passkey and lands in the admin portal: the Guidesk logo with an
«Admin» pill, a menu with Comercios, Souvenirs and Cuentas, and «Equipo Guidesk · Admin Guidesk»
at the foot of the sidebar. There is no workspace switcher, because the admin portal belongs to no
workspace. Anyone who is not staff, including every host, gets no admin page and no admin data.
Every change a staff member makes is recorded with who made it, what changed, when, and the
values before and after.

**Why this priority**: Every other story happens inside this portal, and none of it may be
reachable by a host or a business. It is also the control the security model depends on
(SEC-27).

**Independent Test**: Grant the staff role to a test account with a passkey. Sign in with the
passkey and open the admin portal; sign in as a host and try every admin page and endpoint; make
a staff change and read the record it left.

**Acceptance Scenarios**:

1. **Given** an account with the staff role that signed in with a passkey in the last 12 hours,
   **When** it opens `/es/admin`, **Then** it lands on «Comercios y ofertas» inside the admin frame,
   with Comercios, Souvenirs and Cuentas in the menu, in that order, and no workspace switcher.
2. **Given** a host account without the staff role, **When** it opens any admin page or calls any
   admin endpoint, **Then** every page answers as if it did not exist (not found), every
   endpoint refuses, and no admin data reaches it.
3. **Given** a staff account whose session was signed in with Google or an emailed code, or whose
   passkey sign-in is older than 12 hours, **When** it opens the admin portal, **Then** it is asked
   to confirm with its passkey before any admin data loads.
4. **Given** a staff account with no passkey, **When** it opens the admin portal, **Then** it sees
   that the admin portal needs a passkey, with a link to add one in «Mi cuenta», and no admin
   data.
5. **Given** a staff member who changes a business's hours, **When** the change is saved, **Then**
   one admin record holds the staff member, the action, the business, the time, and the hours
   before and after; the record can be neither changed nor deleted.
6. **Given** a staff member who also belongs to a host workspace, **When** they open «Mi cuenta» in
   the host portal, **Then** they see a link to «Admin Guidesk», and the admin frame links back to
   the host portal.

---

### User Story 2 - Staff add and run the network's businesses (Priority: P1)

A staff member who just signed a business in La Fortuna adds it: name, category, zone, the date
the contract was signed, the written address with its pin on the map, opening hours, photos,
Instagram, TikTok and website, and whether it takes bookings by WhatsApp. The list shows every
business with its category and status, filtered by chips (Todos, Activos, Avisados, Fuera). When a
business stops keeping its side of the deal, staff send it a warning, and later take it out of the
network or bring it back.

**Why this priority**: The businesses are the network. Spec 028 cannot show guests a single
benefit until staff can enter them.

**Independent Test**: Add a business with every field, edit it, find it with the chips, warn it,
take it out of the network (with the passkey check) and bring it back, on a phone and on a
desktop.

**Acceptance Scenarios**:

1. **Given** the empty «Comercios y ofertas» page, **When** a staff member chooses «Nuevo
   comercio», fills name, category (Comida, Tours or Souvenirs), zone (La Fortuna), contract date,
   provincia, cantón and distrito from lists, otras señas, the pin, hours for each day, at least one
   photo and the links, and saves, **Then** the business appears in the list as Activo, and its
   detail shows «Comida · La Fortuna · contrato firmado el 2 dic».
2. **Given** the address fields, **When** the staff member chooses the distrito, **Then** the
   código postal fills in from it, as in «Editar datos de la casa» (Q16).
3. **Given** the map picker, **When** the staff member drags the pin, taps the map, pastes a map
   link or uses their location, **Then** the pin moves there; without the map key the picker keeps
   the pasted-link and location shortcuts, as in spec 026.
4. **Given** the hours editor, **When** a day is marked closed, or gets one or two opening ranges
   (for example 11:00–15:00 and 17:00–22:00), **Then** the detail shows them per day; a range that
   ends after midnight is accepted and shown as such.
5. **Given** the booking settings, **When** the staff member turns bookings on, enters the
   business's WhatsApp number and chooses which details the guest gives (time, party size), **Then**
   the detail shows «Reservas · WhatsApp · hora y personas»; a number that is not a valid phone
   number is refused with a message.
6. **Given** 14 businesses (12 active, 1 warned, 1 out), **When** the staff member opens the list,
   **Then** the chips read Todos 14, Activos 12, Avisados 1, Fuera 1, and each chip filters the list.
7. **Given** a desktop window 1024 px wide or more, **When** the staff member picks a business,
   **Then** the list stays on the left and the detail opens on the right; on a phone the detail opens
   as its own page with a way back.
8. **Given** an active business, **When** the staff member chooses «Mandar aviso», writes the reason
   and confirms in the dialog, **Then** the business shows as Avisado with the reason and the date.
9. **Given** an active or warned business, **When** the staff member chooses «Sacar de la red» and
   confirms, **Then** they must confirm with their passkey before the business moves to Fuera.
10. **Given** a warned or out business, **When** the staff member chooses «Volver a activar» and
    confirms, **Then** the business is Activo again and the earlier warning stays in its history.

---

### User Story 3 - Staff set each business's offer (Priority: P1)

Each business has one current offer: the discount the guest gets, the Guidesk commission and the
host commission, each a percentage of the purchase total before the discount, plus the condition
the guest reads. The offer card shows «El comercio paga» as the sum of the two commissions. A
change never rewrites an offer: it starts a new version from the moment it is saved (or a chosen
later date), so a purchase registered later keeps the offer that applied to it.

**Why this priority**: The offer is what guests see and what every commission is computed from.
Without versions, a changed percentage would silently change past statements.

**Independent Test**: Give a business an offer, change its host commission, and check that the
earlier version is listed with its dates and unchanged values, and that values that break the
rules are refused.

**Acceptance Scenarios**:

1. **Given** a business with no offer, **When** the staff member enters a 10 % guest discount, a
   3 % Guidesk commission, a 2 % host commission and the condition «En consumo de comida y bebida,
   no aplica a licores», and saves, **Then** the card reads «Oferta: 10 % de descuento al huésped»,
   «Comisión de Guidesk 3 %», «Parte del host 2 %», «El comercio paga 5 %» and the condition.
2. **Given** that offer, **When** the staff member changes the host commission to 2.5 % and saves,
   **Then** a new version starts now with «El comercio paga 5,5 %», and «Versiones anteriores»
   lists the first one with its start and end times and its values unchanged.
3. **Given** the offer editor, **When** a value has more than two decimals, is negative, the guest
   discount is 0 %, or the two commissions add up to 0 % or to more than 50 %, **Then** the editor
   refuses it and says which rule it broke.
4. **Given** a version set to start on a later date, **When** that date comes, **Then** it becomes the
   current offer and the one before it ends at that moment; until then the card shows it as
   «Programada» under the current offer.
5. **Given** the condition, **When** the staff member writes it in Spanish and English, **Then** both
   are kept; the English text is optional and guests reading in English see the Spanish one when it
   is missing.

---

### User Story 4 - Staff give a business its panel accesses (Priority: P2)

A business's owner and its cashiers will use the provider panel (spec 029). Staff add each one by
email with a role, Dueño or Caja, and remove them when they leave. In this spec the accesses are
recorded and wait for the provider panel; nobody can sign in with them yet.

**Why this priority**: Spec 029 needs accesses to exist, but nothing in this spec uses them, so they
follow the businesses and offers.

**Independent Test**: Add an owner and a cashier to a business, try to add the same email twice,
change a role, remove an access, and check that each change is recorded.

**Acceptance Scenarios**:

1. **Given** a business, **When** the staff member chooses «+ Agregar» under «Accesos al panel»,
   enters an email and picks Dueño, **Then** the access is listed with its email, its role and
   «Pendiente: el panel abre con la especificación 029».
2. **Given** an email that already has an access to this business, **When** the staff member adds it
   again, **Then** the form says the email already has access and adds nothing.
3. **Given** an email that has an access to another business, **When** the staff member adds it here,
   **Then** it is accepted: one person may work for two businesses.
4. **Given** an access, **When** the staff member changes its role or removes it and confirms, **Then**
   the list shows the change; a removed access disappears from the list.
5. **Given** a business with accesses, **When** it is taken out of the network, **Then** its accesses
   stay listed and are marked as blocked while the business is out.

---

### User Story 5 - Staff keep the souvenir catalog (Priority: P2)

Guests will trade their points for souvenirs at shops in the network (spec 028). Staff keep the
catalog: each souvenir's shop, name, photo, price in points, the cost Guidesk agreed to pay the
shop for it, and whether it is Activo or Pausado.

**Why this priority**: The catalog must exist before 028 lets guests redeem, but no guest sees it in
this spec.

**Independent Test**: Add a souvenir to a souvenir shop, pause it, edit its cost, and check that a
business that is not a souvenir shop cannot be chosen as its shop.

**Acceptance Scenarios**:

1. **Given** a business in the Souvenirs category, **When** the staff member chooses «Nuevo
   souvenir», picks that shop, enters «Taza de cerámica», a photo, 120 puntos and a ₡2 500 agreed
   cost, and saves, **Then** the table shows Souvenir, Tienda, Puntos, Costo acordado and Estado
   (Activo).
2. **Given** the souvenir form, **When** the staff member opens the shop list, **Then** only businesses
   in the Souvenirs category that are not out of the network are offered.
3. **Given** a souvenir, **When** the staff member pauses it, **Then** it shows as Pausado; when they
   change its points or cost, **Then** the change is recorded with the values before and after.
4. **Given** a desktop window 1024 px wide or more, **When** the catalog opens, **Then** it is a real
   table; on a phone each souvenir is a stacked row (C20).
5. **Given** points or a cost that are not whole numbers, are 0 or less, or exceed the limits
   (100 000 points, ₡1 000 000), **When** the form is saved, **Then** it refuses them with a message.

---

### User Story 6 - Staff look after host accounts from the portal (Priority: P2)

Staff see every host account: its name and owner's email, its active properties, its plan, the AI
replies it used this month against its limit, and its status (Al día, Llegó al tope,
Demostración). They search by account name or email, change an account's plan and custom limits,
grant reply top-ups (+50, +100 or another amount), correct a top-up, create a demo account, and set
the monthly AI-help cap per property. These replace the founder's terminal commands for plans,
top-ups and demo accounts, which this spec removes.

**Why this priority**: The commands work today, so the portal version can follow the network
pages; but they run with full database privileges and leave no admin record, so they must go.

**Independent Test**: Find an account by email, grant it +50 replies with a note, correct the
top-up, change its plan, create a demo account for a test email, and change the AI-help cap; check
each record and that the commands no longer exist.

**Acceptance Scenarios**:

1. **Given** 42 accounts with 118 properties, **When** the staff member opens «Cuentas y planes»,
   **Then** the page reads «42 cuentas · 118 propiedades» and lists the accounts 25 at a time, each
   with Cuenta, Casas, Plan, Respuestas del mes («50 de 50») and Estado.
2. **Given** the search field «Buscar cuenta o correo», **When** the staff member types part of an
   account name or of a member's email, **Then** the list shows only the matching accounts.
3. **Given** an account that used all its replies this month, **When** the list loads, **Then** its
   status is «Llegó al tope»; a demo account shows «Demostración»; any other account shows «Al día».
4. **Given** «Casa Lapa llegó a 50 de 50», **When** the staff member chooses +50 (or +100, or «Otra
   cantidad» with a whole number from 1 to 100 000) and writes a note, **Then** the account's limit
   for the month grows by that amount, the top-up is listed with what remains and when it expires,
   and the card notes «El precio de las recargas está por definir».
5. **Given** a top-up granted by mistake, **When** the staff member corrects its remaining replies and
   writes a note, **Then** the new value applies and the record keeps the old one.
6. **Given** an account, **When** the staff member changes its plan (Free, Pro or Business) or a custom
   limit (properties, seats, AI replies) and writes a note, **Then** the account shows the new plan
   and limits at once.
7. **Given** «Cuenta de demostración · Crear», **When** the staff member enters the email of an
   existing account with a verified email on a stage that is not production, **Then** a demo
   workspace with its sample properties is created for that account and the result lists the
   workspace and its guide links, with no code and no stay link; on production the action is not
   offered.
8. **Given** «Ayuda con IA por propiedad», **When** the staff member changes it from 30 to 40 a month,
   **Then** every property can run 40 AI-help actions this month, counting the ones already
   used.
9. **Given** a property that used all its AI help this month, **When** its host starts an interview or
   asks to draft a block again, **Then** the portal says the monthly AI help for this
   property is used up and when it renews, and nothing is sent to the model; the guide editor and
   chat replies are not affected.

---

### Edge Cases

- **A staff member loses the role while signed in**: their next admin request is refused, and the
  admin frame sends them to the host portal.
- **Two staff members edit the same business**: the second save is refused with «Otro miembro del
  equipo cambió este comercio» and the latest values, so nothing is overwritten silently.
- **Two offers saved at once**: only one new version starts; the other save is refused and shown the
  version that won.
- **A business without a pin or without an offer**: staff can save it; it is listed with «Faltan
  datos» and the missing items, so 028 can keep it away from guests.
- **A business taken out of the network with a scheduled offer**: the scheduled version stays, but
  the business stays out until a staff member brings it back.
- **Photos**: images only (JPEG, PNG, WebP, HEIC), up to 10 MB each and 6 per business; the first is
  the cover; a file that is not an image is refused even if its name says it is.
- **Social links**: only `https` links to the named sites are kept (instagram.com, tiktok.com) and
  any `https` website; anything else is refused.
- **A souvenir shop moved to another category or out of the network**: moving a shop with active
  souvenirs to another category is refused with «Esta tienda tiene souvenirs activos. Pausa sus
  souvenirs en Souvenirs antes de cambiar la categoría.» (founder decision, 2026-12-10). Out of
  the network, its souvenirs show the shop's status and cannot be activated while the shop is out.
- **An account search with no match**: «Ninguna cuenta coincide» with the search text.
- **A top-up on a demo account**: allowed, and the record says the account is a demo.
- **Creating a demo account for an unknown or unverified email**: refused with the reason, and
  nothing is created.
- **The AI-help cap lowered below what a property already used**: that property has none left this
  month; nothing it already made is removed.
- **The month changes**: AI-help counts start again on the same monthly boundary the reply caps
  use today.
- **The admin record and restricted values**: an action that touches a field that is restricted or
  secret records only that it changed, never the value.

## Requirements *(mandatory)*

### Functional Requirements

**Staff access and the admin frame**

- **FR-001**: The system MUST keep a Guidesk staff role that is separate from workspace roles and
  from business accesses. In this spec there is one staff role, «Admin Guidesk».
- **FR-002**: The staff role MUST be granted and removed only with a command that the founder runs
  on the stage (by email), and each grant or removal MUST be recorded. No page grants the role.
- **FR-003**: Every admin page and admin endpoint MUST check the staff role on the server, on every
  request. A request without it MUST get no admin data: pages answer as if they did not exist
  (not found) and endpoints refuse.
- **FR-004**: Admin access MUST require that the session signed in, or confirmed, with a passkey in
  the last 12 hours. Otherwise the portal asks for the passkey before any admin data loads; a staff
  account with no passkey is sent to «Mi cuenta» to add one.
- **FR-005**: Writes on money and access MUST need a passkey confirmation in the last 10 minutes,
  using the same step-up dialog the host portal uses: saving or cancelling an offer version,
  changing a plan or custom limits, granting or correcting a top-up, adding, changing or removing
  a business access, changing the AI-help cap, creating a demo account, and taking a business out
  of the network. The business profile, photos and souvenirs need only FR-004.
- **FR-006**: The admin portal MUST live under `/{locale}/admin` with the admin frame: the host
  shell's sidebar, page header, bottom bar and skeletons; the logo with a neutral «Admin» pill
  (C15); «Equipo Guidesk · Admin Guidesk» at the foot of the sidebar; no workspace switcher; and a
  link back to the host portal.
- **FR-007**: The menu MUST list, in this order, the destinations this spec builds: Comercios,
  Souvenirs, Cuentas. Resumen, Compras, Cobros and Pagos a hosts are added by the specs that build
  them, in the order of the UI plan (§4.2). `/{locale}/admin` MUST open «Comercios y ofertas» until
  Resumen exists.
- **FR-008**: Staff who belong to a host workspace MUST see an «Admin Guidesk» link in the host
  portal's «Mi cuenta». Nobody else sees it.

**Admin record**

- **FR-009**: Every staff write MUST record, in the same transaction as the change, the staff
  member, the action, the target (its kind and ID), the time, and the values before and after.
- **FR-010**: Admin records MUST be append-only: the application can neither change nor delete
  them.
- **FR-011**: Admin records MUST never hold restricted or secret values in clear; for such a field
  they record only that it changed.

**Zones**

- **FR-012**: The system MUST keep a list of zones, each with a name and a short unique slug,
  starting with La Fortuna. Staff choose a business's zone from that list. Adding zones from the
  admin portal is out of scope.

**Businesses**

- **FR-013**: Staff MUST be able to create and edit a business with: name; category (Comida, Tours
  or Souvenirs); zone; the date the contract was signed; the written address (provincia, cantón and
  distrito from lists, the código postal filled from the distrito, and otras señas as free text,
  Q16); the pin (latitude and longitude); hours per weekday (closed, or one or two ranges); up to 6
  photos, the first one the cover; and optional Instagram, TikTok and website links.
- **FR-014**: The address and pin MUST use the same address fields and map picker as «Editar datos
  de la casa» (spec 026), with the same no-key path and the picker content security policy only on
  the business form routes (Q20, SEC-29).
- **FR-015**: Staff MUST be able to set a business's booking settings: bookings on or off, the
  business's WhatsApp number (checked as a valid phone number, stored in international form), and
  which details the guest gives: time and party size, each on or off.
- **FR-016**: Each business MUST have a status: Activo, Avisado or Fuera de la red. New businesses
  start as Activo. The allowed changes are: Activo → Avisado («Mandar aviso», with a required
  reason); Avisado → Activo and Fuera → Activo («Volver a activar»); Activo or Avisado → Fuera
  («Sacar de la red», with a reason and the passkey check). Each change MUST ask for confirmation in
  a dialog and keep its history (status, reason, staff member, time).
- **FR-017**: The business list MUST show name, category and status, with filter chips Todos,
  Activos, Avisados and Fuera, each with its count, in the segmented look of 017 (C11).
- **FR-018**: From 1024 px wide the list and the detail MUST show side by side (master-detail); on
  narrower screens the detail MUST open as its own page.
- **FR-019**: The business detail MUST show: name and status; category · zone · contract date; the
  address, hours, links and photos, and the booking settings; the offer card (FR-021); «Accesos al
  panel» (FR-026); and the status actions.
- **FR-020**: A business with no pin, no current offer or no photo MUST be marked «Faltan datos»,
  listing what is missing. Staff can still save it.

**Offers**

- **FR-021**: Each business MUST have at most one current offer, holding: the guest discount, the
  Guidesk commission and the host commission, each a percentage of the purchase total before the
  discount, with at most two decimals; the condition in Spanish (required) and English (optional);
  and when it starts.
- **FR-022**: The offer card MUST show «El comercio paga» as the sum of the Guidesk and host
  commissions.
- **FR-023**: The editor MUST refuse an offer unless: the guest discount is above 0 % and at most
  100 %; each commission is 0 % or more; the two commissions add up to more than 0 % and at most
  50 %. Each refusal names the rule it broke.
- **FR-024**: Offers MUST be versioned. Saving a change MUST create a new version that starts now or
  on a chosen later date, and MUST end the version before it at that moment; no version is ever
  changed after it starts. The card MUST list earlier versions («Versiones anteriores») with their
  dates and values, and a scheduled version as «Programada».
- **FR-025**: Each offer version MUST be identifiable, so that the purchases of later specs can keep
  a snapshot of the exact version that applied.

**Business accesses**

- **FR-026**: Staff MUST be able to add an access to a business by email with a role (Dueño or
  Caja), change its role, and remove it. An email has at most one access per business; it may have
  accesses to several businesses.
- **FR-027**: In this spec, accesses MUST be recorded as pending, with no email sent and no sign-in
  possible; spec 029 sends the invitations when the provider panel opens. While a business is out of
  the network its accesses MUST show as blocked.

**Souvenir catalog**

- **FR-028**: Staff MUST be able to create and edit souvenirs with: the shop (a business in the
  Souvenirs category that is not out of the network), the name, one photo, the price in points (a
  whole number from 1 to 100 000), the agreed cost Guidesk pays the shop in colones (a whole number
  from 1 to 1 000 000), and the status Activo or Pausado.
- **FR-029**: The catalog MUST be a table from 1024 px and stacked rows below (C20), with Souvenir,
  Tienda, Puntos, Costo acordado and Estado. Redemption counts, shop payments and the points rules
  are added by the specs that build them (028, 031).

**Accounts**

- **FR-030**: Staff MUST see every host account with: its name and the owner's email, its active
  properties, its plan, the AI replies used this month against its limit, and its status. The page
  MUST show the totals («42 cuentas · 118 propiedades») and list the accounts 25 at a time.
- **FR-031**: The status MUST be «Demostración» for a demo account, else «Llegó al tope» when the
  account used all its AI replies this month, else «Al día». «Tarjeta falló» comes with card billing
  (spec 034).
- **FR-032**: Staff MUST be able to search accounts by part of the account name or of a member's
  email.
- **FR-033**: Staff MUST be able to change an account's plan (Free, Pro or Business) and its custom
  limits (properties, seats, AI replies, or back to the plan's), each change with a required note of
  1 to 200 characters. Plans per property and their prices come in spec 034.
- **FR-034**: Staff MUST be able to grant a reply top-up of +50, +100 or another whole number from 1
  to 100 000, with a required note; list an account's open top-ups with what remains and when they
  expire; and correct a top-up's remaining replies, with a required note. The card MUST say «El
  precio de las recargas está por definir».
- **FR-035**: Staff MUST be able to create a demo account for the email of an existing account with a
  verified email, on stages that are not production, with the same content as today's demo command.
  The result MUST show the workspace and its guide links, and never a code or a stay link. On
  production the action MUST not be offered and the endpoint MUST refuse.
- **FR-036**: Staff MUST be able to set the monthly AI-help cap per property for the whole network
  (starting at 30, a whole number from 1 to 1 000).
- **FR-037**: Every AI-help action MUST count once against its property's cap for the month, on the
  same monthly boundary the reply caps use: starting an interview, and each request to draft a block
  again. The first draft of a new property is not counted, and reading a document, photos or a
  listing keeps only its daily limit until spec 032. At the cap the portal MUST refuse the action
  before anything is sent to the model, say when the cap renews, and leave the rest of the portal
  and the guest chat untouched. The daily limits of spec 019 stay.
- **FR-038**: The founder's terminal commands for plans (set, show), top-ups (grant, list, correct)
  and demo accounts MUST be removed in this spec, with their scripts and documentation.

**Shared rules**

- **FR-039**: Money MUST be stored and shown in whole colones (₡2 500); percentages as basis points
  internally and shown with up to two decimals and a decimal comma in Spanish («5,5 %»).
- **FR-040**: Every admin write MUST validate its input with the shared contracts, and edits of a
  business, an offer, a souvenir or an account MUST refuse a save based on stale values (FR edge
  case «Two staff members edit the same business»).
- **FR-041**: Admin pages MUST work in Spanish and English and meet WCAG 2.2 AA, like the host
  portal; statuses use the five tones of the UI plan §5.3 with text, never color alone (C3).
- **FR-042**: No guest-facing page changes in this spec. The guide starts showing businesses, offers
  and souvenirs in spec 028, which also hides Benefits in zones with no active business (Q12).

### Key Entities *(include if feature involves data)*

- **Staff member**: an account with the staff role; when it was granted and by whom.
- **Admin record**: staff member, action, target kind and ID, before and after values, time.
  Append-only.
- **Zone**: name and slug. La Fortuna first.
- **Business**: name, category, zone, contract date, written address, pin, hours, photos, social
  links, booking settings, status with its history.
- **Offer version**: business, guest discount, Guidesk commission, host commission (basis points),
  condition in Spanish and English, start and end. Never changed after it starts.
- **Business access**: business, email, role (Dueño or Caja), status (pending, active from 029,
  blocked).
- **Souvenir**: shop (a business), name, photo, points, agreed cost in colones, active or paused.
- **AI-help usage**: property, month, count; the network's cap per property.
- Existing entities used: host account (workspace) with its plan, custom limits, demo flag and
  reply top-ups; property; the account's AI replies this month.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A staff member adds a new business with its address, pin, hours, photos, offer and an
  owner access in under 5 minutes.
- **SC-002**: 100 % of admin endpoints refuse a host, a signed-out visitor and a staff session
  without a recent passkey, proven by tests that cover every endpoint.
- **SC-003**: 100 % of staff writes leave an admin record with before and after values, and none of
  them holds a restricted value in clear, proven by tests.
- **SC-004**: After an offer changes, 100 % of earlier versions are still listed with their original
  values and dates.
- **SC-005**: Every task the founder did with the plan, top-up and demo commands can be done from the
  admin portal, and the commands no longer exist.
- **SC-006**: An account search over 1 000 accounts shows its results in under 1 second.
- **SC-007**: Every admin page passes the automated accessibility checks and can be used with the
  keyboard alone, at 375 px and at 1280 px.
- **SC-008**: A property at its AI-help cap sends nothing to the model, proven by tests.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **S**: Someone signs in to a staff account with a stolen Google session or an emailed code and
  changes offers or plans.
- **T**: A staff member, or someone using a staff session, changes a commission and erases the
  trace.
- **R**: A staff member denies having taken a business out of the network or granted a top-up.
- **I**: A host reaches admin endpoints and reads other accounts, emails or commissions (IDOR).
- **I**: Admin records leak restricted values (access codes, payout details) to staff.
- **D**: An admin endpoint or a host abuses AI help and runs up the model bill.
- **E**: A host or a business access turns into a staff member.
- **T**: An uploaded "photo" carries a script or another file type.

### Controls Applied

- **SEC-27**: The staff role is separate and checked on the server for every admin request; admin
  access needs a passkey sign-in in the last 12 hours; taking a business out of the network needs a
  fresh passkey; every staff write leaves an append-only admin record with before and after values,
  never restricted values in clear.
- **SEC-28**: Every new table has row-level security; staff reach network tables only through their
  own policies, and hosts and business accesses cannot read or write them in this spec. Identifiers
  are random. Integration tests prove each role is refused.
- **SEC-15**: The admin portal requires MFA (a passkey is MFA) and least privilege; staff see no
  access codes and no host's chat.
- **SEC-16**: Staff role grants and removals go to the security log as well.
- **SEC-10**: Business and souvenir photos use the existing safe upload path: presigned and limited by
  type and size, checked by content, re-encoded and stripped of metadata.
- **SEC-29**: The picker content security policy applies only to the business form routes; every
  other admin route keeps the default policy, proven by header tests.
- **SEC-07**: The AI-help cap per property adds to the daily limits; at the cap nothing reaches the
  model.
- **SEC-11**: Admin pages send the portal's hardened headers and are never cached.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: Given a host session, when it calls each admin endpoint with valid input, then each
  refuses and nothing changes.
- **AC-SEC-002**: Given a staff session signed in with Google or an emailed code, when it calls an
  admin endpoint, then it is refused until the passkey is confirmed.
- **AC-SEC-003**: Given a staff session whose passkey sign-in is 12 hours and 1 minute old, when it
  calls an admin endpoint, then it is refused until the passkey is confirmed again.
- **AC-SEC-004**: Given a staff session without a fresh passkey confirmation, when it takes a
  business out of the network, then it is refused and the business keeps its status.
- **AC-SEC-005**: Given the application's database role, when it tries to change or delete an admin
  record, then the database refuses.
- **AC-SEC-006**: Given a request that sets a business access or a staff role through any admin or
  host endpoint, when it targets the staff role, then it is refused; only the founder's command
  grants it.
- **AC-SEC-007**: Given an upload that claims to be a JPEG but holds HTML, when it is sent as a
  business photo, then it is refused and nothing is stored.
- **AC-SEC-008**: Given a property at its AI-help cap, when its host retries an interview or a
  block redraft many times, then each is refused without a model call.

### Official Channels and Optional Guide

- Not affected. The admin portal reads and writes Guidesk's own data. The booking WhatsApp number is
  used by spec 030 as a plain `wa.me` link, an official channel, and the guide stays optional.

## Assumptions

- **Staff are few** (the founder and one to three people) and use a computer most of the time; the
  admin portal is desktop first, and on phones tables become stacked rows.
- **One staff role.** Finer roles (for example read-only or support) wait until there is a team that
  needs them.
- **Zones are seeded.** La Fortuna is created by a migration; a new zone is added by a migration until
  a later spec adds an editor. Which zone a property belongs to, and hiding Benefits in zones with no
  active business (Q12), are built in spec 028, where Benefits appears.
- **Categories are fixed** to Comida, Tours and Souvenirs, the G4 chips. New categories are a code
  change.
- **One offer at a time.** A business with two kinds of discount (for example food and tours) is a
  later need.
- **«Mandar aviso» sends nothing.** The warning is recorded; staff tell the business directly. The
  provider panel (029) shows warnings to the business.
- **Plans stay per account** (Free, Pro, Business) with today's limits until spec 034 brings plans
  per property, prices and card billing; volume pricing also waits for 034.
- **Demo accounts stay off production**, as with today's command.
- **The staff command stays a terminal command** on purpose: it runs with the stage's task runner,
  as the demo command does today, and it is the only way to create the first staff member.
- The address fields, map picker, safe uploads, passkeys, step-up and plan limits already exist and
  are reused.
