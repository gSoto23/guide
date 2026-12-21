# Feature Specification: No demo mode, a seed and a reset for test stages, an optional receipt photo (039)

**Feature Branch**: `039-portal-qa-round`

**Created**: 2026-12-21

**Status**: Draft

**Input**: The founder's QA round of 2026-12-21 (17 changes), through the coordinator's brief
`batch-3-brief.md`. This spec is PR B, the portal's half. It holds the items that need no more
decisions; the others join it once the founder answers and approves their mockups, so that the
round has two reviews in all.

## Overview

| Part | Founder's item | What changes | Older requirements it changes |
|---|---|---|---|
| A | 3, 4 | No demo mode anywhere; one network of businesses for every house | 014 US3; 027 FR-035; 031b (all); 035 FR-012; 036b GH-1 |
| B | 4 | A seed command fills a test stage; a reset command empties it | 014 research R9 to R17; 031b research R1, R5, R9 |
| C | 13 | The receipt photo is optional, online and in the offline queue | 029 FR-016 to FR-020; 033 US3; 033b FR-006; SEC-23; ADR-0013 |
| D | follow-up of 038 | Four number cards wrap two and two, never three and one | 038 FR-030 |

Items 1, 2, 5 to 8, 10 to 12 and 14 to 17 are not in this spec yet: they wait for the founder.

## Clarifications

### Session 2026-12-21

Decided by the founder, through the coordinator's brief:

- Staging data is all test data, so the product needs no demo mode. The seed replaces it.
- The seed takes one email per role, so the host's account is not also a member of every business.
- The reset is written and tested locally only. Nobody runs it on staging until the founder confirms
  what it deletes and what it keeps.
- The receipt photo is optional; the location stays required; staff see which purchases have none.

Decisions made in this spec, where the brief left room:

- **The demo flag protects nothing in production.** Production refuses demo accounts, so no row
  there carries the flag and every demo filter is a no-op. On staging the flag keeps the old demo
  rows out of the worker's mail and billing. The founder requires no window where the worker treats
  them as real; how is the coordinator's question R1 (pending).
- **The seed grants no role.** The staff email must already belong to a staff account, given with
  the existing staff command; the seed refuses otherwise. Granting stays in one audited place.
- **Nobody else is a member of anything.** Seeded houses and businesses beyond the three emails have
  no members, so they get no mail.
- **WhatsApp bookings in the seed**: every seeded business starts with bookings off; the business
  account turns them on with its own number (the coordinator's question 2, recommended option;
  pending). Seeded booking history stays.
- **«Sin foto» is a label, not an alert** in staff's lists: a purchase without a photo is listed in
  «Por revisar» like any other unreviewed purchase, with its label (the founder, 2026-12-21).
- **The reset keeps the admin log** (pending question R3): the log refuses deletes by design, and a
  removed account's lines keep no staff member, as after any account deletion.
- **Uploaded files, the window and the seed's accounts after a reset** are the coordinator's
  questions R2, R4 and R1 (pending): the API's role may neither list nor delete files, the worker's
  may delete but not list them; the seed needs host and business accounts that the reset removes.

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

Before a QA round, the founder runs the seed on a test stage with three emails: a host's, a
business's and a staff member's. Each account then sees a lived-in product: houses with every kind
of block, stays from several platforms, extras and requests, questions, businesses, souvenirs,
purchases, statements, payouts and plans.

**Why this priority**: The founder replaces the demo with data that behaves like real data, and
wants every screen full before showing the product.

**Independent Test**: Run the seed on an empty local database with three synthetic accounts and
check each screen's data through the API.

**Acceptance Scenarios**:

1. **Given** an empty stage and three accounts, **When** the seed runs with their emails, **Then**
   the host owns one workspace with three houses; the business account owns one business and only
   that one; staff actions carry the staff account; no one else is a member of anything.
2. **Given** the seeded houses, **When** the host opens their guides, **Then** they find blocks with
   text, numbered steps, photos, a video and a PDF, in Spanish and English, and each house's score
   is what the product computes, below 100 for the house left unfinished.
