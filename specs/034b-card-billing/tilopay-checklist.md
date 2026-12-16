# What the founder needs from Tilopay (034b)

For the founder to take to Tilopay. It comes from Tilopay's public developer documentation, read on
2026-12-15 (links at the end). Guidesk creates no account, requests no keys and accepts no terms;
the founder does all of that. The keys go straight into the secret store, never into a chat, an
email or a document.

## Account and keys

1. [ ] A Tilopay merchant account for Guidesk's legal entity (OQ-01), and its **test mode**. The
   developer page says registering gives a test account whose credentials arrive by email; tests run
   on the same host with Test mode on.
2. [ ] The integration credentials, for test now and production later: the **API user**, the **API
   password** and the **integration key** (Admin · Platform integrations). The founder enters them
   in the secret store.

## Features to switch on

3. [ ] **Saving cards (tokenization, «CoF», the private token vault)** on the account, through the
   hosted form with no purchase (`processTokenize`).
4. [ ] **Charging a saved card from the server** (`processRecurrentPayment`), and written confirmation
   that it works with cards saved through `processTokenize`, not only with cards saved for Tilopay's
   own subscription plans. Guidesk does not use Tilopay's subscription plans: the amount changes
   each month with the houses and days.
5. [ ] **Charging in USD.** Ask which currency the money settles in (a USD account?) and whether any
   exchange applies.
6. [ ] **International cards** (United States, Latin America, Europe; Visa, Mastercard, Amex), and any
   surcharge for them.
7. [ ] **3-D Secure:** is it done when the card is saved? Are the monthly charges on a saved card
   sent as merchant-initiated (card on file) without a new challenge?

## Confirming results

8. [ ] **How to verify Tilopay's answers:** the `OrderHash` algorithm (version 2), any webhook
   signature, shared secret or IP list, the webhook payloads and how often they are retried. Confirm
   that the status query (`consult`) is the supported way to confirm a charge server-side, and ask
   how to confirm a card save server-side. **Guidesk saves no real card before this answer:** the
   algorithm is not public, so the adapter takes every Tilopay return as not confirmed.
9. [ ] **Safe retries:** what happens with a repeated order number, how to retry
   `processRecurrentPayment` safely after a timeout, the rate limits, and the full list of response
   and decline codes.

## Card lifecycle and money

10. [ ] **Saved cards over time:** do tokens expire, do they survive a reissued card, does the card
    updater (CAU, USD 150 a month) cover cards saved through the API, and can Tilopay return the
    card's expiry month?
11. [ ] **Refunds and chargebacks:** time limits, partial refunds, and the fees for refunds and
    chargebacks (Guidesk gives no refunds, but chargebacks happen).
12. [ ] **The rate:** the public page lists 4.25 % + USD 0.35 per card charge with no monthly fee; the
    project notes say 4.2 % + USD 0.30. Ask for the negotiated rate, the payout schedule (daily,
    weekly, biweekly or monthly) and the payout currency.
13. [ ] **PCI:** written confirmation that the hosted pages (`processTokenize` and the hosted payment
    page) keep Guidesk in the smallest scope (SAQ A).

## When the founder has items 1 to 4

Guidesk runs ADR-0007's confirmation in test mode: a card saved with no card data in Guidesk, a
monthly charge on the saved card and a declined one confirmed server-side, an international card, and
the verification of Tilopay's answers. Until then 034b runs on the simulated adapter.

Guidesk's own work before a stage moves from the simulated adapter to Tilopay (audit of #136):

- Simulated cards must not reach Tilopay: charge and delete by `plan_card.provider`, or remove those
  cards first. Otherwise each deletion fails every hour and holds back the account's purge.
- Keep the email sent when the card save starts, not the one the person has on return: Tilopay ties
  the token to that email.

## Sources (Tilopay's public pages)

- Integration paths: https://tilopay.com/en/developers/api/caminos-de-integracion
- Hosted payment page: https://tilopay.com/en/developers/api/hosted-payment-page/process-payment
- Saving a card: https://tilopay.com/en/developers/api/cof/process-tokenize
- Charging a saved card: https://tilopay.com/en/developers/api/cof/realizar-cobro
- Removing a card: https://tilopay.com/en/developers/api/cof/remove-card
- Webhooks: https://tilopay.com/en/developers/api/webhooks
- Status query: https://tilopay.com/en/developers/api/procesos-operativos/consult
- Safe retries: https://tilopay.com/en/developers/reintentos-seguros
- Environments and test mode: https://tilopay.com/en/developers/entornos
- Developer registration: https://tilopay.com/en/developers/registro
- Test cards: https://tilopay.com/en/developers/tarjetas-de-prueba
- API credentials: https://tilopay.com/en/developers/api/autenticacion/token-api
- Decline reasons: https://tilopay.com/en/guias/panel-transacciones/motivos-de-rechazo
- Card updater (CAU): https://tilopay.com/en/guias/cobro-de-suscripciones/servicio-autorizador-de-tarjetas-cau
- Rates: https://tilopay.com/en/tarifas
