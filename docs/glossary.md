# Glossary

> **Status:** Living document · **Last updated:** 2026-12-08

Spanish screen labels are quoted in «guillemets» as the product shows them.

| Term | Definition |
|---|---|
| **Access code** | The code of a keybox (caja de llaves) or a gate (código de portón). An encrypted locked field, shown only through the stay link. Formerly "door code". |
| **Access method** | How the guest gets in, set per house: caja de llaves, código de portón, llaves en persona or presentarse en recepción. A house with a gate and a keybox has both. The property link shows the method without the code. |
| **ADR** | Architecture Decision Record. A short document capturing one significant decision with its context and consequences. See `docs/architecture/adr/`. |
| **Admin audit log** | The append-only record of every write by Guidesk staff: who, what, when, and the values before and after. |
| **Admin portal** | The Guidesk team's portal (A1–A7): businesses and offers, souvenirs, purchases and audits, collections, host payouts, accounts and plans. It replaces the founder's command-line tools. |
| **«Administrador»** | The host-side role with full access to the account: properties, guides, stays, extras, earnings, payout details and plans. Today's `owner` and `admin` roles both map to it. |
| **Agent run** | One execution of the chat pipeline for one guest message: context, generation, checks and trace. |
| **AI help** | The AI tools for building a guide: the interview, drafts and «Leer el anuncio». In every plan, with its own monthly cap per property (proposed: 30); it does not count against chat replies. |
| **Basis points** | Hundredths of a percent, used to store percentages as integers (5 % = 500 basis points). |
| **Benefits code** | One code per stay, the same at every network business, shown as a short code with a zone prefix (for example «LF-7K3Q») and a QR. Valid from its creation (the booking) to the end of the day 30 days after check-out, in the property's time zone, with no host action (since 2026-12-27; before, the stay's dates and an optional host extension). Unlimited uses while valid. It never opens access codes. |
| **Benefits window** | The second window of a stay session (ADR-0017): from the session's start, before arrival too, to the end of the day 30 days after check-out. Benefits (the discounts, the code, points, missing-purchase reports and bookings) work in it; once the stay window has closed, the stay link opens nothing else of the guide. |
| **Block** | A unit of the guide: a name, a background photo, text, and optional videos, steps, photos and documents. The fixed «Bienvenida y check-in» block holds the check-in steps. |
| **Business** | A local business in the network («comercio»): a restaurant, souvenir shop or tour operator added by Guidesk admins. Also called a provider. |
| **Business days (Costa Rica)** | Weekdays that are not Costa Rica national holidays. Host shares become payable 45 business days after the purchase. |
| **Business status** | «activo», «avisado» or «fuera de la red». A business that does not register its purchases is warned once («Mandar aviso») and removed the second time («Sacar de la red»). |
| **«Caja»** | The cashier role in the provider panel. The same pages as «Dueño», with only the current month's statement. |
| **Channel handoff** | What the chat shows when it cannot answer: a message and a button that sends the guest to the host on the stay's booking channel («Abrir Airbnb»), or «Escríbele a tu host» for stays created in Guidesk. |
| **Check-in card** | «Instrucciones de check-in» at the top of the guide: times, the access method and its code (stay link only), the check-in note and «Ver los pasos con fotos». |
| **Check-in note** | «Nota de check-in»: one short note from the house data shown on the check-in card. Public on the property link, so it must not contain the access code. |
| **Collection** | Getting each business to pay its monthly statement: due before the 10th, email reminders on the 11th and 15th, then a call. |
| **Commission** | What a business owes Guidesk per registered purchase: the Guidesk commission plus the host commission, both on the purchase total before the discount. |
| **Completeness score** | A percentage in the builder that estimates how complete a guide is, with the missing topics guests ask about most. |
| **Constitution** | The non-negotiable project principles used by Spec Kit (`.specify/memory/constitution.md`). |
| **Core Web Vitals** | Google's user-experience metrics: LCP (loading), INP (responsiveness) and CLS (visual stability). Budgets are in the performance architecture. |
| **Denial of wallet** | An attack that floods a paid service, such as the chat, to run up its costs. Countered by rate limits and budgets. |
| **Design token** | A named design value, such as a color or a spacing step, used by components instead of raw values. |
| **Device time** | The time a phone recorded when a purchase was registered. The server also keeps the arrival time; the statement month follows the device time. |
| **«Dueño»** | The owner role in the provider panel. Sees every month's statement. |
| **Electronic invoice** | The «factura electrónica» required in Costa Rica. Statements carry a simulated invoice reference until the legal entity and an invoicing provider exist. |
| **Eval** | An automated test of chat behavior against golden conversations and grading rubrics. |
| **Extras** | Services a host offers per property (transport, extra cleaning, late checkout). The guest asks by WhatsApp or email from the guide; the host approves or rejects with a reason; payment is arranged between them. Guidesk takes no fee. Formerly "add-ons". |
| **Guest discount** | The percentage of an offer the guest saves, applied by the business in its own system. |
| **Guest points** | 1 point per ₡1,000 of registered purchases, rounded down per purchase. No colón value. Redeemed for souvenirs at network souvenir shops while the code is valid. |
| **Guide** | The Guidesk digital guide for one property, served as a mobile web app (PWA). |
| **Guide chat** | The chat inside the guide. It answers only from the guide, in one mode. |
| **Guidesk Benefits** | The network of local businesses, the benefits code, the guest discounts and the points. The guide's «Benefits» tab. |
| **Guidesk commission** | The part of an offer's commission that Guidesk keeps. Souvenir redemption costs come out of it. |
| **Heavy-use warning** | An audit warning in A4 when a code has more than 5 purchases in a day, more than 15 in its validity, or 2 at the same business within 10 minutes. A warning only: nobody suspends the code. |
| **Host commission (host share)** | The part of an offer's commission that goes to the host of the stay, in money. Payable 45 Costa Rica business days after the purchase, only once the business has paid; under ₡5,000 rolls over. |
| **House data** | «Editar datos de la casa»: times, Wi-Fi, the access method and codes, the check-in note, the written address and the map pin. |
| **IBAN** | International bank account number. One of the two payout methods a host can store (encrypted). |
| **iCal** | A calendar feed format. Guidesk imports stays from the platforms' iCal exports and publishes an iCal export of the stays created in Guidesk. The only integration with the platforms. |
| **Information architecture (IA)** | How screens and content are organized and connected: sitemaps, navigation and labels. |
| **«Invitado»** | The host's staff role: edits guides, loads stays and approves extras. Never sees access codes, earnings or payout details. Formerly `agent`. |
| **Knowledge base** | What the chat may answer from: the property's published guide, public house data and the extras catalog. |
| **Ledger** | An append-only list of money or points entries. Balances are sums of entries, never edited totals. Guidesk keeps ledgers for commissions, points, host earnings and payouts. |
| **Locked field** | «Datos protegidos»: an encrypted value (access codes and any value the host protects) shown only through the stay link inside the stay window. |
| **Member** | A user's membership in an account, with a role. One user can belong to several accounts. |
| **Missing purchase report** | «¿Falta una compra?»: a guest's report that a purchase was not registered (business, date, approximate amount, note). It reaches A4. |
| **Month close** | The job on the 1st of each month (Costa Rica time) that produces each business's statement. |
| **Network** | The businesses in Guidesk Benefits, per zone. Only Guidesk admins add them. |
| **Offer** | What a business gives network guests: a guest discount, a Guidesk commission and a host commission, with conditions. Set per business and per offer by admins and versioned. |
| **Offer snapshot** | The copy of an offer's percentages kept on each purchase, so later edits never change past purchases. |
| **Offline queue** | Purchases a provider registers without signal after an online validation, kept on the phone (IndexedDB, at most 20 purchases or 10 MB) and sent while the panel is open. |
| **OTA** | Online travel agency or rental platform: Airbnb, Booking.com, Vrbo. |
| **Passkey** | A phishing-resistant sign-in credential stored on the user's device. Required for Guidesk staff. |
| **Payout** | A batch payment from Guidesk to a host by transfer or SINPE Móvil, made outside the system and marked paid in A6. |
| **Payout details** | A host's IBAN or SINPE Móvil number. Restricted data: field-encrypted, masked, and changed only after a recent sign-in. |
| **PC-xx** | A note on a platform policy in `docs/research/platform-policies.md`. Since 2026-12-08 these are background on the risk to the host's listing, not product requirements. |
| **Plan per property** | Free (USD 0, up to 2 properties per account, 50 replies a month per account), Pro (USD 5 a property, 100 replies) or Business (USD 10 a property, 200 replies). Plans can be mixed; replies are pooled across the account. |
| **PMS** | Property management system, e.g. Hostaway or Guesty. Guidesk does not integrate with any. |
| **Prompt caching** | A Claude API feature that reuses an unchanged prompt prefix (such as the guide) across requests at a lower cost. |
| **Property link** | The guide link for a property, also behind its printed QR. Since spec 040 (2026-12-21) it shows only the house's name, photo, area and Emergencias, and with the booking's Airbnb code (`?r=`) it opens that stay's session; it shows no benefits code on its own. |
| **Provider panel** | The businesses' page on the phone's browser (P1–P6), with nothing to install. Tabs: Validar, Reservas, Compras, Estado. |
| **Purchase (registered purchase)** | A sale a business records after validating a code: the total before the discount, an invoice photo and the location (required). One per validation; correctable for 30 minutes. |
| **PWA** | Progressive web app. A website that installs like an app and can work offline. |
| **RAG** | Retrieval-augmented generation. Fetching relevant chunks of knowledge into the prompt. Not used yet (full-context caching); see ADR-0005. |
| **Recorded third-party exception** | The only third-party content pages may load: Google Maps (the Embed iframe in the guide, the Maps JavaScript API on the picker routes), WhatsApp as `wa.me` links, Uber as a deep link, and their logos as SVGs Guidesk hosts. |
| **Redemption** | Exchanging a guest's points for souvenirs at a network souvenir shop. Guidesk pays the shop the agreed cost, netted on its statement. |
| **Reply cap** | The account's monthly limit of chat replies, from its plans. At the cap the chat hands over to the host. |
| **RLS** | Row-level security. PostgreSQL policies that restrict rows per tenant (account or business). |
| **RPO / RTO** | Recovery point objective (maximum data loss, in time) and recovery time objective (maximum downtime) after an incident. |
| **SEC-xx** | A security control defined in the security architecture and referenced by specs. |
| **Shared block** | A block shared with other houses of the account («Compartir con otras propiedades»). Editing it in one house changes it in all of them. It cannot hold a locked field. |
| **SINPE Móvil** | Costa Rica's instant mobile payment system, tied to a phone number. Businesses pay statements and Guidesk pays hosts by SINPE Móvil or bank transfer. |
| **Souvenir** | An item in a network souvenir shop's catalog, with a price in points and a cost in colones agreed with Guidesk. |
| **Spec Kit** | GitHub's open-source toolkit for Spec-Driven Development (the `specify` CLI and the `/speckit-*` skills). |
| **SSRF** | Server-side request forgery: tricking a server into fetching an internal or unintended URL. |
| **Statement** | «Estado de cuenta»: a business's monthly total of commissions, minus souvenir redemption costs for shops. Paid before the 10th; a negative total means Guidesk pays the shop. |
| **Stay** | A reservation Guidesk knows: a property, dates and minimal guest data, from an iCal import or created by hand. Each stay has a benefits code. |
| **Stay link** | A guide link for one stay, with an unguessable token. The only link that shows access codes, from the check-in day until 2 hours after check-out. After that it opens Benefits only, until 30 days after check-out (the Benefits window). Never shown to a business. |
| **Stay window** | The period, from the check-in day until 2 hours after check-out, when locked fields are shown through the stay link. The guide, the chat and extras close with it; also called the guide window (ADR-0017). |
| **Step-up authentication** | Asking a signed-in user to authenticate again before a sensitive action, such as changing payout details or marking a payout paid. |
| **STRIDE** | A threat-modeling checklist: spoofing, tampering, repudiation, information disclosure, denial of service, elevation of privilege. |
| **Tenant / Account** | A host or management company («cuenta», also called workspace) that owns properties, members and data. A business is a tenant of its own in the provider panel. |
| **Top-up** | A pack of extra chat replies for the month, granted by Guidesk admins in A7. Price open. |
| **Unanswered questions** | «Preguntas sin respuesta» (H9): what the chat could not answer, with the reason («Sin información» or «Tope de respuestas»). The host answers by adding to a block. |
| **Unused-code gate** | The CI check (knip) that fails when the repository holds code, exports or dependencies that nothing uses. |
| **Validation** | Checking a benefits code at a business, by the phone's camera (which opens the QR link) or the typed code. Shows valid until, the zone and the offer, never the guest's name. Needs a connection. |
| **WhatsApp booking** | A booking request at a network business that takes bookings: the guide opens a prefilled WhatsApp message with the booking data, the code and a link, and no guest name. The business confirms, proposes another time or declines; unanswered by the booking time it becomes «Sin confirmar». No commission from the booking itself. |
| **Wireframe** | A low-fidelity sketch of a screen's structure and content, without visual design. |
| **Written address** | The Costa Rica address format the guest needs for the migration form: provincia, cantón, distrito, otras señas and código postal. Shown in the guide with Copiar. |
| **Zone** | A geographic area of the network, such as La Fortuna. Each property and each business belongs to one zone. Benefits appears only in zones with active businesses. |

