# Feature Specification: Portal QA round: no demo mode, a seed for test stages, an optional receipt photo, «Usuarios», the approved portal screens and three security fixes (039)

**Feature Branch**: `039-portal-qa-round`

**Created**: 2026-12-21

**Status**: Draft

**Input**: The founder's QA round of 2026-12-21 (17 changes), through the coordinator's brief
`batch-3-brief.md`, the designs D1 to D5 with the auditor's review, the 25 approved portal mockups
and the auditor's findings on PR #150. This spec is PR B, the portal's half; PR A is spec 040.

## Overview

| Part | Source | What changes | Older requirements it changes |
|---|---|---|---|
| A | items 3, 4 | No demo mode anywhere; one network of businesses for every house | 014 US3; 027 FR-035; 031b (all); 035 FR-012; 036b GH-1 |
| B | item 4, R4 | A seed command fills a test stage, creating its host and business accounts when missing | 014 research R9 to R17; 031b research R1, R5, R9 |
| C | item 13 | The receipt photo is optional, online and in the offline queue | 029 FR-016 to FR-020; 033 US3; 033b FR-006; SEC-23; ADR-0013 |
| D | follow-up of 038 | Four number cards wrap two and two, never three and one | 038 FR-030 |
| E | design D1 | «Usuarios»: one master administrator adds and removes the others | 027 FR-001, FR-003; SEC-27 |
| F | PR #150 review | Per-address limits count an IPv6 client by its /64; guide media by id needs a stay session; the admin log keeps ids for business accesses | SEC-01, SEC-27, SEC-31 |
| G | mockups 01 to 25 | The admin, the business panel, the host's Extras and Plan as drawn; reply packs on Plan | 027, 029, 030, 031, 033, 034a, 034b, 035, 038 (per screen below) |
| H | design D5 | A public example stay that the public home links to | 023 (the example guide link) |

The reset that empties a stage before the seed moved to spec 040 Part C (PR A), so the stage can
be emptied before this PR merges (R1).

## Clarifications

### Session 2026-12-21

Decided by the founder, through the coordinator's brief:

- Staging data is all test data, so the product needs no demo mode. The seed replaces it.
- The seed takes one email per role, so the host's account is not also a member of every business.
- The receipt photo is optional; the location stays required; staff see which purchases have none.
- «Sin foto» is a label, not an alert: a purchase without a photo is listed in «Por revisar» like any
  other unreviewed purchase, with its label, and Resumen doesn't count them.
- Only the master administrator creates and removes Guidesk administrators, from a new admin page
  «Usuarios»; the other administrators see it without buttons.
- Reply packs: 100 replies for USD 10 (provisional). On staging the purchase is simulated; for real
  customers the buy button stays off until billing starts, and administrators keep giving replies.
  «Recargas» and «Cómo se calcula» leave Plan.
- Phones keep the real bottom bar in every drawing. Data we don't store is left out of the screens
  and listed (Part G, «Left out»).

### Session 2026-12-21, night (coordinator and auditor)

- **R1, order on staging**: PR A merges and deploys; the coordinator runs spec 040's reset just
  before PR B merges; PR B lands on an empty stage, so its demo removal has nothing to delete; then
  the coordinator runs the seed.
- **R4, the seed's accounts**: the seed creates the host and business accounts if they're missing,
  on non-production only, takes both emails as parameters, never prints them, and refuses existing
  accounts that are busy. It gives neither one staff access. Staff's part of the seed is the master
  administrator's.
- **Bookings**: every seeded business has WhatsApp bookings off, with no number; the Guidesk team
  turns them on from the business's form in admin, with the business's own number.
- **D1 «Usuarios», as the auditor approved it**: a single-use passkey confirmation per change; a
  removal ends every session; the invitation email is sent, with no token and no link but the admin
  portal's address; invitations expire after 7 days; «Último ingreso» is left out (not stored).
- **D2, the public example guide**: the seed creates a long example stay and the public home links
  to its personal link. That link is public, so the build closes, and lists here: AI replies under
  a low cap, no messages to a business or the host, no real requests, and a device limit the
  public can't use up (Part H; design D5 waits on the auditor).
- **PR #150 findings in this PR**: per-address limits by /64 for IPv6, guide media by id behind a
  stay session, and ids rather than emails in the admin log for business accesses.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - One network, no demo (Priority: P1)

The founder opens a guest guide and sees exactly the businesses that «Comercios» lists in admin.
Nothing in admin, the host portal, the business panel or the guide mentions a demo: no «Incluir
demo», no «Cuenta de demostración», no «Crear demo», no «Demo» label, no «Demostración» status.

**Why this priority**: The guide showed businesses the founder couldn't find in admin, because a
demo house saw only demo businesses and admin hid them by default.

**Independent Test**: Make two businesses in one zone with admin, open the guide of a house in that
zone, and see both; search every screen and message file for the demo words.

**Acceptance Scenarios**:

1. **Given** a house and two businesses in its zone, **When** a guest opens «Beneficios», **Then**
   both businesses show, and admin's «Comercios» lists both with no filter to tick.
2. **Given** staff on «Cuentas», «Comercios», «Auditoría», «Cobros», «Pagos» or «Resumen», **When**
   the page opens, **Then** there is no «Incluir demo» choice and every row counts.
3. **Given** staff on an account's tools, **When** they look for «Crear demo» or «Cuenta de
   demostración», **Then** there is none, and `POST v1/admin/accounts/demo` answers 404.
4. **Given** a business that takes bookings, **When** a guest opens it, **Then** «Reservar por
   WhatsApp» works or is absent; it is never shown disabled with a «Demo» note.
5. **Given** a code from any house, **When** a business in the code's zone or country validates it,
   **Then** the answer depends on the code's dates and the business's rules only.
6. **Given** the worker's runs, **When** statements close, reminders go out, bookings expire or
   accounts are billed, **Then** every row is treated alike.
