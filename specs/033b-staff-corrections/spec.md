# Feature Specification: Staff corrections and reversals (033b)

**Feature Branch**: `033b-staff-corrections`

**Created**: 2026-12-15

**Status**: Draft

**Input**: User description: "033b (the second half of n5b in docs/plans/commission-network-implementation.md,
split from spec 033 by the founder on 2026-12-15): staff corrections of a purchase after the
business's 30-minute window, and staff reversals of a redemption, each with a passkey confirmation,
an admin log entry and the matching statement adjustments."

## Overview

Spec 029 lets the cashier who registered a purchase, or the business's Dueño, correct its total or
cancel it within 30 minutes of its arrival. After that the panel says only Guidesk can change it.
Spec 029 also says a business can never undo a redemption; the done page tells it how to write to
Guidesk. Spec 031 bills each purchase's current commission, so a later change already flows into
the next statement as an adjustment, and the host's share follows the purchase. Spec 033a gave
staff the purchase detail, «Pedir aclaración» and the admin log, and left the fix to this spec:
today a wrong amount or a mistaken redemption can only be fixed with SQL.

This spec gives staff three actions in «Compras y auditoría» (A4):

- **«Corregir monto»** on a purchase: a new total and a reason. The guest's points, the host's
  share and the business's statement follow the new total.
- **«Anular compra»** on a purchase that should not exist (no guest, a duplicate, a test): a reason.
  The points, the host's share and the commission go to zero.
- **«Revertir canje»** on a redemption made by mistake: a reason. The guest gets the points back,
  and the shop is not credited for it, or gives the credit back on its next statement if it was
  already credited.

Each needs a passkey confirmation in the last 10 minutes, writes one admin log entry, and emails
the business's owners what changed and why. Staff find redemptions through a «Compras · Canjes»
switch in «Todas las compras», with the same month, business and code filters.

## Clarifications

### Session 2026-12-15

Questions sent to the founder through the coordinator on 2026-12-15, each with a recommendation.
The founder approved all three recommendations on 2026-12-15 («Sí, las tres»).

- Q: Should the business's owners get an email when staff correct or cancel one of its purchases or
  reverse one of its redemptions? → A (founder-confirmed 2026-12-15): yes. One email per owner, in their
  language, with the purchase or redemption, what it was, what it is now, and the reason staff
  wrote. It changes what the business pays, and the Caja who registered it may not be the one who
  asked Guidesk.
- Q: Where do staff find a redemption to reverse? → A (founder-confirmed 2026-12-15): in «Todas las
  compras», which gets a «Compras · Canjes» switch. «Canjes» lists redemptions with the same month,
  business and code filters, and opens a detail with the items and «Revertir canje». No fifth tab.
- Q: Can staff reverse part of a redemption (one souvenir of two)? → A (founder-confirmed 2026-12-15): no,
  the whole redemption. A partial mistake is fixed by reversing it; the shop then redeems the right
  items with a new validation, since the points are back.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Correct a purchase's amount after the window (Priority: P1)

A business writes to Guidesk: a purchase from two days ago was typed as ₡75 000 instead of
₡7 500. Or staff found the mismatch themselves while reviewing the invoice photo («Monto en la foto
₡7 500»). Staff open the purchase in A4 and choose «Corregir monto». The dialog shows the current
amount, asks for the new one and a reason, and says what will change: «Comisión ₡7 500 → ₡750 ·
Puntos del huésped 75 → 7». After the passkey check, the purchase shows the new amount, «Corregida
por Guidesk» with the reason, who and when. The guest's points drop, the host's share drops, and
the business's next statement carries the difference if the month was already billed.

**Why this priority**: A wrong amount bills the business the wrong commission and pays the host the
wrong share. It is the most likely support request once businesses use the panel daily, and
«Pedir aclaración» (033a) ends in it.

**Independent Test**: Register a purchase, move its arrival past 30 minutes, close its month's
statement; correct it as staff with a passkey confirmation; check the purchase, the guest's points,
the host's earnings, the admin log, the business's email and the next statement's adjustment line.

**Acceptance Scenarios**:

