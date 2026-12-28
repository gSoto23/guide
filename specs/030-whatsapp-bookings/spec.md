# Feature Specification: WhatsApp bookings

**Feature Branch**: `030-whatsapp-bookings`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "030 WhatsApp bookings (n11 of docs/plans/commission-network-implementation.md
§4, §5, §6, §7; UI plan docs/plans/commission-network-ui-integration.md G5 items 6 and 10, G7 «Mis
pedidos y reservas», G9 Reservar en un comercio, P6 Reservas, the A2 booking fields and the A4 audit
line; conflicts C1, C3, C4, C18, C19; question Q19). A guest with the stay link books at a network
business through WhatsApp with their Benefits code; the business answers in its panel; the guest
sees the answer in the guide; staff can see confirmed bookings that ended without a purchase."

## Overview

Some network businesses take bookings: a table at a soda, a seat on a tour, a slot at a spa. Today a
guest who wants one must find the business's number and explain the discount. This spec lets a
guest with the stay link book from the business's page in the guide. Guidesk saves the booking,
then opens WhatsApp on the guest's phone with a message to the business that is already written:
the date, the time, the people, the guest's note, the Benefits code and a link for the business.
The guest sends it from their own WhatsApp; Guidesk sends nothing and never stores the guest's
number.

The business opens that link, signs in to its panel (spec 029) if needed, and answers: confirm,
propose another time, or decline. The guest sees the answer in the guide under «Mis pedidos y
reservas». After the booking time, the business says whether the guest came, which leads to
registering the purchase, or that they did not come. Confirmed bookings that end without a purchase
are kept for the staff audit (A4, spec 033).

The business's booking settings (bookings on or off, the WhatsApp number, whether it asks the time
and the number of people) already exist in the admin portal (A2, spec 027). This spec uses them.

No WhatsApp Business API, Meta account, phone number of Guidesk's own or paid service is involved:
the links are plain `wa.me` links, as for extras requests (spec 026).

## Clarifications

### Session 2026-12-10

- **Founder answers (2026-12-10, through the coordinator).** R1–R5 were sent on 2026-12-10 (R5
  found while planning) and answered the same day, together with the WhatsApp glyph. The
  requirements and scenarios below are written to these answers.
  - **R1**, guest actions on a proposed time: «Aceptar, rechazar, cancelar». In the guest's list
    the guest accepts the proposed time (the booking becomes confirmed) or rejects it, and can
    cancel their own booking before its time, all with the stay link (FR-018, FR-019).
  - **R2**, registering a past booking after the code ended: «Hasta 24 h después». «Vinieron:
    registrar» is allowed up to 24 hours after the booking time, only for a confirmed booking. It
    is a named exception to SEC-23, recorded as a distinct booking validation for the audit
    (FR-022).
  - **R3**, limits against abuse: «Sin límite». There is no business-rule cap on open bookings per
    code or per business per day. The generic API rate limits (SEC-31) stay (FR-008, FR-030).
  - **R4**, confirmed bookings without a purchase before A4 exists (spec 033): «Conteo del mes».
    They are stored, and the business detail in the admin portal shows this month's count; the
    full list comes with spec 033 (FR-025).
  - **R5**, where bookings show: «En Beneficios si no hay Extras». A house with extras keeps the
    merged list in Extras as «Mis pedidos y reservas» (G7). A house without extras shows the
    guest's bookings in Benefits as «Mis reservas» (FR-016).
  - **The WhatsApp glyph**: «Lo descargo yo». The founder downloads Meta's official WhatsApp SVG,
    accepting Meta's brand terms, and the coordinator passes its file path. Nothing is downloaded
    for it here. Only that SVG is copied into the repository, checked against Meta's usage rules
    (clear space, color, no modification), and shown next to the label (FR-001). The file came
    with the 026 follow-up (#91), and 030 uses it on its two booking buttons.
- Decided by the security model (plan §7.1), not asked: owners and cashiers both answer bookings; a
  guest with only the property link cannot book.

### Session 2026-12-27

- Founder decision (2026-12-27, through the coordinator; spec 028 FR-003 as amended): a code is
  valid from its creation to the end of the day 30 days after checkout, so bookings no longer wait
  for the stay. The allowed dates run from today, in the business's time zone, to the code's last
  day (checkout + 30), before the guest arrives too, in the guest's form, in the API and in the
  business's «Proponer otra hora». Until then the first day was the check-in day. A stay session
  keeps bookings after its guide closes, until the code's last day
  ([ADR-0017](../../docs/architecture/adr/0017-two-access-windows-on-a-stay-link.md)). This changes
  US1 scenarios 1 and 2, US2 scenario 4, FR-005 and FR-013.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A guest books through WhatsApp (Priority: P1)

A guest staying at a house in the network opens the stay link, goes to Benefits and opens a
business that takes bookings. They tap «Reservar por WhatsApp», pick a date while their code is
valid, a time within the business's hours, the number of people and a short note, and tap «Abrir
WhatsApp». WhatsApp opens with a message to the business already written. They send it.

**Why this priority**: The booking is the new way a guest reaches a business before they arrive; it
brings visits (and commission) that the walk-in flow does not. Everything else in this spec answers
or follows a booking.

**Independent Test**: With a test stay, a pinned house and a business with bookings on, open the
stay link, book, and check that a pending booking exists and that the WhatsApp link goes to the
business's number with the date, time, people, note, code and booking link, and no guest name.

**Acceptance Scenarios**:

1. **Given** a business with bookings on, **When** a guest with the stay link opens its page while
   the code is valid (before arrival too; amended 2026-12-27), **Then** they see «Reservar por
   WhatsApp» in WhatsApp's dark green with a white label (the logo waits on spec 026's follow-up),
   and the line «Se reserva mientras tu código vale».
