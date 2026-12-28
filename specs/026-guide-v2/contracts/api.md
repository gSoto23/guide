# API contracts: Guide v2

Paths are under `/api/v1`. Errors use the existing problem format (`type`, `title`, `status`,
`code`). Schemas live in `packages/contracts`; field limits are in [data-model.md](../data-model.md).

## Portal (members)

### `GET /workspaces/:ws/properties/:id/house`

Capability: property read (any member). Returns `HouseData`:

```ts
{
  checkInTime: "15:00"; checkoutTime: "11:00"; timeZone: string;
  wifi: { network: string | null; password: { fieldId: string; set: boolean; public: boolean } | null };
  accessMethod: "keybox" | "gate" | "gate_keybox" | "in_person" | "reception" | null;
  codes: { gate: { fieldId: string; set: boolean } | null; lockbox: { fieldId: string; set: boolean } | null };
  missingCodes: ("gate" | "lockbox")[];          // required by the method but not set
  checkInNote: string | null;
  address: { districtCode: string | null; otrasSenas: string; postalCode: string | null; printed: string; copyLine: string };
  pin: { latitude: number; longitude: number } | null;
  healthCenter: { name: string; phone: string | null; hours: string | null; pin: { latitude: number; longitude: number } | null } | null;
  savedCodes: { slot: "gate_code" | "lockbox_code" | "wifi_password"; count: number }[]; // spec 044
  version: string;                                // property updated_at, for optimistic saves
}
```

*Spec 044 FR-B07:* `savedCodes` lists the empty slots that have protected fields of their kind
saved outside the slots, and how many. With one, the page offers «Usarlo en la llegada»
(`POST …/house/code/saved`); with several, it links to «Campos protegidos». Field ids never
travel.

Code values are never returned. The portal shows them through today's locked-field reveal
(`POST …/locked-fields/:fieldId/reveal`, with step-up; not available to «Invitado»).

### `PUT /workspaces/:ws/properties/:id/house`

Capability `properties.manage`. Step-up and MFA (as locked-field writes) are required when the body
sets `gateCode`, `lockboxCode` or `wifi.password.value`.

Body, all fields at once (the form saves the page):

```ts
{
  version: string;
  checkInTime; checkoutTime;
  wifi: { network: string | null; password?: { value?: string; public: boolean } };
  accessMethod: … | null;
  gateCode?: string | null;      // write-only; null deletes; omitted keeps
  lockboxCode?: string | null;
  checkInNote: string | null;
  address: { districtCode: string | null; otrasSenas: string; postalCode: string | null };
  pin: { latitude; longitude } | null;
  healthCenter: { name; phone; hours; pin } | null;
}
```

Response: `HouseData` plus `warnings: { noteHasCode: boolean }`. The note is compared with the
property's codes in memory; the code itself is never echoed.

Errors:
- `400` with field errors (`fieldErrors`, as the facts form uses);
- `409 version_conflict`;
- `422 unknown_district`;
- `403 step_up_required` (existing).

Codes are stored as `restricted_value` rows (kinds `gate_code`, `lockbox_code`, `wifi_password`,
`source=host`, section `arrival`), and the property's designated field ids point to them.

### `POST /workspaces/:ws/properties/:id/house/code` (spec 044 FR-B05)

The interview's gate code, key box code or Wi-Fi, written into the house's slot. Capability
`restricted.reveal` with step-up and MFA (as locked-field writes), and `properties.manage`; anyone
else gets `404 not_found`.

Body: `{ slot: "gate_code" | "lockbox_code", value }` or
`{ slot: "wifi_password", network, value? }` (value 1–200; network 1–64; an omitted Wi-Fi value
keeps the saved password, and `422 validation_failed` with `fields.value: ["required"]` when there
is none). The property row is locked (`FOR UPDATE`) and the slot's designated field read: it is
updated if there is one, otherwise a field is created and designated in the same transaction, so
two saves never make two fields. No field id comes from the client. A new Wi-Fi password is
private; the write never changes whether a password is public.

The access method is set only when it is empty, from the slot (`gate` or `keybox`); a gate code
with `keybox`, or a key box code with `gate`, makes it `gate_keybox`; any other method («en
persona», «recepción», `gate_keybox`) stays. Logs `restricted_value.added` or `.changed` and
`restricted_value.designated` (the field and the slot, never the value). The value never enters the
interview's answer, its job, the model, the session state or a log.

Response `{ slot, accessMethod, warnings: { noteHasCode } }`; never the value.

### `POST /workspaces/:ws/properties/:id/house/code/saved` (spec 044 FR-B07)

«Usarlo en la llegada»: the same guards. Body `{ slot }`. When the slot is empty and exactly one
protected field of its kind is saved outside the slots, the server designates that one (the access
method follows the rule above) and answers as above; otherwise `409 conflict`.

### `POST /workspaces/:ws/properties` (create blank, changed)