7. **Given** stored history from before (an audit row «account.demo_created», a security event
   «workspace.demo_seeded»), **When** a log shows it, **Then** it reads with a label and the page
   doesn't fail.

---

### User Story 2 - Fill a test stage with one command (Priority: P1)

After spec 040's reset, the coordinator runs the seed on a test stage with two emails, a host's and
a business's. Either account is created if it doesn't exist. Each account then sees a lived-in
product: houses with every kind of block, stays from several platforms, extras and requests,
questions, businesses, souvenirs, purchases, statements, payouts and plans. Staff's part (the
network, plan changes, reviews, statements and the paid payout) is the master administrator's.

**Why this priority**: The founder replaces the demo with data that behaves like real data, and
wants every screen full before showing the product.

**Independent Test**: Run the seed on an empty local database with a master administrator, one new
host email and one existing business account, and check each screen's data through the API.

**Acceptance Scenarios**:

1. **Given** an empty stage with a master administrator, **When** the seed runs with a host and a
   business email, **Then** the host owns one workspace with three houses; the business account
   owns one business and only that one; staff actions carry the master; no one else is a member of
   anything.
2. **Given** a host or business email with no account, **When** the seed runs, **Then** the account
   is created verified, with no password, no workspace of its own and no staff role, and the
   output says which role it created, never the email.
3. **Given** the seeded houses, **When** the host opens their guides, **Then** they find blocks with
   text, numbered steps, photos, a video and a PDF, in Spanish and English, and each house's score
   is what the product computes, below 100 for the house left unfinished.
4. **Given** the seeded houses, **When** the host opens «Calendario» and «Extras», **Then** past,
   current and coming stays from Airbnb, Booking.com, Vrbo and direct bookings show, with extras
   requests in every state.
5. **Given** the seeded network, **When** the business account opens its panel and staff open
   admin, **Then** there are offers, souvenirs, validations, purchases (some without a photo),
   redemptions, bookings, statements in each state, payouts and the houses' plans; every business
   has bookings off.
6. **Given** the production stage, or a deployed stage that doesn't name itself, **When** the seed
   starts, **Then** it stops before touching anything.
7. **Given** no master administrator; an existing account that is unverified or being deleted; a
   host or business email that is the master's; the same email for both; a host account that
   already belongs to a workspace; or a business email that already has access to a business,
   **When** the seed starts, **Then** it stops, says which role, and changes nothing.

---

### User Story 3 - Register a purchase without a receipt photo (Priority: P2)

A cashier validates a code and registers the purchase with its total and the phone's location,
without a photo when there is no invoice to photograph. Offline, the queue keeps the purchase and
sends it later, with or without a photo. Staff see which purchases have no photo.

**Why this priority**: Some businesses give no invoice for small purchases; the photo step stopped
the sale.

**Independent Test**: Register one purchase with a photo and one without, online and from the
offline queue, then open both in staff's invoice review.

**Acceptance Scenarios**:

1. **Given** a valid validation, **When** the cashier registers the total without a photo, **Then**
   the purchase is saved and the points and commissions follow as before.
2. **Given** no location, **When** the cashier registers, **Then** it is refused as before.
3. **Given** a purchase without a photo, **When** the cashier corrects it within 30 minutes,
   **Then** they may add a photo.
4. **Given** no connection, **When** the cashier registers without a photo, **Then** the queue keeps
   it and sends it once online, like one with a photo.
5. **Given** staff's invoice review and purchases list, **When** a purchase has no photo, **Then**
   it shows «Sin foto», apart from a photo that was rejected or purged («La foto no está
   disponible»), it stays in «Por revisar», and the review still works.
6. **Given** the business's statement, **When** a purchase has no photo, **Then** its line has no
   invoice mark.

---

### User Story 4 - Four number cards wrap two and two (Priority: P3)

On Inicio and Analítica the four number cards sit in one row when they fit, and two and two when
they don't, at any width.

**Why this priority**: At 1024 px they broke three and one, leaving a hole (coordinator, 2026-12-16).

**Independent Test**: Open both screens at 1024, 1180 and 1440 px and compare the cards' rows.

**Acceptance Scenarios**:

1. **Given** a computer screen too narrow for four cards, **When** Inicio or Analítica opens,
   **Then** the cards show two and two.
2. **Given** a screen wide enough, **When** they open, **Then** the four cards share one row.
3. **Given** a phone, **When** they open, **Then** the cards show two per row, as before.

---

### User Story 5 - The master administrator adds and removes administrators (Priority: P1)

The founder's account is the master administrator, set from the terminal. On «Usuarios» they see
every administrator and pending invitation, who added each one and when. They invite an email; its
owner gets an email, signs in with it at the admin's address, lands back on the admin and adds a
passkey. The master removes an administrator, which ends that person's sessions at once. Every
other administrator sees the same page without buttons and reads who the master is.

**Why this priority**: Today any staff grant needs the terminal; the founder wants to manage the
team from the admin, with one person able to do it.

**Independent Test**: With a master and a second administrator, invite an email, accept it by
signing in, remove the invitation of another, and remove the second administrator; check the
refusals at the API.

**Acceptance Scenarios**:

1. **Given** the master with a passkey confirmation of the last 10 minutes not yet used, **When**
   they invite an email, **Then** the invitation is pending, an email goes to that address only, and
   the security log and admin log record it with ids and status, never the email.
2. **Given** a confirmation already used by a change, **When** the master makes another, **Then**
   the passkey is asked again, with a line saying what it's for; two changes sent together after one
   confirmation: one succeeds and the other is asked again.
3. **Given** a pending invitation of the last 7 days, **When** an account with that verified email
   makes its first admin request, **Then** it becomes an administrator, with the master as the one
   who added it, and the admin asks it for a passkey; its sign-up made no host workspace.
4. **Given** an invitation older than 7 days, removed, or an account whose email is not verified,
   **When** that account opens the admin, **Then** it gets not found; the master sees the expired
   invitation as «Venció» and can invite the email again.
5. **Given** the master removes an administrator, **When** that person's next admin request
   arrives, **Then** it is refused and every session of theirs is gone.