2. **Given** the booking form, **When** the guest picks the date, **Then** only dates from today to
   the code's last valid day on which the business is open are offered, with «Hasta el {fecha},
   mientras tu código vale»; before arrival the first date is still today, not the check-in day
   (amended 2026-12-27).
3. **Given** a business that asks the time, **When** the guest picks a date, **Then** the times are
   that day's opening hours in 15-minute steps, and today's times start at least 30 minutes from
   now.
4. **Given** a business that asks the number of people, **When** the guest sets it, **Then** a − / +
   stepper goes from 1 to 20.
5. **Given** a filled form, **When** the guest taps «Abrir WhatsApp», **Then** Guidesk saves a pending
   booking first and then opens WhatsApp to the business's number with the message in the guide's
   language: date, time (if asked), people (if asked), the note, the code and the booking link. The
   message has no guest name and no guide link.
6. **Given** the form, **When** the guest reads it before sending, **Then** it says «Se abre un
   mensaje ya escrito al comercio. Queda pendiente hasta que lo confirme» and «El comercio verá tu
   número de WhatsApp».
7. **Given** a browser without script, **When** the guest opens the booking page and submits it,
   **Then** the same booking is saved and the browser goes to WhatsApp; with script, the form opens
   as a bottom sheet on phones and a centered dialog on desktop over the business page.
8. **Given** the property link during the stay, **When** a guest opens a business that takes
   bookings, **Then** instead of the button they see that bookings are made with the stay link, and
   the booking page refuses without saving anything.

---

### User Story 2 - The business answers the booking (Priority: P1)

The business receives the WhatsApp message on its phone and taps the booking link. The panel opens
the booking (after signing in, if needed): the date, time, people, note, the code and how long it
is valid, and «Sin el nombre del huésped». The owner or cashier taps «Confirmar», proposes another
time, or says «No hay espacio». If nobody answers before the booking time, it becomes «Sin
confirmar».

**Why this priority**: A booking nobody answers is worse than no booking. The answer is what the
guest needs to plan their day, and it is the record Guidesk keeps.

