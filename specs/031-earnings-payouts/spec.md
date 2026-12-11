# Feature Specification: Earnings and payouts

**Feature Branch**: `031-earnings-payouts`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "031 Earnings and payouts (n6 of docs/plans/commission-network-implementation.md
§4, §5 «031 Earnings and payouts», §6 money tables, §7; ADR-0012; SEC-26, SEC-27; UI plan
docs/plans/commission-network-ui-integration.md H12 Ganancias y datos de pago, P5 «Meses
anteriores», A5 Cobros a comercios, A6 Pagos a hosts). Month close produces each business's
statement; staff collect from businesses; each purchase credits the host's share, payable 45 Costa
Rica business days after the purchase and only once the business has paid; hosts keep encrypted
payout details; staff pay hosts in a monthly batch. Gate: the accounting advisor's review of the
statement, collection and payout flow is pending; build with a simulated invoice reference."

> **Before real businesses use it.** The accounting advisor has not yet reviewed the statement,
> collection and payout flow (plan §11, ADR-0012). This spec builds the flow with a **simulated
> invoice reference** and test payment instructions. Real businesses and hosts must not receive
> statements, reminders or payouts from it until (1) the advisor has reviewed and approved the
> statement wording, the collection steps and the payout flow, (2) OQ-01 has settled the legal
> entity and an electronic-invoicing provider, and (3) Guidesk's real collection account is
> configured. Production stays off until the founder says so.

## Overview

Guidesk now earns money from the commissions network businesses pay on purchases made with a
guest's Benefits code (spec 029). Each purchase already stores, from its offer snapshot, the Guidesk
commission and the host's share in colones (ADR-0012). What is missing is the money flow around
them:

- **Month close.** On the first day of each month, Guidesk closes the past month for each business
  and issues its statement: the commissions on the month's purchases minus the agreed cost of the
  souvenirs the shop redeemed. Late purchases and corrections after a close go on the next
  statement as adjustments. A negative total means Guidesk owes the shop. The statement is emailed
  to the business's owners with a simulated invoice reference and how to pay.
- **Collections (A5).** Staff see every business's statement for a month, mark payments, and follow
  up: the business pays by the 10th; reminders go on the 11th and the 15th; after that, staff call.
- **Host earnings (H12).** Each purchase credits the host's share to the host workspace. A share
  becomes payable 45 Costa Rica business days after the purchase, and only once the business has
  paid the statement that lists it. The host sees what their guests bought, their share and its
  status on a new «Ganancias» page.
- **Payout details (H12).** The host's owners and admins save how Guidesk pays them: an IBAN or a
  SINPE Móvil number. It is encrypted, shown masked, changed only after a recent sign-in check, and
  every change is emailed to the workspace's owners.
- **Payouts (A6).** Once a month staff pay what is payable. A host's total under ₡5,000 rolls over to
  the next month. Staff export the list for the bank, pay outside Guidesk, and mark the payouts
  paid; the host sees the payment in «Ganancias».

Guidesk is not the accounting system of record: statements and payouts export for accounting
(ADR-0012). No payment provider, bank API or invoicing provider is called in this spec.

## Clarifications

### Session 2026-12-10

