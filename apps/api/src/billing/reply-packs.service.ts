import { Inject, Injectable } from "@nestjs/common";
import type { PlanSummary } from "@guidesk/contracts";
import { addBoughtReplies, type DbHandle } from "@guidesk/db";
import { REPLY_PACK, REPLY_PACKS_PER_PURCHASE, type Role } from "@guidesk/domain";
import type { PaymentPort } from "@guidesk/integrations";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { DB_HANDLE } from "../database/database.module.js";
import { PAYMENTS } from "../integrations/integrations.module.js";
import { packsOnSale, PlansService } from "../plans/plans.service.js";

/** Purchases a day per account: packs give AI replies, which cost Guidesk money even when free. */
const PURCHASES_PER_DAY = 10;
const DAY_SECONDS = 86_400;

/**
 * The owner buys packs of AI replies (spec 039; founder 2026-12-21). Simulated: only the simulated
 * gateway sells them, so staging and local stages; production refuses until a real charge exists
 * (`packsOnSale`). The replies come as a top-up and the answer is the account's new summary.
 */
@Injectable()
export class ReplyPacksService {
  constructor(
    private readonly rateLimit: RateLimitService,
    private readonly plans: PlansService,
    @Inject(PAYMENTS) private readonly payments: PaymentPort,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  async buy(
    caller: { userId: string; role: Role },
    workspaceId: string,
    packs: number,
  ): Promise<PlanSummary> {
    if (!packsOnSale(this.payments)) throw new ApiProblem(409, "packs_unavailable");
    if (!Number.isInteger(packs) || packs < 1 || packs > REPLY_PACKS_PER_PURCHASE) {
      throw new ApiProblem(400, "validation_failed");
    }
    const limit = await this.rateLimit.consume(
      `reply-packs:workspace:${workspaceId}`,
      PURCHASES_PER_DAY,
      DAY_SECONDS,
    );
    if (!limit.allowed) {
      throw new ApiProblem(429, "rate_limited", undefined, {
        retryAfterSeconds: limit.retryAfterSeconds,
      });
    }
    const replies = packs * REPLY_PACK.replies;
    const amountCents = packs * REPLY_PACK.priceCents;
    const bought = await addBoughtReplies(this.handle.db, {
      workspaceId,
      userId: caller.userId,
      packs,
      replies,
      amountCents,
      gateway: "simulated",
      note: `Compra simulada: ${packs} × ${REPLY_PACK.replies} respuestas (USD ${amountCents / 100})`,
    });
    if (bought === "not_found") throw new ApiProblem(404, "not_found");
    if (bought === "card_required") throw new ApiProblem(409, "card_required");
    return this.plans.summary(workspaceId, caller.role);
  }
}