6. **Given** any administrator who is not the master, **When** they open «Usuarios», **Then** they
   see the list and «Solo {name} puede agregar o quitar administradores.», with no buttons, and the
   API answers 403 `master_required` to their writes.
7. **Given** anyone, **When** they try to remove the master, **Then** it is refused (409); the
   terminal's `staff:revoke` refuses the master too.

---

### User Story 6 - The approved screens (Priority: P2)

Staff, a business and a host find the screens the founder approved in the mockups: the admin's
Resumen, Comercios and a business's page, Souvenirs, Compras, Cobros, Pagos, Cuentas and Usuarios,
with the menu in groups (01 to 12); the business panel's Validar, Compras, Reservas and Estado
(13 to 16); the host's Extras with Pedidos, Lo que ofreces and Historial (17 to 22); and Plan, with
reply packs (23 to 25). Phones keep the real bottom bar.

**Why this priority**: The founder approved the drawings on 2026-12-21 for the partners' demo.

**Independent Test**: Seed a local stage, open each screen at 375 and 1280 px, compare with its
mockup, and run axe on each.

**Acceptance Scenarios**: one per group, in Part G of the requirements.

---

### User Story 7 - A public example guide (Priority: P3)

Anyone on the public home taps «Ver una guía de ejemplo» and opens a seeded stay's guide as its
guest would, without the public being able to use up its devices, spend the account's AI replies,
or reach the host or a business.

**Why this priority**: The home's example link needs a guide that is always open; the founder's
decision D2 makes it a real stay's link.

**Independent Test**: Seed a local stage, open the example stay's link from many devices, chat past
the caps, and try an extras request, a booking and a missing-purchase report.

**Acceptance Scenarios**: in Part H of the requirements (waits on the auditor's review of D5).

---

### Edge Cases

- A guide open during the deploy asks for a booking at a business that took demo bookings: the API
  answers as for any business with bookings off.
- A staff page open during the deploy sends `includeDemo`: a list that accepts only known
  parameters refuses it; reloading the page fixes it. Staff only, for the minutes of a deploy.
- An old offline purchase queued with a photo before the deploy: it is sent as before.
- The seed runs while the worker is busy: the photos it queues are processed when committed.
- The seed fails after uploading photos: the database is unchanged, the accounts it would have
  created included; the uploaded files stay in the bucket with no row pointing to them.
- The master invites an email that already has an account with a host workspace: on acceptance it
  becomes an administrator and keeps its workspace.
- The master is moved to another account with `staff:master`: the previous master stays an
  administrator and loses the buttons at its next page load.
- An invited person opens the admin's address while signed out: it answers 404 like any unknown
  page. The email's link is the sign-in page with `?to=admin`, which comes back to the admin.
- An IPv6 client that rotates its address within its /64 still counts as one address for the
  per-address limits.

## Requirements *(mandatory)*

### Functional Requirements

#### A. No demo mode, one network

- **FR-001**: No screen, message, email or API response MUST offer or show a demo: the «Incluir
  demo» choices, «Cuenta de demostración», «Crear demo», the «Demo» labels, the «Demostración»
  account status and the guide's disabled «Reservar por WhatsApp» with its «Demo» note are removed.
- **FR-002**: `POST v1/admin/accounts/demo` MUST be removed, and so must `demoAllowed` in the staff
  frame, and the lists' `includeDemo` parameter.
- **FR-003**: Every business, zone, code, validation, purchase, booking, statement, earning, payout
  and account MUST be of one kind. A house's zone, a business's zone and a code's validity no
  longer depend on a mark, so a guide shows the businesses admin lists for that house's place.
- **FR-004**: The worker MUST treat every row alike: statement closing, reminders, booking expiry,
  card billing, billing notices and the pilot report no longer skip any row.
- **FR-005**: Stored history that names the demo (the admin action `account.demo_created`, the
  security event `workspace.demo_seeded`) MUST stay readable with a label; nothing writes it again.
- **FR-006**: The demo's database marks MUST go: the columns, their triggers and functions, and the
  check that kept a demo business without a WhatsApp number. A business with bookings on and no
  number gets bookings off, so the check that needs a number holds for every row.

#### B. The seed

- **FR-010**: A seed command MUST fill a stage with synthetic data for a host email and a business
  email. An email with no account gets one, verified, with no password, no workspace of its own and
  no staff role (R4). An existing account must be verified and not being deleted.
- **FR-011**: The seed MUST refuse production, and a deployed stage that doesn't name itself, before
  any change (the rule of feature 014 AC-SEC-001).
- **FR-012**: The seed MUST refuse a host account that already belongs to a workspace, a business
  email that already has access to a business, the same email for both, and the master's email for
  either, so test data never mixes with other data.
- **FR-013**: The host's workspace MUST hold three houses with guides in Spanish and English, whose
  blocks include text, numbered steps, photos, a video and a PDF; locked fields (door and Wi-Fi);
  a shared block; published versions and unpublished changes; a cover photo per house.
- **FR-014**: The seed MUST make past, current and coming stays from Airbnb, Booking.com, Vrbo and
  direct bookings, with stay links and Benefits codes; extras with requests in every state;
  answered, unanswered and pinned questions; guide opens; and the houses' plans (Free, Pro,
  Business) with plan history.
- **FR-015**: The seed MUST make one zone with businesses of several categories, their offers,
  photos, hours and souvenirs; validations, purchases (some without a photo), redemptions,
  bookings, missing-purchase reports, audit warnings and reviews; statements in each state; host
  earnings, payout details and a paid payout.
- **FR-016**: The business email MUST get owner access to one business only; the host email owns
  the workspace; staff-made rows carry the master administrator, and a stage with no master is
  refused. Every other account and access the seed makes has an address on the email service's
  simulator, which delivers nothing (review round 2, item 15: each business but one has an accepted
  Dueño, with no password, passkey or session); so only the two accounts and staff get real mail.
