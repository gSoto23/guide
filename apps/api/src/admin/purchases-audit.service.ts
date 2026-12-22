import { Inject, Injectable } from "@nestjs/common";
import { stringify } from "csv-stringify/sync";
import { sql } from "drizzle-orm";
import type {
  AuditPage,
  AuditPurchaseDetail,
  AuditPurchaseRow,
  CodeLookup,
  PurchaseReviewInput,
} from "@guidesk/contracts";
import { businessOwnerAddresses, type DbHandle } from "@guidesk/db";
import {
  ADMIN_AUDIT_PAGE_SIZE,
  costaRicaDate,
  formatColones,
  isLateArrival,
  locationVerdict,
  maskBenefitCode,
  neutralizeCell,
} from "@guidesk/domain";
import { renderPurchaseClarification, toEmailLocale } from "@guidesk/emails";
import type { MediaStoragePort } from "@guidesk/integrations";
import { ApiProblem } from "../common/problem.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import { OutboxService } from "../notifications/outbox.service.js";
import { MEDIA_STORAGE } from "../uploads/media.provider.js";
import { AdminLogService } from "./admin-log.service.js";
import {
  PURCHASE_FLAGGED,
  PURCHASE_ROW_COLUMNS,
  TO_REVIEW,
  auditCounts,
  iso,
  madeAtLabel,
  monthBounds,
  staffNames,
  type PurchaseRowRecord,
} from "./audit-reads.js";
import type { StaffCaller } from "./businesses.service.js";

type DetailRecord = PurchaseRowRecord & {
  validated_at: Date | string;
  registered_role: "owner" | "cashier" | null;
  photo_status: string | null;
  photo_key: string | null;
  guidesk_commission_bp: number;
  host_commission_bp: number;
};

type StaffChangeRecord = {
  kind: "correction" | "cancellation";
  total_before: number;
  total_after: number | null;
  reason: string;
  changed_by: string | null;
  changed_at: Date | string;
};

const FROM_PURCHASES = sql`
  FROM purchase p
  JOIN business b ON b.id = p.business_id
  LEFT JOIN purchase_review r ON r.purchase_id = p.id`;

export interface PurchasesQuery {
  tab: "invoices" | "all";
  month?: string;
  businessId?: string;
  codeId?: string;
  /** Spec 039: only the purchases registered without a receipt photo. */
  photo?: "none";
  page: number;
}

/** The most rows one export holds; a longer list is refused rather than cut (spec 039 review). */
const PURCHASES_EXPORT_MAX = 10_000;

const CSV_HEADER = [
  "purchase_id",
  "business",
  "made_at",
  "received_at",
  "code",
  "total_crc",
  "commission_crc",
  "photo",
  "location",
  "distance_m",
  "late",
  "odd_time",
  "code_warned",
  "state",
  "review",
];

/**
 * «Facturas por revisar» and «Todas las compras» (A4; spec 033 US3, US5): purchases with their
 * location verdict, both times and flags; the invoice photo through a short-lived link; «Factura
 * correcta» and «Pedir aclaración», which emails the business's owners after the review commits.
 * Responses never carry coordinates, and codes are masked unless staff looked one up (FR-032).
 */
