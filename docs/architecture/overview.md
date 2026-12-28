# Architecture Overview

> **Status:** Draft v0.2 · **Owner:** Founder · **Last updated:** 2026-12-08 ·
> **Related:** [ADRs](adr/README.md) · [PRD](../product/prd.md) · [Constitution](../../.specify/memory/constitution.md) · [UI integration plan](../plans/commission-network-ui-integration.md)

This document describes the target architecture for Guidesk at the level needed to write
feature specs and plans. It follows the [C4 model](https://c4model.com/): context, then
containers, then components. Decisions are recorded in [ADRs](adr/README.md). Each feature's
`plan.md` refines the relevant part of this document.

Guidesk is a guest guide for short-term-rental hosts plus **Guidesk Benefits**, a commission
network of local businesses: one code per stay gives guests discounts and points at every
network business, the business pays Guidesk a commission on each registered purchase, and the
host gets a share. The pilot is 10 to 15 businesses and about 100 properties in La Fortuna; the
design must hold at 50 zones without a rewrite.

This is the target state. The copilot, Explore, the conversation inbox, extras payments and fees,
and PMS integrations are removed in spec 025 ([ADR-0015](adr/0015-remove-copilot-explore-and-inbox.md)).

## 1. Architectural drivers

| Driver | Source | Architectural response |
|---|---|---|
| Integrate with booking platforms only through official channels | Constitution II; [ADR-0003](adr/0003-phased-channel-integration-strategy.md) as amended by [ADR-0015](adr/0015-remove-copilot-explore-and-inbox.md) | iCal import and export only; the host sends the guide link through the platform's scheduled messages; no scraping, no OTA or PMS APIs |
| Accurate and safe AI behavior | Constitution III and V | The chat answers only from the published guide; a deterministic policy and output checks around the LLM ("the LLM proposes, code decides"); what it cannot answer goes to the host's unanswered list; an eval gate |
| One developer working with AI agents | Constitution I and VII | TypeScript monorepo, managed services, and few moving parts ([ADR-0004](adr/0004-typescript-monorepo-stack.md)) |
| Two kinds of tenant holding sensitive data: host workspaces and businesses | Constitution VI | `workspace_id` or `business_id` on every tenant row, PostgreSQL row-level security, field-level encryption of restricted data, an authorization matrix per role ([security](security.md)) |
| Money must always add up | [ADR-0012](adr/0012-commission-ledger-and-statements.md) | Integer colones, rates in basis points, an offer snapshot per purchase, append-only ledgers, an idempotent month close |
| Fraud in a commission network | [ADR-0014](adr/0014-benefits-code-format-and-rate-limits.md); [security](security.md) | High-entropy codes behind rate limits and lockouts; an invoice photo and a location on every purchase; one purchase per validation; an audit queue for staff |
| Cash desks with a weak signal | [ADR-0013](adr/0013-provider-panel-browser-page-with-offline-queue.md) | A phone-first browser page with an offline purchase queue in IndexedDB |
| Guest guide on mobile across the Americas | NFR-01 and NFR-07 | Server-rendered pages on a CDN with tight budgets; the guide works when the API or the AI is down ([performance](performance.md)) |
| AI inference is the main variable cost | [ADR-0005](adr/0005-llm-provider-and-agent-design.md) | Prompt caching of the guide, effort per route, reply caps per plan, a cost trace on every reply |

## 2. System context (C4 level 1)

```mermaid
flowchart LR
    host["Host / manager<br/>(owner, admin, invitado)"]
    guest["Guest"]
    biz["Network business<br/>(owner, cashier)"]
    staff["Guidesk staff"]
    guidesk(["Guidesk"])
    ota["Booking platforms<br/>Airbnb, Booking.com, Vrbo"]
    llm["Anthropic Claude API"]
    maps["Google Maps Platform<br/>(Embed, Maps JavaScript API)"]
    wa["WhatsApp<br/>(wa.me links)"]
    uber["Uber<br/>(deep link)"]
    mail["Email (Amazon SES)<br/>and web push"]
    pay["Payment gateway<br/>(plan billing, spec 034)"]
    inv["Electronic invoicing<br/>(simulated until OQ-01)"]
    bank["Bank<br/>(payouts outside Guidesk)"]

    host -- "builds guides, manages stays,<br/>answers questions, sees earnings" --> guidesk
    guest -- "opens the guide, chats,<br/>uses Benefits, requests, books" --> guidesk
    biz -- "validates codes, registers purchases,<br/>redeems points, answers bookings" --> guidesk
    staff -- "runs the network:<br/>businesses, offers, audits, money" --> guidesk
    ota -- "iCal export: stays" --> guidesk
    guidesk -- "iCal export: stays created in Guidesk" --> ota
    host -- "scheduled messages<br/>with the guide link" --> ota
    guidesk -- "chat inference" --> llm
    guidesk -- "map frame, pin pickers" --> maps
    guest -. "writes to a business or the host" .-> wa
    guest -. "ride to the house" .-> uber
    guidesk -- "notifications" --> mail
    guidesk -. "card charges for plans" .-> pay
    guidesk -. "statement invoices" .-> inv
    staff -. "bank export, then mark paid" .-> bank
```

Guidesk has no API connection to any booking platform. Stay windows come from the platforms'
iCal exports, and Guidesk publishes its own iCal export of stays created in Guidesk so hosts can
block those dates on each platform. Guests talk to Guidesk only inside the guide. WhatsApp and Uber
are links that open the guest's own apps; Guidesk never sends or reads those messages.

## 3. Containers (C4 level 2)

```mermaid
flowchart TB
    subgraph clients["Clients (browsers)"]
        guide["Guest guide<br/>server-rendered React (apps/guide)"]
        portal["Host portal and public pages<br/>Next.js (apps/portal)"]
        provider["Provider panel<br/>phone-first browser page"]
        admin["Admin portal<br/>staff only"]
    end

    subgraph backend["Guidesk backend (AWS, SST)"]
        api["API<br/>NestJS (apps/api)"]
        worker["Worker<br/>pg-boss jobs (apps/worker)"]
        sandbox["Sandbox<br/>Lambda: feed reader, file processor<br/>(apps/sandbox)"]
        db[("PostgreSQL<br/>tenant and network data, RLS,<br/>ledgers, job queue (pg-boss)")]
        obj[("Object storage<br/>uploads, media,<br/>invoice photos (private)")]
    end

    ext["External systems<br/>Claude API, Google Maps, SES, web push,<br/>payment gateway (spec 034), e-invoicing"]

    guide -- "HTTPS / JSON" --> api
    portal -- "HTTPS / JSON" --> api
    provider -- "HTTPS / JSON" --> api
    admin -- "HTTPS / JSON" --> api
    portal -- "presigned uploads" --> obj
    provider -- "presigned invoice photo upload" --> obj
    api --> db
    api --> obj
    api -- "enqueue" --> db
    worker -- "dequeue" --> db
    worker --> obj
    worker -- "iCal fetch, file checks" --> sandbox
    sandbox --> obj
    api --> ext
    worker --> ext
```

| Container | Responsibility | Tech |
|---|---|---|
| Guest guide | The public, localized guide (G1–G9): the check-in card, Wi-Fi, «Cómo llegar», block tiles, Benefits (G4–G6), extras requests and bookings (G7, G9), the chat sheet (G3), emergencies (G8). Access codes only on the stay link | Server-rendered React without hydration on AWS Lambda behind its own CloudFront distribution, one small browser script (≤ 15 KB gzip), and a PWA service worker ([ADR-0010](adr/0010-guest-guide-server-rendered-without-client-framework.md)). A Google Maps Embed iframe on G1 and G5 only ([ADR-0011](adr/0011-google-maps-recorded-third-party-exception.md)) |
| Host portal | H1–H14: home, properties and house data, the guide builder, stays and iCal, unanswered questions, extras, sharing and printed material, earnings and payout details, analytics, settings. One flat menu since spec 032a: Inicio, Propiedades, Estadías, Preguntas, Extras, Ganancias (owners and admins), Analítica, Ajustes; on phones the bottom bar holds the first three and Más. A house has tabs: Resumen, Guía, Vista previa, Estadías, Extras, Compartir, Ajustes. Since spec 032b the Guía tab is a two-pane builder (blocks, then the open block with «Agregar al bloque», sharing and «Ayuda con IA»), and Vista previa shows the three guest views beside a test chat | Next.js (App Router), React. Mobile first, installable PWA with web push ([ADR-0006](adr/0006-web-first-pwa-no-native-apps.md)) |
| Public pages | W1–W3: home, «Para comercios» with the join form, privacy and terms | The portal's public shell |
| Provider panel | P1–P6: validate a code, register a purchase (amount, invoice photo, required location), redeem points, the month's statement, WhatsApp bookings | A phone-first browser page, not installable, with no in-app scanner. Passwordless sign-in for accesses that staff created. An offline purchase queue in IndexedDB, with no service worker ([ADR-0013](adr/0013-provider-panel-browser-page-with-offline-queue.md)). Where it lives (route groups in `apps/portal`, as the UI plan sketches, or an app of its own) is decided in the spec 029 plan |
| Admin portal | A1–A7: summary, businesses and offers, souvenirs, purchases and audit, collections from businesses, payouts to hosts, accounts and plans | A staff role separate from workspace roles, passkey sign-in, short sessions, step-up on money actions, and the admin audit log (SEC-27). Where it lives is decided in the spec 027 plan |
| API | Auth (Better Auth), tenancy and roles, CRUD, guest endpoints (guide, chat, Benefits, requests, bookings), code validation, purchase registration, presigned uploads, server-rendered QR SVGs, the iCal export feed | NestJS (Fastify adapter), Zod contracts, OpenAPI |
| Worker | Chat replies, document extraction, translations, iCal import refresh, media processing, email and push, month close, statements and reminders, payable host earnings, payout exports, booking timeouts, audit warnings, retention and purges | Node.js and pg-boss, sharing the domain packages; every job idempotent per key, with retries and a dead-letter queue |
| Sandbox | Untrusted links and files: the iCal feed reader (SSRF-isolated, SEC-09) and the file processor (images, documents, invoice photos) | Lambda functions outside the VPC |
| PostgreSQL | System of record, ledgers, job queue, rate-limit counters | Amazon RDS for PostgreSQL 16, Drizzle ORM, RLS ([ADR-0009](adr/0009-mvp-hosting-and-transactional-email.md)) |
| Object storage | Uploads (presigned, scanned, short-lived), guide media, invoice photos | S3, private buckets, short-lived signed reads |

## 4. Components and bounded contexts

The domain is split into modules with explicit boundaries. Modules communicate through
application services and domain events, never through each other's tables.

| Context | Owns | Key ports |
|---|---|---|
| **Identity and access** | Users, workspaces, members (`owner`, `admin`, `agent` shown as «Invitado»), invitations; business accesses (`owner`, `cashier`); the staff role; sessions, passkeys, step-up | `AuthProviderPort` |
| **Properties and stays** | Properties and their zone; house data (access method and codes, check-in note, written address, map pin); stays from iCal or entered by hand; iCal import feeds; the iCal export feed | `SandboxPort` (feed reader) |
| **Knowledge and guide** | Guide blocks, per-block sharing (shared blocks), locked fields, translations, versions, media, completeness, AI help for guide building, printed material | `GuideLlmPort`, `SpeechToTextPort`, `TextRecognitionPort`, `SandboxPort` (file processor), `MediaStoragePort` |
| **Guest chat** | Classification, the policy, answers from the published guide, output checks, traces, unanswered questions, evals | `AgentLlmPort` (over `LlmPort`) |
| **Extras** | The host's extras catalog, requests by WhatsApp or email, approval or rejection with a reason | — |
| **Benefits** | Zones, businesses, offers (versioned), Benefits codes, code validations, purchases, the points ledger, souvenirs, redemptions, bookings, missing-purchase reports, audit warnings | `ObjectStoragePort` (invoice photos) |
| **Money** | Business statements and month close, the host earnings ledger, payout details, payouts, the Costa Rica holiday calendar | An electronic-invoicing adapter (simulated until OQ-01) |
| **Plans and billing** | Plans per property, reply caps, top-ups, AI-help caps, card billing | `PaymentPort` (simulated until spec 034) |
| **Notifications** | Email and web push for hosts and staff | `EmailAdapter`, `PushPort` |
| **Analytics** | Metrics, events, dashboards | — |
| **Administration** | Staff actions and the admin audit log | — |

Restricted values in every context go through `packages/vault` (envelope encryption over
`KeyManagementPort`, SEC-06).

### Ports and adapters

```mermaid
flowchart LR
    subgraph core["Domain core (packages/domain)"]
        chat["Guest chat"]
        kg["Knowledge and guide"]
        stays["Properties and stays"]
        money["Money"]
        plans["Plans and billing"]
    end
    lp{{"LlmPort"}}
    sp{{"SandboxPort"}}
    pp{{"PaymentPort"}}
    ip{{"Invoicing adapter"}}
    chat --- lp
    kg --- lp
    stays --- sp
    kg --- sp
    plans --- pp
    money --- ip
    lp --- anth["AnthropicAdapter"]
    sp --- lam["Lambda sandbox:<br/>feed reader, file processor"]
    pp --- sim["Simulated adapter<br/>(Tilopay after OQ-01)"]
    ip --- simi["Simulated invoice reference<br/>(a provider after OQ-01)"]
```

`PmsPort` and `ExperiencePartnerPort` leave with spec 025. `PaymentPort` stays and is reshaped for
plan billing in spec 034 ([ADR-0007 amendment](adr/0007-tilopay-initial-payment-provider.md)).

## 5. Key flows

### 5.1 Guest asks a question in the guide chat (MVP)

```mermaid
sequenceDiagram
    autonumber
    participant G as Guest (guide chat)
    participant A as API
    participant W as Worker
    participant PE as Policy engine
    participant L as Claude API
    participant H as Host (portal, push, email)

    G->>A: POST message
    A->>W: queue chat.reply
    W->>W: plan cap and daily budgets
    W->>L: classify (structured output)
    L-->>W: classification
    W->>PE: decide(classification)
    alt mandatory escalation (emergency)
        W->>A: emergency card (911, call the host)
        W->>H: alert the host's contacts
    else cap reached
        W->>A: holding reply that names the booking channel
        W->>H: question in H9 (reason: cap)
    else answerable
        W->>L: answer from the published guide (cached prefix)
        L-->>W: reply
        W->>PE: output checks
        alt checks pass
            W->>A: reply with its source
        else not in the guide, or a check fails
            W->>A: holding reply that names the booking channel
            W->>H: question in H9, push alert
        end
    end
    G->>A: poll for the reply
```

- The chat answers only from the published guide, and each answer cites its source block.
- When it cannot answer, or the plan's cap is reached, the guest gets «No tengo esa información…»
  with a button for the booking channel («Abrir Airbnb»), or the host's contact for stays created
  in Guidesk. The question lands in H9 «Preguntas sin respuesta», where the host adds the answer
  to a block, which publishes it.
- There are no drafts, no per-topic autonomy and no inbox. Emergencies show the emergency card and
  alert the host's contacts by email and push.
- **As built in spec 005:** the API stores the guest's message and queues `chat.reply`; the worker
  runs the budget check, classification, policy, answer and output checks, then writes the reply
  with a trace. The chat polls (every 1.5 seconds while a reply is pending, every 5 seconds
  otherwise) instead of streaming, because a reply is shown only after its checks pass.
- **As built in spec 007:** the tone, the host's custom instructions, the contacts and the
  languages go into the assistant settings. Spec 025 removes the autonomy levels and quiet hours.
  The H7 preview's test chat runs the same pipeline in dry-run mode (`assistant.test`) with its own
  small cap (Q10).
- **As built in spec 011, changing in spec 034:** plans limit properties and AI replies per month,
  with no model call at the limit. Spec 034 sets plans per property: Free (up to 2 properties, 50
  replies a month per workspace), Pro (100 per property) and Business (200 per property), with
  top-ups granted by staff.

### 5.2 A business validates a code and registers a purchase

```mermaid
sequenceDiagram
    autonumber
    participant Gu as Guest
    participant P as Provider panel (cash-desk phone)
    participant A as API
    participant DB as PostgreSQL
    participant S as Object storage

    Gu->>P: shows the QR (the phone's camera opens /v/{code}) or reads the code
    P->>A: validate(code), signed-in access
    A->>DB: rate limits, lookup, record code_validation
    A-->>P: valid until, zone, offer (never the guest's name)
    P->>P: amount, invoice photo (resized), location
    alt online
        P->>A: register(validation id, amount, location, device time)
        A->>DB: purchase with offer snapshot, points entry, host earning entry
        P->>S: photo through a presigned URL (checked by the file processor)
    else no signal after the validation
        P->>P: keep in the IndexedDB queue
        P->>A: send on load, on online, every 30 s (same validation id)
    end
```

- Validation always needs a connection; only the register step can queue (ADR-0013).
- The validation ID is the idempotency key: one purchase per validation, and a repeat returns the
  stored purchase (SEC-24).
- Every purchase keeps a snapshot of the offer's rates; commission, host share and points come from
  it, rounded per purchase ([ADR-0012](adr/0012-commission-ledger-and-statements.md)). Points are
  `floor(total / 1,000)`.
- The business can correct a purchase within 30 minutes; later, only staff can.
- **Redeeming points (P4)** starts with the same validation at a souvenir shop. The API debits the
  points ledger under a lock (the balance never goes below zero) and credits the shop's statement
  with the souvenirs' agreed cost.
- The A4 audit sees heavy code use, invoices, late arrivals, missing-purchase reports and
  confirmed bookings without a purchase (SEC-23).

### 5.3 Revealing sensitive information

1. The guest opens the guide through the link the host sent with the booking platform's scheduled
   messages.
2. The property link shows the access method (keybox, gate code, keys in person, reception)
   without its code. The stay link verifies the guest (spec 004: a per-stay token, plus an
   optional confirmation code the host can require).
3. The API checks the verification and the stay window (from iCal or a stay entered by hand), then
   returns the values. Every reveal is logged.
4. The chat never reads sensitive values into the prompt. When a guest asks for one, it points to
   the check-in card. The rule is enforced in code.
5. The Benefits code is not sensitive in this sense: it opens no door
   ([ADR-0014](adr/0014-benefits-code-format-and-rate-limits.md)). Since spec 040 the guide shows
   the session stay's own code; since 2026-12-27 a stay session keeps Benefits after the guide
   closes (2 hours after checkout) until the end of checkout + 30, while the locked fields keep the
   stay window ([ADR-0017](adr/0017-two-access-windows-on-a-stay-link.md)).

### 5.4 Guide drafts from a PMS import (MVP, read-only)

*Retired 2026-12-08: PMS integrations are removed in spec 025 ([ADR-0015](adr/0015-remove-copilot-explore-and-inbox.md)).
Properties come from the H4 form or Excel template, or from «Leer el anuncio» in the builder's AI
help; stays come from iCal (§5.7). The heading stays so older links resolve.*

### 5.5 Month close, collections and host payouts

```mermaid
sequenceDiagram
    autonumber
    participant W as Worker
    participant DB as PostgreSQL
    participant B as Business (email, P5)
    participant S as Staff (A5, A6)
    participant H as Host (H12)

    W->>DB: day 1, per business and month: close the statement (idempotent)
    W->>B: statement email with the invoice reference
    B-->>S: pays before the 10th (transfer or SINPE Móvil)
    S->>DB: mark paid (step-up, logged)
    W->>B: reminders on the 11th and the 15th if unpaid, then a call task
    DB-->>S: A6 computes who is ready: 45 business days passed and statements paid
    S->>DB: bank export (step-up) freezes the batch; under ₡5,000 rolls over
    S->>DB: «Marcar como pagados» after the bank transfer (step-up, logged)
    H->>DB: sees the payment in Ganancias
```

- A statement is the month's commissions minus souvenir redemptions. A negative total means
  Guidesk owes the shop.
- The invoice reference is simulated until OQ-01 settles the legal entity and an
  electronic-invoicing provider.
- Payout details are restricted data; only the bank export decrypts them, and it is logged
  (SEC-26). Money moves between bank accounts outside Guidesk.
- Spec 031 as built: payable days and payout dates are computed, not stored; the export freezes the
  month's ready shares as payout lines, and the payout date is the last business day of the month.
  Staff follow the [money runbook](../operations/money.md).

### 5.6 A WhatsApp booking at a business

1. A business that takes bookings shows «Reservar por WhatsApp» (G5). The guest picks the date,
   time, people and a note (G9), only on dates from today to the code's last day (before arrival
   too, since 2026-12-27).