**Independent Test**: Create a pending booking, open its link signed out, sign in as an access of
that business, land on the booking and confirm it; repeat with «Proponer otra hora» and «No hay
espacio»; let one pass its time unanswered and see «Sin confirmar».

**Acceptance Scenarios**:

1. **Given** a booking link and a phone not signed in to the panel, **When** the business opens it,
   **Then** it signs in and lands on that booking.
2. **Given** a signed-in access of the booking's business (owner or cashier), **When** it opens the
   booking, **Then** it sees «Reserva nueva · Llegó por WhatsApp hoy a las {hora}», the date, time,
   people, note, the code with «Vale hasta», and «Sin el nombre del huésped», never the guest's name
   or guide link.
3. **Given** a pending booking, **When** the access taps «Confirmar», **Then** the booking is
   confirmed, the access and time are recorded, and the panel says «El huésped ve tu respuesta en su
   guía».
4. **Given** a pending booking, **When** the access opens «Proponer otra hora» and picks a date and
   time from today to the code's last day (before the guest arrives too; amended 2026-12-27),
   **Then** the booking shows «Propuesta: {hora}» to both sides.
5. **Given** a pending booking, **When** the access taps «No hay espacio», **Then** the booking is
   declined and the guest sees it without red, with the reason.
6. **Given** a pending or proposed booking whose time has passed with no answer, **When** anyone
   opens it, **Then** it shows «Sin confirmar» and can no longer be confirmed.
7. **Given** an access of another business, or any signed-in account without an access to that
   business, **When** it opens the booking link, **Then** it sees "not found" and learns nothing about
   the booking.
8. **Given** the Reservas tab, **When** the business opens it, **Then** it sees «Por responder (n)»
   with «Responder ›», «Próximas» (confirmed, and proposals waiting for the guest), and «Pasadas sin
   compra», with the count of bookings to answer on the tab itself.

---

### User Story 3 - The guest sees the answer and acts on it (Priority: P2)

The guest opens their stay link later and finds, in Extras under «Mis pedidos y reservas», each of
their bookings next to their host requests, with its status; in a house without extras, their
bookings show in Benefits as «Mis reservas» (R5). A proposed time can be accepted or rejected, and
a booking can be cancelled before its time (R1).

**Why this priority**: Without it the guest only learns the answer if the business also writes
back on WhatsApp. It is P2 because the WhatsApp conversation already exists as a fallback.

**Independent Test**: Make bookings in each status, open «Mis pedidos y reservas» with the stay link,
check each status text and tone, accept a proposal, decline another, and cancel a confirmed booking;
in a house without extras, find the same bookings in Benefits as «Mis reservas».

**Acceptance Scenarios**:

1. **Given** a guest with bookings, **When** they open «Mis pedidos y reservas» with the stay link,
   **Then** they see each booking with the business, date, time, people and status: «Pendiente»,
   «Confirmada», «Propuesta: {hora}», «No hay espacio», «Sin confirmar», «Cancelada», «Fuiste» or
   «Pasada»; statuses use the tones by meaning (waiting, done, closed), with text, and a decline is
   neutral with its reason.
2. **Given** a proposal, **When** the guest taps «Aceptar {hora}» before that time, **Then** the
   booking is confirmed at the proposed time; **When** they tap «No me sirve», **Then** it is closed
   as cancelled by the guest.
3. **Given** a pending, proposed or confirmed booking whose time has not passed, **When** the guest
   taps «Cancelar reserva» and confirms, **Then** it is cancelled and the business sees it as
   cancelled.
4. **Given** the property link, **When** someone opens Extras, **Then** no bookings are listed, as
   for host requests.
5. **Given** the old title «Mis pedidos», **When** the guide shows the list, **Then** it reads «Mis
   pedidos y reservas» in Spanish and «My requests and bookings» in English.
6. **Given** a house without extras, **When** the stay-link guest opens Benefits, **Then** their
   bookings show there under «Mis reservas» («My bookings»), with the same statuses and actions,
   and no Extras tab appears.

