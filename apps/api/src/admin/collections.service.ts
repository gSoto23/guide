import { Inject, Injectable } from "@nestjs/common";
import { and, eq, inArray, sql } from "drizzle-orm";
import { stringify } from "csv-stringify/sync";
import type {
  AdminCollections,
  AdminStatementRow,
  StatementDisplay,
  StatementPaymentInput,
} from "@guidesk/contracts";
import { user, type DbHandle } from "@guidesk/db";
import { costaRicaDate, neutralizeCell, previousMonthOf, statementStatusOn } from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import { AdminLogService } from "./admin-log.service.js";
import type { StaffCaller } from "./businesses.service.js";

type StatementRow = {
  id: string;
  business_id: string;
  business_name: string;
  month: string;
  sales_crc: number;
  commission_crc: number;
  credits_crc: number;
  total_crc: number;
  status: AdminStatementRow["status"];
  invoice_reference: string;
  due_on: string;
  paid_on: string | null;
  paid_method: AdminStatementRow["paidMethod"];
  reminder_1_at: Date | null;
  reminder_2_at: Date | null;
  called_at: Date | null;
  called_by: string | null;
  call_note: string | null;
  issued_at: Date;
  has_owner_email: boolean;
};

/** A5's order: what needs staff first (research D12). */
const DISPLAY_ORDER: Record<StatementDisplay, number> = {
  call: 0,
  overdue: 1,
  due: 2,
  guidesk_pays: 3,
  paid: 4,
  guidesk_paid: 5,
  settled_zero: 6,
};

/**
 * The statements every screen counts as overdue on `today` in Costa Rica, as `statementStatusOn`
 * reads one: unpaid, with a positive total, after their due day, whether or not the hourly
 * collections tick has marked them yet (spec 039 review). `s` is `business_statement`.
 */
export function lateStatements(today: string) {
  return sql`s.status <> 'paid' AND s.total_crc > 0 AND s.due_on < ${today}`;
}

/** `status` is the one the screens read, from `statementStatusOn`. */
function statementDisplay(row: {
  status: AdminStatementRow["status"];
  total_crc: number;
  paid_method: AdminStatementRow["paidMethod"];
  reminder_2_at: Date | null;
}): StatementDisplay {
  if (row.total_crc === 0 || row.paid_method === "none") return "settled_zero";
  if (row.status === "paid") return row.total_crc < 0 ? "guidesk_paid" : "paid";
  if (row.total_crc < 0) return "guidesk_pays";
  if (row.status === "overdue") return row.reminder_2_at ? "call" : "overdue";
  return "due";
}

const STATEMENT_COLUMNS = sql`
  s.id, s.business_id, b.name AS business_name, s.month, s.sales_crc, s.commission_crc,
  s.credits_crc,
  s.total_crc, s.status, s.invoice_reference, s.due_on::text AS due_on, s.paid_on::text AS paid_on,
  s.paid_method, s.reminder_1_at, s.reminder_2_at, s.called_at, s.called_by,
  s.call_note, s.issued_at,
  EXISTS (SELECT 1 FROM business_access a WHERE a.business_id = s.business_id
    AND a.role = 'owner' AND a.status = 'active') AS has_owner_email`;

/** The accounting export's columns (contracts/money-api.md). */
const CSV_HEADER = [
  "business",
  "month",
  "invoice_reference",
  "commission_crc",
  "credits_crc",
  "total_crc",
  "status",
  "due_on",
  "paid_on",
  "paid_method",
];

/**
 * «Cobros a comercios» (spec 031 US2, A5; FR-011 to FR-017): a month's statements with their
 * tiles, payments recorded by staff after a passkey check, undoing one while no payout depends on
 * it, calls after the second reminder, and the accounting export. Every write is in the admin
 * audit log, in its own transaction (SEC-27).
 */
