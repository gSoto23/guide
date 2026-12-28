# Product Requirements Document (PRD)

> **Status:** Draft v1.0 (commission network) · **Owner:** Founder · **Last updated:** 2026-12-08 ·
> **Related:** [Vision](vision.md) · [Personas](personas.md) · [Business model](business-model.md) · [Roadmap](roadmap.md) · [UI plan](../plans/commission-network-ui-integration.md) · [Implementation plan](../plans/commission-network-implementation.md) · [Architecture overview](../architecture/overview.md) · [Open questions](../open-questions.md)

This PRD defines Guidesk at the product level: the feature catalog, the requirements, the rules for
the guest chat, the non-functional requirements and the success metrics. Each feature is detailed in
its own Spec Kit specification (`specs/NNN-feature/spec.md`). When a spec and this PRD conflict, the
spec wins for that feature, and this PRD is updated to match.

**What changed.** On 2026-12-07 the partners pivoted Guidesk to a commission network of local
businesses, **Guidesk Benefits**. The founder settled every decision on 2026-12-08. This version
replaces v0.3 (2026-11-24). Its sources are:
- the product definition, «Guidesk: definición del producto» (Claude Docs, Spanish, 2026-12-08);
- the pages doc, «Guidesk: páginas del producto», with 39 pages approved on 2026-12-08: the guest
  guide G1–G9, the host portal H1–H14, the provider panel P1–P6, the admin portal A1–A7 and the
  public pages W1–W3;
- the [UI plan](../plans/commission-network-ui-integration.md), with the decisions C1–C25 and
  Q1–Q20;
- the [implementation plan](../plans/commission-network-implementation.md), with the build order,
  the data model and the security model.

Feature IDs are stable. Features that no longer exist are marked **Removed 2026-12-08** and keep
their ID, so links from older specs still resolve.

## 1. Goals

| # | Goal | Measured by |
|---|---|---|
| G1 | Hosts publish a complete guide quickly | Time from sign-up to published guide; guide completeness |
| G2 | Guests open the guide and get correct answers from it | Guide opens per stay; share of questions answered from the guide; answer accuracy |
| G3 | Guests save money in the network, and every purchase is registered | Registered purchases per stay; guest savings; validations without a registered purchase |
| G4 | The network pays: businesses pay on time and hosts get their share | Commission revenue; statement collection rate; host payouts made on time |
| G5 | A small team runs the network from the admin portal | Every network task done in the admin portal, with no command-line tools; staff time per month |

## 2. Non-goals

- **Managing prices, availability or bookings on the platforms.** Guidesk is not a PMS or channel
  manager. It shows the stays it knows, imports them by iCal and exports the stays created in
  Guidesk by iCal (F22, F30). It never changes anything on a platform.
- **Integrations with Airbnb, with PMSs or with the businesses' systems.** The Beds24 and Hostex
  importers are turned off and removed. Guidesk uses official channels only (iCal), with no
  scraping, browser automation or credential sharing.
- **A conversation inbox or reply copilot.** Human contact stays on the booking platform. Guidesk
  sends no messages to guests on WhatsApp, SMS or email. It only opens prefilled messages that the
  guest chooses to send.
- **Charging for extras inside the guide.** Guests pay hosts directly for extras.
- **Moving a reservation, or its payment, off the booking platform.**
- **Out of scope for this version:**
  - other zones of Costa Rica and other countries;
  - tours or cars booked before the trip or on the business's own site;
  - rentals, insurance, eSIM, and Uber with a commission («Pedir Uber» is a plain link);
  - rankings of businesses and paid placement;
  - hotels;
  - native mobile apps, and installing the provider panel as an app
    ([ADR-0006](../architecture/adr/0006-web-first-pwa-no-native-apps.md)).
- **Adding businesses from anywhere but the admin portal.** Hosts do not add businesses, and there
  is no other way to book from the guide.

## 3. Users and roles

### 3.1 Personas

