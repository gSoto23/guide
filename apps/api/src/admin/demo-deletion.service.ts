import { Inject, Injectable } from "@nestjs/common";
import { eq, sql } from "drizzle-orm";
import type { WorkspaceDeletionResponse } from "@guidesk/contracts";
import { workspace, type DbHandle } from "@guidesk/db";
import { renderWorkspaceDeletionScheduled } from "@guidesk/emails";
import { ApiProblem } from "../common/problem.js";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import { MemberNotices } from "../tenancy/member-notices.js";
import { AdminLogService } from "./admin-log.service.js";
import type { StaffCaller } from "./businesses.service.js";

function pgCode(error: unknown): string | undefined {
  const e = error as { code?: unknown; cause?: { code?: unknown } };
  const code = e.code ?? e.cause?.code;
  return typeof code === "string" ? code : undefined;
}

const notADemo = () =>
  new ApiProblem(409, "not_a_demo", "Only demo workspaces can be deleted from here.");

/**
 * «Eliminar demo» (spec 037 FR-010, FR-011): staff delete a partner's demo workspace, with the
 * owner's 30-day window to restore it. It runs as the application role with the staff member as the
 * caller, so the database function checks on its own that they are staff and the workspace a demo.
 * The change, its security event and its admin record are one transaction; the members' notice goes
 * out after the commit.
 */
@Injectable()
export class DemoDeletionService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly log: AdminLogService,
    private readonly notices: MemberNotices,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  async schedule(caller: StaffCaller, workspaceId: string): Promise<WorkspaceDeletionResponse> {
    // On the owner handle: staff are not members, so row-level security hides the workspace.
    const [target] = await this.handle.db
      .select({ name: workspace.name, demo: workspace.demo })
      .from(workspace)
      .where(eq(workspace.id, workspaceId))
      .limit(1);
    if (!target) throw new ApiProblem(404, "not_found");
    if (!target.demo) throw notADemo();
    const purgeAfter = await this.scheduleInDatabase(workspaceId);
    await this.log.record({
      staffUserId: caller.userId,
      action: "account.demo_deleted",
      targetKind: "workspace",
      targetId: workspaceId,
      before: { status: "active" },
      after: { status: "pending_deletion", purgeAfter },
    });
    this.requestDb.afterCommit(() =>
      this.notices.toMembers(workspaceId, "workspace.deletion_scheduled", (locale) =>
        renderWorkspaceDeletionScheduled(locale, {
          workspaceName: target.name,
          purgeAfter,
          byGuidesk: true,
        }),
      ),
    );
    return { status: "pending_deletion", purgeAfter: purgeAfter.toISOString() };
  }

  private async scheduleInDatabase(workspaceId: string): Promise<Date> {
    try {
      const { rows } = await this.requestDb
        .current()
        .execute<{ purge_after: string | Date }>(
          sql`SELECT schedule_demo_deletion(${workspaceId}::uuid) AS purge_after`,
        );
      return new Date(rows[0]!.purge_after);
    } catch (error) {
      switch (pgCode(error)) {
        case "GD403":
        case "GD404":
          throw new ApiProblem(404, "not_found");
        case "GD422":
          throw notADemo();
        case "GD409":
          throw new ApiProblem(409, "demo_not_active", "That demo is already deleted.");
        default:
          throw error;
      }
    }
  }
}
