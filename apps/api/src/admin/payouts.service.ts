import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { stringify } from "csv-stringify/sync";
import type {
  AdminPayoutBatch,
  AdminPayoutHost,
  AdminPayouts,
  PayoutBatchPaidInput,
} from "@guidesk/contracts";
import type { DbHandle } from "@guidesk/db";
import {
  costaRicaDate,
  formatColones,
  neutralizeCell,
  nextMonthOf,
  payoutDateOn,
  payoutReference,
  planHostPayout,
  type HostPayoutLine,
} from "@guidesk/domain";
import {
  renderPayoutDetailsRequest,
  renderPayoutPaid,
  formatDate,
  type EmailLocale,
} from "@guidesk/emails";
import { ApiProblem } from "../common/problem.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import { MemberNotices } from "../tenancy/member-notices.js";
import { AdminLogService } from "./admin-log.service.js";
import { BankList } from "./bank-list.js";
import type { StaffCaller } from "./businesses.service.js";

/** «Pedir datos» at most once a week per workspace (FR-033). */
const REQUEST_EVERY_DAYS = 7;
const CLOSED_BATCHES = 12;

/** The bank list's columns (contracts/money-api.md). */
const CSV_HEADER = ["holder_name", "holder_id", "method", "account", "amount_crc", "reference"];

type OpenShareRow = {
  workspace_id: string;
  purchase_id: string;
  earning_ids: string[];
  open_crc: number;
  earned_at: Date;
  business_name: string;
  settled: boolean;
};

type HostRow = {
  id: string;
  name: string;
  demo: boolean;
  hint: string | null;
  /** `changed_at` as Postgres prints it, so it casts back without losing microseconds. */
  details_changed_at: string | null;
  requested_at: Date | null;
};

type BatchRow = {
  id: string;
  payout_on: string;
  status: AdminPayoutBatch["status"];
  created_at: Date;
  export_count: number;
  last_exported_at: Date | null;
  closed_at: Date | null;
  demo: boolean;
};

type PayoutRow = {
  id: string;
  batch_id: string;
  workspace_id: string | null;
  name: string | null;
  details_hint: string;
  details_changed_at: string | null;
  /** Pending, and its workspace's details are gone or not the ones frozen (review S2). */
  details_changed: boolean;
  amount_crc: number;
  status: "pending" | "paid" | "released";
  paid_on: string | null;
};

interface PlannedHost extends HostPayoutLine {
  workspaceId: string;
  name: string;
  demo: boolean;
  hint: string | null;
  detailsChangedAt: string | null;
  requestedAt: Date | null;
}

/** A payout's columns; `details_changed` needs `payout_details d` joined on the workspace. */
const PAYOUT_COLUMNS = sql`p.id, p.batch_id, p.workspace_id, p.details_hint,
  p.details_changed_at::text AS details_changed_at,
  (p.status = 'pending' AND (d.workspace_id IS NULL
    OR p.details_changed_at IS DISTINCT FROM d.changed_at)) AS details_changed,
  p.amount_crc, p.status, p.paid_on::text AS paid_on`;

const BATCH_COLUMNS = sql`id, payout_on::text AS payout_on, status, created_at, export_count,
  last_exported_at, closed_at, demo`;

/**
 * «Pagos a hosts» (spec 031 US5, A6; FR-031 to FR-038, research D9). The month's payout is
 * computed live from the shares in no payout yet. The bank export freezes the ready hosts in one
 * pending batch under an advisory lock (a share's line is unique, so it is never frozen twice) and
 * is the only place payout details are decrypted, through `BankList`. «Marcar como pagados» pays
 * the confirmed payouts and releases the rest, whose shares become payable again. Reads across
 * workspaces use the system handle, as the rest of the admin portal does; every write is in the
 * request's transaction, under staff row-level security, with its admin audit record (SEC-27).
 */
