# Business Model

> **Status:** Draft v1.0 (commission network; hypotheses to validate in the La Fortuna pilot) ·
> **Owner:** Founder · **Last updated:** 2026-12-08 ·
> **Related:** [Vision](vision.md) · [PRD](prd.md) · [Roadmap](roadmap.md) · [Competitive landscape](../research/competitive-landscape.md) · [Platform policies](../research/platform-policies.md) · [Open questions](../open-questions.md)

Guidesk makes money in two ways, in this order:

1. **Commissions from network businesses.** Every purchase a business registers with a guest's
   benefits code generates a commission. The business pays it monthly. Part of it goes to the host.
2. **Plans per property.** Hosts pay per property for more AI replies: Free (USD 0), Pro (USD 5) or
   Business (USD 10).

The guide is the hook. It is free for up to 2 properties, so hosts adopt it and share it with every
guest. The decisions behind this page were made by the partners on 2026-12-07 and settled by the
founder on 2026-12-08. Every number marked *assumption* is a hypothesis for the pilot to replace.

## 1. Lean Canvas

| Block | Content |
|---|---|
| **Problem** | 1) Hosts answer the same questions every stay and earn nothing from the local places they recommend. 2) Guests do not know which local businesses are good and pay full price. 3) Local businesses near the rentals depend on word of mouth and have no simple way to reach rental guests. |
| **Customer segments** | Network businesses pay (restaurants, souvenir shops, tours). Hosts and property managers adopt and distribute the guide. Guests use it. Early adopters: hosts in La Fortuna with international guests, and the businesses those guests already visit. |
| **Unique value proposition** | A house guide that costs the host little or nothing, with one code per stay that gives guests discounts at a curated network of local businesses and pays the host a share of what they spend. |
| **Solution** | The guest guide and its chat; the benefits code and points; the provider panel on the business's phone; monthly statements and host payouts; the admin portal that runs the network. |
| **Channels** | In-person recruitment of businesses and hosts in La Fortuna; the printed table tent, TV image and QR in each house; the suggested message hosts paste into the platform's scheduled messages; the public pages (W1 for hosts, W2 for businesses); host referrals. |
| **Revenue streams** | Commissions on registered purchases (primary). Plans per property (secondary). Reply top-ups (price open, OQ-12). |
| **Cost structure** | The host share of each commission (passed through). Souvenirs redeemed with points (paid to the shops). AI inference. Cloud hosting. Google Maps beyond its free use. Printing for the first partners. Payment gateway fees on plans. Electronic invoicing. Legal and accounting. The team's time for recruiting, audits, collections and payouts. |
| **Key metrics** | Guide opens per stay; questions answered from the guide; registered purchases per stay; network sales; guest savings; statement collection rate; validations without a registered purchase; active businesses; AI cost per stay. |
| **Unfair advantage** | (To be earned.) A curated local network under contract in each zone; hosts aligned by a money share; data on what guests buy; a bilingual product built for Costa Rica. |

## 2. Revenue streams

| Stream | Who pays | How it works | Status |
|---|---|---|---|
| **Commissions on registered purchases** | Network businesses | Each offer sets a Guidesk commission and a host commission, on the purchase total before the discount. Each business gets a monthly statement and pays it before the 10th. Guidesk passes the host share on. | Primary. Starts with the pilot. Real electronic invoices wait for the legal entity (OQ-01) and the accounting advisor's review (OQ-41). |
| **Plans per property** | Hosts | Free, Pro or Business per property, mixed in one account, charged monthly by card through a payment gateway. | Secondary. Card billing waits for OQ-01 and a gateway account (OQ-13, OQ-37). Until then Guidesk admins assign plans and nothing is charged. |
| **Reply top-ups** | Hosts | Packs of AI replies for an account that reached its monthly cap. | Granted by Guidesk admins in the admin portal. Price open (OQ-12). |
| **Volume pricing** | Large managers | A price per property negotiated per account. | Set per account in the admin portal. Levels open (OQ-46). |

