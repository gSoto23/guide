import { Controller, Get, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { asc, eq } from "drizzle-orm";
import type { AdminMe, AdminZone } from "@guidesk/contracts";
import { membership, workspace, zone } from "@guidesk/db";
import { RequestDb } from "../database/request-db.js";
import { AdminRoute } from "./admin.guard.js";
import { staffAuth } from "./caller.js";

/**
 * /api/v1/admin: who is signed in, and the zones with their code prefixes and circles (spec 027
 * contracts/api.md US1; spec 028 FR-007, research R13).
 */
@Controller("v1/admin")
@AdminRoute()
export class AdminController {
  constructor(private readonly requestDb: RequestDb) {}

  /**
   * The staff member, and whether they have a workspace to go back to (spec 045 FR-C01): the same
   * read as `/me`'s memberships, under the same RLS (a workspace pending deletion counts for its
   * owner only).
   */
  @Get("me")
  async me(@Req() request: FastifyRequest): Promise<AdminMe> {
    const auth = staffAuth(request);
    const [first] = await this.requestDb
      .current()
      .select({ id: membership.workspaceId })
      .from(membership)
      .innerJoin(workspace, eq(workspace.id, membership.workspaceId))
      .where(eq(membership.userId, auth.user.id))
      .limit(1);
    return { name: auth.user.name, email: auth.user.email, hasWorkspace: first !== undefined };
  }

  @Get("zones")
  async zones(): Promise<AdminZone[]> {
    const rows = await this.requestDb
      .current()
      .select({
        id: zone.id,
        slug: zone.slug,
        name: zone.name,
        codePrefix: zone.codePrefix,
        latitude: zone.centerLatitude,
        longitude: zone.centerLongitude,
        radiusKm: zone.radiusKm,
      })
      .from(zone)
      .orderBy(asc(zone.name));
    return rows.map(({ latitude, longitude, ...row }) => ({
      ...row,
      center: { latitude, longitude },
    }));
  }
}
