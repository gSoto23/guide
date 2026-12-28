# Roadmap

> **Status:** Draft v1.0 (commission network) · **Owner:** Founder · **Last updated:** 2026-12-08 ·
> **Related:** [PRD](prd.md) · [Implementation plan](../plans/commission-network-implementation.md) · [UI plan](../plans/commission-network-ui-integration.md) · [Open questions](../open-questions.md)

The integration of the commission network started on 2026-12-08 (the founder: "Empezar ya"). The
founder works full time with AI coding agents: an implementer session builds the specs in order, an
auditor session reviews every pull request, and a coordinator session works with the founder. The
roadmap has no calendar dates; the order and the gates decide the pace. Production stays off until
the founder says so, and every merge deploys to staging.

The [implementation plan](../plans/commission-network-implementation.md) has the detail behind each
step: what each spec covers, the data and security models, testing and the founder gates.

```mermaid
flowchart LR
    p0["Phase 0<br/>Docs and gates"] --> s025["025<br/>Simplification"]
    s025 --> s026["026<br/>Guide v2"]
    s026 --> s027["027<br/>Admin base"]
    s026 --> s028["028<br/>Benefits code<br/>and points"]
    s027 --> s028
    s028 --> s029["029<br/>Provider panel"]
    s029 --> s030["030<br/>WhatsApp bookings"]
    s029 --> s031["031<br/>Earnings and payouts"]
    s028 --> s032["032<br/>Host portal v2"]
    s031 --> s032
    s029 --> s033["033<br/>Admin rest"]
    s030 --> s033
    s031 --> s033
    s032 --> s034["034<br/>Plans and billing"]
    s025 -.-> ical["iCal export"]
    s028 -.-> print["Printed material"]
    s025 -.-> web["Public pages"]
```

Spec numbers are provisional; Spec Kit assigns the final number at `/speckit-specify` time.

## Phase 0: Foundations (current)

**Goal:** line up the documents and the quality gates the specs depend on. No product code.