1. **Given** a live purchase older than 30 minutes, **When** staff choose «Corregir monto», write a
   new total between ₡1 and ₡5 000 000 that differs from the current one and a reason of 1 to 500
   characters, and confirm with a passkey, **Then** the purchase has the new total, its state reads
   «Corregida», and the detail lists the change («₡75 000 → ₡7 500», the reason, who, when).
2. **Given** that correction, **When** it is saved, **Then** the guest's points for that purchase
   move to `floor(new total / 1000)`, the host's earnings for it add up to the new host
   commission, and the admin log has one entry with the before and after totals and the reason.
3. **Given** a purchase already billed on a closed statement, **When** staff correct it, **Then** the
   next statement has one «Corrección» adjustment line for the difference in commission, and the
   closed statement does not change.
4. **Given** a purchase not yet billed (its month still open), **When** staff correct it, **Then** the
   month's statement bills the new commission and no adjustment line is made.
5. **Given** the new total would take points the guest already spent, **When** staff correct it,
   **Then** the balance drops only to zero and a «Puntos insuficientes» warning records the
   shortfall, as with a business's correction (spec 029).
6. **Given** a correction, **When** it commits, **Then** each owner of the business gets one email in
   their language with the purchase's date, masked code, the old and new amounts and the reason.
7. **Given** a purchase within its 30-minute window, **When** staff correct it, **Then** it works the
   same way; the business can still correct it too until the window ends.
8. **Given** no passkey check in the last 10 minutes, **When** staff try to save, **Then** the app
   asks for the passkey and nothing changes until it succeeds.

---

### User Story 2 - Reverse a redemption made by mistake (Priority: P1)

A souvenir shop writes: the cashier redeemed 80 points for the wrong code. Staff open «Compras ·
Todas las compras», switch to «Canjes», type the code, open the redemption and choose «Revertir
canje». The dialog shows the shop, the items, «Le devuelve 80 puntos al huésped» and asks for a
reason. After the passkey check, the redemption reads «Revertido por Guidesk» with the reason, who
and when; the guest has the 80 points back; and the shop is not credited for it, or gives the
credit back on its next statement.

**Why this priority**: The business cannot undo a redemption (spec 029 FR-032) and was told to ask
Guidesk. Without this, a mistaken redemption costs Guidesk the credit and costs the guest the points.

**Independent Test**: Redeem at a shop; reverse it before its month closes and check that the month
credits nothing for it; redeem again, close the month, reverse it, and check the next statement's
line; check the guest's balance and history, the admin log and the email in each case.

**Acceptance Scenarios**:

1. **Given** a redemption, **When** staff choose «Revertir canje», write a reason of 1 to 500
   characters and confirm with a passkey, **Then** the redemption reads «Revertido» with the
   reason, who and when, and it cannot be reversed again.
2. **Given** that reversal, **When** it is saved, **Then** the guest's code gets back exactly the
   redemption's points in one entry, and the guest's history shows «Canje revertido» with the shop
   and the points.
3. **Given** a redemption whose month is still open (not credited yet), **When** staff reverse it,
   **Then** the month's statement credits nothing for it and Estado no longer lists it.
4. **Given** a redemption already credited on a closed statement, **When** staff reverse it, **Then**
   the next statement has one «Canje revertido» adjustment line for its agreed cost, so the shop
   gives the credit back, and the closed statement does not change.
5. **Given** a reversal, **When** it commits, **Then** each owner of the shop gets one email with the
   redemption's date, masked code, items, points and the reason, and the admin log has one entry.
6. **Given** the guest's code expired, **When** staff reverse a redemption, **Then** the points still
   come back to that code's balance.

---

### User Story 3 - Cancel a purchase that should not exist (Priority: P2)

Staff find a purchase registered without a guest present, or registered twice. They open it and
choose «Anular compra», write a reason and confirm with a passkey. The purchase reads «Anulada por
Guidesk»; its points, host share and commission go to zero, through the same adjustments as a
correction.

**Why this priority**: It is the fraud and duplicate case. It is rarer than a wrong amount, and the
same money mechanics already handle a business's own cancellation.

