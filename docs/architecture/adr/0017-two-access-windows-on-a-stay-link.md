# 0017. Two access windows on one stay link: the guide and Benefits

- **Status:** Accepted
- **Date:** 2026-12-27
- **Deciders:** Founder
- **Related:** [Spec 028 FR-003 and FR-025](../../../specs/028-benefits-code/spec.md) ·
  [Spec 040 Part H](../../../specs/040-guide-qa-round/spec.md) ·
  [Security SEC-01](../security.md#4-controls) ·
  [ADR-0014 amendment](0014-benefits-code-format-and-rate-limits.md) ·
  [ADR-0016](0016-house-link-opens-with-the-airbnb-code.md)

## Context and problem statement

Until now a stay session had one window. The stay link (or the house link with the booking's
Airbnb code) opened a session that showed the guide, and from 00:00 on the check-in day the locked
fields; 2 hours after checkout the whole session ended, Benefits included. The Benefits code was
valid only on the stay's dates, unless the host extended it up to 30 days after checkout.

On 2026-12-27 the founder made every code valid from its creation, the moment the booking is in the
system, to the end of the day 30 days after checkout in the property's time zone, for every stay
and with no host action; «Extender» is removed (spec 028 FR-003 and FR-025 as amended). A code that
works for 30 days after checkout is no use if the guest can no longer see it. But the door codes,
the Wi-Fi, the chat and extras must not stay open for a month after the guest left.

## Decision drivers

- The guest keeps their discounts, points, missing-purchase reports and bookings until the code's
  last day, with the link they already have and nothing for the host to do.
- Door codes, the Wi-Fi password and every locked field, the chat and extras still close 2 hours
  after checkout, as before.
- A guest route added later must not open past the stay by mistake: it must fail closed.
- No new link, cookie or secret, and no change to the device limit, the rate limits or the TV.

## Considered options

1. **Two windows on one stay link, with two explicit gates in the API**: the guide's gate is the
   default, and only the Benefits routes take the wider one.
2. **One longer window**: the whole session lasts until checkout + 30.
3. **A separate link or page for Benefits after the stay.**
4. **One wide gate, with a stay-window check inside each guide route.**

## Decision outcome

Chosen option: 1, because it keeps everything the guide had closed at the same time, while Benefits
stay open for exactly the routes that need them, and a route that names no gate gets the narrow one.

- **The guide window (unchanged).** A session sees the guide until 2 hours after checkout. Locked
  fields (door codes, the Wi-Fi password and any value the host protects) are revealed only inside
  the stay window, from 00:00 on the check-in day. «Llegada», the guide's blocks, the chat (read
  and post), extras (list and requests), reveals, verification and the stay's dates follow this
  window. It is the default gate, `GuestSessions.access`.
- **The Benefits window (new).** From the session's start, before arrival too, to the end of the day
  checkout + 30 in the property's time zone, with the link active and the stay active. It covers
  only the discounts list and a business page, the code and its QR, points and purchases, «Avisar
  de una compra que falta» (missing-purchase reports) and bookings at businesses. Only those routes
  use `GuestSessions.benefitsAccess`.
- **After the guide window.** The same stay link, the house link with `?r=` and a device that
  already had the session get a Benefits-only view. `GET guides/:publicId` answers
  `access: "benefits"`: the public house view plus the stay's Benefits code, nothing else of the
  guide. The guide app sends every page except Benefits and Emergencias to the Benefits page,
  shows only the Beneficios tab (no Inicio, Extras or Chat) and the banner «Tu estadía ya terminó.
  Tus descuentos siguen activos hasta el {fecha}.» (en: "Your stay has ended. Your discounts stay
  active until {date}."). `GET session` gives `benefitsUntil`, the last day, while Benefits work,
  and no stay dates after the guide window.
- **New devices.** A new device can still open an ended stay's link, or the house link with `?r=`,
  during the Benefits window. For normal stays the session cookie lasts until the Benefits end
  (checkout + 30, end of day in the property's time zone). The public example stay keeps its own
  24-hour limits, and its Benefits close with its guide window.
- **What closes both at once.** A revoked or replaced link, and a cancelled or hidden stay. The
  device limit (30 per link), the rate limits and the TV's QR (the current stay only) do not
  change. A newer stay's link opened in the same browser replaces the older session (one cookie),
  so the newer stay's code wins.
- **Retention.** Stay links and their sessions are deleted once the UTC date passes checkout + 31,
  so never before the last valid day ends in any time zone. The rule did not change; only its
  reason did.

### Consequences

- Good: the guest keeps using the code for 30 days after checkout, and before arrival, with the link
  they already have; the host does nothing.
- Good: door codes, the Wi-Fi password, the chat and extras close at the same time as before.
- Good: two named gates make the choice explicit in each route, and a route that names neither is
  checked by the guide's narrow gate.
- Bad: anyone who has the stay link, or the house link with the booking's code, can see that stay's
  Benefits code, points and bookings for 30 days after checkout, not only during the stay. The code
  opens no door ([ADR-0014](0014-benefits-code-format-and-rate-limits.md)), and revoking the link
  closes it at once.
- Bad: a guest session cookie can live about 30 days longer than before.
- Bad: on a shared browser, opening a newer stay's link replaces the older stay's session.

### Confirmation

- API tests (`stay-windows`): the guide data answers `stay`, `benefits` or `house` by window; a
  reveal, extras and the chat answer only inside the stay window; the Benefits list, a business,
  `benefits/me`, missing-purchase reports and bookings answer only inside the Benefits window;
  `GET session` carries `benefitsUntil` and no stay dates past the stay window; a new device opens a
  session only inside the Benefits window; a newer stay's link wins in one browser; the house link
  with `?r=` opens a Benefits-only session after the stay window and nothing after day 30.
- The worker's retention test keeps stay links and sessions until the UTC date passes checkout + 31.

## Pros and cons of the options

| Option | Pros | Cons |
|---|---|---|
| 1. Two windows, two gates | Benefits stay open exactly where needed; the guide closes as before; a new route fails closed | Two gates to keep apart |
| 2. One longer window | One rule | Door codes, the Wi-Fi, the chat and extras open for a month after the guest left |
| 3. A separate Benefits link | The stay link closes as before | A second link to send, keep and protect; the guest already has the stay link |
| 4. One wide gate, checks inside guide routes | One gate to call | A guide route that forgets its check stays open past the stay: it fails open |