- **FR-017**: Each house's stored score MUST be the product's own computation, so the unfinished
  house shows below 100.
- **FR-018**: The seed MUST run in one transaction, the accounts it creates included: a failure
  leaves the database as it was. It never calls the AI model or a notification channel, and it
  never prints an email, a code, a stay link or a secret.
- **FR-019**: Every seeded business MUST start with WhatsApp bookings off and no number.
- **FR-020**: The seed MUST run locally against the repo's database and on AWS through
  `scripts/aws-task.sh <stage> seed --host … --business …`, which refuses production.
- **FR-021**: Emptying a stage before the seed is spec 040 Part C's reset.

#### C. Optional receipt photo

- **FR-030**: A business MUST be able to register a purchase without a receipt photo, online and
  from the offline queue. The photo step reads as optional. The location stays required (C18).
- **FR-031**: A purchase without a photo MUST be correctable within 30 minutes like any other, and
  the correction may add a photo.
- **FR-032**: Staff's invoice review and purchases list MUST show «Sin foto» for a purchase that
  has none, apart from «La foto no está disponible» for a rejected or purged photo; the purchase
  stays in every list, «Por revisar» included, and its review works. «Sin foto» is not an alert, and
  Resumen doesn't count it.
- **FR-033**: SEC-23, spec 029, spec 033, spec 033b, ADR-0013 and the risk register MUST say the
  photo is optional and what that costs; the risk row in `docs/product/business-model.md` is the
  coordinator's to change.

#### D. Number cards

- **FR-040**: A row of four number cards MUST show four in a row when each card gets at least 12rem,
  and two and two otherwise; never three and one.

#### E. «Usuarios» and the master administrator

- **FR-050**: At most one account MUST be the master administrator, and it MUST be an administrator.
  Only the terminal's `staff:master --email` sets it, on a verified account, moving it from the
  previous master, who stays an administrator. The request role can neither read nor write the
  flag, and the auth library neither returns nor accepts it.
- **FR-051**: «Usuarios» MUST list, for every administrator, each administrator (name, email, the
  master marked «Principal», who added them and when) and the pending invitations (email,
  «Pendiente» or «Venció», who invited and when). «Último ingreso» is left out: it isn't stored.
- **FR-052**: Only the master MUST be able to invite an email, remove an administrator and remove an
  invitation; the API checks the flag in the database on every write and answers 403
  `master_required` to anyone else, before asking for a passkey.
- **FR-053**: Each change MUST need a passkey confirmation of the last 10 minutes that no other
  change has used. The check and the stamp happen in the change's transaction, with the session's
  assurance row locked, so two changes sent together after one confirmation can't both pass. A
  refused change leaves the confirmation unused.
- **FR-054**: An email that is already an administrator, or already has a pending invitation of the
  last 7 days, MUST be refused (409 `already_admin`, `already_invited`); an expired one is replaced.
- **FR-055**: An invitation MUST be accepted at the first admin request of an account whose
  verified email matches, within 7 days of the invitation, in one statement that takes it only
  while it is still pending, in the same transaction as the role. The master who invited is the
  actor. The passkey rule then applies as for any administrator. An invited email's sign-up gets no
  host workspace.
- **FR-056**: Removing an administrator MUST turn the role off and end every session of the account
  in one transaction. Nobody can remove the master (409 `master_protected`); `staff:revoke` refuses
  the master too.
- **FR-057**: The master MUST be limited to 10 changes an hour (429).
- **FR-058**: Every change MUST record a security event (`staff.invited`,
  `staff.invitation_removed`, `staff.granted`, `staff.revoked`, `staff.master_set`) and an admin log
  entry (`staff.invited`, `staff.invitation_removed`, `staff.added`, `staff.removed`) with ids and
  status only, never an email or a name.
- **FR-059**: The invitation email MUST go through the outbox to the invited address only, in the
  account's language if it exists, with no token. Its one link is the portal's sign-in page with
  `?to=admin`, which brings the person back to the admin after signing in: the admin pages answer
  404 to the signed out (spec 027 R2), so a link to the admin itself would show «not found».
- **FR-060**: The portal MUST show «Usuarios» in the admin menu to every administrator, the buttons
  only to the master, and «Solo {name} puede agregar o quitar administradores.» to the others. The
  passkey dialog says what the change is («Vas a darle a {email} acceso de administrador a
  Guidesk.»). The sign-in page's `?to=admin` (a fixed word, never an address) comes back to `/{locale}/admin`
  after signing in; any other remembered return path stays a relative path on the portal.

#### F. Security fixes from the PR #150 review

- **FR-070**: Every per-address limit MUST count an IPv6 client by its /64 and an IPv4 client (or an
  IPv4-mapped IPv6 address) by its address: the guest limits and the invitation lookup.
- **FR-071**: A guide's media by id MUST be served only to a device with a session of that house's
  stay, and only when the item is published in the view the guest may see; the house's cover and
  the media of «Emergencias» stay open to anyone with the house's link. An unknown and a refused
  media id answer alike (404). Open media may be cached for 60 seconds; the rest is private and
  never stored.
- **FR-072**: The admin log MUST keep the access's id and role for `access.added`,
  `access.role_changed` and `access.removed`, never the email, which stays on the access row. Older
  entries are left as they are.

#### G. The approved screens (mockups 01 to 25)

The screens follow the mockups in the shared notes (`mockups-batch-3/portal`). Phones keep the
real bottom bar. Each screen is checked with axe at 375 and 1280 px.

