# Feature Specification: Plans per property and billing (034)

**Feature Branch**: `034-plans-billing`

**Created**: 2026-12-15

**Status**: Draft

**Input**: User description: "034 Plans and billing (n8 in docs/plans/commission-network-implementation.md):
plans per property, Free (USD 0, up to 2 properties), Pro (USD 5) and Business (USD 10); reply caps
Free 50 a month per workspace, Pro 100 and Business 200 per property; top-ups granted in A7;
monthly card billing through the payments adapter, simulated until the founder's gates (OQ-01, a
gateway account, OQ-12); A7 sets volume pricing. The simulated adapter stays refused in production
(SEC-21). Propose an a/b split if it is as big as 033."

## Overview

Today an account has one plan for all its houses (spec 011), with limits from spec 019: Free holds
2 houses, 1 seat and 500 AI replies a month; Pro and Business pool 300 replies per house, with 3
seats on Pro. Staff set the plan in A7 «Cuentas y planes» (spec 027), and the public page says
«Precio por anunciar». Nothing is charged: spec 025 removed the extras payments and kept only the
payments port and its simulated adapter for this spec.

The founder decided on 2026-12-08 ([business model §2.1](../../docs/product/business-model.md),
PRD F31) that plans are per property and can be mixed in one account:

| Plan | Price per month | Houses | AI replies per month |
|---|---|---|---|
| Free | USD 0 | Up to 2 per account | 50 per account, if it has a Free house |
| Pro | USD 5 per house | No limit | 100 per house |
| Business | USD 10 per house | No limit | 200 per house |

Replies pool across the account: 2 Pro, 1 Business and 1 Free cost USD 20 a month and give 450
replies. Plans differ only in houses and replies; every plan has the guide, the chat and Benefits.
At the cap the chat hands over to the host and the guide keeps working; the service is never
suspended (FR-31.3). Staff grant top-ups and set volume prices in A7.

034 is as big as 033, so it is split the same way (question 1):

- **034a «Plans per property»**: each house has a plan; the new caps and the Free house limit; seat
  limits removed; H3 shows each house's plan and the month's total; H14 shows the plan per house,
  the replies and the price; A7 assigns plans per house, a custom reply cap and a volume price per
  account; the public page shows the prices; existing accounts move to the new model. Staff assign
  paid plans, as PRD FR-31.4 says for the time before a gateway exists. Nothing is charged.
- **034b «Card billing»**: a card saved on the gateway's hosted page (Tilopay, confirmed by the
  founder on 2026-12-15); hosts change their own houses' plans once a card is on file; one monthly
  charge through the payments port, confirmed only by a verified gateway event; what happens when a card is declined; receipts; A7's «Tarjeta falló»;
  the simulated adapter refused in production. The gateway stays simulated: no account, sandbox,
  credentials or third-party terms until the founder's gates (OQ-01, OQ-13, OQ-37, OQ-12).

This spec details 034a. 034b is outlined here (User Stories 5 to 7, FR-030 onwards) and gets its own
spec after 034a merges, built on the founder's confirmed answers to questions 7 to 10.

## Clarifications

### Session 2026-12-15

Questions sent to the founder through the coordinator on 2026-12-15, each with a recommendation.
The founder approved all twelve on 2026-12-15 («si, las doce y toma en cuenta que para el pago y
manejo de tarjetas se usara tilopay por ahora»), including the 034a/034b split and Q12's
per-account rule for new houses with «no se pueden agregar» as the default.

- Q1: Split 034 into 034a (plans per property, caps, A7, H3, H14, public prices; nothing charged)
  and 034b (card on file, monthly charge, declined cards, receipts)? → A (recommended; founder-confirmed 2026-12-15):
  yes, as in the overview.
- Q2: Until a gateway exists, who changes a house's plan? → A (recommended; founder-confirmed 2026-12-15): staff, in A7
  (PRD FR-31.4). The host sees each house's plan and price, and «Cambiar plan» writes to Guidesk.
  From 034b the host changes plans alone once a card is on file (simulated on staging).
- Q3: Do seat limits stay? → A (recommended; founder-confirmed 2026-12-15): no. Every plan has any number of team
  members, since plans differ only in houses and replies (business model §2.1).
