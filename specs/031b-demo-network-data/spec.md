# Feature Specification: Demo network data and a complete test house (031b, D1)

**Feature Branch**: `031b-demo-network-data`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "D1 Demo network data (docs/plans/commission-network-implementation.md
§5 D1, moved out of 031 T036 on 2026-12-10): the demo command gains businesses, a zone, codes,
purchases, bookings, statements, earnings in each status and a paid payout, all marked demo and
kept out of admin totals, the payout run, the bank list, emails and the pilot report; plus a
complete test house (founder, 2026-12-14) and photos from Unsplash or Pexels (founder,
2026-12-14)."

## Overview

Staff make a demo workspace from the admin portal (spec 027). Since spec 014 it holds two houses
with guides, stays, door codes, stay links, questions and analytics. It holds nothing from the
commission network (specs 028 to 031): no businesses, no Benefits codes, no purchases, no
bookings, no statements, no earnings and no payouts. So every staging check of the network starts
by building that data by hand, and the guest pages of a demo house show an empty Benefits card.

The founder also asked (2026-12-14) for a test house that has everything a staging check needs,
so each check runs in one pass, and for photos that make the demo look as complete as possible.

This spec makes the demo command build:

- **A demo network**: six fictional businesses (two places to eat, two tours, two shops with
  souvenirs) with photos, offers and a fictional zone, made once and reused by later demo runs.
- **The network's history for the demo workspace**: Benefits codes, purchases with invoice photos,
  WhatsApp bookings in each state, business statements in each state, host earnings in four states
  and one paid payout.
- **A complete test house** next to the two demo houses.
- **Photos** for the houses, blocks, items, extras, businesses and souvenirs.

Everything it makes is marked demo, and the demo mark keeps it out of real money, real guests and
real messages.

## Clarifications

### Session 2026-12-14

Questions for the founder, each with a recommendation (sent through the coordinator with the photo
list on 2026-12-14). The founder answered «Sí, todo» on 2026-12-14: each recommendation stands, and
the test house is named «Casa Demo Completa» instead of «Casa Prueba», because «Casa Prueba La
Fortuna» already exists in the same workspace and the two would get mixed up.

- Q1: Which businesses do a demo house's guests see, and which do real guests see? → Recommended:
  a demo house's guests see only demo businesses, and a real house's guests never see a demo
  business, in every radius and in the country-wide list. A demo house's code is refused at a real
  business, and a real code at a demo business.
- Q2: Is the test house a third house or one of the two demo houses made complete? →
  Recommended: a third house, so the two existing houses keep showing a lived-in account and the
  checks always use the same house. Answer: yes, named «Casa Demo Completa».
- Q3: Does the account the demo is made for get into the demo businesses' provider panel? →
  Recommended: yes. It gets owner access to the six demo businesses, labelled «Demo», so the
  provider panel (validate, purchases, bookings, statement) can be checked in the same pass. No
  email reaches it from them.
- Q4: Do staff see demo data in «Cobros» (A5) and «Pagos» (A6)? → Recommended: never in the
  totals; the lists hide it by default and show it, labelled «Demo», with an «Incluir demo»
  filter.

Decided without a founder question (from the plan, §5 D1, and the coordinator's photo rules of
2026-12-14):
- The demo businesses' WhatsApp number stays empty. Their «Reservar por WhatsApp» button shows
  disabled with a «Demo» note, and the API refuses a new booking for them. Seeded bookings still
  show to the guest and in the provider panel.
- Photos come from Unsplash or Pexels under their free licenses: places and things only, no
  people, faces, brands, logos or readable signs; food photos show the dish only; landscapes show
  no identifiable private home and name no real place. They are WebP, at most 150 KB each and
  6.6 MB in all, with a credits file. The founder approves the list before any download.
- Each photo goes through the same path as a host's upload: stored as an upload, scanned, then
  resized and stripped of metadata by the same processing.
- The seed draws the invoice photos itself, each with a large «DEMO» mark. No paid or partner
  service, and no image generation service, is used.