- **Founder decisions (2026-12-10, through the coordinator).** All three are the recommended
  options.
  - **E1** «Nombre, cédula y cuenta (Recomendado)»: payout details are the holder's name, an ID
    (cédula, DIMEX or passport) and an IBAN or SINPE Móvil number, all encrypted, with a masked
    hint on screen (FR-030, SEC-26).
  - **E2** «Puede borrarla y pierde el saldo (Recomendado)»: deletion stays allowed; the
    confirmation shows the unpaid amount and says it will not be paid; the ledger keeps the
    entries (FR-041).
  - **E3** «Fuera de Guidesk, solo se anota (Recomendado)»: staff pay a shop with a negative
    statement outside Guidesk; A5 records the payment with its date and method («Guidesk le pagó
    el …», the approved UI plan's label); no business bank details in this spec (FR-016).
  - **No real payouts yet.** Guidesk can't pay out real money from these payout details until the
    accounting advisor's review and OQ-01 (the top note); until then the bank export is exercised
    with synthetic hosts only.
- **Decided from the plan, ADR-0012 and the approved mockups, not asked:**
  - One payout a month, dated the last Costa Rica business day of the month (A6 «Pago del 31 de
    diciembre», H12 «Próximo pago … el 31 de diciembre»).
  - A statement is due on the 10th and overdue from the 11th; reminder emails on the 11th and the
    15th; after the 15th A5 shows «Llamar» and staff record the call.
  - A month with no purchases, redemptions or adjustments has no statement. A statement whose total
    is zero closes as settled.
  - The bank list is a generic CSV until Guidesk has a legal entity and a bank (OQ-01).
  - Guidesk's own payment instructions in statements come from configuration; staging shows test
    values.
  - Business days skip Saturdays, Sundays and every holiday in article 148 of the Código de Trabajo,
    including those whose pay is not mandatory, so a share is never payable early.
  - Roles: Estado and every amount owed stay the business owner's only (founder decision of
    2026-12-10, spec 029); earnings and payout details are the host's owners' and admins' only
    (plan §7.1).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Month close issues each business's statement (Priority: P1)

On the first day of the month, Guidesk closes the past month for every business with activity. The
statement lists the month's purchases with their commission and the shop's souvenir redemptions as
credits, plus adjustments for purchases that arrived after an earlier close or were corrected after
it. It gets a simulated invoice reference and is emailed to the business's owners with the total,
the due date and how to pay. In the provider panel, «Meses anteriores» shows the closed months with
their status, and the running month shows what the next statement will include.

**Why this priority**: Nothing else can happen without statements: collections need them, and a
host's share becomes payable only once its statement is paid.

**Independent Test**: With purchases and redemptions in November at two businesses, run the close
for November; each gets one statement whose total equals its lines; a rerun changes nothing; the
owners get one email each; P5 «Meses anteriores» shows November.

**Acceptance Scenarios**:

1. **Given** a business with three purchases in November (commissions ₡900 + ₡600, ₡450 + ₡300 and
   ₡1,500 + ₡1,000), **When** November closes, **Then** its statement lists the three purchases with
   their commission (Guidesk's plus the host's, each rounded on its own) and a total of ₡4,750, with
   status «Por pagar», a due date of 10 December and a simulated invoice reference.
2. **Given** a souvenir shop with ₡2,000 of commission and ₡5,000 of redeemed souvenirs in
   November, **When** November closes, **Then** its total is −₡3,000 and the statement says Guidesk
   pays the shop.
3. **Given** November is closed, **When** the close runs again, **Then** no statement, line or
   email is added or changed.
4. **Given** a purchase made on 30 November reaches Guidesk from a phone's offline queue on 2
   December, after November closed, **When** December closes, **Then** it appears on December's
   statement as an adjustment with the note that it was made in November and registered late.
5. **Given** a purchase on November's statement is corrected or cancelled after the close (possible
   only within its 30-minute window when it arrived just before the close), **When** December
   closes, **Then** December's statement has an adjustment line for the difference, and November's
   statement is unchanged.
6. **Given** a business with no purchases, redemptions or adjustments in November, **When** November
   closes, **Then** it gets no statement and no email.
7. **Given** a statement is issued, **When** it is emailed, **Then** each active owner access of the
   business gets the month, the number of purchases, the sales with Guidesk, the total to pay (or
   «Guidesk te paga»), the due date, how to pay, the simulated invoice reference and a link to
   Estado de cuenta, with no commission rate, commission per purchase or host share; cashiers get
   nothing.
8. **Given** the owner opens Estado de cuenta in December, **When** they look at «Meses
   anteriores», **Then** November shows its status (Por pagar, Vencido, Pagado el … por …, or
   Guidesk te paga / Guidesk te pagó), the number of purchases, the total and the simulated invoice
   reference; the running month shows December's purchases plus any late purchase from November
   with its note.
9. **Given** the close job fails for one business, **When** it retries and still fails, **Then** the
   other businesses' statements are unaffected and operations get an alert.

---

### User Story 2 - Staff collect from businesses (Priority: P1)

