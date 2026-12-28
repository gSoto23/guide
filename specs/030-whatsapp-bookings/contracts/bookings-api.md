# Bookings API

Shapes live in `packages/contracts/src/bookings.ts` (zod for inputs, TypeScript for views). Every
response with booking data sends `Cache-Control: no-store`. Errors are problem details with a
`code`, as elsewhere in the API. Dates are `YYYY-MM-DD` and times `HH:MM`, in the business's time
zone.

## Views

```ts
type BookingGuestStatus =
  | "pending" | "proposed" | "confirmed" | "past" | "came"
  | "declined" | "unconfirmed" | "cancelled";

interface GuestBookingView {
  id: string;
  businessId: string;
  businessName: string;
  date: string;
  time: string | null;
  party: number | null;
  status: BookingGuestStatus;          // data-model "Guest-facing status"
  reason: "no_space" | "guest" | "stay_changed" | "business_out" | null;
  proposal: { date: string; time: string | null } | null;
  createdAt: string;
  actions: ("accept" | "decline" | "cancel")[];   // what the guest may do now (R1)
}

interface ProviderBookingRow {
  id: string;
  date: string;
  time: string | null;
  party: number | null;
  status: "pending" | "proposed" | "confirmed" | "unconfirmed" | "declined"
        | "cancelled" | "came" | "no_show";
  past: boolean;                       // confirmed and past over_at with no purchase
  arrivedAt: string;                   // created_at
  proposal: { date: string; time: string | null } | null;  // «Propuesta: 1:00 p. m.» in the list
}

interface ProviderBookingView extends ProviderBookingRow {
  note: string | null;
  code: string;                        // the 8 symbols, as on the validation result
  codeValidUntil: string;
  reason: string | null;
  answeredAt: string | null;
  actions: ("confirm" | "propose" | "decline" | "no_show" | "visit")[];
  asks: { time: boolean; party: boolean };
}
```

No view has a field for the guest's name, number, stay, house, guide link or stay link.

## Guest routes (`v1/guest`, the stay-link session cookie)

*Since 2026-12-27 these routes take the Benefits gate: a stay session from its start to the end of
checkout + 30, after the guide's stay window too
([ADR-0017](../../../docs/architecture/adr/0017-two-access-windows-on-a-stay-link.md)).*

### `GET guides/:publicId/benefits/businesses/:businessId` (changed)

`GuestBenefitsBusiness` gains `booking: { asksTime: boolean; asksParty: boolean; timeZone: string }
| null`. It is null when bookings are off or the business is `out`. `timeZone` is the business's
(its country's first zone), for the guide's days and times. The WhatsApp number is never sent to the
guide. The response stays cacheable: it holds nothing per stay.

### `POST bookings`

- **Body** (JSON, or urlencoded from the no-script page):
  `{ publicId, businessId, date, time?, party?, note? }`.
  - `time` is required exactly when the business asks the time; `party` (1–20) exactly when it asks
    the number of people.
  - `note` is trimmed, up to 300 characters, with a form post's `\r\n` read as `\n`. Control and
    bidi characters get 422 with the field message `unsafe_characters` (research D18).
- **Checks, in order**:
  1. the stay-link session for `publicId`;
  2. rate limits (research D10);
  3. the business takes bookings and is not `out`;
  4. the stay's code is valid and in its country;
  5. the date and time (research D4): from today in the business's time zone to the code's last day
     (checkout + 30), before arrival too (amended 2026-12-27; the check-in day was the first day);
  6. a repeat within 60 seconds (research D11).
- **201** (200 for a repeat): `{ booking: GuestBookingView, whatsappUrl: string }`. Urlencoded
  answers 303 to `whatsappUrl`.
- **Errors**:
  - 401 `no_session`;
  - 403 `not_stay_link`;
  - 404 `not_found` (no such business, or bookings off);
  - 409 `code_not_valid`, `date_outside_code`, `closed_then`, `too_soon`;
  - 422 for the body;
  - 429 `rate_limited`;
  - 415 `unsupported_media_type` for a form post to any other route.
  - Urlencoded refusals answer 303 to the booking page with `?error={code}`, when the posted
    `publicId` and `businessId` are well formed; otherwise the refusal answers as JSON.
  - `date_outside_code` carries `lastDay`, for «Hasta el {fecha}»; the form's 303 adds it as
    `&until={lastDay}`.
- `Origin` must be the guide's origin: the API's global origin hook answers 403 `forbidden`
  otherwise, as on every guest route.

### The guide's side (no API route)

- G5 carries «Reservar por WhatsApp», a link to `/g/{publicId}/{lang}/benefits/{businessId}/book`
  that opens the booking sheet with the script. G9 is that page without it. Both are the property
  link's view and shared-cacheable (`s-maxage=60`): the stay link's script narrows the dates and
  times to its code and shows the stay-link note on the property link.
- Pages with the booking form send `form-action 'self' https://wa.me https://api.whatsapp.com`,
  since the form's 303 goes to `wa.me`, which goes on to api.whatsapp.com. They also send
  `Referrer-Policy: same-origin`, so the form post carries the guide's origin (research D16).
  Other pages keep `form-action 'self'` and `no-referrer`.
- The script opens only an address that starts with `https://wa.me/`.

### `GET bookings?publicId=`

The stay's bookings, newest first: `GuestBookingView[]`. 401 and 403 as above. The property link
gets 403 `not_stay_link`, and the guide shows no bookings.

### `POST bookings/:bookingId/accept`, `…/decline`, `…/cancel` (R1)

- `{ publicId }` in the body. Each answers the updated `GuestBookingView`.
- `actions` in the view lists what applies now: `accept`, `decline` and `cancel` on a proposal
  before its `answer_by`; `cancel` on a pending booking before `answer_by` and on a confirmed one
  before `over_at`; nothing otherwise. The guide offers «Aceptar {hora}» and «No me sirve» on a
  proposal, and «Cancelar reserva» on the others.
- Accepting moves `local_date` and `local_time` to the proposal; `answer_by` and `over_at` are
  already the proposal's.
- 404 for a booking of another stay, an id that isn't a UUID, or another action name.
- 409 `already_answered` with `current` (what the guest now sees) when the booking moved first, or
  `too_late` when the guest now sees «Sin confirmar» or «Pasada».

## Provider routes (`v1/provider`, a signed-in business access)

All go through `ProviderAccessGuard` and the RLS business context of spec 029. A booking of another
business answers 404, like a missing one. Answers are limited to 60 per access per 10 minutes.

| Route | Does | Answers |
|---|---|---|
| `GET booking-links/:token` | Resolves the link (research D1, D2); limited per access and per address | 200 `{ businessId, bookingId }`; 404 for a bad token or another business; 429 |
| `GET businesses/:businessId/bookings?view=answer\|upcoming\|past` | One panel list (data model) | 200 `{ items: ProviderBookingRow[], counts: { answer, upcoming, past } }` |
| `GET businesses/:businessId/bookings/:bookingId` | The booking page | 200 `ProviderBookingView` |
| `POST …/:bookingId/confirm` | `pending` → `confirmed` | 200 view; 409 `already_answered` (with `current`) or `too_late` |
| `POST …/:bookingId/propose` `{ date, time? }` | `pending` → `proposed`; the date from today (business's time zone) to the code's last day, before the guest arrives too (amended 2026-12-27), and the business open, with the guest's checks | 200 view; 422 when the time is missing or not asked; 409 as above, or `date_outside_code` (with `lastDay`), `closed_then` or `too_soon` |
| `POST …/:bookingId/decline` | `pending` → `declined` (`no_space`) | 200 view; 409 as above |
| `POST …/:bookingId/no-show` | `confirmed`, past → `no_show` | 200 view; 409 `not_over` or `already_answered` |
| `POST …/:bookingId/visit` | «Vinieron: registrar»: records a validation of the booking's code with `booking_id` (`valid`, or `booking` when the code ended, R2), or answers the one already made for it that can still be registered; the client opens `…/validate/{code}/purchase?v={validationId}` | 201 `{ validationId, code }`; 409 `not_over`, `already_registered` (the booking came), `already_answered` with `current` (not confirmed), `code_ended` (24 hours after the booking's time, or a code that is neither valid nor ended, such as a revoked one) |

An answer is a conditional update: it lands only on a booking the access may move and only while
`now() < answer_by`. When nothing changed, the booking past its time answers `too_late`, whether
or not the tick has made it `unconfirmed` yet; otherwise
`already_answered` carries `current`, the booking's panel status (ProblemDetails are flat, so the
409 carries no view), and the panel reloads the booking. A business `out` of the network gets 409
`business_out` before any answer.