- Q4: Which custom limits does A7 keep per account? → A (recommended; founder-confirmed 2026-12-15): a custom monthly
  reply cap (for large managers) and the volume price. The custom house and seat limits go: more
  houses means Pro or Business; the Free limit of 2 houses is fixed.
- Q5: What happens to existing accounts (staging data is synthetic)? → A (recommended; founder-confirmed 2026-12-15):
  every house takes its account's plan of today. A Free account with more than 2 active houses (only
  possible with a custom limit) keeps its 2 oldest on Free and moves the rest to Pro, with an admin
  log note. Demo accounts' houses are Pro, as today. Custom house and seat limits are cleared; a
  custom reply cap and top-ups stay. The new caps apply from the deploy (Free drops from 500 to 50
  a month). The old account plan columns are dropped (removed feature, synthetic data). Nothing is
  charged.
- Q6: How does A7 set volume pricing (OQ-46 is open)? → A (recommended; founder-confirmed 2026-12-15): per account, a
  monthly price per house for Pro and for Business in USD, replacing USD 5 and USD 10 for that
  account; empty means the list price. The host sees their own price. 034b charges it.
- Q7 (034b): When is the card charged, and how are mid-month changes handled? → A (recommended; founder-confirmed
  2026-12-15): one charge on the 1st for the month just ended, by the days each house spent on each
  paid plan (in arrears, prorated by day). No mid-month charges and no refunds; a plan change
  applies to the replies at once and to the money by day.
- Q8 (034b): What happens when a card is declined? → A (recommended; founder-confirmed 2026-12-15): two retries, 3 and 7
  days after the first attempt; each failure emails the owners and shows a banner in the portal; A7
  shows «Tarjeta falló». After the last retry fails, the account's paid houses count as Free for the
  reply cap (the cap drops to 50) until a charge succeeds. Guides, houses, Benefits and the chat's
  handover never stop (FR-31.3). Staff can retry or waive the month in A7.
- Q9 (034b): Currency and receipts? → A (recommended; founder-confirmed 2026-12-15): charged in USD; each charge emails a
  receipt with a simulated reference until OQ-01 brings real invoices, as statements do (spec 031).
- Q10 (034b): Who manages billing? → A (recommended; founder-confirmed 2026-12-15): the account's owner adds or changes
  the card and changes plans; admins see the plans and the price; agents (invitados) see neither, as
  today.
- Q11: Does the public page show the prices now? → A (recommended; founder-confirmed 2026-12-15): yes, USD 0, USD 5 and
  USD 10 a month per house, with «Gratis hasta 2 propiedades, sin tarjeta». The terms keep the
  pilot's promise of 30 days' notice before any charge until the founder starts charging.
- Q12 (sent after the others): In 034a, how does a manager add a third house, since staff can only
  change houses that exist? → A (recommended; founder-confirmed 2026-12-15): A7 sets, per account, the plan of extra
  houses: «Casas nuevas después de las 2 Free: Pro, Business o no se pueden agregar» (the default).
  A new house is Free while the account has room for Free houses, and otherwise takes that plan or
  is refused. Accounts on Pro or Business today keep adding houses on their plan. In 034b the host
  chooses each new house's plan, with a card on file.
- Gateway (stated by the founder with the answers, 2026-12-15): Tilopay saves and charges the cards
  for now, which turns ADR-0007's «likely gateway» into a decision. 034b's payments port is
  designed around what Tilopay offers: its hosted payment page or tokenization to save a card (no
  card data in Guidesk, SAQ A), a monthly charge on the saved token, and charges confirmed only by
  a verified server-side event through an idempotent state machine (SEC-21). The simulated adapter
  stays the default and is refused in production; the real Tilopay adapter waits for the founder's
  Tilopay account and sandbox (OQ-01, OQ-13, OQ-37) and ADR-0007's confirmation steps 1 to 4.

Settled by the PRD, not asked: the Free base of 50 replies counts only when the account has at least
one active Free house (FR-31.2), or no active house at all, since an empty account is a Free account
and has nothing that could use them; at the cap the chat hands over and nothing is suspended (FR-31.3);
top-ups stay free grants in A7 until OQ-12 sets their price.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See each house's plan and the month's replies (Priority: P1, 034a)