**Independent Test**: Register a purchase tied to a booking, close its month, cancel it as staff;
check the points, the host's earnings, the next statement's adjustment, the booking's state, the
admin log and the email.

**Acceptance Scenarios**:

1. **Given** a live purchase, **When** staff choose «Anular compra», write a reason of 1 to 500
   characters and confirm with a passkey, **Then** the purchase reads «Anulada», leaves every sum
   and review list (033a), and the detail lists the change with the reason, who and when.
2. **Given** that cancellation, **When** it is saved, **Then** the purchase's points are taken back
   (down to zero, with a «Puntos insuficientes» warning for any shortfall), its host earnings add up
   to zero, and a booking it fulfilled goes back to its earlier state, as with a business's own
   cancellation (specs 029, 030, 031).
3. **Given** a cancelled purchase that was billed, **When** the next statement closes, **Then** it has
   one «Corrección» adjustment line that takes back the billed commission.
4. **Given** a cancelled purchase, **When** staff open it, **Then** «Corregir monto» and «Anular
   compra» are not offered, and a direct request is refused with «Esta compra ya está anulada».

---

### User Story 4 - See what Guidesk changed (Priority: P3)

A Dueño opens Estado and sees the month's adjustment lines, now including «Canje revertido por
Guidesk». Staff open a purchase or redemption and see every change Guidesk made, newest first.

**Why this priority**: It closes the loop for the business and for the next staff member, but the
email and the admin log already carry the facts.

**Independent Test**: After the changes above, open Estado as the Dueño for the running month and
for the closed month after, and the A4 details as staff.

**Acceptance Scenarios**:

1. **Given** a reversal adjustment on a statement, **When** the Dueño opens Estado for that month,
   **Then** it lists «Canje revertido por Guidesk · 80 puntos · canjeado en noviembre», with no
   amount, as redemptions are shown today.
2. **Given** a purchase changed by staff more than once, **When** staff open it, **Then** the detail
   lists each change newest first.

---

### Edge Cases

- Staff write the same total as the current one: refused with «El monto es el mismo», nothing is
  saved.
- Two staff change the same purchase at once: the second sees the current state («Ya lo cambió
  <name>» for a cancellation or reversal; a correction applies to the amount it saw only if it has
  not changed, otherwise «El monto cambió, revisa de nuevo»).
- A business corrects a purchase within its window while staff correct it too: whichever commits
  second sees the amount the first saved; the correction checks the amount staff saw.
- A purchase corrected after its host share was paid out: the difference is a new earning entry,
  so the next payout adds or takes it, as for a business's correction (spec 031).
- A redemption reversed after the shop's statement for that month was paid: the adjustment goes on
  the next statement; a paid statement never changes.
- A business that left the network: its purchases and redemptions can still be changed; its next
  statement is issued for the adjustment alone, as spec 031 issues one for any adjustment.
- A demo business's purchase or redemption: staff can change it the same way; demo businesses are
  never billed (spec 031b), so no adjustment appears.
- A business with no owner access or no owner email: the change is saved and no email is sent; the
  detail says «Este comercio no tiene a quién escribir».
- A purchase whose invoice review is «Aclaración pedida»: a correction does not change the review;
  staff mark it «Factura correcta» when they are done.
- A purchase with an open warning: a correction or cancellation does not close the warning.
- The guest's stay or code was deleted: the purchase and redemption keep their records, and the
  points change applies only while the code exists.

## Requirements *(mandatory)*

### Functional Requirements

**Purchase corrections and cancellations**

- **FR-001**: Staff MUST be able to correct the total of any live purchase, at any age, to a whole
  number of colones from ₡1 to ₡5 000 000 that differs from its current total, with a reason of 1 to
  500 characters.
- **FR-002**: Staff MUST be able to cancel any live purchase, at any age, with a reason of 1 to 500
  characters. A cancelled purchase MUST NOT be corrected, cancelled again or brought back.
- **FR-003**: A correction MUST state the total staff saw; if the purchase's total changed since,
  the correction MUST be refused and nothing saved.
