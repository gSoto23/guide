# Data Model: Admin, the rest (033)

One migration, `0064_admin_audit.sql`: Drizzle's DDL, then hand-written functions, triggers,
grants and policies. Nothing is dropped; every change is additive.

## 1. `audit_warning` (spec 029), changed

| Change | Detail |
|---|---|
| Rules | `AUDIT_WARNING_RULES` gains `heavy_day`, `heavy_validity`, `heavy_same_business`; `audit_warning_rule_valid` is recreated with the new list |
| `dedupe_key text NULL` | `char_length BETWEEN 1 AND 200`; unique partial index `audit_warning_dedupe_uq` where not null |
| `audit_warning_review_shape` | `(status = 'open') = (reviewed_at IS NULL) AND (status = 'open') = (note IS NULL)` |
| Grant | `UPDATE (status, reviewed_by, reviewed_at, note)` to `guidesk_app` |
| Policy `audit_warning_staff_review` | `FOR UPDATE TO guidesk_app USING (app_is_staff() AND status = 'open') WITH CHECK (app_is_staff() AND status = 'reviewed')` |

`detail` for the new rules (never guest data): `heavy_day` `{ day, purchases }`; `heavy_validity`
`{ purchases }`; `heavy_same_business` `{ day, minutes }`. `business_id` is the business of the
purchase that crossed the line; `purchase_id` is that purchase.

State: `open` → `reviewed` (with note 1–500 characters, reviewer, time). No way back.

## 2. `purchase_review`, new

| Column | Type | Rule |
|---|---|---|
| `purchase_id` | uuid PK | FK `purchase(id)` on delete restrict |
| `status` | text | `correct` or `clarification` |
| `question` | text NULL | 1–500 characters; required when `status = 'clarification'`; kept when it later becomes `correct` |
| `reviewed_by` | text NULL | FK `user(id)` on delete set null |
| `reviewed_at` | timestamptz | not null, default `now()` |

Index on `reviewed_by` where not null. RLS forced: system policy for the owner, staff read, staff
insert (`WITH CHECK app_is_staff()`), staff update `USING (app_is_staff() AND status =
'clarification') WITH CHECK (app_is_staff() AND status = 'correct')`. Grants: `SELECT, INSERT,
UPDATE (status, reviewed_by, reviewed_at)`.

States: (no row) «Por revisar» → `correct` «Factura correcta»; (no row) → `clarification`
«Aclaración pedida» → `correct`.

## 3. `missing_purchase_report` (spec 028), changed

| Change | Detail |
|---|---|
| `reviewed_by text NULL` | FK `user(id)` on delete set null; index where not null |
| `reviewed_at timestamptz NULL` | |
| `review_note text NULL` | 1–500 characters |
| `missing_purchase_report_review_shape` | `(status = 'pending') = (reviewed_at IS NULL) AND (status = 'pending') = (review_note IS NULL)` |
| Grant | `UPDATE (status, reviewed_by, reviewed_at, review_note)` |
| Policy `missing_purchase_report_staff_review` | `USING (app_is_staff() AND status = 'pending') WITH CHECK (app_is_staff() AND status = 'reviewed')` |

The guest read (spec 028) keeps returning the status only; `review_note` is never selected for the
guest.

## 4. `purchase`, changed

- Index `purchase_device_idx` on `(device_time)` where `cancelled_at IS NULL`.
- Trigger `purchase_heavy_use` `AFTER INSERT FOR EACH ROW` (research R2).

## 5. Retention (worker)

An invoice photo is kept past 24 months while a `purchase_review` row in `clarification` names its
purchase, as it is while an open warning names it (FR-024).

## 6. Domain vocabulary

- `ADMIN_ACTIONS` += `warning.reviewed`, `business.pause_lifted`, `purchase.invoice_correct`,
  `purchase.clarification_requested`, `missing_report.reviewed`.
- `ADMIN_TARGET_KINDS` += `warning`, `purchase`, `missing_report`.
- Constants (`packages/domain/src/provider/audit.ts`): `HEAVY_DAY_PURCHASES = 6`,
  `HEAVY_VALIDITY_PURCHASES = 16`, `HEAVY_SAME_BUSINESS_MINUTES = 10`, `AT_BUSINESS_RADIUS_M = 150`,
  `LATE_ARRIVAL_MINUTES = 120`, `NOT_REGISTERING_VALIDATIONS = 3`, `AUDIT_NOTE_MAX = 500`,
  `ADMIN_AUDIT_PAGE_SIZE = 50`; `locationVerdict()` and `isLateArrival()`.
- `maskBenefitCode()` in `packages/domain/src/benefits/code.ts`.

## 7. Admin log entries

| Action | Target | Before → after |
|---|---|---|
| `warning.reviewed` | warning | `{ status: "open" }` → `{ status: "reviewed", note }` |
| `business.pause_lifted` | business | `{ paused: true }` → `{ paused: false }` |
| `purchase.invoice_correct` | purchase | `{ review: null \| "clarification" }` → `{ review: "correct" }` |
| `purchase.clarification_requested` | purchase | `{ review: null }` → `{ review: "clarification", question }` |
| `missing_report.reviewed` | missing_report | `{ status: "pending" }` → `{ status: "reviewed", note }` |

`businessId` is set on every entry, so a business's history (A2) shows them.
