import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type {
  AuditBusinessRef,
  AuditPage,
  AuditWarningRow,
  AuditWarningsPage,
  MissingReportRow,
} from "@guidesk/contracts";
import type { DbHandle } from "@guidesk/db";
import { ADMIN_AUDIT_PAGE_SIZE, maskBenefitCode } from "@guidesk/domain";
import { LockoutService } from "../auth/lockout.service.js";
import { ApiProblem } from "../common/problem.js";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import { AdminLogService } from "./admin-log.service.js";
import { auditCounts, iso, notRegistering, realOnly, staffNames } from "./audit-reads.js";
import type { StaffCaller } from "./businesses.service.js";

type WarningRecord = {
  id: string;
  rule: AuditWarningRow["rule"];
  business_id: string;
  business_name: string;
  business_status: AuditBusinessRef["status"];
  business_demo: boolean;
  benefit_code_id: string | null;
  code: string | null;
  detail: Record<string, unknown>;
  created_at: Date | string;
  status: "open" | "reviewed";
  reviewed_by: string | null;
  reviewed_at: Date | string | null;
  note: string | null;
  day_businesses:
    { id: string; name: string; status: AuditBusinessRef["status"]; demo: boolean }[] | null;
};

type ReportRecord = {
  id: string;
  business_id: string;
  business_name: string;
  business_status: AuditBusinessRef["status"];
  business_demo: boolean;
  benefit_code_id: string;
  code: string;
  purchase_date: string;
  approx_amount_crc: number;
  note: string | null;
  created_at: Date | string;
  status: "pending" | "reviewed";
  reviewed_by: string | null;
  reviewed_at: Date | string | null;
  review_note: string | null;
};

const WARNING_COLUMNS = sql`
  w.id, w.rule, w.business_id, b.name AS business_name, b.status AS business_status,
  b.demo AS business_demo, w.benefit_code_id, c.code, w.detail, w.created_at, w.status,
  w.reviewed_by, w.reviewed_at, w.note,
  CASE WHEN w.rule = 'heavy_day' THEN (
    SELECT json_agg(json_build_object('id', ob.id, 'name', ob.name, 'status', ob.status, 'demo', ob.demo)
             ORDER BY ob.name)
      FROM business ob
     WHERE ob.id <> w.business_id AND ob.id IN (
       SELECT p.business_id FROM purchase p
        WHERE p.benefit_code_id = w.benefit_code_id AND p.cancelled_at IS NULL
          AND (p.device_time AT TIME ZONE 'America/Costa_Rica')::date = (w.detail->>'day')::date)
  ) END AS day_businesses`;

const REPORT_COLUMNS = sql`
  m.id, m.business_id, b.name AS business_name, b.status AS business_status,
  b.demo AS business_demo, m.benefit_code_id, c.code, m.purchase_date::text AS purchase_date,
  m.approx_amount_crc, m.note, m.created_at, m.status, m.reviewed_by, m.reviewed_at, m.review_note`;

/** The key of a business's pause that waits for staff (spec 029; LockoutService). */
const pauseKey = (businessId: string) => `provider:business:${businessId}`;

/**
 * «Compras y auditoría» (A4; spec 033 US2, US4): the code and panel warnings with «Marcar
 * revisado» and «Levantar pausa», and the guests' missing-purchase reports. Every write is logged
 * in the admin record in the request's transaction (FR-030); the database only lets staff move a
 * warning or a report from open to reviewed (research R4).
 */