- **FR-004**: A staff correction or cancellation MUST change the guest's points, the host's earnings,
  the booking tie and the statements exactly as a business's correction or cancellation within its
  window does (spec 029 FR-020, spec 030, spec 031 FR-003 and FR-004), in the same transaction.
- **FR-005**: Each staff correction or cancellation MUST be stored with the purchase, the kind, the
  total before and after, the reason, the staff member and the time, and MUST never be edited or
  deleted.
- **FR-006**: Staff MUST NOT be able to replace a purchase's invoice photo; only the business can,
  within its window. *(2026-12-21, spec 039 FR-031: the same holds for adding a photo to a purchase
  registered without one.)*

**Redemption reversals**

- **FR-007**: Staff MUST be able to reverse any redemption, whole, once, with a reason of 1 to 500
  characters.
- **FR-008**: A reversal MUST give the guest's code back exactly the redemption's points, in one
  points entry linked to the redemption, in the same transaction.
- **FR-009**: A reversed redemption that was never credited MUST never be credited. A reversed
  redemption already credited on a statement MUST add one adjustment line of its agreed cost to the
  business's next statement, with the month it was redeemed. A redemption MUST have at most one
  credit line and at most one reversal line.
- **FR-010**: Each reversal MUST be stored with the redemption, the reason, the staff member and the
  time, and MUST never be edited or deleted.

**Confirmation, log and notice**

- **FR-011**: Correcting, cancelling and reversing MUST require a passkey check within the last 10
  minutes, like «Levantar pausa».
- **FR-012**: Each change MUST write exactly one admin log entry in the same transaction, with the
  staff member, the action, the target, the business, and the before and after state including the
  reason.
- **FR-013**: After a change commits, each active owner access of the business MUST get one email in
  its language, with the date, the masked code, what changed (old and new amounts; or the cancelled
  amount; or the items and points) and the reason, and Guidesk's contact address. Nothing MUST be
  sent when the change fails.

**Where staff act**

- **FR-014**: The A4 purchase detail (033a FR-021) MUST offer «Corregir monto» and «Anular compra»
  for a live purchase, each in a dialog that shows the current amount and what will change
  (commission and the guest's points), and MUST list the purchase's staff changes newest first.
- **FR-015**: «Todas las compras» MUST offer a «Compras · Canjes» switch. «Canjes» MUST list
  redemptions newest first, 50 per page, filtered by month (default the current one), business or
  code (a code spans every month), each with the shop, the masked code, the points, the date and
  «Revertido» when it applies.
- **FR-016**: A redemption's detail MUST show the shop, the masked code, the date, the items with
  their points, the total points, and «Revertir canje» while it is not reversed; once reversed, the
  reason, who and when.
- **FR-017**: A1 and A4 MUST count a reversed redemption nowhere a live one is counted, and a staff
  change MUST show in «Todas las compras» as «Corregida» or «Anulada» like a business's.

**What the business and the guest see**

- **FR-018**: Estado (P5) MUST list a reversal adjustment as «Canje revertido por Guidesk» with the
  points and the month it was redeemed, and no amount, in the running month and in the closed
  month that carries it. A reversed redemption not yet credited MUST NOT be listed.
- **FR-019**: The guest's points history MUST show a reversal as «Canje revertido» with the shop and
  the points added.

**Access**

- **FR-020**: Every read and write in this spec MUST be refused to anyone who is not staff, on the
  server and in the database; a business or a guest MUST NOT be able to write a staff change or a
  reversal by any path.
- **FR-021**: Codes MUST be shown masked in every list, detail, dialog and email, except the code
  filter's own input and its results, as in 033a.
- **FR-022**: Every text MUST exist in Spanish and English, and every page and dialog MUST meet
  WCAG 2.2 AA at 390 and 1280 px.

### Key Entities

- **Purchase staff change**: a purchase, the kind (correction or cancellation), the total before and
  after, the reason, the staff member, the time. Append-only.
- **Redemption reversal**: a redemption (at most one), the reason, the staff member, the time.
  Append-only.
- **Points entry** (spec 028): gains the reversal source, which gives back a redemption's points.
- **Statement line** (spec 031): an adjustment may now name a redemption (a reversal) instead of a
  purchase.
- **Admin log entry** (spec 027): three new actions: purchase corrected, purchase cancelled,
  redemption reversed.
- **Change email**: one per owner of the business, in their language.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A staff member can correct a purchase or reverse a redemption, from opening it to the
  saved change, in under 1 minute including the passkey check.
- **SC-002**: After any sequence of business and staff corrections, cancellations and reversals,
  each purchase's points, host earnings and billed commission add up to its current values, and
  each statement's total equals the sum of its lines (checked by the test suite over every case in
  this spec).
