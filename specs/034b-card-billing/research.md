# Research: card billing for plans (034b)

Read on 2026-12-15: the code on `main` after 036b, and Tilopay's public developer pages (listed in
[tilopay-checklist.md](tilopay-checklist.md)). No Tilopay account, key or call was used.

## R1. What Tilopay publishes, and what it does not

| Need | Published | Consequence |
|---|---|---|
| Save a card with no purchase | `POST /api/v1/processTokenize` returns a hosted page's `url`; the result comes back only in the redirect's query (`code`, `token` or `crd`, `brand`, `last-digits`, `OrderHash`) | There is no server-side read of a saved card, and the `OrderHash` algorithm is not public. The adapter answers **unconfirmed** until Tilopay gives the algorithm, so it never saves a card it could not verify (FR-002) |
| Charge a saved card | `POST /api/v1/processRecurrentPayment` with `amount` as a string (`"10.00"`), `currency`, `orderNumber`, `card` | Cents become a 2-decimal string in the adapter only |
| Read a result | `POST /api/v1/consult` by `orderNumber`; `response[].code` `"1"` is approved | The only source that marks a charge (FR-015) |
| A declined charge's body | Not stated for this endpoint. The docs say an HTTP 200 does not mean success | Anything the adapter cannot read is **unknown**, never paid and never declined |
| An unknown order in `consult` | Not stated | An empty `response` list is **not found**; any other odd shape is **unknown** |
| A repeated order number | Rejected, the number is unique forever; after a timeout, consult it and, if it does not exist, send the same number again | R6 |
| Deleting a card | `POST /api/v1/user/card-remove` with the account's email | The card keeps the email it was saved with, encrypted with the token |
| Environments | One host; test mode is a switch in the Tilopay account | The adapter cannot tell test from live, so it stays off by configuration (FR-027) |

## R2. The payments port

**Decision**: replace `PaymentPort` with five operations: `startCardSave`, `confirmCardSave`,
`deleteCard`, `chargeCard`, `orderStatus`. Amounts are integer cents. Results are a closed union:
`paid`, `declined`, `unknown`, `not_found`. The checkout types and `off` mode go (nothing uses
them).

**Why**: they are the operations FR-025 names, and the union has no way to say "probably paid".

**Alternatives**: keeping `createCheckout` and `verifyEvent` (a purchase on a hosted page is not
how a monthly charge on a saved card works).

## R3. The simulated gateway

**Decision**: one adapter with a small store port (`SimulatedGatewayStore`): in memory for unit
tests, and a `simulated_gateway_order` table for the API and the worker, which are two processes.
The hosted page is an API route that exists only in simulated mode. It asks for no card number: it
offers three test cards (approves, declines, does not answer) and «Cancelar». The return carries a
signature, which `confirmCardSave` checks. The signing key is derived from `FEED_URL_PEPPER`, the
one secret both processes already hold. The page's session is exactly two base64url parts; anything
more is a 404, the links encode it, and the page's CSP allows no script and no form (audit of #136,
B1).

**Why**: timeouts and "ask before retrying" need a gateway that remembers orders, and one order per
month can then be proven from the gateway's side (SC-002).

**Refused in production**: the settings loader throws when `STAGE` is `production` and the mode is
`simulated`, in the API and in the worker (staging also runs with `NODE_ENV=production`, so that
variable cannot decide it).

## R4. Saving a card

**Decision**: `card_save` holds one single-use try per start: workspace, member, 30-minute expiry.

1. The owner posts to start it (step-up, FR-024 limits) and gets the hosted page's address.
2. The gateway returns the browser to an **API** address with the try's ID. The API needs the same
   signed-in owner who started it, takes the try once, asks the adapter to confirm, stores the card,
   and redirects to «Plan» with only `?card=saved` or `?card=failed`.

**Why**: Tilopay puts the token in the return address. Answering it in the API keeps the token out of
the portal, its analytics and the address the browser keeps after the redirect. The member check
stops someone from tying their own card to another account.

**The address must not be recorded either.** The API has no request log and error reports already
drop query strings, but the HTTP traces keep the whole address. This route joins the sign-in
callbacks that are never traced (`packages/observability`).

## R5. Days and prices

**Decision**: record **changes**, not a nightly photo.

- `property_plan_change`: one row per house and Costa Rica day on which the house was created,
  changed plan, was removed or restored: the plan at the end of that day and whether it stayed
  active. Triggers on `property`, and on `workspace.status` for a deleted or restored account, keep
  it.
- `workspace_price_change`: volume prices with the day they start to count (the day after the
  change).

A day's plan is its row, or the last earlier row while the house stayed active. One pure function
in the domain turns the rows into each house's days, and the charge stores the result as its lines.

**Why**: every day is exact whatever time a job runs, and a worker outage loses nothing. A nightly
photo would miss a house removed at noon, and a late run would record the wrong day.

