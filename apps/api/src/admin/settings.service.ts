import { Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";
import type { AdminSettings, BillingStart, BillingStartBody } from "@guidesk/contracts";
import { networkSetting } from "@guidesk/db";
import { costaRicaDate, earliestBillingMonth } from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { AdminLogService } from "./admin-log.service.js";
import type { StaffCaller } from "./businesses.service.js";
import { onlyRow } from "./rows.js";

/**
 * The network's settings: the monthly AI-help cap per property (spec 027 FR-036) and the first month
 * Guidesk charges for plans (spec 034b B1).
 */
@Injectable()
export class SettingsService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly log: AdminLogService,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  async get(): Promise<AdminSettings> {
    const row = onlyRow(
      await this.tx.select().from(networkSetting).where(eq(networkSetting.id, 1)),
    );
    return { aiHelpMonthlyCap: row.aiHelpMonthlyCap };
  }

  async update(caller: StaffCaller, body: AdminSettings): Promise<AdminSettings> {
    const before = onlyRow(
      await this.tx.select().from(networkSetting).where(eq(networkSetting.id, 1)).for("update"),
    );
    await this.tx
      .update(networkSetting)
      .set({
        aiHelpMonthlyCap: body.aiHelpMonthlyCap,
        updatedAt: new Date(),
        updatedBy: caller.userId,
      })
      .where(eq(networkSetting.id, 1));
    await this.log.record({
      staffUserId: caller.userId,
      action: "setting.ai_help_cap_changed",
      targetKind: "setting",
      targetId: "ai_help_monthly_cap",
      before: { aiHelpMonthlyCap: before.aiHelpMonthlyCap },
      after: { aiHelpMonthlyCap: body.aiHelpMonthlyCap },
    });
    return { aiHelpMonthlyCap: body.aiHelpMonthlyCap };
  }

  async billingStart(): Promise<BillingStart> {
    const row = onlyRow(
      await this.tx.select().from(networkSetting).where(eq(networkSetting.id, 1)),
    );
    return {
      firstMonth: row.billingFirstMonth,
      setAt: row.billingSetAt?.toISOString() ?? null,
      earliestMonth: earliestBillingMonth(costaRicaDate(new Date())),
    };
  }

  /**
   * Sets or clears the first month (FR-018). Its 1st is at least 30 days away: the hourly job tells
   * every owner who will pay. Clearing it stops the automatic charges and their retries.
   */
  async setBillingStart(caller: StaffCaller, body: BillingStartBody): Promise<BillingStart> {
    const before = onlyRow(
      await this.tx.select().from(networkSetting).where(eq(networkSetting.id, 1)).for("update"),
    );
    const now = new Date();
    if (
      body.firstMonth !== null &&
      body.firstMonth !== before.billingFirstMonth &&
      body.firstMonth < earliestBillingMonth(costaRicaDate(now))
    ) {
      throw new ApiProblem(422, "month_too_soon");
    }
    if (body.firstMonth !== before.billingFirstMonth) {
      await this.tx
        .update(networkSetting)
        .set({
          billingFirstMonth: body.firstMonth,
          billingSetAt: now,
          updatedAt: now,
          updatedBy: caller.userId,
        })
        .where(eq(networkSetting.id, 1));
      await this.log.record({
        staffUserId: caller.userId,
        action: "setting.billing_start_changed",
        targetKind: "setting",
        targetId: "billing_first_month",
        before: { firstMonth: before.billingFirstMonth },
        after: { firstMonth: body.firstMonth, note: body.note },
      });
    }
    return this.billingStart();
  }
}