In the admin portal, «Cobros a comercios» (A5) shows a month's statements: tiles for commissions,
collected and overdue; a table of businesses with commission, redemptions, total and status. Staff
mark a statement paid with the date and method after a recent passkey check. Unpaid statements
become overdue on the 11th; Guidesk emails a reminder on the 11th and again on the 15th; after that
the row says «Llamar» and staff record the call. Staff export the month for accounting.

**Why this priority**: Collecting is how Guidesk is paid, and it gates the hosts' payouts.

**Independent Test**: With two November statements (one positive, one negative), mark the positive
one paid by SINPE Móvil on 4 December; it shows «Pagado el 4 dic»; let the other day's tick pass the
10th with a third unpaid statement; it turns «Vencido», its owners get the reminder on the 11th and
the 15th, and the row shows «Llamar» after the 15th.

**Acceptance Scenarios**:

1. **Given** November's statements, **When** staff open A5 for November, **Then** they see the
   tiles (Comisiones · N comercios, Cobrado · N comercios, Vencido · N comercios, with amounts), and
   the table with Comercio, Comisión, Canjes, Total and Estado, sorted with overdue first.
2. **Given** an unpaid statement, **When** staff choose «Marcar pagado», pick the date and the
   method (transferencia or SINPE Móvil) and confirm after a passkey check within the last 10
   minutes, **Then** it becomes «Pagado el …», the admin audit log records who, when, before and
   after, and the business's P5 shows it paid.
3. **Given** a negative statement, **When** staff record that Guidesk paid the shop (date and
   method), **Then** it shows «Guidesk le pagó el …» and counts as settled.
4. **Given** a statement still unpaid at the start of the 11th in Costa Rica, **When** the daily
   collections tick runs, **Then** it becomes «Vencido» and its owners get the first reminder; on the
   15th, if still unpaid, the second; each reminder is sent once.
5. **Given** an overdue statement after the second reminder, **When** staff open A5, **Then** the row
   shows «Llamar»; **When** staff record the call with a short note, **Then** the row shows when it
   was called and by whom.
6. **Given** a statement marked paid by mistake, **When** staff undo the payment after a passkey
   check, **Then** it returns to «Por pagar» or «Vencido» by date, the audit log records it, and an
   undo is refused once a payout includes shares that depend on it.
7. **Given** A5 for a month, **When** staff choose «Exportar para contabilidad», **Then** they get a
   CSV with one row per statement (business, legal or trade name, month, simulated invoice
   reference, commission, redemptions, total, status, paid at, method) and the export is logged.
8. **Given** a host, a business access or a staff member signed out, **When** they request A5 or its
   API, **Then** they get the same answer as for any unknown route.

---

### User Story 3 - The host sees what they earn (Priority: P2)

A host owner or admin opens «Ganancias» (H12) in the portal: «Tu parte de lo que tus huéspedes
compran en la red». Tiles show what was generated in the chosen month, the next payment and what
was paid this year. «Compras de tus huéspedes» lists each purchase with its date, house, business,
amount, the host's share and its status: «Comercio aún no paga», «Por pagar el 31 dic», «Pasa al
próximo pago» or «Pagado el 4 dic». «Cómo se paga» explains the rules.

**Why this priority**: It is the host's reason to use the network, but it needs statements first.

**Independent Test**: With a purchase that credited ₡600 to the host's workspace on 2 November, open
Ganancias in November; the share shows «Comercio aún no paga»; mark November's statement paid; the
share shows the date of the first payout on or after 45 Costa Rica business days from 2 November.

**Acceptance Scenarios**:

1. **Given** a purchase made with a code of the host's stay, **When** it is registered, **Then** the
   host's workspace is credited the purchase's host share, linked to the house and the business;
   a correction within the 30-minute window or a cancellation appends a correcting entry, and the
   share shown is always the sum of the entries.
2. **Given** the share's statement is not yet paid (or the month is not yet closed), **When** the
   host looks at it, **Then** it says «Comercio aún no paga».
3. **Given** the statement is paid, **When** the host looks at it, **Then** it says «Por pagar el
   {date}», the first monthly payout date on or after the day 45 Costa Rica business days after the
   purchase, skipping weekends and the year's holidays.
