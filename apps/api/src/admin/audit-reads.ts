import { and, eq, inArray, sql, type SQL } from "drizzle-orm";
import type {
  AuditBusinessRef,
  AuditCounts,
  AuditWarningRow,
  NotRegisteringRow,
} from "@guidesk/contracts";
import { user, type Database, type Transaction } from "@guidesk/db";
import type { EmailLocale } from "@guidesk/emails";
import {
  AT_BUSINESS_RADIUS_M,
  COSTA_RICA_TIME_ZONE,
  LATE_ARRIVAL_MINUTES,
  NOT_REGISTERING_VALIDATIONS,
  wholeTimes,
} from "@guidesk/domain";

/**
 * Reads shared by «Resumen» (A1) and «Compras y auditoría» (A4), spec 033: what is pending, which
 * purchases are flagged, and the businesses that don't register. Run in the staff request's
 * transaction, under the staff read policies.
 */

const ZONE = sql.raw(`'${COSTA_RICA_TIME_ZONE}'`);

/** The first instant of a `YYYY-MM` month in Costa Rica, and of the next one. */
export function monthBounds(month: string): { from: SQL; to: SQL } {
  return {
    from: sql`(${`${month}-01`}::date)::timestamp AT TIME ZONE ${ZONE}`,
    to: sql`((${`${month}-01`}::date + interval '1 month')::date)::timestamp AT TIME ZONE ${ZONE}`,
  };
}

/** The start of the current Costa Rica month. */
const MONTH_START = sql`date_trunc('month', now() AT TIME ZONE ${ZONE}) AT TIME ZONE ${ZONE}`;

/**
 * The purchase's distance past the phone's accuracy, in metres; null without both points. The
 * same rule as the domain's `locationVerdict`, in SQL so the invoices can be ordered by it.
 */
const BEYOND_ACCURACY_M = sql`CASE WHEN p.latitude IS NOT NULL AND b.latitude IS NOT NULL
  THEN greatest(0, geo_distance_m(p.latitude, p.longitude, b.latitude, b.longitude) - p.accuracy_m)
  END`;

/** Registered farther than the radius from the business, past the phone's accuracy. */
export const AWAY_FROM_BUSINESS = sql`coalesce(${BEYOND_ACCURACY_M} > ${AT_BUSINESS_RADIUS_M}, false)`;
const LATE = sql`(p.received_at - p.device_time) > make_interval(mins => ${LATE_ARRIVAL_MINUTES})`;
const ODD_TIME = sql`EXISTS (SELECT 1 FROM audit_warning ow
  WHERE ow.purchase_id = p.id AND ow.rule = 'device_time_odd')`;
const CODE_WARNED = sql`EXISTS (SELECT 1 FROM audit_warning cw
  WHERE cw.benefit_code_id = p.benefit_code_id AND cw.status = 'open')`;

/** The columns A4's purchase rows read, with `p` the purchase, `b` its business, `r` its review. */
export const PURCHASE_ROW_COLUMNS = sql`
  p.id, p.business_id, b.name AS business_name, b.status AS business_status,
  p.benefit_code_id, p.code, p.total_crc,
  (p.guidesk_commission_crc + p.host_commission_crc)::integer AS commission_crc,
  p.device_time, p.received_at, p.corrected_at, p.cancelled_at,
  p.location_purged_at IS NOT NULL AS purged, b.latitude IS NOT NULL AS business_pinned,
  CASE WHEN p.latitude IS NOT NULL AND b.latitude IS NOT NULL
    THEN geo_distance_m(p.latitude, p.longitude, b.latitude, b.longitude) END AS distance_m,
  p.accuracy_m, p.invoice_photo_id IS NOT NULL AS has_photo, ${ODD_TIME} AS odd_time,
  ${CODE_WARNED} AS code_warned, r.status AS review_status, r.question AS review_question,
  r.reviewed_by AS review_by, r.reviewed_at AS review_at`;

/** Away, late, an odd time or a warned code: listed first among the invoices (FR-017). */
export const PURCHASE_FLAGGED = sql`(${AWAY_FROM_BUSINESS} OR ${LATE} OR ${ODD_TIME} OR ${CODE_WARNED})`;

/** Live purchases still to review: no review row, or a clarification asked. */
export const TO_REVIEW = sql`p.cancelled_at IS NULL AND (r.status IS NULL OR r.status = 'clarification')`;

export type PurchaseRowRecord = {
  id: string;
  business_id: string;
  business_name: string;
  business_status: AuditBusinessRef["status"];
  benefit_code_id: string | null;
  code: string;
  total_crc: number;
  commission_crc: number;
  device_time: Date | string;
  received_at: Date | string;
  corrected_at: Date | string | null;
  cancelled_at: Date | string | null;
  purged: boolean;
  business_pinned: boolean;
  distance_m: number | null;
  accuracy_m: number | null;
  has_photo: boolean;
  odd_time: boolean;
  code_warned: boolean;
  review_status: "correct" | "clarification" | null;
  review_question: string | null;
  review_by: string | null;
  review_at: Date | string | null;
};

