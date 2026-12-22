# Feature Specification: Admin, the rest (033)

**Feature Branch**: `033-admin-rest`

**Created**: 2026-12-15

**Status**: Built (033a, PR #123); the five decisions below confirmed by the founder on 2026-12-15

**Input**: User description: "033 Admin, the rest (n5b in docs/plans/commission-network-implementation.md;
UI plan docs/plans/commission-network-ui-integration.md A1 Resumen and A4 Compras y auditoría). A1: the
month of the network at a glance, replacing the founder's report commands. A4: warnings for heavy code
use (more than 5 purchases a day, more than 15 in a validity, or 2 at the same business within
10 minutes), closed with «Marcar revisado» and a note; invoice review against the photo, amount and
location, with «Pedir aclaración»; the «Llegó tarde» flag for queued purchases; missing-purchase
reports; confirmed bookings without a purchase."

## Overview

Specs 027 to 031 built the network: businesses and offers, the guest's code, the provider panel
that validates codes and registers purchases with an invoice photo and a location, WhatsApp bookings,
and the money (statements, collections, payouts). They store everything an audit needs: each
purchase's two times (the phone's and the server's), its location, its invoice photo, the warnings
the panel raises (a locked access, a paused business, a points shortfall, an odd device time), the
guests' «¿Falta una compra?» reports, and the bookings that ended without a purchase. Staff can read
none of it in the admin portal, and the only way to lift a business pause is a SQL runbook.

This spec builds the two admin pages that are left:

- **A1 Resumen** (`/admin`): the month of the network at a glance. Four numbers, what is waiting
  for staff, sales by business and how the commission splits between hosts and Guidesk.
- **A4 Compras y auditoría** (`/admin/purchases`): four tabs. «Avisos» lists the code and panel
  warnings, including three new heavy-use rules, which staff close with «Marcar revisado» and a
  note. «Facturas por revisar» lists the invoice reviews, done against the photo, the amount and
  the location, with «Factura correcta» or «Pedir aclaración». «¿Falta una compra?» lists the
  guests' reports. «Todas las compras» lists every purchase with both times and the «Llegó tarde»
  flag.

It also gives staff the «Levantar pausa» button that spec 029 left to this spec.

The admin menu grows from five destinations to the plan's seven: Resumen, Comercios, Souvenirs,
Compras, Cobros, Pagos a hosts, Cuentas. On phones the bar shows Resumen, Comercios, Compras and
«Más».

Staff corrections of purchases after the 30-minute window and staff reversals of redemptions were
also deferred to spec 033 by specs 029 and 031. They are money writes that change statements and
points, so the founder split them into 033b
([specs/033b-staff-corrections](../033b-staff-corrections/spec.md)); see Clarifications.

## Clarifications

### Session 2026-12-15

Questions sent to the founder through the coordinator on 2026-12-15, each with a recommendation.
The founder approved all five recommendations on 2026-12-15 («Sí, todas»); 033a already built
each of them as written here, so nothing changed in the code.

- Q: Do staff corrections of purchases and reversals of redemptions belong in this spec? → A
  (founder-confirmed 2026-12-15): No. This spec is A1, the A4 audit and «Levantar pausa»; corrections and
  reversals are 033b, with their own PR and audit, because they are money writes.
- Q: Which invoices are «por revisar»? → A (founder-confirmed 2026-12-15): every purchase starts as «por
  revisar»; the flagged ones are listed first (location away from the business, «Llegó tarde», an
  odd device time, or a warning on its code).
- Q: Within what distance of the business's pin is a purchase «En el comercio»? → A
  (founder-confirmed 2026-12-15): 150 m, after subtracting the phone's reported accuracy. Beyond that it reads «Lejos del
  comercio (N m)» and the purchase is flagged.
