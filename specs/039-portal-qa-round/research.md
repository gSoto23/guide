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

- **Host email**: owner of the workspace (`membership` owner), like the demo. Created when missing.
- **Business email**: active owner access to one business, the first of the zone. Created when
  missing.
- **The other businesses**: validations, photos, purchases, redemptions and bookings need a business
  access (the columns are NOT NULL). Each other business gets one *removed* access, «Caja anterior»,
  with a mailbox simulator address (R16). A removed access can't sign in and gets no mail (only
  active owners do, `businessOwnerAddresses`), so the history is complete.
- **Their Dueños (review item 15, 2026-12-22)**: no seeded business is in a state the product can't
  reach. Each other business has a Dueño at a simulator address (R16) who accepted the invitation
  a few days after staff made the business, as the product leaves it: a verified account with no
  password, passkey, session or workspace (the account the emailed code made), and an active owner
  access, activated and welcomed before any purchase or statement of the business. So
  «Pedir aclaración», a purchase's correction and the statement emails have an owner to write to,
  and every one of those emails goes to the simulator. One business, Volcán Aventura, keeps only a
  pending Dueño, to show that state: staff haven't given it an offer, so it has no purchases,
  statements or reminders. Marisquería Brisa also has a pending Caja.
- **Staff**: the master administrator (`user.is_master`) authors zones, offers, reviews,
  statements' actions and the paid payout. A stage with no master is refused, so the founder's
  account is set as master (`staff master`) before the first seed.

## R7. The reset

Moved to spec 040 Part C, so the coordinator can empty staging before this PR merges (R1).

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

## R10. «Usuarios» (design D1, as the auditor approved it)

- **The master**: `user.is_master`, at most one (partial unique index), always staff (check). Set
  only from the terminal (`staff:master`), which moves it from the previous master in one
  transaction and refuses an unverified account. The request role has no grant on the column; the
  auth library declares it `input: false, returned: false`.
- **Invitations**: `staff_invitation` (email, status, invited by, accepted by, times), owner-only
  with row security forced. One pending invitation per email (partial unique index). It expires 7
  days after it is made; an expired one is marked removed when the email is invited again.
- **Acceptance**: in `AdminGuard`, before the staff check: one `UPDATE … WHERE status = 'pending'
  AND created_at > now() - 7 days AND email = the verified email RETURNING`, then the role, the
  security event and the admin log, in one transaction; the inviter is the actor.
- **One confirmation per change**: `session_assurance.staff_change_at` stores the `strong_auth_at`
  that the last change used. A change locks the row, needs a passkey confirmation of the last 10
  minutes newer than `staff_change_at`, and stamps it, in the change's own transaction.
- **Removal**: role off and every session deleted in one transaction; the master can't be removed,
  and the person can't remove themselves (the master is the only one who reaches the route).
- **The email**: through the outbox, rendered in the account's language when it exists. It holds
  no token: the link is `/{locale}/sign-in?to=admin`, and the person signs in with the invited
  email. The admin's own address would answer 404 while they are signed out (spec 027 R2).
- **Coming back after sign-in**: `?to=admin` makes the sign-in page remember `/{locale}/admin`;
  the remembered path must match the portal's fixed list of relative paths, so another site's
  address is never followed. The admin gate also remembers the page on a 401, for when the
  server-side check can't reach the API.

## R11. Per-address limits for IPv6 (PR #150 finding)

- **Decision**: `limitNetwork(ip)` keys an IPv6 client by its /64 and an IPv4 or IPv4-mapped client
  by its address; every per-address key goes through it. A client given a /64 can't rotate past
  the limits, and IPv4 behaves as before.

## R12. Guide media by id (PR #150 finding)

- **Decision**: the media route resolves the id to its item and house, and serves it only when the
  item is in the view the caller may see: a stay session of that house for stay-only items, anyone
  with the house's link for the cover and «Emergencias». Unknown and refused ids answer the same
  404. Open media is cached for 60 seconds; the rest is `private, no-store`.

