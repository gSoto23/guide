# Implementation Plan: Accounts with their team and houses, and support access (046)

**Branch**: `046-account-support` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md)

## Summary

One PR in four parts, from the coordinator's brief of 2026-12-28. No new dependency. One migration
(part C) that adds a table, a column, functions, policies and triggers, and drops nothing.

- **Part A**: `accountTeam()` in `packages/db/src/admin/accounts.ts` (members by role, then pending
  invitations that have not expired), `AccountDetail.team`, and «Equipo» in
  `apps/portal/components/admin/account-panel.tsx`.
- **Part B**: the houses query adds the cover, the zone and the guide's status and score;
  `accountHouseSheet()` reads one house (counts and channel names only) for
  `GET /api/v1/admin/accounts/{workspaceId}/properties/{propertyId}`;
  `components/admin/account-house-sheet.tsx` draws it inside the panel. «Ver la guía» opens the
  public house link with `#sin-conteo`, and the guide script skips the open count on it.
- **Part C**: support access (below).
- **Part D**: `BusinessesService.detail` reads in sequence; the server-drawn guest dates take the
  house's time zone for «this year».

## Part C design

### Why not a `support` value in `app.workspace_role`

The coordinator proposed a `support` role in both the guard and RLS. In the guard it is an actor of
its own (below). In the database a role value would be unsafe: 44 policies admit any non-null
`app_current_workspace_role()` for reads (stays, guest names, chat messages, stay links), and
every policy written later would have to remember to exclude it. So support gets a separate
setting and policies of its own, added table by table. A table without a support policy refuses
support by default, which is the property the audit asks for.

### Database (`packages/db/migrations/0075_support_access.sql`)

- `support_access`: `id`, `staff_user_id` → user, `workspace_id` → workspace, `reason` text
  (3–200), `opened_at`, `expires_at` (`opened_at + 60 min`, checked), `ended_at`, `end_reason`
  (`exit`, `replaced`, `staff_removed`, `expired`), `changed` boolean, `owner_notified_at`. Unique
  partial index on `staff_user_id WHERE ended_at IS NULL`. RLS enabled and forced with no policy for
  `guidesk_app`: only the owner handle and the security-definer functions touch it.
- `session_assurance.support_entry_at`: the passkey confirmation used up by the last entry, as
  `staff_change_at` is for «Usuarios».
- `app_support_access_id(ws uuid, uid text) RETURNS uuid`, security definer: the open access of
  `uid` for `ws` when `uid` is staff now, the access has not ended or expired, and the workspace is
  active; otherwise null.
- `withRlsContext` sets `app.support_access_id` from that function only when the caller has no
  membership role. `app_is_support()` re-reads the row by that id (open, unexpired, staff, same
  user and workspace), so a stale setting grants nothing.
