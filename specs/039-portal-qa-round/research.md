# Research: 039

## R1. What the demo flag protected

- **Decision**: remove it everywhere, with no replacement filter.
- **Rationale**: production refuses demo accounts (feature 014 AC-SEC-001), so no production row
  carries the flag and every `NOT demo` is a no-op there. On staging the flag kept the demo's rows
  out of statement closing, reminders, booking expiry, card billing, billing notices, the bank list,
  the pilot report and the business owners' mail. After this change the seed's rows are ordinary
  rows: the worker treats them like any other, and only the three seeded accounts get mail, because
  nobody else is a member of anything (FR-016).
- **Staging between deploy and reset**: the old demo rows become ordinary rows too. Which comes
  first is the coordinator's question 1; recommended: deploy together with the confirmed reset.

## R2. The database marks

- **Decision**: `0071_no_demo` drops the eleven `demo` columns, the ten `*_demo_fixed` and four
  `*_demo_mark` triggers, `code_validation_same_kind`, the functions behind them and
  `business_demo_no_whatsapp`. It redefines `zone_for_point(lat, lng)`, `located_zone()`,
  `zone_circle_changed()` and `provider_code_lookup(code)` as they were before 0063, without the
  kind. `business_booking_enabled` goes back to needing a number; rows with bookings on and no number
  get bookings off first, so the check holds.
- **Zones**: a demo zone and a real zone may overlap. After the change a point takes the nearest
  zone of either kind, as before 0063. The reset clears the old zones anyway.

## R3. Stored history that names the demo

- **Decision**: keep `account.demo_created` and `workspace.demo_seeded` readable with a label, and
  stop writing them.
- **Rationale**: the admin log and the security log read stored rows; a missing label would show a
  raw key or fail the page until the reset clears them.

## R4. The seed's runtime

- **Decision**: `apps/api/src/cli/seed.ts` boots `NestFactory.createApplicationContext` on a small
  module with the config, database, vault, storage and job queue, runs the seed in one transaction,
  queues the photo, video and PDF processing after the commit, and closes the context.
- **On AWS**: `scripts/aws-task.sh <stage> seed --host … --business …` runs
  `node dist/cli/seed.js` in the API image, like `migrate` and `staff`.
- **Accounts (coordinator's R4, 2026-12-21)**: the seed creates the host and business accounts if
  they're missing, on non-production only, takes both emails as parameters, never prints them,
  and refuses existing accounts that are busy. It gives neither one staff access. Staff's part of
  the seed (the network, plan changes, reviews, statements) is the master administrator's.

## R5. The seed's video and PDF

- **Decision**: draw them in code, like the receipts (031b research R6).
  - **Video**: a six-second MP4 (H.264 Baseline) made of three slides. Each slide is one intra
    frame whose macroblocks are stored uncompressed (`I_PCM`), followed by frames that repeat it
    (`P_Skip`). No encoder is needed; the file is about 250 KB at 320 × 176. The file processor only
    checks the boxes, the codec and the duration (90 s at most), and re-encodes nothing.
  - **PDF**: a one-page PDF 1.4 with the base Helvetica font and the house rules in text.
- **Rationale**: no download, no binary asset of unknown origin, no new dependency.

## R6. Who the seed's rows belong to

- **Host email**: owner of the workspace (`membership` owner), like the demo.
- **Business email**: active owner access to one business, the first of the zone.
- **The other businesses**: validations, photos, purchases, redemptions and bookings need a business
  access (the columns are NOT NULL). Each other business gets one *removed* access, «Caja anterior»,
  with an address under the reserved `.invalid` domain (RFC 2606). A removed access can't sign in and
  gets no mail (only active owners do, `businessOwnerAddresses`), so the history is complete and
  no message can leave for a made-up address. Those businesses have no active member, as a business
  that staff added and nobody claimed yet.
- **Staff email**: the staff account (must already be staff) authors zones, offers, reviews,
  statements' actions and the paid payout.

## R7. The reset

- **Decision**: `packages/db/src/cli/reset.ts`, run as `reset -- --stage <name> [--accounts]`.
  It lists the public schema's tables, leaves out the migrations' record and, without `--accounts`,
  `user`, `account`, `passkey` and `two_factor`; it empties the rest with one `TRUNCATE … RESTART
  IDENTITY` in a transaction. The kept tables point to no emptied table (their only references are
  to `user`), so `TRUNCATE` needs no `CASCADE`, and a later table that points into a kept table
  is caught by the test that runs the reset after every migration.
- **Sessions**: emptied: everyone signs in again, with the same account and passkey.
- **Files**: stay in the buckets with no row pointing to them; the storage port has no listing.

## R8. The optional photo

- **Decision**: `0070_receipt_photo_optional` drops the NOT NULL on `purchase.invoice_photo_id` and
  redefines `purchase_guard` (from 0058) so that a null photo passes and a given photo is checked as
  before. The contract's `photoId` becomes optional; the offline queue keeps purchases without one.
  Staff's lists join the photo with a left join and send `photo: "none"`.

## R9. Four cards, two and two

- **Decision**: from 1024 px, a row of exactly four tiles uses
  `repeat(auto-fit, minmax(max((100% − 3g)/4, min((100% − g)/2, (48rem + 3g − 100%) × 999)), 1fr))`.
  Above the threshold the second term is negative, so each track is a quarter; below it, a half.
- **Rationale**: no wrapper, so `.home > .stat-tiles` and the other selectors keep working.
