import { Injectable } from "@nestjs/common";
import { and, eq, gt } from "drizzle-orm";
import type { OfferInput, OfferVersion } from "@guidesk/contracts";
import { businessOffer } from "@guidesk/db";
import { offerRuleViolations, type OfferRule } from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { AdminLogService } from "./admin-log.service.js";
import { BusinessesService, type StaffCaller } from "./businesses.service.js";
import { onlyRow } from "./rows.js";

/** Where each broken rule shows (contracts/api.md «Offers»). */
const RULE_FIELDS: Record<OfferRule, string[]> = {
  whole_bp: ["guestDiscountBp", "guideskCommissionBp", "hostCommissionBp"],
  discount_min: ["guestDiscountBp"],
  discount_max: ["guestDiscountBp"],
  commission_min: ["guideskCommissionBp", "hostCommissionBp"],
  commissions_sum_min: ["commissions"],
  commissions_sum_max: ["commissions"],
};

/** A start this close to now counts as now (the browser's clock may be a little behind). */
const START_SLACK_MS = 60_000;

/**
 * A business's offer (spec 027 US3, research R8): versions that never change. Saving inserts a
 * new version that starts now or later, after deleting a scheduled one that never applied; the
 * previous version ends when the new one starts. Purchases (028) keep the version's ID.
 */
@Injectable()
export class OffersService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly businesses: BusinessesService,
    private readonly log: AdminLogService,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /**
   * The time is read after the business lock (`clock_timestamp()`), so a save that waited for
   * another sees that save's version as started, not scheduled, and never deletes it. Any newer
   * version than the editor saw, scheduled ones included, refuses the save (spec edge case).
   */
  async create(caller: StaffCaller, businessId: string, body: OfferInput): Promise<OfferVersion> {
    await this.businesses.lock(businessId);
    const now = await this.businesses.dbNow();
    const versions = await this.businesses.offersOf(businessId, now);
    const current = versions.find((offer) => offer.state === "current") ?? null;
    if ((versions[0]?.id ?? null) !== body.latestOfferId) {
      throw new ApiProblem(409, "offer_changed", "The offer changed since you opened it.");
    }
    const fields: Record<string, string[]> = {};
    for (const rule of offerRuleViolations(body)) {
      for (const field of RULE_FIELDS[rule]) (fields[field] ??= []).push(rule);
    }
    const requested = body.validFrom ? new Date(body.validFrom) : null;
    if (requested && requested.getTime() < now.getTime() - START_SLACK_MS) {
      fields.validFrom = ["in_past"];
    }
    if (Object.keys(fields).length > 0) {
      throw new ApiProblem(422, "validation_failed", "Some fields are invalid.", { fields });
    }
    const validFrom = requested && requested.getTime() > now.getTime() ? requested : now;

    const replaced = await this.tx
      .delete(businessOffer)
      .where(and(eq(businessOffer.businessId, businessId), gt(businessOffer.validFrom, now)))
      .returning();
    for (const offer of replaced) {
      await this.log.record({
        staffUserId: caller.userId,
        action: "offer.version_cancelled",
        targetKind: "offer",
        targetId: offer.id,
        businessId,
        before: this.snapshotOf(offer),
      });
    }
    const row = onlyRow(
      await this.tx
        .insert(businessOffer)
        .values({
          businessId,
          guestDiscountBp: body.guestDiscountBp,
          guideskCommissionBp: body.guideskCommissionBp,
          hostCommissionBp: body.hostCommissionBp,
          conditionEs: body.conditionEs,
          conditionEn: body.conditionEn ?? null,
          validFrom,
          createdBy: caller.userId,
        })
        .returning(),
    );
    await this.log.record({
      staffUserId: caller.userId,
      action: "offer.version_created",
      targetKind: "offer",
      targetId: row.id,
      businessId,
      before: current ? this.snapshotOf(current) : null,
      after: this.snapshotOf(row),
    });
    const saved = (await this.businesses.offersOf(businessId, now)).find(
      (offer) => offer.id === row.id,
    );
    if (!saved) throw new Error("the saved offer version is missing");
    return saved;
  }

  /** Cancels a scheduled version before it starts; a started one stays forever. */
  async cancel(caller: StaffCaller, businessId: string, offerId: string): Promise<void> {
    await this.businesses.lock(businessId);
    const now = await this.businesses.dbNow();
    const [offer] = await this.tx
      .select()
      .from(businessOffer)
      .where(and(eq(businessOffer.id, offerId), eq(businessOffer.businessId, businessId)))
      .limit(1);
    if (!offer) throw new ApiProblem(404, "not_found");
    if (offer.validFrom.getTime() <= now.getTime()) {
      throw new ApiProblem(409, "offer_started", "This offer has started and can't be removed.");
    }
    await this.tx.delete(businessOffer).where(eq(businessOffer.id, offerId));
    await this.log.record({
      staffUserId: caller.userId,
      action: "offer.version_cancelled",
      targetKind: "offer",
      targetId: offerId,
      businessId,
      before: this.snapshotOf(offer),
    });
  }

  private snapshotOf(offer: {
    guestDiscountBp: number;
    guideskCommissionBp: number;
    hostCommissionBp: number;
    conditionEs: string;
    conditionEn: string | null;
    validFrom: Date | string;
  }) {
    return {
      guestDiscountBp: offer.guestDiscountBp,
      guideskCommissionBp: offer.guideskCommissionBp,
      hostCommissionBp: offer.hostCommissionBp,
      conditionEs: offer.conditionEs,
      conditionEn: offer.conditionEn,
      validFrom: offer.validFrom,
    };
  }
}
