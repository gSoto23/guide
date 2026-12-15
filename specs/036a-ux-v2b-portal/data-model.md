# Data model: UX V2b, part 1 (036a)

No migration and no API contract change.

- **Phone calendar entry** (computed in `apps/portal/lib/calendar.ts` from the month's stays): the
  day, the kind (`arrival`, `departure` or `inHouse` for a stay covering the whole month), the
  stay's id, guest name, house, channel and marks. Departures sort before arrivals on a day.
- **Settings section** (portal constant): key (`assistant`, `plan`, `members`, `account`,
  `security`), its path, its title and description keys, and the roles that see it (Plan and
  Equipo: owners and admins, as the cards today).
- **Device parts** (`packages/domain/src/auth/device.ts`): `{ browser, os }` from a User-Agent, each
  a known name or `null`. The API's stored English label is built from it; the portal formats it
  per language.
- **Session last-active**: the auth session's existing `updatedAt`.