@Injectable()
export class PurchasesAuditService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly log: AdminLogService,
    private readonly outbox: OutboxService,
    // The system handle (T-02): staff's own context can't read other people's accounts, so it reads
    // here staff names (staffNames) and the owners' addresses and languages (businessOwnerAddresses).
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(MEDIA_STORAGE) private readonly media: MediaStoragePort,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /** `GET v1/admin/purchases` (FR-017, FR-027). */
  async list(query: PurchasesQuery): Promise<AuditPage<AuditPurchaseRow>> {
    const { where, order } = this.filter(query);
    const { rows } = await this.tx.execute<PurchaseRowRecord>(sql`
      SELECT ${PURCHASE_ROW_COLUMNS} ${FROM_PURCHASES}
       WHERE ${where}
       ORDER BY ${order}
       LIMIT ${ADMIN_AUDIT_PAGE_SIZE + 1} OFFSET ${(query.page - 1) * ADMIN_AUDIT_PAGE_SIZE}
    `);
    const fullCode = query.tab === "all" && query.codeId !== undefined;
    return {
      items: rows.slice(0, ADMIN_AUDIT_PAGE_SIZE).map((row) => this.toRow(row, fullCode)),
      page: query.page,
      hasMore: rows.length > ADMIN_AUDIT_PAGE_SIZE,
      counts: await auditCounts(this.tx),
    };
  }

  /**
   * `GET v1/admin/purchases/export` (spec 039 review): the list «Compras» shows, every page, as a
   * CSV for a spreadsheet. Like the list it never carries coordinates, and codes stay masked; cells
   * a spreadsheet would run as formulas are neutralized. Logged as `purchases.exported`.
   */
  async exportCsv(
    caller: StaffCaller,
    query: Omit<PurchasesQuery, "page">,
  ): Promise<{ name: string; csv: string }> {
    const { where, order } = this.filter(query);
    const { rows } = await this.tx.execute<PurchaseRowRecord>(sql`
      SELECT ${PURCHASE_ROW_COLUMNS} ${FROM_PURCHASES}
       WHERE ${where}
       ORDER BY ${order}
       LIMIT ${PURCHASES_EXPORT_MAX + 1}
    `);
    if (rows.length > PURCHASES_EXPORT_MAX) throw new ApiProblem(422, "validation_failed");
    const lines = rows.map((record) => {
      const row = this.toRow(record, false);
      return [
        row.id,
        neutralizeCell(row.business.name),
        row.deviceTime,
        row.receivedAt,
        neutralizeCell(row.code.masked),
        String(row.totalCrc),
        String(row.commissionCrc),
        row.hasPhoto ? "yes" : "no",
        row.location.kind,
        row.location.kind === "away" ? String(row.location.meters) : "",
        row.late ? "yes" : "no",
        row.oddTime ? "yes" : "no",
        row.codeWarned ? "yes" : "no",
        row.state,
        row.review,
      ];
    });
    const name =
      query.tab === "invoices"
        ? "por-revisar"
        : query.codeId
          ? "codigo"
          : (query.month ?? costaRicaDate(new Date()).slice(0, 7));
    await this.log.record({
      staffUserId: caller.userId,
      action: "purchases.exported",
      targetKind: "purchase",
      targetId: name,
      businessId: query.businessId,
      after: {
        tab: query.tab,
        month: query.month ?? null,
        codeId: query.codeId ?? null,
        photo: query.photo ?? null,
        purchases: lines.length,
      },
    });
    return {
      name,
      csv: `\uFEFF${stringify([CSV_HEADER, ...lines], { record_delimiter: "windows" })}`,
    };
  }

  /** The rows and order of a list: «Por revisar», a code's purchases, or a month's. */
  private filter(query: Omit<PurchasesQuery, "page">) {
    const business = sql`${query.businessId ? sql`AND p.business_id = ${query.businessId}` : sql``}
      ${query.photo === "none" ? sql`AND p.invoice_photo_id IS NULL` : sql``}`;
    if (query.tab === "invoices") {
      return {
        where: sql`${TO_REVIEW} ${business}`,
        order: sql`${PURCHASE_FLAGGED} DESC, p.device_time DESC, p.id`,
      };
    }
    if (query.codeId) {
      return {
        where: sql`p.benefit_code_id = ${query.codeId} ${business}`,
        order: sql`p.device_time DESC, p.id`,
      };
    }
    const { from, to } = monthBounds(query.month ?? costaRicaDate(new Date()).slice(0, 7));
    return {
      where: sql`p.device_time >= ${from} AND p.device_time < ${to} ${business}`,
      order: sql`p.device_time DESC, p.id`,
    };
  }

  /** `GET v1/admin/purchases/:id` (FR-021; spec 033b FR-014: the rates and staff's changes). */
  async detail(purchaseId: string): Promise<AuditPurchaseDetail> {
    const row = await this.record(purchaseId);
    const { rows: changes } = await this.tx.execute<StaffChangeRecord>(sql`
      SELECT kind, total_before, total_after, reason, changed_by, changed_at
        FROM purchase_staff_change
       WHERE purchase_id = ${purchaseId}
       ORDER BY changed_at DESC, id DESC
    `);
    const [names, owners, photoUrl] = await Promise.all([
      staffNames(this.handle.db, [row.review_by, ...changes.map((change) => change.changed_by)]),
      businessOwnerAddresses(this.handle.db, [row.business_id]),
      row.photo_status === "ready" && row.photo_key
        ? this.media.signedUrl(row.photo_key, "image/webp")
        : Promise.resolve(null),
    ]);
    return {
      ...this.toRow(row, false),
      photo: photoUrl ? { url: photoUrl } : null,
      validatedAt: iso(row.validated_at),
      businessContact: (owners.get(row.business_id) ?? []).length > 0,
      registeredBy: row.registered_role,
      reviewDetail:
        row.review_status && row.review_at
          ? {
              by: row.review_by ? (names.get(row.review_by) ?? null) : null,
              at: iso(row.review_at),
              question: row.review_question,
            }
          : null,
      commissionRates: {
        guideskBp: Number(row.guidesk_commission_bp),
        hostBp: Number(row.host_commission_bp),
      },
      staffChanges: changes.map((change) => ({
        kind: change.kind,
        totalBeforeCrc: Number(change.total_before),
        totalAfterCrc: change.total_after === null ? null : Number(change.total_after),
        reason: change.reason,
        by: change.changed_by ? (names.get(change.changed_by) ?? null) : null,
        at: iso(change.changed_at),
      })),
    };
  }

  /**
   * `POST v1/admin/purchases/:id/review` (FR-022, FR-023). «Factura correcta» from «Por revisar» or
   * «Aclaración pedida»; «Pedir aclaración» from «Por revisar» only, when the business has an owner
   * to write to. The database refuses any other move (research R4).
   */
  async review(
    caller: StaffCaller,
    purchaseId: string,
    input: PurchaseReviewInput,
  ): Promise<AuditPurchaseDetail> {
    const before = await this.record(purchaseId);
    if (before.cancelled_at) throw new ApiProblem(409, "purchase_cancelled");
    const owners =
      input.outcome === "clarification"
        ? ((await businessOwnerAddresses(this.handle.db, [before.business_id])).get(
            before.business_id,
          ) ?? [])
        : [];
    if (input.outcome === "clarification" && owners.length === 0) {
      throw new ApiProblem(409, "no_recipients");
    }
    const changed =
      input.outcome === "correct" && before.review_status === "clarification"
        ? await this.tx.execute(sql`
            UPDATE purchase_review
               SET status = 'correct', reviewed_by = ${caller.userId}, reviewed_at = now()
             WHERE purchase_id = ${purchaseId} AND status = 'clarification'
            RETURNING purchase_id`)
        : await this.tx.execute(sql`
            INSERT INTO purchase_review (purchase_id, status, question, reviewed_by)
            VALUES (${purchaseId}, ${input.outcome},
                    ${input.outcome === "clarification" ? input.question : null}, ${caller.userId})
            ON CONFLICT (purchase_id) DO NOTHING
            RETURNING purchase_id`);
    if (changed.rows.length === 0) {
      const current = await this.record(purchaseId);
      const names = await staffNames(this.handle.db, [current.review_by]);
      throw new ApiProblem(409, "already_reviewed", undefined, {
        details: {
          by: current.review_by ? (names.get(current.review_by) ?? null) : null,
          at: current.review_at ? iso(current.review_at) : null,
        },
      });
    }
    await this.log.record({
      staffUserId: caller.userId,
      action:
        input.outcome === "correct"
          ? "purchase.invoice_correct"
          : "purchase.clarification_requested",
      targetKind: "purchase",
      targetId: purchaseId,
      businessId: before.business_id,
      before: { review: before.review_status },
      after:
        input.outcome === "correct"
          ? { review: "correct" }
          : { review: "clarification", question: input.question },
    });
    if (input.outcome === "clarification") {
      const question = input.question;
      this.requestDb.afterCommit(async () => {
        for (const owner of owners) {
          const locale = toEmailLocale(owner.preferredLanguage);
          const rendered = await renderPurchaseClarification(locale, {
            businessName: before.business_name,
            madeAt: madeAtLabel(locale, before.device_time),
            amount: formatColones(before.total_crc, locale),
            maskedCode: maskBenefitCode(before.code),
            question,
            contactEmail: this.config.PLAN_CONTACT_EMAIL ?? null,
          });
          await this.outbox.enqueueEmail({
            to: owner.email,
            ...rendered,
            template: "network.purchase_clarification",
          });
        }
      });
    }
    return this.detail(purchaseId);
  }

  /** `POST v1/admin/codes/lookup` (research R12): a typed code to its id, never through a URL. */
  async lookup(typed: string): Promise<CodeLookup> {
    const compact = typed.replace(/[\s\-‐-―]+/g, "").toUpperCase();
    const prefixLength = compact.length - 8;
    if (prefixLength !== 2 && prefixLength !== 3) throw new ApiProblem(404, "not_found");
    const random = compact.slice(prefixLength);
    const code = `${compact.slice(0, prefixLength)}-${random.slice(0, 4)}-${random.slice(4)}`;
    const { rows } = await this.tx.execute<{ id: string; code: string }>(
      sql`SELECT id, code FROM benefit_code WHERE code = ${code}`,
    );
    if (!rows[0]) throw new ApiProblem(404, "not_found");
    return { codeId: rows[0].id, code: rows[0].code };
  }

  private async record(purchaseId: string): Promise<DetailRecord> {
    const { rows } = await this.tx.execute<DetailRecord>(sql`
      SELECT ${PURCHASE_ROW_COLUMNS}, v.created_at AS validated_at,
             f.status AS photo_status, f.object_key AS photo_key,
             p.guidesk_commission_bp, p.host_commission_bp, ba.role AS registered_role
        ${FROM_PURCHASES}
        JOIN code_validation v ON v.id = p.validation_id
        LEFT JOIN invoice_photo f ON f.id = p.invoice_photo_id
        LEFT JOIN business_access ba ON ba.id = p.registered_by
       WHERE p.id = ${purchaseId}
    `);
    if (!rows[0]) throw new ApiProblem(404, "not_found");
    return rows[0];
  }

  private toRow(row: PurchaseRowRecord, fullCode: boolean): AuditPurchaseRow {
    return {
      id: row.id,
      business: {
        id: row.business_id,
        name: row.business_name,
        status: row.business_status,
      },
      code: {
        codeId: row.benefit_code_id,
        masked: fullCode ? row.code : maskBenefitCode(row.code),
      },
      totalCrc: row.total_crc,
      commissionCrc: row.commission_crc,
      deviceTime: iso(row.device_time),
      receivedAt: iso(row.received_at),
      late: isLateArrival(new Date(row.device_time), new Date(row.received_at)),
      location: locationVerdict({
        businessPinned: row.business_pinned,
        purged: row.purged,
        distanceM: row.distance_m === null ? null : Number(row.distance_m),
        accuracyM: row.accuracy_m === null ? null : Number(row.accuracy_m),
      }),
      hasPhoto: row.has_photo,
      oddTime: row.odd_time,
      codeWarned: row.code_warned,
      state: row.cancelled_at ? "cancelled" : row.corrected_at ? "corrected" : "registered",
      review: row.review_status ?? "pending",
    };
  }
}