**What Guidesk does not charge for:**
- **Extras.** Hosts offer extras (transport, extra cleaning, late checkout). The guest asks by
  WhatsApp or email from the guide and pays the host directly. Guidesk takes no fee.
- **WhatsApp bookings.** A business that takes bookings gets them through a prefilled WhatsApp
  message. The booking itself earns no commission; only the registered purchase does.
- **«Pedir Uber».** A plain link to Uber, with no commission.
- **Joining the network.** Businesses pay no monthly or entry fee.
- **Guests.** Guests never pay Guidesk.

<a name="2-plans-hypothesis"></a>

### 2.1 Plans per property

Founder decision, 2026-12-08:

| Plan | Price per month | Properties | AI replies per month |
|---|---|---|---|
| **Free** | USD 0 | Up to 2 per account | 50 per account |
| **Pro** | USD 5 per property | No limit | 100 per property |
| **Business** | USD 10 per property | No limit | 200 per property |

- **Per property and mixed.** The host chooses a plan for each property. One account can hold Free,
  Pro and Business properties at once. Example: 2 Pro, 1 Business and 1 Free cost USD 20 a month
  and give 450 replies (100 + 100 + 200 + 50).
- **Every plan has the guide, the chat and Benefits.** Plans differ only in properties and AI
  replies. The host share of commissions is the same on every plan.
- **AI help for building the guide** (the interview, drafts and reading the listing) is in every
  plan, with its own cap per property set by Guidesk (proposed: 30 a month, OQ-44). It does not
  count against chat replies.
- **Large managers** negotiate volume pricing, and get in-person help to load their houses.
- **Billing.** A monthly card charge through a payment gateway, likely Tilopay. The payments module
  built in spec 013 is reused for plans; its extras checkout is removed.

**Benchmarks** (from the [competitive landscape](../research/competitive-landscape.md)): Touch Stay
from about USD 8.25 per property per month; HostBuddy AI about USD 7–12 (third-party figures); Enso
Connect USD 16–28 per unit with a 5-unit minimum. Guidesk's Pro sits below all of them on purpose,
because the plan is not where Guidesk expects to make most of its money.

### 2.2 AI replies: caps, top-ups and the cap

- **Pooled.** The replies of all the account's properties add up into one monthly cap.
- **At the cap,** the chat stops answering and sends the guest to the host on the booking platform.
  The question reaches the host's «Preguntas sin respuesta» page with the reason «Tope de
  respuestas». The guide itself keeps working.
- **Top-ups** add replies for the month. Guidesk admins grant them (+50, +100 or another amount).
  Their price is open (OQ-12).
- **Test questions** asked from the host's preview do not count against the cap. They have a small
  cap of their own.
- **Abuse protection.** The per-device pace limit and the daily budgets built in
  [spec 019](../../specs/019-ai-reply-allowances/spec.md) stay.
- **Replies, not tokens.** Hosts count replies. Guidesk prices them from the measured cost per reply,
  which is recorded for every model call.

## 3. Commission model (hypothesis)

### 3.1 How an offer is set

- Guidesk admins create every business and its offers in the admin portal (A2). Hosts never add
  businesses.
- Each offer has three percentages, set per business and per offer when the business joins:
  - the **guest discount**, applied by the business in its own system;
  - the **Guidesk commission**, which Guidesk keeps;
  - the **host commission**, which Guidesk passes on to the host of the stay.
- The business pays Guidesk the Guidesk commission plus the host commission. Both are computed on
  the purchase **total before the discount**, as are the points.
- There is no fixed split. Offers are versioned: a change creates a new version, and each purchase
  keeps a snapshot of the percentages it used, so a later edit never changes the past.
- The guest sees the discount, not the commissions. Benefits shows no commission line to guests
  (founder decision, 2026-12-08). The legal check of that choice is part of the lawyer's review
  (OQ-35).

### 3.2 Worked example

A purchase of ₡30,000 (total before the discount) on an offer of 5 % to the guest, 3 % to Guidesk
and 2 % to the host. The percentages are an example; each offer has its own.