## R13. Ids in the admin log for business accesses (PR #150 finding)

- **Decision**: `access.added`, `access.role_changed` and `access.removed` store the access id and
  role; the email stays on the access row, which staff can read through the business's page. Old
  entries are left as they are.

## R14. The approved screens

- **Decision**: four builders, one per group (admin 01 to 08 and 12, business panel 13 to 16, host
  Extras 17 to 22, Plan 23 to 25), each from the same base, each listing what it built, where it
  differs from the drawing and why, the API it changed, and the data it left out because it isn't
  stored. Their lists are in the spec (Part G) and the shared notes.
- **Reply packs**: `POST v1/workspaces/:ws/billing/reply-packs` with `{packs: 1–10}`, the workspace
  billing capability with a fresh sign-in, sold only while the payment provider is the simulated
  one. It writes an `ai_top_up` row with its note and the security event
  `billing.reply_pack_bought`. Nothing else is stored, which is why receipts, the purchase record
  and «bought or given» are left out.
- **Extras**: `GET /service-requests?status=upcoming` (approved requests from the house's today on),
  `status=decided` ordered by when the request was made, an `image` with short-lived links to the
  extra's current photo, and `GET /service-requests/summary?propertyId=` checked as a uuid within the
  workspace. Reads only; the write permissions are unchanged.

## R15. The public example stay (design D5)

- **Decision**: pending the auditor's review of `design-demo-stay.md` in the shared notes: a
  `stay.public_example` flag set only by the seed; the device limit replaced by new sessions per
  address per hour and short sessions; a daily cap on AI replies per device and per stay; no
  `chat.needs_host`; extras, bookings and missing-purchase reports refused with `example_stay`.
- **Reply ceiling** (founder, 2026-12-21; FR-090): the most AI replies a month in the example's
  workspace is 200. `replyLimit` applies it whenever the workspace holds the example stay, so the
  portal, the admin and the worker all read the same cap. The API answers with the fixed text,
  and queues no reply, once the month's replies reach it. In that workspace the worker counts
  each reply before its model call, under a lock per workspace, so replies running at the same
  time can't pass it together; a call that then fails keeps its count. No top-up answers or is
  spent there. Cost at the ceiling: USD 6–22 a month (USD 0.03–0.11 a reply, ADR-0005).


## R16. Email the seeded stage can send (staging)

- **Decision**: every address the seed writes, other than the `--host` and `--business` accounts,
  is an Amazon SES mailbox simulator address, `success+<label>@simulator.amazonses.com`, so nothing
  the seeded data makes staging send can bounce. SES takes those messages as delivered, outside the
  sending quota and the reputation metrics. The labels are short words of lowercase letters,
  digits and hyphens, one per person (review item 16): `bosque`, `colibri`, `tucan`, `tope` and
  `sol` (the five synthetic owners); `marisqueria`, `guayabo`, `loma`, `garzas` and `nuboso` (the
  Dueños who accepted), `volcan` (Volcán Aventura's pending Dueño), `marisqueria-caja` (the pending
  Caja) and `excaja` (the removed cashier); and `pedidos` and `ejemplo` (the workspace contacts of
  «Casas de prueba» and «Guía de ejemplo», email off). `z.email()` and `normalizeEmail` keep the
  `+label`; nothing in the API or the worker strips it. The seed test scans every text and JSON
  column the seed's run wrote and fails on any other address, or on a person without an address
  of their own. The card envelopes' emails, sealed by the vault, are simulator addresses too: each
  synthetic owner's, and `tarjeta` for the public example's card.
- **From a click**:
  - «Marcar como pagados» on a payout batch → `payout.paid` to each paid host's owners: the
    synthetic owners (simulator), and the `--host` account only once its own shares reach ₡5 000.
  - «Pedir datos» on «Pagos» → `payout.details_request` to that host's owners (the synthetic
    «Cabaña al tope» owner, or the `--host` account).
  - Saving payout details → `payout_details.changed` to the workspace's owners.
  - «Pedir aclaración» on a purchase (`network.purchase_clarification`), and staff correcting or
    cancelling a purchase (`network.purchase_corrected`, `network.purchase_cancelled`) or
    reversing a redemption (`network.redemption_reversed`) → the business's active owner accesses
    only: the `--business` account at Soda La Ceiba, and the Dueño (simulator) at every other
    business with purchases or redemptions. Volcán Aventura's Dueño is pending, so «Pedir
    aclaración» would answer `no_recipients` there, but it has no purchases.
  - A staff, team, or workspace invitation, and a sign-in code → the address someone types. A
    synthetic address typed there reaches the simulator, and nobody can read the code.
  - Changes to a member, an owner or a workspace (role, removal, ownership, deletion and
    restore), an email change, a new device, a lockout, or a changed factor → that account or the
    workspace's members: the `--host` account, or a synthetic owner (simulator). A sign-in code,
    a lockout or an account deletion for a Dueño's address → that Dueño (simulator); nobody can
    sign in to those accounts, which have no password or passkey and whose code nobody reads.