3. **Given** the seeded houses, **When** the host opens «Calendario» and «Extras», **Then** past,
   current and coming stays from Airbnb, Booking.com, Vrbo and direct bookings show, with extras
   requests in every state.
4. **Given** the seeded network, **When** the business account opens its panel and staff open
   admin, **Then** there are offers, souvenirs, validations, purchases (some without a photo),
   redemptions, bookings, statements in each state, payouts and the houses' plans.
5. **Given** the production stage, or a deployed stage that doesn't name itself, **When** the seed
   starts, **Then** it stops before touching anything.
6. **Given** an email with no account, an unverified account, a staff email whose account is not
   staff, or a host account that already belongs to a workspace, **When** the seed starts, **Then**
   it stops, says which, and changes nothing.

---

### User Story 3 - Empty a test stage with one command (Priority: P1)

Before seeding, the founder empties a test stage. By default the sign-in accounts, their passkeys
and the staff roles stay, so nobody has to sign up again; an explicit option deletes them too.

**Why this priority**: The seed needs an empty stage, and the founder wants to choose what is kept.

**Independent Test**: Fill a local database, run the reset with and without the option, and count
the rows that remain.

**Acceptance Scenarios**:

1. **Given** a stage with data, **When** the reset runs with the stage's own name, **Then** every
   workspace, house, guide, stay, business, code, purchase, statement, payout, log and message is
   gone, and the accounts, their sign-in methods, their passkeys and staff roles remain.
2. **Given** the same stage, **When** the reset runs with the option to delete accounts too,
   **Then** nothing of the stage's data remains except the migrations' record.
3. **Given** the production stage, a stage name that doesn't match the stage it runs on, or no stage
   name, **When** the reset starts, **Then** it stops before touching anything.
4. **Given** a reset that fails halfway, **When** it stops, **Then** nothing was deleted.

---

### User Story 4 - Register a purchase without a receipt photo (Priority: P2)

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
   disponible»), and the review still works.
6. **Given** the business's statement, **When** a purchase has no photo, **Then** its line has no
   invoice mark.

---

### User Story 5 - Four number cards wrap two and two (Priority: P3)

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

### Edge Cases

- A guide open during the deploy asks for a booking at a business that took demo bookings: the API
  answers as for any business with bookings off.
- A staff page open during the deploy sends `includeDemo`: a list that accepts only known
  parameters refuses it; reloading the page fixes it. Staff only, for the minutes of a deploy.
- An old offline purchase queued with a photo before the deploy: it is sent as before.
- The seed runs while the worker is busy: the photos it queues are processed when committed.
- The seed fails after uploading photos: the database is unchanged; the uploaded files stay in
  the bucket with no row pointing to them.
- The reset meets a table added by a later migration: it empties it too, unless it is in the kept
  list.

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

#### B. Seed and reset

- **FR-010**: A seed command MUST fill a stage with synthetic data for three existing, verified
  accounts given by email: a host, a business and a staff member. The staff email's account MUST
  already be staff.
- **FR-011**: The seed MUST refuse production, and a deployed stage that doesn't name itself, before
  any change (the rule of feature 014 AC-SEC-001).
- **FR-012**: The seed MUST refuse a host account that already belongs to a workspace and a business
  email that already has access to a business, so test data never mixes with other data.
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
  the workspace; staff-made rows carry the staff account; nobody else is a member of anything, so
  only the three accounts can get mail.
- **FR-017**: Each house's stored score MUST be the product's own computation, so the unfinished
  house shows below 100.
- **FR-018**: The seed MUST run in one transaction: a failure leaves the database as it was. It
  never calls the AI model or a notification channel, and it never prints a code, a stay link or a
  secret.
- **FR-019**: Every seeded business MUST start with WhatsApp bookings off (pending question 2).
- **FR-020**: A reset command MUST empty a stage's data in one transaction. By default it keeps the
  sign-in accounts, their sign-in methods and passkeys, and the staff roles; an explicit option
  deletes them too. It never deletes the migrations' record.
- **FR-021**: The reset MUST refuse production, a deployed stage that doesn't name itself, and a run
  whose typed stage name differs from the stage it runs on.
