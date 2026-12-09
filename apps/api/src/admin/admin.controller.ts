import { Controller, Get, Inject, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { asc } from "drizzle-orm";
import type { AdminMe, AdminZone } from "@guidesk/contracts";
import { zone, zoneDistrict } from "@guidesk/db";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { RequestDb } from "../database/request-db.js";
import { demoAllowedOn } from "./accounts.service.js";
import { AdminRoute } from "./admin.guard.js";
import { staffAuth } from "./caller.js";

/**
 * /api/v1/admin: who is signed in, and the zones with their code prefixes and distritos (spec 027
 * contracts/api.md US1; spec 028 research R13).
 */
@Controller("v1/admin")
@AdminRoute()
export class AdminController {
  constructor(
    private readonly requestDb: RequestDb,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  @Get("me")
  me(@Req() request: FastifyRequest): AdminMe {
    const auth = staffAuth(request);
    return {
      name: auth.user.name,
      email: auth.user.email,
      demoAllowed: demoAllowedOn(this.config),
    };
  }

  @Get("zones")
  async zones(): Promise<AdminZone[]> {
    const tx = this.requestDb.current();
    const [zones, districts] = await Promise.all([
      tx
        .select({ id: zone.id, slug: zone.slug, name: zone.name, codePrefix: zone.codePrefix })
        .from(zone)
        .orderBy(asc(zone.name)),
      tx
        .select({ zoneId: zoneDistrict.zoneId, code: zoneDistrict.districtCode })
        .from(zoneDistrict)
        .orderBy(asc(zoneDistrict.districtCode)),
    ]);
    return zones.map((row) => ({
      ...row,
      districts: districts.filter((d) => d.zoneId === row.id).map((d) => d.code),
    }));
  }
}