2. The API saves a pending booking with an unguessable link `/r/{token}` (SEC-30).
3. The guide opens a prefilled `wa.me` message to the business with the booking data, the code and
   the link, and no guest name. The guest taps Send in their own WhatsApp.
4. The business opens the link, signs in if needed, and confirms, proposes another time or declines
   (P6). The guide shows the status in G7 «Mis pedidos y reservas».
5. A worker job marks bookings unanswered by their time as «Sin confirmar». After a confirmed
   booking, P6 asks «Vinieron: registrar» (a purchase, with its location) or «No llegaron».
   Confirmed bookings without a purchase reach A4.

The booking itself earns no commission; only a registered purchase does.

### 5.7 Stays, codes and calendars

- **Import.** The host adds each platform's iCal export URL (restricted data). A worker job
  refreshes it through the isolated feed reader (SEC-09) and creates or updates stays. Hosts can
  also enter stays by hand.
- **Codes.** Every new stay gets its Benefits code, valid from its creation to the end of the day
  30 days after checkout, in the property's time zone, with no host action (2026-12-27; the
  extension in H8 is removed).
- **Export.** Each workspace gets an iCal export URL behind an unguessable token, listing the stays
  created in Guidesk, so the host can block those dates on each platform (SEC-32).
- **Links.** The host sends the stay link through the platform's scheduled messages (the
  `WhatsAppButton` and email in H8 help share it).

