# 0016. The house link opens a stay's guide with the Airbnb confirmation code

- **Status:** Accepted. The founder accepted the door-code risk in writing on 2026-12-21, with at
  most 30 devices per stay.
- **Date:** 2026-12-21
- **Amended:** 2026-12-27. The reservation lookup finds a stay until its Benefits end (the end of
  checkout + 30) instead of until its window closes; past the window, the session it opens is for
  Benefits only ([ADR-0017](0017-two-access-windows-on-a-stay-link.md)).
- **Deciders:** Founder
- **Related:** [Spec 040 Part H](../../../specs/040-guide-qa-round/spec.md) ·
  [Security SEC-01, SEC-22 and §6](../security.md#6-accepted-risks) ·
  [ADR-0014 amendment](0014-benefits-code-format-and-rate-limits.md)

## Context and problem statement

Until now a guest got the whole guide from two links. The house link (also the printed QR) showed
every section without access codes, plus the Benefits code of the stay that was on. The stay link,
one per booking, also showed the access codes in the stay's window. A host had to send each booking
its own stay link, by hand or with a per-booking message.

The founder's QA round on 2026-12-21 asked for one automated message per house that serves every
Airbnb booking, with nothing for the guest to type. Airbnb's calendar export carries each booking's
confirmation code, and Airbnb's scheduled messages can insert that code. So one message can carry
the house link with the code appended, and the guide can find the booking from it.

At the same time, a house link that shows the whole guide to anyone who has it (a former guest, a
cleaner, a photo of the QR) keeps more of the house public than it needs to be.

## Decision drivers

- Hosts set the message up once; guests never type a code.
- Door codes stay behind a stay session in the stay's window, as before.
- Booking.com and Vrbo calendars carry no code, so their guests keep the personal stay link.
- No new place where the code could leak: logs, jobs, rate-limit keys, events, the admin log.

## Considered options

1. **The house link plus `?r=<code>`** opens a stay session for the booking with that code in that
   house, exactly as its stay link would (option A of design batch 3).
2. **A code form on the house link**: the guest types the code. Rejected by the founder: the guest
   would have to find the code in Airbnb's app.
3. **Keep sending each booking its stay link.** No new risk, but no automation on Airbnb either.

## Decision outcome

Chosen option: 1, because it automates Airbnb completely and the code protects a stay about as well
as a stay link that the same guest could forward.

- The house link alone shows only the house's name, photo, area, languages and Emergencias (with
  the host's urgent phone and WhatsApp). The whole guide, the Benefits code, points, requests and
  the chat need a stay session; the API decides from the session row alone.
- `/g/<publicId>?r=<code>` serves an opening page (`private, no-store`, `no-referrer`, no
  third-party request) whose script removes the code from the address and posts it to
  `POST guest/stay-sessions/reservation`. The API checks the form (`HM` and 8 letters or digits),
  then looks only in that house for an active stay with that reference whose window is not closed.
  A found stay opens a session like its stay link (cookie, device limit, window, «ended» notice,
  confirmation-code switch, revoke). Otherwise the answer is «waiting», the same for every case,
  and the house's Airbnb calendars refresh (at most 6 per house per day); the page retries after
  30 s, 1, 2 and 4 minutes.
- Limits: 60 lookups per network address per hour in their own bucket (30 until the review of PR
  150: a waiting phone uses up to 5, and 36^8 codes per house can't be guessed at either rate); at
  most 30 devices per stay.
- The printed QR keeps opening the house; the TV screen (design D3) replaces it for guests in the
  house.

### Consequences

- Good: on Airbnb the host programs one message once; the guest taps the link and gets their guide.
- Good: the house link stops exposing the whole guide and a live Benefits code to anyone with it.
- Bad: anyone with both the house link and the booking's code gets that stay's guide and door
  codes during the stay's window. This is the accepted risk in [security §6](../security.md#6-accepted-risks).
- Bad: the WAF's sampled requests on production may keep the `?r=` query for a few hours; accepted
  in the same row.
- Bad: with «Pedir un código de confirmación» on, a guest who arrived through Airbnb's message is
  asked for the 6-character code that only the stay link's message gives; the host has to send it.

### Confirmation

- API tests: the house view without a session; one test lists every session-dependent route and
  checks `private, no-store` both ways; another house's code, an unknown code and a house without
  an Airbnb calendar get the same answer; the code is in no job, rate-limit key, security event or
  admin log; 30 devices.
- Guide tests: only the session cookie is forwarded; the opening page never echoes the code.
- The end-to-end spec `house-link-reservation` runs the whole path with a local Airbnb calendar.

## Pros and cons of the options

| Option | Pros | Cons |
|---|---|---|
| 1. `?r=` with the code | One message for every Airbnb booking; nothing to type | The code plus the house link opens the stay (accepted risk) |
| 2. A code form | The code never sits in a link | The guest must find the code; the founder rejected it |
| 3. Stay links only | No new risk | One message per booking, by hand |
