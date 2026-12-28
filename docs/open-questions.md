# Open Questions and Assumptions

> **Status:** Active log · **Owner:** Founder · **Last updated:** 2026-12-08

This is the single place for unresolved decisions. When a question is answered, record the
answer and date, and update the affected documents. Spec-level questions move into the
relevant spec as `[NEEDS CLARIFICATION]` items. IDs are never renumbered: a closed question keeps
its row and says why it closed.

**2026-12-08.** The partners pivoted Guidesk to a commission network of local businesses (Guidesk
Benefits), and the founder settled the details. Questions about the removed features (Explore, extras
payments, PMS integrations, the copilot and the inbox) are closed below. New questions for the
network start at OQ-40.

**Priority:**

- **P0:** blocks the La Fortuna pilot.
- **P1:** blocks a specific spec or phase.
- **P2:** important, not blocking.

## Business and product

| ID | Question | Priority | Blocks | Status / answer |
|---|---|---|---|---|
| OQ-01 | Which legal entity will bill customers and collect payments: an existing Costa Rica company, a new US entity (e.g. Delaware), or another? | P0 | Real statements and electronic invoices to businesses (F28, spec 031); plan billing (F31, spec 034); contracts with businesses | Open. A Costa Rica company fits Tilopay ([ADR-0007](architecture/adr/0007-tilopay-initial-payment-provider.md)) and Costa Rica electronic invoicing (OQ-42). Until it exists, statements carry a simulated invoice reference and plans are not charged. |
| OQ-02 | MVP start date, target pilot date, and monthly budget for infrastructure, AI, and APIs | P0 | Roadmap, pilot date | Partly answered. 2026-11-14: the founder works full time. 2026-12-08: the integration of the commission network started that day; paid eval runs have a budget of USD 20 for the whole integration. The pilot date and the monthly operating budget are still open. |
| OQ-03 | Design partners: which hosts and managers can join the pilot, and which PMS do they use? | P0 | Pilot plan | Re-scoped 2026-12-08: about 100 properties of hosts and managers in La Fortuna. The PMS part no longer applies (PMS integrations are removed). The businesses are OQ-40. |
| OQ-04 | Funding approach: bootstrapped, or pre-seed / accelerator? | P2 | Hiring, pace | Open |
| OQ-05 | Guest languages: Spanish and English are confirmed. Add Portuguese (Brazil)? | P2 | NFR-06 | Open. Other countries are out of scope for this version. |
| OQ-06 | Founder insight: what motivated Guidesk, and which existing tools do you know and dislike? | P2 | Positioning, messaging | Open |
| OQ-07 | Confirm the MVP prioritization in [PRD §4](product/prd.md#4-feature-catalog-and-prioritization) | P0 | Phase 1 scope | Answered 2026-11-14. Superseded 2026-12-08 by the commission network's build order (specs 025–034 and a parallel track; see the [roadmap](product/roadmap.md)). |
| OQ-08 | Do hosts receive a share of affiliate commissions (tours, reservations) as an incentive? | P1 | Business model | Closed 2026-12-08. Affiliate tours are removed. Hosts get a share in money of every network commission, set per offer (the host commission). |
| OQ-09 | Who absorbs payment processing fees on add-ons: the guest (service fee), the host, or Guidesk? | P1 | — | Closed 2026-12-08. Extras payments and the 10/7/5 % platform fees are removed; guests pay hosts directly for extras. Gateway fees on plan billing are part of OQ-13. |
| OQ-10 | Pricing: Free-plan caps (properties, AI replies) and the Pro price point | P1 | F31 | Answered 2026-12-08 (founder): plans per property, mixable. Free USD 0, up to 2 properties, 50 AI replies a month per account. Pro USD 5 per property, 100 replies per property. Business USD 10 per property, 200 replies per property. Replies pooled across the account; top-ups granted by Guidesk admins; at the cap the chat sends the guest to the host on the booking platform; volume pricing for large managers. Still open: the top-up price (OQ-12), the AI-help cap (OQ-44) and volume pricing (OQ-46). See the [business model](product/business-model.md#21-plans-per-property). |
| OQ-11 | Brand: trademark search and domain availability for "Guidesk" in the target markets; visual identity | P1 | Public launch; printed material | Partly answered. Visual identity answered 2026-11-17 ([brand guide](brand/README.md)). Domain answered 2026-11-23: **guidesk.io** ([AWS runbook §7](operations/aws.md#7-domain-and-dns)). Trademark search still open, and "Guidesk Benefits" should be covered too. Do it before printing the table tents and TV images in volume. |
| OQ-12 | Top-up price: how much does a pack of AI replies cost (for example 250 and 1,000 replies)? | P1 (before selling top-ups) | Spec 034 | Open. Admins grant top-ups in A7 (+50, +100 or another amount) at no charge until the price is set. Hypothesis: at least 2.5 times the measured cost per reply. |
| OQ-13 | How does Guidesk charge hosts (plans and top-ups): Tilopay card charges and recurring payments, or another provider? Which invoices and taxes apply? | P1 | F31, spec 034 | Partly answered 2026-12-08: a monthly card charge through a payment gateway, likely Tilopay, reusing the payments port of spec 013. Needs OQ-01 and a gateway account. Still open: recurring-charge support and fees (OQ-37), the charge currency (plans are priced in USD), and the invoices and taxes on plans. |

## Commission network (added 2026-12-08)

| ID | Question | Priority | Blocks | Status / answer |
|---|---|---|---|---|
| OQ-40 | Which 10 to 15 businesses in La Fortuna join the pilot (restaurants, souvenir shops, tours, with at least one souvenir shop), with which offers and percentages, and what does the contract say? The contract carries the statement due date (before the 10th), the warning-then-removal rule and the disclaimer that the host's payout depends on the business paying. | P0 | The pilot; A2 data | Open. Percentages are set per business and per offer in A2; there is no fixed split. The definition's example is 5 % to the guest, 3 % to Guidesk and 2 % to the host. |
| OQ-41 | The accounting advisor's review: how Guidesk invoices businesses (one invoice per statement), the taxes on commissions, how the host share is treated (Guidesk income passed on, or collected on the host's behalf) and any withholding on host payouts, how souvenir costs are netted on a shop's statement, transfer fees on payouts, and how long invoice photos must be kept. | P1 | Spec 031 (a founder gate); real collection | Open. The accounting advisor is the person to consult on the money flow. |
| OQ-42 | Which electronic-invoicing provider issues the «factura electrónica» for each statement? | P1 | Real invoices in spec 031 | Open. Depends on OQ-01. Until then statements carry a simulated invoice reference, and the invoicing adapter is the only change later. |
| OQ-43 | Points economics per souvenir shop: the price in points of each souvenir and the cost Guidesk pays the shop. | P1 (before the pilot) | A3 data; Guidesk's margin | Open. Guideline from the [business model §4](product/business-model.md#4-unit-economics-illustrative): keep the cost per point times the expected redemption rate well under Guidesk's commission per ₡1,000, and the cost per point well under the whole commission per ₡1,000, so a fake purchase never pays for itself in souvenirs. |
| OQ-44 | AI help for building the guide: what is the monthly cap per property? | P2 | Spec 027 (A7 setting), spec 032 | Proposed 2026-12-08: 30 a month per property, shown as «18 de 30 este mes». It does not count against chat replies. |
| OQ-45 | May the guest chat answer from the zone's Benefits listings (businesses, offers, hours, addresses), or only from the host's guide? | P1 | Prompt changes in specs 026 and 028 | Open. Proposed: yes, from the published listing facts only, with no ranking, no unsolicited offers and no mention of commissions. Needs evals. |
| OQ-46 | Volume pricing for large managers: from how many properties, and at what price per property? | P2 | Spec 034 | Open. Set per account in A7. |
| OQ-47 | What follows the phone call when a business still has not paid its statement: a warning («avisado»), removal from the network, a collection step? | P2 (before the second month closes) | Spec 031, contracts | Open. Today's rule warns and removes businesses that do not register purchases; it does not say what happens for non-payment. Host payouts for that business wait in any case. |
| OQ-48 | Payout cadence: one batch a month or more often? | P2 | Spec 031 | Open. Proposed: one batch on the last day of each month, as the A6 mockup shows («Pago del 31 de diciembre»). |

## Technical

| ID | Question | Priority | Decided in | Status |
|---|---|---|---|---|
| OQ-20 | How are guests verified before sensitive information is revealed: reservation-scoped link, confirmation code, or host PIN? | P1 | Spec 004 | Decided 2026-11-17 (spec 004 clarifications). The stay link stays the only way to see access codes. |
| OQ-21 | Host authentication provider: Better Auth or Clerk? It must support passkeys, TOTP, step-up re-authentication, and session revocation (SEC-05). | P1 | Spec 001 plan | Answered 2026-11-14: Better Auth, self-hosted ([ADR-0008](architecture/adr/0008-authentication-better-auth.md), accepted). Provider accesses and Guidesk staff use it too. |
| OQ-22 | Final hosting vendors (web, API and worker, Postgres) and the KMS for field-level encryption (SEC-06) | P1 | Foundations spec | Answered 2026-11-14: AWS in `us-east-1`. CloudFront and WAF, OpenNext on Lambda, ECS Fargate, RDS PostgreSQL, AWS KMS, Secrets Manager, with SST ([ADR-0009](architecture/adr/0009-mvp-hosting-and-transactional-email.md), accepted). |
| OQ-23 | Introduce cheaper models on specific routes? This needs eval evidence and founder approval. | P2 | Post-pilot | Open (see [ADR-0005](architecture/adr/0005-llm-provider-and-agent-design.md)). Paid eval runs share the USD 20 budget. |
| OQ-24 | Approve ADR-0004 (TypeScript stack) and ADR-0005 (LLM and agent design) | P0 | Founder review | Answered 2026-11-13: both accepted. ADR-0005 amended 2026-11-14 with the staged hybrid knowledge strategy. The parts used by the copilot, Explore and the inbox are superseded by [ADR-0015](architecture/adr/0015-remove-copilot-explore-and-inbox.md). |
| OQ-25 | Which multilingual embedding provider for the hybrid knowledge strategy? It becomes a new subprocessor, so it needs a review of its data-processing terms. | P2 | Spec that introduces the hybrid strategy | Open. Only needed when an ADR-0005 switch trigger fires. |
| OQ-26 | May Guidesk use a customer's own API token or key to import data read-only from Beds24, Hostex, and Hostaway before any partner agreement? Check each provider's API terms. | — | — | Closed 2026-12-08. PMS integrations are removed; the Beds24 and Hostex importers stay off and are deleted in spec 025. |
| OQ-27 | Does Airbnb's personal-data download include a host's listing content (description, rules, amenities)? In what format, and how long does it take? If it does, accept the file as another import source. | P2 | «Leer el anuncio» in the builder's AI help | Open (unverified idea) |
| OQ-28 | May a guest save the arrival steps, which include restricted values, for offline use until checkout? Guests often lose signal at the door, but offline storage puts the code on the device ([SEC-04](architecture/security.md#4-controls)). | P1 | Spec 004 | Decided 2026-11-17 (spec 004 clarifications) |
| OQ-29 | Transactional email provider for host notifications and escalation alerts (for example Resend, Postmark, or Amazon SES) | P1 | Spec 001 plan | Answered 2026-11-14: Amazon SES, with Postmark as fallback ([ADR-0009](architecture/adr/0009-mvp-hosting-and-transactional-email.md), accepted). It also sends statements, reminders and payout-detail change notices. |

## Partnerships and legal

| ID | Item | Priority | Status |
|---|---|---|---|
| OQ-30 | Apply to the Hospitable partner program | — | Closed 2026-12-08: no longer pursued. Guidesk does not answer on the platforms' chats or integrate with PMSs. |
| OQ-31 | Apply to the Hostaway partner program and marketplace | — | Closed 2026-12-08: no longer pursued (same reason as OQ-30). |
| OQ-32 | Contact Guesty partnerships (Open API is not for marketplace partners) | — | Closed 2026-12-08: no longer pursued (same reason as OQ-30). |
| OQ-33 | Contact Smoobu for partner OAuth access | — | Closed 2026-12-08: no longer pursued (same reason as OQ-30). |
| OQ-34 | Join affiliate programs: Viator, Civitatis, GetYourGuide | — | Closed 2026-12-08: Explore is removed. The `ViatorApiKey` secret is removed from staging in spec 025. |
| OQ-35 | Legal review covering the network: the privacy policy and terms (W3), including invoice photos, purchase locations, host payout details, points, missing-purchase reports (their optional note is free text, so it can hold personal details) and Google Maps as a subprocessor; Guidesk staff entering a host's workspace for support without prior consent (spec 046: 60 minutes, houses, guides and extras only, an email to the owner after changes); the contracts with businesses; the host terms (the payout depends on the business paying); points with no colón value under consumer law; the choice to show guests no commission line in Benefits; the risk to the host's listing from off-platform extras payments and links in platform messages; and GDPR, CCPA and LATAM data-protection laws | P1 (before launch, not before merge) | Not started. Re-scoped 2026-12-08: the checkout, add-on and insurance parts no longer apply. The founder removed the commission-disclosure rule on 2026-12-08; this review is where a legal requirement would show up. On 2026-12-16 the founder decided to keep points history and missing-purchase reports with their Benefits code, with no fixed period; this review can still set one. |
| OQ-36 | Ask Channex in writing whether it supports a messaging-only Airbnb connection | — | Closed 2026-12-08: no longer pursued (Guidesk does not answer on the platforms' chats). |
| OQ-37 | Confirm with Tilopay: split settlement for hosts under the payment-facilitator model, host onboarding requirements, coverage for hosts outside Costa Rica and Central America, acceptance of international cards, refunds through the API, the webhook signature scheme for card payments, and fees | P1 (before spec 034) | Re-scoped 2026-12-08: Tilopay moves from extras payments to plan billing, so split settlement and host onboarding no longer apply. To confirm: recurring card charges (or stored cards), international cards, the webhook signature scheme and fees. Partly answered 2026-11-19: the founder reports a fee of 4.2 % plus USD 0.30 per transaction ([draft](partner-outreach.md#1-tilopay)). |
| OQ-38 | Localbird partnership: will Localbird let Guidesk guests book its Costa Rica tours and report each booking with a Guidesk stay reference, so tours appear on the stay (spec 018 "Services" area)? Revenue share for Guidesk and the host? Localbird also offers hosts a tour guestbook, so it is a partial competitor. | P2 | Deferred 2026-12-08. The network is in-person purchases at businesses Guidesk curates; tours booked before the trip or on a partner's site are out of scope. Localbird came up in the partners' meeting; it stays a competitor to watch, and could join only as an in-person business. |
| OQ-39 | Check a real Airbnb calendar export: does each reserved entry still carry a reservation link with the reservation code, and a partial phone number? Spec 018 keeps the code only. Also check what Booking.com and Vrbo exports carry. | P1 | Open. Still relevant: iCal is the only integration, and the channel of each stay names the button in the chat's handoff. |

## Unverified research items

Carry these forward until they are confirmed:

- Whether Airbnb allows hosts to collect optional fees (extras) off-platform when the guest agrees,
  and under which conditions. Recorded as a risk to the host's listing; covered by the legal review
  (OQ-35).
- The effective date and exceptions of Airbnb's rules on guest contact data and required apps. The
  sources cite May 2025 and article 4169, which applies to bookings from 2026-11-20. Risk only, since
  2026-12-08 (OQ-35).
- The Costa Rica national holiday list used for the 45 business days, and how often it changes.
- Costa Rica electronic-invoicing requirements for a commission statement (OQ-41, OQ-42).
- Google Maps Platform prices (checked 2026-12-08: the Embed API has no listed charge; Dynamic Maps
  gives 10,000 free loads a month). Re-check before spec 026 builds.

The PMS, channel-manager and insurance items carried here before 2026-12-08 no longer matter to the
product and were dropped.

## Key assumptions

Validate these in the pilot:

| ID | Assumption | How we validate |
|---|---|---|
| A-01 | Hosts deliver the guide link through the platforms' scheduled messages and leave the printed QR in the house | Guide reach; host interviews |
| A-02 | Most guests open the guide during their stay | Guide reach and opens per stay |
| A-03 | About 15 chat replies per stay, with an AI cost of about USD 0.03–0.11 per reply | Pilot telemetry |
| A-04 | *Retired 2026-12-08:* 10 % of stays attach a tour and 25 % request an add-on. Replaced by A-07. | — |
| A-05 | *Retired 2026-12-08:* a PMS partner approves Guidesk within 3–4 months. | — |
| A-06 | Hosts receive unanswered-question alerts reliably through PWA web push plus email, without a native app | Delivery and time to answer by OS; iOS PWA install rate ([ADR-0006](architecture/adr/0006-web-first-pwa-no-native-apps.md)) |
| A-07 | Guests use the code in about half the stays, with about 2 registered purchases of about ₡20,000 each | Code use, purchases per stay and average purchase ([business model §4](product/business-model.md#4-unit-economics-illustrative)) |
| A-08 | Businesses register nearly every purchase made with a code | Validations without a registered purchase ≤ 10 %; missing-purchase reports |
| A-09 | Businesses pay their statement before the 10th | Statement collection rate |
| A-10 | Hosts accept a small money share paid 45 business days later, with amounts under ₡5,000 rolling over | Host retention; host interviews |
| A-11 | About half the points get redeemed, at a cost of about ₡20 per point | Redemptions and costs in A3 |
| A-12 | Cashiers can validate and register a purchase in under a minute, with the location and photo, on their own phones | Time from validation to registration; queued purchases; business interviews |

---

*Change log:*
- 2026-11-13 to 2026-11-24: log started and kept during Phase 0 and the MVP specs.
- 2026-12-08: rewritten for the commission network (Guidesk Benefits).
- 2026-12-16: OQ-35 covers missing-purchase reports.
- 2026-12-28: OQ-35 covers support access (spec 046), in the privacy policy's «Soporte del equipo de Guidesk» and the terms' «Cuentas y roles».
