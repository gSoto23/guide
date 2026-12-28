# API contract: Benefits code and points

Shapes live in `packages/contracts/src/benefits.ts` (new) and the files named below. Errors use the
existing problem format (`application/problem+json` with `code`). Dates are `YYYY-MM-DD` in the
property's time zone; instants are ISO 8601 UTC. Money is whole colones.

## Shared shapes

```ts
type QrData = { size: number; path: string };          // SVG path, ^[MhvVHz0-9 ]+$ (research R8)
type CodeState =
  | { state: "active"; code: string; validUntil: string; qr: QrData }
  | { state: "expired"; validUntil: string }            // «Venció el …» (stay link only)
  | { state: "none" };                                  // no code yet: «Tu código aparecerá aquí…»
```

*Amended 2026-12-27 (FR-003):* a code is active from its creation to the end of checkout + 30
(`validUntil`), so the `upcoming` state («Tu código aparece durante tu estadía», with `validFrom`)
is gone. A copy the guide kept offline before then may still say `upcoming`; the guide draws
nothing for it until the API answers.

The QR encodes `{PANEL_ORIGIN}/v/{code}`; `PANEL_ORIGIN` is the portal origin until spec 029.

## Guest (public, `GuestInterceptor`: 120 requests per minute per IP)

### `GET /api/v1/guest/guides/:publicId?lang=` (changed)

`GuestGuide` gains:

```ts
benefits: { propertyLinkCode: CodeState } | null
```