4. **Given** the host's total payable at the next payout is under ₡5,000, **When** they look at
   Ganancias, **Then** «Próximo pago» says it passes to the next month and the shares say «Pasa al
   próximo pago».
5. **Given** a payout that included the share was marked paid, **When** the host looks at it,
   **Then** it says «Pagado el {date}» and «Pagado en {year}» counts it.
6. **Given** an invitado (agent) of the workspace, **When** they open the portal, **Then** Ganancias
   is not in their menu and the route shows the no-access view; its API refuses them.
7. **Given** a purchase whose offer gives the host 0 %, **When** it is registered, **Then** no share
   is credited and it is not listed.
8. **Given** another workspace's host, **When** they request this workspace's earnings, **Then** they
   get "not found".

---

### User Story 4 - The host saves how Guidesk pays them (Priority: P2)

In Ganancias, «Datos de pago» shows the saved method masked («SINPE Móvil ···· 5634», the last 4 digits only) or a
prompt to add it. «Cambiar» opens a form: the method (IBAN or SINPE Móvil), the number, and the
holder's name and ID number (E1). Saving needs a recent sign-in check. The full number is never
shown again. Every change emails the workspace's owners and writes a security event.

**Why this priority**: A host cannot be paid without it, but it is only needed when the first share
becomes payable, 45 business days after their first purchase.

**Independent Test**: As an owner, save a SINPE Móvil number after the step-up; the page shows it
masked; the database holds only ciphertext and the hint; both owners get the change email; an
invitado's attempt is refused.

**Acceptance Scenarios**:

1. **Given** an owner or admin with a sign-in check within the last 10 minutes, **When** they save a
   valid Costa Rica IBAN (CR, 22 characters, valid check digits) or an 8-digit SINPE Móvil number
   with the holder's name and ID, **Then** it is saved encrypted, the page shows the method and the
   last digits only, and the response never carries the full number.
2. **Given** no recent sign-in check, **When** they save, **Then** the step-up dialog asks first,
   and nothing is saved until it succeeds.
3. **Given** an invalid IBAN (wrong length, country or check digits) or a SINPE Móvil number that is
   not 8 digits starting with 5, 6, 7 or 8, **When** they save, **Then** the form explains the error
   in place and nothing is saved.
4. **Given** a saved change, **When** it completes, **Then** every owner of the workspace gets an
   email saying payout details changed, by whom and when, with the masked hint only, and the
   security log records the change.
5. **Given** an invitado, a business access or staff, **When** they try to read or change the
   workspace's payout details, **Then** it is refused (staff see the masked hint only in A6).

---

### User Story 5 - Staff pay the hosts once a month (Priority: P3)

In «Pagos a hosts» (A6), staff see the month's payout: tiles for ready to pay, waiting for a
business and under ₡5,000; a table of hosts with their masked payout details, number of purchases,
amount and status (Listo / Espera a {comercio} / Pasa a {mes} / Faltan datos with «Pedir datos»).
«Exportar lista para el banco» (passkey check) freezes the ready payouts and downloads the bank
list; staff pay outside Guidesk and choose «Marcar como pagados» (passkey check and confirmation).
Each host then sees the payment in Ganancias and gets an email.

**Why this priority**: Payouts start 45 business days after the first purchases, so this can land
last.

**Independent Test**: With two hosts whose shares are payable (₡9,400 with details, ₡3,000) and one
without details (₡6,000), open A6: the first is Listo, the second Pasa al próximo mes, the third
Faltan datos; «Pedir datos» emails the third's owners; export freezes one payout of ₡9,400 and the
CSV holds the decrypted details; marking it paid shows «Pagado» in the host's Ganancias.

**Acceptance Scenarios**:

1. **Given** the month's payout date (last business day), **When** staff open A6, **Then** each host
   workspace with unpaid shares appears once with the payable amount as of that date and its
   status; shares still waiting for a statement show «Espera a {business}».
2. **Given** a host's payable total under ₡5,000, **When** the payout is prepared, **Then** they are
   not paid and their shares stay payable for the next month.
3. **Given** a host with a payable total of at least ₡5,000 and no payout details, **When** staff
   choose «Pedir datos», **Then** the workspace's owners get an email asking them to add payout
   details in Ganancias, at most once every 7 days per workspace, and it is logged.
