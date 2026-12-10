# Provider panel operations runbook

**Status:** 2026-12-09, spec 029. What staff do by hand for the provider panel until the admin
screens of spec 033 exist. The rules behind it are in
[security.md SEC-22](../architecture/security.md) and
[spec 029 research R4](../../specs/029-provider-panel/research.md#r4-limits-locks-and-pauses).

> **This repository is public.** Never write account IDs, connection strings, secret values, real
> business names or personal email addresses in it, nor paste query results that contain them.

## 1. Access locks and business pauses

Unknown codes lock and pause automatically, and each lock writes an `audit_warning`:

| Lock | Key in `auth_lockout` | Ends |
|---|---|---|
| Access lock: 5 unknown codes in 15 minutes | `provider:access:{accessId}` | after 15 minutes |
| Business pause: 20 unknown codes in 24 hours | `provider:business:{businessId}` | after 24 hours |
| Second business pause within 7 days | `provider:business:{businessId}`, `locked_until = 'infinity'` | when staff lift it |

Only the last one needs staff. Until spec 033 gives staff a button, lift it by SQL.

## 2. Lifting a business pause by SQL

Use the stage's database with the role the migrations use, from a session the founder has approved
for that stage. Production stays off until the founder says otherwise.

1. Find the business's open warnings and confirm why it was paused:

   ```sql
   SELECT id, rule, created_at, detail
     FROM audit_warning
    WHERE business_id = '<business-id>' AND rule = 'business_paused' AND status = 'open'
    ORDER BY created_at;
   ```

2. Check the pause:

   ```sql
   SELECT key, failure_count, locked_until
     FROM auth_lockout
    WHERE key = 'provider:business:<business-id>';
   ```

   `locked_until = 'infinity'` is the pause that waits for staff.

3. Lift it, which is what `LockoutService.reset` does:

   ```sql
   DELETE FROM auth_lockout WHERE key = 'provider:business:<business-id>';
   ```

   An access lock is lifted the same way with `provider:access:<access-id>`; it also ends by itself
   after 15 minutes.

4. Leave the `audit_warning` rows open. Spec 033 adds the review (who, when, a note); until then the
   open rows are the record that the pause happened.

The next validation from that business works at once. Twenty more unknown codes in 24 hours pause
it again, and that pause waits for staff, since the earlier one is less than 7 days old.
