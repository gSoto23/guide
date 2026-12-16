# 0007. Tilopay as the initial payment provider

- **Status:** Accepted, amended 2026-12-08 and 2026-12-15
- **Date:** 2026-11-14
- **Deciders:** Founder
- **Amended:** 2026-12-08. The payments adapter moves from the guest extras checkout to monthly plan
  billing by card (spec 034). Extras payments are removed ([ADR-0015](0015-remove-copilot-explore-and-inbox.md)).
  See [Amendment (2026-12-08)](#amendment-2026-12-08) at the end. 2026-12-15: the founder confirmed
  Tilopay as the card gateway for plan billing (spec 034b).
- **Related:** [PRD](../../product/prd.md) · [Security SEC-21](../security.md#4-controls) · [Monetization partners](../../research/monetization-partners.md) · [Open questions](../../open-questions.md) · [ADR-0012](0012-commission-ledger-and-statements.md)

## Context and problem statement

The MVP includes guest checkout and host payouts for add-ons (F13) in month 4. Stripe does not
onboard Costa Rica companies, so using Stripe means first creating a supported entity, such as a
US company. That put the legal entity (OQ-01) on the MVP's critical path. We need a provider
that can start with Guidesk's Costa Rica setup and the first pilot hosts.

## Decision drivers

- Available to a Costa Rica company now, without creating a foreign entity first.
- Hosted checkout, so card data never touches Guidesk (smallest PCI DSS scope).
- A way to pay hosts their share, ideally without Guidesk holding third-party funds.
- Currencies used by pilot properties (USD and CRC at least).
- Provider swappable later for other markets.

## Considered options

1. **Tilopay** (Costa Rica fintech).
2. **Stripe Connect** through a new US entity.
3. **Regional alternatives** (Mercado Pago, dLocal, Adyen).

## Decision outcome

Chosen option: **Tilopay for the MVP and the first markets, behind `PaymentPort`.** The founder
decided this on 2026-11-14.

What the public documentation shows (verified 2026-11-14):

- **Hosted payment page.** The backend calls `processPayment`, the guest completes payment on a
  Tilopay-hosted page, and the merchant never sees the card number
  ([hosted payment page](https://tilopay.com/en/developers/hosted-payment-page),
  [processPayment](https://tilopay.com/en/developers/api/hosted-payment-page/process-payment)).
- **Payment links** with a `webhook_url` for the payment result
  ([create payment link](https://tilopay.com/en/developers/api/links-de-pago/create-link-payment)).
- **Tokenization** to save a card without charging it
  ([processTokenize](https://tilopay.com/en/developers/api/tokenizacion/process-tokenize)).
- **Split settlement** (`POST /api/v1/orders/liquidation/split`) divides an approved order's
  settlement among several merchants, but only for merchants that use Tilopay as their payment
  facilitator ([split settlement](https://tilopay.com/en/developers/api/procesos-operativos/split)).
- **Server-to-server** integration requires the merchant's own PCI certification
  ([server-to-server](https://tilopay.com/en/developers/server-to-server)). Guidesk will not
  use it.
- **Coverage (press, not official documentation):** founded in Costa Rica in 2019; presence in
  33 markets across Central America and the Caribbean; charges in colones, US dollars, euros, and
  regional currencies; online onboarding for individuals and companies
  ([Delfino, 2025](https://delfino.cr/2025/04/tilopay-se-consolida-como-un-aliado-para-implementar-y-facilitar-los-pagos-digitales-en-centroamerica-y-el-caribe),
  [El Observador](https://observador.cr/empresa-costarricense-ofrece-facilitar-pagos-en-linea-a-pequenos-y-grandes-comercios/)).

### Integration design

- **Checkout:** the hosted payment page or payment links only. No card fields in Guidesk.
- **Host payouts:** split settlement, with each host onboarded as a Tilopay merchant under the
  payment-facilitator model, so Guidesk never holds the host's share. If split settlement is not
  available for Guidesk's setup, payouts need a different design and a legal review before
  launch, because collecting and forwarding third-party funds carries regulatory and tax
  obligations.
- **Order state:** an idempotent state machine driven by Tilopay's redirect response and
  webhook. The redirect alone never confirms an order; it must be verified server-side.
- **Port:** a `TilopayAdapter` implements `PaymentPort`. Other providers join as adapters when
  Guidesk serves markets Tilopay does not cover.

### Consequences

- **Good:**
  - Payments no longer wait for a foreign entity. A Costa Rica company can process them, which
    takes the US entity off the MVP's critical path (OQ-01).
  - Hosted checkout keeps PCI scope minimal.
  - Local payment methods and Costa Rica's banking rails are available if needed.
- **Bad:**
  - Host payouts depend on split settlement and the payment-facilitator model, which are not
    yet confirmed for Guidesk (OQ-37).
  - Coverage for hosts in the United States, Mexico, and South America is unverified. Those
    markets may need a second provider (for example Stripe through a US entity, Mercado Pago,
    or dLocal), which brings back the entity question for them.
  - The webhook signature scheme for card payments is not documented in the pages reviewed.
    The scheme documented for Tilopay's banking API (AES-GCM) may differ.
  - Fees are not published; they come from the commercial agreement (OQ-09, OQ-37).

### Confirmation

Before F13 ships, in a Tilopay sandbox:

1. Hosted checkout works end to end, and orders are confirmed only after server-side
   verification.
2. Split settlement pays a test host merchant correctly.
3. International cards (US and Latin American) are accepted.
4. Refunds, full and partial, work from the API.
5. The webhook signature or encryption scheme is verified and tested.

Revisit this ADR when Guidesk onboards hosts outside Tilopay's coverage, or if split settlement
is not available.

## Pros and cons of the options

| Option | Pros | Cons |
|---|---|---|
| Tilopay | Works with a Costa Rica company now; hosted checkout; split settlement; local methods | Payout model and coverage outside Central America unconfirmed; fees not public |
| Stripe Connect (US entity) | Mature marketplace payouts; broad coverage; strong docs | Needs a US entity first (weeks of setup, tax and banking overhead); on the critical path |
| Mercado Pago, dLocal, Adyen | Strong in Latin America | Different onboarding per country; Adyen targets larger volumes; not needed for the first pilots |

## Amendment (2026-12-08)

The commission network changes what the payments adapter is for. Decided by the founder on
2026-12-08.

- **From guest checkout to plan billing.** `PaymentPort` no longer charges guests for extras. In
  spec 034 it charges hosts for their plans: a monthly card charge for the plans of the account's
  properties (Pro and Business; Free needs no card), with volume pricing set by staff.
- **Extras payments are removed** in spec 025, with the 10/7/5 % platform fees, refunds and host
  payout onboarding ([ADR-0015](0015-remove-copilot-explore-and-inbox.md)). Extras stay as requests
  that the host and guest settle between them.
- **Built in spec 034b (2026-12-15):** `PaymentPort` with a saved card, a charge and an order status,
  the simulated adapter, and a Tilopay adapter written from the public documentation. The Tilopay
  adapter is **unconfirmed** and off by default. It never reports a card as saved, because the
  check of Tilopay's return (`OrderHash`) is not public, so no real card can be saved before item 8
  of the [checklist](../../../specs/034b-card-billing/tilopay-checklist.md). Charges are confirmed by
  reading the order's status (`consult`), not by a webhook.
- **Kept until spec 034:** the port, the factory and the simulated adapter in
  `packages/integrations/src/payments/`. Spec 034 reshapes them for plan billing. Anything the
  remaining code does not use goes in spec 025.
- **Tilopay is the gateway for plan billing** (founder, 2026-12-15: «para el pago y manejo de
  tarjetas se usara tilopay por ahora»; it was «the likely gateway» until then). The features that
  matter now are the hosted payment page or tokenization to save a card without touching card data
  (SAQ A), a monthly charge on the saved token, and charges confirmed only by a verified
  server-side event through an idempotent state machine. Spec 034b designs `PaymentPort` around
  them from Tilopay's public documentation. Split settlement and the payment-facilitator model no
  longer matter.
- **Still waiting on** OQ-01 (the legal entity) and the founder's Tilopay account and sandbox
  (OQ-13, OQ-37). Until then the simulated adapter stays the default, charges nothing, and is
  refused in production; no account, keys or terms are created or accepted on the founder's
  behalf.
- **Host payouts happen outside the system.** Guidesk collects commissions from businesses by
  transfer or SINPE Móvil, and pays hosts their share by bank transfer from an exported list
  (spec 031, [ADR-0012](0012-commission-ledger-and-statements.md)). No gateway moves network
  money.

**Confirmation, replacing items 2 and 4 above** (in a Tilopay sandbox, before the real Tilopay
adapter is turned on; spec 034b can ship on the simulated adapter):

1. A card is saved through the hosted page or tokenization, with no card data in Guidesk.
2. A monthly charge on the saved card works, and a failed charge is reported by a verified event.
3. International cards (US and Latin American) are accepted.
4. The webhook signature or encryption scheme is verified and tested.

Item 1 above (charges confirmed only after server-side verification) still holds.

---

*Change log:*
- 2026-12-08: updated for the commission network.
- 2026-12-15: spec 034b built the port and an unconfirmed Tilopay adapter.
- 2026-12-15: Tilopay confirmed by the founder as the card gateway for plan billing (spec 034b);
  the confirmation steps wait for the founder's Tilopay sandbox.