- Q: What does «Pedir aclaración» do? → A (founder-confirmed 2026-12-15): it emails the business's owners
  with the purchase's date, amount, masked code and staff's question; they answer by replying to
  Guidesk's contact address. The invoice shows «Aclaración pedida» until staff mark it «Factura
  correcta». A wrong amount is fixed by a correction (033b).
- Q: Which businesses are «Comercios que no registran»? → A (founder-confirmed 2026-12-15): in the month, a
  business with 3 or more valid code validations that did not become a purchase within 24 hours, or
  with 1 or more confirmed bookings, already over, without a purchase.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See the month of the network at a glance (Priority: P1)

A staff member opens the admin portal and lands on «Resumen». They see how many purchases the
network made this month, the sales, the commissions and how many businesses are active. Below,
«Pendientes» lists what waits for staff, each with a count and a link to where it is handled.
Further down, sales by business and the commission split between hosts and Guidesk.

**Why this priority**: It replaces the founder's habit of asking for the month's figures, and it is
the door to every pending task. Without it staff have to visit each page to know if anything needs
them.

**Independent Test**: Seed a month with purchases at several businesses, an overdue statement, open
warnings, pending invoices and reports; open `/es/admin` as staff and check every number against the
seed.

**Acceptance Scenarios**:

1. **Given** purchases in the current Costa Rica month, **When** staff open «Resumen», **Then** the
   title reads «Resumen» with «La red · diciembre 2026, al día 15» and four tiles show Compras del
   mes (the count), Ventas en la red, Comisiones and Comercios en la red («13 de 14»).
2. **Given** pending work, **When** «Resumen» loads, **Then** «Pendientes» lists Cobros vencidos,
   Avisos de códigos, Facturas por revisar, ¿Falta una compra? and Comercios que no registran, each
   with its count, a one-line detail and a link to its page (A5 or an A4 tab).
3. **Given** more than four businesses with sales, **When** «Resumen» loads, **Then** «Ventas por
   comercio» shows bars for the top four with their amounts in text, and «Otros N comercios» with
   the rest's total.
4. **Given** the month's purchases, **When** «Resumen» loads, **Then** a line reads «Para hosts ₡X ·
   Guidesk ₡Y antes del costo de los canjes», where X and Y are the sums of the purchases' host and
   Guidesk commissions.
5. **Given** a past month chosen in the month selector, **When** it loads, **Then** the tiles, the
   bars and the split show that month, and «Pendientes» still shows what is pending today.
6. **Given** demo businesses with purchases, **When** «Incluir demostración» is off (the default),
   **Then** no number includes them; **When** it is on, they are included.
7. **Given** a signed-in account that is not staff, **When** it opens `/es/admin`, **Then** it gets
   the same not-found answer as any unknown page.

---

### User Story 2 - Review code and panel warnings (Priority: P1)

A staff member opens «Compras · Avisos». Each warning card names the code, the rule in words («6
compras en un día», «16 compras en la validez del código», «2 compras en el mismo comercio en 10
minutos», «Comercio en pausa», «Acceso bloqueado», «Puntos insuficientes», «Hora del teléfono
rara»), the businesses involved and when. «Ver compras ›» opens the code's purchases. «Marcar
revisado» asks for a note and closes it; the card then shows «Revisado: <note>», who reviewed it
and when. A paused business's warning also offers «Levantar pausa».

**Why this priority**: The warnings are the network's fraud signal. They have been written since
spec 029, and nobody can see or close them.

**Independent Test**: Register six purchases with one code in a day, two at one business within ten
minutes, and pause a business with unknown codes; open the tab, check the three cards, mark one
reviewed with a note, lift the pause, and check the admin log.

**Acceptance Scenarios**:

1. **Given** a code's sixth live purchase within one Costa Rica day, **When** it is registered (or
   arrives from the queue), **Then** one «6 compras en un día» warning exists for that code and day,
   and further purchases that day add none.
2. **Given** a code's sixteenth live purchase within its validity, **When** it is registered,
   **Then** one «16 compras en la validez» warning exists for that code.