*Since spec 040 the field is `benefits: { code: CodeState } | null`, the session stay's own code,
and the guide carries `access: "stay" | "house"`. Amended 2026-12-27
([ADR-0017](../../../docs/architecture/adr/0017-two-access-windows-on-a-stay-link.md)):*
`access` gains `"benefits"`, for a stay session whose stay window closed while its Benefits still
work (to the end of checkout + 30). The answer is then the house view (`access: "house"`'s fields)
plus `benefits` with the stay's own code, and nothing else of the guide.

`null` when the property has no pin or no country, or no business in its country is in the network
(`active` or `warned`) with a current offer (FR-009, Q12). `propertyLinkCode` is never `expired`
(research R9). Cache as today: `public, max-age=0, s-maxage=60, stale-if-error=86400`.

### `GET /api/v1/guest/guides/:publicId/benefits?lang=&scope=&category=&page=`

Query (strict, `422` otherwise): `scope` = `10` (default) | `25` | `50` | `100` | `country`;
`category` = `food` | `tours` | `souvenirs` (absent = «Todos»); `page` = 1…50 (default 1, only
read with a category).

```ts
type Card = {
  id: string;
  name: string;
  category: "food" | "tours" | "souvenirs";
  offer: { text: string; condition: string | null };   // in `lang`, falling back to Spanish
  distanceMeters: number | null;                         // from the house's pin; null without the business's pin
  photo: { url: string; alt: string } | null;            // guest network media route
};
{
  propertyLinkCode: CodeState;
  scope: 10 | 25 | 50 | 100 | "country";
  category: "food" | "tours" | "souvenirs" | null;
  groups: Array<{ category; total: number; businesses: Card[] }>; // nearest first, then by name
  page: number;
  hasMore: boolean;
  nextRadius: 25 | 50 | 100 | null;                      // the chip after this one, for the empty message
}
```

- Businesses are those of the house's country in the network with a current offer. With a radius,
  only those whose pin is within it (a bounding box on `(country, latitude, longitude)`, then the
  exact distance); with `country`, all of them, those without a pin last (FR-011a, FR-013).
- Under «Todos», each category with businesses in the scope, at most 6 each, and `total` for «Ver
  los N de …»; in one category, 24 per page and `hasMore` for «Ver más» (FR-011b).
- An empty scope returns `groups: []`; the page links to `nextRadius` and to the country.
- `404 not_found` when `benefits` would be `null`; the guide redirects home.
- Same cache as the guide.

### `GET /api/v1/guest/guides/:publicId/benefits/businesses/:businessId?lang=`

```ts
{
  id; name; category; offer; distanceMeters;
  photos: Array<{ url: string; alt: string }>;            // up to 6, in order
  openNow: boolean | null;                                // null without hours
  hours: BusinessHours;                                   // spec 027 shape
  address: string | null;                                 // Costa Rica order, null without one
  pin: { latitude: number; longitude: number } | null;
  links: { instagram: string | null; tiktok: string | null; directions: string | null }; // null without pin or address
  souvenirs: Array<{ id; name; points: number; photo: { url; alt } | null }> | null; // shops only, active
  propertyLinkCode: CodeState;
}
```

- `404 not_found` when the business is out of the network, in another country, without a current
  offer, or Benefits is hidden. Same cache. Distance plays no part: a link from «Todo el país» works.

### `GET /api/v1/guest/media/network/:imageId/:variant`

`302` to a signed media URL for a `ready` image of a business in the network or of an active
souvenir; `404` otherwise. `variant`: `small` | `large`.

### `GET /api/v1/guest/session?publicId=` (changed 2026-12-27, ADR-0017)

`GuestSession` (spec 004) gains `benefitsUntil?: string`: the last day this stay's Benefits work
(checkout + 30), present while they do. After the stay window closes, `state` is `ended`, the
answer carries `benefitsUntil` and the property's `timeZone` but no `stay` dates, and the guide
shows Benefits only with «Tu estadía ya terminó. Tus descuentos siguen activos hasta el {fecha}.»

### Benefits routes and the Benefits window (2026-12-27, ADR-0017)

The list, a business, `benefits/me`, `missing-purchases` and the booking routes (spec 030) accept a
stay session from its start (before arrival too) to the end of checkout + 30 in the property's time
zone, with the link and the stay active (`GuestSessions.benefitsAccess`). Every other guest route
keeps the stay-window gate (`GuestSessions.access`). The public example stay's Benefits close with
its guide window.

### `GET /api/v1/guest/benefits/me?publicId=` (stay-link session)

```ts
{
  code: CodeState;                       // the session's stay; may be "expired"
  points: {
    balance: number;                     // ≥ 0
    entries: Array<{ id; kind: "purchase" | "redemption"; points: number; createdAt: string;
                     businessName: string | null; amountCrc: number | null }>; // newest first, ≤ 100
  };
  canReport: boolean;                    // code valid now and fewer than 20 reports
  businesses: Array<{ id: string; name: string }>; // the report sheet: the 100 nearest network businesses in the house's country
}
```

- `401 no_session` without a guest session cookie, `403 not_stay_link` for a session that is not a
  stay link of this guide; `Cache-Control: no-store`. Entries carry `businessName`/`amountCrc` once
  spec 029 links purchases; until then they are `null`.

### `POST /api/v1/guest/benefits/missing-purchases` (stay-link session)

Request (strict):

```ts
{ publicId: string; businessId: string; purchaseDate: string; approxAmountCrc: number; note?: string }
```

- `201 { id }`.
- `422 validation_failed` with `fields`: `business_not_in_network` (out of the network or in
  another country), `date_outside_code` (before the day the code was created, or after its last
  day; amended 2026-12-27, the check-in day before), `date_in_future`, `amount_out_of_range`,
  `note_too_long`.
- `409 code_not_valid` when the code is not valid now.
- `429 rate_limited` (5 per code per 24 h; `retryAfterSeconds`) or `429 report_limit` (20 per code).
- `401` / `403` as above. Same-origin check as the existing guest POSTs.

## Host portal (request RLS transaction)

### `GET /api/v1/workspaces/:ws/stays/:stayId` (changed, `StayOverview`)

Gains:

```ts
benefitCode:
  | { code: string; state: "active" | "expired" | "revoked"; validUntil: string } // checkout + 30
  | { missing: "no_pin" | "no_country" | "not_a_stay" | "past_stay" };
// no_pin: «Marca la ubicación de la casa»; no_country: outside every zone and the address has no
// country; not_a_stay: a block or duplicate; past_stay: checked out before Benefits started
```

*Amended 2026-12-27:* `upcoming`, `extendedUntil`, `maxExtension` and `canExtend` are gone; an
upcoming stay's code is `active`. Every member gets the same answer.

### ~~`PUT /api/v1/workspaces/:ws/stays/:stayId/benefit-code`~~ (removed 2026-12-27)

The route that set or removed the extension (`{ extendedUntil: string | null }`, owners and admins,
`extension_out_of_range` outside checkout + 1 … checkout + 30) is removed with «Extender». The
`extended_until` column keeps its data but no longer counts.

### `GET /api/v1/workspaces/:ws/properties/:propertyId/benefits`

Served by `apps/api/src/benefits/benefits-host.controller.ts` (with the extension route until
2026-12-27). Any member:

```ts
{
  zone: { name: string } | null;                  // the zone the pin gives; null = codes use the country code
  needsPin: boolean;                              // «Marca la ubicación de la casa»
  needsCountry: boolean;                          // outside every zone and no country
  today: { stayId: string; checkInDate: string; checkoutDate: string; code: string | null } | null;
}
```

### Property create and house data (changed, FR-008a)

- `propertyCreateSchema.pin` (`{ latitude; longitude }`) is required in every country: without it
  `422 validation_failed` with a `fields.pin` entry. Every create route sends it (blank form, from a
  listing, import). The portal checks first and shows «Marca la ubicación de la casa en el mapa».
- `houseDataPutSchema.pin` is required the same way; `null` is refused.
- `districtCode` stays optional, as before this spec.
- Spreadsheet import: a row without a map link or coordinates is a row error (`pin_required`), and an
  unreadable one is a row error (`link_not_understood`); either way the row is not imported. An
  unknown distrito stays a warning (`unknown_district`).

## Admin (spec 027, changed)

- `businessInputSchema` drops `zoneId`. `BusinessDetail` and list rows keep `zone: { id; name } |
  null`, given by the pin; `null` is shown as «Sin zona».
- `GET /api/v1/admin/zones` returns `Array<{ id; slug; name; codePrefix; center: { latitude;
  longitude }; radiusKm }>`; the form shows the zone for the pin as it is placed.
- The `unknown_zone` refusal is removed.

## Authorization matrix

| Endpoint | Signed out | Property link | Stay link | Host agent | Host owner/admin | Other workspace | Staff |
|---|---|---|---|---|---|---|---|
| Guide, benefits list, business, network media | 200 | 200 | 200 | 200 | 200 | 200 | 200 |
| `benefits/me` | 401 | 403 | 200 (own stay) | 401 | 401 | 401 | 401 |
| `missing-purchases` | 401 | 403 | 201 | 401 | 401 | 401 | 401 |
| `GET stays/:id` | 401 | — | — | 200 | 200 | 404 | 404 |
| `GET properties/:id/benefits` | 401 | — | — | 200 | 200 | 404 | 404 |

The `PUT stays/:id/benefit-code` row is gone with the route (2026-12-27). Since 2026-12-27 the stay
link column holds from the session's start to the end of checkout + 30 (ADR-0017).

Guest sessions and host sessions use different cookies; a host cookie never opens `benefits/me`.