| Who | Amount |
|---|---|
| The guest pays | ₡28,500 (saves ₡1,500) |
| The business owes Guidesk | ₡1,500 (3 % + 2 %) |
| The host receives | ₡600 |
| The guest earns | 30 points |
| Guidesk keeps | ₡900, minus the cost of the souvenirs redeemed with points |

In this example the business gives up 10 % of the sale: 5 % as the guest's discount and 5 % as
commission. For comparison, the tour affiliate programs researched earlier pay about 8–10 % of the
order to the referrer (see the [monetization partners](../research/monetization-partners.md)
research).

### 3.3 Points and souvenirs

- The guest earns **1 point per ₡1,000** of registered purchases, rounded down per purchase.
- Points are representative. They have **no colón value** and are never exchanged for money.
- They are redeemed for souvenirs at network souvenir shops, by validating the code, while the code
  is valid (usually at the end of the stay).
- Each souvenir has a price in points and a cost in colones, both agreed by Guidesk with the shop
  (A3).
- **Guidesk pays the shop the agreed cost of each redeemed souvenir out of its own commission.** It
  is netted on the shop's monthly statement. If a shop's redemptions exceed the commission it owes,
  its total is negative and Guidesk pays the shop.
- The points cost has to be planned when each commission is negotiated. §4 shows why.

### 3.4 How the money moves

1. **Each purchase** creates a commission line on the business's statement and an earning for the
   host of the stay.
2. **On the 1st of each month** (Costa Rica time) Guidesk closes the month and sends each business
   its statement with the invoice. A souvenir shop's statement nets the redemptions.
3. **Before the 10th** the business pays by bank transfer or SINPE Móvil.
4. **On the 11th and the 15th** an overdue business gets an email reminder. After that, the Guidesk
   team calls.
5. **45 Costa Rica business days after each purchase,** the host's share becomes payable, but only
   once the business has paid that statement. Business days skip weekends and national holidays.
6. **Guidesk pays hosts** by transfer or SINPE Móvil to the IBAN or SINPE Móvil number the host
   stored (encrypted) in the portal. A payout under ₡5,000 rolls over to the next payout.

Example timeline: a purchase on Friday 4 December 2026 appears on the statement sent on 1 January
2027, due by 10 January. Counting weekends and the 25 December and 1 January holidays, the host's
share becomes payable around 9 February 2027, and is paid in the next payout batch (cadence open,
OQ-48).

The host's payout depends on the business paying. That disclaimer goes in the contract with each
business and in the host terms. Real collection needs the legal entity (OQ-01), an electronic
invoicing provider (OQ-42) and the accounting advisor's review of invoices and taxes (OQ-41).

## 4. Unit economics (illustrative)

One active property in one month. The scenario exposes the sensitivities; it is not a forecast.

| Assumption | Value | Basis |
|---|---|---|
| Exchange rate | ₡500 per USD | Assumption, a round number for illustration |
| Stays per month | 4 | Assumption |
| Stays where the guest uses the code at least once | 50 % | Assumption, to measure in the pilot |
| Registered purchases per stay that uses the code | 2 | Assumption |
| Average purchase, total before the discount | ₡20,000 | Assumption |
| Offer split | 5 % guest, 3 % Guidesk, 2 % host | The definition's example; real offers vary |
| Points redeemed | 50 % of the points earned | Assumption |
| Cost Guidesk pays per point redeemed | ₡20 | Assumption; agreed per souvenir with each shop (OQ-43) |
| AI replies per stay | 15 | Assumption, to measure in the pilot |
| AI cost per reply | USD 0.03–0.11 | Estimate for `claude-opus-5-5` at low effort with a ~20k-token cached guide context. Low end with a cache hit, high end without. See [ADR-0005](../architecture/adr/0005-llm-provider-and-agent-design.md). |

**Network result per property per month:**

