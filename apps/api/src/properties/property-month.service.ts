import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { PropertyMonth } from "@guidesk/contracts";
import type { DbHandle } from "@guidesk/db";
import { can, dayWindow, nextMonthOf, type Role } from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import { EarningsService } from "../money/earnings.service.js";

const DEFAULT_TIME_ZONE = "America/Costa_Rica";

/**
 * «Este mes en {casa}» (spec 032a FR-019, research R5): guide opens, questions the chat answered
 * and network purchases this month in the house's time zone, and for owners and admins the share
 * generated (Ganancias' Costa Rica month, so both screens agree). The house and its counts are
 * read in the request's transaction; purchases are a business's records, so only their count for
 * this house's stays is read with the system handle (as Ganancias does).
 */
@Injectable()
export class PropertyMonthService {
  constructor(
    private readonly requestDb: RequestDb,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    private readonly earnings: EarningsService,
  ) {}

  async read(
    workspaceId: string,
    role: Role,
    propertyId: string,
    now = new Date(),
  ): Promise<PropertyMonth> {
    const tx = this.requestDb.current();
    const { rows: houses } = await tx.execute<{ time_zone: string | null }>(sql`
      SELECT time_zone FROM property
       WHERE id = ${propertyId} AND workspace_id = ${workspaceId} AND status = 'active'`);
    const house = houses[0];
    if (!house) throw new ApiProblem(404, "not_found");
    const timeZone = house.time_zone ?? DEFAULT_TIME_ZONE;
    const month = dayWindow(timeZone, now).today.slice(0, 7);
    const from = `${month}-01`;
    const to = `${nextMonthOf(month)}-01`;
    const { rows: counts } = await tx.execute<{ opens: number; answered: number }>(sql`
      SELECT
        (SELECT coalesce(sum(opens), 0)::int FROM guide_open_daily
          WHERE workspace_id = ${workspaceId} AND property_id = ${propertyId}
            AND day >= ${from}::date AND day < ${to}::date) AS opens,
        (SELECT count(*)::int FROM agent_trace t
           JOIN conversation c ON c.id = t.conversation_id
          WHERE t.workspace_id = ${workspaceId} AND c.property_id = ${propertyId}
            AND t.decision = 'answered'
            AND t.created_at >= (${from}::timestamp AT TIME ZONE ${timeZone})
            AND t.created_at < (${to}::timestamp AT TIME ZONE ${timeZone})) AS answered`);
    const { rows: purchases } = await this.handle.db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n
        FROM purchase pu
        JOIN benefit_code bc ON bc.id = pu.benefit_code_id
        JOIN stay s ON s.id = bc.stay_id
       WHERE pu.workspace_id = ${workspaceId} AND s.property_id = ${propertyId}
         AND pu.cancelled_at IS NULL
         AND pu.received_at >= (${from}::timestamp AT TIME ZONE ${timeZone})
         AND pu.received_at < (${to}::timestamp AT TIME ZONE ${timeZone})`);
    const generated = can(role, "earnings.manage")
      ? await this.earnings.monthGenerated(workspaceId, { propertyId, now })
      : null;
    return {
      month,
      guideOpens: counts[0]?.opens ?? 0,
      answeredQuestions: counts[0]?.answered ?? 0,
      purchases: purchases[0]?.n ?? 0,
      ...(generated ? { generatedCrc: generated.crc } : {}),
    };
  }
}