### 5.8 Printed material

The host downloads, from H11, a PDF with the table tent and a loose QR (A4 and letter) and a
1920 × 1080 TV image. The server renders them from the same template as the on-screen previews,
with no third-party fonts. The QR encodes the property's guide URL, which shows the active stay's
Benefits code during each stay. The rendering engine is chosen in its spec.

## 6. Data model (conceptual)

```mermaid
erDiagram
    USER ||--o{ MEMBER : "joins as"
    WORKSPACE ||--o{ MEMBER : has
    WORKSPACE ||--o{ PROPERTY : owns
    WORKSPACE ||--o{ SHARED_BLOCK : defines
    SHARED_BLOCK ||--o{ GUIDE_SHARED_LINK : "used by"
    GUIDE ||--o{ GUIDE_SHARED_LINK : uses
    PROPERTY ||--|| GUIDE : has
    GUIDE ||--o{ GUIDE_SECTION : has
    PROPERTY ||--o{ RESTRICTED_VALUE : "access codes"
    PROPERTY ||--o{ CALENDAR_FEED : imports
    WORKSPACE ||--o| ICAL_EXPORT : publishes
    PROPERTY ||--o{ STAY : has
    PROPERTY ||--o{ EXTRA : offers
    STAY ||--o{ SERVICE_REQUEST : places
    EXTRA ||--o{ SERVICE_REQUEST : fulfills
    PROPERTY ||--o{ CONVERSATION : "guide chat"
    CONVERSATION ||--o{ CHAT_MESSAGE : contains
    CONVERSATION ||--o{ AGENT_TRACE : "traced by"
    ZONE ||--o{ PROPERTY : contains
    ZONE ||--o{ BUSINESS : contains
    BUSINESS ||--o{ BUSINESS_OFFER : "offers (versioned)"
    BUSINESS ||--o{ BUSINESS_ACCESS : grants
    USER ||--o{ BUSINESS_ACCESS : "signs in as"
    STAY ||--|| BENEFIT_CODE : has
    BENEFIT_CODE ||--o{ CODE_VALIDATION : "checked in"
    BUSINESS ||--o{ CODE_VALIDATION : records
    CODE_VALIDATION ||--o| PURCHASE : "at most one"
    BUSINESS_OFFER ||--o{ PURCHASE : "snapshot of"
    BENEFIT_CODE ||--o{ POINTS_ENTRY : ledger
    BUSINESS ||--o{ SOUVENIR : sells
    BENEFIT_CODE ||--o{ REDEMPTION : spends
    BENEFIT_CODE ||--o{ BOOKING : makes
    BUSINESS ||--o{ BOOKING : receives
    BENEFIT_CODE ||--o{ MISSING_PURCHASE_REPORT : files
    BUSINESS ||--o{ BUSINESS_STATEMENT : "one per month"
    BUSINESS_STATEMENT ||--o{ PURCHASE : lists
    BUSINESS_STATEMENT ||--o{ REDEMPTION : nets
    PURCHASE ||--|| HOST_EARNING : credits
    WORKSPACE ||--o{ HOST_EARNING : earns
    PAYOUT ||--o{ HOST_EARNING : pays
    WORKSPACE ||--o| PAYOUT_DETAILS : has
    WORKSPACE ||--o{ PAYOUT : receives
    BUSINESS ||--o{ AUDIT_WARNING : raises
    USER ||--o{ ADMIN_ACTION : "staff writes"
```