| Deliverable | Status |
|---|---|
| Product definition and the 39 pages, with every decision (C1–C25, Q1–Q20) | Done 2026-12-08 |
| [UI plan](../plans/commission-network-ui-integration.md) (PR #56) and [implementation plan](../plans/commission-network-implementation.md) (PR #57) | Merged |
| Constitution 2.0.0: Principle II redefined (official channels and an optional guide), the disclosure rule removed, the recorded third-party exceptions | In progress |
| Product docs rewritten in English: vision, business model, personas, PRD, roadmap, glossary, open questions | In progress (this rewrite) |
| Architecture docs: overview, security (new data classes), performance (new routes and API targets) | In progress |
| ADRs: 0011 Google Maps and the recorded exceptions; 0012 commission ledger and statements; 0013 provider panel with an offline queue; 0014 benefits code format and rate limits; 0015 removing copilot, Explore and the inbox; an update to 0007 (Tilopay moves to plan billing) | In progress |
| Quality gates: the auditor's standards, a baseline audit, the unused-code gate (knip), an e2e job in CI, path filters on paid eval jobs | In progress (auditor) |

**Exit criteria:** the constitution, product and architecture docs and the ADRs are merged, and the
quality gates run in CI.

## Phase 1: Simplification (spec 025)

**Goal:** remove what the commission network no longer needs, so the new pages start from a clean
base.

- Delete the copilot (portal, code and data), Explore (Viator and Civitatis), the conversation
  inbox and «Respondo yo», extras payments with the 10/7/5 % fees, the PMS integrations, property
  duplicate and the «Contenido compartido» page.
- Keep the unanswered-questions flow, the extras catalog and requests without payment, the payments
  port (for plan billing), shared blocks (for the per-block choice) and web push.
- Rename the `agent` role's label to «Invitado», and remove per-topic autonomy.
- Add redirects with end dates for removed routes.

**Exit criteria:** knip, lint, typecheck and tests green; the removed code, routes and budget entries
are gone; staging runs without the removed features.

## Phase 2: Guide v2 (spec 026)

**Goal:** the guest guide the pilot runs on.

- G1 with the check-in card, Wi-Fi, «Cómo llegar» (written address, Google map, Google Maps, Waze,
  «Pedir Uber») and block tiles; G2 blocks; the G3 chat sheet; G7 extras requests by WhatsApp or
  email with statuses; G8 emergencies and the out-of-stay state.
- House data in H5 «Editar datos de la casa» (access method and codes, check-in note, written
  address, map pin) and the new columns of the H4 Excel template.
- H10 approve or reject with a reason, so the G7 statuses are real.
- Gate: the Google Cloud project and restricted Maps keys. Until they exist, the map falls back to
  the «Cómo llegar» links.

## Phase 3: The network (specs 027–030)

**Goal:** businesses, codes, purchases, points and bookings, end to end.

| Spec | Scope |
|---|---|
| **027 Admin base** | Staff role and admin portal frame; A2 businesses and versioned offers; A3 souvenirs; A7 accounts, top-ups, demo accounts and the AI-help cap; zones |
| **028 Benefits: code and points** | One code per stay with «Extender» (removed 2026-12-27: every code is valid from the booking to 30 days after check-out); the code in G4, H5 and H8; G4 and G5 directory; G6 points with «¿Falta una compra?»; Benefits hidden in zones with no businesses |
| **029 Provider panel** | P1–P5: validation by the phone's camera or typed code, purchases with invoice photo and required location, the offline queue, redemption, the monthly statement |
| **030 WhatsApp bookings** | G9, the booking rows of G7, P6, the A2 booking fields and the A4 audit line |

## Phase 4: Money (spec 031)

**Goal:** statements, collections and host payouts.

- Month close on the 1st, statements with a simulated invoice reference, reminders on the 11th and
  15th, mark paid, exports.
- Host earnings ledger, 45 Costa Rica business days, the ₡5,000 rollover, payout details (IBAN or
  SINPE Móvil, encrypted) in H12, payouts in A6.
- Gate: the accounting advisor's review of the statement and payout flow. Real electronic invoices
  wait for the legal entity (OQ-01) and an invoicing provider (OQ-42).

## Phase 5: Host portal v2 and admin rest (specs 032–033)

**Goal:** the host's daily screens and the admin audits.

- **032 Host portal v2** (may split in two): H2 Inicio, H3 Propiedades, H5 property tabs, H6 block
  builder with per-block sharing and the «Más» menu, H7 preview with a capped test chat, H9 unanswered
  questions, H10 extras, H13 analytics, H14 settings, and the final host menu.
- **033 Admin, the rest:** A1 Resumen and A4 audit (heavy-use warnings, invoice review, late queued
  purchases, missing-purchase reports, bookings without a purchase).

## Phase 6: Plans and billing (spec 034)

**Goal:** plans per property with reply caps, and monthly card billing.

- Free, Pro and Business per property, pooled reply caps, top-ups from A7, volume pricing.
- Gate: the legal entity (OQ-01) and a gateway account (OQ-13, OQ-37). Until then the simulated
  adapter charges nothing and admins assign plans.

## Parallel track

These run in their own worktree while a main-line spec waits on a gate, when their files do not
overlap it. At most two writers work at once.

| Item | Pages | Depends on | Notes |
|---|---|---|---|
| **iCal export** | H8 «Calendarios iCal» | 025 | A feed per property of the stays created in Guidesk |
| **Printed material** | H11 | 026, 028 | The table tent, TV image and QR as a PDF; needed before the first partners get their material |
| **Public pages** | W1, W2, W3 | 025; W1 screenshots after 028 | W2 helps recruit businesses, so it can come early. W3 needs the lawyer (OQ-35) before launch, not before merge |

## How each step closes

- **A spec** merges when CI is green, the auditor replied `APPROVED <sha>` for the last commit, its
  tasks are all checked, and the staging deploy that follows is green. Then the implementer runs a
  staging smoke test with synthetic data.
- **A phase** closes with the auditor's phase report on `main` and a new version of the presentation.
- **The demo workspace** grows with each phase, so the product can be shown end to end in staging.

## The La Fortuna pilot

The pilot is La Fortuna, with 10 to 15 businesses (restaurants, souvenir shops and tours), in-person
purchases only, and about 100 properties.

**Ready for the first guest purchase** (proposal):
- Phases 1 to 3 merged (025–030; 030 is desirable, not required), and the printed material.
- 031 merged before the first month closes, because statements go out on the 1st.
- Production deployed, on the founder's word, with its own Maps keys.
- The businesses signed (OQ-40), loaded in A2 and A3, and their cashiers shown the three steps.
- The legal entity (OQ-01), the invoicing provider (OQ-42) and the accounting advisor's review
  (OQ-41) before the first real statement.
- W3 reviewed by the lawyer (OQ-35).

**Validation** (the targets are in [PRD §8](prd.md#8-success-metrics)):
- guide reach and opens per stay, and questions answered from the guide;
- purchases per stay, code use, network sales and guest savings;
- unregistered validations and active businesses;
- statement collection rate and host payouts on time;
- host retention and AI cost per stay;
- a decision, from pilot evidence, on the percentages, the souvenir costs per point, the top-up price
  and whether to open a second zone.

## Founder gates

| Gate | Needed by | Status |
|---|---|---|
| `gh` signed in on the Mac, so sessions can open and merge pull requests | The whole loop | Pending |
| Start now or after the partners' review | Phase 0 | Decided 2026-12-08: start now |
| Merge autonomy to `main` (staging), including drops of removed features' data in staging | Phase 0, 025 | Decided 2026-12-08: yes |
| Commission line in Benefits | Constitution 2.0.0 | Decided 2026-12-08: removed, no line |
| Budget for paid eval runs | Specs that change prompts | Decided 2026-12-08: USD 20 in total |
| Google Cloud project with billing and a budget alert, the Maps Embed and Maps JavaScript APIs, and restricted keys as stage secrets | 026 | Pending |
| The accounting advisor's review of statements, collections and payouts | 031 | Pending |
| Legal entity (OQ-01) and an electronic-invoicing provider (OQ-42) | Real invoices in 031; 034 | Open |
| Gateway account (OQ-13, OQ-37) | 034 | Open |
| Lawyer's review of W3 and the no-disclosure choice (OQ-35) | Launch, not merge | Open |
| Production deploy | The pilot | Off until the founder says so |

## Business track

| Workstream | When | Owner | Notes |
|---|---|---|---|
| Recruit 10–15 businesses in La Fortuna, with at least one souvenir shop | Before the pilot | Founder and partners | Contracts set the percentages, the due date, the warning-then-removal rule and the host-payout disclaimer (OQ-40) |
| Agree souvenir prices in points and their costs with each shop | Before the pilot | Founder | Keep the cost per point well under the commission per ₡1,000 (OQ-43) |
| Recruit hosts and managers for about 100 properties | Before and during the pilot | Founder and partners | In-person loading help for managers with more than 10 houses |
| Legal entity and electronic invoicing | Now | Founder | Critical path for real statements and plan billing (OQ-01, OQ-42) |
| The accounting advisor's review | Before 031 merges | Founder and the accounting advisor | Invoices, taxes on commissions and payouts, souvenir netting (OQ-41) |
| Gateway account for plan billing (likely Tilopay) | Before 034 | Founder | Recurring card charges and fees (OQ-13, OQ-37) |
| Lawyer's review | Before launch | Counsel | W3, contracts, host terms, points, no commission line (OQ-35) |
| Print the material for the first partners | With the printed-material track | Founder | Trademark search before printing in volume (OQ-11) |
| External penetration test | Before public launch | Founder and vendor | SEC-19 |

## After the pilot (not in this version)

These ideas came up in the partners' meeting and wait until the network is proven in La Fortuna:
- other zones of Costa Rica, and other countries such as Antigua, Guatemala;
- tours and cars booked before the trip or on the business's own site;
- rentals, insurance, eSIM, and Uber with a commission;
- business rankings and paid placement;
- hotels;
- charging for extras inside the guide;
- integrations with Airbnb, with PMSs or with the businesses' systems (Beds24 and Hostex stay off).

<a name="phase-1-mvp-months-04"></a>

## What is already built (specs 001–024)

Specs 001 to 024 were built from 2026-11-14 to early December 2026 for the earlier MVP plan (guide,
agent on the platforms' chats, marketplace). There is no spec 012. Most of what was built is reused.

| Spec | What it built | In the commission network |
|---|---|---|
| [001](../../specs/001-workspace-accounts/spec.md) | Workspaces, passwordless sign-in, roles, invitations | Kept; `agent` becomes «Invitado» (025) |
| [002](../../specs/002-property-onboarding/spec.md) | Property onboarding: manual, pasted listing, CSV, PMS import, duplicate, iCal | Manual, Excel and iCal kept; PMS and duplicate removed (025); pasted listing moves to AI help |
| [003](../../specs/003-guide-builder/spec.md) | Guide builder, interview, translations, locked fields, shared content | Becomes the block builder with per-block sharing (032) |
| [004](../../specs/004-guest-guide/spec.md) | Guest guide, property and stay links, share page | Kept and redesigned as Guide v2 (026) |
| [005](../../specs/005-guide-chat/spec.md) | In-guide chat | Kept in one mode (025, 026) |
| [006](../../specs/006-host-inbox/spec.md) | Host inbox and reply copilot | Removed (025) |
| [007](../../specs/007-agent-settings/spec.md) | Agent settings with per-topic autonomy | Tone, instructions, contacts and languages kept; autonomy removed (025) |
| [008](../../specs/008-service-catalog/spec.md) | Service catalog and add-on requests | Kept without payment (025, 026) |
| [009](../../specs/009-tours-affiliate/spec.md) | Explore with Viator and Civitatis | Removed (025) |
| [010](../../specs/010-analytics/spec.md) | Basic analytics | Reworked: guide value first, then the network (032) |
| [011](../../specs/011-plan-limits/spec.md) | Plan limits | Reused for plans per property (034) |
| [013](../../specs/013-payments-checkout/spec.md) | Guest checkout and payouts, simulated provider | Checkout and fees removed (025); the payments port reused for plans (034) |
| [014](../../specs/014-launch-pages-demo/spec.md) | Launch pages and demo workspace | Pages reworked (public pages track); the demo grows each phase |
| [015](../../specs/015-brand-presence-shell/spec.md)–[017](../../specs/017-desktop-design-polish/spec.md) | Brand shell, property photos, desktop layouts | Kept |
| [018](../../specs/018-stay-calendar/spec.md) | Stay calendar and guest details | Kept; gains the benefits code and the iCal export |
| [019](../../specs/019-ai-reply-allowances/spec.md) | AI reply allowances and top-ups | Reused with the new caps (034) |
| [020](../../specs/020-interview-upload-fixes/spec.md)–[022](../../specs/022-interview-v2-drag/spec.md) | Interview v2, uploads, drag and drop, setup steps | Kept in the builder |
| [023](../../specs/023-apple-ios-redesign/spec.md), [024](../../specs/024-remove-dark-mode/spec.md) | Apple and iOS style redesign; light theme only | The design baseline for every new page |

---

*Change log:*
- 2026-11-13 to 2026-11-24: v0.1–v0.3 (MVP in months 0–4, then PMS chat, billing and marketplace).
- 2026-12-08: rewritten for the commission network (Guidesk Benefits).
