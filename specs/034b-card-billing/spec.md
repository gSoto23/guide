# Feature Specification: Card billing for plans (034b)

**Feature Branch**: `034b-card-billing`

**Created**: 2026-12-15

**Status**: Draft, founder questions confirmed (built after V2b)

**Input**: User description: "034b Card billing, the second half of spec 034
([specs/034-plans-billing](../034-plans-billing/spec.md), User Stories 5 to 7 and FR-030 to FR-035
as an outline). The owner saves a card on Tilopay's hosted page; with a card on file the owner
changes their houses' plans; one monthly charge in arrears, prorated by day, confirmed only
server-side; declined cards; receipts; A7's «Tarjeta falló». Tilopay is the gateway (founder,
2026-12-15). The simulated adapter stays the default and is refused in production (SEC-21). No
Tilopay account, keys or terms: the real adapter waits for the founder's Tilopay sandbox (OQ-01,
OQ-13, OQ-37)."

## Overview

034a ([PR #126](https://github.com/gSoto23/guide/pull/126)) gave each house a plan: Free (USD 0, at
most 2 active per account), Pro (USD 5) and Business (USD 10) a month per house, with volume prices
per account set by staff in A7. Today only staff change plans, and nothing is charged.

034b adds the card and the monthly charge, as the founder confirmed on 2026-12-15 (spec 034,
questions 2 and 7 to 12):

- The account's owner saves a card on the gateway's hosted page. Guidesk never sees card data and
  keeps only the gateway's token, the brand and the last four digits.
- With a card on file, the owner changes each house's plan and picks the plan of each new house.
- On the 1st, each account is charged once for the month just ended, for the days each house spent
  on each paid plan, at the account's prices. A charge counts as paid only after Guidesk confirms it
  with the gateway, server-side.
- A declined charge is retried on days 3 and 7; the owner gets emails and a banner; A7 shows
  «Tarjeta falló». After the last retry the paid houses count as Free for the reply cap until a
  charge succeeds. Guides, houses, Benefits and the chat's handover never stop (PRD FR-31.3).
- Each paid charge emails a receipt in USD with a simulated reference until OQ-01 brings real
  invoices.

**Gateway.** Tilopay is the gateway (founder, 2026-12-15; [ADR-0007](../../docs/architecture/adr/0007-tilopay-initial-payment-provider.md)).
Its public documentation offers what this spec needs: a hosted form that saves a card as a token
without a purchase, a server-side charge of a saved token, a per-charge currency (USD), and a status
query by order number. Its event authenticity check (`OrderHash`) is not public, so Guidesk
confirms every result by asking the gateway for the order's status over its authenticated API; a
redirect or a webhook only starts that check.

**What runs where.** The simulated adapter stays the default: on development, CI and staging it
plays the hosted page and the charges, with signed events, and charges nothing. It is refused in
production. The Tilopay adapter is built behind configuration and tested against the gateway's
published request and response shapes only. It is never called live until the founder has a
Tilopay account and test mode (OQ-01, OQ-13, OQ-37); ADR-0007's confirmation steps 1 to 4 run then.

**Charging starts only when the founder says.** Nothing is charged until staff set the first
billing month, at least 30 days after the notice email to owners (the pilot's promise, spec 034
question 11).

## Clarifications

### Session 2026-12-15

Settled by the founder's answers to spec 034 (all confirmed 2026-12-15): the 034a/034b split (Q1);
the host changes plans alone once a card is on file (Q2); per-account volume prices (Q6); one charge
on the 1st in arrears, prorated by day, no mid-month charges and no refunds (Q7); retries on days 3
and 7, emails, banner, «Tarjeta falló», then the Free reply cap until a charge succeeds, nothing
stops, staff can retry or waive (Q8); USD and a receipt with a simulated reference (Q9); the owner
manages the card and plans, admins see plans and prices, agents see neither (Q10); 30 days' notice
before the first charge (Q11); in 034b the host chooses each new house's plan with a card on file
(Q12); Tilopay as the gateway.

New questions for the founder, sent through the coordinator on 2026-12-15, each with a
recommendation. The founder approved all six on 2026-12-15 («Sí, a todo»). The order of work is the
B6 copy change, then the V2 UX stage (V2a, V2b), then 034b.

- B1: How does charging start? → A (recommended; founder-confirmed 2026-12-15): staff set the first
  billing month in the admin portal («Cobros»: «Empezar a cobrar desde»), at least 30 days after
  that moment. Every owner of an account with paid houses gets the notice email at once, and the
  plan card shows «Cobramos desde el 1 de marzo». Until then nothing is charged, and turning it off
  again stops future charges.
- B2: What happens to houses that staff put on Pro or Business in 034a, in accounts with no card,
  once charging starts? → A (recommended; founder-confirmed 2026-12-15): an account whose monthly
  total is USD 0 (for example a pilot partner with a price of 0 in A7, or a demo account) needs no
  card. The others get the notice email asking for a card; if the first charge finds no card, it
  follows the declined card path (emails, banner, «Sin tarjeta» in A7, retries on days 3 and 7, then
  the Free reply cap). Their houses keep their plans; staff can set a price of 0 or move them.
- B3: After the last retry fails, are the following days billed? → A (recommended; founder-confirmed
  2026-12-15): no. From the day the paid houses count as Free for the reply cap until a charge
  succeeds, those days are not billed, because the account only gets Free replies. The failed month
  itself stays owed until it is paid or staff waive it.
- B4: Can the owner remove the card? → A (recommended; founder-confirmed 2026-12-15): only by
  replacing it while the account has paid houses or an unpaid charge. With no paid house and nothing
  owed, the owner can remove it, and Guidesk deletes the token at the gateway.
- B5: What happens to the card when ownership moves to another member? → A (recommended;
  founder-confirmed 2026-12-15): the card is removed at once (it is the former owner's), the new
  owner is asked to add one, and until the next charge nothing else changes; a charge that finds no
  card follows the B2 path.
- B6 (from the 034a staging check): Hosts now see «Total: USD 15 al mes» with nothing saying they
  are not charged. What should the plan cards say while the pilot is free? → A (recommended;
  founder-confirmed 2026-12-15): «Durante el piloto no se cobra. Te avisamos 30 días antes de
  empezar a cobrar.» under the total on H3's «Plan de este mes» and H14's Plan card, shipped as a
  small copy change now rather than waiting for 034b. Once staff set the first billing month (B1),
  it becomes «Cobramos desde el 1 de marzo» with the date.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Save a card (Priority: P1)

The owner opens the Plan card in «Ajustes» and chooses «Agregar tarjeta». Guidesk opens the
gateway's hosted page; the owner types the card there and comes back to «Tarjeta •••• 4242 ·
Visa · Cambiar». Guidesk keeps only the gateway's token, the brand and the last four digits.

**Why this priority**: Without a card, nothing else in 034b can happen.

**Independent Test**: On staging (simulated), an owner saves a card and sees it on the Plan card;
the database holds a token, a brand and four digits, and no card number.

**Acceptance Scenarios**:

1. **Given** an owner with no card, **When** they choose «Agregar tarjeta» and complete the hosted
   page, **Then** the Plan card shows the brand and the last four digits once the gateway confirms
   the save server-side.
2. **Given** the hosted page comes back with a failure or the owner cancels, **When** they return,
   **Then** no card is saved and the card shows «No pudimos guardar la tarjeta».
3. **Given** a return address that was altered or replayed, **When** Guidesk checks it with the
   gateway, **Then** nothing is saved.
4. **Given** an admin or an agent, **When** they open «Ajustes», **Then** an admin sees the card's
   brand and last four digits with no actions, and an agent sees no Plan card.
5. **Given** an owner with a card, **When** they choose «Cambiar» and save another card, **Then** the
   new card replaces the old one and the old token is deleted at the gateway.

---

### User Story 2 - The owner changes plans (Priority: P1)

With a card on file, the owner changes a house's plan from the Plan card or the house's page, and
picks the plan of each new house. The 2-Free limit still holds.

**Why this priority**: The founder's model is that hosts choose their plans (Q2); staff assign plans
only until a card exists.

**Independent Test**: An owner with a card moves a house from Free to Pro and a third house is
created on Business; the cap and the month's estimate follow at once.

**Acceptance Scenarios**:

1. **Given** an owner with a card, **When** they move a house from Free to Pro, **Then** the house is
   Pro from that moment, the reply cap gains 100 (and loses the Free 50 if no Free house is left),
   and the estimate for the month counts Pro from today.
2. **Given** an owner without a card, **When** they try to move a house to a paid plan, **Then** it
   is refused with «Agrega una tarjeta para usar Pro o Business» and a link to add one.
3. **Given** an owner with 2 Free houses, **When** they move a third house to Free or create one
   on Free, **Then** it is refused with `plan_limit_reached`, as in 034a.
4. **Given** an owner with a card and 2 Free houses, **When** they create a house, **Then** they pick
   Pro or Business for it, and it starts on that plan.
5. **Given** an admin or an agent, **When** they try to change a plan, **Then** it is refused (only
   the owner changes plans).
6. **Given** an owner moves a house down to Free mid-month, **When** the month is charged, **Then**
   only the days on Pro are billed, and replies already used stay counted.

---

### User Story 3 - One monthly charge (Priority: P1)

On the 1st, every account with billable days in the month just ended gets one charge for the days
each house spent on each paid plan, at that day's prices. The charge is paid only when the gateway
confirms it server-side. The owner gets a receipt.

**Why this priority**: The monthly charge is the revenue the plans exist for.

**Independent Test**: On staging, a month with 1 Pro house for 31 days and 1 Business house for 10
days at list prices gives one charge of USD 5.00 + USD 3.23 = USD 8.23, paid after the simulated
gateway confirms it, and one receipt.

**Acceptance Scenarios**:

1. **Given** an account with paid days last month and a card, **When** the 1st's run charges it,
   **Then** one charge is created for the total, sent to the gateway, and marked paid only after the
   gateway's status confirms it.
2. **Given** the charge call times out, **When** the run tries again, **Then** it first asks the
   gateway for that order's status and never charges the month twice.
3. **Given** an account whose total is USD 0 (Free houses only, or prices of 0), **When** the run
   reaches it, **Then** no charge and no receipt are made.
4. **Given** a paid charge, **When** it is confirmed, **Then** the owner gets a receipt with the
   month, each house with its plan, days and amount, the total in USD, the card's brand and last four
   digits, and the reference.
5. **Given** a demo account, **When** the run reaches it, **Then** it is never charged.
6. **Given** charging has not started (B1), **When** the 1st comes, **Then** nothing is charged and
   the Plan card shows the estimate only.

---

### User Story 4 - A declined card (Priority: P2)

When a charge is declined, the owner is told by email and by a banner in the portal and can change
the card; Guidesk retries on days 3 and 7. After the last retry, the paid houses count as Free for
the reply cap until a charge succeeds. Nothing stops.

**Why this priority**: Declines happen every month for some cards; the path must be clear and must
never break a guest's guide.

**Independent Test**: On staging, a simulated decline card fails on the 1st, the 4th and the 8th;
the owner gets three emails, the banner shows, A7 shows «Tarjeta falló», and the cap drops to 50
after the third failure; saving a new card retries at once and restores the cap when it succeeds.

**Acceptance Scenarios**:

1. **Given** a declined first attempt, **When** it is confirmed declined, **Then** the owner gets an
   email, owners and admins see the banner «No pudimos cobrar tu plan», and A7 shows «Tarjeta falló».
2. **Given** a declined charge, **When** days 3 and 7 after the first attempt come, **Then** Guidesk
   retries once each day, with no other automatic retry.
3. **Given** the last retry fails, **When** the cap is next read, **Then** paid houses count as Free,
   so the cap is 50 whatever custom cap staff set, and guides, houses, Benefits and the handover
   keep working.
4. **Given** an open failed charge, **When** the owner saves a new card, **Then** Guidesk retries the
   charge at once, and on success the cap returns to the plans' sum.
5. **Given** an open failed charge, **When** staff retry it or waive it in A7 with their passkey and a
   note, **Then** it is retried or closed as waived, with an admin log entry.

---

### User Story 5 - Staff see and act on billing (Priority: P2)

In A7, staff see each account's card state («Tarjeta •••• 4242», «Sin tarjeta», «Tarjeta falló»),
the charges by month with their state, and can retry or waive an open charge. Staff start or stop
charging for everyone (B1).

**Why this priority**: Staff handle the exceptions; the founder decides when charging starts.

**Independent Test**: Staff open an account with a failed charge, waive it with a note and their
passkey; the account is «Al día», the admin log has the entry, and the owner's banner is gone.

**Acceptance Scenarios**:

1. **Given** the accounts list, **When** staff filter «Tarjeta falló», **Then** they see the accounts
   with an open failed charge.
2. **Given** an account, **When** staff open it, **Then** they see the card's brand and last four
   digits (never a token), and its charges: month, total, state, attempts and reference.
3. **Given** staff without a fresh passkey, **When** they retry, waive or change the billing start,
   **Then** nothing changes.
4. **Given** staff set the first billing month, **When** they save, **Then** it must be at least 30
   days away, the notice emails go out once, and the admin log records it.

### Edge Cases

- A house removed mid-month is billed for its active days only; a restored house counts again from
  the restore.
- A plan change and a removal on the same day: a day counts on the plan the house had at the end of
  that day (UTC); a house active for any part of a day counts that day.
- A volume price changed mid-month applies from the next day.
- A month with no paid day, or a total of USD 0, makes no charge and no receipt.
- Rounding: each house's amount is its price × days ÷ days in the month, rounded to the cent half
  up; the charge is the sum of the houses' amounts.
- The gateway is down on the 1st: the run retries the call later that day; only a confirmed decline
  counts as a failed attempt.
- A late confirmation of an attempt that Guidesk already marked failed: the gateway's status wins,
  and a later attempt for the same month is not sent once one is confirmed paid.
- The owner deletes the workspace: the card is deleted at the gateway; days already used are charged
  on the 1st if the account still exists, and nothing is charged after it is purged.
- Ownership moves (B5): the card is removed; a charge that finds no card follows B2.
- A card saved while a failed charge is open retries it once at once; it does not count against the
  day 3 and day 7 retries.
- Staff waive a month: the charge is closed as waived; the cap returns to the plans' sum.
- Two runs on the 1st (a redeploy or a retry): one charge per account and month, enforced in the
  database.
- The gateway returns an error inside a success status: the body decides, not the status.
- Card testing through «Agregar tarjeta»: limited per account and per user (FR-024).

## Requirements *(mandatory)*

### Functional Requirements

**Card on file**

- **FR-001**: Card data MUST be collected only on the gateway's hosted page (tokenization without a
  purchase). Guidesk MUST keep only the gateway's token, the brand, the last four digits and, when the
  gateway gives it, the expiry month; never a card number or a security code.
- **FR-002**: A card MUST count as saved only after Guidesk confirms the save with the gateway
  server-side; the browser's return alone MUST NOT save a card.
- **FR-003**: Only the account's owner MUST be able to add, replace or remove the card; admins MUST
  see its brand and last four digits; agents MUST see nothing about it.
- **FR-004**: A replaced or removed card's token MUST be deleted at the gateway; removing the last
  card MUST be refused while the account has a paid house or an unpaid charge (B4).
- **FR-005**: When ownership moves to another member, the card MUST be removed at once and the new
  owner asked to add one (B5).
- **FR-006**: The token MUST be stored as restricted data, encrypted at rest, and never returned by
  any API, shown to staff or written to logs.

**Plans chosen by the owner**

- **FR-007**: With a card on file, the owner MUST be able to change each house's plan and pick the
  plan of each new house; the 2-Free limit (034a) MUST still hold.
- **FR-008**: Without a card, a change to Pro or Business MUST be refused with
  `card_required`; moves to Free and the 034a rule for new houses (the account's extra-house plan
  set by staff) MUST keep working.
- **FR-009**: Only the owner MUST change plans from the portal; staff keep A7's per-house plans for
  exceptions.
- **FR-010**: A plan change MUST apply to the reply cap at once and to the money from that day (by
  the day's end plan).

**The month's days and the charge**

- **FR-011**: Guidesk MUST record, for each day (UTC), each active house's plan and the account's
  price for it; the month's charge MUST be computed from those days only.
- **FR-012**: Each house's amount MUST be its days on each paid plan × that day's price ÷ the days in
  the month, rounded to the cent half up; the charge MUST be the sum, in USD.
- **FR-013**: On the 1st, each account with a total above USD 0 MUST get exactly one charge for the
  month just ended, enforced in the database; demo accounts and accounts at USD 0 MUST get none.
- **FR-014**: A charge MUST be sent with a Guidesk order number unique to the account, month and
  attempt; after a timeout or an unknown result, Guidesk MUST ask the gateway for that order's
  status before any new attempt.
- **FR-015**: A charge MUST be marked paid or declined only from the gateway's status, read
  server-side over its authenticated API (or a signed event whose signature Guidesk verifies);
  redirects and unverified webhooks MUST only start that check.
- **FR-016**: Charges MUST move through one state machine (scheduled → sent → paid | declined →
  retry scheduled → … → failed | waived), where every move is idempotent and recorded with its time
  and cause.
- **FR-017**: Each paid charge MUST email the owner a receipt: the month, each house with its plan,
  days and amount, the total in USD, the card's brand and last four digits, and the reference
  (simulated until OQ-01).
- **FR-018**: Nothing MUST be charged before the first billing month set by staff (B1); setting it
  MUST send the notice email once to every owner of an account with paid houses, at least 30 days
  before the first charge.

**Declines**

- **FR-019**: A declined charge MUST be retried on days 3 and 7 after the first attempt, once each;
  each confirmed decline MUST email the owner; owners and admins MUST see a banner while a charge is
  open; A7 MUST show «Tarjeta falló».
- **FR-020**: After the last retry fails, the account's paid houses MUST count as Free for the reply
  cap (the cap becomes 50, whatever custom cap staff set) until a charge succeeds or staff waive
  it; the following days MUST NOT be billed (B3). Guides, houses, Benefits and the handover MUST
  never stop.
- **FR-021**: Saving a new card while a charge is open MUST retry it once at once.
- **FR-022**: A charge that finds no card MUST follow the decline path (B2), with «Sin tarjeta» in
  A7 instead of «Tarjeta falló».

**Staff (A7 and the billing start)**

- **FR-023**: A7 MUST show each account's card state and charges, and let staff retry or waive an
  open charge and set or clear the first billing month, each with the passkey step-up within 10
  minutes, a note and an admin log entry.
- **FR-024**: «Agregar tarjeta» MUST be limited to 5 starts per account per day and 10 per user per
  day, besides the gateway's own fraud tools.

**Gateway adapters**

- **FR-025**: The payments port MUST offer: start a card save (hosted page), confirm a card save,
  delete a card, charge a saved card with an order number, and read an order's status. Amounts MUST
  be integer cents.
- **FR-026**: The simulated adapter MUST stay the default outside production, play the hosted page
  and the gateway's answers (including declines and timeouts) with signed events, charge nothing,
  and MUST be refused when the app runs in production.
- **FR-027**: The Tilopay adapter MUST be selected only by configuration, with its credentials in
  the secret store; it MUST be tested against the gateway's published request and response shapes,
  and MUST NOT be called live until the founder's Tilopay test mode exists (ADR-0007 confirmation).

### Key Entities

- **Card on file**: per account; the gateway's token (restricted, encrypted), brand, last four
  digits, the expiry month when known, who added it and when, and when it was removed.
- **Billable day**: per house and day (UTC): the plan at the day's end and the account's price for
  it; Free days are recorded for the receipt's clarity but cost nothing.
- **Monthly charge**: per account and month: the total in cents, the currency (USD), the state, the
  first attempt's day, the receipt's reference, and who waived it, with the note.
- **Charge attempt**: per charge: the order number, when it was sent, the gateway's answer (paid,
  declined with its code, unknown), and when it was confirmed.
- **Billing start**: one setting: the first billing month and when the notice went out.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: No card number or security code is stored, logged or sent through Guidesk, in 100 % of
  card saves (checked by test and by a search of the stored data and logs).
- **SC-002**: Each account is charged at most once per month, including after timeouts, redeploys
  and two runs at once.
- **SC-003**: A charge is never marked paid without the gateway's confirmed status; forged or
  replayed returns and webhooks change nothing.
- **SC-004**: Each charge equals the sum of its billable days to the cent, and the receipt shows the
  same lines.
- **SC-005**: A declined card never stops a guide, a house, Benefits or the chat's handover.
- **SC-006**: An owner saves a card and moves a house to Pro in under 2 minutes.
- **SC-007**: Nothing is charged before the first billing month, and every affected owner got the
  notice at least 30 days before it.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **Spoofing**: a forged return or webhook claiming a card was saved or a charge paid; an admin or
  agent acting as the owner to add a card or change plans.
- **Tampering**: changing the amount, the month or the order number; marking a charge paid; a plan
  change without a card; a replayed return binding another card's token.
- **Repudiation**: an owner denying a plan change or a charge; staff denying a waiver.
- **Information disclosure**: card data reaching Guidesk; the token leaking through an API, a log or
  A7; billing details shown to agents.
- **Denial of service**: card testing through «Agregar tarjeta»; a gateway outage on the 1st
  blocking the run.
- **Elevation of privilege**: a host session writing a plan, a card or a charge state directly.

### Controls Applied

- SEC-21: the gateway's hosted page only (no SDK card fields, never server-to-server), so Guidesk
  stays in SAQ A; charges and card saves confirmed only by a server-side status read (or a verified
  signature); an idempotent state machine with one charge per account and month in the database;
  the simulated adapter refused in production.
- The token is restricted data, encrypted with the vault, never returned or logged (SEC-06 class).
- Owner-only routes for the card and plan changes, with the step-up rules of the account settings;
  plan changes by the owner go through one database function that checks the role, the card and the
  Free limit under the account's lock; the application role still cannot write a plan directly.
- Staff writes (retry, waive, billing start) behind the admin guard, the passkey step-up and the
  admin log (SEC-27).
- Rate limits on starting a card save (FR-024) and the gateway's fraud tools.
- Every plan change, card change and charge state change is a security event or an admin log entry.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: A forged or replayed return, and an unverified webhook, never save a card or mark
  a charge paid.
- **AC-SEC-002**: An admin, an agent or another account's owner cannot add a card, change a plan or
  read a token.
- **AC-SEC-003**: Two runs, a timeout and a retry never create two paid charges for one month.
- **AC-SEC-004**: The simulated adapter cannot start in production, and the Tilopay adapter cannot
  start without its secrets.
- **AC-SEC-005**: More than the allowed card-save starts are refused and logged.

### Official Channels and Optional Guide

No platform integration is added. The guide, the chat's handover and the guest's access to the
house never depend on a card or a charge.

## Assumptions

- Days and months are UTC, the same month as the reply cap (spec 011). The 034a staging check found
  that the reset shows as «31 dic, 18:00» in Costa Rica time; if that follow-up moves the reply
  month to Costa Rica time, billing days follow the same clock.
- Prices are in USD; the account's prices on a day are its volume prices, or the list prices.
- Tilopay's public documentation (read 2026-12-15) describes a hosted tokenization form
  (`processTokenize`), a server-side charge of a saved token (`processRecurrentPayment`), a
  per-charge currency, a status query by order number (`consult`) and card removal. Tilopay's own
  subscription plans are not used: they have a fixed price per plan, and Guidesk's amount changes
  with the houses and days. The Tilopay checklist for the founder lists what must be confirmed and
  enabled on the account ([tilopay-checklist.md](tilopay-checklist.md)).
- Top-ups stay free grants in A7 until OQ-12 sets their price; they are not charged in 034b.
- Taxes and real invoices wait on OQ-01; receipts carry a simulated reference until then.
- Production stays off; staging uses the simulated adapter.