4. **Given** ready payouts, **When** staff choose «Exportar lista para el banco» after a passkey
   check, **Then** the ready payouts are frozen in a batch with their shares, a CSV with one row per
   host (holder name, ID, method, IBAN or SINPE Móvil number, amount, reference) downloads, and the
   admin audit log records who exported which batch and when. Exporting the same batch again is
   allowed and logged.
5. **Given** a frozen batch, **When** staff choose «Marcar como pagados», confirm the hosts and
   amounts, and pass a passkey check, **Then** the checked payouts become paid with the date; hosts
   left unchecked are released and their shares go back to payable; each paid host's owners get an
   email with the amount.
6. **Given** a share frozen in a batch, **When** another batch is prepared, **Then** that share is
   not included again.
7. **Given** a host signed in, a business access or a signed-out visitor, **When** they request A6
   or its exports, **Then** they get the same answer as for an unknown route.

---

### Edge Cases

- **Time zones.** A purchase belongs to the month of its time in the business's time zone (Costa
  Rica, UTC−6, for every business today), as in spec 029. Statements close in that zone.
- **Close timing.** The close for a month runs from 02:00 on day 1 in the business's time zone. A
  missed run is caught up by the next tick; the unique statement per business and month keeps it
  idempotent.
- **Purchases on a closed month.** A purchase whose month is already closed goes on the next
  statement as an adjustment, never on the closed one (Q11).
- **Corrections after a close.** The difference between a purchase's current commission and what
  its statements already billed becomes an adjustment on the next statement. A sent statement never
  changes.
- **A business taken out of the network.** It still gets the statement for its last month and the
  reminders; its accesses keep Estado as spec 027 and 029 allow.
- **A business with no owner access.** The statement is issued; the email has no recipient; A5
  marks the row «Sin correo de Dueño».
- **Shares and the statement.** A share is payable only when every statement line of its purchase
  is on a settled statement, so an adjustment waiting on a later statement holds that purchase's
  share until it is settled.
- **A purchase without a host workspace** (the workspace was purged before the purchase, or none
  is linked): no share is credited; the business still pays the commission.
- **Holiday list missing.** If the year of a payable date has no holiday list, the share shows «Fecha
  por confirmar», is not payable, and operations get an alert; from 1 October each year an alert
  fires until next year's list exists.
- **Rounding.** No total is rounded again: statements, earnings and payouts add up rounded lines
  (ADR-0012).
- **Overlapping staff actions.** Two staff marking the same statement or batch at once: the second
  gets "already done", and nothing is recorded twice.
- **Payout details changed after a batch was frozen.** The export reads the details at export time;
  a later change is not applied to an already exported batch, and A6 says the details changed after
  the export.
- **The workspace deletes its account** with unpaid shares: E2.
- **Very large amounts.** Totals are summed in 64-bit integers; every amount is whole colones.

## Requirements *(mandatory)*

### Functional Requirements

**Month close and statements**

- **FR-001**: The system MUST close each month per business once, from 02:00 on day 1 in the
  business's time zone, producing at most one statement per business and month; reruns and retries
  MUST change nothing once a statement exists.
- **FR-002**: A statement MUST attach, in one transaction: each live purchase of the month not yet
  billed (its Guidesk commission plus the host commission, each as stored on the purchase); each
  live purchase of an earlier month not yet billed, as an adjustment with a note naming its month;
  for each purchase already billed, an adjustment for the difference between its current commission
  (zero once cancelled) and what its earlier lines billed; and each redemption not yet credited, as a
  credit of its agreed cost.
- **FR-003**: A statement MUST store its commission, its credits and its total (commission minus
  credits), each the sum of its lines, never rounded again; a negative total means Guidesk owes the
  shop.
- **FR-004**: A month with no lines for a business MUST produce no statement.
- **FR-005**: Each statement MUST carry an invoice reference from the invoicing adapter; in this
  spec only a simulated adapter exists, its references MUST be visibly simulated, and the simulated
  adapter MUST be refused when the system runs in production.