- **FR-080 (admin, 01 to 12)**:
  - The menu groups the pages under Red, Dinero and Personas after Resumen, with Usuarios after
    Cuentas, and shows beside Compras, Cobros and Cuentas how many items wait. «Portal de
    anfitrión» sits at the sidebar's foot and in the phone's «Más». Phones keep the bottom bar
    (Resumen, Comercios, Compras with its count, Más) of drawing 12.
  - Resumen shows the month (with a month select) and four numbers; «Comercios activos» leaves out
    incomplete businesses. «Por atender» lists a row only when something needs doing, and never a
    «sin foto» count. The commission's split has its own card.
  - Comercios is a table from 1024 px (cards on a phone) with Todos, Activos, Con aviso, Incompletos
    and Fuera chips with counts, a zone filter and a search. A business missing its offer, a photo
    or its map location shows as «Incompleto», with what is missing.
  - Each business opens as its own page: photo, state and meta line, «Editar», and a «…» menu with
    the status actions; the offer as three tiles with «Cambiar oferta»; photos («N de 6») changed
    only after «Agregar o quitar»; the month's sales, commission and last statement with «Ver
    compras»; who uses the panel, each with a «…» menu for the role and removal; the history three
    entries at a time with «Ver todo». With bookings off it says they are turned on in «Editar».
  - Souvenirs are cards grouped by shop, with points, «Guidesk paga ₡X» and a state badge; Todos,
    Activos and Pausados chips, a shop filter, «Agregar a esta tienda» on each shop and «Fuera de
    la red» on a shop that is out.
  - Compras opens on «Por revisar», with Avisos, Faltantes, Todas and Canjes as tabs; Canjes keeps
    the month, business and code filters. A purchase without a receipt photo shows «Sin foto» on
    its row and in its panel, with no alert, and stays in «Por revisar»; «Solo sin foto» shows only
    those. The panel shows the receipt beside the registered amount, then any odd lines, the code,
    the commission, when it was validated, who registered it (Dueño or Caja) and the location. The
    main action reads «La foto coincide», or «Marcar revisada» without a photo; «Corregir monto»
    and «Anular compra» are in the panel's «…» menu.
  - Cobros shows «Por cobrar» (red once late), «Cobrado» and «Guidesk paga», with matching chips
    and each statement's sales beside its commission; «Exportar» keeps the accounting CSV. An
    unpaid statement shows «Registrar pago», and a late one also «Registrar llamada». A paid one
    shows «Ver», with its figures, the payment, the simulated invoice reference and «Deshacer
    pago».
  - Pagos shows the three steps of a payout and marks the current one; «Listo para pagar», «Faltan
    datos» and «Espera a comercios»; a waiting host lists every business that hasn't paid, not only
    the first; earlier payouts by day, with how many hosts and the amount. «Descargar lista del
    banco» still freezes the batch and asks for the passkey.
  - Cuentas shows «N cuentas de anfitriones · M casas», Todas, Tarjeta falló and Al tope chips with
    counts and a search. A row shows the houses and plans and the month's replies (a bar, orange
    from 80 %). Selecting an account opens its panel beside the table and highlights the row:
    USD per month and the month's replies, a plan select per house (the note and «Guardar planes»
    appear once something changes), «Tope y precio propios · Cambiar», the card with «Ver cobros»
    (open by themselves when a month is unpaid), and «Regalar respuestas · +100» (+50 or another
    amount still possible). `?status=` and `?account=` preselect a chip or an account. When
    Guidesk starts charging for plans, and the AI-help cap, move to Cuentas' «Cobros y límites».
  - API (reads only, staff only, 404 for anyone else): `GET /admin/badges` (the menu's counts,
    `no-store`); Resumen's new tiles and «Por atender» rows; Cuentas' chip counts; a business's
    reason, ready photo, offer and month's sales in the list, and its sales and last statement in
    its page; `photo=none` on the purchases to review (any other value 422) and `registeredBy` on a
    purchase; each statement's sales; every business a waiting payout waits for. Staff writes keep
    their step-up and their admin-log entries.
- **FR-081 (business panel, 13 to 16)**:
  - The code's validation page is the purchase form; there is no separate purchase page. It shows
    what the guest pays and the points they earn before it is sent and, at a shop, which souvenirs
    the guest's points already cover («Le alcanza para»). From 1024 px it has two columns.
  - Validar offers «Escanear código», which reads the code from a photo taken with the phone camera
    where the browser can read codes; the code can always be typed. It lists today's validations
    with no purchase under «Falta registrar la compra», each with «Registrar».
  - «Compra registrada» shows what to charge, the total before the discount, the points earned and
    whether there is a photo, with «Corregir» while the correction window is open.
  - Canjear has one stepper per souvenir (at most 1 each) and shows the points to use and the points
    left before confirming.
  - Compras has «Registradas» and «Canjes»; Canjes lists the day's redemptions for both roles,
    without cost. A purchase without a photo shows «Sin foto». The Dueño also sees yesterday; the
    Caja sees only today. One «Avísale a Guidesk» link, whose email subject names the business and
    the day, replaces the per-row report links on Compras and Estado (changes 029 FR-037).
  - Reservas lets the business confirm, propose another time or decline from the list.
  - Estado (Dueño only) shows how the month's total comes out: sales, the commission and its rate,
    souvenir credits and reversals, and each purchase's commission, never Guidesk's or the host's
    share; a month picker, a CSV download of the month's purchases, and the last three months with
    «Ver todos los meses». The founder decided this on 2026-12-21 («Sí, las dos», through the
    coordinator), and it replaces the 2026-12-10 decision «Solo el total a pagar del mes» (spec 029
    Clarifications). Guidesk's and the host's parts never reach the panel or the provider API,
    tested on the API's answer by key and by value; a Caja still has no Estado (404).
  - The side rail shows the logo and the signed-in person with their role; the phone header shows
    the person's initials (spec 041 FR-018). A booking's service name is left out: it isn't
    stored.
  - API: `GET /provider/me` adds the caller's own name and email; the day's purchases add the day's
    redemptions; `GET /statement` adds the commission, its rate, credits and reversals. The
    location permission moves to the code's page.