3. **Given** a code's purchase at a business within 10 minutes (device time) of the same code's
   previous purchase at that business, **When** it is registered, **Then** one «2 compras en el
   mismo comercio en 10 minutos» warning exists for that code, business and day.
4. **Given** an open warning, **When** staff choose «Marcar revisado» and write a note of 1 to 500
   characters, **Then** the warning is reviewed with the note, the staff member and the time, it
   leaves the open list, and the admin log records it.
5. **Given** a «Comercio en pausa» warning whose business is still paused, **When** staff confirm
   «Levantar pausa» after a passkey check, **Then** the business can validate codes again at once,
   and the admin log records it; the warning stays open until staff mark it reviewed.
6. **Given** the warnings tab, **When** it loads, **Then** the heading reads «Avisos de códigos ·
   Solo avisan: nadie suspende el código», and no warning changes a code's validity.
7. **Given** a business this month with validations or bookings that did not end in a purchase,
   **When** the tab loads, **Then** a line reads «Café Volcán: 4 validados y 1 reserva sin compra ›»
   and opens that business's list.

---

### User Story 3 - Review invoices against the photo, amount and location (Priority: P1)

A staff member opens «Compras · Facturas por revisar». The list shows the purchases still to review,
flagged ones first. Choosing one shows the business, the masked code, the date and time, the amount,
the invoice photo (zoomable), «Monto en la foto ₡17 500» for staff to compare, «Ubicación: En el
comercio ✓» or «Lejos del comercio (850 m)», and both times when it arrived late. Staff choose
«Factura correcta» or «Pedir aclaración», which asks for a question and emails it to the business's
owners.

**Why this priority**: Commission depends on the amount the cashier types. The photo and location are
the evidence, and nobody checks them today.

**Independent Test**: Register purchases at and away from the business, one with a late arrival;
review one as correct and ask for clarification on another; check the email in the test mailbox and
the admin log.

**Acceptance Scenarios**:

1. **Given** a newly registered purchase, **When** the tab loads, **Then** it is listed as «Por
   revisar», and flagged purchases (away from the business, «Llegó tarde», odd device time, a
   warning on its code) are listed before the others, newest first within each group.
2. **Given** a purchase whose location is within 150 m of the business's pin after subtracting its
   accuracy, **When** it is shown, **Then** it reads «Ubicación: En el comercio ✓»; otherwise «Lejos
   del comercio (N m)» with the distance rounded to 10 m. No coordinates are shown.
3. **Given** a purchase received more than 2 hours after its device time, **When** it is shown,
   **Then** it reads «Hecha 12:40 p. m. · Llegó 3:15 p. m.» with a «Llegó tarde» tag.
4. **Given** a purchase on review, **When** staff choose «Factura correcta», **Then** it leaves the
   list as reviewed, with who and when, and the admin log records it.
5. **Given** a purchase on review, **When** staff choose «Pedir aclaración» and write a question of
   1 to 500 characters, **Then** each owner of the business gets an email in their language with
   the purchase's date, amount, masked code and the question, the purchase reads «Aclaración pedida»
   and stays in the list, and the admin log records it.
6. **Given** a purchase with «Aclaración pedida», **When** staff later choose «Factura correcta»,
   **Then** it is reviewed.
7. **Given** a purchase whose photo was rejected by the scan or purged, **When** it is shown,
   **Then** the photo area reads «La foto no está disponible» and the review still works.
   *(2026-12-21, spec 039 FR-032: a purchase registered without a photo reads «Sin foto» in the
   lists and the panel instead, and is not an alert.)*
8. **Given** a cancelled purchase, **When** the tab loads, **Then** it is not listed.

---

### User Story 4 - Review the guests' missing-purchase reports (Priority: P2)

A staff member opens «Compras · ¿Falta una compra?». Each report shows the business, the date, the
approximate amount, the guest's note and the masked code. «Ver compras del código ›»
opens the code's purchases. «Marcar revisado» asks for a note and closes it. The staff note never
reaches the guest.