**Changed routes**:
- `GET businesses/:businessId` (`ProviderBusiness`) gains `bookingsToAnswer: number` for the tab
  count, and `takesBookings: boolean`.
- `POST businesses/:businessId/validations`: the validation view gains
  `booking: { bookingId: string; date: string; time: string | null } | null` when the code has a
  `confirmed` or `no_show` booking at this business today («Reserva aquí: hoy {hora}»). The
  validation row gets its `booking_id`. `GET …/validations/:id` shows the tied booking too,
  including the one «Vinieron: registrar» came from.
- The validation `result` gains `booking` (R2). A `booking` validation shows its `lastDay`, place
  and offer, registers like a valid one (`POST …/invoice-photos`, `POST …/purchases`, and Compras
  lists it as waiting), and never redeems.
- `ProviderBookingView.actions`: `visit` and `no_show` on a confirmed booking past its time with
  no purchase; `visit` only for 24 hours after the time.

## Admin (`v1/admin`, R4)

`GET businesses/:id` (`BusinessDetail`): `booking` gains `confirmedWithoutPurchaseThisMonth:
number`, the audit signal's count for this month (data model, FR-025). The portal shows it in the
booking card: «N reservas confirmadas sin compra este mes.»

## Role matrix

Each cell is tested at the API (SC-004). "404" means the same answer as a missing booking.

| Action | Stay-link guest | Property-link guest | Owner of A | Cashier of A | Access of B | Host member | Staff | Signed out |
|---|---|---|---|---|---|---|---|---|
| Create a booking at A | ✓ (own stay) | 403 `not_stay_link` | 401 | 401 | 401 | 401 | 401 | 401 |
| List bookings (guest) | ✓ own stay only | 403 | 401 | 401 | 401 | 401 | 401 | 401 |
| Accept, decline or cancel (guest) (R1) | ✓ own stay only | 403 | 401 | 401 | 401 | 401 | 401 | 401 |
| Resolve `/r/{token}` of A | 401 | 401 | ✓ | ✓ | 404 | 404 | 404 | 401 |
| Read A's lists and bookings | 401 | 401 | ✓ | ✓ | 404 | 404 | 404 | 401 |
| Confirm, propose, decline, no-show at A | 401 | 401 | ✓ | ✓ | 404 | 404 | 404 | 401 |
| «Vinieron: registrar» at A | 401 | 401 | ✓ | ✓ | 404 | 404 | 404 | 401 |
| A's count in A2 (R4) | 401 | 401 | 404 | 404 | 404 | 404 | ✓ | 401 |
| Read bookings in the database | own stay, through the API only | none | own business | own business | none | none | read all | none |

Guest routes answer 401 `no_session` without a guest cookie; panel and admin routes answer 401
without a session. A guest cookie gives nothing on panel routes, and a panel session gives nothing
on guest routes.
