import { Injectable } from "@nestjs/common";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { PropertyBenefits, StayBenefitCode } from "@guidesk/contracts";
import { benefitCode, property, stay, zone, zoneDistrict } from "@guidesk/db";
import { benefitCodeValidity, maxExtensionDate } from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { CrossTenantService } from "../tenancy/cross-tenant.js";
import { BenefitsReadService } from "./benefits-read.service.js";

const BENEFITS_TIME_ZONE = "America/Costa_Rica";

type StayRow = Pick<
  typeof stay.$inferSelect,
  "id" | "propertyId" | "checkInDate" | "checkoutDate" | "mayBeBlock" | "duplicateOfId"
>;

interface CodeRow {
  code: string;
  extendedUntil: string | null;
  revokedAt: Date | null;
}

/**
 * The host's view of Benefits codes (spec 028 US6, FR-025 to FR-027), in the member's RLS
 * transaction: members read their own workspace's codes, and owners and admins change only the
 * extension (the database guard keeps everything else fixed).
 */
@Injectable()
export class BenefitsHostService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly crossTenant: CrossTenantService,
    private readonly reads: BenefitsReadService,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /** `StayOverview.benefitCode`: the code, or why the stay has none. */
  async stayCode(row: StayRow, canExtend: boolean, now = new Date()): Promise<StayBenefitCode> {
    if (row.mayBeBlock || row.duplicateOfId) return { missing: "not_a_stay" };
    const place = await this.placeOf(row.propertyId);
    if (!place) throw new ApiProblem(404, "not_found");
    if (place.country !== null && place.country !== "CR") return { missing: "outside_costa_rica" };
    if (!place.districtCode) return { missing: "no_district" };
    if (!place.zoneId) return { missing: "no_zone" };
    const [code] = await this.tx
      .select({
        code: benefitCode.code,
        extendedUntil: benefitCode.extendedUntil,
        revokedAt: benefitCode.revokedAt,
      })
      .from(benefitCode)
      .where(eq(benefitCode.stayId, row.id))
      .orderBy(desc(benefitCode.createdAt))
      .limit(1);
    if (!code) return { missing: "past_stay" };
    return this.view(code, row, place.timeZone, canExtend, now);
  }

  /** `PUT stays/:stayId/benefit-code` (owners and admins): sets or removes the extension. */
  async extend(
    workspaceId: string,
    stayId: string,
    extendedUntil: string | null,
    now = new Date(),
  ): Promise<StayBenefitCode> {
    const [row] = await this.tx
      .select({
        id: stay.id,
        propertyId: stay.propertyId,
        checkInDate: stay.checkInDate,
        checkoutDate: stay.checkoutDate,
        mayBeBlock: stay.mayBeBlock,
        duplicateOfId: stay.duplicateOfId,
      })
      .from(stay)
      .where(and(eq(stay.id, stayId), eq(stay.workspaceId, workspaceId)))
      .limit(1);
    if (!row) throw await this.crossTenant.notFoundInRequest(this.tx, workspaceId, "stay", stayId);
    if (
      extendedUntil !== null &&
      (extendedUntil <= row.checkoutDate || extendedUntil > maxExtensionDate(row.checkoutDate))
    ) {
      throw new ApiProblem(422, "validation_failed", "Some fields are invalid.", {
        fields: { extendedUntil: ["extension_out_of_range"] },
      });
    }
    const [code] = await this.tx
      .update(benefitCode)
      .set({ extendedUntil })
      .where(and(eq(benefitCode.stayId, row.id), isNull(benefitCode.revokedAt)))
      .returning({
        code: benefitCode.code,
        extendedUntil: benefitCode.extendedUntil,
        revokedAt: benefitCode.revokedAt,
      });
    if (!code) throw new ApiProblem(404, "not_found");
    const place = await this.placeOf(row.propertyId);
    return this.view(code, row, place?.timeZone ?? BENEFITS_TIME_ZONE, true, now);
  }

  /** `GET properties/:propertyId/benefits` (FR-026, FR-027): the zone and today's stay code. */
  async property(
    workspaceId: string,
    propertyId: string,
    now = new Date(),
  ): Promise<PropertyBenefits> {
    const [found] = await this.tx
      .select({ id: property.id })
      .from(property)
      .where(and(eq(property.id, propertyId), eq(property.workspaceId, workspaceId)))
      .limit(1);
    if (!found) {
      throw await this.crossTenant.notFoundInRequest(this.tx, workspaceId, "property", propertyId);
    }
    const place = await this.placeOf(propertyId);
    const country = place?.country ?? null;
    const inCostaRica = country === "CR";
    const zoned = await this.reads.placeOf(workspaceId, propertyId);
    const current = zoned.zone ? await this.reads.currentStay(zoned, now) : null;
    return {
      zone: zoned.zone ? { name: zoned.zone.name } : null,
      needsDistrict: inCostaRica && !place?.districtCode,
      outsideCostaRica: country !== null && !inCostaRica,
      today: current
        ? {
            stayId: current.id,
            checkInDate: current.checkInDate,
            checkoutDate: current.checkoutDate,
            code: current.code?.code ?? null,
          }
        : null,
    };
  }

  private async placeOf(propertyId: string) {
    const [row] = await this.tx
      .select({
        country: property.country,
        districtCode: property.districtCode,
        timeZone: property.timeZone,
        zoneId: zone.id,
      })
      .from(property)
      .leftJoin(zoneDistrict, eq(zoneDistrict.districtCode, property.districtCode))
      .leftJoin(zone, eq(zone.id, zoneDistrict.zoneId))
      .where(eq(property.id, propertyId))
      .limit(1);
    return row ? { ...row, timeZone: row.timeZone ?? BENEFITS_TIME_ZONE } : undefined;
  }

  private view(
    code: CodeRow,
    row: Pick<StayRow, "checkInDate" | "checkoutDate">,
    timeZone: string,
    canExtend: boolean,
    now: Date,
  ): StayBenefitCode {
    const validity = benefitCodeValidity(
      {
        checkInDate: row.checkInDate,
        checkoutDate: row.checkoutDate,
        extendedUntil: code.extendedUntil,
        revokedAt: code.revokedAt,
        timeZone,
      },
      now,
    );
    return {
      code: code.code,
      state: validity.state,
      validUntil: validity.lastDay,
      extendedUntil: code.extendedUntil,
      maxExtension: maxExtensionDate(row.checkoutDate),
      canExtend: canExtend && validity.state !== "revoked",
    };
  }
}