- Support policies, `TO guidesk_app`, only on the tables the 68 routes read or write, with
  `workspace_id = app_current_workspace_id() AND app_is_support()`; `DELETE` only where the table
  allows support deletes (sections, items, extras, shared block items). Read-only on `workspace`
  (the plan guard reads it), and select and insert on `data_key` (the vault writes a key the first
  time it encrypts for a workspace). Never a policy on `stay` (audit B4). The list is fixed in
  `tasks.md` from the route tests: a write to an unlisted table fails, and a read of one returns no
  rows (stays, for example, so a house's counts read 0 for support).
- `support_guard()` BEFORE UPDATE OR DELETE on `property` and `guide`: under support, refuses a
  delete and any change of `plan`, `status`, `workspace_id`, `removed_at` or `purge_after`.
- `support_audit()` AFTER INSERT OR UPDATE OR DELETE on every support table: under support, inserts
  `admin_action` (`support.changed`, the table as target kind, the row id, the business id null,
  the changed columns' before and after values; `restricted_value.value_ciphertext`,
  `restricted_value.public_value`, `property.check_in_note` and `calendar_feed.url_ciphertext` as
  `"changed"`; `data_key` has no audit trigger; texts cut at 1 000 characters; past 16 KB, the
  column names only) and sets
  `support_access.changed`. Both functions are security definer, so the app role needs no grant on
  `admin_action`.
- `pnpm lint:rls` covers the new table (enabled and forced).

### API

- `packages/domain/src/permissions.ts`: `WorkspaceActor = Role | "support"`; `can("support", cap)`
  is true for `properties.manage` only.
- `WorkspaceAction({ support: true })` marks a route open to support (the 68 of the spec's table).
- `WorkspaceAccessGuard`: a caller with no membership who is staff now, with an open access to
  this workspace and an active workspace, passes as `support` on a marked route; on any other route
  it gets 404 and `access.support_denied`. With no open access, 404 with `support_access_closed`
  (staff only). `stepUp` and `mfa` for support read the staff passkey (`strongAuthAt` within 10
  minutes, `method = 'passkey'`).
- Services that branch on the role treat support as its own actor: active houses only, the agent's
  shapes except where support needs `isSet` (house data, protected fields), the preview's Wi-Fi
  password and check-in note `null` (B2), the house's check-in note as `checkInNoteSet` only and
  write-only (B3), `translate_again` refused, a code set to `null` refused, «Guidesk» for writers
  who are not members (FR-C18).
- `HouseService.save` for support: `wifi.password.public === true` without a value is refused
  (`support_value_required`, B1); `checkInNote` absent keeps the stored note, a string replaces it;
  `noteHasCode` compares the note only with the code values in the same body (B3).
- `CalendarFeedsService.add` for support: saves the feed with no stays and queues
  `calendarRefresh` after the commit, as `update` does; the answer has `upcomingStayCount` and an
  empty `upcomingStays` (B4).
- `PropertiesService.create` for support: `plan` or `source: "listing_text"` refused (S2).
- The security log recorder adds `supportAccessId` to every event written while the request is in
  support, and the workspace security log shows «Guidesk» as the actor for any event that carries it
  (S3).
- `apps/api/src/admin/support-access.service.ts` and its controller: open (AdminGuard, AdminStepUp,
  locks `session_assurance` and stamps `support_entry_at`, ends the caller's open access as
  `replaced`, inserts the row, `support.opened` in the admin log, `support.access_opened` in the
  owner's security log, 10 per hour per staff member), exit (`exit`, `support.ended`,
  `support.access_ended`). `/me` adds `support`.
- `StaffUsersService.remove` and `staff:revoke` end open accesses as `staff_removed` in their
  transaction.
- Security events: `support.access_opened` (`accessId`, `reason`), `support.access_ended`
  (`accessId`, `endReason`, `changed`); the workspace security log shows the actor as «Guidesk» for
  these two types.

### Worker

- `apps/worker/src/jobs/support-sweep.ts`, every minute: marks expired accesses
  (`expired`, `support.ended`, `support.access_ended`), then, for each ended access with
  `changed` and no `owner_notified_at`, stamps it and queues the owner's email through the outbox in
  one transaction.
- `packages/emails/src/support/support-changes.tsx`: Spanish and English (owner's language, else
  Spanish): «Guidesk», the reason, the houses changed by name (`changed_property_ids`, set by the
  audit trigger) and a line for shared blocks when one changed (`changed_outside`, the tables of
  writes with no house; an extra always has a house), the date and times in Costa Rica time (an
  access that expired ends at its expiry), a button to the security log. No staff name or email,
  no values.

### Portals

- Admin (`components/admin/account-panel.tsx`, `account-house-sheet.tsx`, new
  `support-entry-dialog.tsx`): «Agregar casa», «Editar casa», the dialog of drawing 3; on
  «Entrar con mi passkey» the admin step-up runs, then the entry, then the host portal opens on the
  house or the blank form.
- Host portal: `use-workspace.ts` takes `me.support` as the current workspace with the `support`
  actor; `components/shell/support-banner.tsx` (drawing 4, countdown, «Salir»); the menu shows the
  support destinations; other pages show the not-found state; the house page hides stays, sharing,
  Benefits, the month and calendar addresses and shows codes as «•••• Oculto · Cambiar»; the
  step-up dialog uses the staff passkey; `support_access_closed` or the countdown at zero shows the
  time-ended screen.

### Tests

- Integration: `support-access.test.ts` (entry needs a used-up passkey and a reason, one open
  access, 10 per hour, exit, staff removal, expiry, `/me`), `support-routes.test.ts` (walks every
  registered workspace route: 404 without an access, the table's 68 open with one and every other
  route 404; the walk fails on a route missing from the table's list), `support-rls.test.ts` (raw
  request transactions: support reads no stay, member, chat or stay link row; writes to an unlisted
  table fail; a dead access grants nothing), `support-codes.test.ts` (replace a code and the Wi-Fi
  password: no value in the answer, the admin log, the security log, captured app logs or the
  outbox; turning the Wi-Fi password's sharing on refused, with or without a value; the note's warning against stored codes
  silent), `support-guards.test.ts` (house removal, restore, plan change and guide delete refused at
  the route and by the trigger), `support-email.test.ts` (one email per access with changes, none
  without, no staff email, «Guidesk» and the reason), `support-sweep.test.ts` (S1: planted guest
  name, booking reference, codes, a note with a code, a calendar address, a chat line and a
  stay-link token appear in no answer of the 68 routes), and a calendar added as support writes no
  stay in the request (B4).
- Portal unit tests for the banner's countdown, the menu filter and the dialog's validation.
- e2e `admin-support.spec.ts`: enter, edit a house, replace a code, exit; the owner sees the entry.

### As built (part C)

What the build changed from the design above:

- `support_guard()` also refuses a change of `removed_by` on `property` and of `property_id` on
  `guide`; its table checks are nested, because PL/pgSQL reads a record's fields even behind a
  false `AND`.
- Two more security-definer functions: `app_written_in_support()` (the audit trigger's test) and
  `app_support_reason(access uuid)`, which the workspace security log reads for an entry's reason.
  The reason is not copied into the event's metadata: `support.access_opened` carries
  `supportAccessId` only, and `support.access_ended` carries `supportAccessId`, `endReason` and
  `changed`.
- An expired access ends at its `expires_at`, not at the sweep's time.
- `MfaGuard` holds support to the staff rule: the session's passkey sign-in (`mfa_satisfied`).
- `checkInNoteSet` (house data) and `upcomingStayCount` (calendar add) are in every caller's
  answer, so the host portal reads the same shapes; only support gets the note as `null`.
- When one save sets a new Wi-Fi password and makes it public, the shared value is the one saved
  in that request.
- `GET /properties/limits` adds `nextHouse` (plan and price per month in cents, or `null` when no
  house fits) for support only, for the plan line of FR-C17.
- The admin target kinds name each support table (`property`, `guide`, `restricted_value`, …), not
  one catch-all kind.
- Host portal files: `components/shell/support-mode.tsx` (banner and gate), `lib/support.ts` (open
  pages, countdown, price), `components/properties/support-house.tsx` (drawing 4's house page and
  the new house's plan line). `apiFetch` sends a window event on `support_access_closed`.
- Tests are in `support-access.test.ts`, `support-house.test.ts` and `support-routes.test.ts` (the
  RLS, codes and guard cases sit in the first two), the worker's `support-sweep.test.ts` and the
  email's `support-changes.test.ts`; portal unit tests in `support.test.ts` and the support cases of
  `workspace-gate`, `house-data` and `security-events`; e2e `admin-support.spec.ts`.

## Copy (Q3, for the coordinator)

| Where | Spanish | English |
|---|---|---|
| Banner | Estás en la cuenta de **{cuenta}** como Guidesk · quedan {min} min · Salir | You're in **{account}**'s account as Guidesk · {min} min left · Exit |
| Time ended | Se terminó el tiempo de soporte. · Volver a Administración | Support time is over. · Back to Administration |
| Dialog error, reason | Escribe el motivo, de 3 a 200 caracteres. | Write the reason, 3 to 200 characters. |
| Dialog error, limit | Llegaste a 10 entradas en una hora. Inténtalo más tarde. | You've reached 10 entries in an hour. Try again later. |
| New house plan line | Esta casa queda en {plan}: USD {precio} al mes. · Esta casa queda en Free, sin costo. | This house goes on {plan}: USD {price} a month. · This house goes on Free, at no cost. |
| No house left | Esta cuenta no puede agregar más casas. Cambia su plan en «Cuentas». | This account can't add more houses. Change its plan in Accounts. |
| Email subject | Guidesk hizo cambios en tu cuenta | Guidesk made changes to your account |
| Email body | El equipo de Guidesk entró a tu cuenta el {fecha}, de {inicio} a {fin}, para darte soporte. Motivo: «{motivo}». Casas con cambios: {casas}. | The Guidesk team entered your account on {date}, from {start} to {end}, to give you support. Reason: “{reason}”. Houses with changes: {houses}. |
| Email, shared blocks changed | Cambios en los bloques compartidos. | Changes in the shared blocks. |
| Wi-Fi sharing box, off for support (B1) | Solo el anfitrión puede activarlo. | Only the host can turn this on. |
| Email button | Ver el historial de seguridad | See the security log |
| Security log, entry | Guidesk entró a tu cuenta para darte soporte: «{motivo}» | Guidesk entered your account to give support: “{reason}” |
| Security log, end | Guidesk salió de tu cuenta · Guidesk salió de tu cuenta e hizo cambios | Guidesk left your account · Guidesk left your account and made changes |
| Writer | Guidesk | Guidesk |

## Constitution check

- II: no platform integration changes. III: the agent is untouched. IV: the domain stays free of
  providers. VI: every staff write goes to the admin audit log (here by trigger, in the write's
  transaction); restricted values never leave the vault. VII: replaced code is deleted; knip stays
  green. VIII: support entries and changes are traceable from the admin logs and the owner's
  security log.