| Line | Amount |
|---|---|
| Registered purchases | 4 (4 stays × 50 % × 2) |
| Network sales | ₡80,000 (≈ USD 160) |
| Guests save | ₡4,000 |
| Businesses pay in commission | ₡4,000 |
| Host share | ₡1,600 (≈ USD 3.20) |
| Guidesk commission | ₡2,400 (≈ USD 4.80) |
| Points cost (80 points, 40 redeemed at ₡20) | ₡800 (≈ USD 1.60) |
| **Guidesk net commission** | **₡1,600 (≈ USD 3.20)** |

**With the plan and the AI cost:**

| Per property per month | Free property | Pro property |
|---|---|---|
| Guidesk net commission | USD 3.20 | USD 3.20 |
| Plan | USD 0 | USD 5.00 |
| AI cost | USD 0.75–2.75 (the 50 replies of a Free account shared by 2 properties) | USD 1.80–6.60 (60 replies) |
| **Contribution before fixed costs** | **USD 0.45–2.45** | **USD 1.60–6.40** |

Not included: gateway fees on plan charges (the card fee the founder reported for Tilopay, 4.2 % plus
USD 0.30 per transaction, would be about USD 0.51 on a USD 5 charge; recurring terms to confirm,
OQ-37), electronic invoices, printing, hosting and the team's time.

**The pilot in La Fortuna** (about 100 properties and 12 businesses, same assumptions): about
₡8,000,000 of network sales a month, ₡400,000 of commissions, ₡160,000 for hosts and ₡160,000 for
Guidesk after the points cost (≈ USD 320). If 30 % of the properties are on Pro (an assumption),
plans add USD 150. The pilot validates the model; it does not pay for itself. At the design limit of
50 zones of that size (5,000 properties), the same assumptions give about USD 16,000 of net
commission and USD 7,500 of plans a month.

**What this shows:**

1. **Purchases per stay and the average ticket drive the business.** Doubling either doubles the
   commission. They are the first numbers the pilot must measure, together with guide opens per
   stay, which comes before both.
2. **The points cost must stay well under Guidesk's share.** At 3 % Guidesk keeps ₡30 per ₡1,000
   of sales. A cost of ₡20 per point with half the points redeemed costs ₡10 per ₡1,000, a third
   of Guidesk's share. At ₡40 per point and 75 % redeemed it costs the whole share. The cost per
   point must also stay well below the full commission a business pays per ₡1,000 (₡50 in the
   example), so a fake purchase never pays for itself in souvenirs. Souvenir prices in points are
   set with this in mind (OQ-43).
3. **The caps bound the AI cost.** A Free account costs at most 50 replies a month. The exposure is
   a Business property that uses all 200 replies without cache hits (about USD 22 against USD 10).
   Prompt caching and effort tuning come first; cheaper models on routine questions need evals and
   the founder's approval (OQ-23).
4. **Small host shares roll over.** At ₡1,600 a month, a one-property host crosses the ₡5,000
   payout threshold about every three months; a manager with 10 properties is paid every month.
   H12 shows what is pending so the host is not surprised.
5. **Two currencies.** Commissions are in colones, while plans and AI costs are in USD.

## 5. Go-to-market: La Fortuna

The pilot is one zone: La Fortuna, with 10 to 15 businesses (restaurants, souvenir shops and tours),
in-person purchases only, and about 100 properties.

| Step | Businesses | Hosts | Guests |
|---|---|---|---|
| **1. Before launch** | The Guidesk team signs 10 to 15 businesses in person, with at least one souvenir shop for points. Each contract sets the offer's percentages, the statement due date (before the 10th), the warning-then-removal rule and the host-payout disclaimer. Admins load each business, its offer, accesses and souvenirs. W2 «Para comercios» collects inbound interest with «Quiero sumarme». | — | — |
| **2. Host onboarding** | Cashiers learn the three steps at the cash desk (validate, apply the discount, register with the invoice photo). | Hosts are recruited personally and through local host and manager networks. Free needs no card. Properties load by hand or from the Excel template; the Guidesk team helps managers with more than 10 houses in person. | — |
| **3. Distribution** | — | Hosts paste the suggested message into the platform's scheduled messages. Guidesk prints the table tent and TV image for the first partners and brings them. | Guests find check-in, Wi-Fi and directions in the guide before they need Benefits. The Benefits tab shows the code from the booking until 30 days after check-out. |
| **4. Monthly cycle** | Statements on the 1st, payment before the 10th, reminders on the 11th and 15th, then a call. | Earnings in Ganancias; payouts 45 business days after each purchase. | Points for souvenirs before the code expires. |
| **5. Measure and decide** | Active businesses, validations without a registered purchase, collection rate. | Guide opens per stay, retention, plan mix. | Purchases per stay, guest savings. |

