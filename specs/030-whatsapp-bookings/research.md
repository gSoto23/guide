# Research: WhatsApp bookings

Decisions for spec 030. The founder answered R1–R5 on 2026-12-10 (spec Clarifications); a
decision here that follows one says so.

## D1. The booking link token

- **Decision**: `/r/{token}` where the token is base64url of the booking id's 16 bytes followed by
  the first 16 bytes of HMAC-SHA256(k, id). That makes 43 characters.
  - k is derived with HKDF from `BETTER_AUTH_SECRET`, info `guidesk booking link v1`. The secret
    is the one the API already uses for its other HMACs (the TOTP code hashes).
  - Checking a token: decode, recompute, compare in constant time. A malformed token, a wrong MAC,
    and a booking of another business all answer the same 404 after the same work.
  - Lives in `packages/domain/src/bookings/link-token.ts`, which takes the key as an argument.
- **Rationale**:
  - 128 bits of MAC make the link as unguessable as a 128-bit random token (SEC-30).
  - Nothing secret is stored, so a database read can't open links.
  - The link can be rebuilt, so a repeat submit (FR-006) returns the same message and link.
- **Alternatives considered**:
  - A random token stored as is: a secret at rest.
  - A random token stored hashed: the link can't be rebuilt for a repeat, and issuing a new one
    would break the link the guest may already have sent.
- **Note**: rotating `BETTER_AUTH_SECRET` breaks open booking links. Bookings live days, and the
  booking stays reachable from the «Reservas» tab.

## D2. Opening the booking link

- **Decision**:
  - `/r/{token}` is handled in the portal's `proxy.ts` like `/v/{code}`: a 307 to
    `/{locale}/provider/bookings/link/{token}`, with `Referrer-Policy: no-referrer`. The locale
    comes from the same `validateLinkTarget` logic.
  - That page calls `GET /api/v1/provider/booking-links/{token}`, which answers
    `{ businessId, bookingId }` for a signed-in access of that business and 404 for everyone else.
    It then replaces the URL with `/{locale}/provider/bookings/{bookingId}`, selecting the business.
  - Signed out, `ProviderGate` remembers the return path and sends the person to the provider
    sign-in. `RETURN_PATH` in `lib/sign-in-email.ts` gains `provider/bookings`,
    `provider/bookings/{uuid}` and `provider/bookings/link/{43 chars}`.
- **Rationale**: the same path as the guest's QR (029), and the token leaves the address bar after
  one step.
- **Alternatives considered**: showing the booking at the token address keeps the token in history
  and in every later request.

## D3. The booking form with and without script

- **Decision**: one endpoint, `POST /api/v1/guest/bookings`, two body types.
  - **JSON (with script)**: 201 `{ booking, whatsappUrl }`, then the client calls
    `location.assign(whatsappUrl)`, as extras requests do.
  - **`application/x-www-form-urlencoded` (without script)**: the guide's booking page has
    `<form method="post" action="/api/v1/guest/bookings">`. `/api/*` is proxied
    same-origin by the guide server.
    - On success: 303 to the `wa.me` URL.
    - On a refusal: 303 back to the booking page with `?error={code}`, which the page shows as text.
  - **How urlencoded stays on that one route**: Fastify gets a content-type parser for urlencoded
    built on `URLSearchParams` (no dependency). A global hook answers 415 to urlencoded on every
    other route, so no JSON endpoint starts accepting form posts.
  - **CSRF**: the route checks that `Origin` equals the guide's origin. The stay cookie is
    `SameSite=Lax`, so a cross-site POST doesn't carry it.
  - **CSP**: the booking page's `form-action` adds `https://wa.me https://api.whatsapp.com`,
    because Chrome applies `form-action` to the redirect after a submit.
- **Rationale**: C19 needs a page that works without script. The guide server only serves GET, and
  the stay-link check already lives in the API.
- **Alternatives considered**:
  - A POST handler in the guide server: a second server route and a second stay-link check.
  - A results page after the POST: it can't be cached, since it holds the link.

## D4. Days and times