---

### User Story 4 - After the time: they came, or they did not (Priority: P2)

After the booking time, a confirmed booking with no purchase waits under «Pasadas sin compra». The
business taps «Vinieron: registrar», which opens the purchase form of spec 029 for the booking's
code, or «No llegaron». A purchase registered the normal way for the same code at that business on
the booking's day counts too.

**Why this priority**: It turns bookings into registered purchases (the revenue event) and gives
the audit a clean signal. The walk-in flow already registers purchases, so this is P2.

**Independent Test**: Confirm a booking, move past its time, register through «Vinieron:
registrar» with a photo and location, and see the booking as «Fuiste» for the guest and the
purchase in Compras; mark another «No llegaron»; register a third through the normal validation on
the same day and see it leave «Pasadas sin compra».

**Acceptance Scenarios**:

1. **Given** a confirmed booking whose time has passed with no purchase, **When** the business opens
   the tab, **Then** it is under «Pasadas sin compra» as «Confirmada, sin compra registrada» with
   «Vinieron: registrar» and «No llegaron».
2. **Given** that booking, **When** the access taps «Vinieron: registrar», **Then** a validation of
   the booking's code is recorded and the purchase form opens; it needs the location like any
   purchase (C18); once registered, the purchase is tied to the booking and the booking reads
   «Fuiste» to the guest.
3. **Given** a confirmed booking on the code's last day, **When** the business registers it the next
   morning, within 24 hours of the booking time, **Then** it is accepted even though the code has
   ended, and the validation is recorded as a booking validation, the named exception to SEC-23;
   after 24 hours it is refused.
4. **Given** that booking, **When** the access taps «No llegaron», **Then** it is closed as a no-show
   and the guest sees «Pasada».
5. **Given** a confirmed booking, **When** the business validates the same code at the till on the
   booking's day, **Then** the validation result shows «Reserva aquí: hoy {hora}», and registering
   the purchase ties it to the booking.
6. **Given** a booking marked «No llegaron», **When** the business registers a purchase for that
   code at that business later the same day, **Then** the purchase still ties to the booking and it
   reads «Fuiste».

---

### User Story 5 - Staff see confirmed bookings without a purchase (Priority: P3)

Staff need to know when a business confirms bookings that never turn into purchases: it may mean
purchases are not being registered. Each confirmed booking whose time passed with no purchase is
stored as such, and the business's detail in the admin portal shows this month's count (R4). The
full list belongs to A4 in spec 033.

**Why this priority**: It feeds the audit, which comes in spec 033; this spec only has to keep the
signal and show its size.

**Independent Test**: Confirm two bookings for a business, let them pass with no purchase (one
marked «No llegaron», one left alone), and see «2 reservas confirmadas sin compra este mes» on
that business's detail in A2.

**Acceptance Scenarios**:

1. **Given** confirmed bookings of a business whose time passed with no purchase this month, **When**
   staff open the business detail, **Then** they see the month's count, which counts both the ones
   marked «No llegaron» and the ones left unanswered after the time.
2. **Given** a confirmed booking that later got a purchase, **When** staff look, **Then** it is not
   counted.

---

### Edge Cases

- The code is revoked (the stay is cancelled) after a booking: open bookings become «Cancelada»
  with the reason that the stay changed; the business sees them cancelled, and the booking link no
  longer allows any action.
- The code is extended (spec 028 US6): later dates become available, and existing bookings stay as
  they are.
- The business turns bookings off while some are open: no new bookings, and open ones can still be
  answered and closed.
- The business is removed from the network or warned (spec 027): removed means no new bookings and
  its open bookings become «Cancelada»; warned changes nothing.
- The business changes its hours after a booking: existing bookings stay; only new ones follow the
  new hours.
- A day whose hours cross midnight: the times after midnight belong to that opening, and the booking
  date is the day the opening starts.
- The guest edits the prefilled message in WhatsApp (another time, another code): the panel shows the
  booking as saved in Guidesk, which is the record; the message text is not trusted.