@Injectable()
export class PayoutsService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly log: AdminLogService,
    private readonly notices: MemberNotices,
    private readonly bankList: BankList,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /**
   * `GET v1/admin/payouts`. With `includeDemo` the lists and the tiles count the demo hosts and
   * batches too, so the numbers match the rows shown (spec 035 FR-012); the bank list and «Pagado»
   * never include demo (spec 031b FR-021).
   */
  async list(includeDemo = false, now = new Date()): Promise<AdminPayouts> {
    const { payoutOn, hosts } = await this.plan(now, { includeDemo });
    const listed: AdminPayoutHost[] = hosts.map((host) => ({
      workspaceId: host.workspaceId,
      name: host.name,
      hint: host.hint,
      purchases: host.purchases,
      amountCrc: host.amountCrc,
      waitingCrc: host.waitingCrc,
      status: host.status,
      waitingFor: host.waitingFor,
      rollsTo: host.status === "rolls_over" ? nextMonthOf(payoutOn.slice(0, 7)) : null,
      detailsRequestedAt: host.requestedAt ? new Date(host.requestedAt).toISOString() : null,
      demo: host.demo,
    }));
    const tile = (list: AdminPayoutHost[], amount: (host: AdminPayoutHost) => number) => ({
      amountCrc: list.reduce((sum, host) => sum + amount(host), 0),
      count: list.length,
    });
    const batches = await this.batches(includeDemo ? sql`TRUE` : sql`NOT demo`, CLOSED_BATCHES + 1);
    return {
      payoutOn,
      // `plan` already left demo hosts out unless they were asked for.
      tiles: {
        ready: tile(
          listed.filter((host) => host.status === "ready"),
          (host) => host.amountCrc,
        ),
        waiting: tile(
          listed.filter((host) => host.waitingCrc !== 0),
          (host) => host.waitingCrc,
        ),
        rollsOver: tile(
          listed.filter((host) => host.status === "rolls_over"),
          (host) => host.amountCrc,
        ),
      },
      hosts: listed,
      pendingBatch: batches.find((batch) => batch.status === "pending") ?? null,
      batches: batches.filter((batch) => batch.status === "closed").slice(0, CLOSED_BATCHES),
    };
  }

  /**
   * `POST v1/admin/payouts/request-details` (FR-033): emails the owners of a host that has a
   * payout of ₡5,000 or more and no details, at most once every 7 days.
   */
  async requestDetails(caller: StaffCaller, workspaceId: string): Promise<{ requestedAt: string }> {
    await this.tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`payout.details_requested:${workspaceId}`}))`,
    );
    const { hosts } = await this.plan(new Date(), { onlyWorkspace: workspaceId });
    const host = hosts[0];
    if (!host || host.status !== "missing_details") {
      throw new ApiProblem(409, "details_not_needed");
    }
    const { rows } = await this.tx.execute<{ requested_at: Date | null }>(sql`
      SELECT max(created_at) AS requested_at FROM admin_action
      WHERE action = 'payout.details_requested' AND target_kind = 'workspace'
        AND target_id = ${workspaceId}
        AND created_at > now() - make_interval(days => ${REQUEST_EVERY_DAYS})
    `);
    if (rows[0]?.requested_at) throw new ApiProblem(429, "details_requested_recently");
    await this.log.record({
      staffUserId: caller.userId,
      action: "payout.details_requested",
      targetKind: "workspace",
      targetId: workspaceId,
      after: { amountCrc: host.amountCrc },
    });
    this.requestDb.afterCommit(() =>
      this.notices.toOwners(workspaceId, "payout.details_request", (locale) =>
        renderPayoutDetailsRequest(locale, {
          amount: formatColones(host.amountCrc, locale),
          earningsLink: this.earningsLink(locale),
        }),
      ),
    );
    return { requestedAt: new Date().toISOString() };
  }

  /**
   * `POST v1/admin/payouts/export` (step-up; FR-034, FR-035): the pending batch's bank list,
   * freezing the ready hosts into a new batch when none is pending. Logged every time.
   */
  async exportCsv(caller: StaffCaller): Promise<{ payoutOn: string; csv: string }> {
    await this.tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('payout_batch.export'))`);
    const { rows: pending } = await this.tx.execute<BatchRow>(sql`
      SELECT ${BATCH_COLUMNS} FROM payout_batch WHERE status = 'pending' FOR UPDATE
    `);
    let batch = pending[0];
    let frozen = false;
    if (!batch) {
      batch = await this.freeze(caller);
      frozen = true;
    }
    const { rows: updated } = await this.tx.execute<BatchRow>(sql`
      UPDATE payout_batch SET export_count = export_count + 1, last_exported_at = now()
      WHERE id = ${batch.id}
      RETURNING ${BATCH_COLUMNS}
    `);
    const payouts = await this.batchPayouts(this.tx, batch.id);
    // Only the details frozen with each payout are paid (review S2): a payout whose details
    // changed since, or whose workspace is gone, is left out of the list and flagged in A6.
    const accounts = await this.bankList.accounts(
      payouts.flatMap((payout) =>
        payout.workspace_id && payout.details_changed_at
          ? [{ workspaceId: payout.workspace_id, changedAt: payout.details_changed_at }]
          : [],
      ),
    );
    const listed = payouts.flatMap((payout) => {
      const account = payout.workspace_id ? accounts.get(payout.workspace_id) : undefined;
      return account ? [{ payout, account }] : [];
    });
    await this.log.record({
      staffUserId: caller.userId,
      action: "payout.exported",
      targetKind: "payout_batch",
      targetId: batch.id,
      after: {
        payoutOn: batch.payout_on,
        frozen,
        payouts: listed.length,
        amountCrc: listed.reduce((sum, { payout }) => sum + payout.amount_crc, 0),
        leftOut: payouts.length - listed.length,
        exportCount: updated[0]?.export_count ?? null,
      },
    });
    const rows = listed.map(({ payout, account }) => [
      neutralizeCell(account.holderName),
      neutralizeCell(account.holderId),
      account.method,
      neutralizeCell(account.number),
      String(payout.amount_crc),
      payoutReference(batch.payout_on, payout.id),
    ]);
    return {
      payoutOn: batch.payout_on,
      csv: `\uFEFF${stringify([CSV_HEADER, ...rows], { record_delimiter: "windows" })}`,
    };
  }

  /**
   * `POST v1/admin/payouts/batches/:id/paid` (step-up; FR-036, FR-037): the confirmed payouts
   * become paid on `paidOn`; the rest are released and their shares return to the next payout.
   */
  async markPaid(
    caller: StaffCaller,
    batchId: string,
    input: PayoutBatchPaidInput,
  ): Promise<AdminPayoutBatch> {
    const { rows: found } = await this.tx.execute<BatchRow>(sql`
      SELECT ${BATCH_COLUMNS} FROM payout_batch WHERE id = ${batchId} FOR UPDATE
    `);
    const batch = found[0];
    if (!batch) throw new ApiProblem(404, "not_found");
    if (batch.status !== "pending") throw new ApiProblem(409, "batch_not_pending");
    const payouts = await this.batchPayouts(this.tx, batchId);
    const ids = new Set(payouts.map((payout) => payout.id));
    const paidIds = [...new Set(input.payoutIds)];
    if (paidIds.some((id) => !ids.has(id))) throw new ApiProblem(422, "invalid_payout_selection");
    const today = costaRicaDate(new Date());
    if (input.paidOn > today || input.paidOn < costaRicaDate(new Date(batch.created_at))) {
      throw new ApiProblem(422, "invalid_paid_on");
    }
    const paid = new Set(paidIds);
    const released = payouts.filter((payout) => !paid.has(payout.id)).map((payout) => payout.id);
    const asArray = (list: string[]) => `{${list.join(",")}}`;
    if (paidIds.length > 0) {
      await this.tx.execute(sql`
        UPDATE payout SET status = 'paid', paid_on = ${input.paidOn}, paid_by = ${caller.userId}
        WHERE id = ANY(${asArray(paidIds)}::uuid[])
      `);
    }
    if (released.length > 0) {
      await this.tx.execute(sql`
        UPDATE payout SET status = 'released' WHERE id = ANY(${asArray(released)}::uuid[])
      `);
      await this.tx.execute(sql`
        DELETE FROM payout_line WHERE payout_id = ANY(${asArray(released)}::uuid[])
      `);
    }
    await this.tx.execute(sql`
      UPDATE payout_batch SET status = 'closed', closed_at = now() WHERE id = ${batchId}
    `);
    const paidPayouts = payouts.filter((payout) => paid.has(payout.id));
    await this.log.record({
      staffUserId: caller.userId,
      action: "payout.paid",
      targetKind: "payout_batch",
      targetId: batchId,
      before: { status: "pending", payouts: payouts.length },
      after: {
        status: "closed",
        paidOn: input.paidOn,
        paid: paidPayouts.length,
        paidCrc: paidPayouts.reduce((sum, payout) => sum + payout.amount_crc, 0),
        released: released.length,
        // Which payouts left the bank and for how much (FR-038, review NIT 10); ids, no names.
        payouts: payouts.map((payout) => ({
          id: payout.id,
          amountCrc: payout.amount_crc,
          status: paid.has(payout.id) ? "paid" : "released",
        })),
      },
    });
    this.requestDb.afterCommit(async () => {
      for (const payout of paidPayouts) {
        if (!payout.workspace_id) continue;
        await this.notices.toOwners(payout.workspace_id, "payout.paid", (locale) =>
          renderPayoutPaid(locale, {
            amount: formatColones(payout.amount_crc, locale),
            paidOn: formatDate(locale, new Date(`${input.paidOn}T12:00:00Z`)),
            hint: payout.details_hint,
            earningsLink: this.earningsLink(locale),
          }),
        );
      }
    });
    const [closed] = await this.batches(sql`id = ${batchId}`, 1, this.tx);
    return closed!;
  }

  /** Freezes the ready hosts into a new pending batch (research D9); 409 when none is ready. */
  private async freeze(caller: StaffCaller): Promise<BatchRow> {
    const { payoutOn, hosts } = await this.plan(new Date(), { freezing: true });
    const ready = hosts.filter((host) => host.status === "ready" && host.hint !== null);
    if (ready.length === 0) throw new ApiProblem(409, "no_ready_payouts");
    const { rows } = await this.tx.execute<BatchRow>(sql`
      INSERT INTO payout_batch (payout_on, created_by) VALUES (${payoutOn}, ${caller.userId})
      RETURNING ${BATCH_COLUMNS}
    `);
    const batch = rows[0]!;
    const values = ready.map(
      (host) =>
        sql`(${batch.id}, ${host.workspaceId}, ${host.amountCrc}, ${host.hint},
          ${host.detailsChangedAt}::timestamptz)`,
    );
    const { rows: payouts } = await this.tx.execute<{ id: string; workspace_id: string }>(sql`
      INSERT INTO payout (batch_id, workspace_id, amount_crc, details_hint, details_changed_at)
      VALUES ${sql.join(values, sql`, `)}
      RETURNING id, workspace_id
    `);
    const payoutOf = new Map(payouts.map((payout) => [payout.workspace_id, payout.id]));
    const ids = ready.flatMap((host) =>
      host.earningIds.map((earningId) => ({
        payoutId: payoutOf.get(host.workspaceId)!,
        earningId,
      })),
    );
    // One statement for every line: the amounts come from the ledger, not from the client.
    await this.tx.execute(sql`
      INSERT INTO payout_line (payout_id, host_earning_id, amount_crc)
      SELECT l.payout_id, e.id, e.amount_crc
      FROM unnest(${`{${ids.map((line) => line.payoutId).join(",")}}`}::uuid[],
        ${`{${ids.map((line) => line.earningId).join(",")}}`}::uuid[]) AS l(payout_id, earning_id)
      JOIN host_earning e ON e.id = l.earning_id
    `);
    return batch;
  }

  /**
   * The month's payout as of `now`: per host workspace with shares due by the payout date, its
   * line (FR-031). Two queries for any number of hosts. A freeze takes only the shares whose
   * payable day has come by today (FR-020). Demo shares are left out unless a list asks for them,
   * so a freeze, the bank list and payout emails never see one (spec 031b FR-018, FR-019).
   */
  private async plan(
    now: Date,
    {
      onlyWorkspace,
      freezing = false,
      includeDemo = false,
    }: { onlyWorkspace?: string; freezing?: boolean; includeDemo?: boolean } = {},
  ): Promise<{ payoutOn: string; hosts: PlannedHost[] }> {
    const today = costaRicaDate(now);
    const payoutOn = payoutDateOn(today);
    const scope = onlyWorkspace ? sql`AND he.workspace_id = ${onlyWorkspace}` : sql``;
    const demo = includeDemo ? sql`` : sql`AND NOT he.demo`;
    const { rows: shares } = await this.handle.db.execute<OpenShareRow>(sql`
      WITH open AS (
        SELECT he.id, he.workspace_id, he.purchase_id, he.amount_crc, he.earned_at
        FROM host_earning he
        WHERE he.workspace_id IS NOT NULL ${scope} ${demo}
          AND NOT EXISTS (SELECT 1 FROM payout_line pl WHERE pl.host_earning_id = he.id)
      ), settlement AS (
        SELECT l.purchase_id, bool_and(s.status = 'paid') AS settled
        FROM business_statement_line l
        JOIN business_statement s ON s.id = l.statement_id
        WHERE l.purchase_id IN (SELECT purchase_id FROM open)
        GROUP BY l.purchase_id
      )
      SELECT o.workspace_id, o.purchase_id, array_agg(o.id::text) AS earning_ids,
        sum(o.amount_crc)::int AS open_crc, min(o.earned_at) AS earned_at,
        b.name AS business_name, coalesce(st.settled, false) AS settled
      FROM open o
      JOIN purchase pu ON pu.id = o.purchase_id
      JOIN business b ON b.id = pu.business_id
      LEFT JOIN settlement st ON st.purchase_id = o.purchase_id
      GROUP BY o.workspace_id, o.purchase_id, b.name, st.settled
    `);
    const byWorkspace = new Map<string, OpenShareRow[]>();
    for (const share of shares) {
      byWorkspace.set(share.workspace_id, [...(byWorkspace.get(share.workspace_id) ?? []), share]);
    }
    if (byWorkspace.size === 0) return { payoutOn, hosts: [] };
    const { rows: found } = await this.handle.db.execute<HostRow>(sql`
      SELECT w.id, w.name, w.demo, d.hint, d.changed_at::text AS details_changed_at,
        (SELECT max(a.created_at) FROM admin_action a
          WHERE a.action = 'payout.details_requested' AND a.target_kind = 'workspace'
            AND a.target_id = w.id::text) AS requested_at
      FROM workspace w
      LEFT JOIN payout_details d ON d.workspace_id = w.id
      WHERE w.id = ANY(${`{${[...byWorkspace.keys()].join(",")}}`}::uuid[])
    `);
    const hosts: PlannedHost[] = [];
    for (const host of found) {
      const line = planHostPayout(
        (byWorkspace.get(host.id) ?? []).map((share) => ({
          purchaseId: share.purchase_id,
          earningIds: share.earning_ids,
          openCrc: share.open_crc,
          earnedOn: costaRicaDate(new Date(share.earned_at)),
          settled: share.settled,
          businessName: share.business_name,
        })),
        host.hint !== null,
        payoutOn,
        freezing ? today : undefined,
      );
      if (line) {
        hosts.push({
          ...line,
          workspaceId: host.id,
          name: host.name,
          demo: host.demo,
          hint: host.hint,
          detailsChangedAt: host.details_changed_at,
          requestedAt: host.requested_at,
        });
      }
    }
    hosts.sort((a, b) => b.amountCrc - a.amountCrc || a.name.localeCompare(b.name, "es"));
    return { payoutOn, hosts };
  }

  /** Batches with their payouts, newest first: two queries with the system handle. */
  private async batches(
    where: ReturnType<typeof sql>,
    limit: number,
    db: Pick<DbHandle["db"], "execute"> = this.handle.db,
  ): Promise<AdminPayoutBatch[]> {
    const { rows } = await db.execute<BatchRow>(sql`
      SELECT ${BATCH_COLUMNS} FROM payout_batch WHERE ${where}
      ORDER BY (status = 'pending') DESC, created_at DESC LIMIT ${limit}
    `);
    if (rows.length === 0) return [];
    const { rows: payouts } = await db.execute<PayoutRow>(sql`
      SELECT ${PAYOUT_COLUMNS}, w.name
      FROM payout p
      LEFT JOIN workspace w ON w.id = p.workspace_id
      LEFT JOIN payout_details d ON d.workspace_id = p.workspace_id
      WHERE p.batch_id = ANY(${`{${rows.map((row) => row.id).join(",")}}`}::uuid[])
      ORDER BY p.amount_crc DESC, p.id
    `);
    // Inside the request's transaction staff cannot read workspaces: their names come from the
    // system handle then.
    const unnamed = [
      ...new Set(
        payouts.flatMap((payout) =>
          payout.name === null && payout.workspace_id ? [payout.workspace_id] : [],
        ),
      ),
    ];
    if (unnamed.length > 0) {
      const { rows: names } = await this.handle.db.execute<{ id: string; name: string }>(sql`
        SELECT id, name FROM workspace WHERE id = ANY(${`{${unnamed.join(",")}}`}::uuid[])
      `);
      const nameOf = new Map(names.map((row) => [row.id, row.name]));
      for (const payout of payouts) {
        if (payout.name === null && payout.workspace_id) {
          payout.name = nameOf.get(payout.workspace_id) ?? null;
        }
      }
    }
    return rows.map((row) => ({
      id: row.id,
      payoutOn: row.payout_on,
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
      exportCount: row.export_count,
      lastExportedAt: row.last_exported_at ? new Date(row.last_exported_at).toISOString() : null,
      closedAt: row.closed_at ? new Date(row.closed_at).toISOString() : null,
      demo: row.demo,
      payouts: payouts
        .filter((payout) => payout.batch_id === row.id)
        .map((payout) => ({
          id: payout.id,
          workspaceId: payout.workspace_id,
          name: payout.name ?? "",
          hint: payout.details_hint,
          detailsChanged: payout.details_changed,
          amountCrc: payout.amount_crc,
          status: payout.status,
          paidOn: payout.paid_on,
        })),
    }));
  }

  /** A batch's pending payouts, the ones the bank list and «Pagado» act on; never a demo one. */
  private async batchPayouts(
    db: Pick<DbHandle["db"], "execute">,
    batchId: string,
  ): Promise<PayoutRow[]> {
    const { rows } = await db.execute<PayoutRow>(sql`
      SELECT ${PAYOUT_COLUMNS}, NULL AS name
      FROM payout p
      LEFT JOIN payout_details d ON d.workspace_id = p.workspace_id
      WHERE p.batch_id = ${batchId} AND p.status = 'pending' AND NOT p.demo
      ORDER BY p.amount_crc DESC, p.id
    `);
    return rows;
  }

  private earningsLink(locale: EmailLocale): string {
    return `${this.config.PORTAL_URL}/${locale}/earnings`;
  }
}