- **FR-082 (host Extras, 17 to 22)**:
  - Extras has three tabs, each its own page: Pedidos, Lo que ofreces and Historial. With two or
    more active houses each tab has a house filter, kept in the address. «Nuevo extra» sits on the
    title line, for owners and admins only.
  - Pedidos lists «Por aprobar» with the extra's photo, the day and time asked, house · guest ·
    stay, the note, the price and when it expires; then «Ya aprobados, por cumplir» from the house's
    today on, soonest first, where an approved request is cancelled with a reason; then the month's
    approved amount per currency, approved and declined counts; and a footer naming the channels
    with «Cambiar». It no longer shows when it arrived, the channel per request or the intro text.
  - Historial lists every answered or expired request by the Costa Rica month it was asked in,
    newest first, with each month's approved amount; a table from 1024 px, a list on a phone. It no
    longer shows who answered or when. Expired reads «Venció sin respuesta», also in the calendar.
  - Lo que ofreces shows each house's extras as cards (rows on a phone) with a «Visible» switch
    that replaces «Ocultar/Mostrar», «Editar» and «…» (move, copy, delete); «Agregar foto» for an
    extra without one; an invitado sees a badge and nothing to change.
  - An extra opens on its own page (new and edit) with «Qué ofreces», «Qué elige el huésped»,
    «Reglas» and «Así lo ve el huésped» (from 1024 px under «Qué ofreces», from 1400 px as a third
    column; phones leave it out); the notice is picked from 0, 2, 4, 12, 24,
    48 or 72 hours (a stored other value stays a choice); a new extra is written in the portal's
    language; a new extra from the whole catalog picks its house.
  - A request shows the extra's current photo; if the host changes or deletes it, old requests show
    the new one or a gift tile.
  - API (reads only): `status=upcoming`, `status=decided` by when the request was made, a request's
    `image`, and `GET /service-requests/summary?propertyId=` checked within the workspace.
- **FR-083 (Plan, 23 to 25)**: «Respuestas de IA, {mes}» with «Quedan N», used of the limit, a bar,
  and «Se renuevan el {fecha}. Las comparten todas tus casas.»; the chip neutral below 80 %, amber
  from 80 % or while extra replies answer, red when replies are paused, and hidden while extra
  replies remain and the month's are not used up. «Total al mes» with the total, «{n} casas.», the
  charging line and the card with the owner's actions. «Plan de cada propiedad» with each active
  house's cover or a house tile, what its plan gives and costs, and the owner's plan select;
  administrators see the plan's name. «Precio al mes, por casa» lists Free, Pro and Business at the
  account's prices. «Recargas» and «Cómo se calcula» are removed.
- **FR-084 (reply packs)**: A pack MUST be 100 replies for USD 10 (provisional). The owner buys 1 to
  10 packs at a time, with a sign-in of the last 10 minutes and a card on file (409
  `card_required`, and Plan says «Agrega una tarjeta para comprar respuestas.» without opening the
  dialog); they last 12 months and answer after the month's replies. At most 10 purchases a day per
  account (429). Packs are sold only while the gateway is the simulated one (staging); elsewhere
  the API answers 409 `packs_unavailable` and Plan shows the way to ask Guidesk instead of a buy
  button. Administrators and agents get 403, another account's owner 404. A purchase adds packs ×
  100 replies and logs «Respuestas de IA compradas» with packs, replies, amount, expiry and gateway.
- **FR-085 (the buy dialog)**: It MUST show the pack count (1 to 10), what is received, until when,
  the card, what is paid today, and that it is a test purchase; paying closes it before any passkey
  step. Afterwards Plan says «Listo, tienes N respuestas más», and the replies card shows «+ N
  extra», «Duran hasta el {fecha}» (or «Las primeras vencen el {fecha}») and «Comprar más».
  Replies given by staff show the same way, and staff keep giving replies from the admin.
- **FR-086 (left out, not stored)**: The screens MUST leave out what isn't stored, and the list is
  kept here: the administrators' last sign-in; «Administradora principal» at the foot of the admin
  menu (the admin's own record doesn't say it yet);
  the owner's name in Cuentas' panel (stored, not loaded on purpose); a receipt photo example; a receipt email and a receipt record for a pack;
  whether extra replies were bought or given; a one-off charge record. Real packs need a purchase
  record, a source on the replies, a one-off charge confirmed on the server, a receipt email, and
  decisions on taxes, refunds and buying while a month is unpaid.

#### H. The public example stay (design D5)

- **FR-090**: The seed MUST create one long example stay that the public home's «Ver una guía de
  ejemplo» links to, and the build closes what a public link could do: AI replies under a low cap,
  no messages to a business or the host, no real requests, and a device limit the public can't use
  up. The detailed requirements follow the auditor's review of design D5 (shared notes,
  design-demo-stay-review.md) and the founder's answer of 2026-12-21.
  - **One example per stage, set only by the seed**: `stay.public_example` marks it. At most one
    stay per stage has it, only an active stay added by hand, and the request role can't set or
    change it (a trigger refuses `guidesk_app`; tested as that role).
  - **Its own workspace**: «Guía de ejemplo», owned by the seeded host and nobody else, on Business,
    with one house «Casa de ejemplo» whose locked values are obviously fake (code «0000», Wi-Fi
    «GuiaDeEjemplo» / «guia-de-ejemplo»). The stay's link is made like any stay's and never printed.
  - **Devices**: the example stay has no 30-device limit. Each new device costs one of 10 an hour per
    network (an IPv4 address or an IPv6 /64, kept only as a hash) and gets 429 `rate_limited` past
    it; its session lasts at most 24 hours, and an older one counts as none. The `/s/` link, the
    `?r=` code and the TV's `/t/` ticket all go through this one rule.
  - **Guest writes refused by default**: from an example-stay session, every guest write answers
    409 `example_stay` before it runs, except the session exchange, the reservation lookup, the TV
    ticket, opens, reveals, verify and chat messages. A test lists every guest write route from the
    router, so a new route is refused unless it's marked. The guide says «En la guía de ejemplo no
    se envían pedidos.» where a request's result would show.
  - **No message to anyone**: the example's questions send the host no email or push; the question
    still shows in «Preguntas».
  - **Daily purge**: the example stay's sessions, conversations (with their messages and traces) and
    the house's daily opens older than 24 hours are deleted. Its reveal events stay, because the
    security log is append-only by trigger; they hold ids only, nothing the public typed, and the
    log's own retention drops them.
  - **Portal**: the stay shows «Ejemplo público» and «Cualquiera con el enlace puede abrir esta
    guía.»; the house's Wi-Fi and access sections say «Ejemplo público: cualquiera puede ver estos
    valores». Editing, hiding, cancelling, the guest's details, turning the link off and extending
    its Benefits code answer 409 `example_stay`; «Crear enlace nuevo» still works.
  - **Reply ceiling** (approved by the founder 2026-12-21): the example's workspace gets at most
    200 AI replies a Costa Rica month. This is a hard ceiling: no plan, custom cap, reply pack or
    replies given by staff lift it, and no top-up is spent there. The daily caps still apply: 5
    messages per device and 30 for the stay. Past the month's 200 the chat answers «La guía de
    ejemplo ya respondió todas las preguntas de este mes. Vuelve el próximo mes.» ("The example
    guide has answered all its questions for this month. Come back next month."). There is no
    model call, and the message counts as no reply. The daily caps keep their own text. The three
    numbers are named constants in `EXAMPLE_STAY` (`packages/domain/src/guest/example-stay.ts`).
    The worker counts each example reply before its model call, under a lock on the workspace, so
    two replies at once can't pass the ceiling. A lower cap (a staff cap under 200, or 50 after a
    failed charge) still wins. A pack can still be bought or given to that workspace on staging,
    but it never answers there. Host tests of the assistant stay outside every budget (spec 032b).
    Estimated cost: USD 6–22 a month, at USD 0.03–0.11 a reply
    ([ADR-0005](../../docs/architecture/adr/0005-llm-provider-and-agent-design.md)).