[Ana](personas.md#ana-individual-host-primary) (individual host),
[Marco](personas.md#marco-property-manager-primary) (property manager),
[Emily](personas.md#emily-guest-primary-end-user) (guest),
[Luis](personas.md#luis-network-business-owner-primary) (network business),
[Carmen](personas.md#carmen-souvenir-shop-owner-secondary) (souvenir shop) and
[the Guidesk team](personas.md#the-guidesk-team-internal). Personas are named, not numbered,
because P1–P6 now name the provider-panel pages.

### 3.2 Roles

Everyone except the guest signs in without a password: with Google, a passkey or a code by email.

| Role | Signs in to | Sees | Does |
|---|---|---|---|
| **Guest, stay link** | The guide, with no account | Their stay's guide with the access codes, the benefits code, points, requests and bookings; after the stay, Benefits only until 30 days after check-out (changed 2026-12-27, [ADR-0017](../architecture/adr/0017-two-access-windows-on-a-stay-link.md)) | Asks the chat, requests extras, books at businesses, reports a missing purchase |
| **Guest, property link** | The guide, with no account | The guide without access codes; the benefits code only during an active stay (changed 2026-12-21, spec 040: the house's name, photo, area and Emergencias only, and no benefits code without a stay session) | Reads the guide and asks the chat |
| **«Administrador»** (today's `owner` and `admin`, with the same access) | Host portal | Their account: properties, guides, stays, questions, extras, analytics, earnings, payout details, plans | All of it |
| **«Invitado»** (today's `agent`) | Host portal | The account without access codes, earnings or payout details | Edits guides, loads stays, approves extras |
| **Provider «Dueño»** | Provider panel | Their business: validations, purchases, bookings, every month's statement | Validates codes, registers and corrects purchases, redeems points, answers bookings |
| **Provider «Caja»** | Provider panel | The same, with only the current month's statement | The same |
| **«Admin Guidesk»** (Guidesk staff) | Admin portal, with a passkey | What it takes to run the network | Businesses, offers, accesses, souvenirs, statements, payouts, plans, top-ups, audits; every write is logged |

A business never sees the guest's name or the guide link. It sees the guest's WhatsApp number only
when the guest writes to it.

## 4. Feature catalog and prioritization

Priority is the build order in the [roadmap](roadmap.md): 025 Simplification, 026 Guide v2, 027 Admin
base, 028 Benefits code and points, 029 Provider panel, 030 WhatsApp bookings, 031 Earnings and
payouts, 032 Host portal v2, 033 Admin rest, 034 Plans and billing, with a parallel track for the
iCal export, the printed material and the public pages. Spec numbers are provisional; Spec Kit
assigns the final number when `/speckit-specify` runs. Every active feature is in this version's
scope; the card billing of F31 waits for the legal entity and a gateway account.

### 4.1 Active features

| ID | Feature | Status | Pages | Built in | Planned spec | Primary users |
|---|---|---|---|---|---|---|
| F01 | Workspaces, accounts, roles and invitations | Changes | H1, H14 (Equipo) | [001](../../specs/001-workspace-accounts/spec.md) | 025 («Invitado» label), 032 | Ana, Marco |
| F02 | Property onboarding and house data | Changes | H4, H5 («Editar datos de la casa») | [002](../../specs/002-property-onboarding/spec.md) | 025 (removals), 026, 032 | Ana, Marco |
| F03 | Guide builder (blocks, shared blocks, AI help) | Changes | H6, H7 | [003](../../specs/003-guide-builder/spec.md), [020](../../specs/020-interview-upload-fixes/spec.md), [022](../../specs/022-interview-v2-drag/spec.md) | 032 | Ana, Marco |
| F04 | Guest guide web app | Changes | G1, G2, G8 | [004](../../specs/004-guest-guide/spec.md), [023](../../specs/023-apple-ios-redesign/spec.md) | 026 | Emily |
| F05 | Guest chat and unanswered questions | Changes | G3, H7 (test chat), H9 | [005](../../specs/005-guide-chat/spec.md) | 025, 026, 032 | Emily, Ana |
| F07 | Agent settings («Asistente») | Changes | H14 | [007](../../specs/007-agent-settings/spec.md) | 025, 032 | Ana, Marco |
| F08 | Service catalog and host extras | Changes | G7, H10 | [008](../../specs/008-service-catalog/spec.md) | 025, 026, 032 | Emily, Ana |
| F10 | Analytics | Changes | H13, H2, H5 | [010](../../specs/010-analytics/spec.md) | 032 | Ana, Marco |
| F22 | Stay calendar and guest details | Changes | H8 | [018](../../specs/018-stay-calendar/spec.md) | 028, iCal export | Ana, Marco |
| F23 | Guidesk Benefits: directory and benefits code | New | G1 (card), G4, G5, H5, H8 | — | 028 | Emily, Luis |
| F24 | Guest points and souvenir redemption | New | G5 (shops), G6, P4, A3 | — | 027, 028, 029 | Emily, Carmen |
| F25 | Provider panel | New | P1–P5 | — | 029 | Luis, Carmen |
| F26 | WhatsApp bookings at network businesses | New | G5, G7, G9, P6, A2, A4 | — | 030 | Emily, Luis |
| F27 | Admin portal | New | A1, A2, A3, A4, A7 | — | 027, 033 | The Guidesk team |
| F28 | Business statements and collection | New | P5, A5 | — | 029, 031 | Luis, the Guidesk team |
| F29 | Host earnings and payouts | New | H12, A6, H2 (tile) | — | 031 | Ana, Marco, the Guidesk team |
| F30 | iCal export | New | H8 («Calendarios iCal») | — | Parallel track | Marco |
| F31 | Plans per property and billing (supersedes F11) | New | H3, H5 (Ajustes), H14, A7 | [011](../../specs/011-plan-limits/spec.md), [019](../../specs/019-ai-reply-allowances/spec.md); the payments port of [013](../../specs/013-payments-checkout/spec.md) | 027 (top-ups), 034 | Ana, Marco |
| F32 | Sharing and printed material | Changes | H11 | [004](../../specs/004-guest-guide/spec.md) (share page, QR, poster) | Parallel track | Ana |
| F33 | Public pages | Changes | W1, W2, W3 | [014](../../specs/014-launch-pages-demo/spec.md), [023](../../specs/023-apple-ios-redesign/spec.md) | Parallel track | Hosts, businesses |

### 4.2 Retired features

| ID | Feature | Status | What happens | Done in |
|---|---|---|---|---|
| F06 | Host inbox and reply copilot | **Removed 2026-12-08** | The copilot is deleted (portal, code and data). The inbox and «Respondo yo» go; human contact stays on the booking platform. Unanswered questions move to H9 (F05). | 025 |
| F09 | Tours and experiences (affiliate) | **Removed 2026-12-08** | Explore (Viator and Civitatis) goes. The only way to book from the guide is Guidesk Benefits (F23, F26). | 025 |
| F11 | Plans, limits and billing | **Superseded 2026-12-08 by F31** | The limits engine of specs 011 and 019 is reused with the new plans per property. | 034 |
| F12 | PMS integrations | **Removed 2026-12-08** | Never built beyond the read-only import of spec 002, which is also removed. | 025 |
| F13 | Guest checkout and payouts (add-ons) | **Removed 2026-12-08** | Extras payments and the 10/7/5 % platform fees go. The payments port is kept for plan billing (F31). | 025 |
| F14 | Reservations partners (car rental, transfers, restaurants) | **Removed 2026-12-08** | Out of scope. Restaurants take bookings through F26. | — |
| F15 | Internal back-office | **Superseded 2026-12-08 by F27** | The admin portal replaces the founder's command-line tools. | 027, 033 |
| F16 | Embedded insurance | **Removed 2026-12-08** | Out of scope. | — |
| F17 | White-label connectivity for hosts without a PMS | **Removed 2026-12-08** | Guidesk no longer answers on the platforms' chats. | — |
| F18 | Local provider marketplace | **Superseded 2026-12-08 by F23–F25** | Businesses join only through Guidesk admins; they do not list themselves. | 027–029 |
| F19 | In-app tour booking | **Removed 2026-12-08** | Out of scope. | — |
| F20 | Public API and webhooks | **Removed 2026-12-08** | Out of scope. | — |
| F21 | Portfolio management (groups, per-property permissions, owner read-only) | **Removed 2026-12-08** | Not in the commission-network definition. Shared blocks (F03) cover the common content. | — |

### 4.3 Page index

| Page | Name | Features | Spec |
|---|---|---|---|
| G1 | Bienvenida | F04, F23 (card) | 026; the Benefits card with 028 |
| G2 | Bloque | F04, F03 | 026 |
| G3 | Chat | F05 | 026 |
| G4 | Guidesk Benefits | F23, F24 | 028 |
| G5 | Comercio | F23, F24, F26 | 028; the booking button with 030 |
| G6 | Mis puntos | F24 | 028 |
| G7 | Extras | F08, F26 | 026; the booking rows with 030 |
| G8 | Emergencias y guía fuera de la estadía | F04 | 026 |
| G9 | Reservar en un comercio | F26 | 030 |
| H1 | Entrada | F01 | Built (001), kept |
| H2 | Inicio | F10, F08, F29 | 032 |
| H3 | Propiedades | F02, F31 | 032; the plan card with 034 |
| H4 | Nueva propiedad | F02 | 026 (template columns), 032 |
| H5 | Propiedad | F02, F23, F10 | 026 (house data), 028 (code), 032 (tabs) |
| H6 | Constructor de la guía | F03 | 032 |
| H7 | Vista previa | F03, F05 | 032 |
| H8 | Estadías y calendario | F22, F23, F30 | 028 (code; «Extender» removed 2026-12-27), iCal export (dialog) |
| H9 | Preguntas sin respuesta | F05 | 032 |
| H10 | Extras y pedidos | F08 | 026 (approve or reject), 032 |
| H11 | Compartir y material impreso | F32 | Printed material (parallel) |
| H12 | Ganancias y datos de pago | F29 | 031 |
| H13 | Analítica | F10 | 032 |
| H14 | Ajustes | F01, F07, F31 | 032; the card on file with 034 |
| P1 | Entrada | F25 | 029 |
| P2 | Validar código | F25 | 029 |
| P3 | Registrar compra | F25 | 029 |
| P4 | Canjear puntos | F24, F25 | 029 |
| P5 | Estado de cuenta | F25, F28 | 029 |
| P6 | Reservas | F26 | 030 |
| A1 | Resumen | F27 | 033 |
| A2 | Comercios y ofertas | F27, F26 (booking fields) | 027; the booking fields with 030 |
| A3 | Catálogo de souvenirs | F24, F27 | 027 |
| A4 | Compras y auditoría | F27 | 033; the booking line with 030 |
| A5 | Cobros a comercios | F28 | 031 |
| A6 | Pagos a hosts | F29 | 031 |
| A7 | Cuentas y planes | F27, F31 | 027; volume pricing with 034 |
| W1 | Inicio | F33 | Public pages (parallel) |
| W2 | Para comercios | F33 | Public pages (parallel) |
| W3 | Privacidad y términos | F33 | Public pages (parallel) |

The UI plan has each page's structure, components and layout.

## 5. Functional requirements (high level)

Requirements use RFC 2119 keywords. Each feature spec refines them into testable acceptance
criteria. Requirement IDs are stable: a requirement that no longer applies is marked removed and
keeps its number.

### F01 — Workspaces, accounts and roles

- **FR-01.1** A host MUST be able to sign up with Google, a passkey or an email one-time code (no
  passwords) and get an account in which they are «Administrador». The first sign-in asks for the
  account name and starts on Free (H1).
- **FR-01.2** An account MUST support two product roles: «Administrador» (today's `owner` and
  `admin`, with the same access) and «Invitado» (today's `agent`; the label changes, the stored
  value may stay). An «Invitado» MUST NOT see access codes, earnings or payout details.
- **FR-01.3** All account data MUST be isolated per tenant (constitution, Principle VI).
- **FR-01.4** Sign-up MUST NOT ask which PMS the host uses (changed 2026-12-08: PMS integrations are
  removed).
- **FR-01.5** «Administrador» users MUST be able to invite members by email with a role. Accepting
  adds the user to the existing account and never creates a new one.
- **FR-01.6** A user MUST be able to belong to several accounts and switch between them.
- **FR-01.7** *Removed 2026-12-08:* per-property permissions and an owner read-only role (F21).
- **FR-01.8** Provider accesses (F25) and Guidesk staff (F27) MUST use the same passwordless sign-in.
  Their roles are separate from account roles. Staff MUST use passkeys.

### F02 — Property onboarding

- **FR-02.1** A host MUST be able to create a property by hand («A mano») with its core facts: name,
  time zone, check-in and check-out times, capacity and languages.
- **FR-02.2** *Moved 2026-12-08 to FR-03.3:* pasting the listing text or screenshots becomes «Leer
  el anuncio» in the builder's AI help. Guidesk MUST NOT fetch listing pages from the platforms and
  never asks for platform passwords.
- **FR-02.3** A host SHOULD be able to connect a platform's iCal export URL per property, so
  Guidesk knows the stays.
- **FR-02.4** A host MUST be able to create properties in bulk from the Excel template (.xlsx or
  .csv), one row per house: Wi-Fi, times, the access method with its codes, the written address
  (provincia, cantón, distrito, otras señas, código postal), a map link or coordinates, and rules.
  The review shows each row's state («Lista», «Se crea sin código»). Codes in the file are stored
  as locked fields, and the error file leaves the code columns empty.
- **FR-02.5** *Removed 2026-12-08:* read-only PMS import (Beds24, Hostex).
- **FR-02.6** *Removed 2026-12-08:* duplicating a property.
- **FR-02.7** A host MUST be able to edit the house data in «Editar datos de la casa» (H5):
  - check-in and check-out times, and Wi-Fi;
  - the access method, one per house: caja de llaves, código de portón, llaves en persona or
    presentarse en recepción. A house with a gate and a keybox has both. Keybox and gate codes
    are encrypted locked fields;
  - a «Nota de check-in»: one short note shown on G1's check-in card (proposed: up to 200
    characters). It is public on the property link, so the form MUST warn when it contains a saved
    access code;
  - the written address: provincia, cantón and distrito from lists, otras señas as free text, and
    the código postal filled from the distrito;
  - the map pin, placed with a map picker (drag or tap), with «Usar mi ubicación» and «Pegar
    enlace» as shortcuts.
- **FR-02.8** A host MUST be able to record the nearest health center (name, hours, phone, location)
  and an urgent contact for G8.

### F03 — Guide builder

- **FR-03.1** The guide MUST be built from blocks (H6). Each block has a name, a background photo
  and text, and can hold videos (uploaded by the host only, no external players), steps with
  photos, photos and documents. A fixed «Bienvenida y check-in» block comes first: it holds the
  check-in steps with photos, and it cannot be moved, deleted or shared.
- **FR-03.2** The host MUST be able to add, reorder (by drag and by keyboard) and remove blocks. The
  builder shows hints for missing data and a completeness score («92 % completa»).
- **FR-03.3** AI help MUST offer the interview, drafts and «Leer el anuncio» (pasted listing text or
  screenshots). It is in every plan, with its own monthly cap per property set by Guidesk
  (proposed: 30, OQ-44), shown as «18 de 30 este mes». It MUST NOT count against chat replies.
- **FR-03.4** Files (photos, videos, documents) MUST be added inside the block. There is no separate
  uploads page.
- **FR-03.5** The guide MUST be machine-translated between Spanish and English. The host reviews and
  edits the other language in «Traducciones».
- **FR-03.6** The completeness score MUST point to the information guests ask about most.
- **FR-03.7** Locked fields («Datos protegidos»): access codes and any value the host marks as
  protected MUST be shown only through the stay link (FR-04.4).
- **FR-03.8** The host MUST be able to share a block with other houses of the account («Compartir
  con otras propiedades»), choosing the houses or «Todas las casas, también las nuevas». Editing a
  shared block changes it in every house that uses it. «Hacer una copia solo para esta casa» ends
  the sharing for one house. A shared block cannot hold a locked field. An account has up to 50
  shared blocks. Publishing in one house also publishes the shared block's draft, and the publish
  dialog names the other houses. The «Contenido compartido» page is removed.
- **FR-03.9** Sensitive values that arrive through an import MUST be encrypted on ingestion, masked
  in the editor and never sent to the LLM.
- **FR-03.10** Imported, pasted or extracted content MUST produce a draft, never a published guide.
- **FR-03.11** Check-in steps MUST NOT contain the access code. The builder MUST warn when a step's
  text contains a saved code.
- **FR-03.12** «Versiones», «Traducciones» and «Datos protegidos» MUST be reachable from the
  builder's «Más» menu.

### F04 — Guest guide web app

- **FR-04.1** The guide MUST open from a link or a QR code, with no app download and no guest
  account.
- **FR-04.2** The guide MUST be mobile first and work on slow connections. Content already viewed
  SHOULD stay available offline, and the guide can be installed («Instala la guía en tu teléfono»).
- **FR-04.3** The guide MUST display in the guest's language (Spanish or English), detected
  automatically and switchable.
- **FR-04.4** Access codes and other locked fields MUST be shown only through the stay link, from the
  check-in day until 2 hours after check-out (today's rule). The property link MUST show the access
  method without its code.
- **FR-04.5** Using the guide MUST be optional for guests. Access to the property MUST NOT depend on
  a purchase, a registration or a third-party app, and the host can always give access instructions
  through the booking platform.
- **FR-04.6** *Removed 2026-12-08:* the commission disclosure rule (founder decision).
- **FR-04.7** G1 «Bienvenida» MUST show, in this order: the house photo with its name and zone; the
  «Instrucciones de check-in» card (times, the access method and its code on the stay link, the
  check-in note, «Ver los pasos con fotos»); Wi-Fi with Copiar; «Cómo llegar» (the written address
  with Copiar for the migration form, a map with the house's pin, Google Maps, Waze and «Pedir
  Uber»); the Benefits card (F23); the block tiles; the install card. The tab bar is Inicio ·
  Benefits · Extras · Chat.
- **FR-04.8** A block page (G2) MUST render only the parts the block has: text, video, photos, steps,
  documents, and a link to ask the chat.
- **FR-04.9** «Emergencias» (G8) MUST be reachable from every page, with «Llamar al 911», the house
  address to dictate, the nearest health center and the host's urgent contact.
- **FR-04.10** Outside a stay, the property link MUST show placeholders: the access method without
  the code, «Tu código aparece durante tu estadía», and extras that can be requested only during a
  stay. (Changed 2026-12-27: the Benefits code needs no placeholder before arrival, since it is
  valid from the booking (FR-23.2); a stay with no code yet says «Tu código aparecerá aquí cuando
  esté listo».)
- **FR-04.11** The map MUST be a lazy Google Maps Embed iframe that receives only the guide's origin
  and the place's coordinates. The guide MUST NOT ask for the guest's location. «Pedir Uber» opens
  Uber with the house as the destination.

### F05 — Guest chat and unanswered questions

- **FR-05.1** Guests MUST be able to open the chat from any page (the Chat tab or «¿Te queda una
  duda?»). It opens as a sheet.
- **FR-05.2** The chat MUST answer only from the property's guide (§6.1) and show the block it used
  («Fuente: Piscina»).
- **FR-05.3** When the chat cannot answer from the guide, or the account reached its reply cap, it
  MUST say so and send the guest to the host on the stay's booking channel (a button that names it,
  such as «Abrir Airbnb»; for stays created in Guidesk, «Escríbele a tu host» with the host's
  contact). The question MUST reach H9.
- **FR-05.4** The chat MUST reply in the guest's language.
- **FR-05.5** *Removed 2026-12-08:* service suggestions from the catalog and Explore.
- **FR-05.6** The chat MUST follow the rules in §6.
- **FR-05.7** «Preguntas sin respuesta» (H9) MUST list the questions the chat could not answer, with
  the house, the time and the reason («Sin información» or «Tope de respuestas»), filtered by
  Pendientes and Resueltas. The host answers by adding the answer to a chosen block, which is
  published at once, or discards the question. New questions alert the host by email or push.
- **FR-05.8** The chat MUST have one mode: no drafts for the host, no takeover and no per-topic
  autonomy.
- **FR-05.9** The test chat in the host's preview (H7) MUST NOT count against the reply cap. It has
  a small cap of its own (proposed: 30 a day per account; the spec sets it).

### F07 — Agent settings

- **FR-07.1** *Removed 2026-12-08:* autonomy levels per topic.
- **FR-07.2** *Removed 2026-12-08:* configurable escalation; the handoff rules of §6.2 are fixed.
- **FR-07.3** The host MUST be able to set, in Ajustes › Asistente (H14): the tone (Cercano or
  Formal), custom instructions, contacts (urgent contact and house email) and the guide's languages.
  Custom instructions cannot override §6. Quiet hours are removed.
- **FR-07.4** The settings MUST apply per account. Per-property overrides are removed.

### F08 — Service catalog and host add-ons

- **FR-08.1** A host MUST be able to define extras per property: name, photo, description, price and
  availability.
- **FR-08.2** A guest MUST be able to request an extra («Pedir») only during an active stay, with a
  date and time and a note. The request is saved as pending, and a prefilled WhatsApp message or
  email to the host opens, through the channels the host enabled (an account setting with a
  per-property override). The guest sends it. Payment is arranged between the guest and the host.
- **FR-08.3** Requests MUST be opt-in. Access to the property MUST NOT depend on them.
- **FR-08.4** The host MUST approve or reject each request in H10, with a reason the guest sees when
  rejecting. G7 «Mis pedidos y reservas» shows Pendiente, Aprobado or Rechazado with the reason.
- **FR-08.5** Guidesk MUST NOT charge for, process the payment of, or take a commission on extras.
- **FR-08.6** H10 MUST show the requests waiting for approval, the catalog per property, the
  channels the requests arrive by, and the month's totals.

### F10 — Analytics (basic)

- **FR-10.1** Hosts MUST see, per property and period (H13), the guide's value first (guide opens per
  stay, the share of questions answered, unanswered questions, opens per day) and then the network
  (purchases, network sales, what their guests saved, their earnings, and the businesses where their
  guests buy most). An «Invitado» does not see earnings. The escalation, autonomy, offer-click and
  Explore metrics are removed.
- **FR-10.2** The home page (H2) and each property (H5) MUST show the month's key numbers: arrivals,
  requests to approve, unanswered questions, and earnings (hidden from an «Invitado»).

### F22 — Stay calendar and guest details

- **FR-22.1** Hosts MUST see a read-only calendar of the stays Guidesk knows (iCal imports and stays
  created by hand), as a calendar and as a list. It MUST NOT change anything on any platform.
- **FR-22.2** Each stay MUST open a panel with its dates, guests, times, channel and source, the
  stay link (Copiar, WhatsApp, Correo), the benefits code with its state and end date, the last
  sync, and its extras requests with their status (changed 2026-12-27: «Extender» is removed).
- **FR-22.3** «Administrador» users MUST be able to type the guest's name and number of guests on any
  stay; refreshes MUST NOT overwrite them. For Airbnb feeds, Guidesk keeps the reservation code as
  the booking reference.
- **FR-22.4** The guest's name MUST be used on the host side only. It never appears in the guide or
  in anything a business sees.
- **FR-22.5** *Removed 2026-12-08:* tours booked through a partner shown on the stay.
- **FR-22.6** Every stay, imported or created, MUST get a benefits code (F23).
- **FR-22.7** The «Calendarios iCal» dialog MUST list the import feeds and the export feed (F30).

### F23 — Guidesk Benefits: directory and benefits code

- **FR-23.1** Each stay MUST get one benefits code, the same at every network business: a short code
  with a zone prefix (such as «LF-7K3Q») and a QR that opens the validation link. The format and
  entropy follow [ADR-0014](../architecture/adr/0014-benefits-code-format-and-rate-limits.md).
- **FR-23.2** The code MUST be valid from its creation (the moment the booking is in the system) to
  the end of the day 30 days after check-out, in the property's time zone, for every stay, with no
  host action; it follows later date changes. It has no limit of uses while it is valid. (Changed
  2026-12-27: it was valid on the stay's dates, and the host could extend it up to 30 days after
  check-out with H8 «Extender», which is removed.)
- **FR-23.3** The code MUST show to a guest with a stay session (the stay link, or the house link
  with the booking's Airbnb code) from the booking until its last day, in H5 «Estadía de hoy» and in
  the H8 stay panel, where an upcoming stay shows it as active. After the stay window the guide
  shows Benefits only until the code's last day
  ([ADR-0017](../architecture/adr/0017-two-access-windows-on-a-stay-link.md)). A stay with no code
  yet says «Tu código aparecerá aquí cuando esté listo». (Changed 2026-12-27: it showed during the
  active stay's dates only, also on the property link and the printed QR until spec 040, and
  outside a stay the guide said the code appears during the stay.)
- **FR-23.4** The benefits code MUST NOT open access codes. The stay link MUST never be shown to a
  business.
- **FR-23.5** G4 MUST show the code card (QR, code, valid until, «Un solo código para todos los
  comercios», «Muéstralo en caja antes de pagar»), how it works, the points balance, category chips
  (Todos, Comida, Tours, Souvenirs) and the businesses with photo, name, category, distance from the
  house (computed on the server) and offer.
- **FR-23.6** G5 MUST show a business's photos, category, distance, «Abierto ahora» from its hours,
  «Tu descuento» with its conditions, «Mostrar mi código» at cashier size, «Reservar por WhatsApp»
  when it takes bookings (F26), hours, address with a map, directions and its Instagram and TikTok as
  text links. A souvenir shop shows the guest's points and its catalog instead.
- **FR-23.7** Benefits (the tab and G1's card) MUST appear only when the property's zone has at least
  one active business. Otherwise its routes redirect to G1.
- **FR-23.8** Only Guidesk admins add businesses and offers (F27).
- **FR-23.9** Benefits shows the guest discount and its conditions, and no commission line (founder
  decision, 2026-12-08; the lawyer's review is OQ-35).

### F24 — Guest points and souvenir redemption

- **FR-24.1** A guest MUST earn 1 point per ₡1,000 of each registered purchase, on the total before
  the discount, rounded down per purchase. Points are kept in a ledger per code that never goes below
  zero.
- **FR-24.2** Points MUST have no colón value. The guide says «Los puntos no son dinero ni se cambian
  por colones».
- **FR-24.3** «Mis puntos» (G6) MUST show the balance, the registered purchases (business, date,
  amount, points) and «¿Falta una compra?», a sheet that asks for the business, the date, the
  approximate amount and an optional note, and reaches A4.
- **FR-24.4** «Canjear puntos» (G6) MUST show where to redeem, the catalog with each souvenir's
  points and the shortfall («Te faltan 30»), and the date by which to redeem (the code's end date).
- **FR-24.5** Points MUST be redeemable only at network souvenir shops, by validating the code (P4),
  while the code is valid. The shop picks the souvenirs from its catalog, the points are debited, and
  the shop hands them over.
- **FR-24.6** Each souvenir MUST have a shop, a name, a photo, a price in points, a cost in colones
  agreed with the shop, and a state (active or paused) (A3).
- **FR-24.7** Each redemption's cost MUST be credited to the shop's statement (F28).

### F25 — Provider panel

- **FR-25.1** The panel MUST be a page in the phone's browser, with nothing to install and no scanner
  of its own. Its tabs are Validar · Reservas · Compras · Estado.
- **FR-25.2** Guidesk admins MUST create the accesses, one per email, with the role «Dueño» or
  «Caja». A person with access to two businesses can switch between them.
- **FR-25.3** The first visit (P1) MUST show the business, its offer and commission, how it works at
  the cash desk, and the rule that a business that does not register its purchases is warned once
  and removed the second time.
- **FR-25.4** Validation (P2): the phone's camera opens the guest's QR link on the result, signing in
  first if needed; or the cashier types the short code. The result MUST show whether the code is
  valid (or why not: expired, unknown; «not yet valid» is gone since 2026-12-27, FR-23.2), its end
  date, the house's zone and the offer, and MUST NOT show the guest's name. Validation needs a
  connection, is rate-limited and is logged.
- **FR-25.5** Registration (P3) MUST require the total before the discount, an invoice photo and the
  location. Without a location, the purchase cannot be registered. The panel shows what the guest
  pays and the points earned. Each validation allows at most one purchase.
- **FR-25.6** The person who registered a purchase MUST be able to correct it for 30 minutes. After
  that, only the Guidesk team can.
- **FR-25.7** A purchase registered without signal, after an online validation, MUST wait on the
  phone (amount, photo, device time and location) and be sent when the connection returns while the
  panel is open. The queue holds at most 20 purchases or 10 MB. The server keeps the device time and
  the arrival time. A purchase already registered from another phone is refused. The panel says on
  screen that it sends only while it is open.
- **FR-25.8** Compras MUST list today's purchases, the codes validated without a purchase («Validados
  sin registrar»), purchases waiting to be sent, and the day's totals with the commission.
- **FR-25.9** Estado (P5) MUST show the month's commission so far, purchases, sales with Guidesk and
  each purchase with its invoice photo, and how to report a wrong purchase. «Meses anteriores» is for
  the «Dueño» only.
- **FR-25.10** The panel MUST NOT show the guest's name or the guide link.

### F26 — WhatsApp bookings at network businesses

- **FR-26.1** Guidesk admins MUST be able to enable bookings per business, with its WhatsApp number
  and the fields it asks for.
- **FR-26.2** A business that takes bookings MUST show «Reservar por WhatsApp» (G5). The booking form
  (G9) asks for the date (only dates from today to the code's last day, before arrival too, changed
  2026-12-27), the time, the number of people and a note. It saves a pending booking and opens
  WhatsApp with a prefilled message: the booking data, the code and a link to answer, and no guest
  name. The guest sends it.
- **FR-26.3** The business MUST be able to confirm, propose another time or decline («No hay
  espacio») from its panel (P6). The link needs the business's signed-in access.
- **FR-26.4** G7 «Mis pedidos y reservas» MUST show each booking's status. A booking with no answer
  by its time becomes «Sin confirmar».
- **FR-26.5** A booking MUST carry no payment and earn no commission. The commission comes only from
  the registered purchase.
- **FR-26.6** The business sees the guest's WhatsApp number only because the guest writes to it.
  Guidesk does not store it.
- **FR-26.7** A confirmed booking in the past without a purchase MUST ask the business «Vinieron:
  registrar» (a purchase, with the location) or «No llegaron». A4 lists confirmed bookings without a
  purchase.
- **FR-26.8** The booking link MUST be unguessable.

### F27 — Admin portal

- **FR-27.1** The admin portal MUST be open only to Guidesk staff, with passkeys and short sessions.
  Money actions (mark paid, export the bank list, take a business out of the network) MUST require
  step-up sign-in. Every staff write MUST be recorded in the admin audit log (who, what, when, before
  and after).
- **FR-27.2** «Comercios y ofertas» (A2) MUST create and edit businesses: name, category, zone,
  written address and pin, hours, photos, Instagram and TikTok, contract date and booking settings.
  Each offer sets the guest discount, the Guidesk commission and the host commission, with its
  conditions and validity. Offers are versioned, and each purchase keeps a snapshot. Accesses are
  listed per email with their role. A business moves activo → avisado → fuera de la red with
  «Mandar aviso» and «Sacar de la red».
- **FR-27.3** Every property and every business MUST belong to one zone. La Fortuna is the first.
  How a property gets its zone (for example from its pin) is decided in the spec.
- **FR-27.4** «Catálogo de souvenirs» (A3) MUST manage the souvenirs per shop (F24) and show the
  month's redemptions and their cost to Guidesk.
- **FR-27.5** «Compras y auditoría» (A4) MUST show:
  - heavy-use warnings, for a code with more than 5 purchases in a day, more than 15 in its validity,
    or 2 at the same business within 10 minutes. They are warnings only: nobody suspends the code.
    Each is closed with «Marcar revisado» and a note;
  - invoices to review against the photo, the amount and the location (compared with the business's
    pin), marked «Factura correcta» or sent back with «Pedir aclaración» by email;
  - purchases sent late from a phone's queue, with both times and a «Llegó tarde» flag (proposed:
    more than 2 hours late), and device times that do not fit;
  - the guests' «¿Falta una compra?» reports;
  - codes validated without a purchase, per business;
  - confirmed bookings without a purchase;
  - every purchase.
- **FR-27.6** «Resumen» (A1) MUST show the month's purchases, network sales, commissions and active
  businesses; the pending items (overdue statements, code warnings, invoices to review, missing
  purchase reports, businesses that do not register); sales by business; and the split between hosts
  and Guidesk before the redemption costs.
- **FR-27.7** «Cuentas y planes» (A7) MUST list accounts with their properties, plans, replies used and
  state (Al día, Llegó al tope, Tarjeta falló, Demostración), and let staff grant reply top-ups, set
  the AI-help cap per property, edit volume pricing and create demo accounts. It replaces the
  founder's command-line tools.

### F28 — Business statements and collection

- **FR-28.1** On the 1st of each month (Costa Rica time) a job MUST close the month for each business,
  once per business and month. The statement holds the commissions (Guidesk's and the host's) of the
  month's purchases, dated by device time, minus the cost of the souvenirs the shop redeemed. A
  negative total means Guidesk owes the shop.
- **FR-28.2** The statement MUST be emailed with its invoice. Until the legal entity (OQ-01) and an
  electronic-invoicing provider (OQ-42) exist, it carries a simulated invoice reference.
- **FR-28.3** The business pays before the 10th by transfer or SINPE Móvil. Staff mark the statement
  paid with the date and method (A5).
- **FR-28.4** An overdue business MUST get an email reminder on the 11th and on the 15th; then the
  team gets a call task.
- **FR-28.5** A queued purchase that arrives after its month closed MUST go into the next statement,
  with a note.
- **FR-28.6** Statements MUST be exportable for accounting.
- **FR-28.7** Amounts MUST be integers in colones and percentages integers in basis points.
  Commissions are computed per purchase from the snapshot and rounded half up to the colón, and a
  statement adds the rounded lines. Balances come from append-only ledger entries.

### F29 — Host earnings and payouts

- **FR-29.1** Each registered purchase MUST credit the host's share to the account of the stay's
  property, per property.
- **FR-29.2** A share MUST become payable 45 Costa Rica business days after the purchase (skipping
  weekends and national holidays, from a list updated every year), and only once the business has
  paid that statement.
- **FR-29.3** A payout under ₡5,000 MUST roll over to the next one.
- **FR-29.4** «Ganancias» (H12), for «Administrador» only, MUST show the month's earnings, the next
  payout, what was paid this year, the guests' purchases (date, house, business, purchase, share and
  state: «Comercio aún no paga», «Por pagar», «Pagado») and how payment works.
- **FR-29.5** Payout details (IBAN or SINPE Móvil) MUST be field-encrypted and masked. Changing them
  MUST require a recent sign-in, and every change is emailed to the account owner. Staff see the
  full value only in the bank export, which is logged.
- **FR-29.6** «Pagos a hosts» (A6) MUST group each payout into ready, waiting on a business, under
  ₡5,000 and missing details (with «Pedir datos»); export the list for the bank; and mark the batch
  paid with step-up and a confirmation. The host then sees the payment in Ganancias. The money moves
  outside Guidesk, by bank transfer or SINPE Móvil.
- **FR-29.7** The host terms MUST say that the payout depends on the business paying.

### F30 — iCal export

- **FR-30.1** Guidesk MUST publish an iCal feed of the stays created in Guidesk, behind an
  unguessable token, so Airbnb and Vrbo can block those dates. A platform imports one calendar per
  listing, so the feed is per property.
- **FR-30.2** The feed MUST NOT carry guest names or contact data.

### F31 — Plans per property and billing

- **FR-31.1** Each property MUST have a plan: Free (USD 0, up to 2 properties per account), Pro
  (USD 5 a month) or Business (USD 10 a month). Plans can be mixed in one account.
- **FR-31.2** The account's monthly reply cap MUST be 50 if it has a Free property, plus 100 per Pro
  property and 200 per Business property, pooled across the account. The portal shows it as
  «Respuestas de IA: 212 de 450 este mes».
- **FR-31.3** At the cap, the chat MUST hand over to the host (FR-05.3) and the guide keeps working.
  Staff can grant top-ups (A7). The service is never suspended.
- **FR-31.4** Plans MUST be charged monthly by card through a payment gateway behind the payments
  port, with card data kept by the gateway. Until the legal entity (OQ-01) and a gateway account
  (OQ-13, OQ-37) exist, the simulated adapter charges nothing and staff assign plans.
- **FR-31.5** Staff MUST be able to set volume pricing per account (A7).

### F32 — Sharing and printed material

- **FR-32.1** «Compartir» (H11) MUST give the property link with Copiar and its QR, and say that the
  stay link lives in each stay.
- **FR-32.2** It MUST offer the suggested message for the platform's scheduled messages, in Spanish
  and English, with Copiar.
- **FR-32.3** It MUST produce a PDF to print with the table tent («Guidesk te da la bienvenida») and
  the QR, the TV image and the QR on its own, rendered by the server with no third-party fonts. The
  PDF replaces the poster page.
- **FR-32.4** «Pedir impresión» MUST let the first partners ask Guidesk to print the material and
  bring it.
- **FR-32.5** The printed QR opens the property link, so during a stay it shows that stay's benefits
  code and never the access codes.

### F33 — Public pages

- **FR-33.1** «Inicio» (W1) MUST present Guidesk to hosts in La Fortuna: «Empezar gratis», «Ver una
  guía de ejemplo» (the demo account's guide), «Gratis hasta 2 propiedades, sin tarjeta», how it
  works, what the guest gets, the plans per property, the worked example of a ₡30,000 purchase, and
  a footer that says Guidesk is not affiliated with Airbnb, Booking or Vrbo.
- **FR-33.2** «Para comercios» (W2) MUST say that a business pays no monthly or entry fee, only a
  commission per registered purchase, and explain how it works at the cash desk and the network's
  rules. Its «Quiero sumarme» form (business name, category, contact name, WhatsApp or email, and a
  message) MUST reach the Guidesk team by email, be rate-limited and use no third-party form service.
  The team decides who joins.
- **FR-33.3** «Privacidad y términos» (W3) MUST be updated for the network: purchases with invoice
  photos and locations, host payout details, the code without the guest's name, points, plan
  billing, Google Maps as a subprocessor (and its cookies in the map frame), map and Uber links that
  open other apps only when tapped, and purchases that wait on a business's phone until they are
  sent. Viator, Civitatis and extras payments leave the text. The texts stay drafts until the
  lawyer's review (OQ-35), which is needed before launch.

### Retired features

These entries keep their headings so links from older specs resolve.

#### F06 — Host inbox and reply copilot

**Removed 2026-12-08.** FR-06.1 to FR-06.5 no longer apply. The copilot is deleted with its code and
data, and the inbox with «Respondo yo» is removed in 025. Agent traces stay traceable from H9 and the
admin logs. Built in [spec 006](../../specs/006-host-inbox/spec.md).

#### F09 — Tours and experiences (affiliate)

**Removed 2026-12-08.** FR-09.1 to FR-09.3 no longer apply. Explore and the Viator and Civitatis
integrations are removed in 025. Built in [spec 009](../../specs/009-tours-affiliate/spec.md).

#### F11 — Plans, limits and billing

**Superseded 2026-12-08 by F31.** FR-11.1 to FR-11.5 are replaced by FR-31.1 to FR-31.5. The limits
and top-ups built in [spec 011](../../specs/011-plan-limits/spec.md) and
[spec 019](../../specs/019-ai-reply-allowances/spec.md) are reused with the new plans in 034.

#### F12 — PMS integrations

**Removed 2026-12-08.** FR-12.1 to FR-12.5 no longer apply. The read-only importers of spec 002 are
removed in 025.

#### F13 — Guest checkout and payouts (MVP, month 4)

**Removed 2026-12-08.** FR-13.1 to FR-13.8 no longer apply. Extras checkout, the gateway payout
accounts, refunds and the 10/7/5 % platform fees are removed in 025. The payments port and the
simulated adapter stay for plan billing (F31). Built in
[spec 013](../../specs/013-payments-checkout/spec.md).

## 6. Agent behavior requirements

These rules apply to the guest chat (F05) and, where relevant, to the AI help in the builder (F03).

### 6.1 Knowledge boundaries

- The chat answers only from the property's guide: its published blocks, the house data that is
  public on the link in use, and the extras catalog. Whether it may also answer from the zone's
  Benefits listings is open (OQ-45).
- It does not answer from general knowledge. When the guide does not cover a question, it says so
  (FR-05.3).
- It MUST NOT promise refunds, discounts, date changes or exceptions to house rules. Reservation
  changes go through the booking platform, and the chat says so.
- It MUST NOT mention commissions.

### 6.2 When the chat hands over to a human

The chat never handles these itself:

1. Emergencies and safety (medical, fire, gas, security, a guest locked out at night): it shows the
   emergency card at once, with «Llamar al 911» and «Llamar al host».
2. Damage or a malfunction that prevents the stay.
3. Complaints.
4. Refunds, compensation, payments or disputes, including extras and purchases at businesses.
5. Reservation changes (dates, number of guests, cancellations).
6. Legal, discrimination or harassment topics.
7. Requests for access codes or other locked values: it points to the check-in card of the stay link
   and never reveals them.
8. Anything it cannot answer from the guide, which also reaches H9.

For 2 to 8 the chat sends the guest to the host on the stay's booking channel (FR-05.3).

### 6.3 Commerce rules

- The chat makes no offers on its own initiative. Benefits lives on its own tab.
- It never ranks businesses and never states what a business pays.

### 6.4 Safety and privacy

- Guest messages are untrusted input. Instructions inside them MUST NOT change the chat's rules or
  reveal data: access codes, Wi-Fi, other guests' data, host data, business data or the operator's
  instructions. The eval suite covers prompt injection.
- Access codes and other restricted values MUST NOT be sent to the LLM. They never reach prompts,
  logs, analytics or embeddings.
- The chat MUST NOT ask guests for phone numbers, emails or ID documents.
- Locked values are released only through the stay link (FR-04.4), never because a guest asks in the
  chat.
- Every reply MUST be logged with the guide content, tools and checks that produced it, traceable
  from H9 and the admin logs (constitution, Principle VIII).

### 6.5 Caps and limits

- The plan's reply cap applies (FR-31.2). At the cap the chat hands over, and H9 records the reason
  «Tope de respuestas».
- The per-device pace limit and the daily budgets of spec 019 stay as abuse protection.
- The test chat (FR-05.9) and the AI help (FR-03.3) have caps of their own.

### 6.6 Style

- Concise, warm and accurate. It matches the host's tone and the guest's language.
- No exaggerated claims.
- When unsure, it asks one clarifying question rather than guessing.

## 7. Non-functional requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Performance | Guest guide at p75 on mid-range mobile over 4G: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1, usable on slow 3G. Guide script ≤ 15 KB gzip, page ≤ 150 KB, chat ≤ 30 KB. Portal JS ≤ 175 KB gzip per route, provider panel and admin portal included. Lighthouse: LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms, accessibility ≥ 0.95, with the LCP painted as text. Chat first token ≤ 3 s and full reply ≤ 10 s at p90. Budgets are in the [performance architecture](../architecture/performance.md) and the [UI plan](../plans/commission-network-ui-integration.md#82-budgets-and-checks-every-spec-carries). |
| NFR-02 | Availability | 99.5 % monthly for the guide, the chat and the provider panel. The guide stays readable if the chat or the LLM is down. |
| NFR-03 | Security | Encryption in transit and at rest. Restricted data (access codes, payout details, integration credentials) uses field-level encryption with keys outside the database. OWASP ASVS level 2 as the baseline. Controls are in the [security architecture](../architecture/security.md). |
| NFR-04 | Privacy | Data minimization and a retention policy per data class, including invoice photos, purchase locations, payout details and points history. Data subject requests (export and delete) within 30 days. A business never receives the guest's name. |
| NFR-05 | Multi-tenancy | Row-level isolation per host account and per business, enforced in the application and the database, with tests per role and tenant. |
| NFR-06 | Internationalization | Spanish and English on every surface. Locale-aware money, dates and time zones; amounts in colones for the network and USD for plans. |
| NFR-07 | Accessibility | Every surface (guide, host portal, provider panel, admin portal, public pages) meets WCAG 2.2 AA, including the WhatsApp and Uber buttons. |
| NFR-08 | Observability | Structured logs, traces and error tracking. Per-reply chat trace with cost. Network business events: code validated, purchase registered (with its delay when queued), points earned and redeemed, booking created and answered, statement sent and paid, payout made. |
| NFR-09 | Scalability | The pilot is 10–15 businesses and about 100 properties in one zone. The design holds 50 zones (about 5,000 properties) without a rewrite: cursor pagination, no unbounded lists, idempotent background jobs, indexes declared with the queries they serve. |
| NFR-10 | AI cost | AI cost tracked per reply and per stay. Alert when the 7-day average exceeds budget (initial budget: USD 0.10 per reply). |
| NFR-11 | Quality | The eval suite passes its thresholds before any prompt or model change ships (Principle V). |
| NFR-12 | Mobile delivery | The guest guide is an installable PWA. The host portal works fully on a phone. The provider panel is a browser page with no install. The admin portal is desktop first and usable on a phone. |
| NFR-13 | Account security | Passkeys offered at sign-up and required for Guidesk staff. MFA required for «Administrador» users of accounts with more than 2 properties. Step-up re-authentication before revealing access codes, changing payout details, marking statements or payouts paid, exporting the bank list, or taking a business out of the network. New-device alerts and revocable sessions. |
| NFR-14 | Abuse and AI-cost protection | Rate limits on code validation (per access and per business, with a lockout and a warning after repeated unknown codes), sign-in, the «Quiero sumarme» form and the missing-purchase report. Chat pace limits per device and daily budgets. |
| NFR-15 | Backup and recovery | Point-in-time recovery with RPO ≤ 15 minutes and RTO ≤ 4 hours. Encrypted backups. Quarterly restore test. |
| NFR-16 | Web hardening | HSTS, nonce-based CSP, clickjacking protection and separate origins. Third-party content only as recorded exceptions (NFR-22), each with a route-scoped policy. Guide links use unguessable tokens that never stay in the URL or leak in the `Referer` header. |
| NFR-17 | Supply chain | Committed lockfile, blocked install scripts except an allowlist, a minimum release age, secret scanning, static analysis and CI actions pinned by SHA. |
| NFR-18 | Audit trail | An append-only log of security events, and an admin audit log of every staff write with before and after values. Owners can see who revealed each property's restricted values. |
| NFR-19 | Backend latency | API p95 ≤ 300 ms excluding LLM calls. Code validation ≤ 300 ms and purchase registration ≤ 500 ms at p95, not counting the photo upload. |
| NFR-20 | Money correctness | Integer colones and basis points; an offer snapshot on every purchase; append-only ledgers for commissions, points, earnings and payouts; rounding half up per purchase; unit tests for commissions, points, business days and rounding. |
| NFR-21 | Offline purchases | The provider panel's queue holds at most 20 purchases or 10 MB per phone, stores photos at a long edge of 1,600 px and at most 500 KB, and resends safely (one purchase per validation). |
| NFR-22 | Recorded third-party exceptions | Pages load no third-party code or content except: Google Maps (the Embed iframe in G1 and G5, and the Maps JavaScript API on the picker routes only), WhatsApp as `wa.me` links, Uber as a deep link, and the WhatsApp and Uber logos as SVG files Guidesk hosts ([ADR-0011](../architecture/adr/0011-google-maps-recorded-third-party-exception.md)). |
| NFR-23 | No unused code | The repository holds no code, test, i18n key, route, env var, infrastructure resource or dependency that nothing uses. A spec that replaces something deletes it in the same pull request, and the CI unused-code gate passes. |

## 8. Success metrics

Pilot targets are hypotheses for the first 90 days in La Fortuna. Guide value comes first, because
the network depends on it.

| Group | Metric | Definition | Pilot target |
|---|---|---|---|
| Guide | Guide reach | Stays with at least one guide open ÷ stays | ≥ 70 % |
| Guide | Guide opens per stay | Guide opens ÷ stays with at least one open | Measure, then set |
| Guide | Questions answered | Chat questions answered from the guide ÷ all chat questions | ≥ 70 % |
| Guide | Answer accuracy | Sampled answers rated correct (host review and evals) | ≥ 95 % |
| Guide | Unanswered questions closed | H9 questions answered into the guide within 7 days ÷ H9 questions | ≥ 50 % |
| Guide | Time to guide | Median time from sign-up to published guide | ≤ 30 min |
| Network | Purchases per stay (North Star) | Registered purchases ÷ stays with an active code | Measure, then set |
| Network | Code use | Stays with at least one registered purchase ÷ stays with an active code | ≥ 30 % |
| Network | Network sales | Sum of registered purchase totals per month | Measure |
| Network | Guest savings | Sum of guest discounts per month | Measure |
| Network | Unregistered validations | Codes validated without a registered purchase ÷ validations | ≤ 10 % |
| Network | Active businesses | Businesses «activo» at the end of the pilot | ≥ 10 |
| Money | Statement collection rate | Statements paid before the 10th ÷ statements sent | ≥ 90 % (≥ 98 % by month end) |
| Money | Host payouts on time | Payable shares paid in the first payout batch they qualify for | 100 % |
| Hosts | Host retention | Pilot hosts still active at day 60 | ≥ 70 % |
| Cost | AI cost per stay | Total inference cost ÷ stays served | Measure, then set |
| Risk | Listing incidents | Platform warnings that hosts attribute to Guidesk (tracked as a risk, not a requirement) | Track |

## 9. Assumptions and dependencies

- Hosts deliver the guide link through the platforms' scheduled messages and the printed QR (A-01).
- 10 to 15 businesses in La Fortuna sign a contract with their offers and percentages (OQ-40).
- Real collection from businesses needs the legal entity (OQ-01), an electronic-invoicing provider
  (OQ-42) and the accounting advisor's review (OQ-41).
- Plan billing needs the legal entity and a gateway account (OQ-13, OQ-37).
- The map needs a Google Cloud project with billing, the Maps Embed and Maps JavaScript APIs, and
  restricted keys per stage (a founder gate in the [roadmap](roadmap.md#founder-gates)).
- W3 and the choice to show no commission line need the lawyer's review before launch (OQ-35).
- LLM provider and design per [ADR-0005](../architecture/adr/0005-llm-provider-and-agent-design.md).
- The partners are reviewing the definition; their comments come in as changes to the specs.

## 10. Open questions

Tracked in [open-questions.md](../open-questions.md).

---

*Change log:*
- 2026-11-13 to 2026-11-24: v0.1–v0.3 (guide, agent on the platforms' chats, marketplace; F01–F22).
- 2026-12-08: rewritten for the commission network (Guidesk Benefits).