- The seed never calls the AI model, a payment provider, WhatsApp or email.
- Earnings are seeded as waiting, scheduled, rolling over and paid. «Frozen» needs the one pending
  payout batch the real payout run uses, and «undated» needs a missing holiday list, so neither is
  seeded (found while planning, 2026-12-14).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Check the guest side of the network on a demo house (Priority: P1)

A staff member makes a demo workspace and opens a current stay link of a demo house. The guide's
Benefits card shows the stay's code. The businesses list shows the demo businesses with their
photos, offers and distance: the three near the house in every radius up to 100 km (the two groups
of three are about 116 km apart), and all six in the country-wide list. A business page shows its
gallery, its offer and its souvenirs. The points page shows the stay's points; the seeded purchases
fall on earlier stays, so a current stay reads «No purchases registered yet» (staging T034; seeding
one on the current stay is a follow-up). The bookings show a confirmed one, a proposed one and one
that came. «Reservar por WhatsApp» is disabled with a «Demo» note.

**Why this priority**: the guest side is what partners and hosts are shown first, and on staging
it is empty today.

**Independent Test**: Make a demo workspace on a fresh database, open a current stay link and
walk the Benefits card, the list, a business page, the points page and the bookings page.

**Acceptance Scenarios**:

1. **Given** a new demo workspace, **When** a guest opens a current stay link of any demo house,
   **Then** the Benefits card shows a code for the stay, and the list shows the demo businesses
   (the three near the house up to 100 km, all six country-wide), each with a photo and an offer.
2. **Given** the same stay, **When** the guest changes the radius to each choice and to the
   country-wide list, **Then** only demo businesses show, never a real one.
3. **Given** a demo business page, **When** the guest opens it, **Then** it shows three photos, the
   offer, and for a shop its souvenirs with photos and point costs.
4. **Given** a demo business, **When** the guest taps «Reservar por WhatsApp», **Then** nothing
   opens: the button is disabled with a «Demo» note. **When** a client posts a booking for a
   demo business, **Then** the API refuses it and no WhatsApp link is produced.
5. **Given** a real house's current stay, **When** its guest lists businesses in any radius,
   **Then** no demo business shows.

---

### User Story 2 - Check the money side on demo data (Priority: P1)

A staff member opens the demo workspace as its owner. «Ganancias» shows earnings waiting for the
business to pay, scheduled, rolling over to the next payout and paid. One payout shows as paid. Analítica's «Red de comercios» shows the
network numbers. In the provider panel (Q3), a demo business shows its purchases with invoice
photos marked «DEMO», its bookings and its statements: one paid, one sent and one overdue.

**Why this priority**: the money screens are the hardest to check by hand: each state needs a
month of history.

**Independent Test**: Make a demo workspace, open «Ganancias», Analítica and the provider panel of
a demo business, and compare each number with the seed's content.

**Acceptance Scenarios**:

1. **Given** a new demo workspace, **When** its owner opens «Ganancias», **Then** at least one
   earning shows as waiting, scheduled, rolling over and paid, and one paid payout lists its
   earnings.
2. **Given** the same workspace, **When** its owner opens Analítica for 90 days, **Then** «Red de
   comercios» shows purchases, sales, guest savings and the host's earnings that match the seed.
3. **Given** the provider panel of a demo business, **When** the account opens it, **Then** it
   shows purchases with invoice photos that carry a «DEMO» mark, bookings in several states, and
   statements that are paid, sent and overdue.

---

### User Story 3 - Demo data stays out of real operations (Priority: P1)

Staff run the monthly close, the payout export and the bank list, and read «Cobros», «Pagos», the
business list and the pilot report. None of them counts, pays, bills or emails demo data.

**Why this priority**: a demo statement in the bank list or a reminder email to a real account
would be a real-world mistake.

**Independent Test**: With a demo workspace and real synthetic data side by side, run each job
and screen and compare it with the same run without the demo.

**Acceptance Scenarios**:

1. **Given** demo and real data, **When** the monthly close runs, **Then** it makes no statement
   and sends no email for a demo business.
