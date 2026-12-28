# Feature Specification: Provider panel

**Feature Branch**: `029-provider-panel`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "029 Provider panel (n4 of docs/plans/commission-network-implementation.md
§4 and §5; UI plan docs/plans/commission-network-ui-integration.md P1 to P5 and §4.1; conflicts C1,
C2, C3, C9, C12, C17, C18, C20; questions Q7, Q11, Q13, Q17). The panel for businesses in the
Guidesk Benefits network: sign-in for the accesses staff created, code validation, purchases with
an invoice photo and the required location, an offline queue for purchases, souvenir redemptions
and the running statement."

## Overview

Guidesk earns from commissions paid by a curated network of local businesses. A guest shows their
Guidesk Benefits code (spec 028) at the till; the business applies its offer and registers the
purchase, which earns the guest points and creates the commission the business owes. This spec
builds the business side: a phone-first panel in the browser, with no install and no scanner of
its own (C17, Q13), used at the cash desk with one hand.

The panel has four places: **Validar**, **Compras**, **Estado** and, from spec 030, **Reservas**.
Bookings (P6) are not part of this spec, and their tab is not shown until then.

Monthly statements as documents, electronic invoices, payment tracking, host earnings and payouts
come in spec 031. Here the business sees the running figures that those documents will later
carry. The staff audit screens (A4) come in spec 033; this spec stores everything they need.

## Clarifications

### Session 2026-12-09

- Founder decision (2026-12-09, through the coordinator): business accesses (Dueño and Caja) sign in
  with an email code or Google, and no passkey is required, so a Caja purchase stays quick. Money
  and statement actions may still ask for a recent sign-in. In this spec the statement is read-only
  and has no money actions, so no step is guarded by a recent sign-in.

### Session 2026-12-10

- Founder decision (2026-12-10, through the coordinator), commission visibility: «Solo el total a
  pagar del mes». The panel shows no commission rate and no commission amount on the welcome, in
  Compras or on any purchase. Estado is for the Dueño only and shows the month's total to pay,
  with no rate, no commission per purchase and no split between Guidesk and the host. A Caja sees
  no commission or amount owed anywhere, and the API does not send those fields to a Caja: it
  refuses Estado and «Meses anteriores» to a Caja, and no provider answer carries a commission, a
  credit, a cost or a commission rate for either role. Guidesk's internal split (Guidesk vs host)
  never reaches the provider API. Purchase amounts, the day's sales and the guest's discount stay.
  As built, the souvenir credits are not shown as their own figure either: they are taken off the
  month's total, the redemptions list shows points only, and a negative total says Guidesk pays
  the shop. The founder did not pick a credit display, so this is the default until the founder
  confirms it (coordinator, 2026-12-10). This replaces the earlier wording of US1, US2 scenario 8, US5, US6, FR-004, FR-022,
  FR-031, FR-033 to FR-035 and AC-SEC-002.

### Session 2026-12-21