**Order matters.** Benefits only appears in a zone once it has active businesses (Q12 in the
[UI plan](../plans/commission-network-ui-integration.md#72-gaps-the-pages-doc-leaves-open)). Businesses are signed before hosts are told about Benefits.

**After the pilot.** Other zones of Costa Rica and other countries (Antigua, Guatemala came up in
the partners' meeting) are out of scope for this version. The pilot's numbers decide whether and
where to expand.

## 6. Key business risks

| Risk | Impact | Mitigation |
|---|---|---|
| Businesses do not register purchases | Lost commissions; guests miss points | Codes validated without a purchase show in Compras and A4; guests report «¿Falta una compra?»; confirmed bookings without a purchase are audited; a business is warned once and removed the second time |
| Fabricated purchases or collusion | Points and souvenir costs without real sales | Invoice photo and required location on every purchase; heavy-use warnings (more than 5 purchases a day, more than 15 per validity, or 2 at the same business within 10 minutes); invoice review; a souvenir cost per point well below the commission per ₡1,000 (§4) |
| Businesses pay late or not at all | Cash flow; hosts wait for their share | Host payouts only from paid statements, written into the contracts; reminders on the 11th and 15th, then a call; what follows the call is open (OQ-47) |
| No legal entity or electronic invoicing yet (OQ-01, OQ-42) | No real invoices, so no real collection and no plan billing | Statements carry a simulated invoice reference until then; the invoicing adapter is the only change later; this is on the pilot's critical path |
| Benefits shows no commission line to guests | Possible consumer-law requirement | The founder's decision (2026-12-08); the lawyer's review (OQ-35) is where a legal requirement would show up |
| Risk to the host's listing on the platforms (links in messages, off-platform extras, required apps) | A host's listing gets a warning | Guidesk only reads and exports iCal; the guide stays optional; access never depends on a purchase, registration or app; the policies are recorded as risk in [platform policies](../research/platform-policies.md), not as requirements |
| Guests do not open the guide | No purchases, no commissions | The guide's first screen solves check-in, Wi-Fi and directions; printed QR and TV image in every house; guide opens per stay is the first metric |
| Points cost exceeds Guidesk's share | Negative margin per purchase | Price souvenirs in points with §4 in mind; watch redemption costs in A3 every month |
| AI cost exceeds plan revenue | Cash burn | Per-plan caps, pooled per account; caching and effort tuning; the pace limit and daily budgets |
| A small team runs audits, collections and payouts | Errors and slow payments | The admin portal replaces the founder's command-line tools; exports for accounting and the bank; reminders by job |
| Seasonality in La Fortuna | Pilot numbers depend on the season | Read pilot metrics per stay, not per month; note the season in the pilot report |
| Google Maps cost grows | An unplanned bill | The guide uses the Embed API (no listed charge); the pickers load only when opened (10,000 free loads a month); a budget alert in Google Cloud |
| The partners revise the definition | Rework | Their comments come in as changes to the specs; the order of the build puts removals and the guide first |

---

*Change log:*
- 2026-11-13 to 2026-11-24: freemium subscriptions plus commissions on add-ons and tours (v0.1–v0.2).
- 2026-12-08: rewritten for the commission network (Guidesk Benefits).
- 2026-12-27: the benefits code is valid from the booking to 30 days after check-out (founder).