**Why this priority**: Guests have been able to send reports since spec 028 and were told «Lo
revisamos». They need an answer path, but each report is one guest, so it ranks below the
network-wide checks.

**Independent Test**: Send two reports from a guest; open the tab, mark one reviewed, and check the
«Revisados» filter and the admin log.

**Acceptance Scenarios**:

1. **Given** pending reports, **When** the tab loads, **Then** they are listed oldest first, with the
   count in the tab label.
2. **Given** a pending report, **When** staff mark it reviewed with a note, **Then** it shows
   «Revisado» with the note, who and when, and nothing the guest can read carries the staff note.

---

### User Story 5 - See every purchase (Priority: P2)

A staff member opens «Compras · Todas las compras», filters by month, business or code, and sees each
purchase with the business, the masked code, the amount, the commission, both times, the «Llegó
tarde» tag, its state (registrada, corregida, anulada) and its review state, and opens one to see
the same panel as in the invoice review.

**Why this priority**: It is the reference list for support questions, but the other tabs carry the
work.

**Independent Test**: Seed purchases across two months and businesses; filter, page, and open one.

**Acceptance Scenarios**:

1. **Given** purchases, **When** the tab loads, **Then** it lists this month's purchases newest
   first, 50 per page.
2. **Given** a code typed in the filter, **When** applied, **Then** only that code's purchases show,
   across months.
3. **Given** a purchase in the list, **When** staff open it, **Then** the same detail as the invoice
   review shows, with its review state.

---

### User Story 6 - Reach seven destinations on any screen (Priority: P3)

The admin menu shows Resumen, Comercios, Souvenirs, Compras, Cobros, Pagos a hosts and Cuentas in
the sidebar. On phones the bottom bar shows Resumen, Comercios, Compras and «Más», which opens the
other four.

**Why this priority**: It is the frame for the two new pages; it ships with them.

**Independent Test**: Open the admin portal at 390 and 1280 px and reach every destination.

**Acceptance Scenarios**:

1. **Given** a desktop width, **When** any admin page loads, **Then** the sidebar lists the seven
   destinations in the plan's order with the current one marked.
2. **Given** a phone width, **When** staff tap «Más», **Then** a menu lists Souvenirs, Cobros, Pagos
   a hosts and Cuentas, and is reachable and closable by keyboard.
3. **Given** `/es/admin`, **When** staff open it, **Then** «Resumen» shows (today it redirects to
   Comercios).

---

### Edge Cases

- A month with no purchases: the tiles show 0 and ₡0, the bars read «Todavía no hay compras este
  mes», and the split line is hidden.
- A purchase made on the last evening of a month and received the next morning counts in the month
  of its device time, as the provider panel shows it; «Llegó tarde» marks it.
- A cancelled purchase counts in no sum, no heavy-use rule and no review list; «Todas las compras»
  shows it as «Anulada».
- A corrected purchase counts with its current amount.
- A purchase whose location was purged (after 12 months) reads «Ubicación borrada (más de 12
  meses)».
- A business with no owner access, or whose owners have no email: «Pedir aclaración» says «Este
  comercio no tiene a quién escribir» and changes nothing.
- The clarification email is queued like every other email and retried by the delivery job; the
  purchase shows «Aclaración pedida» once the request is saved.
- Two staff review the same item at once: the second gets «Ya lo revisó <name>» and sees the
  current state.
- A warning on a business that left the network or a code whose stay was deleted: it is still listed
  and reviewable, with «Comercio fuera de la red» or «Código borrado».
- «Levantar pausa» on a business that is no longer paused: «Este comercio ya no está en pausa», and
  nothing changes.
- Queued purchases that arrive in a burst: the heavy-use rules count by device time, so a burst of
  late arrivals does not raise «2 compras en 10 minutos» unless they were made within 10 minutes.