- Founder decision (2026-12-21, through the coordinator), replacing «Solo el total a pagar del
  mes» above for Estado only: Estado (still the Dueño's only) shows how the month's total comes
  out, with the sales, the commission and its rate, each purchase's commission, and the souvenirs'
  credits and reversals. Guidesk's and the host's parts still never reach the panel or the provider
  API, and the rest of the 2026-12-10 rule stands: no commission or rate on the welcome, in Compras
  or on a purchase, and nothing owed for a Caja. Spec 039 FR-081 holds the details. FR-035's and
  AC-SEC-002's «no rate, no commission per purchase» for Estado read with this change.

### Session 2026-12-27

- Founder decision (2026-12-27, through the coordinator; spec 028 FR-003 as amended): a code is
  valid from its creation, the moment the booking is in the system, to the end of the day 30 days
  after checkout in the house's time zone, with no host extension. So a code is «Código válido»
  from the booking: purchases, souvenir redemptions, the offline purchase queue and the guest's
  missing-purchase report all work before the guest arrives. No new validation is `not_yet_valid`,
  and the result no longer shows «Vale desde el {date}: todavía sin descuento». Validations recorded
  before then keep `not_yet_valid` (the database check still allows it) and read back as «No es
  válido» with «No válido aún» and no date. This replaces the earlier wording of US2 scenario 3,
  FR-011 and the validation view's `firstDay`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A business access signs in and sees its welcome (Priority: P1)

Staff added «cajera@sodalachoza.cr» as Caja for Soda La Choza (spec 027). The cashier opens
Guidesk para comercios on her phone, enters her email, types the code she receives (or uses
Google), and lands on a first-time welcome: the business, its zone and status, the offer
(«10 % de descuento al huésped» and its condition, with no commission), how it works at the till in three
steps, the notice that every purchase must be registered, and how to put a shortcut on the home
screen. «Empezar a validar» opens Validar.

**Why this priority**: Nothing else in the panel works without a signed-in access tied to one
business.

**Independent Test**: Create an access in the admin portal, sign in with that email, and see the
welcome with the right business and offer; the access shows as active in the admin portal.

**Acceptance Scenarios**:

1. **Given** a pending access for an email, **When** that person signs in with an email code or
   Google, **Then** the access becomes active, the welcome shows once, and later sign-ins open
   Validar.
2. **Given** an email with no access and no host workspace, **When** it asks for a code on the
   provider sign-in, **Then** the page answers the same way as for any email (no account
   enumeration), and after sign-in shows «Tu correo no tiene acceso a un comercio» with how to ask
   Guidesk, never another business's data.
3. **Given** a person who is a host and also a business access, **When** they sign in, **Then** they
   can reach both the host portal and the provider panel, and each shows only its own data.
4. **Given** a person with accesses to two businesses, **When** they open the panel, **Then** the top
   bar offers a switch between the two, and every page shows only the chosen business.
5. **Given** a business taken out of the network, **When** one of its accesses opens the panel,
   **Then** it sees «Tu comercio está fuera de la red» and cannot validate, register or redeem; its
   past months stay readable to the Dueño.
6. **Given** staff remove an access, **When** that person next uses the panel, **Then** their
   session no longer reaches that business, and the purchases they registered still show who
   registered them.

---

### User Story 2 - The cashier validates a guest's code (Priority: P1)

A guest shows the QR on their code sheet. The cashier points the phone's own camera at it and taps
the link; the panel opens on the result: «Código válido», the code, «Vale hasta el 14 dic», «Casa
en La Fortuna» and the business's offer. The guest's name never appears. If the QR does not scan,
the cashier types the 8 symbols after the prefix (or the whole code) in Validar.

**Why this priority**: The validation is the gate for every purchase and redemption, and the only
read across tenants.

**Independent Test**: With a test stay's code, open `/v/{code}` signed in as an access and see the
valid result; type an expired code and see «No es válido · Venció el …».

**Acceptance Scenarios**:

1. **Given** a signed-in access and a valid code, **When** the camera link `/v/{code}` opens,
   **Then** the result shows valid, the valid-until date, where the house is (the zone, or the
   country outside zones) and the offer, with «Registrar la compra» and «Validar otro código».
2. **Given** the camera link opens in a browser that is not signed in, **When** the cashier signs
   in, **Then** the panel returns to the same result, and nothing about the code was shown before
   sign-in.
3. **Given** an expired code, a revoked code or an unknown code, **When** it is validated, **Then**
   the result says «No es válido» with the reason (expired with its date, or no detail for revoked
   and unknown) and offers no purchase. *(Amended 2026-12-27: a code before its stay is valid, so
   «not yet valid with its first day» is gone; a validation recorded before then reads back as «No
   válido aún» with no date.)*
4. **Given** a code from a house in another country than the business, **When** it is validated,
   **Then** the result says it is not valid at this business.
5. **Given** a souvenir shop, **When** a valid code is validated, **Then** the result also offers
   «Canjear puntos» with the guest's balance.
6. **Given** the network drops during validation, **When** the request fails, **Then** the panel
   says it needs a connection to validate and offers «Reintentar»; nothing is kept offline.
7. **Given** any attempt, **When** it is made, **Then** a validation record keeps the code (or the
   typed text when unknown), the business, the access, the time and the result.
8. **Given** an access that typed 5 unknown codes in 15 minutes, **When** it tries again, **Then** it
   is locked for 15 minutes with a message saying when it can try again, and staff get an audit
   warning.

---

### User Story 3 - The cashier registers the purchase (Priority: P1)

After a valid result, the cashier taps «Registrar la compra», types the total before the discount
(₡18 000), sees «Con tu 10 %, el huésped paga ₡16 200», takes a photo of the invoice and taps
«Registrar compra». The phone's location is taken at that moment. The panel confirms «Compra
registrada · LF-7K3Q · ₡18 000 · El huésped ganó 18 puntos». For 30 minutes the purchase can be
corrected or cancelled; after that, only through Guidesk.

**Why this priority**: The purchase is the revenue event: commission for Guidesk and the host,
points for the guest.

**Independent Test**: Validate a test code, register a purchase with a photo and a location, and
see it in Compras with today's totals; the guest's «Mis puntos» shows the points.

**Acceptance Scenarios**:

1. **Given** a valid validation, **When** the cashier enters a total, adds a photo and the location
   is available, **Then** one purchase is saved with the total, the photo, the location and its
   accuracy, the offer as it was, the access that registered it, and both times; the guest earns
   `floor(total / 1000)` points.
2. **Given** location permission is denied, unavailable or times out, **When** the cashier tries to
   register, **Then** «Registrar compra» stays blocked, a notice explains how to turn location on
   (iOS and Android) with «Reintentar», and the amount and photo stay filled in.
3. **Given** no photo, **When** the cashier registers, **Then** the purchase is saved without one,
   with its total and location. *(2026-12-21, spec 039 FR-030: until then the form asked for the
   photo and saved nothing.)*
4. **Given** a validation that already has a purchase, **When** a second registration arrives for
   it (another tap, another phone, a retry), **Then** no second purchase is created: a retry from
   the same send returns the saved purchase, and a different phone is told it was already
   registered.
5. **Given** a purchase registered 10 minutes ago, **When** the access that registered it (or the
   business's Dueño) corrects the total or replaces the photo, **Then** the purchase and the guest's
   points follow the new total; **When** they cancel it, **Then** the purchase and its points are
   removed and the validation shows again as validated without a purchase.
6. **Given** a purchase registered 31 minutes ago, **When** anyone at the business tries to correct
   it, **Then** the panel says only Guidesk can change it now and shows how to tell Guidesk.
7. **Given** a business with no current offer, **When** a code is valid, **Then** the result says the
   business has no current offer and registration is not offered.
8. **Given** the Compras tab, **When** it opens, **Then** it shows today's registered purchases
   (code, amount, time, with an invoice), the valid validations without a purchase with
   «Registrar ›», today's total sales (no commission), and any purchases waiting on this phone.

---

### User Story 4 - A purchase is kept on the phone when the signal drops (Priority: P2)

The code was validated online, but the signal drops at the till. «Registrar compra» keeps the
purchase on the phone: the amount, the downscaled photo, the device time and the location (the
phone's location works without data). The form says «Guardada en el teléfono · Se envía sola al
volver la conexión con el panel abierto». A banner on every tab says «1 compra por enviar» with
«Enviar ahora». When the signal returns, the panel sends it on its own.

**Why this priority**: Rural cash desks lose signal; without the queue, purchases are lost and the
guest loses points. It builds on US3.

**Independent Test**: Validate online, switch the browser offline, register, see the waiting
banner, switch back online and see the purchase move to «Registradas hoy».

**Acceptance Scenarios**:

1. **Given** a valid validation and no connection, **When** the cashier registers with a photo and a
   location, **Then** the purchase is kept on the phone, shown under «Por enviar», and not
   reported as registered.
2. **Given** waiting purchases, **When** the panel loads, the browser comes back online, or 30
   seconds pass with the panel open, **Then** they are sent one at a time, oldest first, and each
   sent purchase moves to «Registradas hoy», announced to screen readers.
3. **Given** a sent purchase whose answer was lost, **When** the panel sends it again, **Then** the
   server returns the same purchase and nothing is doubled.
4. **Given** the same validation was registered from another phone, **When** the queued purchase
   is sent, **Then** it is refused, its row says «Ya se registró desde otro teléfono», and
   «Descartar» removes it.
5. **Given** 20 waiting purchases or 10 MB on the phone, **When** the cashier tries to keep another,
   **Then** the panel says «Hay 20 compras por enviar: conéctate para enviarlas» and keeps no more.
6. **Given** waiting purchases, **When** the access signs out, **Then** the panel warns and offers to
   send them first.
7. **Given** a purchase made offline at 12:40 and received at 15:10, **When** it is stored, **Then**
   it keeps both times; the points and the 30-minute correction window start at reception, and the
   statement month follows the time it was made.

---

### User Story 5 - A souvenir shop redeems points (Priority: P2)

At Tienda Colibrí, after a valid result, the cashier taps «Canjear puntos». The guest has 120
points. The catalog agreed with Guidesk lists each souvenir with its photo and points; items the
balance cannot cover say «No alcanza». The cashier picks two souvenirs (80 points), sees «Quedan
40», confirms, and hands them over. The panel shows «Canje registrado» and that Guidesk credits
it on the business's statement, with no amount (founder decision, 2026-12-10).

**Why this priority**: Points need somewhere to be spent, but the network can launch with purchases
first.

**Independent Test**: Give a test code points through purchases, redeem at a test shop, and see the
balance drop and the redemption counted in the shop's statement.

**Acceptance Scenarios**:

1. **Given** a valid code with 120 points at a shop with active souvenirs, **When** the cashier picks
   items worth 80 points and confirms, **Then** one redemption is saved with the items, the points
   and the agreed cost, the guest's balance becomes 40, the done page shows no amount, and the
   cost is taken off the shop's month total in the Dueño's Estado.
2. **Given** a selection worth more than the balance, **When** the cashier tries to confirm, **Then**
   the confirm button stays disabled and nothing is saved.
3. **Given** two cashiers redeem the same code at the same moment, **When** both confirm, **Then** the
   balance never goes below zero; the second one is refused if the points no longer cover it.
4. **Given** a paused souvenir, **When** the catalog shows, **Then** it is not listed.
5. **Given** a business with no souvenirs, **When** a code is valid, **Then** no «Canjear puntos»
   option is shown and the redeem page refuses.
6. **Given** a redemption made by mistake, **When** the business wants to undo it, **Then** the panel
   says only Guidesk can reverse it and shows how to tell Guidesk.

---

### User Story 6 - The business reads its statement (Priority: P2)

The Dueño of Soda La Choza opens Estado: «Total a pagar del mes, hasta hoy ₡14 300 · Se cobra al
cerrar el mes», the number of purchases, sales with Guidesk, and each purchase with its amount
and invoice, with no commission on any line. The payment instructions say the month is paid
before the 10th of the next month by transfer or SINPE Móvil. «Meses anteriores» lists past
months with their count and total to pay. The Caja has no Estado (founder decision, 2026-12-10).

**Why this priority**: Businesses need to trust the figures before the first statement arrives
(spec 031).

**Independent Test**: Register purchases and a redemption, open Estado as Dueño and as Caja, and
check the Dueño's total is the month's commissions minus the credits, with no commission or rate
shown, and that a Caja has no Estado.

**Acceptance Scenarios**:

1. **Given** purchases this month, **When** the Dueño opens Estado, **Then** it shows the count, the
   sales total, each purchase's date, code, amount and invoice, and the month's total to pay, equal
   to the sum of each purchase's commission (the Guidesk and host commissions from its offer
   snapshot, each rounded half up to the colón) minus the souvenir credits; no rate, commission per
   purchase, credit or split shows anywhere.
2. **Given** a Caja access, **When** it looks for Estado, **Then** the panel has no Estado tab, the
   Estado and past-months addresses send it back to Validar, and the API refuses both.
3. **Given** a Dueño, **When** it opens «Meses anteriores», **Then** it sees each past month with its
   purchase count and total to pay, marked as computed figures until spec 031's statements exist.
4. **Given** a purchase line, **When** the Dueño taps «Factura ›», **Then** the invoice photo opens
   through a short-lived private link, only for purchases of their business.
5. **Given** a shop whose credits exceed its commission, **When** Estado shows the total, **Then** it
   says Guidesk pays the shop that amount.

---

### User Story 7 - Staff see accesses become active (Priority: P3)

In the admin portal (A2), staff see each access as «Pendiente» until its first sign-in and
«Activa» after it, with the date of the last sign-in. Removing an access keeps its history.

**Why this priority**: Support needs to know whether a business has started; it is a small change
to spec 027's screen.

**Independent Test**: Create an access, sign in with it, and see «Activa» in A2; remove it and see
its purchases still name it.

**Acceptance Scenarios**:

1. **Given** a pending access, **When** its person signs in, **Then** A2 shows it as active with the
   sign-in date, and the change is recorded.
2. **Given** an access that registered purchases, **When** staff remove it, **Then** it can no longer
   sign in to that business and the purchases keep the record of who registered them.

---

### Edge Cases

- A guest shows a code from a stay that was cancelled: the code is revoked and validates as not
  valid, with no detail.
- A code validated at 23:58 and registered at 00:05: the purchase belongs to the day and month of
  its device time.
- A valid validation older than 24 hours: it can no longer be registered; the cashier validates
  again (the Compras list stops offering it).
- The guest's code expires between the validation and the registration: the purchase is accepted,
  because validity is judged at the validation.
- A queued purchase whose validation is older than 24 hours when the purchase was made (by device
  time): refused, with «Valida el código de nuevo».
- The phone's clock is wrong: the server keeps both times; a device time before the validation or
  after the arrival is kept and flagged for staff review (A4), never silently fixed.
- A correction lowers a total after the guest already spent the points: the guest's balance drops
  only to zero, and the shortfall is recorded for staff.
- An access is locked while a purchase is half-filled: registration of an already valid validation
  still works; only new validations wait for the lock to end.
- The whole business is paused after 20 unknown codes in 24 hours: every access sees the pause and
  when it ends; a second pause within 7 days lasts until staff lift it.
- The cash-desk computer has no location services: it cannot register purchases; the panel says to
  use the phone.
- The phone is wiped with purchases still waiting: they are lost, but their validations stay in
  Compras as «Validado sin registrar» and can be registered again online.
- A photo larger than the limit after downscaling, or not an image: refused with a message, and the
  amount stays filled in.
- The offer changes while a purchase waits in the queue: the purchase keeps the offer that was
  current at its validation.
- Staff change an access's role from Dueño to Caja: past months disappear at the next page load.
- A person whose access was removed has purchases waiting on the phone: they are refused, and the
  panel says to ask the business's Dueño.

## Requirements *(mandatory)*

### Functional Requirements

**Panel and sign-in (P1, §4.1)**

- **FR-001**: The panel MUST be a browser page in the portal at `/{locale}/provider`, phone first,
  with a top bar showing the business name and its category · zone, and a bottom tab bar with
  Validar (the default), Compras and Estado (Estado for a Dueño only, founder decision 2026-12-10);
  from 1024 px the same places MUST appear in a left rail. Reservas MUST NOT appear until spec 030.
- **FR-002**: Business accesses MUST sign in with an email code or Google on the provider sign-in
  page («Guidesk para comercios»), with no passkey required and no recent-sign-in prompt for
  validating, registering, correcting or redeeming. The page MUST answer an unknown email exactly
  as a known one.
- **FR-003**: Only emails that staff added as accesses (spec 027) MUST reach a business. A signed-in
  person whose verified email matches no active or pending access MUST see «Tu correo no tiene
  acceso a un comercio», with how to contact Guidesk. An account created by a sign-in that started
  on the provider sign-in page MUST get no host workspace, with or without an access (added
  2026-12-10, tasks F3).
- **FR-004**: The first sign-in of a pending access MUST turn it active and record when. The welcome
  page (business, category · zone, status, the offer's guest discount and condition with no
  commission rate, three steps for
  the till, the registration notice, the home-screen shortcut, «Empezar a validar») MUST show on
  that first sign-in and stay reachable later.
- **FR-005**: A person with accesses to more than one business MUST be able to switch between them
  from the top bar; every page, request and record MUST be scoped to the chosen business.
- **FR-006**: The home-screen shortcut MUST open Validar in the browser (no installed app, no
  service-worker install prompt) so that camera links and the shortcut share one sign-in (Q13).
- **FR-007**: A business out of the network MUST NOT validate, register or redeem; its accesses MUST
  see «Tu comercio está fuera de la red». A warned business MUST keep working and show its warning.
- **FR-008**: A removed access MUST lose the panel for that business at its next request, while
  every validation, purchase and redemption it made MUST keep the record of who made it.

**Validation (P2)**

- **FR-009**: The guest's QR link `/v/{code}` MUST open the validation result for a signed-in access
  of the chosen business. Without a session it MUST lead to sign-in, reveal nothing about the code,
  and return to the result afterwards. A signed-in person with no access MUST see that the page is
  for network businesses, with nothing about the code.
- **FR-010**: Validar MUST accept a typed code: the whole code, or the symbols after the prefix (the
  business's zone prefix, or the country prefix outside zones, is then assumed), case-insensitive,
  ignoring spaces and dashes.
- **FR-011** (amended 2026-12-27): A result MUST be one of: valid, expired (with its last valid
  day), not valid at this business (house in another country), or not valid (revoked or unknown,
  with no detail). A code is valid from its creation, before the stay too, so no new validation is
  «not yet valid»; one recorded before 2026-12-27 stays readable as «No válido aún», without its
  first day. A failed request MUST say a connection is needed and offer
  «Reintentar»; validation MUST NOT work offline.
- **FR-012**: A valid result MUST show the code, the valid-until date, where the house is (the zone
  name, or the country), the business's current offer, «Registrar la compra», «Validar otro
  código», and for a souvenir shop «Canjear puntos» with the guest's balance. It MUST NOT show the
  guest's name, the house, the stay dates beyond validity, the guide link or any contact data.
- **FR-013**: Every validation attempt MUST be recorded with the code it matched (or the typed text,
  capped, when unknown), the business, the access, the time and the result.
- **FR-014**: Validation MUST be limited per access and per business (starting values from SEC-22):
  30 validations per access per 10 minutes; 5 unknown codes in 15 minutes lock that access for 15
  minutes; 20 unknown codes in 24 hours pause the whole business for 24 hours; a second pause within
  7 days lasts until staff lift it. A locked or paused access MUST see when it can try again. Every
  lock and pause MUST create an audit warning for staff.

**Purchase (P3)**

- **FR-015**: A purchase MUST follow a valid validation of the same business made within the last 24
  hours (device time for a queued purchase), and each validation MUST have at most one purchase.
- **FR-016**: A purchase MUST have the total before the discount in whole colones (from ₡1 to
  ₡5 000 000), an optional invoice photo, and the phone's location with its accuracy taken at
  registration. Without a location, registration MUST be blocked (C18); the notice MUST explain how
  to turn location on in iOS and Android, offer «Reintentar», and keep the amount and photo.
  *(2026-12-21, spec 039 FR-030: the photo is optional; the location stays required.)*
- **FR-017**: The form MUST show what the guest pays after the business's discount, and that the guest
  earns 1 point per ₡1 000.
- **FR-018**: A purchase MUST keep a copy of the offer that was current at its validation (guest
  discount, Guidesk commission and host commission), the access that registered it, the time it was
  made on the device and the time it arrived.
- **FR-019**: A saved purchase MUST credit the code's points ledger with `floor(total / 1000)` points
  in the same step; a purchase under ₡1 000 earns no points and is still saved.
- **FR-020**: The access that registered a purchase, or the business's Dueño, MUST be able to correct
  its total, replace its photo, or cancel it within 30 minutes of its arrival. A correction MUST
  adjust the guest's points to the new total; a cancellation MUST remove its points; neither MUST
  take the balance below zero, and any shortfall MUST be recorded for staff. After 30 minutes the
  panel MUST say only Guidesk can change it.
- **FR-021**: A business without a current offer MUST NOT register purchases; the valid result MUST
  say so.
- **FR-022**: The Compras tab MUST show, for the business's local day: registered purchases (code,
  amount, time, invoice mark, who can still correct and until when), valid validations without a
  purchase that can still be registered, the day's sales total (no commission), and purchases
  waiting on this phone.
- **FR-023**: The invoice photo MUST be taken through the phone's own camera or gallery picker, with
  no camera permission requested by the page, downscaled on the phone to a long edge of 1 600 px and
  at most 500 KB, and accepted only as JPEG or WebP up to 1 MB.

**Offline queue (Q11, §4.1)**

- **FR-024**: When a registration cannot reach the server after a valid validation, the panel MUST
  keep the purchase on the phone (validation, code, amount, downscaled photo, device time,
  location), keyed by its validation so one validation holds at most one waiting purchase, and say
  «Guardada en el teléfono · Se envía sola al volver la conexión con el panel abierto». A session
  that ended (the server answers 401) MUST also keep it, saying «Tu sesión se cerró. Entra de nuevo
  y se envía sola.» with «Entrar de nuevo»; any other answer, a server error included, MUST be
  shown and keep nothing (tasks F6, F8).
- **FR-025**: The panel MUST send waiting purchases on page load, when the browser comes back online,
  and every 30 seconds while any wait, one at a time, oldest first, and MUST offer «Enviar ahora».
- **FR-026**: The queue MUST hold at most 20 purchases or 10 MB per phone and refuse more with «Hay
  20 compras por enviar: conéctate para enviarlas».
- **FR-027**: Sending the same validation again MUST return the stored purchase without a second one.
  A validation already registered from another phone MUST refuse the queued purchase, and the row
  MUST offer «Descartar».
- **FR-028**: A banner on every tab MUST show how many purchases wait, with «Enviar ahora»; signing out
  with waiting purchases MUST warn and offer to send them first.
- **FR-029**: Points and the correction window MUST start at arrival; the purchase's day and month
  MUST follow its device time.

**Redemption (P4)**

- **FR-030**: A redemption point, a business in the Souvenirs category with at least one active
  souvenir, MUST be able to redeem points after a valid validation, choosing one or more of its
  active souvenirs (one of each per redemption) from the catalog with photo, name and points;
  items the balance cannot cover MUST show «No alcanza». Any other business MUST NOT show or reach
  redemption, even with an active souvenir. Staff decide which and how many businesses are
  redemption points by giving them souvenirs: one for now, more as zones and countries grow, with
  no rule of one per zone or country (founder decision, 2026-12-10; spec 027 Clarifications).
- **FR-031**: A redemption MUST debit the code's points ledger by the items' points and record the
  items, the points and the agreed cost of each item at that moment, the access and the time. The
  balance MUST never go below zero, also when two redemptions or a redemption and a correction
  happen at once. The cost is stored, not shown: the done page says Guidesk credits it on the
  business's statement, with no amount (founder decision, 2026-12-10).
- **FR-032**: Redemption MUST need a connection, and a redemption MUST NOT be undone by the business;
  the done page MUST say how to tell Guidesk about a mistake.

**Statement (P5)**

- **FR-033**: Estado MUST be for the Dueño only and show the current month (in the business's time
  zone: Costa Rica time for a business in Costa Rica) for the chosen business: purchase count,
  sales total, each purchase (date, code, amount, «Factura ›»), and the month's total to pay, the
  sum of each purchase's commission from its offer snapshot rounded half up to the colón (Guidesk
  commission and host commission, each rounded on its own) minus the souvenir credits. It MUST NOT
  show a commission rate, a commission per purchase, the credits as their own figure, or the split
  between Guidesk and the host (founder decision, 2026-12-10). A Caja MUST NOT reach Estado: no
  tab, the address sends it back to Validar, and the API refuses it. No provider API answer MUST
  carry a commission, a credit, a cost or a commission rate, for either role.
- **FR-034**: Estado MUST show the payment instructions: the month is paid before the 10th of the next
  month by bank transfer or SINPE Móvil, and Guidesk sends the account details with the month's
  statement (spec 031); a negative total MUST say Guidesk pays the shop.
- **FR-035**: «Meses anteriores» MUST be for the Dueño only (Q7): each past month with its purchase
  count and total to pay, labelled as computed until spec 031 issues statements. A Caja MUST NOT
  reach it.
- **FR-036**: «Factura ›» MUST open the invoice photo through a private link that expires within
  minutes, only for a purchase of the chosen business.
- **FR-037**: «¿Una compra mal registrada? Avísale a Guidesk» (in Estado, and on a purchase in
  Compras once its correction window is closed) MUST open an email to Guidesk's contact
  address from the business's own mail app with the purchase's code and date filled in; Guidesk
  stores nothing from it. Without a configured contact address the panel MUST say to write to the
  business's Guidesk contact.

**Guest and staff sides**

- **FR-038**: The guest's «Mis puntos» (spec 028) MUST list each purchase (business, date, amount,
  points) and each redemption (shop, date, items, points), and its balance MUST equal the ledger
  sum.