@Injectable()
export class CollectionsService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly log: AdminLogService,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /**
   * `GET v1/admin/collections?month=`: the last closed month by default, in Costa Rica. The tiles
   * count the rows shown (spec 035 FR-012).
   */
  async list(month?: string): Promise<AdminCollections> {
    const theMonth = month ?? previousMonthOf(costaRicaDate(new Date()).slice(0, 7));
    const { rows } = await this.tx.execute<StatementRow>(sql`
      SELECT ${STATEMENT_COLUMNS}
      FROM business_statement s
      JOIN business b ON b.id = s.business_id
      WHERE s.month = ${theMonth}
    `);
    const names = await this.staffNames(rows);
    const today = costaRicaDate(new Date());
    const statements = rows
      .map((row) => this.toRow(row, names, today))
      .sort(
        (a, b) =>
          DISPLAY_ORDER[a.display] - DISPLAY_ORDER[b.display] ||
          a.business.name.localeCompare(b.business.name, "es"),
      );
    const tile = (list: AdminStatementRow[], amount: (row: AdminStatementRow) => number) => ({
      amountCrc: list.reduce((sum, row) => sum + amount(row), 0),
      count: list.length,
    });
    const owed = statements.filter((row) => row.totalCrc > 0);
    const issued = rows.map((row) => new Date(row.issued_at).getTime());
    return {
      month: theMonth,
      issuedOn: issued.length > 0 ? costaRicaDate(new Date(Math.min(...issued))) : null,
      tiles: {
        commissions: tile(statements, (row) => row.commissionCrc),
        collected: tile(
          owed.filter((row) => row.status === "paid"),
          (row) => row.totalCrc,
        ),
        overdue: tile(
          owed.filter((row) => row.status === "overdue"),
          (row) => row.totalCrc,
        ),
      },
      statements,
    };
  }

  /**
   * `POST v1/admin/statements/:id/payment` (step-up): the business paid Guidesk, or Guidesk paid a
   * shop whose total is negative. The row lock makes two marks record once.
   */
  async markPaid(
    caller: StaffCaller,
    statementId: string,
    input: StatementPaymentInput,
  ): Promise<AdminStatementRow> {
    const before = await this.locked(statementId);
    if (before.status === "paid") throw new ApiProblem(409, "already_paid");
    // Not in the future and not before the statement was issued (FR-012, review NIT 14).
    const issuedOn = costaRicaDate(new Date(before.issued_at));
    if (input.paidOn > costaRicaDate(new Date()) || input.paidOn < issuedOn) {
      throw new ApiProblem(422, "invalid_paid_on");
    }
    await this.tx.execute(sql`
      UPDATE business_statement
      SET status = 'paid', paid_on = ${input.paidOn}, paid_method = ${input.method},
        paid_by = ${caller.userId}
      WHERE id = ${statementId}
    `);
    const after = await this.read(statementId);
    await this.log.record({
      staffUserId: caller.userId,
      action: "statement.paid",
      targetKind: "statement",
      targetId: statementId,
      businessId: before.business_id,
      before: this.snapshot(before),
      after: this.snapshot(after),
    });
    return this.toRow(after, await this.staffNames([after]), costaRicaDate(new Date()));
  }

  /**
   * `DELETE v1/admin/statements/:id/payment` (step-up): back to due or overdue by date. Refused
   * once a payout holds a host's share of one of its purchases (FR-016). It first takes the bank
   * export's lock (audit B4, D-06): an export that has frozen this statement's shares commits
   * before the check below runs, and one that starts later sees the statement unpaid.
   */
  async undoPayment(caller: StaffCaller, statementId: string): Promise<AdminStatementRow> {
    await this.tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('payout_batch.export'))`);
    const before = await this.locked(statementId);
    if (before.status !== "paid" || before.paid_method === "none") {
      throw new ApiProblem(409, "not_paid");
    }
    const { rows } = await this.tx.execute(sql`
      SELECT 1 FROM business_statement_line l
      JOIN host_earning e ON e.purchase_id = l.purchase_id
      JOIN payout_line pl ON pl.host_earning_id = e.id
      WHERE l.statement_id = ${statementId}
      LIMIT 1
    `);
    if (rows.length > 0) throw new ApiProblem(409, "payout_depends");
    // Only a positive total can be overdue: a shop Guidesk pays waits as sent.
    const status =
      Number(before.total_crc) > 0 && costaRicaDate(new Date()) > before.due_on
        ? "overdue"
        : "sent";
    await this.tx.execute(sql`
      UPDATE business_statement
      SET status = ${status}, paid_on = NULL, paid_method = NULL, paid_by = NULL
      WHERE id = ${statementId}
    `);
    const after = await this.read(statementId);
    await this.log.record({
      staffUserId: caller.userId,
      action: "statement.payment_undone",
      targetKind: "statement",
      targetId: statementId,
      businessId: before.business_id,
      before: this.snapshot(before),
      after: this.snapshot(after),
    });
    return this.toRow(after, await this.staffNames([after]), costaRicaDate(new Date()));
  }

  /** `POST v1/admin/statements/:id/call`: who called an unpaid business, when, and a short note. */
  async recordCall(
    caller: StaffCaller,
    statementId: string,
    note: string,
  ): Promise<AdminStatementRow> {
    const before = await this.locked(statementId);
    if (before.status === "paid") throw new ApiProblem(409, "already_paid");
    await this.tx.execute(sql`
      UPDATE business_statement
      SET called_at = now(), called_by = ${caller.userId}, call_note = ${note}
      WHERE id = ${statementId}
    `);
    const after = await this.read(statementId);
    await this.log.record({
      staffUserId: caller.userId,
      action: "statement.called",
      targetKind: "statement",
      targetId: statementId,
      businessId: before.business_id,
      before: { callNote: before.call_note },
      after: { callNote: note },
    });
    return this.toRow(after, await this.staffNames([after]), costaRicaDate(new Date()));
  }

  /** `GET v1/admin/collections/export?month=`: one row per statement, for accounting (FR-017). */
  async exportCsv(caller: StaffCaller, month?: string): Promise<{ month: string; csv: string }> {
    const collections = await this.list(month);
    const rows = collections.statements.map((row) => [
      neutralizeCell(row.business.name),
      collections.month,
      neutralizeCell(row.invoiceReference),
      String(row.commissionCrc),
      String(row.creditsCrc),
      String(row.totalCrc),
      row.status,
      row.dueOn,
      row.paidOn ?? "",
      row.paidMethod ?? "",
    ]);
    await this.log.record({
      staffUserId: caller.userId,
      action: "collections.exported",
      targetKind: "statement",
      targetId: collections.month,
      after: { month: collections.month, statements: rows.length },
    });
    return {
      month: collections.month,
      csv: `\uFEFF${stringify([CSV_HEADER, ...rows], { record_delimiter: "windows" })}`,
    };
  }

  /**
   * The names of the staff who recorded calls. A user's row is visible only to themself under the
   * row-level security of `user`, so staff names come from the system handle, for staff ids only.
   */
  private async staffNames(rows: StatementRow[]): Promise<Map<string, string>> {
    const ids = [...new Set(rows.flatMap((row) => (row.called_by ? [row.called_by] : [])))];
    if (ids.length === 0) return new Map();
    const found = await this.handle.db
      .select({ id: user.id, name: user.name, email: user.email })
      .from(user)
      .where(and(inArray(user.id, ids), eq(user.isStaff, true)));
    return new Map(found.map((row) => [row.id, row.name || row.email]));
  }

  private async locked(statementId: string): Promise<StatementRow> {
    const { rows } = await this.tx.execute<StatementRow>(sql`
      SELECT ${STATEMENT_COLUMNS}
      FROM business_statement s
      JOIN business b ON b.id = s.business_id
      WHERE s.id = ${statementId}
      FOR UPDATE OF s
    `);
    if (!rows[0]) throw new ApiProblem(404, "not_found");
    return rows[0];
  }

  private async read(statementId: string): Promise<StatementRow> {
    const { rows } = await this.tx.execute<StatementRow>(sql`
      SELECT ${STATEMENT_COLUMNS}
      FROM business_statement s
      JOIN business b ON b.id = s.business_id
      WHERE s.id = ${statementId}
    `);
    return rows[0]!;
  }

  private snapshot(row: StatementRow): Record<string, unknown> {
    return { status: row.status, paidOn: row.paid_on, paidMethod: row.paid_method };
  }

  /** `today` in Costa Rica: a statement past its due day reads overdue (spec 039 review). */
  private toRow(row: StatementRow, names: Map<string, string>, today: string): AdminStatementRow {
    const totalCrc = Number(row.total_crc);
    const status = statementStatusOn({ status: row.status, totalCrc, dueOn: row.due_on }, today);
    return {
      id: row.id,
      business: { id: row.business_id, name: row.business_name },
      salesCrc: Number(row.sales_crc),
      commissionCrc: Number(row.commission_crc),
      creditsCrc: Number(row.credits_crc),
      totalCrc,
      status,
      display: statementDisplay({ ...row, status, total_crc: totalCrc }),
      invoiceReference: row.invoice_reference,
      dueOn: row.due_on,
      paidOn: row.paid_on,
      paidMethod: row.paid_method,
      reminders: (row.reminder_1_at ? 1 : 0) + (row.reminder_2_at ? 1 : 0),
      call: row.called_at
        ? {
            at: new Date(row.called_at).toISOString(),
            by: (row.called_by && names.get(row.called_by)) ?? "",
            note: row.call_note ?? "",
          }
        : null,
      hasOwnerEmail: row.has_owner_email,
    };
  }
}
