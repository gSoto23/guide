# Research: 038

## R1. A bar whose destinations never move

- **Decision**: from 1024 px `.bar-row` is a grid, `minmax(0, 1fr) auto minmax(0, 1fr)`. Both sides
  take the same width, so the middle is centred whatever the name or the language. The house's name is
  always the left cell; the back link is drawn twice, in the bar (phones) and above the title
  (`.crumb`, from 1024 px), and CSS shows one.
- **Rationale**: today the left cell holds either the back link and the page's name or the house's
  name, so the middle shifts. One of two links hidden with `display: none` costs about 100 bytes and
  needs no script.
- **Alternatives**: absolute centring (the middle could cover a long name at 1024 px).
- **Follows `--bar-height`** (now 4.5rem from 1024 px): `scroll-padding-top`, the sticky column, the
  language menu and the chat panel, which already read it.
- **The language menu** opened about 190 px left of its button at 1440 px, because its `right` was
  computed from the phone's column width. It uses the page's width from 1024 px.

## R2. Map buttons on the business page

- **Decision**: `GuestBenefitsBusiness.map` has the same shape as the house's links, built by
  `mapLinks(pin, address, name)` in `packages/domain/src/maps`. `links.directions` stays one release
  more, for the guide's earlier version during a deploy. The business page draws `MapLinks`; «Canjear puntos» links to `#business-address`.
- **Nothing about the guest**: the function receives only the business's pin, address and name.
- **ADR-0011** limits the three marks to the house's map, so it gets an amendment: the founder asked
  for them here on 2026-12-16, with the same files, rules and recorded risk.

## R3. Inicio in one read

- **Decision**: `GET /home` grows; the page still makes one request. The queries, each once whatever
  the number of houses: houses with guide and cover; facts; stays that touch today to day 14; the
  first arrival after that per house (`DISTINCT ON`); pending questions grouped, with totals; the
  month's earnings (owners and admins); block scores of the guides shown; covers of the houses shown;
  the month's opens of the houses shown.
- **What a guide is missing** comes from `guide_section.completeness`, kept current by every save.
- **Duplicated stays** (`duplicate_of_id`) are excluded, as Calendario does; Inicio didn't.
- **Alternatives**: three requests (a slower first paint); the live score per guide (about ten
  queries per house).

## R4. The 14 days

- **Decision**: `fourteenDays()` in `packages/domain/src/host` turns a stay into a start column, a
  span and whether each end is cut. The grid is CSS; each stay is a link. The drawing is hidden from
  assistive technology except for the links, and each link's name has the house, the guest and both
  dates, inside a list per house. Arrival and checkout are drawn mid-day, as the picture does with
  whole columns from the arrival day to the checkout day.
- **Ten houses**, then «Ver las N casas en Calendario».

## R5. The chart

- **Decision**: keep the inline SVG and its geometry; drop the dots, add the area and the label of the
  highest day. The drawing is one control, `role="slider"` with the day and its number as its value:
  the arrows, Inicio and Fin move the marked day, and a screen reader says each one. Pointer moves
  pick the nearest day.
- **Rationale**: no library, and no tab stop per day (90 of them). The table stays the full text
  equivalent.
- **Ticks**: 0 and three steps of a round number (0, 20, 40, 60), so the highest day has room above
  for its label.

## R6. The QR on the page

- **Decision**: `GET …/share/qr.svg` is already there for any member. The page shows it as an image
  from that address. Its `content-disposition: attachment` doesn't stop an `<img>`.
- **Alternatives**: the SVG inside the share response (a second way to make the same QR).

## R7. «Sesiones abiertas»

- See `contracts/api.md` §4, built to the table the auditor approved on 2026-12-16. Tested on main with a session two days old: the library's list answers
  403 `SESSION_NOT_FRESH` before and after the identity step; closing the others asks for no identity
  step at all.
- **`freshAge` stays** as the library sets it (one day), so adding a passkey still needs a sign-in of
  the last day. The page knows the sign-in's date, so it says so before the identity step (FR-054);
  the library's own refusal shows the same message. Only its two passkey registration endpoints use
  the rule: the authenticator app and removing a passkey don't. After signing in again the person
  lands on Inicio: the sign-in returns only to invitations and provider pages, and this adds no new
  return page.
- **The list leaves out** the sign-in's date, which nothing shows.

## R8. A workspace pending deletion

- **Cause**: the API answers 409 `workspace_pending_deletion` to every workspace route except its own
  record and restore. Inicio shows its load error; Ajustes opens on «Asistente» from 1024 px, whose
  load fails.
- **Decision**: one component, `PendingWorkspace`, with the date and the way to restore. Inicio shows
  it in place of its content. Ajustes opens on «Espacio de trabajo», which already restores, and the
  other workspace sections show it.
