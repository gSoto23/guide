# Feature Specification: Accounts with their team and houses, and support access (046)

**Feature Branch**: `046-account-support`

**Created**: 2026-12-28

**Status**: Draft for the auditor's read (part C waits for it; parts A, B and D are being built). The
founder closed the list on 2026-12-28 («lista completa») and approved the three designs.

**Input**: The coordinator's brief of 2026-12-28 (`next-batch-2.md` in the shared notes) and the
designs `design-account-houses/` and `design-staff-support/`. The drawings' data is made up: the
build uses real fields only and leaves out a row we don't store.

## Overview

| Part | What changes | Older requirements it changes |
|---|---|---|
| A | Admin «Cuentas», account panel: the team (email, role) and pending invitations | 027 FR-030 to FR-032, 039 drawing 08 |
| B | The same panel: each house as a row (photo, zone, guide status, plan) and a read-only house sheet with «Ver la guía» | 027 FR-031, 034a FR-015 |
| C | Support access: a Guidesk admin enters a client's account for 60 minutes, with a passkey and a reason, to create houses and edit houses, guides and extras | SEC-15, SEC-27, the §5 staff row, 027 FR-006 |
| D | Riders: `BusinessesService.detail` reads one at a time, and server-drawn guest dates use the house's time zone for «this year» | follow-ups after #157 |

## Clarifications

### Session 2026-12-28

- Q: How far can staff go into a client's houses from Admin? → A: Parts A and B are read-only
  (founder, «Sí, así»). Part C is the founder's change of SEC-15 for houses and guides: «creo que el
  guidesk admin debe tener acceso a poder editar/crear la propiedad si fuera necesario o tambien
  como forma de darle soporte al cliente. Actualiza la regla y dale ese permiso al rol guidesk
  admin». The rule's text, the design and the protections were approved the same day («Sí, así»):
  every administrator in «Usuarios» gets it; 60 minutes; passkey and reason; an owner email when
  something changed; codes hidden but replaceable; no guest data, chats, card, payouts, team or
  ownership.
- Q: Where does the new rule live? → A: `docs/architecture/security.md` SEC-15, SEC-27 and the §5
  staff row, an ADR (ADR-0018), and the privacy and terms pages in Spanish and English, marked for
  the lawyer's review like the rest.