Accepts the optional `address.districtCode` and `pin` above. With a district, `city`, `region`
and the default postal code are written by the API.

### `POST /maps/link`

Any signed-in member. Rate limit: 30 a minute per user.

Body `{ text: string ≤ 2000 }`. The reply is one of:
- `200 { latitude, longitude, source: "coordinates" | "google" | "waze" }`;
- `422 link_without_point` (spec 044 FR-B06): a Google link, or the one redirect of a shared short
  link, that names a place (by name or `ftid`) but carries no point. No further redirect and no
  billed lookup; the portal asks the host to tap the map instead;
- `422 link_not_understood`.

See research R9 for the formats read and the one redirect allowed.

### `GET`/`PUT /workspaces/:ws/contact`

- **GET:** any member. Returns `{ whatsappNumber, whatsappEnabled, email, emailEnabled, urgentPhone, version }`;
  a workspace without a row returns the defaults.
- **PUT:** capability `workspace.settings`, with the same body and `version`. It returns the saved
  row.
- **Errors:** `422 validation_failed` with `fields` keyed by `whatsappNumber`, `email` or
  `urgentPhone`, holding `invalid_phone`, a format message for the email, or
  `channel_without_value` (a switch on without its number or email); `409 version_conflict`.
- Phones are stored as digits (8–15), with `506` added to an 8-digit Costa Rica number; the email
  is stored in lowercase. The first save sends `version: 0`.

### Service requests (changed)

- `POST /service-requests/:id/confirm` is unchanged; the portal labels it «Aprobar».
- `POST /service-requests/:id/decline` (and `/cancel`): `reasonCode` is required, and
  `reasonText` (1–200) is required when `reasonCode = other`; otherwise `422 validation_failed`
  with `fields.reasonCode` or `fields.reasonText`.
- List items add `channel: "whatsapp" | "email" | null`.

### Guide items (changed)

- Item create and update accept `kind: "step" | "document"` with their texts (data model).
- The media upload accepts `kind: "document"` (PDF, ≤ 10 MB).
- Saving a `step` or `text` item in the `arrival` section returns the existing `codeWarning`
  when the text contains a code of that property.

### CSV import (changed)

- **Template:** gains the columns of research R13.
- **Review:** each row gains `code: "ready" | "created_without_code" | "not_needed"`, plus problems
  `unknown_district` and `link_not_understood` that do not block creation.
- **Error file:** `gateCode` and `lockboxCode` are always empty.

## Guest

### `GET /guest/guides/:publicId` (changed, public, CDN-cached)

`GuestGuide` adds:

```ts
checkIn: {
  rows: { method: "keybox" | "gate" | "in_person" | "reception"; fieldId: string | null }[];  // fieldId only for a set code
  note: string | null;
  stepsSectionId: string | null;               // the arrival block, when it has steps
};
wifi: { network: string | null; fieldId: string | null; password: string | null /* public value only */ };
address: { printed: string; copyLine: string } | null;
map: { plusCode: string | null; googleUrl: string; wazeUrl: string; uberUrl: string | null } | null;
healthCenter: { name; hours: string | null; phone: string | null; distanceKm: number | null; directionsUrl: string | null } | null;
contact: { whatsapp: string | null; email: string | null; urgentPhone: string | null };
blocks: { id; kind; title; photo: { url; smallUrl: string | null; alt: "" } | null }[];
```

- The times stay in `facts.checkInTime` and `facts.checkoutTime`; `facts.address` becomes the copy
  line. The guide builds every page link from the ids.
- `wifi.fieldId` is the public password's field, or the designated password's field for the stay
  link's reveal.

- `plusCode` is set when the house has a pin. The guide builds the Embed URL from it and its own
  stage key (research R6), so the API holds no Maps key.
- No code value appears anywhere in this response (AC-SEC-001).
- `guide.lockedFields` keeps today's shape.

### `GET /guest/session` (changed)

Adds `channel: "airbnb" | "booking" | "vrbo" | "direct"` in the `before` and `inside` states only.

### `POST /guest/reveals` (changed)

Accepts a `fieldId` that the snapshot references, or that the property designates for the card.
The other errors are unchanged: `no_session`, `not_in_window`, `verification_required`,
`unavailable`, `429`.

### `POST /guest/extras/requests` (changed)

- **Body:** today's strict body plus `channel: "whatsapp" | "email"`, which must be a channel the
  host enabled.
- **Response:** adds `channelUrl`, the `wa.me` or `mailto:` link built on the server. Its text
  names the house, the extra, the date and time and the note. It holds no code and no stay link;
  a note that contains a stored code is replaced (plan, Security considerations).
- **New error:** `422 channel_unavailable`.

### `GET /guest/extras/requests` (changed)

Items add:
- `channel`;
- `channelUrl`, to reopen WhatsApp or the email app, for a waiting request whose channel is still
  on (else null).

The decline reason stays in `reasonCode` and `reasonText`; the guide shows the code's label and
the host's text.
