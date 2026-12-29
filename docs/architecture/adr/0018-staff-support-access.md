# 0018. Guidesk staff enter a host's account for support, without prior consent

- **Status:** Accepted
- **Date:** 2026-12-28
- **Deciders:** Founder (the rule and its protections); the design is reviewed by the auditor
- **Related:** [Spec 046 part C](../../../specs/046-account-support/spec.md) ·
  [Security SEC-15, SEC-16, SEC-27 and §5](../security.md#4-controls) ·
  [OQ-35](../../open-questions.md)

## Context and problem statement

Until now Guidesk staff could not read or write anything inside a host's workspace. They are not
members, every workspace route answered them 404, and SEC-15 asked for the host's consent before
any support access. During the pilot, staff need to create a client's houses and fix their guides
when the client asks for help or cannot do it themselves.

On 2026-12-28 the founder changed the rule: «creo que el guidesk admin debe tener acceso a poder
editar/crear la propiedad si fuera necesario o tambien como forma de darle soporte al cliente». The
same day they approved the protections: every administrator in «Usuarios» gets it; 60 minutes;
a passkey and a reason; an email to the owner when something changed; codes hidden but
replaceable; no guest data, chats, card, payouts, team or ownership.

The new risk: one stolen staff account would reach every client's houses and guides.

## Decision drivers

- Staff can create houses and edit houses, guides and extras in any active account, without asking
  first.
- Staff never read access codes, the Wi-Fi password, guest names or chats, calendar addresses or
  payout details, and never change the team, the card, payouts or ownership.
- A route or a table added later must refuse support until a spec opens it: it must fail closed,
  in the API and in the database.
- Every entry and every change can be traced, and the owner learns about it.
- Staff never become members: they must not show in the team, the counts or the roles.

## Considered options

1. **An access row and a support actor of its own**: the guard admits support on routes marked one
   by one; in the database a separate setting and support-only policies on the tables those routes
   use; triggers audit and guard.
2. **A `support` value in the workspace role**, in the guard and in `app.workspace_role`.
3. **A temporary membership** (an `admin` membership that expires).
4. **Copies of the host pages in the admin portal**, reading and writing through admin routes with
   the system handle.

## Decision outcome

Chosen option: 1, because it is the only one that fails closed in both layers: a route or table that
nobody marked refuses support, while the 44 policies that admit any workspace role, and every policy
written later, never see support.

- **The access.** A `support_access` row: the staff member, the workspace, the reason (3 to 200
  characters), 60 minutes, and how it ended. One open access per staff member. Opening it needs the
  staff passkey of the last 10 minutes, used up by that entry, and 10 entries per hour at most.
  «Salir», the 60 minutes and the end of the staff role end it; every check reads the expiry and the
  staff flag at the moment of the request.
- **The API.** Support is its own actor, never owner or admin. The workspace guard admits it only on
  routes marked for support (68 of 169 today, listed in the spec); every other route answers 404 as
  for a non-member and logs `access.support_denied`. Step-ups on support routes take only the staff
  passkey.
- **The database.** `app.workspace_role` stays empty for support. A separate setting, from a
  security-definer function that checks the access row, the staff flag and the workspace, opens
  support-only policies on the tables the support routes use. Triggers refuse removing a house,
  changing its plan, status or workspace, and deleting a guide; another records every support
  change in `admin_action` with before and after values (restricted columns as `changed`), in the
  write's transaction.
- **Records and notices.** `support.opened`, `support.ended` and `support.changed` in the admin log;
  `support.access_opened` and `support.access_ended` in the owner's security log, with the actor
  shown as «Guidesk»; one email to the owner per access with changes, with «Guidesk», the reason and
  the houses changed, never a staff member's name or email.

### Consequences

- Good: staff can do the support the pilot needs from the host's own pages, with the host's own
  checks (code warnings, the publish check, plan limits).
- Good: a route or table added later is closed to support until a spec opens it.
- Good: every entry and every change is in the admin log and the owner's security log.
- Bad: no host consent before the entry; the owner learns afterwards (the security log, the email).
- Bad: a staff member can change a published guide that guests read. Versions keep the old text,
  and the owner can restore it.
- Bad: a staff member can replace a door code, which locks guests out until the host notices. The
  owner is emailed when the access ends, and the security log shows it.
- Bad: one more set of policies and triggers to keep in step with the support routes; the route
  test fails when the two disagree.

### Confirmation

- The route test walks every workspace route the app registers: 404 for staff without an access,
  and with one, only the routes in the spec's table answer.
- RLS tests in raw request transactions: support reads no stay, member, chat or stay link row, a
  write to a table outside the list fails, and an ended or expired access grants nothing.
- Code tests: replacing a code or the Wi-Fi password never returns a value, and neither value
  reaches the admin log, the security log, the app logs or the outbox.
- Guard tests at the route and in the database: removing a house, restoring one, changing a plan
  and deleting a guide are refused.
- Email tests: one email per access with changes, none without, no staff email in it.

## Pros and cons of the options

| Option | Pros | Cons |
|---|---|---|
| 1. Access row, own actor, own policies | Fails closed in the API and the database; no membership; every change audited in its transaction | More policies and triggers to keep in step with the routes |
| 2. `support` in the workspace role | One concept in both layers | The 44 policies that admit any role would let support read stays, guest names, chats and stay links; every future policy must remember to exclude it |
| 3. Temporary membership | No new checks | Staff show in the team and the counts; an admin can read guests and codes' metadata, and change members; easy to leave behind |
| 4. Copies in the admin portal | Staff never touch host routes | Duplicates the builder and the house forms; the system handle skips RLS, so a missed check leaks across accounts |

---

*Change log:*
- 2026-12-28: accepted with spec 046.