- **SC-003**: No closed statement and no paid payout changes because of a staff change.
- **SC-004**: 100 % of staff changes have one admin log entry and one stored change record; a failed
  change leaves none.
- **SC-005**: Non-staff accounts get the not-found answer on every endpoint of this spec, and the
  database refuses their direct writes.
- **SC-006**: The new dialogs and the «Canjes» list pass the automated accessibility check with no
  violations at 390 and 1280 px, and every portal route stays within the bundle budget.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **Spoofing**: a business account calling the staff endpoints to change its own purchases after the
  window, or to reverse redemptions it should pay for.
- **Tampering**: a staff session without a fresh passkey changing money; a change that edits a
  closed statement or a paid payout; a crafted request moving another business's purchase.
- **Repudiation**: a staff member denying a change.
- **Information disclosure**: full codes or guests' data in the change emails; a business seeing
  another business's changes.
- **Denial of service**: a burst of changes slowing the till; repeated reversals inflating points.
- **Elevation of privilege**: the database's staff path being reachable from a business session.

### Controls Applied

- Staff-only routes behind the admin guard (not-found for others) and passkey step-up within 10
  minutes on every write.
- In the database, the staff change and the reversal are rows only staff may insert, whose triggers
  apply the change; the application role cannot update a purchase after the window or touch a
  redemption by any other path. Both tables are append-only.
- A reversal is unique per redemption; points come back once.
- The admin log entry is written in the change's transaction; emails are queued after commit.
- Statement and payout rows stay append-only and paid ones never change; every change reaches money
  only through the next statement and the next payout.
- Emails go only to the business's own owner accesses, built on the server; codes are masked.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: A business or guest session calling any endpoint of this spec gets the not-found
  answer, and a direct insert of a staff change or a reversal by a non-staff session is refused by
  the database.
- **AC-SEC-002**: A change without a passkey check in the last 10 minutes is refused and changes
  nothing.
- **AC-SEC-003**: A second reversal of the same redemption is refused and the guest's balance moves
  once.
- **AC-SEC-004**: No staff change alters a closed statement's lines or totals or a paid payout's
  lines.
- **AC-SEC-005**: Every change leaves exactly one admin log entry and one change record, and a change
  that fails halfway leaves neither and sends no email.
- **AC-SEC-006**: A business's correction outside its 30-minute window is still refused, by the
  panel and by the database.

### Official Channels and Optional Guide

No platform integration is added. The guide and the guest's access to the property are unchanged;
Benefits stays optional.

## Assumptions

- The money rules are spec 031's: a statement bills each purchase's current commission minus what
  earlier lines billed, and the host's share follows the purchase through append-only entries.
  This spec adds the reversal line; it changes no other rule.
- Staff may change purchases and redemptions of any age; the evidence (photo, location) may have
  been purged by then, and the change still works.
- A staff change does not close an open warning, a pending report or an invoice review; staff close
  those as in 033a.
- Guidesk's contact address for business questions is the one the provider panel already shows.
- The demo network's businesses (spec 031b) can be changed for checks on staging; they are never
  billed.
- The guest is not emailed; their points history shows the change.
- Staff are few (the founding team); no second approval is needed beyond the passkey.

## Out of scope

- Replacing an invoice photo as staff, and editing a purchase's time, location or rates.
- Partial reversals of a redemption, and reversing a reversal.
- Changing a closed statement or a paid payout in place.
- Bringing a cancelled purchase back.
- A list of the guest's past reports in G6 (founder decision, 2026-12-15).