- **Decision**: pure functions in `packages/domain/src/bookings/slots.ts`.
  - `bookingDays(hours, window, asksTime, now, timeZone)`: business-local dates from today (or the
    code's first day, if later; since 2026-12-27 the window always starts today, before arrival
    too, spec 028 FR-003 as amended) to the code's last valid day that still have something to book:
    - with a time, a day that still has a time;
    - without one, a day whose first opening is at least 30 minutes away. D5 makes that opening the
      answer deadline, so every booking leaves the business 30 minutes to answer (added at
      implementation, 2026-12-10).
  - `bookingTimes(hours, date, window, now, timeZone)`: 15-minute steps on the quarter hour within
    that date's ranges, closing time excluded, at least 30 minutes from now, and before the code
    ends.
  - A range that closes after midnight belongs to the day it opens (spec edge case). Its times past
    midnight carry that date and the next day's clock time. On the code's last day those late
    times fall after the code ends, so they are left out.
  - `bookingDeadlines(hours, date, time, timeZone)` gives D5's two instants, or null when the date
    has no hours or the time isn't one of its steps, so it doubles as the API's check.
  - When a range past midnight repeats one of the day's own early times (00:00–03:00 with
    21:00–01:00, valid hours under 027 R9 since they don't overlap in time), the day's own time is
    kept. So each `HH:MM` names one instant, and the deadline matches what the guest picked (US1
    review, NIT 2).
  - The API validates every submit with them.
  - **With script**, the client filters the options with the same functions. It gets the code's
    window from `benefits/me` and the hours from the cached business payload.
  - **Without script**, the cached page lists the next 14 open days and that week's times. The API
    refuses dates outside the code window with the «Hasta el {fecha}» message.
- **Rationale**: one implementation for both ends, and the cached HTML stays the same for every
  stay.

## D5. When a booking needs an answer, and when it is over

- **Decision**: two instants stored at insert, both recomputed when a proposal is accepted:
  - `answer_by`: the booking time when the time is asked. Without a time, the first opening of
    that day.
  - `over_at`: the booking time when the time is asked. Without a time, the last closing of that
    day.
  - Changing the hours later doesn't move existing bookings (spec edge case).
- **Rationale**:
  - The tick and the lists compare one column each.
  - A date-only booking can't be «Sin confirmar» at midnight before the day starts, and it can't
    be «Pasada» before the business closes.

## D6. Statuses and transitions

- **Decision**:
  - `BOOKING_TRANSITIONS` in the domain lists the allowed moves (data model). Every write is a
    conditional `UPDATE … WHERE id = $1 AND status = ANY($allowed) RETURNING`.
  - Zero rows answers 409 `already_answered` with `current`, the booking's status, so the first
    answer wins (FR-015). ProblemDetails are flat, so the panel reloads the booking for the rest.
  - The trigger `booking_guard` refuses any other move.
  - The trigger `booking_log` writes a `booking_event` row with the actor (`guest`, `access`,
    `system`) taken from the transaction settings `app.booking_actor` and
    `app.business_access_id`.
- **Rationale**: the race rule and the audit trail live in one place, below every caller.

## D7. «Sin confirmar» on time

- **Decision**:
  - A per-minute pg-boss job `booking-tick` (queue in `JOB_QUEUES`, singleton like
    `service-request-tick`) moves `pending` and `proposed` bookings whose `answer_by` has passed to
    `unconfirmed`, as the system.
  - Reads also treat a pending or proposed booking past `answer_by` as unconfirmed, so nobody sees
    it as answerable in the minute before the tick.
- **Rationale**: SC-005 (within 1 minute), with the same pattern as extras requests.

## D8. Ties to purchases