## Retired terms

These terms appear in specs 001–024 and earlier documents. They no longer describe the product
(removed 2026-12-08).

| Term | What it meant |
|---|---|
| **Affiliate** | A partner program (Viator, Civitatis) that paid Guidesk for bookings through tracked links (Explore, spec 009). |
| **Attach rate** | The share of stays that clicked, requested or bought a service. Replaced by purchases per stay and code use. |
| **Autonomy level** | A per-topic setting (`draft`, `auto`, `full_auto`) for the agent. The chat now has one mode. |
| **Channel / ChannelPort** | Where a guest conversation happened, and the interface for platform chats. Guidesk no longer answers on the platforms. |
| **Channel manager** | Software that syncs listings, rates and bookings across platforms. Still not something Guidesk is. |
| **Copilot** | The mode in which the agent drafted replies for the host to paste into platform chats (spec 006). Deleted. |
| **Disclosure** | A notice that the host or Guidesk received a commission from a recommended service. The rule was removed; Benefits shows no commission line. |
| **Escalation** | Handing a conversation to the host in the inbox. Replaced by the channel handoff and the unanswered-questions page. |
| **Holding reply** | The message the agent sent when it drafted or escalated. |
| **MoR / Payment facilitator** | Merchant-of-record and sub-merchant models considered for extras checkout (spec 013). |
| **Policy engine** | The deterministic checks on outgoing platform messages. |
| **Sensitive field** | Now called a locked field. |
| **Shared section** | Workspace-level shared content on its own page. Now a per-block choice (shared block). |
| **Take rate** | Revenue from a transaction divided by its gross value, for marketplace services. |
| **Trust ladder** | The path from `draft` to `full_auto` autonomy. |
| **White-label connectivity** | A certified platform connection (such as Channex) for chat access. |

---

*Change log:*
- 2026-11-13: first version.
- 2026-12-08: rewritten for the commission network (Guidesk Benefits).
- 2026-12-27: benefits code valid from creation to 30 days after check-out; Benefits window added;
  property link as changed by spec 040.
