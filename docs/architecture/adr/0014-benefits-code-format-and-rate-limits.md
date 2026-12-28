# 0014. Benefits code: format, entropy and rate limits

- **Status:** Accepted, amended 2026-12-09, 2026-12-21 and 2026-12-27
- **Date:** 2026-12-08
- **Amended:** 2026-12-09. Zones are circles around a center, and a house outside every zone uses
  its country code as the prefix. The format does not change. See
  [Amendment (2026-12-09)](#amendment-2026-12-09) at the end.
- **Amended:** 2026-12-21. The house link alone no longer shows a code; the guide shows the code of
  the guest's session stay ([ADR-0016](0016-house-link-opens-with-the-airbnb-code.md)).
- **Amended:** 2026-12-27. A code is valid from its creation to the end of the day 30 days after
  checkout, for every stay; the host's extension is removed, and no code is «not yet valid». See
  [Amendment (2026-12-27)](#amendment-2026-12-27) and
  [ADR-0017](0017-two-access-windows-on-a-stay-link.md).
- **Deciders:** Founder
- **Related:** [Security SEC-01, SEC-22, SEC-23](../security.md#4-controls) ·
  [ADR-0012](0012-commission-ledger-and-statements.md) · [ADR-0013](0013-provider-panel-browser-page-with-offline-queue.md) ·
  [UI integration plan G4, P2, C17](../../plans/commission-network-ui-integration.md)

## Context and problem statement

Every stay gets one Guidesk Benefits code, valid at every network business during the stay
(the founder, 2026-12-08; since 2026-12-27, from the booking to 30 days after checkout). The guest
shows it as a QR or reads it out; the merchant scans the QR with the phone's camera, which opens
`/v/{code}`, or types it (C17). A valid code gives the guest the business's discount, earns points
and creates commission.

A code is worth something:

- to a non-guest who wants discounts;
- to a souvenir shop that could redeem another guest's points, because Guidesk pays the shop for
  each redeemed souvenir;
- to anyone curious about which houses are occupied, through the result screen.

So guessing a code must be useless, while a cashier can still type one.

## Decision drivers

- Guessing must be hopeless behind realistic limits, at 50 zones and not only in the pilot.
- Short enough to type at a till, with no look-alike characters.
- The code opens no door and reveals no guest, and is separate from the stay link.
- No unauthenticated way to test whether a code exists.
- The limits must not lock out an honest cashier who mistypes once or twice.

## Considered options

1. **A short code** such as the mockups' `LF-7K3Q` (4 random symbols).
2. **A zone prefix plus 6 random symbols.**
3. **A zone prefix plus 8 random symbols**, behind per-access and per-business limits.
4. **The stay-link token** (or a value derived from it) as the code.

## Decision outcome

Chosen option: **(3)**. The mockups' `LF-7K3Q` is only an example.

### Format

`{ZONE}-{XXXX}-{XXXX}`, for example `LF-7K3Q-M9XA`.

- **Zone prefix:** 2 or 3 letters, set by staff for each zone (`LF` for La Fortuna). It tells the
  merchant where the house is. It is not secret and adds no entropy. Outside every zone the prefix
  is the property's ISO 3166-1 alpha-2 country code (`CR`); a zone prefix is never a country code,
  so the two cannot clash (amendment 2026-12-09).
- **Random part:** 8 symbols from a 30-symbol alphabet, `23456789ABCDEFGHJKMNPQRSTVWXYZ`. That is
  Crockford base32 without `I`, `L`, `O` and `U`, and also without `0` and `1`, so no symbol looks
  like another.
- **Generation:** a cryptographic random generator, without modulo bias. The full code is unique
  (unique index); a collision is simply generated again. Codes are never derived from the stay
  link, the property link, a stay id or an access code.
- **Input:** the field accepts lowercase, spaces and dashes and normalizes them. Input that cannot
  be a code (wrong length, a symbol outside the alphabet, a prefix that is neither a zone's nor a
  country code) is refused before any lookup.
- **Storage:** as is, with a unique index on the normalized form. It is Confidential data, not
  Restricted: it is a bearer token for discounts and points only.

### Lifecycle

- One code per stay (unique `stay_id`), created when the stay is created or imported.
- Valid from its creation (the moment the booking is in the system) to the end of the day 30 days
  after check-out, in the property's time zone, for every stay, with no host action (amended
  2026-12-27). It follows later date changes. Until 2026-12-27 it was valid on the stay's dates and
  the host could extend it up to 30 days after check-out.
- A cancelled or hidden stay revokes its code.
- The guide shows the code to a guest with a stay session: the stay link, or the house link with
  the booking's Airbnb confirmation code, from the booking and, after the stay, in a Benefits-only
  view until the code's last day ([ADR-0017](0017-two-access-windows-on-a-stay-link.md)). Until
  2026-12-21 the house link and the printed QR showed the code of the stay that was on; the founder
  replaced that with the TV screen ([ADR-0016](0016-house-link-opens-with-the-airbnb-code.md)).

### Validation

- **Only signed-in business accesses can validate.** `/v/{code}` without a session leads to
  sign-in and reveals nothing about the code.
- **The result** shows: valid or not, valid until, the zone, the business's offer, and «Reserva
  aquí» when a booking exists. Never the guest's name, the guide link or any access code.
- **Every attempt is recorded** as a `code_validation` (code, business, access, time, result:
  `valid`, `expired`, `not_yet_valid` or `unknown`). It feeds the limits, «Validados sin
  registrar» and the audit. Since 2026-12-27 no new attempt is `not_yet_valid`; older records keep
  it.
- The validation lookup is the one place where a business reads data that belongs to a host
  workspace. It is a single narrow query that returns only the fields above, with tests for it.

### Rate limits and lockout (starting values, tuned in specs 028 and 029)

| Limit | Scope | Starting value | What happens |
|---|---|---|---|
| Requests | Per access | 30 validations per 10 minutes, any result | `429` until the window passes |
| Unknown codes | Per access | 5 unknown codes in 15 minutes | Validation locked for that access for 15 minutes; an audit warning in A4 |
| Unknown codes | Per business, all its accesses | 20 unknown codes in 24 hours | Validation paused for the business for 24 hours; an audit warning. A second pause within 7 days lasts until staff clear it |

- Results `expired` and `not_yet_valid` (the latter only on attempts recorded before 2026-12-27)
  are real codes, so they do not count as unknown.
- Input refused by the format check counts toward the request limit, not as an unknown code.
- Counters live in PostgreSQL (`rate_limit_bucket`), like the other limits; no Redis.

### Why 8 symbols: the math

- **Space per zone prefix:** 30⁸ = 656,100,000,000 ≈ 6.6 × 10¹¹ codes (about 39 bits).
- **Codes that exist under one prefix:** design for at most 50,000 unexpired codes in one zone,
  counting future stays. The pilot has about 100 houses.
- **Chance that one guess hits a real code:** 50,000 / 6.6 × 10¹¹ ≈ 7.6 × 10⁻⁸.
- **Guesses before a person looks:** the business limit allows at most 20 + 20 = 40 unknown codes
  in 7 days before staff must act. 40 × 7.6 × 10⁻⁸ ≈ 3 × 10⁻⁶ per business.
- **Worst case, staff always clear the pause:** at most 20 unknown codes a day per business, about
  7,300 a year, or about 5.6 × 10⁻⁴ per business per year. A hundred colluding businesses for a
  year would reach about 5.6 × 10⁻² (one hit in about 18 years of such a campaign), while A4 showed
  hundreds of warnings. One hit is worth one stay's discounts and points.
- **With 6 symbols** (30⁶ ≈ 7.3 × 10⁸), the same worst case gives about a 40 % chance per
  business per year of at least one hit. That is why the code has 8.

### QR

- The QR encodes the validation URL, `https://{panel origin}/v/{code}`. The panel's origin follows
  where the panel lives (spec 029 plan).
- It is rendered on the server as an inline SVG, with no client library, and always has the code
  as its text alternative. The guide can save the code and its QR for offline use, because the code
  opens no door (SEC-04 still forbids saving access codes).
- The panel sends a referrer policy that never carries the path to another origin, so the code in
  `/v/{code}` does not leak through the `Referer` header.

### Consequences

- Good: guessing is hopeless behind the limits, at pilot scale and at 50 zones.
- Good: the code is typeable, has no look-alikes, and shows the zone at a glance.
- Good: no unauthenticated oracle; every attempt is recorded and audited.
- Bad: 10 characters to type when the camera is not used.
- Bad: a dishonest business can still try up to 40 codes before review; the audit covers that.
- Bad: the limits may need tuning if honest cashiers trip them; A4 will show it.

### Confirmation

- Unit tests: the alphabet, the format, normalization, unbiased generation and collision retry.
- Integration tests: validation refuses anonymous requests; each limit and lockout triggers at its
  value and writes its audit warning; `expired` and `not_yet_valid` do not count as unknown; the
  result never contains the guest's name, a guide link or an access code.
- Revisit the numbers if a zone grows past 50,000 unexpired codes, or if A4 shows honest lockouts.

## Pros and cons of the options

| Option | Pros | Cons |
|---|---|---|
| 4 random symbols | Very easy to type | 30⁴ ≈ 8.1 × 10⁵: with 50,000 codes in a zone, about one guess in 16 hits a real code |
| Prefix + 6 random symbols | Shorter | About a 40 % chance per business per year of at least one hit in the worst case |
| Prefix + 8 random symbols, with limits | Guessing hopeless; still typeable | 10 characters to type |
| The stay-link token | Already exists | Ties discounts to the link that reveals access codes; too long to type; a leak at a till would expose the door |

A check character (Luhn mod 30) was also considered to catch typos before the lookup. It is left
out for now: it adds a symbol to type and gives no protection against an attacker, because the
algorithm is public. Revisit it if typos cause lockouts.

## Amendment (2026-12-09)

The founder replaced zones drawn from Costa Rica distritos with circles, so the network can grow
into countries without distritos: a zone is a name, a prefix, a center and a radius in km (La
Fortuna: 10 km around the central park). The pin of a house gives its zone, the nearest center
winning where circles overlap. Guests see businesses by distance from the house, not by zone.

What changes for the code:

- A house outside every zone still gets a code. Its prefix is the house's country code, for example
  `CR-7K3Q-M9XA`. The code is valid at every network business, as before.
- Zone prefixes are 2 or 3 capital letters that are not an ISO 3166-1 code, assigned, reserved or
  retired (a database check), so a prefix always says which kind it is.
- A code keeps its prefix when the house's pin or a zone's circle moves.

What does not change: the format, the alphabet, the 8 random symbols, generation, the limits and
the math. The space per prefix is the same, and country prefixes hold codes from fewer houses than
the 50,000 a zone is designed for until the network is far larger; revisit then, as the
Confirmation section says.

## Amendment (2026-12-27)

The founder made every code valid from its creation, the moment the booking is in the system, to
the end of the day 30 days after checkout in the property's time zone, for every stay and with no
host action. It replaces «valid on the stay's dates» and the host's extension («Extender»), which
is removed with its route; the `extended_until` column keeps its data but no longer counts.

What changes for the code:

- Before arrival a code is active everywhere: the guide, the till and the host portal. A
  validation is never `not_yet_valid` any more; the value stays allowed for older records.
- The end follows checkout: a calendar refresh that moves checkout moves the last day.
- After the guide closes (2 hours after checkout), the stay session keeps only Benefits, until the
  code's last day ([ADR-0017](0017-two-access-windows-on-a-stay-link.md)).

What does not change: the format, generation, the limits, the heavy-use warnings and the math. The
design bound of 50,000 unexpired codes per prefix already counted future stays; a code now stays
unexpired about 30 days longer, which a zone at that bound must allow for when the Confirmation
section's numbers are revisited.

---

*Change log:*
- 2026-12-08: first version, for the commission network.
- 2026-12-09: country-code prefix outside every zone; zone prefixes never country codes (spec 028).
- 2026-12-21: the house link alone shows no code (spec 040, ADR-0016).
- 2026-12-27: valid from creation to checkout + 30 for every stay; no extension and no
  `not_yet_valid` (spec 028 FR-003 as amended, ADR-0017).