- **FR-006**: A statement with a positive total MUST be due on the 10th of the following month; a
  zero total MUST close as settled; a negative total MUST wait until staff record Guidesk's payment.
- **FR-007**: After the commit, the system MUST email each active owner access of the business: the
  month, the number of purchases, the sales with Guidesk, the total to pay or that Guidesk pays the
  shop, the due date, the payment instructions from configuration, the invoice reference and a link
  to Estado de cuenta; the email MUST show no commission rate, per-purchase commission, credit as its
  own figure or host share, and cashiers MUST NOT receive it.
- **FR-008**: Statement lines MUST be append-only (the application role cannot update or delete
  them); a statement's amounts and lines MUST never change after it is issued.
- **FR-009**: P5 «Meses anteriores» MUST list the business's issued statements, newest first, with
  status, purchases, total, paid date and method, and the invoice reference; the running month MUST
  show what the next statement would hold, including late purchases from closed months with their
  note. Both stay the owner's only (spec 029).
- **FR-010**: A failed close for one business MUST NOT block the others; it MUST retry with backoff,
  then raise an operations alert.

**Collections (A5)**

- **FR-011**: Staff MUST see, for a chosen month, the tiles (commissions and number of businesses,
  collected, overdue) and every statement with business, commission, redemptions, total and status.
- **FR-012**: Staff MUST be able to mark a statement paid with a date (not in the future, not before
  the statement) and a method (transfer or SINPE Móvil), after a passkey check within the last 10
  minutes; the admin audit log MUST record it with before and after.
- **FR-013**: Staff MUST be able to undo a payment mark, with the same check and logging, unless a
  payout already includes shares that depend on that statement.
- **FR-014**: A daily tick MUST mark unpaid positive statements overdue from the 11th and email the
  owners a reminder on the 11th and on the 15th, each at most once per statement.
- **FR-015**: After the second reminder, an overdue statement MUST show «Llamar» in A5; staff MUST
  be able to record a call with a note of up to 300 characters, logged in the admin audit log.
- **FR-016**: For a negative statement, staff MUST be able to record that Guidesk paid the shop
  (date and method), which settles it (E3).
- **FR-017**: Staff MUST be able to export a month's statements as CSV for accounting; each export
  MUST be logged.

**Host earnings (H12)**

- **FR-018**: Each live purchase with a host workspace and a host share above zero MUST credit that
  share to the workspace, linked to the purchase, the house and the business, in the same
  transaction as the purchase; corrections and cancellations MUST append a correcting entry so the
  entries for a purchase always add up to its current host share.
- **FR-019**: Earnings entries MUST be append-only for the application role.
- **FR-020**: A share MUST become payable only when both hold: 45 Costa Rica business days have
  passed since the purchase's date, and every statement line of the purchase is on a settled
  statement.
- **FR-021**: Business days MUST skip Saturdays, Sundays and the holidays of article 148 of the
  Código de Trabajo for that year, kept as data in the domain package; counting into a year with no
  list MUST fail rather than guess.
- **FR-022**: Payouts MUST be dated the last business day of each month; a share's expected payout
  date is the first payout date on or after its payable day.
- **FR-023**: Ganancias MUST show the tiles (generated in the chosen month with the number of
  purchases; next payment with amount and date, or that it passes to the next month; paid this year
  with the number of payouts), the purchases list (date, house, business, purchase total, share,
  status) with a month filter, «Datos de pago» and «Cómo se paga».
- **FR-024**: Ganancias and its API MUST be available to the workspace's owners and admins only;
  invitados MUST NOT see it in the menu, and the route MUST show the no-access view.

**Payout details (H12)**

- **FR-025**: Owners and admins MUST be able to save payout details: the method (IBAN or SINPE
  Móvil), the number, and the holder's name and ID number (E1).
- **FR-026**: An IBAN MUST be a Costa Rica IBAN (CR, 22 characters) with valid ISO 7064 check
  digits; a SINPE Móvil number MUST be 8 digits starting with 5, 6, 7 or 8; the holder's name MUST be
  2 to 100 characters; the ID MUST be 5 to 20 letters or digits.
