/**
 * The admin audit log's vocabulary and value rules (spec 027, research R4, SEC-27). Every staff
 * write records one action with its target and the values before and after, as plain JSON that
 * never holds a restricted value in clear.
 */
export const ADMIN_ACTIONS = [
  "business.created",
  "business.updated",
  "business.status_changed",
  "offer.version_created",
  "offer.version_cancelled",
  "access.added",
  "access.role_changed",
  "access.removed",
  // Spec 045: «Reenviar correo» on a pending access.
  "access.email_resent",
  "souvenir.created",
  "souvenir.updated",
  "image.added",
  "image.removed",
  "account.plan_changed",
  "account.top_up_added",
  "account.top_up_corrected",
  // Spec 027: a demo account was made. History only since spec 039 removed the demo (research R3).
  "account.demo_created",
  "setting.ai_help_cap_changed",
  // Spec 031: collections (A5) and payouts (A6).
  "statement.paid",
  "statement.payment_undone",
  "statement.called",
  "collections.exported",
  "payout.details_requested",
  "payout.exported",
  "payout.paid",
  // Spec 033: the audit (A4) and the pause lift.
  "warning.reviewed",
  "business.pause_lifted",
  "purchase.invoice_correct",
  "purchase.clarification_requested",
  "missing_report.reviewed",
  // Spec 033b: staff corrections and reversals.
  "purchase.corrected",
  "purchase.cancelled",
  "redemption.reversed",
  // Spec 034b: the plans' charges and when charging starts.
  "charge.retried",
  "charge.waived",
  "setting.billing_start_changed",
  // Spec 039: the master adds and removes administrators on «Usuarios».
  "staff.invited",
  "staff.invitation_removed",
  "staff.added",
  "staff.removed",
  // Spec 039 review: «Exportar» on «Compras».
  "purchases.exported",
  // Spec 046: support access to a host workspace; `support.changed` is written by a trigger.
  "support.opened",
  "support.ended",
  "support.changed",
  // Spec 047: staff read a house's published guide from Admin.
  "guide.viewed",
] as const;
export type AdminActionType = (typeof ADMIN_ACTIONS)[number];

export const ADMIN_TARGET_KINDS = [
  "business",
  "offer",
  "access",
  "souvenir",
  "image",
  "workspace",
  "top_up",
  "setting",
  "statement",
  "payout_batch",
  "warning",
  "purchase",
  "missing_report",
  "redemption",
  "charge",
  // Spec 039: an administrator's account, and an invitation to be one.
  "user",
  "staff_invitation",
  // Spec 046: a support access, and the tables a support write changes (the trigger names them,
  // migration 0075).
  "support_access",
  "property",
  "guide",
  "guide_section",
  "guide_item",
  "guide_item_text",
  "guide_topic_mark",
  "guide_version",
  "shared_block",
  "guide_shared_link",
  "media_object",
  "restricted_value",
  "calendar_feed",
  "listing_content",
  "extra",
  "property_extras_contact",
] as const;
export type AdminTargetKind = (typeof ADMIN_TARGET_KINDS)[number];

/**
 * Keys whose values are restricted or secret: recorded only as changed or unchanged. Access codes
 * are named by kind, so postal and distrito codes stay readable.
 */
const RESTRICTED_KEY =
  /(secret|password|token|otp|cookie|iban|sinpe|ciphertext|(door|gate|lockbox|alarm|access)_?code)/i;
/** Each of `before` and `after`, as the database stores it (data model §1). */
export const ADMIN_SNAPSHOT_MAX_BYTES = 16_384;
/**
 * The size checked here, as compact JSON. PostgreSQL prints jsonb with a space after each `:` and
 * `,`, which can add half again, so 10 000 stays under the database limit.
 */
const SNAPSHOT_BUDGET_BYTES = 10_000;
const MAX_TEXT = 1_000;
const CUT_MARK = "…[cut]";

type SnapshotValue =
  string | number | boolean | null | SnapshotValue[] | { [key: string]: SnapshotValue };

function plain(value: unknown): SnapshotValue {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") {
    return value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}${CUT_MARK}` : value;
  }
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value === "object") {
    const out: Record<string, SnapshotValue> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      if (inner !== undefined) out[key] = plain(inner);
    }
    return out;
  }
  return null;
}

function masked(
  value: Record<string, SnapshotValue>,
  other: Record<string, SnapshotValue> | null,
): Record<string, SnapshotValue> {
  const out: Record<string, SnapshotValue> = {};
  for (const [key, inner] of Object.entries(value)) {
    if (RESTRICTED_KEY.test(key)) {
      const same = other !== null && JSON.stringify(other[key]) === JSON.stringify(inner);
      out[key] = same ? "[unchanged]" : "[changed]";
    } else if (inner !== null && typeof inner === "object" && !Array.isArray(inner)) {
      const otherInner = other?.[key];
      out[key] = masked(
        inner,
        otherInner !== null && typeof otherInner === "object" && !Array.isArray(otherInner)
          ? otherInner
          : null,
      );
    } else {
      out[key] = inner;
    }
  }
  return out;
}

function capped(value: Record<string, SnapshotValue>): Record<string, SnapshotValue> {
  if (new TextEncoder().encode(JSON.stringify(value)).length <= SNAPSHOT_BUDGET_BYTES) {
    return value;
  }
  // Too large even after cutting long strings: keep the keys, drop the values.
  return Object.fromEntries(Object.keys(value).map((key) => [key, "[too large]"]));
}

/**
 * The `before` and `after` values of an admin record: plain JSON, restricted keys replaced by
 * "[changed]" or "[unchanged]", long text cut, and each side under the 16 KB limit.
 */
export function adminSnapshot(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): { before: Record<string, SnapshotValue> | null; after: Record<string, SnapshotValue> | null } {
  const b = before ? (plain(before) as Record<string, SnapshotValue>) : null;
  const a = after ? (plain(after) as Record<string, SnapshotValue>) : null;
  return {
    before: b ? capped(masked(b, a)) : null,
    after: a ? capped(masked(a, b)) : null,
  };
}