- **FR-039**: Spec 027's access list in A2 MUST show «Pendiente» or «Activa» with the last sign-in
  date, and removing an access MUST keep the access record (marked removed) instead of deleting it.
- **FR-040**: Staff MUST be able to read validations, purchases (with their photos through private
  links), redemptions and audit warnings for support; the screens come in spec 033. Staff writes to
  purchases or redemptions are out of scope here.

**Privacy, security and quality**

- **FR-041**: A business MUST NOT see the guest's name, the house, the guide or stay link, or any
  guest contact data; the validation result is its only view of a code.
- **FR-042**: Location access MUST be allowed only on the purchase registration page (a correction
  keeps the location taken at registration); every other portal page MUST keep location turned off.
- **FR-043**: Panel responses with purchase, statement or photo data MUST NOT be cached by the browser
  or shared caches, and logs MUST NOT contain the invoice photo, the precise location or the typed
  code of an unknown attempt beyond what the validation record keeps.
- **FR-044**: Every panel string MUST exist in Spanish and English, and every panel page MUST meet
  WCAG 2.2 AA at 375 px and 1280 px, including the focus order after validating and registering
  and status announcements for queue changes.
- **FR-045**: The panel MUST follow the guide's iOS look with terracota as the only action color (C1),
  status tints by meaning (C2, C3), one code field (C9), plain numbered steps (C12) and stacked rows
  that become tables from 1024 px (C20).