- The guest taps «Abrir WhatsApp» twice: the second tap reuses the booking just saved instead of
  making another.
- The guest never sends the message: the booking stays pending and becomes «Sin confirmar» at its
  time, and the guest can cancel it before then.
- One stay makes many bookings: there is no cap on open bookings per code or per business per day
  (R3); only the rate limits refuse a flood, with their message.
- The business proposes a time and the guest does nothing: at the proposed time the booking becomes
  «Sin confirmar».
- Two accesses of the same business answer at the same moment: one answer wins; the other sees the
  booking as already answered.
- A business without WhatsApp-capable number: bookings cannot be turned on without a number (spec
  027's rule); the guide never shows the button for it.
- The guest has no WhatsApp: the link opens WhatsApp's own page, which explains it; the booking stays
  pending until its time or a cancel.
- The booking link is shared outside the business: without a signed-in access of that business it
  shows nothing.
- Daylight saving: Costa Rica has none, and times are in the business's zone's time zone.

## Requirements *(mandatory)*

### Functional Requirements

**Guest: booking (G5, G9)**

- **FR-001**: A business page in the guide MUST show «Reservar por WhatsApp» only when the business
  has bookings on, the page is opened with the stay link, and the stay's code is valid today. It
  MUST be the WhatsApp button of C4 and Q19: WhatsApp's dark green `#008069`, a white label,
  `#075E54` when pressed. The glyph is Meta's official WhatsApp SVG, which the founder downloads
  (accepting Meta's brand terms): copied unchanged, with its clear space and colors, next to the
  label (the 026 follow-up added it, ADR-0011). The page MUST also show «Se reserva mientras tu código vale».
- **FR-002**: With the property link, a business that takes bookings MUST show that bookings are
  made with the stay link, and no booking button.
- **FR-003**: The booking form MUST live at its own address under the business page and work
  without script; with script it MUST open as a bottom sheet on phones and a dialog on desktop
  over the business page (C19).
- **FR-004**: The form MUST show the business name, «Por WhatsApp, con tu código», the offer and the
  code, then Fecha, Hora (only if the business asks the time), Personas (only if it asks the number
  of people, 1 to 20, with a − / + stepper), «Nota para el comercio» (optional, up to 300
  characters; the field says not to include contact details), and «Abrir WhatsApp» as the main
  action.
- **FR-005** (amended 2026-12-27): Dates MUST be limited to today, in the business's time zone,
  through the code's last valid day (checkout + 30), before arrival too (until 2026-12-27 the first
  day was the check-in day), and to days on which the business has opening hours; times MUST be
  that day's opening hours in 15-minute steps, and today's times MUST start at least 30 minutes
  from now, in the business's time zone.
- **FR-006**: On submit, the server MUST check the stay link, the code, the business's booking
  settings, the date and time, and the rate limits, then save a pending booking, and only then return
  the WhatsApp link. A repeated submit of the same form within a short time MUST return the same
  booking.
- **FR-007**: The WhatsApp link MUST go to the business's booking number with a message in the
  guide's language (Spanish or English) carrying the business name, the date, the time and people
  when asked, the note, the code, and the booking link for the business. It MUST NOT carry the
  guest's name, the guide link or the stay link.
- **FR-008**: There MUST be no business-rule cap on open bookings per code or per business per day
  (R3). Only the rate limits of FR-030 refuse a flood of bookings.
- **FR-009**: The form MUST say «Se abre un mensaje ya escrito al comercio. Queda pendiente hasta
  que lo confirme», «El comercio verá tu número de WhatsApp» and where the bookings show: «Tus
  reservas: Extras › Mis pedidos y reservas», or «Tus reservas: Beneficios › Mis reservas» in a
  house without extras (R5).

**Business: answering (P6)**

- **FR-010**: The provider panel MUST add a «Reservas» tab, with the count of bookings to answer on
  the tab, and the booking pages; the tab MUST list «Por responder», «Próximas» (confirmed, and
  proposals waiting for the guest) and «Pasadas sin compra», for the business currently selected.
- **FR-011**: The booking link MUST be unguessable and reveal nothing on its own. Opened in a
  browser that is not signed in, it MUST go through the panel sign-in and return to the booking.
  Opened by anyone who is not a signed-in access of that business, it MUST answer "not found".
- **FR-012**: A booking page MUST show when it arrived, the date, the time and people when asked,
  the note, the code with its «Vale hasta», and «Sin el nombre del huésped». It MUST never show the
  guest's name, the stay, the house or the guide link.
- **FR-013**: Owners and cashiers MUST both be able to act on bookings (plan §7.1). On a pending
  booking they MUST be able to «Confirmar» (main action), «Proponer otra hora» (a sheet with a date
  and time from today to the code's last day, before the guest arrives too; amended 2026-12-27) and
  «No hay espacio» (a quiet danger action). Each answer MUST record the access and the time, and
  the page MUST say «El huésped ve tu respuesta en su guía» and «Si no respondes antes de la hora,
  queda como sin confirmar».
- **FR-014**: A pending or proposed booking whose time passes without an answer MUST become «Sin
  confirmar» and accept no further answers.
- **FR-015**: When two answers race, the first MUST win and the second MUST be told the booking was
  already answered, showing its current status.

**Guest: status (G7)**

- **FR-016**: «Mis pedidos» MUST become «Mis pedidos y reservas» / «My requests and bookings» and list
  host requests and business bookings together, newest first, only with the stay link. In a house
  without extras, the guest's bookings MUST show in Benefits as «Mis reservas» / «My bookings»
  instead (R5).
- **FR-017**: Each booking MUST show the business, date, time and people when asked, and one status:
  «Pendiente», «Confirmada», «Propuesta: {hora}», «No hay espacio», «Sin confirmar», «Cancelada»,
  «Fuiste» or «Pasada», with the tone by meaning (C3) and text always; a decline MUST be neutral
  with its reason, never red.
- **FR-018**: On a proposal whose time has not passed, the guest MUST be able to «Aceptar {hora}»
  (the booking becomes confirmed at that time) or «No me sirve» (it is closed as cancelled) (R1).
- **FR-019**: Before a booking's time, the guest MUST be able to cancel a pending, proposed or
  confirmed booking, after a confirmation step (R1).

**After the time (P6, P2)**

- **FR-020**: A confirmed booking whose time has passed with no purchase tied to it MUST appear under
  «Pasadas sin compra» with «Vinieron: registrar» and «No llegaron».
- **FR-021**: «Vinieron: registrar» MUST record a validation of the booking's code for that business
  and open spec 029's purchase form, with the same rules (photo, location required, one purchase
  per validation, correction window). The purchase MUST be tied to the booking.
- **FR-022**: A confirmed booking MUST be registrable up to 24 hours after its time even if the code
  ended in between; that validation MUST be recorded with its own result so the audit can tell it
  apart: it is the one named exception to SEC-23 (R2). After 24 hours, registering from the
  booking MUST be refused.
- **FR-023**: «No llegaron» MUST close the booking as a no-show. A purchase registered for that code
  at that business later on the booking's day MUST still tie to it and change it to came.
- **FR-024**: When a code with a confirmed booking at this business today is validated at the till,
  the result MUST show «Reserva aquí: hoy {hora}», and the purchase registered from that validation
  MUST tie to the booking.

**Staff (A2, A4)**

- **FR-025**: A confirmed booking whose time has passed with no purchase tied to it MUST be counted
  as "confirmed without a purchase", whether it was marked «No llegaron» or left alone. The business
  detail in the admin portal MUST show the current month's count (R4).
- **FR-026**: Staff MUST be able to read bookings for the audit; the A4 list itself is spec 033.

**Life cycle and links to other specs**

- **FR-027**: When a code is revoked, its open bookings MUST become «Cancelada» with the reason that
  the stay changed. When a business is removed from the network, its open bookings MUST become
  «Cancelada» and no new ones can be made. Turning bookings off MUST stop new bookings only.
- **FR-028**: Booking statuses MUST be: pending, confirmed, proposed, declined, unconfirmed,
  cancelled, came and no_show; each change MUST be recorded with who made it (guest, an access,
  the system) and when.

**Privacy, security and quality**

- **FR-029**: Guidesk MUST NOT store or receive the guest's WhatsApp number, and MUST NOT send any
  WhatsApp message itself. Only `wa.me` links are used; the glyph, once the founder's file
  arrives, is that official SVG, self-hosted and unchanged (ADR-0011).
- **FR-030**: Booking creation MUST be rate-limited per stay link and per code, and the booking link
  per address and per access; limits MUST answer with a clear message and no detail of the
  booking.
- **FR-031**: Every booking read and write MUST be checked by role and tenant at the API and by
  row-level security in the database: guest with the stay link (own bookings only), guest with the
  property link (none), owner and cashier (their business only), another business (none), host
  (none), staff (read for the audit). The stay-link guest's limit is checked at the API only: guest
  routes use the system handle after the stay-link check (research D14), as missing-purchase reports
  do, so the database limits every other role.
- **FR-032**: Booking notes MUST stay out of logs, analytics and the assistant's context. A booking
  and its events MUST be deleted 12 months after the booking date (the retention set for bookings
  in `docs/architecture/security.md`); a purchase that came from it keeps its own data and loses
  only the link.
- **FR-033**: All new text MUST exist in Spanish and English; the guide pages and the panel pages
  MUST meet WCAG 2.2 AA, including focus moving into the sheet and the dialog and back, and 44 px
  touch targets.
- **FR-034**: The guide and portal per-route size budgets MUST hold; the panel's new routes get
  budgets of their own.
- **FR-035**: Text that this spec replaces (the old «Mis pedidos» strings) and any code made unused
  MUST be removed in the same change (plan §2.2).

### Key Entities

- **Booking**: one request by a guest to a business, tied to a stay's Benefits code. It has the date,
  the time (if asked), the number of people (if asked), the guest's note, the guide language used
  for the message, an unguessable token for the booking link, the status, a proposed date and time
  when there is one, the purchase it led to (if any), and when it was created. It never holds the
  guest's name or number.
- **Booking event**: each status change, with who made it (the guest, an access of the business, or
  the system) and when; used for the audit and to settle races.
- **Business booking settings** (existing, spec 027): bookings on or off, the WhatsApp number, and
  whether the time and the number of people are asked.
- **Code validation** (existing, spec 029): gains a "booking" result for a validation made from a
  past confirmed booking (R2).
- **Purchase** (existing, spec 029): can point to the booking it came from.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A guest goes from the business page to a WhatsApp message ready to send in under 60
  seconds and at most 6 taps on a phone.
- **SC-002**: A business access already signed in goes from the WhatsApp link to a confirmed booking
  in under 15 seconds and 2 taps.
- **SC-003**: No booking message, panel page, log line or analytics event contains a guest's name,
  phone number, stay link or guide link (checked in tests on every surface).
- **SC-004**: Every role in the authorization matrix gets exactly the access in FR-031, with a
  passing test per role and per action.
- **SC-005**: Every pending or proposed booking whose time has passed shows «Sin confirmar» to both
  sides within 1 minute of that time.
- **SC-006**: Every confirmed booking whose time has passed with no purchase is counted for the
  audit; a booking that got a purchase is never counted.
- **SC-007**: The new guide and panel pages pass automated accessibility checks with no WCAG 2.2 A
  or AA violations, and each route stays within its size budget.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **S**: Someone guesses or collects booking links to read or answer bookings of a business.
- **S**: A guest with only the property link (for example a later guest, or someone who saw the QR
  in the house) tries to book with the code shown there.
- **T**: The guest edits the prefilled WhatsApp message (another time, another code) to obtain a
  discount or a slot the booking does not say.
- **R**: A business says it never confirmed a booking that the guest relied on.
- **I**: The business learns who the guest is or how to open their guide; the booking note or the
  guest's number ends up in logs.
- **D**: Someone floods a business with fake bookings.
- **E**: An access of another business, a host or a guest acts on a booking that is not theirs.

### Controls Applied

- **SEC-20** (privacy by default): no guest number stored; no name or guide link in the message or
  panel; the note limited and kept out of logs; bookings deleted 12 months after their date (the
  retention already set for bookings in `docs/architecture/security.md`).
- **SEC-28** (authorization per role across tenants): row-level security on bookings and booking
  events by business, plus API checks per role (FR-031), with a test per role and tenant.
- **SEC-30** (booking links): a random token of at least 128 bits; opening it needs a signed-in
  access of the booking's business; every action needs that access; no guest name in the message;
  bookings only on dates while the code is valid.
- **SEC-31** (limits on guest writes): rate limits per guide session, per code and per hashed
  address; length limits on the note; text rendered as text. This spec sets the starting values;
  there is no per-code cap (R3).
- **SEC-01** (two link types): only the stay link books; the property link cannot.
- **SEC-23** (purchase integrity): a purchase from a booking follows a recorded validation, with the
  photo and location. The 24-hour window after the code ends (R2) is the one exception, recorded
  as a booking validation, and SEC-23 is updated to name it.
- **Audit trail**: every status change recorded with the actor and time (FR-028).

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: Given a booking link of business A, when an access of business B, a host, a guest or
  a signed-out browser opens it, then nothing about the booking is shown and no action is allowed.
- **AC-SEC-002**: Given random booking tokens, when someone tries many of them, then every one
  answers "not found" with no timing or content difference, and the rate limit stops the attempts.
- **AC-SEC-003**: Given the property link during a stay, when someone submits the booking form
  directly, then no booking is saved and the answer says to use the stay link.
- **AC-SEC-004**: Given a guest who edits the WhatsApp message, when the business opens the booking
  link, then the panel shows only what was saved, and any action uses the saved booking.
- **AC-SEC-005**: Given a stay link, when someone submits bookings past the rate limit,
  then they are refused with a message and nothing is saved.
- **AC-SEC-006**: Given any booking, when it is shown to the business or written to a log, then it
  contains no guest name, number, stay link or guide link.

### Official Channels and Optional Guide

WhatsApp is reached only through `wa.me` links that open the guest's own app; the WhatsApp button
is the recorded exception C4 (ADR-0011), with Meta's official glyph beside its label. There is no WhatsApp Business API, no scraping
and no automation. Booking is optional and has nothing to do with access to the property. Not
affected otherwise.

## Assumptions

- R1–R5 were answered by the founder on 2026-12-10 (see Clarifications). FR-008, FR-016, FR-018,
  FR-019, FR-022 and FR-025 are written to those answers.
- A business's booking number and settings come from spec 027 and are already validated there (8 to
  15 digits; bookings cannot be on without a number).
- Times are in the business's time zone; all network businesses are in Costa Rica for now.
- The booking link lives on the portal's domain, like the validation link `/v/{code}` of spec 029,
  and reuses its sign-in with a return address.
- Guidesk sends no notification about bookings: the WhatsApp message tells the business, the tab
  count shows what is waiting, and the guest sees answers when they open the guide.
- A business cannot change a confirmed booking itself; if plans change, the two talk on WhatsApp and
  the guest can cancel before the time (R1).
- The guest-facing word for a no-show is the neutral «Pasada», not «No llegaste».

## Out of scope

- WhatsApp Business API, message templates sent by Guidesk, delivery receipts, or any paid channel.
- Reminders before a booking, by any channel.
- Deposits or payments for bookings.
- The A4 list of confirmed bookings without a purchase, with filters and review actions (spec 033).
- Booking from the host portal or by the host on a guest's behalf.
- Changing a confirmed booking's time from the panel.
