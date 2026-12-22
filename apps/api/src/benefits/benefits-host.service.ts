import { Injectable } from "@nestjs/common";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { PropertyBenefits, StayBenefitCode } from "@guidesk/contracts";
import { benefitCode, property, stay } from "@guidesk/db";
import { benefitCodeValidity, maxExtensionDate } from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { CrossTenantService } from "../tenancy/cross-tenant.js";
import { BENEFITS_TIME_ZONE, BenefitsReadService } from "./benefits-read.service.js";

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
    // A code keeps working after the pin moves or the zone changes (FR-004); without one, say why.
    if (code) return this.view(code, row, place.timeZone, canExtend, now);
    if (!place.hasPin) return { missing: "no_pin" };
    if (!place.zoneId && !place.hasCountry) return { missing: "no_country" };
    return { missing: "past_stay" };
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
        publicExample: stay.publicExample,
      })
      .from(stay)
      .where(and(eq(stay.id, stayId), eq(stay.workspaceId, workspaceId)))
      .limit(1);
    if (!row) throw await this.crossTenant.notFoundInRequest(this.tx, workspaceId, "stay", stayId);
    // Spec 039: the public example stay is not changed from the portal.
    if (row.publicExample) throw new ApiProblem(409, "example_stay");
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

  /** `GET properties/:propertyId/benefits` (FR-026, FR-027): the zone, the pin and today's code. */
  async property(
    workspaceId: string,
    propertyId: string,
    now = new Date(),
  ): Promise<PropertyBenefits> {
    // One read of the property, and today's stay and code, all in the member's RLS transaction.
    const place = await this.reads.findPlace(workspaceId, propertyId, this.tx);
    if (!place) {
      throw await this.crossTenant.notFoundInRequest(this.tx, workspaceId, "property", propertyId);
    }
    const current = place.pin ? await this.reads.currentStay(place, now, this.tx) : null;
    return {
      zone: place.zone ? { name: place.zone.name } : null,
      needsPin: place.pin === null,
      needsCountry: place.pin !== null && place.zone === null && place.country === null,
      today: current
        ? {
            stayId: current.id,
            checkInDate: current.checkInDate,
            checkoutDate: current.checkoutDate,
            channel: current.channel,
            guests: current.guestCount,
            code: current.code?.code ?? null,
          }
        : null,
    };
  }

  private async placeOf(propertyId: string) {
    const [row] = await this.tx
      .select({
        country: property.country,
        latitude: property.latitude,
        longitude: property.longitude,
        timeZone: property.timeZone,
        zoneId: property.zoneId,
      })
      .from(property)
      .where(eq(property.id, propertyId))
      .limit(1);
    if (!row) return undefined;
    return {
      zoneId: row.zoneId,
      hasPin: row.latitude !== null && row.longitude !== null,
      hasCountry: /^[A-Z]{2}$/.test(row.country?.trim().toUpperCase() ?? ""),
      timeZone: row.timeZone ?? BENEFITS_TIME_ZONE,
    };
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