/** The four counts the tabs and «Pendientes» show (FR-004, FR-008). */
export async function auditCounts(tx: Transaction): Promise<AuditCounts> {
  const { rows } = await tx.execute<{
    warnings: number;
    invoices: number;
    invoices_flagged: number;
    missing: number;
  }>(sql`
    SELECT
      (SELECT count(*)::integer FROM audit_warning w JOIN business b ON b.id = w.business_id
        WHERE w.status = 'open') AS warnings,
      (SELECT count(*)::integer FROM purchase p JOIN business b ON b.id = p.business_id
        LEFT JOIN purchase_review r ON r.purchase_id = p.id
        WHERE ${TO_REVIEW}) AS invoices,
      (SELECT count(*)::integer FROM purchase p JOIN business b ON b.id = p.business_id
        LEFT JOIN purchase_review r ON r.purchase_id = p.id
        WHERE ${TO_REVIEW} AND ${PURCHASE_FLAGGED})
        AS invoices_flagged,
      (SELECT count(*)::integer FROM missing_purchase_report m JOIN business b ON b.id = m.business_id
        WHERE m.status = 'pending') AS missing
  `);
  const row = rows[0]!;
  return {
    warnings: row.warnings,
    invoices: row.invoices,
    invoicesFlagged: row.invoices_flagged,
    missing: row.missing,
  };
}

/**
 * «Comercios que no registran» this month (FR-020, research R8): valid validations made more than
 * 24 hours ago with no live purchase and no redemption Guidesk left standing (spec 033b FR-017),
 * and bookings over without a purchase.
 */
export async function notRegistering(tx: Transaction): Promise<NotRegisteringRow[]> {
  const { rows } = await tx.execute<{
    id: string;
    name: string;
    status: AuditBusinessRef["status"];
    validations: number;
    bookings: number;
  }>(sql`
    WITH v AS (
      SELECT v.business_id, count(*)::integer AS validations
        FROM code_validation v
       WHERE v.result = 'valid'
         AND v.created_at >= ${MONTH_START}
         AND v.created_at < now() - interval '24 hours'
         AND NOT EXISTS (SELECT 1 FROM purchase p WHERE p.validation_id = v.id AND p.cancelled_at IS NULL)
         AND NOT EXISTS (SELECT 1 FROM redemption x WHERE x.validation_id = v.id
           AND NOT EXISTS (SELECT 1 FROM redemption_reversal rv WHERE rv.redemption_id = x.id))
       GROUP BY v.business_id
    ), k AS (
      SELECT k.business_id, count(*)::integer AS bookings
        FROM booking k
       WHERE k.status IN ('confirmed', 'no_show') AND k.purchase_id IS NULL
         AND k.over_at <= now() AND k.over_at >= ${MONTH_START}
       GROUP BY k.business_id
    )
    SELECT b.id, b.name, b.status,
           coalesce(v.validations, 0) AS validations, coalesce(k.bookings, 0) AS bookings
      FROM business b
      LEFT JOIN v ON v.business_id = b.id
      LEFT JOIN k ON k.business_id = b.id
     WHERE (coalesce(v.validations, 0) >= ${NOT_REGISTERING_VALIDATIONS} OR coalesce(k.bookings, 0) >= 1)
     ORDER BY coalesce(v.validations, 0) + coalesce(k.bookings, 0) DESC, b.name
  `);
  return rows.map((row) => ({
    business: { id: row.id, name: row.name, status: row.status },
    validations: row.validations,
    bookings: row.bookings,
  }));
}

/** The parts of a warning's stored detail its sentence uses (A4 «Avisos», spec 039 «Resumen»). */
export function warningDetail(raw: Record<string, unknown>): AuditWarningRow["detail"] {
  const detail: AuditWarningRow["detail"] = {};
  if (typeof raw.day === "string") detail.day = raw.day;
  for (const key of ["purchases", "minutes", "missingPoints"] as const) {
    if (typeof raw[key] === "number") detail[key] = raw[key];
  }
  return detail;
}

/** Staff members' names (or emails) by id, for «Revisado por». */
export async function staffNames(
  db: Database,
  ids: readonly (string | null)[],
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => id !== null))];
  if (unique.length === 0) return new Map();
  const found = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(and(inArray(user.id, unique), eq(user.isStaff, true)));
  return new Map(found.map((row) => [row.id, row.name || row.email]));
}

/** An ISO string from a timestamp column. */
export function iso(value: Date | string): string {
  return new Date(value).toISOString();
}

/** When a purchase or redemption was made, for the business's emails (Costa Rica time). */
export function madeAtLabel(locale: EmailLocale, when: Date | string): string {
  return wholeTimes(
    new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: COSTA_RICA_TIME_ZONE,
    }).format(new Date(when)),
  );
}