- Q: What did the auditor's read of this spec change? → A: (`review-046-spec.md`, 2026-12-28) B1:
  support cannot make an existing Wi-Fi password public (#70). B2: the preview's stay view hides the
  check-in note for support, and FR-C21 names the masked columns. B3: support never reads the
  check-in note, which is write-only like the codes, and its code warning compares only with values
  sent in the same request (Q4 as changed). B4: a calendar added by support gets its stays from the
  worker after the commit, never in the request. S1: a route sweep with planted values. S2: support
  sends no plan and no listing text when creating a house. S3: events that existing code records
  during support carry the access id and show «Guidesk».

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Staff see who works in an account (Priority: P1)

Staff open an account in «Cuentas» to answer a support message and need to know who the owner is
and who else is on the team, including people invited who haven't accepted yet.

**Independent Test**: `apps/api/test/integration/admin-accounts-team.test.ts` reads an account
with an owner, an administrator, an invitado and a pending invitation; the portal test draws the
«Equipo» list.

**Acceptance Scenarios**:

1. **Given** an account with an owner, an administrator and a pending invitation, **When** staff
   open it, **Then** «Equipo» lists the owner first («Dueño»), then the members by role
   («Administrador», «Invitado») and email, then each pending invitation with «Invitación
   pendiente».
2. **Given** an invitation that expired, was revoked or was accepted, **When** staff open the
   account, **Then** it is not listed (an accepted one shows as the member it became).
3. **Given** a search by a team member's email, **When** staff open the match, **Then** that member
   is in «Equipo» (the search already matches any member's email).

### User Story 2 - Staff see an account's houses without seeing guests (Priority: P1)

Staff see each house of an account with its photo, zone, guide status and plan, open a read-only
sheet for one house, and open its public guide.

**Independent Test**: `apps/api/test/integration/admin-account-house.test.ts` reads the sheet of a
house with a published guide, two calendars, upcoming stays, codes and a Wi-Fi password, and checks
that the answer holds counts and channel names only.

**Acceptance Scenarios**:

1. **Given** an account with three houses, **When** staff open it, **Then** «Casas» lists each one
   with its cover photo (or the plain tile), its name as a link, «{zona} · Guía publicada» or
   «{zona} · Guía al {n} %», and the plan selector as today.
2. **Given** a house, **When** staff tap its name, **Then** the sheet shows «‹ {cuenta}», the
   name, the cover, the guide badge, and only the rows we store: «Lugar», «Plan», «Idiomas de la
   guía», «Última publicación», «Falta por completar», «Calendarios conectados», «Reservas
   próximas», then «Ver la guía ↗» and the note «Se abre la guía pública. No muestra códigos de
   acceso, la clave del Wi-Fi, chats ni datos de huéspedes.»
3. **Given** a house whose guide is not published or has no house link yet, **When** staff open the
   sheet, **Then** «Ver la guía» is not shown and nothing is created.
4. **Given** staff open the guide with «Ver la guía», **When** the guide loads, **Then** no open is
   counted in the host's analytics.

### User Story 3 - A Guidesk admin fixes a client's house during support (Priority: P1)

A host asks for help completing a guide. Staff open the house from the account, tap «Editar casa»,
type a reason, confirm with their passkey, and work in the host portal for up to 60 minutes. The
owner sees the entry in their security log and gets one email if anything changed.

**Independent Test**: `apps/api/test/integration/support-access.test.ts` and
`support-access-routes.test.ts` (route by route), `support-access-rls.test.ts` (the database alone),
and the e2e `e2e/specs/admin-support.spec.ts`.

**Acceptance Scenarios**:

1. **Given** staff on a house sheet, **When** they tap «Editar casa», **Then** the dialog «Entrar a
   {cuenta}» asks for «Motivo» and offers «Entrar con mi passkey» and «Cancelar».
2. **Given** a reason and a fresh passkey confirmation, **When** staff enter, **Then** the host
   portal opens on that house with the banner «Estás en la cuenta de {cuenta} como Guidesk · quedan
   {n} min · Salir» and only the support destinations in the menu.
3. **Given** an open access, **When** staff change the house's data, the guide or the extras
   catalog, **Then** each write is saved and recorded in the admin audit log with its before and
   after values, never a restricted value.
4. **Given** an open access, **When** staff look at the door code or the Wi-Fi password, **Then**
   they see «•••• Oculto» and «Cambiar»; replacing it saves the new value and never shows the old
   one.
5. **Given** an open access, **When** staff try a route outside part C's table (stays, chats,
   reveals, feeds' addresses, exports, members, billing, payouts, ownership, deletion), **Then** the
   API answers 404, as it does to anyone who isn't a member.
6. **Given** staff tap «Salir», or 60 minutes pass, or the person stops being staff, **Then** every
   workspace route answers 404 at once, in the API and in the database.
7. **Given** an access in which something changed, **When** it ends, **Then** the owner gets one
   email with «Guidesk», the reason and the houses changed, never a staff email address; an access
   with no change sends nothing.
8. **Given** staff in «Agregar casa», **When** they fill the form, **Then** it shows the plan the
   new house will get (the account's «casas nuevas» setting, or Free while Free places remain) and
   its price before saving.

### User Story 4 - Two small follow-ups (Priority: P3)

No visible change: the admin business page reads its parts one at a time on its transaction, and
the year on a server-drawn guest date follows the house's time zone.

**Independent Test**: the existing `admin-accesses.test.ts` runs without pg's "already executing a
query" warning; `packages/guest-ui` tests draw a 31 December date at 19:00 Costa Rica time.

### Edge Cases

- An account with no owner row (a purged owner): «Equipo» lists the rest; the panel already says
  «Sin dueño».
- A house removed but not purged: listed under «Casas» as today («(quitada)»), with no sheet link
  and no «Editar casa».
- A workspace pending deletion: «Cuentas» doesn't list it (as today); entering is refused with 404.
- Two tabs: «Salir» in one ends the access for both; the other tab's next request gets 404 and the
  banner says the time ended.
- A staff member who is also a host: while an access is open, the host portal shows the client's
  account; after «Salir», their own again.
- A staff member opens a second access while one is open: see Open question Q2.
- Staff remove a house or delete a guide during support: refused (404 at the route; the database
  refuses the status change too).
- Staff change a house's plan during support: refused; plans stay in Admin «Cuentas», which needs its
  own passkey step-up (SEC-27).

## Requirements *(mandatory)*

### Part A: the team

- **FR-A01**: `GET /api/v1/admin/accounts/{workspaceId}` adds `team`: the members, owner first then
  administrators then invitados, each by email (as the account stores it), with the role; then the
  pending invitations that have not expired, by email and invited role, oldest first.
- **FR-A02**: The panel shows «Equipo» under «Casas» as in the drawing: an initial avatar, the
  email, and the role or «Invitación pendiente». Long emails wrap whole; no names are shown.
- **FR-A03**: No other team data reaches staff: no member ids beyond what the list needs, no sign-in
  times, no invitation tokens or links.

### Part B: the houses and the house sheet

- **FR-B01**: The account's houses (FR-031's list) add the cover photo (a signed small URL, as the
  host's list gets it), the zone («distrito, cantón» or the city, as the host's list), and the guide
  badge as the drawing: «Guía publicada», «Sin publicar» (a draft or an unpublished guide) or «Sin
  guía». The plan selector stays in the row.
- **FR-B02**: `GET /api/v1/admin/accounts/{workspaceId}/properties/{propertyId}` returns the sheet:
  name, cover, zone and country, plan, the published guide's languages, the last publication date,
  the number of required facts missing, the connected calendars' channel names (never an address),
  the number of upcoming stays (check-in today or later in the house's time zone, not blocks, not
  cancelled), and the house link's URL when the guide is published and the link exists. 404 for a
  house of another account or an unknown one.
- **FR-B03**: The sheet never holds a guest name or contact, an access code, the Wi-Fi password, a
  stay link, a calendar address, a chat or a question. A test reads every key of the answer.
- **FR-B04**: «Ver la guía ↗» opens the house link in a new tab with a fragment the guide script
  reads to skip counting the open (`#sin-conteo`); the guide page itself is unchanged.
- **FR-B05**: The sheet is a view inside the panel («‹ {cuenta}» goes back); Escape closes the panel
  as today. Rows we don't store are left out; a row with no value says «—».

### Part C: support access

#### The access

- **FR-C01**: A `support_access` row holds the staff member, the workspace, the reason (3 to 200
  characters), when it opened, when it expires (60 minutes later), when and how it ended (`exit`,
  `replaced`, `staff_removed`; an access past its time is expired without a write), whether
  something changed, and when the owner was emailed. It is never a membership: staff never show in
  «Equipo», in the host's members list, or in the workspace's counts.
- **FR-C02**: `POST /api/v1/admin/accounts/{workspaceId}/support-access` with `{ reason }` opens it.
  It needs the staff passkey confirmation of the last 10 minutes, used up by this one entry (the
  session's assurance row is locked and stamped in the entry's transaction, as for «Usuarios»
  changes), and an active workspace. At most 10 entries per staff member per hour.
- **FR-C03**: One staff member has at most one open access, held by a unique index on open rows.
- **FR-C04**: `POST /api/v1/admin/support-access/exit` ends the caller's open access («Salir»).
- **FR-C05**: `GET /api/v1/me` adds `support: { workspaceId, workspaceName, expiresAt } | null`
  for staff with an open, unexpired access. The host portal uses it as the current workspace while
  it is set.
- **FR-C06**: When staff stop being staff («Usuarios» removal or `staff:revoke`), their open access
  ends (`staff_removed`) in the same transaction. Even without that write, every check below reads
  the staff flag and the expiry at the moment of the request.

#### What support may do

- **FR-C10**: The workspace guard admits a staff member without a membership only when an open,
  unexpired access for that workspace exists, the person is staff at that moment, the workspace is
  active, and the route is marked for support. Every other workspace route answers 404 as for a
  non-member, and the refusal is logged (`access.support_denied`).
- **FR-C11**: Routes are marked one by one (the table below). A route not in the table is closed to
  support, including every route added later, until a spec adds it.
- **FR-C12**: In the database, support is not a workspace role: `app.workspace_role` stays empty, so
  no existing policy grants support anything. A separate setting, computed by a security-definer
  function from the access row (staff flag, open, not expired, active workspace, the caller's own
  user id), gives support its own policies, added only on the tables part C's routes read and
  write, and read-only on `workspace` (the plan guard reads it). Every other table stays closed to
  support by default, `stay` always.
- **FR-C13**: On those tables, triggers refuse what support may never do even if a route forgot:
  changing a house's plan, status (removal or restore) or workspace; deleting a house or a guide;
  writing a member, invitation, workspace setting, billing, payout or stay row. No trigger is put on
  `service_request`: deleting an extra sets its requests' `extra_id` to null through the foreign key,
  which reads nothing.
- **FR-C14**: Services treat support as its own actor, never as owner or admin: `can("support",
  capability)` is true only for `properties.manage`. Every answer that includes extra data for owners
  and admins (stays, codes, reveal history, feed addresses, the TV, settings) leaves it out for
  support.
- **FR-C15**: Codes: support sees whether a code or the Wi-Fi password is set, never the value, and
  may replace it. The replace route answers with the masked state only. The new and old values never
  reach the admin log, the app logs, the security log's metadata or the email. Support never makes
  the Wi-Fi password public (B1, the coordinator's rule of 2026-12-28): a visibility change to
  `public: true` from support is refused (403 `forbidden`), with or without a new value; only the
  host shares it. A password the host already shared stays shared when support replaces it, and
  support may stop sharing it. The check-in note is treated like a
  code (B3): support sees whether it is set, never its text, and may replace it; its `noteHasCode`
  warning compares the note only with code values sent in the same request, never with stored ones,
  so the warning cannot be used to guess a code.
- **FR-C16**: Calendars: support may add a calendar address or replace one without seeing the stored
  address; the feeds list answers what the host also sees (channel, label, status, last sync and the
  masked hint), never the address. Support cannot remove a calendar. A calendar added by support is
  saved with no stays; its stays come from the calendar refresh job queued after the commit, as for
  a changed address (#14), and the answer gives the number of upcoming stays, not their dates (B4).
- **FR-C17**: New houses take the plan the host's own creation would give (a Free place while one
  is left, else the account's «casas nuevas» plan; none when the account has neither), and the form
  shows the plan and its price before saving. Support never chooses a plan: a create request from
  support with `plan` or with `source: "listing_text"` (which spends AI) is refused (S2).
- **FR-C18**: Where a row records who wrote it (a guide's «publicado por», a protected field's
  «actualizado por»), a support write keeps the staff user id for the record, and every host view
  shows «Guidesk» for a user who is not a member of the workspace. No host view shows a staff
  member's name or email. Security events that existing code records during support
  (`calendar_feed.added` and `.changed`, `restricted_value.*`, protected-field events) carry
  `supportAccessId` in their metadata, and the owner's security log shows them with «Guidesk» as the
  actor (S3).
- **FR-C19**: A step-up on a support route (codes, protected fields, a new house) is met only by a
  staff passkey of the last 10 minutes; in support mode the host portal asks for it with the admin
  passkey step-up, never with an email code.

#### Records and notices

- **FR-C20**: Opening and ending write `support.opened` and `support.ended` to the admin audit log
  (the workspace, the reason, the expiry; how it ended and whether anything changed).
- **FR-C21**: Every support write is recorded in the admin audit log by a trigger on the table, in
  the write's transaction, as `support.changed` with the table, the row id, and the changed columns'
  before and after values. Restricted columns are recorded only as `changed`:
  `restricted_value.value_ciphertext` and `restricted_value.public_value` (a public Wi-Fi password in
  clear), `property.check_in_note`, and `calendar_feed.url_ciphertext`; `data_key` rows (wrapped keys
  the vault writes) are not recorded. Texts are cut at 1 000 characters; a record past the 16 KB
  limit keeps the changed columns' names only.
- **FR-C22**: The owner's security log shows the entry (`support.access_opened`, with the reason,
  and the actor as «Guidesk») and the end (`support.access_ended`).
- **FR-C23**: When an access with changes ends (exit, expiry, replaced or staff removed), the
  workspace's owner gets one email within 5 minutes: «Guidesk» and the reason, the houses changed by
  name («Casas con cambios: …»), «Cambios en los bloques compartidos.» when a shared block changed
  (it belongs to no house), when, and a link to the security log. No staff email address or name. An access with no
  change sends nothing, and an access is emailed at most once (the row is stamped in the same
  transaction that queues the email through the outbox).
- **FR-C24**: The email's language is the owner's saved language, else Spanish.

#### The admin portal and the host portal

- **FR-C30**: In the account panel, «Agregar casa» sits at the right of «Casas», and the house sheet
  shows «Editar casa» above «Ver la guía» (drawings 1 and 2). Both open the dialog «Entrar a
  {cuenta}» (drawing 3): «Vas a poder crear y editar sus casas y guías durante 60 minutos.»,
  «Motivo» (required), «Queda en el historial. Si cambias algo, el dueño recibe un correo.»,
  «Entrar con mi passkey» and «Cancelar».
- **FR-C31**: After entering, the host portal opens on the house (or on «Agregar casa») with the
  banner of drawing 4 at the top of every page; the minutes count down; «Salir» ends the access and
  returns to Admin «Cuentas» with that account open.
- **FR-C32**: In support mode the menu shows only the support destinations (see Q1); every other
  host page shows the host portal's not-found state.
- **FR-C33**: When the access ends while a page is open, the next request's 404 or the countdown
  reaching zero replaces the page with «Se terminó el tiempo de soporte.» and «Volver a Administración».
  The guard's 404 to a staff member with no open access carries the code `support_access_closed`
  (staff only; a host's 404 is unchanged), so a closed route's plain 404 does not end the page.
- **FR-C34**: The house page in support mode shows «Datos y fotos», «Guía», and the codes as
  «•••• Oculto · Cambiar» (drawing 4); it shows no stays, sharing, TV, calendar addresses or reveal
  history.

### Part D: riders

- **FR-D01**: `BusinessesService.detail` runs its reads one after another on the request's
  transaction instead of `Promise.all`.
- **FR-D02**: Server-drawn guest dates (`benefitsDay`, the preview's sample stay and the booking
  page's labels) decide «this year» in the house's time zone when the server has it, like the page
  script.

### Documentation

- **FR-E01**: `docs/architecture/security.md`: SEC-15, SEC-27 and the §5 staff row take the new rule;
  a new §5 row «Guidesk staff in support access»; SEC-16 lists the support events. ADR-0018 records
  the decision, the options weighed and the risk.
- **FR-E02**: The privacy and terms pages, Spanish and English, say that Guidesk may enter an
  account to give support and what it never sees, marked for the lawyer's review.
- **FR-E03**: `docs/qa/README.md` and `docs/qa/manual/60-equipo.md` describe «Equipo», the house
  sheet and support access, with the checks.

## Security considerations *(mandatory for part C)*

### What changes

Until now staff could not read or write anything inside a host workspace: they are not members,
SEC-15 asked for the host's consent before any support access, and every workspace route answered
404. Part C lets any Guidesk administrator enter any active account for 60 minutes without the
host's consent. The main new risk: one stolen staff account would reach every client's houses and
guides.

### Assets and what support may touch

| Asset | Support may | Never |
|---|---|---|
| House data, photos, cover | Read, create, edit | Remove, restore, change plan |
| Guide content, sections, blocks, shared blocks, translations, versions, publish | Read, edit, publish | Delete a guide |
| Extras catalog and the house's extras contact | Read, edit | Approve or read guests' requests |
| Access codes, key box, gate, alarm, Wi-Fi password | See whether set; replace | Read or reveal; read the reveal history |
| Calendar feeds | Add an address; replace one | Read a stored address; the export feed |
| Stays, guest names, stay links, confirmation codes, the TV | Nothing | Everything |
| Questions, chats, the assistant's settings | Nothing | Everything |
| Members, invitations, ownership, workspace settings, deletion | Nothing | Everything |
| Plans, billing card, charges, earnings, payout details | Nothing | Everything |
| Analytics, security log, exports, imports | Nothing | Everything |

### Threats and controls

| Threat | Control |
|---|---|
| A stolen staff account enters accounts | Entering needs a passkey confirmation of the last 10 minutes, used up by that entry (a session cookie alone is not enough); 10 entries per hour per staff member; each entry is in the admin log and the owner's security log; every change emails the owner; staff sessions last 12 hours (SEC-27); removing the staff role ends the access at once |
| A staff member reads guest data while inside | Allowlist per route (FR-C11); support is not a role in RLS, so the 44 policies that admit any member don't admit support (FR-C12); tests per route and per table |
| A route added later leaks to support | Closed by default in the API (FR-C11) and the database (FR-C12); the route test walks every workspace route the app registers and fails on an unmarked route that support can reach |
| Support changes plans, removes houses or deletes guides | Not in the table; database triggers refuse it (FR-C13) |
| Codes leak through the save, the logs or the email | The replace route answers masked; the admin log trigger records restricted columns as `changed`; the email lists house names only; log redaction already covers the vault values; a test greps the admin log, the security log, captured app logs and the outbox for both values |
| Writes go unrecorded | The audit trigger runs in the write's transaction on every support-writable table; a write with no record cannot commit |
| An expired access keeps working | The guard and the database read the expiry and the staff flag on every request; no cache |
| Staff deny a change | The admin log keeps the staff id, the access id, the before and after values, append-only (SEC-27) |
| Staff appear as part of the team | No membership is ever created (FR-C01) |
| Two accesses at once | Unique index on open rows (FR-C03) |
| Cost to the host | AI features started by hand (document reading, the interview, listing text) are not on the support list; automatic follow-ups (a new house's first draft, translations after an edit or a publish) run on the host's AI limit as they do for the host (Q5) |
| A code guessed through a warning | The check-in note's code warning compares only with values sent in the same request (FR-C15); the note is write-only for support |
| A visibility change exposes the Wi-Fi password | Support can never turn sharing on, with or without a new value (FR-C15); #99 is closed |
| Guest stays written under support | A calendar added by support is saved without stays; the worker creates them after the commit; support has no policy on `stay` (FR-C12, FR-C16) |

### Residual risks (accepted by the founder's decision of 2026-12-28)

- No host consent before entering; the owner learns afterwards (security log, email).
- A staff member can change a published guide that guests read. The guide's versions keep the old
  text, and the owner can restore it.
- A staff member can replace a door code, which locks guests out until the host notices. The owner
  is emailed when the access ends, and the security log shows the change.
- A code typed as plain text in a text support may read is visible to support. Support reads the
  guide's items and their translations, the house's text fields (the address, the Wi-Fi network's
  name, the health center) and the extras' names and descriptions. The code detector that masks codes in AI inputs (spec 003 research
  R5) and the check-in note's warning look only at what they are given: the warning compares the
  note with codes sent in the same save (B3), and nothing scans the guide's items against the
  stored codes for support. A host who writes the gate code into a guide item, against the editor's
  advice to use a protected field, shows it to support as it shows it to guests with a stay link.
  The check-in note, the one free text made for access details, is write-only for support (Q4).

### Tests the audit will look for

1. Without an open access, a staff account gets 404 on every workspace route (walked from the
   app's registered routes).
2. After 60 minutes, after «Salir», and once the person stops being staff, the access is dead at
   once in the API and in RLS (the RLS test runs in a raw request transaction).
3. With an open access: only that workspace, only the routes in the table; every other route
   answers 404, route by route.
4. Replacing a code never returns the old one, and neither value reaches the admin log, the app
   logs or the email.
5. Opening needs a fresh passkey and a reason; one staff member has at most one open access.
6. The owner's email goes once per access with changes and never without; no staff email in it,
   only «Guidesk» and the reason.
7. Removing a house or deleting a guide is refused, at the route and in the database.
8. A sweep with planted values (S1): the workspace holds a guest name, a booking reference, the door
   code, the Wi-Fi password, a check-in note with a code, a calendar address, a chat line and a
   stay-link token; no answer from the open routes contains any of them.
9. A support `PUT P/house` that would share a password that isn't shared (`public: true`, with or
   without a value) is refused, and `public_value` stays null; a password the host shared stays
   shared with the value support types (B1).
10. A support note that holds a guessed code gets no `noteHasCode` warning from the stored codes, and
    the note never comes back (B3).
11. Adding a calendar as support writes no stay in the request; the refresh job creates them (B4).

## The route table: what support may call

The inventory covers the 169 workspace routes in `apps/api/src` (every `@WorkspaceAction` handler,
from 35 controllers); no other route takes a workspace id. Paths start at
`/api/v1/workspaces/{ws}`; `P` stands for `/properties/{propertyId}`. **Read** and **Write** are open
to support; **No** answers 404 to support as for a non-member and logs `access.support_denied`.
"Step-up" on a support route is met only by a staff passkey of the last 10 minutes (the admin
step-up); a host's email code never counts.

**Open to support: 68 routes.** Everything else is closed, and a route added later is closed until
a spec adds it here.

### Houses

| # | Route | Support | Notes |
|---|---|---|---|
| 105 | GET `/properties` | Read | Active houses only, as for an agent (no removed list) |
| 106 | GET `/properties/limits` | Read | The create form shows the plan the new house gets (FR-C17) |
| 107 | GET `/properties/start-options` | No | Support starts from the blank form only |
| 108 | GET `/properties/address-check` | Read | Duplicate warning in the create form |
| 109 | POST `/properties` | Write | Plan as FR-C17, never sent by support; no `source: "listing_text"`; the house's guide is created with it, and its automatic first draft runs as for the host (Q5) |
| 110 | POST `/properties/confirm` | No | Import flow |
| 111 | DELETE `P` (also `?dryRun=true`) | No | Removing a house; the trigger also refuses it |
| 112 | POST `P/restore` | No | Status change; the trigger also refuses it |
| 113 | GET `P` | Read | Address, pin and counts; no stays |
| 114 | PUT `P/cover` | Write | |
| 115 | PATCH `P` | Write | Core facts; the trigger refuses `plan`, `status`, `workspace_id` |
| 116 | GET `P/month` | No | Money |
| 166 | GET `/time-zones` | Read | Create and edit forms |
| 167 | GET `/time-zones/suggest` | Read | Create and edit forms |

### House data and codes

| # | Route | Support | Notes |
|---|---|---|---|
| 69 | GET `P/house` | Read | Codes, the Wi-Fi password and the check-in note as set or not set only (FR-C15, Q4) |
| 70 | PUT `P/house` | Write | Codes, the Wi-Fi password and the check-in note write-only, with step-up for codes; a code set to `null` (removal) is refused for support; turning the Wi-Fi password's sharing on is refused, with or without a value (B1); `noteHasCode` compares only with values in the same request (B3); the answer never carries a value |
| 71 | POST `P/house/code` | No | The interview's code path; support replaces codes through #70 |
| 72 | POST `P/house/code/saved` | No | Picks a saved field by its value's kind; not needed |
| 93 | GET `P/guide/locked-fields` | Read | Metadata (`isSet`, `isPublic`, `valueSetAt`); never a value; `updatedBy` as FR-C18 |
| 94 | GET `P/guide/locked-fields/reveals` | No | Reveal history |
| 95 | POST `P/guide/locked-fields` | Write | New protected field, value encrypted, with step-up |
| 96 | PATCH `P/guide/locked-fields/{fieldId}` | Write | Label or new value, with step-up; old value never returned |
| 97 | DELETE `P/guide/locked-fields/{fieldId}` | No | Support replaces, never removes |
| 98 | POST `P/guide/locked-fields/{fieldId}/reveal` | No | Reveal |
| 99 | PUT `P/guide/locked-fields/{fieldId}/visibility` | No | Would make a Wi-Fi password readable in clear |
| 100 | POST `P/guide/items/{itemId}/move-to-locked-field` | Write | Moves a code out of plain guide text into a protected field, with step-up |

### Calendars

| # | Route | Support | Notes |
|---|---|---|---|
| 11 | GET `P/calendar-feeds` | Read | Channel, label, status, last sync and the masked hint the host also sees; never the address |
| 12 | POST `P/calendar-feeds` | Write | Paste an address; saved with no stays, and the refresh job queued after the commit creates them (B4); the answer has the masked hint and the number of upcoming stays, no dates |
| 13 | POST `P/calendar-feeds/refresh` | Write | |
| 14 | PATCH `/calendar-feeds/{feedId}` | Write | New label or address; neither address returned |
| 15 | DELETE `/calendar-feeds/{feedId}` | No | Removes the calendar's stays |
| 16, 17 | GET `/calendar`, GET `/stays/{stayId}` | No | Guest names, booking references |
| 147–152 | Stays: list, create, edit, cancel, guest, remove name | No | Guest names, booking references |

### Guide

| # | Route | Support | Notes |
|---|---|---|---|
| 36 | GET `P/guide/preview` | Read | For support the stay view's Wi-Fi password and check-in note are `null` (set state kept) and codes stay references (B2); the Benefits code is the fixed sample |
| 37 | GET `P/guide/versions/{number}` | Read | |
| 38, 39 | POST `P/guide/documents`, `…/complete` | No | AI reading spends the host's quota |
| 40 | GET `P/guide/documents` | Read | Names and redaction counts |
| 41 | DELETE `P/guide/documents/{documentId}` | No | Not needed |
| 42, 43 | POST `P/guide/media`, `…/{mediaId}/complete` | Write | Photo and video uploads (the storage limit applies) |
| 44 | GET `P/guide/media/{mediaId}` | Read | |
| 45 | GET `/guide-limits` | Read | |
| 46 | GET `P/guide/completeness` | Read | |
| 47 | GET `P/guide/publish-check` | Read | |
| 48 | POST `P/guide/publish` | Write | The owner can restore an earlier version |
| 49 | POST `P/guide/unpublish` | No | Takes the guide away from guests |
| 50 | GET `P/guide/versions` | Read | |
| 51 | POST `P/guide/versions/{number}/restore` | Write | Into the draft only |
| 52 | GET `P/guide` | Read | Builder view; locked fields as metadata |
| 53–57 | Sections: create, order, edit, delete, approve | Write | Deleting a section is guide editing; versions keep it |
| 58 | POST `P/guide/sections/{sectionId}/redraft` | No | AI redraft spends the host's quota |
| 59–62 | Items: create, order, edit, delete | Write | Code warnings as for the host |
| 63 | POST `P/guide/shared-blocks/{blockId}/override` | Write | |
| 64 | POST `P/guide/sections/{sectionId}/share` | Write | Houses of the same account only |
| 65 | POST `P/guide/items/{itemId}/translations/{language}` | Write | `keep` and `mark_reviewed` only; `translate_again` (AI) is refused |
| 66, 67 | Approve an item, mark a topic | Write | |
| 82–88 | Interview | No | AI answers spend the host's quota; transcripts may hold redacted text |
| 89 | GET `P/listing-content` | Read | |
| 90 | POST `P/listing-content/apply` | No | Applies an AI extraction |
| 91, 92 | PUT `P/listing-content/{kind}`, `…/approve` | Write | Manual edits |
| 18–21 | Extractions (listing text and screenshots) | No | AI spends the host's quota |
| 135, 140, 145 | GET shared blocks, one block, its houses | Read | |
| 136–139, 141–143, 146 | Shared blocks: create, edit and delete items, approve, rename, add items, publish, set houses | Write | Publishing updates the account's published guides, as for the host |
| 144 | DELETE `/shared-blocks/{blockId}` | No | Removes content from every guide of the account |

Automatic follow-ups of an allowed write (the first draft of a new house, translations after an
edit or a publish) run as they would for the host and count on the account's AI limit. Support
cannot start an AI action on its own.

### Extras

| # | Route | Support | Notes |
|---|---|---|---|
| 22 | GET `P/extras` | Read | Catalog |
| 23–27 | Extras: create, order, edit, delete, copy | Write | Catalog only |
| 34 | GET `P/extras-contact` | Read | The host's own channel, no guest data |
| 35 | PUT `P/extras-contact` | Write | |
| 28–33 | Extras requests: list, waiting, summary, confirm, decline, cancel | No | Guest names, notes, money |

### Closed: everything about guests, money, the team and the account

| # | Routes | Why |
|---|---|---|
| 1 | Analytics | Money, guest activity |
| 2–5 | Assistant settings and tests | Team, chats, AI quota |
| 6 | House Benefits | Today's stay and its code |
| 7–10 | Billing | Card, charges, plans |
| 68 | Home | Guest names, guest questions, money |
| 73–81 | CSV imports and import runs | Bulk creation of houses, codes and calendars without step-up |
| 101–103 | Earnings and payout details | Money, payout data |
| 104 | Plan summary | Card, money |
| 117–122 | Questions | Guest questions |
| 123 | Security log | Team and events |
| 124–134 | Sharing: house link, stay links, TV, share settings, stay message | Stay links, confirmation codes, guest names, code export |
| 153–159 | Invitations and members | Team |
| 160–165 | Workspace: read, rename, leave, transfer, delete, restore | Account settings, ownership, deletion |
| 168, 169 | Workspace contact | Account settings |

### Outside the workspace routes

- `GET /api/v1/me` adds `support` (FR-C05). `GET /api/v1/me/security-events` stays the caller's
  own events.
- `POST /api/v1/admin/accounts/{workspaceId}/support-access` and
  `POST /api/v1/admin/support-access/exit` are admin routes (AdminGuard; the entry also AdminStepUp,
  used up).
- No guest route changes. «Ver la guía» is the public house link (part B).

## Open questions for the coordinator

All decided by the coordinator on 2026-12-28:

- **Q1** (decided): The drawing's menu shows «Propiedades · Guías · Extras», but the host portal
  has no «Guías» page (each guide lives inside its house). The menu is «Propiedades» and «Extras»
  (the catalog only).
- **Q2** (decided): A second «Entrar» while one access is open ends the first access (`replaced`,
  its email goes as usual) and opens the new one, with no extra dialog.
- **Q3** (decided): The plan's copy table, with the coordinator's edits: «Volver a
  Administración», «Cambia su plan en «Cuentas».», and the email's change lines «Casas con cambios:
  {casas}.» and, for shared blocks (which belong to no house), «Cambios en los bloques
  compartidos.». An access that ended on its own shows its expiry time as the end.
- **Q4** (decided, from the audit's B3): The check-in note is free text that can hold a code, so
  support never sees it: it shows «•••• Oculta · Cambiar» when set and is write-only, like the
  codes; `noteHasCode` answers only about values in the same request.
- **Q5** (decided, audit S4): A new house's automatic first draft and the translations after a
  support edit or publish run on the host's AI limit, as they would for the host.

## Success Criteria *(mandatory)*

- **SC-001**: Staff find an account's team and houses in one panel, with no guest data in any
  answer (key-by-key tests).
- **SC-002**: A support access needs a fresh passkey and a reason, lasts at most 60 minutes, and
  ends at once on «Salir» or staff removal (API and RLS tests).
- **SC-003**: Every route outside the table answers 404 to support, and every table outside the list
  refuses support in the database.
- **SC-004**: Every support write has an admin log record with before and after values, and no
  restricted value appears in any record, log line or email.
- **SC-005**: The owner gets exactly one email per access with changes, and none for an access
  without changes.

## Assumptions

- Staff use the host portal's own pages in support mode; no copy of them is built for Admin.
- «Ver la guía» opens the public guide as a guest without a stay would see it; staff never get a
  stay session.
- AI-backed features (Airbnb listing import, interview answers, AI drafts, translations) stay with
  the host, since they spend the host's quota; see the route table.