### Key Entities

- **Business access** (from 027): an email with a role (Dueño or Caja) at one business; now pending,
  active (with the first and last sign-in) or removed.
- **Code validation**: one attempt by an access at a business: the code matched (or the capped typed
  text), the result, the time. A valid one can lead to one purchase or redemption within 24 hours.
- **Purchase**: one per validation; total before the discount in colones, invoice photo if any, location
  and accuracy, offer snapshot (three rates), registered by, device time, arrival time, corrected
  or cancelled time, status.
- **Points entry** (from 028): the code's ledger, now credited by purchases, adjusted by
  corrections and cancellations, and debited by redemptions.
- **Redemption**: a code, a shop, its items (souvenir, points and agreed cost at that moment), the
  total points and cost, the access, the time.
- **Audit warning**: a rule (access lock, business pause, points shortfall, a queued purchase's odd
  device time), the business and code involved, the time and its status, reviewed by staff in A4
  (spec 033).
- **Invoice photo**: a private image tied to one purchase, readable only by that business and by
  staff.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: From tapping the camera link to seeing the result takes under 2 seconds on a typical 4G
  phone connection for 95 % of validations.
- **SC-002**: A cashier can register a purchase (amount, photo, confirm) in under 45 seconds after a
  valid result, on the first try, in usability checks with three people who have not seen the
  panel.
