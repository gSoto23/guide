import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { adminSnapshot, type AdminActionType, type AdminTargetKind } from "@guidesk/domain";
import { adminAction, type Transaction } from "@guidesk/db";
import { RequestDb } from "../database/request-db.js";

export interface AdminLogEntry {
  staffUserId: string;
  action: AdminActionType;
  targetKind: AdminTargetKind;
  targetId: string;
  /** Set for business, offer, access and image records, so a business's history finds them. */
  businessId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

/**
 * The admin record (research R4, SEC-27): one row per staff write, in the write's own
 * transaction, with the values before and after as `adminSnapshot` cleans them. The clock time,
 * not the transaction's, so records of one write (a cancelled and a new offer) keep their order.
 */
@Injectable()
export class AdminLogService {
  constructor(private readonly requestDb: RequestDb) {}

  async record(entry: AdminLogEntry, tx: Transaction = this.requestDb.current()): Promise<void> {
    const { before, after } = adminSnapshot(entry.before ?? null, entry.after ?? null);
    await tx.insert(adminAction).values({
      staffUserId: entry.staffUserId,
      action: entry.action,
      targetKind: entry.targetKind,
      targetId: entry.targetId,
      businessId: entry.businessId ?? null,
      before,
      after,
      createdAt: sql`clock_timestamp()`,
    });
  }
}