- A demo purchase raises warnings like a real one; they carry the business's «Demo» label and are
  hidden while «Incluir demostración» is off.
- More than 500 open items in a tab: the list pages them, and the tab label shows the full count.

## Requirements *(mandatory)*

### Functional Requirements

**A1 Resumen**

- **FR-001**: `/{locale}/admin` MUST show «Resumen» to staff and the not-found answer to anyone else,
  as every admin page does.
- **FR-002**: The month MUST be a Costa Rica calendar month, the current one by default, with a
  selector for the previous 12 months. The subtitle MUST read «La red · <mes año>» and, for the
  current month, «, al día N».
- **FR-003**: The tiles MUST show, for the chosen month: Compras del mes (live purchases whose device
  time falls in it), Ventas en la red (the sum of their totals), Comisiones (the sum of their host
  and Guidesk commissions) and Comercios en la red («A de B»: active businesses out of all
  businesses that are not out of the network, today).
- **FR-004**: «Pendientes» MUST show, as of now and regardless of the month chosen: Cobros vencidos
  (overdue statements, their count and total, linking to Cobros), Avisos de códigos (open warnings),
  Facturas por revisar (purchases to review, with how many are flagged), ¿Falta una compra? (pending
  reports) and Comercios que no registran (FR-020), each linking to its A4 tab or page. An item with
  a count of 0 MUST read «Nada pendiente» and stay listed.
- **FR-005**: «Ventas por comercio» MUST show bars for the four businesses with the most sales in the
  month, each with its name and amount in text, and one «Otros N comercios» bar with the rest's
  total when there are more.
- **FR-006**: A line MUST read «Para hosts ₡X · Guidesk ₡Y antes del costo de los canjes» with the
  month's sums of the host and Guidesk commissions.
- **FR-007**: Every number in A1 and A4 MUST exclude demo businesses and their purchases unless
  «Incluir demostración» is on, as in Cobros.

**A4 Compras y auditoría: frame**

- **FR-008**: `/{locale}/admin/purchases` MUST show four tabs as a segmented control: Avisos (N),
  Facturas por revisar (N), ¿Falta una compra? (N) and Todas las compras, each with its own route
  (`/warnings`, `/invoices`, `/missing`, `/all`); `/admin/purchases` opens «Avisos».
- **FR-009**: On desktop (from 1024 px) a tab with a selected item MUST show the list and the item
  side by side; on phones the item opens as its own page with a back link to the list.

**Warnings**

- **FR-010**: The system MUST raise a «6 compras en un día» warning when a code reaches its sixth live
  purchase within one Costa Rica calendar day by device time, at most one per code and day.
- **FR-011**: The system MUST raise a «16 compras en la validez» warning when a code reaches its
  sixteenth live purchase within its validity, at most one per code.
- **FR-012**: The system MUST raise a «2 compras en el mismo comercio en 10 minutos» warning when a
  code's purchase at a business has a device time within 10 minutes of the same code's previous
  live purchase at that business, at most one per code, business and day.
- **FR-013**: The rules MUST run when a purchase is registered, whether it arrives at once or from the
  offline queue, and MUST NOT block, delay or change the purchase, the code or its points.