- **FR-027**: The number, the name and the ID MUST be stored encrypted through the vault, with only a
  masked hint (method and last digits) stored apart for display; no response, log, analytics event
  or prompt may carry the full values.
- **FR-028**: Saving MUST require a step-up sign-in check within the last 10 minutes.
- **FR-029**: Every change MUST email all owners of the workspace (masked hint, who, when) and write
  a security event.
- **FR-030**: Staff MUST see only the masked hint, except in the bank export.

**Payouts (A6)**

- **FR-031**: Staff MUST see the month's payout: per host workspace with unpaid shares, its masked
  details, the number of purchases, the payable amount as of the payout date, and its status: ready,
  waiting for a business (naming it), under ₡5,000 (passes to next month), or missing details.
- **FR-032**: A host's payable total under ₡5,000 MUST NOT be paid; its shares MUST stay payable.
- **FR-033**: «Pedir datos» MUST email the workspace's owners asking for payout details, at most
  once every 7 days per workspace, and be logged.
- **FR-034**: «Exportar lista para el banco» MUST require a passkey check within the last 10 minutes,
  freeze the ready payouts in a batch with their shares, and return a CSV (holder name, ID, method,
  number, amount, reference); it MUST be the only place full payout details are decrypted, and every
  export MUST be logged in the admin audit log with who, which batch and when.
- **FR-035**: A share frozen in a pending or paid batch MUST NOT be included in another batch.
- **FR-036**: «Marcar como pagados» MUST require a passkey check and an explicit confirmation of the
  hosts and amounts; checked payouts become paid with the date; unchecked ones are released and
  their shares become payable again.
- **FR-037**: When a payout is marked paid, its workspace's owners MUST get an email with the amount
  and date, and Ganancias MUST show the shares as paid.

**Cross-cutting**

- **FR-038**: Every staff write in this spec MUST be recorded in the admin audit log (who, what,
  when, before and after).
- **FR-039**: New tables MUST have row-level security: statements and their lines by business for
  business owners (cashiers excluded), earnings, payouts and payout details by workspace for owners
  and admins, and staff through their own policies.
- **FR-040**: The business-day holiday list MUST cover 2026 and 2027; from 1 October each year,
  operations MUST get an alert while next year's list is missing.
- **FR-041**: Deleting a host account with unpaid shares MUST show the unpaid amount and that it will
  not be paid; the ledger MUST keep the entries without the workspace (E2).
- **FR-042**: Emails, pages and exports MUST be in Spanish and English where the reader has a
  locale; amounts show as whole colones («₡12 800»).
- **FR-043**: The demo workspace command MUST add a closed statement, earnings in each status and a
  paid payout so H12, P5, A5 and A6 can be demoed. *Moved on 2026-12-10 to D1 Demo network data
  (plan §5), which seeds 028–031 together, marked demo, before V1.*
- **FR-044**: The running-month computation that spec 029 used for past months MUST be replaced by
  issued statements, and the replaced code deleted.

### Key Entities

- **Business statement**: one per business and month: commission, credits, total, invoice
  reference, status (sent, overdue, paid), due date, paid at and method, reminders sent, call noted.
- **Statement line**: a purchase's commission, a redemption's credit, or an adjustment (late
  purchase or correction) with its note; append-only.
- **Host earning**: an entry of a host's share: workspace, purchase, house, business, amount (a
  credit or a correction), the purchase's date; append-only.
- **Payout batch and payout**: a month's frozen payouts; per host workspace, the amount, status
  (pending, paid, released), paid at; the shares it covers.
- **Payout details**: per workspace, the method, the encrypted number, name and ID, the masked hint,
  the last change and who made it.
- **Holiday list**: per year, the dates that are not business days in Costa Rica.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For every issued statement, the total equals the sum of its lines to the colón, and a
  rerun of the month close changes nothing (verified by tests over generated purchases).
- **SC-002**: Across all statements, the commission billed for each purchase equals its current
  commission (zero when cancelled) once the next statement is issued.
- **SC-003**: For every host workspace, the share shown in Ganancias equals the sum of its entries,
  and no share is ever paid before its payable day or before its statements are settled.
- **SC-004**: Business-day counts match a hand-checked table across weekends, Holy Week and the
  year end of 2026 to 2027.