#### I. Follow-ups from PR A's staging check (coordinator, 2026-12-21)

- **FR-091**: The preview's view without a stay MUST read «Con el enlace de la casa»
  ("Anyone with the house link"): the house QR is gone. The shorter Spanish fits «Ver como»'s menu on
  a 320 px phone (coordinator, 2026-12-21).
- **FR-092**: The house Resumen's link card MUST be titled «Enlace de la casa» and say in one line
  that it shows only the house and Emergencias, with «Más opciones» leading to Compartir for the
  reservation links.
- **FR-093**: The guide's «Esta estadía ya terminó…» notice MUST keep the usual gap above the cover.
- **FR-093a**: The portal's texts MUST say what the house link and a public value really do since
  spec 040: a public Wi-Fi password and the check-in note show from the moment the guest opens their
  booking link, also before arrival day (the guide builder sends them to every stay session; the
  house link alone shows neither). The Wi-Fi option reads «Mostrar la contraseña desde que el
  huésped abre su enlace», in the guide's protected fields and in the house data form; its warning,
  the note's help and its code warning say the same; «Publica la guía» says guests open it with
  their booking link; a new house link's confirmation names what stops working: the old address
  and the Airbnb automated message built from it (stay links and the TV follow the active link).
  No text mentions a house QR.
- **FR-094**: The seed's Wi-Fi block MUST NOT repeat the network or password in its text (the copy
  rows show them), and one published block of the main house MUST hold steps, a video and a
  document together.

#### J. Fixes from the coordinator's screenshot review (shots-039-review.md, 2026-12-21)

- **FR-095**: A statement MUST read overdue on every screen (Cobros, Resumen, the menu badge, a
  business's page and the business's Estado) when it is unpaid, its total is above zero and its
  due day is before today's Costa Rica date, whether or not the worker's tick has run. The stored
  status and the reminders don't change. «Ver cobros» opens the oldest overdue month.
- **FR-096**: Pagos' tiles MUST each equal the sum of their rows; a host waiting for businesses shows
  every share due by the payout, settled and waiting, with its purchase count. The batch, its export
  and «Marcar pagado» still use the payable amounts only.
- **FR-097**: Resumen's sales MUST name every business when grouping would leave only one in «Otros».
- **FR-098**: The business's Compras MUST list each code still to register once, as its latest
  validation; a code whose latest validation is used leaves the list.
- **FR-099**: A request's expiry MUST read the same in Pedidos and Inicio, from one rule in the
  house's time zone.
- **FR-100**: The host menu's «Extras» MUST show the count of requests waiting for an answer, to
  everyone who sees Extras.
- **FR-101**: The business panel MUST show «Reservas» while it has bookings to see, even with new
  bookings turned off.
- **FR-102**: Staff MUST be able to export «Por revisar» and «Todas» in Compras as a CSV with the
  list's filters and order, codes masked, no coordinates, at most 10 000 rows, each export written
  to the admin log (`purchases.exported`). On a desktop, «Por revisar» opens on its first purchase.
- **FR-103**: Money MUST never read «-₡0»; percents read «12 %» (es) and "12%" (en); a month reads
  «Diciembre 2026» as a title and «diciembre 2026» in a sentence, across the portal.
- **FR-104**: Secondary buttons MUST be white with a border and «…» a circle, on every page; tables,
  phone lists and cards keep their alignment and padding at 320 to 1440 px (the review's layout
  findings 7 to 16).

#### K. Fixes from the coordinator's round-2 review (shots-039-r2-review.md, 2026-12-22)

- **FR-105**: Every time of day in the Spanish portal (admin, business and host) MUST read on the
  24-hour clock, «07:00» and «13:41», as the drawings, the house data and the guide do, from one
  shared formatter; English stays on the 12-hour clock. Emails and WhatsApp texts don't change here.
- **FR-106**: The business's «Estado» and «Registrar compra» MUST use the page's width from 1024 px,
  as drawn, so no cell of «Compras de {mes}» is cut or touches the next; each cell ends inside the
  card's padding.
- **FR-107**: A business's page in admin MUST say a month Guidesk pays as «{mes}: Guidesk le paga
  {total}», and once settled «Guidesk le pagó {total} el {fecha}», as «Cobros» and «Estado» do.