2. **Given** demo and real data, **When** the collections job runs, **Then** it marks no demo
   statement overdue and sends no reminder for one.
3. **Given** demo earnings ready to pay, **When** staff export the payout batch and download the
   bank list, **Then** no demo earning, payout or payout details are in either.
4. **Given** demo data, **When** staff open «Cobros» and «Pagos», **Then** the totals exclude it,
   and the lists show it only with «Incluir demo», each row labelled «Demo» (Q4).
5. **Given** demo businesses, **When** staff open the business list, **Then** each demo business
   shows a «Demo» label, and the counts of active businesses exclude them.
6. **Given** demo data, **When** the pilot report runs, **Then** its numbers match the same report
   without the demo.
7. **Given** the demo workspace is deleted and purged, **When** staff later run the payout export,
   **Then** the demo earnings and payout stay excluded.

---

### User Story 4 - A complete test house (Priority: P2)

A staff member opens «Casa Demo Completa» (Q2) in the demo workspace. It has a pin, a cover photo, Wi-Fi,
a keybox code, a shared block published in Spanish and English and used by another demo house, a
current stay link, an ended one and a history of questions, some answered and some not. Each
staging check of the guide, the builder, the preview and the guest page can start from it.

**Why this priority**: it saves the setup time of every staging check, but the checks can still
run without it.

**Independent Test**: Make a demo workspace and check each listed part on «Casa Demo Completa» in the
portal and on its two stay links.

**Acceptance Scenarios**:

1. **Given** a new demo workspace, **When** staff open «Casa Demo Completa», **Then** it shows its cover
   photo, its pin, Wi-Fi, a keybox access method and a published guide in Spanish and English.
2. **Given** «Casa Demo Completa», **When** staff open its shared block in the builder, **Then** the
   block is published in both languages and listed as used by another demo house.
3. **Given** its current stay link, **When** a guest opens it, **Then** the check-in card shows
   the keybox code, and the guide shows the cover, Wi-Fi, the map and the Benefits card.
4. **Given** its ended stay link, **When** a guest opens it, **Then** it shows what an ended stay
   shows today, with no code.
5. **Given** «Preguntas», **When** staff open it, **Then** «Casa Demo Completa» has answered questions
   and questions without an answer.

---

### User Story 5 - Photos everywhere a host or guest sees one (Priority: P2)

The demo houses have cover photos, some blocks have covers, some guide items are images, the
extras have photos, each business has three photos and each souvenir has one.

**Why this priority**: the founder wants the demo to look complete when shown to partners.

**Independent Test**: Make a demo workspace, wait for the photos to finish processing, and check
each photo slot on the guest pages and in the portal.

**Acceptance Scenarios**:

1. **Given** a new demo workspace, **When** its photos finish processing, **Then** every house,
   each listed block and item, each extra, each business and each souvenir shows its photo.
2. **Given** a demo photo, **When** it is stored, **Then** it has gone through the same scan and
   processing as a host's upload, and the served file carries no camera metadata.
3. **Given** the repository, **When** someone reads the credits file, **Then** each photo lists
   its photographer, its source address and its license.

---

### User Story 6 - Running the command again (Priority: P2)

Staff make a second demo workspace for another account. (Spec 037: the same account is refused while it
owns one.)

**Why this priority**: staging is checked again and again; a duplicated network would show twelve
businesses and break the counts.

**Independent Test**: Make two demo workspaces and count demo businesses and zones.

**Acceptance Scenarios**:

1. **Given** a demo network already exists, **When** staff make another demo workspace, **Then**
   it reuses the same six businesses and zone, and makes its own houses, stays, codes, purchases,
   bookings and earnings.
2. **Given** two demo workspaces, **When** each owner opens «Ganancias», **Then** each sees only
   its own earnings.

### Edge Cases

- A staff member makes a demo workspace on production: refused, as today.
- A run fails halfway: nothing it made stays, as today. Photos already uploaded for a failed run
  are not referenced and are removed by the normal cleanup.
- A photo fails the scan or the processing: that slot shows no photo, the rest of the demo works,
  and the failure is logged like a host's upload.