A host with four houses opens «Propiedades» and sees each house's plan on its card, and «Plan de
este mes: USD 20 · 2 Pro · 1 Business · 1 Free · Respuestas: 212 de 450 · Ver plan ›». In «Ajustes»,
the plan card lists the houses with their plans and prices, the month's total, the replies with a
bar, the top-ups and «Cambiar plan».

**Why this priority**: It is what the host sees every day and what the rest of the feature is about.

**Independent Test**: Give an account 2 Pro, 1 Business and 1 Free house with 212 replies this
month; check H3 and H14 as the owner and as an agent.

**Acceptance Scenarios**:

1. **Given** 2 Pro, 1 Business and 1 Free active houses, **When** the owner opens «Propiedades»,
   **Then** each card shows its plan pill and the plan card shows USD 20, «2 Pro · 1 Business · 1
   Free» and «Respuestas: 212 de 450».
2. **Given** the same account, **When** the owner opens «Ajustes», **Then** the plan card lists the
   four houses with their plan and monthly price, the total USD 20, «Respuestas de IA: 212 de 450
   este mes» with a bar, the top-ups and «Cambiar plan».
3. **Given** an account with a volume price of USD 4 for Pro, **When** the owner opens the plan
   card, **Then** each Pro house shows USD 4 and the total uses it.
4. **Given** an agent (invitado), **When** they open «Propiedades» or «Ajustes», **Then** they see no
   plan card, price or total, as today.
5. **Given** only Pro and Business houses, **When** the owner opens the plan card, **Then** the cap
   has no Free 50.

---

### User Story 2 - The caps follow the houses' plans (Priority: P1, 034a)

Guests' questions count against the account's pooled cap: 50 if it has a Free house, plus 100 per
Pro house and 200 per Business house. At the cap the chat hands over to the host, as today; a
top-up adds replies after the cap.

**Why this priority**: The cap is what the plans sell; the old caps (500, 300 per house) are ten
times the new Free one.

**Independent Test**: An account with 1 Free and 1 Pro house answers 150 questions; the 151st is
handed over with the reason «Tope de respuestas»; a top-up of 50 lets 50 more through.

**Acceptance Scenarios**:

1. **Given** 1 Free and 1 Pro house, **When** the month's 150th reply is sent, **Then** the next
   question is handed over to the host with `monthly_limit` and the guide keeps working.
2. **Given** the same account, **When** staff move the Free house to Business, **Then** the cap is
   300 at once (100 + 200) and the chat answers again.
3. **Given** an account with a custom cap of 2 000, **When** its houses' plans change, **Then** the
   cap stays 2 000.
4. **Given** the 80 % and 100 % emails of spec 011, **When** the new cap is crossed, **Then** they go
   once each per month, as today.

---

### User Story 3 - Free holds 2 houses; more houses need a paid plan (Priority: P1, 034a)

A new house is Free while the account has fewer than 2 active Free houses. After that, a new house
takes the plan staff set for the account's extra houses (Pro or Business), or, by default, cannot
be added: the host is told that more houses need Pro or Business and is pointed to Guidesk; the
import (H4) skips the extra rows with the same reason. Seat limits are gone.

**Why this priority**: It is the one hard limit left, and it replaces today's account house limit.

**Independent Test**: With 2 Free houses, adding a third by hand and by the template is refused;
after staff move one to Pro, a third is added as Free; after staff set extra houses to Pro, a fourth
is added as Pro.

**Acceptance Scenarios**:

1. **Given** 2 active Free houses, **When** the owner adds a house, **Then** it is refused with
   `plan_limit_reached` and the message points to «Cambiar plan».
2. **Given** 1 Pro and 1 Free house, **When** the owner adds a house, **Then** it is created as Free.
3. **Given** 2 active Free houses and a removed Free one, **When** the owner restores the removed
   one, **Then** it is refused the same way; a removed Pro house is restored on Pro.
4. **Given** 2 active Free houses and extra houses set to Pro in A7, **When** the owner imports 5
   houses, **Then** all 5 are created on Pro.
5. **Given** any plan mix, **When** the owner invites a fifth member, **Then** the invitation is sent.

---