- **Decision**:
  - `code_validation` gains `booking_id` (nullable, `ON DELETE SET NULL`). It is set:
    - by «Vinieron: registrar», which records a validation of the booking's code for its business;
    - by a till validation when the code has a `confirmed` or `no_show` booking at that business on
      the business-local day (FR-023, FR-024). The result shows «Reserva aquí: hoy {hora}».
  - An `AFTER INSERT` trigger on `purchase`: if its validation has a `booking_id`, the booking gets
    `purchase_id` and the status `came`.
  - Cancelling that purchase (029's `cancelled_at`) puts the booking back to the status it had
    before `came`, using the last event, and clears `purchase_id`.
  - `booking.purchase_id` is `ON DELETE RESTRICT`: purchases are never deleted (US1 review). When a
    booking is deleted after 12 months, the purchase is untouched and only the link goes (FR-032).
- **Rationale**: one path for every way a booking turns into a purchase. The purchase form of 029
  is unchanged.
- **After the code ends (R2)**:
  - «Vinieron: registrar» after the code's end, within 24 hours of `over_at` and only for a
    confirmed booking, records the validation with the new result `booking`.
  - `PurchasesService.register` accepts `valid` or `booking`.
  - The check `code_validation_offer_when_valid` allows the offer on both.
  - SEC-23 names the exception in `docs/architecture/security.md`.
  - After the 24 hours, «Vinieron: registrar» answers 409 `code_ended`.
  - The window is a cap (auditor, S1 at `cd14a5f`): the purchase of a `booking` validation must
    also land before `over_at` + 24 hours, however late the validation was recorded.
  - The database holds the exception (S2): `code_validation_booking_check` takes a `booking` result
    only for a confirmed booking of the same business and code whose `over_at` passed less than 24
    hours ago, and a `booking_id` only on a `valid` or `booking` result. One visit records one
    validation: `visit` locks the booking's row before it looks for one to answer again (S3).

## D9. When the code or the business ends

- **Decision**: two triggers in `0055`.
  - `AFTER UPDATE OF revoked_at ON benefit_code`: when `revoked_at` becomes set, open bookings
    (pending, proposed, confirmed and not yet over) become `cancelled` with reason `stay_changed`.
  - `AFTER UPDATE OF status ON business`: when the status becomes `out`, the same with reason
    `business_out`.
  - Turning `booking_enabled` off changes nothing that exists.
- **Rationale**: revocation already happens in database triggers (0050), and `out` is set in one
  admin service. A trigger covers both without touching their callers.

## D10. Limits

- **Decision**: `BOOKING_LIMITS` in `packages/domain/src/bookings/limits.ts`.
  - **Rate limits (settled, SEC-31)**:
    - creating: 10 per stay per hour and 30 per hashed address per hour;
    - opening booking links: 30 per access per 10 minutes and 60 per hashed address per 10 minutes;
    - panel answers: 60 per access per 10 minutes.
  - **No per-code cap (R3, «Sin límite»)**: no count of open bookings per code or per business
    per day. The rate limits above are the only limits.
  - Note length: up to 300 characters, trimmed. Party size: 1 to 20.
- **Rationale**: the rate limits stop a flood from one stay or one address; the founder chose no
  business-rule cap.

## D11. Repeat submits

- **Decision**: a submit identical to one made in the last 60 seconds for the same code and
  business (same date, time, people and note) answers 200 with that booking and its rebuilt link
  (D1), instead of creating another.
- **Rationale**: FR-006, and a double tap on «Abrir WhatsApp» (spec edge case). Extras requests
  answer 409 `duplicate`; bookings can't, because the guest still needs the link.

## D12. The guest's list

- **Decision**:
  - `GET /api/v1/guest/bookings?publicId=` (stay link only, `no-store`) returns the stay's
    bookings with the business name, the guest-facing status and its reason.
  - One guide component renders the bookings and their statuses.
  - Placement (R5): where the Extras tab exists, the bookings merge with host requests by time
    under «Mis pedidos y reservas»; in a house without extras, the bookings alone render in
    Benefits as «Mis reservas».
  - The Extras route keeps redirecting home when the house has no extras.
- **Rationale**: one endpoint and one component serve both places.

## D13. The message

- **Decision**:
  - `bookingMessage(lang, facts)` in `packages/domain/src/bookings/message.ts` writes the text in
    Spanish or English: business name, date, time and people when asked, the note, the code, and
    the booking link.
  - `bookingWhatsAppUrl(digits, text)` wraps the existing `whatsAppUrl`.
  - A unit test asserts that the facts type has no field for a name, a stay, a house or a guide
    link, and that the text never contains the guide's host.
- **Rationale**: SC-003 and AC-SEC-006 are checked where the text is made.

## D14. Row-level security

- **Decision**: `0055_bookings_rls.sql`, following `0052`.
  - **booking**:
    - ENABLE and FORCE;
    - `_system` for the guest API's system handle, which creates, lists and cancels after the
      stay-link check, as missing-purchase reports do;
    - `_business_read` and `_business_update` with `business_id = app_current_business_id()`;
    - `_staff_read` with `app_is_staff()`.
    - Column grants: the app role reads every column. It updates only `status`, `proposed_date`,
      `proposed_time`, `answer_by`, `over_at`, `answered_at` and `answered_by_access_id`.
  - **booking_event**: the same read policies. Inserts only from the `booking_log` trigger
    (`SECURITY DEFINER`), with no insert grant.
  - **Hosts**: no policy, so no rows.
- **Rationale**: SEC-28, with the 029 business context unchanged.

## D15. Retention and logs

- **Decision**:
  - The daily `retention` job deletes bookings whose date is more than 12 months ago; their events
    go with them through `ON DELETE CASCADE`.
  - The note never reaches a log line, a trace attribute, an analytics event or the assistant's
    context. Log lines carry booking, business and access ids only.
  - A test greps the API's captured logs in the booking flow for the note and the code.
- **Rationale**: FR-032 and the retention row for bookings in `docs/architecture/security.md`.

## D16. The booking pages' referrer policy (found in the e2e of T022)

- **Decision**: the booking page and a business page that carries the booking sheet send
  `Referrer-Policy: same-origin`, with a matching `<meta name="referrer">`. Every other guide page
  keeps `no-referrer` (004 R15).
- **Rationale**:
  - Chrome sends `Origin: null` with a form post from a `no-referrer` page. The API's global origin
    hook then refuses the no-script booking with 403. The script's JSON submit is a fetch and is not
    affected.
  - With `same-origin`, the form post carries the guide's origin. Cross-origin requests (WhatsApp
    after the redirect, the Google map frame, the media origin) still get no referrer, so SEC-02 and
    SEC-11 hold.
  - The origin check stays the one global hook.