- **SC-005**: Full payout details appear in no API response, log line or analytics event; the
  database holds only ciphertext and the hint.
- **SC-006**: Staff can mark a month's statements and run a payout from A5 and A6 without leaving
  the admin portal; each money action asks for a passkey check at most once per 10 minutes.
- **SC-007**: The provider and host pages meet WCAG 2.2 AA and stay within the portal budgets.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **S**: An attacker with a stolen host session changes the payout details to their own account.
  Step-up within 10 minutes, an email to every owner, a security event (SEC-26).
- **T**: A business or cashier alters a closed statement, or a retry double-bills. Statements and
  lines never change; lines are append-only; one statement per business and month (ADR-0012).
- **T**: Staff mark a statement or a payout paid by mistake or on purpose. Passkey step-up, the
  admin audit log with before and after, undo rules (SEC-27).
- **R**: A host disputes a payment, or a business disputes a statement. Every line traces to a
  purchase or a redemption; every payout to its shares; every staff action to its author.
- **I**: Payout details leak through the API, logs, exports or staff screens. Vault encryption,
  masked hint, decryption only in the logged bank export (SEC-06, SEC-26).
- **I**: A cashier sees what the business owes, or one tenant reads another's money. RLS and API
  checks per role and tenant (SEC-28; the founder's decision that Estado is the owner's only).
- **D**: The close job or reminders flood email. One job per business and month; reminders at most
  once each; «Pedir datos» once per 7 days.
- **E**: An invitado reaches earnings or payout details. Capability checks on the server and RLS.

### Controls Applied

- **SEC-05**: step-up within 10 minutes before saving payout details.
- **SEC-06**: payout details encrypted with the workspace's data key.
- **SEC-16**: a security event for each payout-detail change; the bank export logged.
- **SEC-26**: masked hint, owner emails, staff see the hint only, decryption only at export.
- **SEC-27**: staff passkey step-up for marking statements and payouts paid and for the bank export;
  every staff write in the admin audit log.
- **SEC-28**: RLS on every new table and API checks for each role and tenant, tested at the API.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: Given a host session older than 10 minutes since its last sign-in check, when it
  saves payout details, then the API refuses with a step-up requirement and nothing changes.
- **AC-SEC-002**: Given a cashier of a business, when it requests that business's statements or
  months, then it gets "not found".
- **AC-SEC-003**: Given an invitado or another workspace's owner, when they request the workspace's
  earnings or payout details, then they get "not found" or the no-access answer, and nothing leaks.
- **AC-SEC-004**: Given a staff session without a passkey check in the last 10 minutes, when it
  marks a statement or payout paid or exports the bank list, then the API asks for step-up first.
- **AC-SEC-005**: Given the application role, when it tries to update or delete a statement line or
  an earnings entry, then the database refuses.
- **AC-SEC-006**: Given a payout detail save, when the request and response are logged, then no log
  line contains the number, the name or the ID.
- **AC-SEC-007**: Given the simulated invoicing adapter, when the system starts in production, then
  it refuses to start.

### Official Channels and Optional Guide

Not affected: nothing here touches platform integrations or the guest's access to the property.

## Assumptions

- Spec 029's purchases and redemptions, with their stored commissions and costs, are the only
  inputs; no offer is read at close time.
- Corrections by staff after the 30-minute window are spec 033; the adjustment rule here already
  handles them.
- All businesses and hosts are in Costa Rica today; holidays and payout dates use Costa Rica's
  calendar.
- Business accesses' emails and locales are those of spec 027; host owners are the workspace's
  owner members.
- Guidesk's collection account details are configuration, not secrets; staging uses test values.
- The accounting advisor's review may change the statement wording, the email and the export
  columns; it does not change the ledger design.

## Out of scope

- Real electronic invoices (OQ-01) and any invoicing provider.
- Paying through a bank API, a payment provider or SINPE automatically; collection by card.
- Bank details for businesses (E3) and paying shops from Guidesk.
- A full general ledger or tax computation; Guidesk exports for the external accounting system.
- Staff corrections of purchases after the window, and the A4 audit (spec 033).
- Host earnings in the H2 inicio and analytics (spec 032).