### User Story 4 - Staff assign plans and prices in A7 (Priority: P1, 034a)

In «Cuentas y planes», staff open an account and see its houses with their plans, the month's
replies, a custom reply cap and the volume prices. They change one or more houses' plans, the cap
or the prices with a note and their passkey; the admin log records it. The list shows each
account's plan mix and replies, and the public page shows the prices.

**Why this priority**: Until 034b, staff are the only way to put a house on a paid plan.

**Independent Test**: Move two houses of an account to Pro and Business, set a Pro price of USD 4,
and check the host's plan card, the cap and the admin log.

**Acceptance Scenarios**:

1. **Given** an account in A7, **When** staff move a Free house to Pro with a note and their passkey,
   **Then** the house is Pro, the cap follows, and the admin log has the before, the after and the
   note.
2. **Given** an account with 2 Free houses, **When** staff try to move a third house to Free, **Then**
   it is refused with `free_limit_reached`.
3. **Given** two staff saving the same account, **When** the second saves stale values, **Then** it is
   refused with `plan_changed`, as today.
4. **Given** a Pro price of USD 4 and an empty Business price, **When** the host opens the plan card,
   **Then** Pro houses show USD 4 and Business houses USD 10.
5. **Given** the accounts list, **When** staff open it, **Then** each row shows «2 Pro · 1 Free»,
   «212 de 450» and its state (Al día, Llegó al tope or Demostración).

---

### User Story 5 - Save a card (Priority: P1, 034b, outline)

The owner saves a card on the gateway's hosted page (simulated on staging). Guidesk keeps only the
gateway's token, the brand and the last four digits; the plan card shows «Tarjeta •••• 4242 ·
Cambiar». With a card on file, the owner changes each house's plan alone.

### User Story 6 - One monthly charge (Priority: P1, 034b, outline)

On the 1st, each account with paid houses is charged once for the month just ended, prorated by
day (question 7), at its volume or list prices, through the payments port. The charge counts only
after a verified gateway event; the owners get a receipt.

### User Story 7 - A declined card (Priority: P2, 034b, outline)

A declined charge is retried twice; each failure emails the owners and shows a banner; A7 shows
«Tarjeta falló». After the last failure the paid houses count as Free for the cap until a charge
succeeds; nothing else stops (question 8). Staff can retry or waive the month.

---

### Edge Cases

- A house archived mid-month stops counting for the cap at once; restoring it is checked like a new
  house.
- An account with no active houses is a Free account: its cap is 50 and its total USD 0, so a new
  account is never at its cap; the plan card says it has no active houses yet.
- A Free house moved to Pro by staff in an account with a third house waiting: the host can add it.
- Moving the last Free house to Pro removes the Free 50 from the cap at once; replies already used
  stay counted, so the account may be at the cap.
- A demo account's houses are Pro and are never charged; staff may still change them.
- A volume price of USD 0 is allowed (a sponsored account) and shows «USD 0».
- The cap of an account whose replies this month exceed its new, lower cap: the chat hands over until
  the month ends or a top-up arrives; nothing is taken back.
- The import (H4) with more rows than Free room: the first rows that fit are created as Free and the
  rest are skipped with `plan_limit`, as today.
- Two staff changing the same account, or staff and a house creation at once: the account row is
  locked so the Free limit holds.

## Requirements *(mandatory)*

### Functional Requirements

**Plans per house (034a)**

- **FR-001**: Each house MUST have exactly one plan: Free, Pro or Business. Archived houses keep
  their plan but count for nothing.
- **FR-002**: An account MUST have at most 2 active Free houses. Creating, importing or restoring a
  house that would be a third active Free house MUST be refused with `plan_limit_reached`
  (`{limit: 2, used}`), by the API and by the database.
- **FR-003**: A new house MUST be created Free while the account has fewer than 2 active Free houses;
  otherwise it MUST take the account's plan for extra houses (Pro or Business, set by staff), or be
  refused with `plan_limit_reached` when none is set (the default). The import takes what fits and
  skips the rest with `plan_limit`, as today. A removed house is restored on its own plan, under the
  same Free limit.
- **FR-004**: Only staff (through A7) MUST be able to change a house's plan in 034a; the host's
  roles MUST NOT be able to write a house's plan, through the API or the database.
