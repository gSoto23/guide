import { Inject, Injectable } from "@nestjs/common";
import type { AccountDetail } from "@guidesk/contracts";
import {
  chargeForStaff,
  waiveCharge,
  type ChargeWithAttempts,
  type DbHandle,
  type Transaction,
} from "@guidesk/db";
import { costaRicaDate, JOB_QUEUES, type BillingChargeJob } from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { DB_HANDLE } from "../database/database.module.js";
import { JobQueueService } from "../jobs/job-queue.service.js";
import { AccountsService } from "./accounts.service.js";
import { AdminLogService } from "./admin-log.service.js";
import type { StaffCaller } from "./businesses.service.js";

/**
 * Staff act on an unpaid month (spec 034b US5, FR-023): try it again, or waive it. Each needs a note
 * and leaves an admin record in its own transaction. On the owner handle: staff are not members.
 */
@Injectable()
export class ChargesService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    private readonly accounts: AccountsService,
    private readonly log: AdminLogService,
    private readonly jobs: JobQueueService,
  ) {}

  /** The worker sends it: the answer shows the charge as it was. */
  async retry(
    caller: StaffCaller,
    workspaceId: string,
    chargeId: string,
    note: string,
  ): Promise<AccountDetail> {
    await this.handle.db.transaction(async (tx) => {
      const charge = await this.open(tx, workspaceId, chargeId);
      await this.record(tx, caller, "charge.retried", charge, { state: charge.status, note });
    });
    const job: BillingChargeJob = { chargeId, cause: "staff" };
    await this.jobs.send(JOB_QUEUES.billingCharge, job, {
      // Its own slot: a calendar job already queued for this charge must not swallow it.
      singletonKey: `${chargeId}:staff`,
      retryLimit: 3,
      retryDelay: 60,
      retryBackoff: true,
      expireInSeconds: 300,
    });
    return this.accounts.detail(workspaceId);
  }

  async waive(
    caller: StaffCaller,
    workspaceId: string,
    chargeId: string,
    note: string,
  ): Promise<AccountDetail> {
    await this.handle.db.transaction(async (tx) => {
      const charge = await this.open(tx, workspaceId, chargeId);
      const now = new Date();
      await waiveCharge(tx, charge, {
        staffUserId: caller.userId,
        note,
        now,
        today: costaRicaDate(now),
      });
      await this.record(tx, caller, "charge.waived", charge, { state: "waived", note });
    });
    return this.accounts.detail(workspaceId);
  }

  private async open(
    tx: Transaction,
    workspaceId: string,
    chargeId: string,
  ): Promise<ChargeWithAttempts> {
    const charge = await chargeForStaff(tx, workspaceId, chargeId);
    if (!charge) throw new ApiProblem(404, "not_found");
    if (!charge.open) throw new ApiProblem(409, "charge_not_open");
    return charge;
  }

  private record(
    tx: Transaction,
    caller: StaffCaller,
    action: "charge.retried" | "charge.waived",
    charge: ChargeWithAttempts,
    after: { state: string; note: string },
  ): Promise<void> {
    return this.log.record(
      {
        staffUserId: caller.userId,
        action,
        targetKind: "charge",
        targetId: charge.id,
        before: { month: charge.month, totalCents: charge.totalCents, state: charge.status },
        after,
      },
      tx,
    );
  }
}