- **FR-108**: The open account in «Cuentas» MUST grow with what it holds, with no scroll of its own,
  so «Regalar respuestas» and everything under it is reached with the page's scroll.
- **FR-109**: «Resumen» MUST name each business that is late once, whichever how many of its months
  are late; the number of statements and their amount stay per statement.
- **FR-110**: Emails in «Quién entra al panel» and «Cuentas» MUST stay on one line and end in an
  ellipsis, whole on hover and to screen readers; an access's state sits under its address.
- **FR-111**: The small fixes of the same review: «Sin dueño con correo» only on a month whose
  reminders are still to go out; a history entry with no staff name names its email; an approved
  extra in another month shows that month under its day («VIE 1 ENE»); «Comprar respuestas» has a
  dialog's black title; a booking's day starts with a capital («Jueves 24»); an account's plan line
  reads «Límite y precios de lista · casas nuevas en Free, hasta 2» and its houses go by name; a Free house reads
  «50 respuestas en total · USD 0», never «al mes»; and «Estado» lists the month's purchases newest
  first, as «Compras» does.

### Key Entities *(include if feature involves data)*

- **Purchase**: its receipt photo becomes optional; everything else stays.
- **Account (`user`)**: gains `is_master`, at most one, always staff.
- **Administrator invitation (`staff_invitation`)**: an email, its status (pending, accepted,
  removed), who invited, when, and who accepted; owner-only, with row security forced.
- **Session assurance**: gains the time of the passkey confirmation the last «Usuarios» change used.
- **Reply top-up (`ai_top_up`)**: a simulated pack purchase writes one, with its note; nothing else.
- **Seed run**: not stored; the command's output names the stage, the roles it created, the houses
  and the counts.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: No file the product ships contains a demo label, message or option (a repository
  search for the removed message keys and words finds none).
- **SC-002**: A guide lists the same businesses for its place as admin's «Comercios» does.
- **SC-003**: After one seed run, each of the host's, the business's and staff's main screens shows
  data, with no empty state on the screens the seed covers.
- **SC-004**: A cashier registers a purchase without a photo in the same number of steps minus one.
- **SC-005**: At every width from 1024 to 1920 px the four cards form one or two full rows.
- **SC-006**: The master adds an administrator in two steps (the email, then the passkey), and a
  removed administrator loses access at their next request.
- **SC-007**: Every approved screen passes axe (WCAG 2.2 AA) at 375 and 1280 px.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent actions, or uploads)*

### Threats (STRIDE)

| Threat | Where | Control |
|---|---|---|
| Tampering, denial of service: the seed runs on production | Seed | Refused by the stage check before connecting to write (FR-011); the task script refuses production; on AWS it needs the operator's own credentials |
| Elevation of privilege: the seed makes someone staff | Seed | It grants no role; accounts it creates are not staff (FR-010) |
| Information disclosure: seeded emails, codes, links or secrets in logs | Seed | Roles, names and counts only (FR-018) |
| Repudiation, tampering: a business inflates totals with no invoice to compare | Purchases | Location still required; staff see «Sin foto»; staff corrections (033b); the risk is recorded |
| Elevation of privilege: an administrator other than the master adds or keeps someone | «Usuarios» | The flag is read from the database on every write; the request role and the auth library can't touch it (FR-050, FR-052) |
| Elevation of privilege: one passkey confirmation used for many changes, or a stolen session making changes | «Usuarios» | Single-use confirmation per change, 10 changes an hour (FR-053, FR-057) |
| Spoofing: someone accepts an invitation meant for another | «Usuarios» | Verified email only, 7 days, one statement that takes the pending row only (FR-055); the email holds no token |
| Repudiation, information disclosure: an email in the logs | «Usuarios», accesses | Ids and status only (FR-058, FR-072) |
| Denial of service: an IPv6 client rotates addresses to pass per-address limits | Guest routes, invitation lookup | Counted by /64 (FR-070) |
| Information disclosure: guide media fetched by id without the stay | Guest media | Stay session and published view required, except cover and Emergencias (FR-071) |
| Tampering: a reply pack bought outside the simulated gateway, or by a non-owner | Plan | Owner only, recent sign-in, card on file, simulated gateway only, 10 a day (FR-084) |

### Controls Applied

- The stage check of feature 014 (AC-SEC-001) guards the seed.
- The seed and the staff commands run with the migration user's rights, outside the API and the
  portal (spec 027 research R1).
- The purchase guard keeps every check but the photo's presence; a photo that is given must still
  belong to the validation and not be rejected.
- «Usuarios» writes run on the owner connection in one transaction each, with their security event
  and admin log entry; `staff_invitation` is owner-only with row security forced.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: With `STAGE=production`, or `NODE_ENV=production` and no `STAGE`, the seed exits
  before any write.
- **AC-SEC-002**: The seed never sets a staff role; an account it creates is not staff.
- **AC-SEC-003**: A purchase with another validation's photo, or a rejected photo, is still refused.
- **AC-SEC-004**: A purchase without a location is still refused.
- **AC-SEC-005**: A non-master administrator gets 403 on the three «Usuarios» writes; nobody removes
  the master; an unverified account with an invited email gets nothing; two changes after one
  confirmation: one succeeds; a removed administrator's next request is refused and their sessions
  are gone; the auth library's update-user can't set the flag, and no session or user response
  includes it.
- **AC-SEC-006**: A step photo of a published block needs a stay session; another house's session,
  an unpublished draft and an unknown id answer the same 404.
- **AC-SEC-007**: Another address in the same IPv6 /64 shares the first one's limit.

### Official Channels and Optional Guide

No change: no platform integration, and the guide stays optional.

## Assumptions

- Production stays off and holds no demo rows.
- The coordinator runs spec 040's reset on staging just before this PR merges, then the seed.
- The founder's account is set as master with `staff master` before the seed runs.
- The seed's content is synthetic: names, numbers, emails and pictures are made up or generated.
- The reply pack price is provisional until billing starts.
