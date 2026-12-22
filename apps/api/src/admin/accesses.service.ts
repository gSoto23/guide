import { Injectable } from "@nestjs/common";
import { and, eq, ne } from "drizzle-orm";
import type { BusinessAccess } from "@guidesk/contracts";
import { businessAccess } from "@guidesk/db";
import type { BusinessAccessRole } from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { accessView } from "./access-view.js";
import { AdminLogService } from "./admin-log.service.js";
import { BusinessesService, type StaffCaller } from "./businesses.service.js";
import { onlyRow } from "./rows.js";

/**
 * Provider panel accesses (spec 027 US4, research R12): one per email per business, as Dueño or
 * Caja. Pending until the first panel visit (spec 029), blocked while the business is out of the
 * network. «Quitar» marks an access removed, because validations and purchases name it; adding
 * the same email again reopens it as pending.
 */
@Injectable()
export class AccessesService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly businesses: BusinessesService,
    private readonly log: AdminLogService,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  async add(
    caller: StaffCaller,
    businessId: string,
    body: { email: string; role: BusinessAccessRole },
  ): Promise<BusinessAccess> {
    const owner = await this.businesses.lock(businessId);
    // No exception inside the request's transaction: a taken email changes nothing, and a removed
    // one is reopened with the new role. The `business_access_reopen` trigger (migration 0052)
    // clears its old dates, so the next sign-in activates it and shows the welcome again.
    const [row] = await this.tx
      .insert(businessAccess)
      .values({ businessId, email: body.email, role: body.role, createdBy: caller.userId })
      .onConflictDoUpdate({
        target: [businessAccess.businessId, businessAccess.email],
        set: { status: "pending", removedAt: null, role: body.role, updatedAt: new Date() },
        setWhere: eq(businessAccess.status, "removed"),
      })
      .returning();
    if (!row) {
      throw new ApiProblem(409, "access_exists", "This email already has access to the business.");
    }
    // The admin log keeps ids and the role, never the email (spec 039): the access row has it.
    await this.log.record({
      staffUserId: caller.userId,
      action: "access.added",
      targetKind: "access",
      targetId: row.id,
      businessId,
      after: { role: row.role },
    });
    return accessView(row, owner.status === "out");
  }

  async changeRole(
    caller: StaffCaller,
    businessId: string,
    accessId: string,
    role: BusinessAccessRole,
  ): Promise<BusinessAccess> {
    const owner = await this.businesses.lock(businessId);
    const current = await this.load(businessId, accessId);
    const row = onlyRow(
      await this.tx
        .update(businessAccess)
        .set({ role, updatedAt: new Date() })
        .where(eq(businessAccess.id, accessId))
        .returning(),
    );
    await this.log.record({
      staffUserId: caller.userId,
      action: "access.role_changed",
      targetKind: "access",
      targetId: accessId,
      businessId,
      before: { role: current.role },
      after: { role: row.role },
    });
    return accessView(row, owner.status === "out");
  }

  async remove(caller: StaffCaller, businessId: string, accessId: string): Promise<void> {
    await this.businesses.lock(businessId);
    const current = await this.load(businessId, accessId);
    const now = new Date();
    await this.tx
      .update(businessAccess)
      .set({ status: "removed", removedAt: now, updatedAt: now })
      .where(eq(businessAccess.id, accessId));
    await this.log.record({
      staffUserId: caller.userId,
      action: "access.removed",
      targetKind: "access",
      targetId: accessId,
      businessId,
      before: { role: current.role },
    });
  }

  private async load(businessId: string, accessId: string) {
    const [row] = await this.tx
      .select()
      .from(businessAccess)
      .where(
        and(
          eq(businessAccess.id, accessId),
          eq(businessAccess.businessId, businessId),
          ne(businessAccess.status, "removed"),
        ),
      )
      .limit(1);
    if (!row) throw new ApiProblem(404, "not_found");
    return row;
  }
}
