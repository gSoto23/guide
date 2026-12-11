# 0012. Commission ledger and monthly statements

- **Status:** Accepted
- **Date:** 2026-12-08
- **Deciders:** Founder
- **Related:** [Architecture overview §5, §6](../overview.md#5-key-flows) ·
  [Security SEC-23, SEC-24, SEC-26](../security.md#4-controls) ·
  [ADR-0007 amendment](0007-tilopay-initial-payment-provider.md) ·
  [ADR-0013](0013-provider-panel-browser-page-with-offline-queue.md) · OQ-01

## Context and problem statement

Guidesk now earns money from commissions that network businesses pay on purchases made with a
guest's Benefits code. The founder settled the money flow on 2026-12-08:

- Each offer sets three rates per business: the guest discount, the Guidesk commission and the
  host commission. Staff set them in the admin portal (A2), and they can change over time.
- Guidesk invoices each business once a month. The business pays before the 10th, by transfer or
  SINPE Móvil. Reminders go on the 11th and the 15th, then a phone call.
- Souvenir shops redeem guest points for souvenirs. Guidesk pays the shop the agreed cost of each
  souvenir, netted on the shop's statement.
- The host gets a share in money. It is paid 45 Costa Rica business days after the purchase, and
  only from what the business has paid. Amounts under ₡5,000 roll over.
- Points: 1 point per ₡1,000 of a registered purchase, with no colón value.

Money must add up on every screen (P5, H12, A5, A6), survive retries and late offline purchases,
and never change the past when staff edit an offer. Real electronic invoices wait for the legal
entity (OQ-01).

## Decision drivers

- Totals always equal the sum of their lines, to the colón.
- A later offer edit never changes a past purchase or statement.
- Every balance can be explained line by line in an audit.
- Retries, duplicate jobs and offline queues never count money twice.
- Simple enough for one developer; no general-ledger system inside Guidesk.

## Considered options

1. **Mutable totals:** balance columns (points, host earnings, statement totals) updated in place.
2. **Append-only ledgers with derived balances**, plus one statement row per business and month.
3. **A full double-entry general ledger** inside Guidesk.

## Decision outcome

Chosen option: **(2) append-only ledgers with derived balances**, because it gives a line-by-line
audit trail and safe retries without the weight of a general ledger. The accounting system of
record stays outside Guidesk; statements export for accounting.

### Units

- **Amounts are integers in colones.** No floats, no decimals, no céntimos. Column names end in
  `_crc` so the unit is explicit. Plan prices in US dollars (spec 034) are a separate concern.
- **Rates are integers in basis points** (1 bp = 0.01 %; 10 % = 1,000 bp).

### Purchases keep a snapshot

- An offer is never edited in place once a purchase used it; a change creates a new version
  (`business_offer`, with `valid_from` and `valid_to`).
- Each purchase stores the offer version and a copy of its three rates. Every amount below comes
  from that snapshot, never from the current offer.

### Rounding

- Each amount derived from a purchase is computed and **rounded half up to the colón, per
  purchase**: `amount_crc = floor((total_crc × rate_bp + 5,000) / 10,000)`, in integer arithmetic.
- That applies to the commission the business owes on the purchase and to the host's share. The
  guest discount is shown, not collected; the business applies it at the till.
- **What the business owes** on a purchase is the Guidesk commission plus the host commission,
  each rounded on its own: in the definition's example (₡30,000 at 3 % Guidesk and 2 % host) the
  business owes ₡900 + ₡600 = ₡1,500. Guidesk collects the whole amount on the business's
  statement and pays the host's ₡600 later, only out of what the business paid. The accounting
  advisor confirms the statement wording in spec 031.
- **Statements and payouts add up the rounded lines.** Nothing is rounded again at the total, so a
  total always matches its lines.
- **Points:** `floor(total_crc / 1,000)`.

### Ledgers

Balances come from entries, never from a stored total:

| Ledger | Entries | Balance rule |
|---|---|---|
| **Points, per Benefits code** (`points_entry`) | Plus from a purchase; minus from a redemption | The sum. A redemption is written only if the balance stays ≥ 0, checked under a lock on the code in the same transaction |
| **Host earnings, per host workspace** (`host_earning`) | One credit per purchase, with the property, the share and `payable_after` | Payable = credits whose date has passed and whose business statement is paid, not yet in a payout |

- **Entries are append-only.** A correction (a purchase fixed within its 30-minute window, or by
  staff later) appends a reversing entry and a new entry; it never edits or deletes one.
- The application role has no update or delete grant on ledger tables, like the security log
  (SEC-16).

### Statements and month close

- **One statement per business and month** (`business_statement`, unique on business and month).
  - Lines: each purchase's commission, minus each souvenir redemption's agreed cost.
  - **Netting:** a shop whose redemptions exceed its commission gets a negative total, meaning
    Guidesk owes the shop.
  - States: `open` → `sent` → `paid`, or `overdue` after the 10th.
- **Which month a purchase belongs to:** the month, in `America/Costa_Rica`, of the time it was
  made. That time is the device time, clamped between the validation time and the received time,
  because a phone's clock can be wrong ([ADR-0013](0013-provider-panel-browser-page-with-offline-queue.md)).
  A purchase that arrives after its month closed goes on the next open statement, with a note.
- **Month close is a worker job** on day 1 of each month, early in the morning in
  `America/Costa_Rica` (UTC−6, no daylight saving).
  - One job per business and month, with the key `statement-close:{businessId}:{YYYY-MM}`. A rerun
    finds the closed statement and changes nothing.
  - In one transaction it attaches the month's purchases and redemptions, writes the totals and
    the invoice reference, and moves the statement to `sent`. The statement email goes through
    the email outbox after the commit.
  - Retries with backoff, then the dead-letter queue and an operations alert.
- **A sent statement never changes.** A late purchase or a correction after close becomes an
  adjustment line on the next statement.
- Reminders on the 11th and the 15th are worker jobs keyed by statement and date.

### Host share payable

- A host's share becomes payable when **both** hold:
  1. 45 Costa Rica business days have passed since the purchase was made; and
  2. the statement that lists the purchase is `paid`.
- **Business days** skip Saturdays, Sundays and national holidays. The holiday list for each year
  lives in `packages/domain` as data, because some holidays move by law from year to year.
  - A yearly task, every October, adds next year's list.
  - The business-day function refuses a date in a year with no list, so a missing list fails
    loudly instead of paying early.
- **Payouts:** staff build a payout batch in A6 from what is payable per host workspace. Per host,
  a total under ₡5,000 is not paid and rolls over: its entries stay payable for the next batch.
  Paying happens outside Guidesk (a bank export, then «Marcar pagado»), and the host sees the
  payment in H12. Payout details are restricted data (SEC-26).

### Invoices

- Until OQ-01 settles the legal entity and an electronic-invoicing provider, statements carry a
  **simulated invoice reference** from a simulated invoicing adapter. The real adapter replaces
  it later; nothing else changes.
- The simulated adapter is refused in production, like the simulated payments adapter.

### Consequences

- Good: every number on P5, H12, A5 and A6 can be traced to purchases and redemptions.
- Good: offer edits, retries, duplicate jobs and late offline purchases cannot change past money.
- Good: rounding differences between a total and its lines cannot happen.
- Bad: balances are sums, so hot reads need indexes (per code; per host workspace and payable
  date) and, at scale, perhaps a cached balance rebuilt from entries. Add one only with metrics.
- Bad: corrections show as pairs of entries, which screens must present clearly.
- Bad: the holiday list needs a yearly update.

### Confirmation

- Unit tests in `packages/domain` for rounding (including halves), points, business days across
  holidays and year ends, the 45-day rule, the ₡5,000 rollover and negative statements.
- Integration tests: rerunning month close changes nothing; a late purchase lands on the next
  statement; a redemption that would make the balance negative is refused; ledger tables refuse
  updates and deletes from the application role.
- The accounting advisor reviews the statement and payout flow before spec 031 merges.

## Pros and cons of the options

| Option | Pros | Cons |
|---|---|---|
| Mutable totals | Simple reads | No trail; races and retries corrupt totals; offer edits leak into the past |
| Append-only ledgers and statements | Line-by-line trail; safe retries; past never changes | Balances are sums; corrections are entry pairs |
| Double-entry general ledger | Full accounting rigor | Far more than Guidesk needs; the accounting system of record is external |

---

*Change log:*
- 2026-12-08: first version, for the commission network.
- 2026-12-10, spec 031 as built ([research](../../../specs/031-earnings-payouts/research.md)):
  - No `open` statement during the month (D2): the close inserts each statement as `sent`, or as
    `paid` with method `none` for a zero total; a negative total stays `sent` until staff record
    Guidesk's payment (D8). The month's running figures are computed live.
  - No `payable_after` column (D5): `host_earning` stores the purchase time, and
    `packages/domain/src/money/payouts.ts` computes the payable day, the payout date and the status,
    so the trigger that credits a share never fails on a year without a holiday list.
  - "Not yet in a payout" is a `payout_line` row per share (`UNIQUE (host_earning_id)`), written
    when the bank export freezes a batch (D9). Releasing a payout deletes its lines; they are links,
    not ledger entries, so the ledger stays append-only.
  - The payout date is the last business day of the payable day's month, and a total under ₡5,000
    rolls over (spec 031 FR-024, FR-033).