- **SC-003**: No purchase can be saved without a valid validation and a location (a photo is
  optional since spec 039), and no
  validation ever has two purchases, proven by tests that retry, race and replay.
- **SC-004**: For every role (Dueño, Caja, an access of another business, a host, a guest, staff) the
  tests prove each page and action allows or refuses exactly as the role matrix says, with zero
  reads or writes across businesses.
- **SC-005**: A purchase kept offline reaches the server within 30 seconds of the connection coming
  back while the panel is open, in tests with the network switched off and on.
- **SC-006**: The statement's total equals the sum of each purchase's stored commission minus the
  credits for every month and business in the tests, including halves that round up.
- **SC-007**: A points balance never goes below zero under concurrent redemptions and corrections in
  the tests.
- **SC-008**: Every panel page passes automated accessibility checks at 375 px and 1280 px and stays
  within the portal's per-route size budget.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **S**: Someone signs in with an email that is not an access, or a removed access keeps using an open
  session.
- **S**: Someone guesses codes through the panel to find live ones.
- **T**: A business registers a purchase without a guest, inflates or deflates a total, or corrects
  it after the window to lower its commission.
- **T**: A replayed or duplicated send creates two purchases or two point credits.
- **T**: Two redemptions at once take a balance below zero.
- **R**: A business denies having registered or corrected a purchase.
- **I**: A business learns the guest's name, house or link; one business reads another's purchases,
  photos or statement; a Caja reads past months.