- **FR-022**: The reset MUST print what it emptied, as table names and row counts only.
- **FR-023**: Both commands MUST run locally against the repo's database and on AWS through
  `scripts/aws-task.sh`, like the staff command.

#### C. Optional receipt photo

- **FR-030**: A business MUST be able to register a purchase without a receipt photo, online and
  from the offline queue. The photo step reads as optional. The location stays required (C18).
- **FR-031**: A purchase without a photo MUST be correctable within 30 minutes like any other, and
  the correction may add a photo.
- **FR-032**: Staff's invoice review and purchases list MUST show «Sin foto» for a purchase that
  has none, apart from «La foto no está disponible» for a rejected or purged photo; the purchase
  stays in every list, «Por revisar» included, and its review works. «Sin foto» is not an alert.
- **FR-033**: SEC-23, spec 029, spec 033, spec 033b, ADR-0013 and the risk register MUST say the
  photo is optional and what that costs; the risk row in `docs/product/business-model.md` is the
  coordinator's to change (pending question 3).

#### D. Number cards

- **FR-040**: A row of four number cards MUST show four in a row when each card gets at least 12rem,
  and two and two otherwise; never three and one.

### Key Entities *(include if feature involves data)*

- **Purchase**: its receipt photo becomes optional; everything else stays.
- **Seed run**: not stored; the command's output names the stage, the houses and the counts.
- **Reset run**: not stored in the stage it empties; its output lists the tables and counts.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: No file the product ships contains a demo label, message or option (a repository
  search for the removed message keys and words finds none).
- **SC-002**: A guide lists the same businesses for its place as admin's «Comercios» does.
- **SC-003**: After one seed run, each of the host's, the business's and staff's main screens shows
  data, with no empty state on the screens the seed covers.
- **SC-004**: After a default reset, zero rows remain outside the accounts, passkeys and staff
  roles; after a full reset, zero rows remain outside the migrations' record.
- **SC-005**: A cashier registers a purchase without a photo in the same number of steps minus one.
- **SC-006**: At every width from 1024 to 1920 px the four cards form one or two full rows.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent actions, or uploads)*

### Threats (STRIDE)

| Threat | Where | Control |
|---|---|---|
| Tampering, denial of service: the reset or the seed runs on production | Commands | Refused by the stage check before connecting to write (FR-011, FR-021); on AWS they need the operator's own credentials |
| Tampering: the reset runs on the wrong test stage | Reset | The typed stage name must match the stage it runs on (FR-021) |
| Elevation of privilege: the seed makes someone staff | Seed | The seed grants no role; the staff email must already be staff (FR-010) |
| Information disclosure: seeded codes, links or secrets in logs | Seed, reset | Counts and names only (FR-018, FR-022) |
| Repudiation, tampering: a business inflates totals with no invoice to compare | Purchases | Location still required; A4 shows «Sin foto»; staff corrections (033b); the risk is recorded |
| Information disclosure: a business sees another kind's codes | Validations | One kind now; the code lookup keeps its business and date checks |

### Controls Applied

- The stage check of feature 014 (AC-SEC-001) guards both commands.
- Both commands run with the migration user's rights, outside the API and the portal, like the staff
  command (spec 027 research R1).
- The purchase guard keeps every check but the photo's presence; a photo that is given must still
  belong to the validation and not be rejected.

### Abuse Cases (Acceptance Criteria)

- **AC-SEC-001**: With `STAGE=production`, or `NODE_ENV=production` and no `STAGE`, the seed and the
  reset exit before any write.
- **AC-SEC-002**: The reset with a typed stage name other than `STAGE` exits before any write.
- **AC-SEC-003**: The seed with a staff email whose account is not staff exits before any write, and
  no account's staff role changes.
- **AC-SEC-004**: A purchase with another validation's photo, or a rejected photo, is still refused.
- **AC-SEC-005**: A purchase without a location is still refused.

### Official Channels and Optional Guide

No change: no platform integration, and the guide stays optional.

## Assumptions

- Production stays off and holds no demo rows.
- The founder confirms the reset's scope before anyone runs it on staging.
- The seed's content is synthetic: names, numbers, emails and pictures are made up or generated.