- **Alternatives**: accepting `Origin: null` with `Sec-Fetch-Site: same-origin` on the booking
  route. It was rejected because it adds a second origin rule to the API for one page.

## D17. The actor of a move (US1 review, S3)

- **Decision**: `booking_guard` decides the actor once, with invoker rights, and stamps it in
  `booking.moved_by` on the creation and on every status move. A same-status write keeps the last
  value, and no request can set it. `booking_log` copies `moved_by` into the event.
- **Rationale**:
  - The log is `SECURITY DEFINER`, so inside it `current_user` is always the owner. It used to read
    `current_setting('role')`, while the guard reads `current_user`.
  - They disagree when a `SECURITY DEFINER` function moves a booking inside an app transaction, as
    T051's triggers will. The guard said `system`. The log said `access`, with no access id for a
    host, so `booking_event_access_matches` rolled back the host's change.
  - A column is per row, so neither a multi-row update nor a nested statement can mix actors up.
- **Alternatives**: a transaction-local setting written by the guard. It was rejected because a
  later trigger on `booking` could run a nested move between a row's guard and its log.

## D18. Free text sent to WhatsApp (US1 review, S2)

- **Decision**: the note refuses control characters (C0 except the line break, DEL, C1) and the
  bidi controls U+202A–U+202E and U+2066–U+2069 with 422 `validation_failed`, field `note`, message
  `unsafe_characters`. A form post's `\r\n` reads as `\n`.
- **Rationale**: V-05. Nobody can hide or reorder what the business reads, and PostgreSQL never
  gets a NUL, which it refuses with a 500. The extras note has the same gap from 026; it is on the
  phase-3 list.