- **FR-005**: Seat limits MUST be removed: invitations are no longer limited by plan, and
  `seat_limit_reached` is no longer answered.

**Caps (034a)**

- **FR-006**: The account's monthly reply cap MUST be its custom cap when staff set one; otherwise
  50 if it has at least one active Free house or no active house, plus 100 per active Pro house
  and 200 per active Business house. The month stays the UTC calendar month.
- **FR-007**: A plan change, a new house or an archived house MUST change the cap at once; replies
  already used this month stay counted.
- **FR-008**: At the cap the chat MUST hand over to the host with `monthly_limit` as today; top-ups
  MUST still be used after the cap, oldest first; the 80 % and 100 % emails MUST go once each per
  month as today; host test questions MUST NOT count.
- **FR-009**: The daily extraction, guide AI and media storage limits MUST keep their formulas, sized
  for an account with only Free houses as today's Free plan and otherwise by its active houses plus
  2.

**What the host sees (034a)**

- **FR-010**: H3 «Propiedades» MUST show, to those who manage the account, each house's plan as a
  pill on its card, and a plan card with the month's total in USD, the plan mix («2 Pro · 1
  Business · 1 Free»), «Respuestas: X de Y» and «Ver plan ›».
- **FR-011**: H14 «Ajustes» MUST show, to those who manage the account, «Plan por propiedad»: each
  active house with its plan and monthly price, the total («USD 20 al mes»), «Respuestas de IA: X de
  Y este mes» with a bar, the top-ups as today, and «Cambiar plan», which writes to Guidesk in 034a.
  The seats meter MUST go; the house meter becomes «Free: X de 2».
- **FR-012**: Prices MUST be the account's volume price when staff set one, otherwise USD 5 for Pro
  and USD 10 for Business; Free is USD 0. Amounts are whole cents in USD.
- **FR-013**: Agents (invitados) MUST NOT see plans, prices or totals, as today.
- **FR-014**: The public page MUST show Free USD 0, Pro USD 5 and Business USD 10 a month per house,
  the replies of each, and «Gratis hasta 2 propiedades, sin tarjeta» (question 11).

**Staff in A7 (034a)**

- **FR-015**: The account detail MUST list its houses (active first, then archived) with their plan,
  and let staff change one or more houses' plans in one save, with a note of 1 to 200 characters, a
  passkey check in the last 10 minutes and the optimistic `expected` check of today (`plan_changed`).
- **FR-016**: A save that would leave more than 2 active Free houses MUST be refused with
  `free_limit_reached`; nothing changes.
- **FR-017**: Staff MUST be able to set or clear the account's custom monthly reply cap, its volume
  prices for Pro and for Business (USD, 0 to 1 000 a house a month) and its plan for extra houses
  (Pro, Business or none), with a note and the passkey.
- **FR-018**: Every save MUST write one admin log entry with the before, the after and the note, and
  one security event, in the save's transaction.
- **FR-019**: The accounts list MUST show each account's plan mix, the month's replies («212 de
  450») and its state: Demostración, Llegó al tope or Al día.
- **FR-020**: Top-ups (+50, +100, another amount, and corrections) MUST work as today.

**Moving existing accounts (034a)**

- **FR-021**: The migration MUST give every house its account's plan of today; in a Free account with
  more than 2 active houses, the 2 oldest active houses stay Free and the rest become Pro, each such
  account getting one system admin log entry. Demo accounts' houses become Pro.
- **FR-022**: Custom house and seat limits MUST be cleared; custom reply caps, top-ups and their
  history MUST stay. Accounts on Pro or Business today, and Free accounts with a custom house limit
  above 2, MUST get extra houses on Pro or on their plan, so they keep adding houses. The
  account-level plan columns MUST be dropped once nothing reads them.
- **FR-023**: The guest guide's «Hecho con Guidesk» credit MUST follow the house's own plan (shown on
  Free houses), instead of the account's.

**Card billing (034b, outline)**

- **FR-030**: Only the gateway's hosted page or tokenization MUST collect card data; Guidesk keeps the
  gateway's token, the brand, the last four digits and the expiry month.
- **FR-031**: With a card on file, the owner MUST be able to change each house's plan; a paid plan
  without a card MUST be refused.