- **I**: Invoice photos or locations leak through public links, caches, logs or image metadata.
- **D**: A flood of validations or uploads from one access or business.
- **E**: A host, guest or another business's access calls panel endpoints; a Caja calls Dueño-only
  endpoints.

### Controls Applied

- **SEC-05**: Business accesses use the portal's passwordless sign-in, only for emails staff added;
  sessions follow the portal's rules, and a removed access loses the business at its next request.
- **SEC-04**: No caching for panel responses with purchase, statement or photo data.
- **SEC-10, SEC-25**: Invoice photos through upload links bound to one validation, short expiry,
  JPEG or WebP, 1 MB server limit, content check, re-encoding with metadata stripped, scanning, a
  private bucket, short-lived signed reads by the business and staff only; never public, in emails
  or to the model.
- **SEC-11**: Location allowed only on the purchase pages; no camera permission (the photo uses the
  phone's own picker).
- **SEC-14, SEC-28**: Row-level security on every new table by business for accesses and by
  workspace for the guest's points; staff through their own policies; the validation as the only
  read across tenants, through one narrow query; tests per role and tenant; random identifiers.
- **SEC-16, SEC-27**: Sign-ins and access state changes recorded; staff changes to accesses in the
  admin audit log.
- **SEC-20**: The business never sees guest data; locations and photos have retention periods in the
  security document.
- **SEC-22**: Validation limits, locks, pauses and audit warnings; every attempt recorded; `/v/{code}`
  reveals nothing without a session.
- **SEC-23**: A purchase needs a recent valid validation, a photo and a location; the offer snapshot,
  the registering access and both times are kept; the 30-minute correction window.
- **SEC-24**: One purchase per validation; the validation as the idempotency key; another phone's
  registration refuses the queue; the device and arrival times kept.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: Given an access of business A, when it requests business B's purchases, statement,
  photos, validations or redemptions, or registers against B's validation, then it is refused and
  nothing of B is returned.
- **AC-SEC-002**: Given a Caja access, when it requests Estado for any month or the past months,
  then it is refused; and no provider answer to a Dueño or a Caja carries a commission, a credit, a
  cost or a commission rate (founder decision, 2026-12-10).
- **AC-SEC-003**: Given a host, a guest session or staff without an access, when it calls a panel
  write, then it is refused.
- **AC-SEC-004**: Given an access that sends 5 unknown codes in 15 minutes, when it sends a sixth,
  then it is locked for 15 minutes and an audit warning exists; given 20 unknown codes at one
  business in 24 hours, then the business is paused.
- **AC-SEC-005**: Given a purchase send repeated 5 times at once for one validation, when they
  arrive, then exactly one purchase and one points credit exist.
- **AC-SEC-006**: Given a purchase without a photo, without a location, for an invalid or expired
  validation, for a validation older than 24 hours, or for another business's validation, when it is
  sent, then it is refused.
- **AC-SEC-007**: Given a purchase older than 30 minutes, when its access or the Dueño corrects or
  cancels it, then it is refused.
- **AC-SEC-008**: Given two redemptions sent at once whose sum exceeds the balance, when they
  arrive, then at most the ones the balance covers succeed and the balance is never negative.
- **AC-SEC-009**: Given an upload that is not JPEG or WebP, is larger than 1 MB, or is bound to
  another validation, when it is sent, then it is refused; a stored photo has no metadata.
- **AC-SEC-010**: Given `/v/{code}` without a session or for a person with no access, when it
  opens, then the page shows nothing about the code and no validation result.
- **AC-SEC-011**: Given any panel response, when it is inspected, then it contains no guest name,
  house name, stay link or guest contact data.
- **AC-SEC-012**: Given a removed access with a live session, when it next calls the panel, then it
  is refused for that business.

### Official Channels and Optional Guide

- Not affected: the panel adds no platform integration, and a guest's access to the property never
  depends on Benefits, a purchase or a registration.

## Assumptions

- The portal's existing passwordless sign-in (email code and Google) serves business accesses;
  passkeys stay optional for them (founder decision, 2026-12-09).
- A business has one current offer at a time (spec 027 versions offers by start time); the
  purchase takes the version current at its validation.
- A valid validation can be registered or redeemed within 24 hours; a later purchase needs a new
  validation.
- A code is valid at any active business in the same country as its house, in or out of a zone
  (spec 028 shows guests businesses country-wide).
- Statements as documents, their closing, electronic invoices, payment status, host earnings and
  payouts are spec 031; until then Estado shows computed figures, and a late purchase simply counts
  in the month it was made.
- The A4 audit screens, staff corrections of purchases and staff reversals of redemptions are spec
  033; this spec stores the records and warnings they need.
- Guidesk's bank account and SINPE Móvil number reach the business with spec 031's statements;
  Estado shows only how and when the month is paid. «Avísale a Guidesk» uses the contact address
  the deployment already has for plan questions.
- The guest's points are spent only at souvenir shops, and points last as long as the code is
  valid.
- Bookings (P6, spec 030) and the WhatsApp booking link `/r/{token}` are out of scope.
- No paid model calls: nothing in this spec reaches the model or changes eval inputs.