Notes:

- **Two kinds of tenant.** Every workspace-owned table has a `workspace_id`; every business-owned
  table has a `business_id`. RLS enforces both, and staff have their own policies (SEC-14,
  SEC-28). The code validation is the only read across tenants, through one narrow query (SEC-22).
- `USER` is a global identity linked to the auth provider. `MEMBER` links a user to a workspace with
  a role; `BUSINESS_ACCESS` links a user (by the email staff entered) to a business as `owner` or
  `cashier`. Staff are users with the staff role.
- **House data** lives on the property: the access method, the check-in note, the written address
  (provincia, cantón, distrito, otras señas, postal code) and the pin. Access codes are
  `RESTRICTED_VALUE` rows (kinds `door`, `gate`, `lockbox`), encrypted.
- `SHARED_BLOCK` holds a block the host shares with other houses (Q3). A guide uses it through
  `GUIDE_SHARED_LINK`; editing it changes every house that uses it, and those prompt caches are
  rebuilt.
- `PROPERTY.source` is `manual`, `listing_text` («Leer el anuncio») or `csv` (the H4 template);
  spec 025 drops `pms` and `duplicate`. `STAY` is the canonical reservation,
  from iCal (dates only) or entered by hand. Guest personal data is minimal and has a retention
  policy.