**Not a foreign key**: a house removed on the 1st of a 31-day month is purged before the next 1st.
The rows keep its ID without a reference, so its day is still billed. They go with the account.

**Pending deletion**: the day the owner deletes the account counts; later ones do not.

**Days not billed (B3)**: from the day the last retry failed, up to the day before the charge was
paid or waived.

## R6. One charge per month, and never twice

- `plan_charge` is unique per account and month. `plan_charge_attempt` has a unique order number,
  and at most one attempt per charge waits for an answer (a partial unique index).
- The order number is created and committed **before** the call. After the call, whatever it
  answered, the worker reads `orderStatus`. Only `paid` with the same amount and currency, or
  `declined`, closes an attempt.
- `unknown` leaves the attempt waiting; the hourly tick asks again. `not_found`, at least 15 minutes
  after sending, sends the **same** order number again, as Tilopay's docs say, on the card that is on
  file at that moment.
- Before a new attempt, the worker asks again about the charge's earlier orders. If one turns out
  paid, the charge is paid and nothing new is sent (the spec's late confirmation).
- An amount or currency that differs is never paid: it raises an alert and nothing new is sent, also
  when it comes late for an order that was declined.

**Alternatives**: trusting the charge call's own answer (FR-015 asks for the status read, and
Tilopay gives no shape for a decline).

## R7. States and dates

`scheduled → sent → paid`, or `sent → declined → sent → … → failed`, and `waived` from `scheduled`,
`declined` or `failed`. A new card or staff can send a `declined` or `failed` charge again; if it
declines, the charge goes back to the state it had. What a run does follows from the charge and its
attempts, not from the message that started it: a card that the last attempt did not use is a new
card, and it is tried at once, or as soon as an attempt still waiting is confirmed declined. Only a
staff retry is named in the job, because nothing in the charge shows it.

- The month's charges are created by the first run of the 1st, and sent from 08:00 Costa Rica time,
  so emails arrive in the day.
- Retries: 3 and 7 days after the first attempt's day. A try caused by a new card or by staff does
  not move them (spec edge case).
- No card: the attempt is recorded as `no_card` without calling the gateway and follows the same
  path (B2).
- Each move writes a security event with the month, the new state and the cause, in its own
  transaction with the emails.

## R8. The reply cap after the last retry

**Decision**: `workspaceLimitInputs` also reads whether a `failed` charge exists. `replyCap` then
gives 50, with the source `payment_failed`, before it looks at the custom cap. Top-ups still count.

**Why**: the API, the worker and the admin portal already read that one function. No copied flag can
go stale, and paying or waiving restores the cap at once.

## R9. The owner changes plans

**Decision**: one `SECURITY DEFINER` function, `owner_set_property_plan`, checks the owner, the card
(for Pro and Business) and the Free limit under the account's lock. The `property_plan_guard`
trigger still refuses any direct write. It gains one case for a new house: the owner with a card may
create it on Pro or Business.

CSV and calendar imports keep the 034a rule (Free while there is room, then the account's plan for
extra houses): they create many houses at once, and the owner can change each plan after.

## R10. Starting to charge

**Decision**: two columns on the single `network_setting` row (the first month, and when it was set).
The month's 1st must be at least 30 days after today. The tick emails each owner of a non-demo
account with paid houses once per first month (`workspace.billing_notice_month`), and goes on doing
so for accounts that get a paid house before that month starts.

Clearing it stops every automatic charge, retries included. Staff can still retry or waive a charge
by hand. Setting another month sends the new date.

## R11. Ownership, deletion and the token's end

- A trigger on `membership` marks the card removed when a member becomes owner, whatever path did it
  (B5).
- A removed card keeps its encrypted token until the gateway confirms the deletion; the tick retries
  and then clears it.
- While an account waits for deletion its card stays, because the days already used are charged on
  the 1st if the account still exists (spec edge case). Once its purge is due, the hourly tick marks
  the card removed and deletes its token at the gateway. `purge_due_workspaces` and
  `purge_account` skip an account whose token is still held, and the next day tries again.
- Charges outlive the account, as the other money rows do (`ON DELETE SET NULL`), with no house
  names left on them. Nothing is charged without an account.

## R12. Who can read what

`guidesk_app` gets `SELECT` on `plan_card` by column, without the token, its key or the email, and on
the charges, for owners and admins only. It writes none of these tables: the API writes through its
owner handle after the guard, and the worker runs as system.

`workspace.billing` (owner only) already exists in the permission map, unused since spec 001.
Starting a card, removing it and changing a plan need a sign-in in the last 10 minutes, like payout
details (SEC-05).

## R13. Open with the founder's Tilopay account

Items 1 to 4, 8 and 9 of the checklist. The one that blocks saving a real card is the `OrderHash`
algorithm (item 8), or any supported way to confirm a saved card from the server.