- A demo stay's code is typed at a real business, or a real code at a demo business: refused with
  the not-valid message (Q1).
- A pending demo booking passes its answer time: the booking job leaves demo bookings alone, so
  the seeded states stay as seeded.
- A real property sits inside the demo zone's circle: it keeps its real zone; zones only match
  places of the same kind (demo or real).
- A month passes after the seed: the history is dated relative to the day the demo was made, so it
  ages like real data; the next close still skips demo businesses.
- The demo workspace is deleted: the shared demo network stays for the next demo; the workspace's
  earnings and payout keep their demo mark after the purge.

## Requirements *(mandatory)*

### Functional Requirements

**Demo mark**

- **FR-001**: Zones, businesses, Benefits codes, purchases, bookings, statements, host earnings,
  payout batches and payouts made by the demo command MUST carry a demo mark that stays after the
  demo workspace is purged.
- **FR-002**: Zones MUST match only places of the same kind: a real property or business never
  falls in a demo zone, and a demo one never falls in a real zone.

**Guest side**

- **FR-003**: The businesses list, a business page, the booking sheet and the countries that offer
  Benefits MUST show a demo house's guests only demo businesses, and real guests only real ones,
  for every radius and the country-wide list (Q1).
- **FR-004**: Validating a code MUST refuse a demo code at a real business and a real code at a
  demo business, with the not-valid answer.
- **FR-005**: A demo business MUST have no WhatsApp number. Its «Reservar por WhatsApp» button
  MUST show disabled with a «Demo» note, and the API MUST refuse a new booking for it without
  producing a link.

**The demo command**

- **FR-006**: The command MUST make the demo network once (six businesses: two food, two tours,
  two shops; one demo zone; offers; three photos each; six souvenirs with photos) and reuse it on
  later runs without duplicating it.
- **FR-007**: For each demo workspace, the command MUST make Benefits codes for its stays, past
  and current, and purchases spread over about three months, each with an invoice photo the seed
  draws with a «DEMO» mark.
- **FR-008**: The command MUST make bookings in each state a guest or business can see:
  pending, confirmed, proposed, declined, unconfirmed, cancelled, came (tied to a purchase) and no
  show.
- **FR-009**: The command MUST make business statements that are paid, sent and overdue, host
  earnings that are waiting for the business, scheduled, rolling over and paid, and one paid
  payout in a closed batch. It MUST NOT make a pending payout batch: only one can exist at a time
  and it belongs to the real payout run, so «frozen» is not seeded. «Undated» shows only when a
  year's holiday list is missing, so it is not seeded either.
- **FR-010**: The command MUST add «Casa Demo Completa» (Q2) with a pin, a cover photo, Wi-Fi, a keybox
  access method with a synthetic code, a published guide in Spanish and English with a shared
  block also used by another demo house, a current stay link, an ended stay link, and answered
  and unanswered questions.
- **FR-011**: The command MUST give the account the demo is made for owner access to the six demo
  businesses (Q3).
- **FR-012**: The command MUST add photos to: each demo house's cover, at least nine block covers,
  six image items, the three extras, each business (three) and each souvenir; 45 photos in all.
- **FR-013**: Each photo MUST be stored and processed the way a host's upload is: stored as an
  upload, scanned, resized and stripped of metadata. Processing MAY finish after the command
  returns.
- **FR-014**: The command MUST stay one all-or-nothing run, refused on production, recorded with
  one security event and one admin record, and MUST NOT call the AI model, a payment provider,
  WhatsApp, email or any outside service other than the storage it already uses.
- **FR-015**: All dates MUST be relative to the day the demo is made, in Costa Rica time.

**Kept out of real operations**

- **FR-016**: The monthly statement close MUST skip demo businesses, and send no email for them.
- **FR-017**: The collections job MUST skip demo statements: no overdue change and no reminder.
- **FR-018**: The payout plan, the export and the bank list MUST exclude demo earnings, payouts
  and payout details.