- **FR-032**: Each month, each account with paid days MUST get one charge, computed per question 7,
  in USD, at its prices, created idempotently; it MUST count as paid only after a verified gateway
  event, never after a browser redirect alone.
- **FR-033**: A declined charge MUST follow question 8 and never stop a guide, a house, Benefits or
  the handover.
- **FR-034**: The simulated adapter MUST be refused when the app runs in production, and charge
  nothing elsewhere.
- **FR-035**: A7 MUST show «Tarjeta falló» and let staff retry or waive a month, with the passkey and
  an admin log entry.

### Key Entities

- **House plan**: the plan of one house (Free, Pro or Business) and when it last changed.
- **Account billing settings**: the account's custom monthly reply cap, its volume prices for Pro
  and Business (USD cents) and its plan for extra houses, each optional.
- **Admin log entry**: `account.plans_changed` with the houses' plans before and after, the cap and
  prices before and after, and the note.
- **(034b) Card on file**: the gateway token and the card's brand, last four digits and expiry.
- **(034b) Plan charge**: one account, one month, the amount and its lines per house and plan, and a
  state moved only by verified gateway events.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For any mix of plans, the cap shown in H3, H14 and A7 equals 50 (if any Free house) +
  100 × Pro + 200 × Business, or the custom cap, in 100 % of the checked cases.
- **SC-002**: No account can hold a third active Free house, through the portal, the import, a
  restore or two saves at once.
- **SC-003**: A plan change in A7 reaches the host's cap and plan card on their next page load.
- **SC-004**: The house's plan cannot be changed by any host role, through the API or directly in the
  database.
- **SC-005**: After the migration, every house has a plan, every account's cap follows FR-006, and no
  account lost a top-up or a custom reply cap.
- **SC-006**: Agents see no price, plan or total anywhere in the portal.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **Spoofing**: a host calling the staff endpoints, or writing their house's plan directly, to get a
  paid plan without paying.
- **Tampering**: a staff save without a fresh passkey; a crafted request changing another account's
  houses; two saves racing past the Free limit; (034b) a forged gateway event marking a charge paid.
- **Repudiation**: a staff member denying a plan or price change.
- **Information disclosure**: prices or plans shown to agents; (034b) card data reaching Guidesk.
- **Denial of service**: (034b) card testing through the card form.
- **Elevation of privilege**: the plan column reachable by the application role from a host session.

### Controls Applied

- Staff-only A7 routes behind the admin guard (not found for others) and passkey step-up within 10
  minutes on every write; the admin log entry and the security event in the save's transaction.
- The house's plan is writable only by staff and system code: the database refuses a plan change
  from any other session, and the API never takes it from host input.
- The Free limit is enforced in the database under the account's lock, for every path (creation,
  import, restore, staff save).
- Prices and plans come from the API only for roles with `workspace.settings`.
- (034b) SEC-21: the gateway's hosted page or tokenization only (SAQ A); charges confirmed only by
  verified gateway events through an idempotent state machine; the gateway's fraud tools and rate
  limits on the card form; the simulated adapter refused in production.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: A host session calling the A7 endpoints gets the not-found answer, and an update of
  a house's plan from a host session is refused by the database.
- **AC-SEC-002**: A plan or price save without a passkey check in the last 10 minutes changes
  nothing.
- **AC-SEC-003**: Two concurrent saves or creations never leave more than 2 active Free houses.
- **AC-SEC-004**: An agent's plan request returns no prices or plans.
- **AC-SEC-005** (034b): A charge is never marked paid without a verified gateway event, and the
  simulated adapter cannot start in production.

### Official Channels and Optional Guide

No platform integration is added. The guide, the chat's handover and the guest's access to the
house never depend on a plan or a payment.

## Assumptions

- Prices are in USD; nothing is charged in 034a, and in 034b nothing is charged on staging (the
  simulated adapter) or in production (off) until the founder's gates.
- The AI-help cap per house (OQ-44, 30 a month in A7) and the chat's daily pace limits (spec 019)
  are unchanged.
- The month for caps stays the UTC calendar month, as in spec 011.
- Demo accounts are never charged.
- Plans and prices are not shown to businesses or guests.
