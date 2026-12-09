import { Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";
import type { AdminSettings } from "@guidesk/contracts";
import { networkSetting } from "@guidesk/db";
import { RequestDb } from "../database/request-db.js";
import { AdminLogService } from "./admin-log.service.js";
import type { StaffCaller } from "./businesses.service.js";
import { onlyRow } from "./rows.js";

/** The network's settings (spec 027 FR-036): the monthly AI-help cap per property. */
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
}