@Injectable()
export class AuditService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly log: AdminLogService,
    private readonly lockout: LockoutService,
    // The system handle (T-02): staff's own context can't read other people's accounts, so it reads
    // staff names here (staffNames), and auth_lockout, which only the system context may read.
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /** `GET v1/admin/warnings` (FR-014): open ones newest first; reviewed ones by review time. */
  async warnings(
    status: "open" | "reviewed",
    page: number,
    includeDemo: boolean,
  ): Promise<AuditWarningsPage> {
    const { rows } = await this.tx.execute<WarningRecord>(sql`
      SELECT ${WARNING_COLUMNS}
        FROM audit_warning w
        JOIN business b ON b.id = w.business_id
        LEFT JOIN benefit_code c ON c.id = w.benefit_code_id
       WHERE w.status = ${status} ${realOnly(sql`b.demo`, includeDemo)}
       ORDER BY ${status === "open" ? sql`w.created_at DESC` : sql`w.reviewed_at DESC`}, w.id
       LIMIT ${ADMIN_AUDIT_PAGE_SIZE + 1} OFFSET ${(page - 1) * ADMIN_AUDIT_PAGE_SIZE}
    `);
    const shown = rows.slice(0, ADMIN_AUDIT_PAGE_SIZE);
    const [names, paused] = await Promise.all([
      staffNames(
        this.handle.db,
        shown.map((row) => row.reviewed_by),
      ),
      this.pausedBusinesses(shown.filter((row) => row.rule === "business_paused")),
    ]);
    return {
      items: shown.map((row) => this.toWarning(row, names, paused)),
      page,
      hasMore: rows.length > ADMIN_AUDIT_PAGE_SIZE,
      counts: await auditCounts(this.tx, includeDemo),
      notRegistering:
        status === "open" && page === 1 ? await notRegistering(this.tx, includeDemo) : [],
    };
  }

  /** `POST v1/admin/warnings/:id/review` (FR-015): closed with a note, once. */
  async reviewWarning(
    caller: StaffCaller,
    warningId: string,
    note: string,
  ): Promise<AuditWarningRow> {
    const { rows } = await this.tx.execute<{ id: string; business_id: string }>(sql`
      UPDATE audit_warning
         SET status = 'reviewed', reviewed_by = ${caller.userId}, reviewed_at = now(), note = ${note}
       WHERE id = ${warningId} AND status = 'open'
      RETURNING id, business_id
    `);
    const current = await this.warning(warningId);
    if (rows.length === 0)
      throw await this.alreadyReviewed(current.reviewed_by, current.reviewed_at);
    await this.log.record({
      staffUserId: caller.userId,
      action: "warning.reviewed",
      targetKind: "warning",
      targetId: warningId,
      businessId: rows[0]!.business_id,
      before: { status: "open" },
      after: { status: "reviewed", note },
    });
    const [names, paused] = await Promise.all([
      staffNames(this.handle.db, [current.reviewed_by]),
      this.pausedBusinesses(current.rule === "business_paused" ? [current] : []),
    ]);
    return this.toWarning(current, names, paused);
  }

  /**
   * `POST v1/admin/businesses/:id/pause/lift` (step-up; FR-016, research R14): ends the pause that
   * waits for staff, as the SQL runbook did. The warning stays open until reviewed.
   */
  async liftPause(caller: StaffCaller, businessId: string): Promise<{ lifted: true }> {
    const { rows } = await this.tx.execute<{ id: string }>(
      sql`SELECT id FROM business WHERE id = ${businessId}`,
    );
    if (rows.length === 0) throw new ApiProblem(404, "not_found");
    const paused = await this.pausedBusinesses([{ business_id: businessId }]);
    if (!paused.has(businessId)) throw new ApiProblem(409, "not_paused");
    await this.log.record({
      staffUserId: caller.userId,
      action: "business.pause_lifted",
      targetKind: "business",
      targetId: businessId,
      businessId,
      before: { paused: true },
      after: { paused: false },
    });
    // The lock lives outside the request's transaction (LockoutService): lift it only once the
    // record is written, so a failed request leaves the business paused and unlogged.
    this.requestDb.afterCommit(() => this.lockout.reset(pauseKey(businessId)));
    return { lifted: true };
  }

  /** `GET v1/admin/missing-reports` (FR-025): pending oldest first; reviewed newest first. */
  async reports(
    status: "pending" | "reviewed",
    page: number,
    includeDemo: boolean,
  ): Promise<AuditPage<MissingReportRow>> {
    const { rows } = await this.tx.execute<ReportRecord>(sql`
      SELECT ${REPORT_COLUMNS}
        FROM missing_purchase_report m
        JOIN business b ON b.id = m.business_id
        JOIN benefit_code c ON c.id = m.benefit_code_id
       WHERE m.status = ${status} ${realOnly(sql`b.demo`, includeDemo)}
       ORDER BY ${status === "pending" ? sql`m.created_at ASC` : sql`m.reviewed_at DESC`}, m.id
       LIMIT ${ADMIN_AUDIT_PAGE_SIZE + 1} OFFSET ${(page - 1) * ADMIN_AUDIT_PAGE_SIZE}
    `);
    const shown = rows.slice(0, ADMIN_AUDIT_PAGE_SIZE);
    const names = await staffNames(
      this.handle.db,
      shown.map((row) => row.reviewed_by),
    );
    return {
      items: shown.map((row) => this.toReport(row, names)),
      page,
      hasMore: rows.length > ADMIN_AUDIT_PAGE_SIZE,
      counts: await auditCounts(this.tx, includeDemo),
    };
  }

  /** `POST v1/admin/missing-reports/:id/review` (FR-026): closed with a note the guest never sees. */
  async reviewReport(
    caller: StaffCaller,
    reportId: string,
    note: string,
  ): Promise<MissingReportRow> {
    const { rows } = await this.tx.execute<{ id: string; business_id: string }>(sql`
      UPDATE missing_purchase_report
         SET status = 'reviewed', reviewed_by = ${caller.userId}, reviewed_at = now(),
             review_note = ${note}
       WHERE id = ${reportId} AND status = 'pending'
      RETURNING id, business_id
    `);
    const current = await this.report(reportId);
    if (rows.length === 0)
      throw await this.alreadyReviewed(current.reviewed_by, current.reviewed_at);
    await this.log.record({
      staffUserId: caller.userId,
      action: "missing_report.reviewed",
      targetKind: "missing_report",
      targetId: reportId,
      businessId: rows[0]!.business_id,
      before: { status: "pending" },
      after: { status: "reviewed", note },
    });
    return this.toReport(current, await staffNames(this.handle.db, [current.reviewed_by]));
  }

  private async warning(warningId: string): Promise<WarningRecord> {
    const { rows } = await this.tx.execute<WarningRecord>(sql`
      SELECT ${WARNING_COLUMNS}
        FROM audit_warning w
        JOIN business b ON b.id = w.business_id
        LEFT JOIN benefit_code c ON c.id = w.benefit_code_id
       WHERE w.id = ${warningId}
    `);
    if (!rows[0]) throw new ApiProblem(404, "not_found");
    return rows[0];
  }

  private async report(reportId: string): Promise<ReportRecord> {
    const { rows } = await this.tx.execute<ReportRecord>(sql`
      SELECT ${REPORT_COLUMNS}
        FROM missing_purchase_report m
        JOIN business b ON b.id = m.business_id
        JOIN benefit_code c ON c.id = m.benefit_code_id
       WHERE m.id = ${reportId}
    `);
    if (!rows[0]) throw new ApiProblem(404, "not_found");
    return rows[0];
  }

  /** The businesses among `rows` whose pause still waits for staff (`locked_until` infinity). */
  private async pausedBusinesses(rows: readonly { business_id: string }[]): Promise<Set<string>> {
    const keys = [...new Set(rows.map((row) => pauseKey(row.business_id)))];
    if (keys.length === 0) return new Set();
    const { rows: locks } = await this.handle.db.execute<{ key: string }>(sql`
      SELECT key FROM auth_lockout
       WHERE key = ANY(${`{${keys.join(",")}}`}::text[]) AND locked_until = 'infinity'
    `);
    return new Set(locks.map((lock) => lock.key.slice("provider:business:".length)));
  }

  /** `409 already_reviewed` with who got there first (their name) and when. */
  private async alreadyReviewed(by: string | null, at: Date | string | null): Promise<ApiProblem> {
    const names = await staffNames(this.handle.db, [by]);
    return new ApiProblem(409, "already_reviewed", undefined, {
      details: { by: by ? (names.get(by) ?? null) : null, at: at ? iso(at) : null },
    });
  }

  private toWarning(
    row: WarningRecord,
    names: Map<string, string>,
    paused: Set<string>,
  ): AuditWarningRow {
    const business = (ref: {
      id: string;
      name: string;
      status: AuditBusinessRef["status"];
      demo: boolean;
    }): AuditBusinessRef => ({ id: ref.id, name: ref.name, status: ref.status, demo: ref.demo });
    const detail: AuditWarningRow["detail"] = {};
    if (typeof row.detail.day === "string") detail.day = row.detail.day;
    for (const key of ["purchases", "minutes", "missingPoints"] as const) {
      if (typeof row.detail[key] === "number") detail[key] = row.detail[key];
    }
    return {
      id: row.id,
      rule: row.rule,
      code: row.code ? { codeId: row.benefit_code_id, masked: maskBenefitCode(row.code) } : null,
      businesses: [
        business({
          id: row.business_id,
          name: row.business_name,
          status: row.business_status,
          demo: row.business_demo,
        }),
        ...(row.day_businesses ?? []).map(business),
      ],
      detail,
      createdAt: iso(row.created_at),
      paused: row.rule === "business_paused" && paused.has(row.business_id),
      review:
        row.status === "reviewed" && row.reviewed_at && row.note
          ? {
              by: row.reviewed_by ? (names.get(row.reviewed_by) ?? null) : null,
              at: iso(row.reviewed_at),
              note: row.note,
            }
          : null,
    };
  }

  private toReport(row: ReportRecord, names: Map<string, string>): MissingReportRow {
    return {
      id: row.id,
      business: {
        id: row.business_id,
        name: row.business_name,
        status: row.business_status,
        demo: row.business_demo,
      },
      purchaseDate: row.purchase_date,
      approxAmountCrc: row.approx_amount_crc,
      note: row.note,
      code: { codeId: row.benefit_code_id, masked: maskBenefitCode(row.code) },
      createdAt: iso(row.created_at),
      review:
        row.status === "reviewed" && row.reviewed_at && row.review_note
          ? {
              by: row.reviewed_by ? (names.get(row.reviewed_by) ?? null) : null,
              at: iso(row.reviewed_at),
              note: row.review_note,
            }
          : null,
    };
  }
}
