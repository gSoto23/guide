# Research: Plans per property (034a)

## R1. Where the plan lives

- **Decision**: a `plan` column on `property` (`free`, `pro`, `business`, default `free`). The
  account keeps `ai_reply_monthly_limit` (the custom cap), `plan_note` and `plan_changed_at` (the
  last staff change, used as the optimistic check), and gains `pro_price_cents`,
  `business_price_cents` and `extra_property_plan`.
- **Rationale**: a house has exactly one plan (FR-001); the mix is a grouped count of active houses,
  which the cap query already scans. Removed houses keep their plan, so a restore puts them back on
  it.
- **Alternatives**: a separate `property_plan` table with history (034b may add a plan history for
  proration; nothing reads history in 034a); keeping an account plan as a default (two sources of
  truth).

## R2. Moving existing accounts (question 5)

- **Decision**: in one migration: every house takes its account's plan; in a Free account with more
  than 2 active houses, the 2 oldest active stay Free and the rest become Pro; Free accounts with a
  custom house limit above 2, and Pro and Business accounts, get `extra_property_plan` = Pro or
  their plan; demo accounts' houses are Pro; each account whose houses moved off its plan gets one
  system admin log entry. Then `workspace.plan`, `seat_limit` and `property_limit` are dropped.
- **Rationale**: no account loses a house, a reply cap it was given, or its top-ups; staging data
  is synthetic and the founder allows dropping a removed feature's columns there. Production is off.
- **Alternatives**: keep the old columns unused (breaks §2.2, no unused code); move everyone to Free
  (would break accounts with more than 2 houses).

## R3. The Free limit in the database

- **Decision**: a `property_free_limit` constraint trigger, `AFTER INSERT OR UPDATE OF plan, status`
  on `property`, deferred to commit, for rows a host request (the application role) leaves active
  and Free: it locks the account row (`FOR UPDATE`) and raises `free_limit_reached`
  (check_violation) when the account has more than 2 active Free houses. The API checks first
  under the same lock (`lockPropertySlots`) and answers `plan_limit_reached` on creation, import
  and restore. System code (the import job, A7 saves) runs as the owner and checks the same count
  under the lock in code; A7 answers `free_limit_reached`.
- **Rationale**: the API check gives the right message; the trigger closes every other host path
  (a forgotten caller, two transactions at once). Locking the account row serializes the count, as
  the property limit already does (spec 003 R12). Hosts only reach the database as the application
  role, so that is where a bypass could come from.
- **Alternatives**: a partial unique index (cannot express "at most 2"); API-only checks (any new
  host path would bypass them); the trigger for every role (system code and fixtures already
  hold the lock and count, and a migration or seed would need to order its writes).

## R4. Who may write a house's plan

- **Decision**: a `property_plan_guard` trigger, `BEFORE INSERT OR UPDATE OF plan` on `property`.
  For the application role (`current_user = 'guidesk_app'`, every host request), an update that
  changes the plan is refused (`plan_not_writable`, insufficient_privilege), and an insert is
  allowed only on Free or on the account's `extra_property_plan`. System code (A7 saves, the
  import job, the demo seed, the migration) runs as the owner and is not limited.
- **Rationale**: FR-004 and AC-SEC-001; the same pattern as `purchase_guard`. 034b relaxes it for an
  owner with a card on file.
- **Alternatives**: column privileges (`REVOKE UPDATE (plan)`): the app role updates `property` with
  a full-row update in places, and an insert still needs the extra-plan rule.

## R5. One domain module for caps and prices

- **Decision**: `packages/domain/src/plans/index.ts` keeps `PLANS`, `isPlan`, `monthBounds`,
  `roomLeft` and the usage thresholds, and replaces `PLAN_LIMITS` and `effectiveLimits` with:
  `FREE_PROPERTY_LIMIT` (2), `PLAN_REPLIES` (50 base, 100, 200), `LIST_PRICE_CENTS` (0, 500, 1000),
  `PlanMix`, `replyCap(mix, custom)`, `planPrices(volume)`, `monthlyTotalCents(mix, prices)`,
  `newPropertyPlan(freeActive, extraPlan)` and `limitBasis(mix)`.
- **Rationale**: the API, the worker, A7 and the portal show the same numbers (SC-001).
- **Basis**: an account with only Free houses is sized as today's Free plan (2); any other account
  by its active houses plus 2, as today's unlimited plans.

## R6. Seat limits

- **Decision**: delete `PlanSeatLimitProvider`, the `seatLimit` port, the `seat_limit_reached` code,
  its portal message and the seats meter; invitations no longer count seats.
- **Rationale**: question 3 (plans differ only in houses and replies); §2.2.

## R7. What the host sees and who sees it

- **Decision**: `GET /v1/workspaces/:ws/plan` (capability `workspace.settings`, owners and admins)
  returns the houses with their plans and prices, the mix, the total, the cap and its use, the Free
  room, the top-ups and the contact address. H3 reads it for the pills and the plan card, H14 for
  «Plan por propiedad». The property list and detail contracts stay without plans, so agents never
  receive them. `GET …/properties/limits` keeps `{limit, used}`, now about Free houses: `limit` 2,
  or null when the account has an extra-house plan.
- **Rationale**: one read for both screens; no plan data in routes agents can call (FR-013).

## R8. A7 save

- **Decision**: `PUT /v1/admin/accounts/:workspaceId/plan` takes the houses whose plan changes, the
  custom cap, the two volume prices, the extra-house plan, a note and `expectedChangedAt` (the
  account's `plan_changed_at` the page saw). One transaction: lock the account, compare the stamp
  (`plan_changed`), update the houses and the account, check the Free limit (`free_limit_reached`),
  stamp `plan_changed_at`, write `account.plan_changed` (before and after) and the security event
  `workspace.plan_changed` with counts only. Passkey step-up as today.
- **Rationale**: one save keeps the log entry whole; the stamp is simpler than comparing every value
  and still refuses a stale page.

## R9. Public prices and the guide credit

- **Decision**: `lib/public/plans.ts` builds the grid from the domain's list prices and replies;
  the copy drops «Precio por anunciar» and «Gratis durante el piloto» and adds «Gratis hasta 2
  propiedades, sin tarjeta» (question 11). The guest guide's credit reads `property.plan`.
- **Rationale**: one source for prices; the credit is about the house the guest is in.