- `CONVERSATION` is a guide chat; `AGENT_TRACE` stores the classification, the policy decision,
  the model, token usage, cost and latency.
- **Money** ([ADR-0012](adr/0012-commission-ledger-and-statements.md)): amounts are integer
  colones and rates are basis points. `PURCHASE` is unique per `CODE_VALIDATION`, keeps the offer's
  rates, the device time and the received time. `POINTS_ENTRY` and `HOST_EARNING` are append-only
  ledgers; balances are sums. `BUSINESS_STATEMENT` is unique per business and month.
  A host's share is payable 45 Costa Rica business days after the purchase, once its statement is
  paid; the date is computed, not stored. `PAYOUT_BATCH`, `PAYOUT` and `PAYOUT_LINE` record what
  each bank export froze (spec 031).
- `PAYOUT_DETAILS` (IBAN or SINPE Móvil, with the holder's name and ID) is restricted and
  field-encrypted (SEC-26).
- `ADMIN_ACTION` records every staff write with before and after values, append-only (SEC-27).
- Each spec's `data-model.md` holds the columns, constraints, indexes and RLS policies.

## 7. Cross-cutting concerns

| Concern | Approach |
|---|---|
| Security | Data classes, the threat model, the authorization matrix, and controls SEC-01 to SEC-32 in the [security architecture](security.md). |
| Performance | Targets, budgets, and degraded modes in the [performance architecture](performance.md). |
| Authentication | Hosts: Better Auth, self-hosted ([ADR-0008](adr/0008-authentication-better-auth.md)): passwordless sign-in, passkeys, MFA, and step-up re-authentication (SEC-05). Businesses: the same passwordless sign-in, only for accesses that staff created. Staff: passkeys and short sessions (SEC-27). Guests are anonymous, with a guide-scoped session plus verification for sensitive data (SEC-01 to SEC-03). |
| Authorization | Roles per workspace (`owner`, `admin`, `agent` as «Invitado»), per business (`owner`, `cashier`), and the staff role, checked on the server against one matrix ([security §5](security.md#5-authorization-by-role)). RLS as defense in depth. |
| Secrets | API keys and credentials only in SST secrets. Restricted values (access codes, iCal feed URLs, payout details) are encrypted at the application level (envelope encryption) and never logged. |
| Idempotency | Purchase registration is keyed by the validation ID; worker jobs by their natural key (business and month, for example); outbound emails through the outbox. Retries never double-count or double-send. |
| Third parties | No third-party scripts, fonts or images, with recorded exceptions: Google Maps on named routes, `wa.me` links, Uber deep links, and self-hosted WhatsApp and Uber logos ([ADR-0011](adr/0011-google-maps-recorded-third-party-exception.md)). |
| Internationalization | Spanish and English message catalogs; per-property time zone; network money in integer colones, plan prices in US dollars. Month close runs in `America/Costa_Rica`. |
| Observability | OpenTelemetry traces across API, worker, and LLM calls; structured logs with the request ID; error tracking; business events (code validated, purchase registered with its arrival delay, points earned and redeemed, booking created and answered, statement sent and paid, payout made). |
| Testing | Unit tests (domain math: commissions, points, business days, rounding), contract tests (adapters), integration tests (API and DB with RLS on, every role, N+1 checks), E2E tests (Playwright with axe, including the offline queue), and agent evals gated in CI. |
| Environments | `local` (Docker Compose for Postgres and Mailpit), `staging` (deployed from `main`), `production` (off until the founder says so), on AWS `us-east-1` with SST ([ADR-0009](adr/0009-mvp-hosting-and-transactional-email.md)). |

## 8. Repository layout

The packages marked ✓ exist today. Whether the provider panel and the admin portal live as route
groups in `apps/portal` or as apps of their own is decided in the spec 029 and 027 plans.

```text
guidesk/
├── .specify/                 # Spec Kit (constitution, templates, scripts)
├── specs/                    # One folder per feature: spec.md, plan.md, tasks.md, contracts/
├── docs/                     # Product, research, architecture, ADRs, plans
├── infra/                    # ✓ SST: network, database, services, router, email, storage, secrets
├── apps/
│   ├── portal/               # ✓ Host portal and public pages (Next.js)
│   ├── guide/                # ✓ Guest guide (server-rendered React, ADR-0010)
│   ├── api/                  # ✓ NestJS API
│   ├── worker/               # ✓ Background jobs (pg-boss)
│   └── sandbox/              # ✓ Lambda functions for untrusted links and files (feed reader, file processor)
├── packages/
│   ├── domain/               # ✓ Pure domain model and rules (agent, money, business days); no framework
│   ├── contracts/            # ✓ Zod schemas, OpenAPI, shared types
│   ├── db/                   # ✓ Drizzle schema, migrations, RLS policies
│   ├── emails/               # ✓ Transactional email templates (React Email), Spanish and English
│   ├── observability/        # ✓ Sentry and OpenTelemetry setup, with scrubbing
│   ├── testing/              # ✓ Shared test helpers (disposable PostgreSQL with migrations)
│   ├── integrations/         # ✓ Ports and adapters: auth, email, storage, KMS, sandbox, the model, speech to text, payments
│   ├── vault/                # ✓ Envelope encryption for restricted data (SEC-06)
│   ├── ui/                   # ✓ Shared React components (the guide document renderer, icons)
│   ├── i18n/                 # ✓ Message catalogs
│   └── config/               # ✓ tsconfig, eslint, prettier presets
├── e2e/                      # ✓ Playwright end-to-end and accessibility tests
├── perf/                     # ✓ k6 load tests
└── evals/                    # ✓ Eval suites: the agent, listing extraction, guide drafting, interview, translation
```

Performance budgets are enforced in CI by the bundle-size checks and Lighthouse CI on local
production builds ([performance](performance.md)).

---

*Change log:*
- 2026-12-08: updated for the commission network.
- 2026-12-27: Benefits codes valid from creation to checkout + 30, no extension; the stay session's
  Benefits window (ADR-0017).
