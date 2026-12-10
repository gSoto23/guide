import { Inject, Injectable } from "@nestjs/common";
import { and, asc, eq, inArray } from "drizzle-orm";
import type {
  ProviderRedemptionBody,
  ProviderRedemptionResult,
  ProviderSouvenirs,
} from "@guidesk/contracts";
import { networkImage, redemption, redemptionItem, souvenir } from "@guidesk/db";
import { isRegistrable } from "@guidesk/domain";
import type { MediaStoragePort } from "@guidesk/integrations";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { MEDIA_STORAGE } from "../uploads/media.provider.js";
import type { ProviderCaller } from "./caller.js";
import { ProviderCodesService } from "./codes.service.js";
import { ProviderLimitsService } from "./limits.service.js";
import { ProviderValidationsService } from "./validations.service.js";

type Refusal = ConstructorParameters<typeof ApiProblem>[1];

/** The redemption triggers' refusals (migrations 0050 and 0052), for races the checks miss. */
const GUARD_PROBLEMS: Record<string, [number, Refusal]> = {
  validation_not_found: [404, "not_found"],
  validation_not_valid: [409, "validation_not_valid"],
  validation_expired: [409, "validation_expired"],
  souvenir_unavailable: [409, "souvenir_unavailable"],
  points_balance_negative: [409, "not_enough_points"],
};

function translateGuardError(error: unknown): never {
  const cause = (error as { cause?: { code?: string; message?: string } }).cause;
  const known = cause?.code === "23514" ? GUARD_PROBLEMS[cause.message ?? ""] : undefined;
  if (known) throw new ApiProblem(known[0], known[1]);
  throw error;
}

/**
 * Canjear puntos (spec 029 US5: FR-030 to FR-032): at a souvenir shop, the guest's points against
 * the shop's active catalog, once per validation. The database copies each souvenir's name,
 * points and cost, debits the points and refuses a negative balance, so two redemptions at once
 * never go below zero (migration 0052, AC-SEC-008).
 */
@Injectable()
export class ProviderRedemptionsService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly validations: ProviderValidationsService,
    private readonly codes: ProviderCodesService,
    private readonly limits: ProviderLimitsService,
    @Inject(MEDIA_STORAGE) private readonly media: MediaStoragePort,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /** `GET …/souvenirs?validationId=`: the active catalog and the code's balance. */
  async catalog(caller: ProviderCaller, validationId: string): Promise<ProviderSouvenirs> {
    const validation = await this.redeemable(caller, validationId);
    const facts = await this.codes.lookup(validation.code);
    if (!facts) throw new ApiProblem(409, "validation_not_valid");
    const context = await this.validations.context(caller.businessId);
    // Only a redemption point lists souvenirs: «souvenirs» category and an active souvenir.
    if (!context.isShop) throw new ApiProblem(409, "not_a_shop");
    // Like a purchase, the validation's answer holds for 24 hours (FR-030).
    const outcome = this.codes.outcome(facts, context.country, new Date());
    const rows = await this.tx
      .select({
        id: souvenir.id,
        name: souvenir.name,
        points: souvenir.points,
        status: networkImage.status,
        variants: networkImage.variants,
      })
      .from(souvenir)
      .leftJoin(networkImage, eq(networkImage.id, souvenir.imageId))
      .where(and(eq(souvenir.shopId, caller.businessId), eq(souvenir.active, true)))
      .orderBy(asc(souvenir.points), asc(souvenir.name));
    if (rows.length === 0) throw new ApiProblem(409, "not_a_shop");
    const souvenirs = await Promise.all(
      rows.map(async (row) => {
        const variant =
          row.status === "ready" ? (row.variants?.small ?? row.variants?.large) : null;
        return {
          souvenirId: row.id,
          name: row.name,
          points: row.points,
          imageUrl: variant
            ? await this.media.signedUrl(variant.key, variant.contentType ?? "image/webp")
            : null,
        };
      }),
    );
    return { balance: facts.balance, validUntil: outcome.lastDay, souvenirs };
  }

  /** `POST …/redemptions`: one per validation; the shop is credited the souvenirs' cost. */
  async redeem(
    caller: ProviderCaller,
    body: ProviderRedemptionBody,
  ): Promise<ProviderRedemptionResult> {
    const context = await this.validations.context(caller.businessId);
    if (context.status === "out") throw new ApiProblem(409, "business_out");
    if (!context.isShop) throw new ApiProblem(409, "not_a_shop");
    if (await this.redeemed(body.validationId)) throw new ApiProblem(409, "already_redeemed");
    await this.limits.consumeWrite(caller);
    const validation = await this.redeemable(caller, body.validationId);
    const chosen = await this.tx
      .select({
        id: souvenir.id,
        name: souvenir.name,
        points: souvenir.points,
        costCrc: souvenir.costCrc,
      })
      .from(souvenir)
      .where(
        and(
          inArray(souvenir.id, body.souvenirIds),
          eq(souvenir.shopId, caller.businessId),
          eq(souvenir.active, true),
        ),
      );
    if (chosen.length !== body.souvenirIds.length) {
      throw new ApiProblem(409, "souvenir_unavailable");
    }
    const points = chosen.reduce((sum, item) => sum + item.points, 0);
    const costCrc = chosen.reduce((sum, item) => sum + item.costCrc, 0);
    const facts = await this.codes.lookup(validation.code);
    if (!facts) throw new ApiProblem(409, "validation_not_valid");
    if (points > facts.balance) throw new ApiProblem(409, "not_enough_points");

    const [row] = await this.tx
      .insert(redemption)
      .values({
        businessId: caller.businessId,
        validationId: validation.id,
        benefitCodeId: validation.benefitCodeId,
        workspaceId: validation.workspaceId,
        code: validation.code,
        businessAccessId: caller.accessId,
        points,
        costCrc,
      })
      .onConflictDoNothing()
      .returning({ id: redemption.id })
      .catch(translateGuardError);
    // Another redemption for this validation committed first.
    if (!row) throw new ApiProblem(409, "already_redeemed");
    await this.tx
      .insert(redemptionItem)
      .values(
        chosen.map((item) => ({
          redemptionId: row.id,
          souvenirId: item.id,
          name: item.name,
          points: item.points,
          costCrc: item.costCrc,
        })),
      )
      .catch(translateGuardError);
    return {
      redemptionId: row.id,
      points,
      costCrc,
      balance: facts.balance - points,
      items: [...chosen]
        .sort((a, b) => a.points - b.points || a.name.localeCompare(b.name))
        .map((item) => ({ name: item.name, points: item.points })),
    };
  }

  /** A valid validation of this business within 24 hours, with its code. */
  private async redeemable(caller: ProviderCaller, validationId: string) {
    const validation = await this.validations.load(caller.businessId, validationId);
    if (validation.result !== "valid" || !validation.code || !validation.benefitCodeId) {
      throw new ApiProblem(409, "validation_not_valid");
    }
    if (!isRegistrable(validation.createdAt, new Date())) {
      throw new ApiProblem(409, "validation_expired");
    }
    return { ...validation, code: validation.code, benefitCodeId: validation.benefitCodeId };
  }

  private async redeemed(validationId: string): Promise<boolean> {
    const [row] = await this.tx
      .select({ id: redemption.id })
      .from(redemption)
      .where(eq(redemption.validationId, validationId))
      .limit(1);
    return row !== undefined;
  }
}
