import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { PlanBilling, PlanSummary } from "@guidesk/contracts";
import {
  accountMonthBill,
  cardOnFile,
  firstBillingMonth,
  monthlyAiReplies,
  needsCard,
  openCharges,
  openTopUps,
  pricesFor,
  replyLimit,
  topUpBalance,
  workspaceLimitInputs,
} from "@guidesk/db";
import {
  can,
  costaRicaDate,
  FREE_PROPERTY_LIMIT,
  isPlan,
  monthBounds,
  monthlyTotalCents,
  priceCents,
  type Role,
} from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { RequestDb } from "../database/request-db.js";

/**
 * The account's plans and usage for owners and admins (spec 034a FR-010, FR-011; feature 011
 * FR-014, research R9): each house's plan and price, the total, the Free houses, the reply cap and
 * the top-ups. Every read runs under the member's RLS context; nothing here writes a plan.
 */
@Injectable()
export class PlansService {
  constructor(
    private readonly requestDb: RequestDb,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  async summary(workspaceId: string, role: Role): Promise<PlanSummary> {
    const tx = this.requestDb.current();
    const now = new Date();
    const inputs = await workspaceLimitInputs(tx, workspaceId);
    if (!inputs) throw new ApiProblem(404, "not_found");
    const prices = pricesFor(inputs);
    const cap = replyLimit(inputs);
    // One request transaction runs one query at a time, so these are awaited in turn.
    const houses = await tx.execute<{ id: string; name: string; plan: string }>(sql`
      SELECT id, name, plan FROM property
       WHERE workspace_id = ${workspaceId}::uuid AND status = 'active'
       ORDER BY created_at, id`);
    const changed = await tx.execute<{ plan_changed_at: Date | null }>(
      sql`SELECT plan_changed_at FROM workspace WHERE id = ${workspaceId}::uuid`,
    );
    const used = await monthlyAiReplies(tx, workspaceId, now);
    const topUps = await openTopUps(tx, workspaceId, now);
    const balance = await topUpBalance(tx, workspaceId, now);
    const changedAt = changed.rows[0]?.plan_changed_at ?? null;
    const { start, resetsAt } = monthBounds(now);
    return {
      workspaceId,
      changedAt: changedAt ? new Date(changedAt).toISOString() : null,
      properties: houses.rows.map((house) => {
        const plan = isPlan(house.plan) ? house.plan : "free";
        return { id: house.id, name: house.name, plan, priceCents: priceCents(plan, prices) };
      }),
      mix: inputs.mix,
      prices,
      totalCents: monthlyTotalCents(inputs.mix, prices),
      free: { used: inputs.mix.free, limit: FREE_PROPERTY_LIMIT },
      extraPropertyPlan: inputs.extraPropertyPlan,
      aiReplies: {
        limit: cap.limit,
        used,
        source: cap.source,
        monthStart: start.toISOString(),
        resetsAt: resetsAt.toISOString(),
      },
      topUps: {
        balance,
        items: topUps.map(({ id, granted, remaining, addedAt, expiresAt }) => ({
          id,
          granted,
          remaining,
          addedAt,
          expiresAt,
        })),
      },
      billing: await this.billing(workspaceId, role, now),
      contactEmail: this.config.PLAN_CONTACT_EMAIL ?? null,
    };
  }

  /** The card, the month's estimate and what is unpaid (spec 034b US1, FR-003). */
  private async billing(workspaceId: string, role: Role, now: Date): Promise<PlanBilling> {
    const tx = this.requestDb.current();
    const month = costaRicaDate(now).slice(0, 7);
    const card = await cardOnFile(tx, workspaceId);
    const canManage = can(role, "workspace.billing");
    const open = await openCharges(tx, workspaceId);
    return {
      firstMonth: await firstBillingMonth(tx),
      card: card && { brand: card.brand, last4: card.last4, expiresMonth: card.expiresMonth },
      canManage,
      canRemoveCard: canManage && card !== null && !(await needsCard(tx, workspaceId, now)),
      estimate: { month, totalCents: (await accountMonthBill(tx, workspaceId, month)).totalCents },
      open: open.map((charge) => ({
        month: charge.month,
        totalCents: charge.totalCents,
        state: charge.state,
        reason: charge.reason,
        nextAttemptOn: charge.nextAttemptOn,
      })),
    };
  }
}