- **FR-014**: The warnings tab MUST list open warnings newest first, all rules included (the three
  above and spec 029's: business paused, access locked, points shortfall, odd device time), each
  with the rule in words, the masked code, the businesses, the time and «Ver compras ›», and a
  «Revisados» filter that lists reviewed ones with their note, reviewer and time.
- **FR-015**: «Marcar revisado» MUST require a note of 1 to 500 characters and MUST record who
  reviewed and when. A reviewed warning MUST NOT reopen.
- **FR-016**: «Levantar pausa» MUST show on a «Comercio en pausa» warning while the business is
  paused, MUST require a passkey check within the last 10 minutes, and MUST lift the pause at once.

**Invoices**

- **FR-017**: Every purchase MUST start as «Por revisar». The list MUST put first the flagged ones: a
  location away from the business (FR-018), «Llegó tarde» (FR-019), an odd device time, or an open
  warning on its code.
- **FR-018**: A purchase MUST read «En el comercio» when its distance to the business's pin, minus its
  reported accuracy, is at most 150 m, and «Lejos del comercio (N m)» otherwise. Staff MUST see the
  distance, never the coordinates.
- **FR-019**: A purchase MUST carry «Llegó tarde» when it was received more than 2 hours after its
  device time, and the detail MUST show both times.
- **FR-020**: «Comercios que no registran» MUST list, for the current month, businesses with 3 or
  more valid validations that did not become a purchase within 24 hours, or with 1 or more
  confirmed bookings, already over, without a purchase, each with «N validados y M reservas sin
  compra».
- **FR-021**: The invoice detail MUST show the business, the masked code, the device time, the
  amount, «Monto en la foto ₡…» for staff to compare, the location line, the arrival line when late,
  and the photo through a link that expires within minutes, viewable at full size.
- **FR-022**: «Factura correcta» MUST mark the purchase reviewed with who and when.
- **FR-023**: «Pedir aclaración» MUST require a question of 1 to 500 characters, MUST email each
  owner of the business in their language with the purchase's date, amount, masked code and the
  question and Guidesk's contact address for the answer, and MUST mark the purchase «Aclaración
  pedida» with who and when. Staff MAY then mark it «Factura correcta».
- **FR-024**: An invoice photo MUST be kept while its purchase is «Aclaración pedida», as it is kept
  while an open warning names it.

**Missing-purchase reports**

- **FR-025**: The tab MUST list pending reports oldest first with the business, the date, the
  approximate amount, the guest's note, the masked code and «Ver compras del código ›»,
  and a «Revisados» filter.
- **FR-026**: «Marcar revisado» MUST require a note of 1 to 500 characters and record who and when.
  Nothing the guest can read MUST carry the staff note. (The guide lists no past reports today, so
  a guest does not see a report's state; showing it is a follow-up for the founder, see
  Assumptions.)

**All purchases**

- **FR-027**: The tab MUST list purchases newest first by device time, 50 per page, filtered by month
  (default the current one), business or code; a code filter MUST span every month.
- **FR-028**: Each row MUST show the business, the masked code, the amount, the commission, the device
  time, «Llegó tarde» when it applies, its state (registrada, corregida, anulada) and its review
  state, and open the FR-021 detail.

**Frame, log and access**

- **FR-029**: The admin menu MUST list Resumen, Comercios, Souvenirs, Compras, Cobros, Pagos a hosts
  and Cuentas in that order; the phone bar MUST show Resumen, Comercios, Compras and «Más», which
  opens the other four.
- **FR-030**: Every staff write in this spec (warning reviewed, pause lifted, invoice correct,
  clarification asked, report reviewed) MUST be recorded in the admin log in the same transaction,
  with who, when, what and the before and after state.
- **FR-031**: Every read and write in this spec MUST be refused to anyone who is not staff, on the
  server and in the database.
- **FR-032**: Codes MUST be shown masked everywhere in A1 and A4 except the code filter's own input
  and «Ver compras ›» results for the code staff asked for.
- **FR-033**: Every text MUST exist in Spanish and English, and every page MUST meet WCAG 2.2 AA at
  390 and 1280 px.

### Key Entities

- **Purchase** (spec 029): gains an invoice review state («Por revisar», «Factura correcta»,
  «Aclaración pedida»), who set it, when, and the clarification's question. Its location check and
  late flag are computed, not stored.
- **Audit warning** (spec 029): gains three rules (heavy day, heavy validity, same business within
  10 minutes); its existing review fields (status, reviewer, time, note) start being written.
- **Missing-purchase report** (spec 028): gains who reviewed it, when, and the staff note.
- **Admin log entry** (spec 027): new actions for the five staff writes above.
- **Clarification email**: one per owner of the business, in their language.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A staff member can tell what needs them from «Resumen» alone, without opening another
  page, and reach any pending item in one tap.
- **SC-002**: A1's purchase count, sales and commissions for a month equal the sums over that month's
  rows in «Todas las compras».
- **SC-003**: A staff member can review an invoice (open it, compare the photo, choose an outcome) in
  under 30 seconds.
- **SC-004**: Every heavy-use pattern in the test suite raises exactly one warning, and no purchase
  is slowed or refused because of a rule.
- **SC-005**: 100 % of staff writes in this spec appear in the admin log with the before and after
  state.
- **SC-006**: Non-staff accounts get the not-found answer on every A1 and A4 page and endpoint.
- **SC-007**: A1 and A4 pass the automated accessibility check with no violations at 390 and 1280 px,
  and every portal route stays within the bundle budget.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **Spoofing**: a host or business account reaching the admin pages or endpoints.
- **Tampering**: a non-staff session closing warnings or marking invoices correct to hide fraud;
  staff editing a review after the fact.
- **Repudiation**: a staff member denying they closed a warning or lifted a pause.
- **Information disclosure**: purchase locations, invoice photos and codes leaking beyond staff;
  photo links that live long enough to be shared; business emails exposed through the clarification
  path.
- **Denial of service**: heavy-use rules slowing down purchase registration at the till.
- **Elevation of privilege**: lifting a business pause without a fresh passkey.

### Controls Applied

- Staff-only access on every route through the admin guard (not-found for others) and in the
  database through staff-only policies; the database grants staff updates on the review fields
  only.
- «Levantar pausa» needs a passkey check within 10 minutes, like other access writes.
- Every staff write is logged in the same transaction in the append-only admin log.
- A reviewed warning cannot reopen, and a reviewed report cannot be edited.
- Locations are shown as a distance only; codes are masked; invoice photos are served through
  short-lived signed links.
- The clarification email goes only to the business's own owner accesses, built on the server; staff
  never type an address.
- The heavy-use rules run inside the purchase's own write with indexed lookups, and never change the
  purchase.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: A host or business session calling any A1 or A4 endpoint gets the not-found answer,
  and a direct database update of a warning, an invoice review or a report by a non-staff session
  is refused.
- **AC-SEC-002**: «Levantar pausa» without a passkey check in the last 10 minutes is refused and
  changes nothing.
- **AC-SEC-003**: No A1 or A4 response contains a purchase's coordinates, a full code (outside the
  code filter), or a photo link valid for more than 15 minutes (the media links' lifetime).
- **AC-SEC-004**: A clarification for a purchase cannot be sent to any address other than the
  business's owner accesses.
- **AC-SEC-005**: Every staff write leaves exactly one admin log entry, even when the write fails
  halfway and rolls back (then none).

### Official Channels and Optional Guide

No platform integration is added. The guide and the guest's access to the property are unchanged;
Benefits stays optional.

## Assumptions

- All businesses are in Costa Rica; months and days are Costa Rica time.
- The heavy-use thresholds are the plan's (more than 5 a day, more than 15 in a validity, 2 at one
  business within 10 minutes); warnings only warn.
- The 2-hour «Llegó tarde» threshold is the one proposed in Q11 and accepted with the offline queue.
- Guidesk's contact address for business questions is the one the provider panel already shows.
- Staff are few (the founding team); lists page at 50 and the review flows need no assignment.
- Staff corrections of purchases and reversals of redemptions are 033b (founder-confirmed
  2026-12-15).
- The guide shows no list of a guest's past reports, only the form and «Lo revisamos» once sent
  (spec 028). This spec does not add one. The founder decided on 2026-12-15 that G6 «Mis puntos»
  shows no «Enviado»/«Revisado» list for now; it is revisited only if guests ask.
- The demo network's purchases (spec 031b) appear in A1 and A4 with «Incluir demostración» on, so
  the pages can be checked on staging without real data.