- **FR-019**: Payout and statement emails MUST never be sent for demo data.
- **FR-020**: The booking job MUST leave demo bookings as seeded.
- **FR-021**: «Cobros» and «Pagos» totals MUST exclude demo data; their lists MUST hide it by
  default and show it with «Incluir demo», labelled «Demo» (Q4).
- **FR-022**: The admin business and souvenir lists MUST label demo businesses «Demo», and counts
  of active businesses MUST exclude them.
- **FR-023**: The pilot report MUST exclude demo data, as it already excludes demo workspaces.

**Repository**

- **FR-024**: The photos MUST be WebP, at most 150 KB each and 6.6 MB in all, with a credits file
  listing photographer, source address and license for each.

### Key Entities

- **Demo mark**: a flag on zones, businesses, Benefits codes, purchases, bookings, statements,
  host earnings, payout batches and payouts.
- **Demo network**: the six businesses, their zone, offers, photos and souvenirs; shared by every
  demo workspace.
- **Demo history**: per demo workspace, the codes, purchases, invoice photos, bookings, earnings
  and payout; plus the statements of the demo businesses.
- **Casa Demo Completa**: the third demo house, complete for staging checks.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A staff member walks the guest Benefits pages, «Ganancias», Analítica's network
  numbers, the provider panel and «Casa Demo Completa» on a new demo workspace with 0 manual setup.
- **SC-002**: 0 demo businesses reach a real guest, and 0 real businesses reach a demo guest,
  across every radius and the country-wide list.
- **SC-003**: 0 demo rows in the statement close, the collections job, the payout export, the bank
  list, payout and statement emails, «Cobros» and «Pagos» totals and the pilot report.
- **SC-004**: Two demo runs leave exactly six demo businesses and one demo zone.
- **SC-005**: 45 of 45 photo slots show a photo after processing, and 0 served demo photos carry
  camera metadata.
- **SC-006**: 0 WhatsApp links and 0 new bookings for demo businesses.
- **SC-007**: Making a demo workspace still completes within 10 seconds, not counting photo
  processing.

## Security Considerations *(mandatory when the feature touches authentication, restricted data, money, agent tools, integrations, or file uploads)*

### Threats (STRIDE)

- **T**: Demo earnings enter a real payout batch and the bank list, so real money moves.
- **T**: A demo code buys at a real business, or a real code at a demo business, creating real
  commission or points.
- **I**: A real guest sees demo businesses, or a demo guest sees real ones.
- **R**: Demo statements trigger reminder emails to a real account.
- **S**: A demo business produces a WhatsApp link to a real number.
- **E**: The account given access to demo businesses reaches a real business.
- **D**: The command runs on production.

### Controls Applied

- **SEC-14 and SEC-28 (tenant isolation, authorization across tenants)**: the demo mark is
  checked on the server in every list, code check, booking and money path; tests cover each path
  with demo and real data side by side. Business access is granted only to the six demo
  businesses, as owner; the account gains no staff role and no access to a real business.
- **SEC-06 and SEC-26 (restricted data, payout details)**: door codes, the keybox code, stay links
  and payout details stay sealed by the vault, as today. All values are synthetic.
- **SEC-10 and SEC-25 (uploads)**: demo photos and invoice photos go through the scan and
  processing of host uploads and invoice photos.
- **SEC-22 and SEC-23 (codes, purchase integrity)**: a code validates only at a business of its
  own kind (demo or real), so no demo purchase creates real points or commission.
- **SEC-30 (booking links)**: a demo business never produces a WhatsApp link.
- **SEC-16 and SEC-27 (audit)**: refused on production, one security event and one admin record
  per run, as today.
- **Money**: the payout plan, export, bank list and emails exclude the demo mark explicitly, and a
  test fails if a demo earning reaches any of them.

## Assumptions

- Staging data is synthetic, so adding marks and seeding the demo network there touches no real
  people. Production stays off.
- The demo network lives in Costa Rica, like the demo houses, so the country-wide list and the
  currency work as for real data.
- The photo list is approved before any download; until then, photo slots can be built and tested
  with locally generated images.
- The migration only adds columns and changes checks; it drops no data.