- **From a scheduled job, with nobody pressing anything**:
  - Collections tick (hourly): `statement.reminder`, the first after the 10th and the second from
    the 15th → the business's active owner accesses: the `--business` account for Soda La Ceiba,
    and each other business's Dueño (simulator). The seeded statements already carry the reminders
    the tick would have sent (Soda La Ceiba's and Bosque Nuboso Tours's unpaid months), so the tick
    sends one only for a statement issued after the run that stays unpaid past its due day.
  - Monthly close (hourly, from the 1st) → `statement.issued` to each business's active owners:
    the `--business` account for Soda La Ceiba, and each other business's Dueño (simulator). The
    seed already wrote last month's statements, so the close finds nothing to issue for it; the
    next month's close issues this month's, to the same owners.
  - Plan usage tick (every 5 min): `plan.ai_usage` at 80% and 100% of the month's replies, and
    `plan.top_up_used_up` → the workspace's owners. «Cabaña al tope» has both notices claimed. The other synthetic
    accounts have no guests, so their usage doesn't grow. The `--host` account if its own houses
    reach 80%.
  - Billing, once staff set a start month:
    - `billing.notice` (once per account with a paid house) → owners: the `--host` account for
      both of its workspaces, and the Bosque, Colibrí, Tucán and Sol owners (simulator).
    - Then each month, the receipt or the declined message, and each retry → the same owners.
      Sol's Mastercard 0002 can only reach the simulated provider, which declines it again.
      «Guía de ejemplo» has the simulated gateway's approved card (Visa 4242, its token's email a
      simulator address), so its charge is paid and the receipt goes to the `--host` account; its
      replies stay at the 200 ceiling. The host's main workspace has no card, so its charge is
      declined as `no_card` and mailed to the `--host` account. The seed runs only where
      `PAYMENTS_MODE` is `simulated` (staging sets none, so it is).
  - Extras tick (every minute): a new request → the workspace's contact members. Seeded requests
    are all marked notified, and the public example refuses new ones. A guest's request on the
    host's other houses mails the `--host` account.
  - Chat escalation and the chat limit → the workspace's contact members (the `--host` account).
    The public example has no `chat.needs_host`.
  - Guest verification locked and the reveal limit → the workspace's owners and admins (the
    `--host` account).
  - Calendar feeds failing, a CSV import finished → owners and admins. The seed makes no feed.
  - Invitation expiry, the workspace and account purges → no email to seeded data. The seed makes
    no invitation and schedules no deletion.
- **Not email**: WhatsApp bookings and the booking tick, missing-purchase reports and staff's
  reviews of them, business accesses added or removed by staff (sign-in activates a pending one),
  and push notifications.
