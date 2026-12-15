import { and, eq, inArray, sql } from "drizzle-orm";
import {
  adminSnapshot,
  assertSafeMetadata,
  FREE_PROPERTY_LIMIT,
  isPaidPlan,
  isPlan,
  MAX_PRICE_CENTS,
  type AdminActionType,
  type AdminTargetKind,
  type PaidPlan,
  type Plan,
} from "@guidesk/domain";
import type { Database } from "../client.js";
import type { Transaction } from "../rls.js";
import { adminAction } from "../schema/admin.js";
import { property } from "../schema/properties.js";
import { aiTopUp, TOP_UP_MAX_REPLIES } from "../schema/plans.js";
import { securityEvent } from "../security-event.js";

/**
 * Plans and AI reply top-ups, changed by Guidesk staff from the admin portal (spec 027 US6,
 * FR-033, FR-034; spec 034a: a plan per house). They run with
 * the owner's privileges (the API's owner handle): staff are not members of the workspaces. Each
 * change is one transaction with the row, an `admin_action` record with the values before and
 * after, and a security event carrying the staff member as its actor, with short values only.
 */
export type PlanAdminErrorCode =
  "not_found" | "plan_changed" | "free_limit_reached" | "invalid" | "not_lower";

export class PlanAdminError extends Error {
  constructor(
    readonly code: PlanAdminErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/** The staff member making the change. */
export interface StaffActor {
  userId: string;
}

/** Houses one save may change; the admin log keeps each side under 16 KB. */
export const MAX_PLAN_CHANGES = 200;

export interface SetPlansInput {
  workspaceId: string;
  /** The houses whose plan changes; each must belong to the account. */
  houses: { propertyId: string; plan: Plan }[];
  /** The custom monthly reply cap; null uses the plans. */
  aiReplies: number | null;
  /** Volume prices per house per month in USD cents; null is the list price. */
  proPriceCents: number | null;
  businessPriceCents: number | null;
  /** The plan of houses added after the 2 Free ones; null when none can be added. */
  extraPropertyPlan: PaidPlan | null;
  note: string;
  /**
   * The account's last plan change the staff member saw; a different one means someone changed
   * the account meanwhile (spec 027 FR-040).
   */
  expectedChangedAt: string | null;
}

const MAX_LIMIT = 1_000_000;

function cleanNote(value: string): string {
  const note = value.trim();
  if (note.length < 1 || note.length > 200) {
    throw new PlanAdminError("invalid", "A note of 1 to 200 characters is required.");
  }
  return note;
}

function checkLimit(value: number | null): number | null {
  if (value !== null && (!Number.isInteger(value) || value < 1 || value > MAX_LIMIT)) {
    throw new PlanAdminError("invalid", `Custom limits are whole numbers from 1 to ${MAX_LIMIT}.`);
  }
  return value;
}

function checkPrice(value: number | null): number | null {
  if (value !== null && (!Number.isInteger(value) || value < 0 || value > MAX_PRICE_CENTS)) {
    throw new PlanAdminError("invalid", "Prices are whole cents from 0 to 100000.");
  }
  return value;
}

async function record(
  tx: Transaction,
  actor: StaffActor,
  entry: {
    action: AdminActionType;
    targetKind: AdminTargetKind;
    targetId: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
  },
): Promise<void> {
  const { before, after } = adminSnapshot(entry.before ?? null, entry.after ?? null);
  await tx.insert(adminAction).values({
    staffUserId: actor.userId,
    action: entry.action,
    targetKind: entry.targetKind,
    targetId: entry.targetId,
    before,
    after,
    // The clock time, so the records of one change keep their order (as the API's log does).
    createdAt: sql`clock_timestamp()`,
  });
}

async function lockWorkspace(tx: Transaction, workspaceId: string) {
  const locked = await tx.execute<{
    plan_changed_at: Date | string | null;
    ai_reply_monthly_limit: number | null;
    pro_price_cents: number | null;
    business_price_cents: number | null;
    extra_property_plan: string | null;
    demo: boolean;
  }>(sql`
    SELECT plan_changed_at, ai_reply_monthly_limit, pro_price_cents, business_price_cents,
           extra_property_plan, demo
      FROM workspace WHERE id = ${workspaceId} FOR UPDATE`);
  const row = locked.rows[0];
  if (!row) throw new PlanAdminError("not_found", "No workspace with that ID.");
  return row;
}

const millis = (value: Date | string | null): number | null =>
  value === null ? null : new Date(value).getTime();

const numberOrNull = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

/**
 * Changes the houses' plans and the account's reply cap, volume prices and plan for extra houses
 * in one save, with a note (spec 034a FR-016 to FR-018). Refuses a stale page, a house of another
 * account, and a save that leaves more than 2 active Free houses.
 */
export async function setPlans(
  db: Database,
  actor: StaffActor,
  input: SetPlansInput,
): Promise<void> {
  const note = cleanNote(input.note);
  const aiReplies = checkLimit(input.aiReplies);
  const proPriceCents = checkPrice(input.proPriceCents);
  const businessPriceCents = checkPrice(input.businessPriceCents);
  const extra = input.extraPropertyPlan;
  if (extra !== null && !isPaidPlan(extra)) {
    throw new PlanAdminError("invalid", "Extra houses take Pro or Business.");
  }
  const wanted = new Map<string, Plan>();
  for (const house of input.houses) {
    if (!isPlan(house.plan)) throw new PlanAdminError("invalid", "Unknown plan.");
    wanted.set(house.propertyId, house.plan);
  }
  if (wanted.size !== input.houses.length || wanted.size > MAX_PLAN_CHANGES) {
    throw new PlanAdminError("invalid", `Up to ${MAX_PLAN_CHANGES} different houses per save.`);
  }
  await db.transaction(async (tx) => {
    const row = await lockWorkspace(tx, input.workspaceId);
    if (millis(row.plan_changed_at) !== millis(input.expectedChangedAt)) {
      throw new PlanAdminError(
        "plan_changed",
        "The plans or their settings changed since the page was opened.",
      );
    }
    const ids = [...wanted.keys()];
    const current = ids.length
      ? await tx
          .select({ id: property.id, plan: property.plan })
          .from(property)
          .where(and(eq(property.workspaceId, input.workspaceId), inArray(property.id, ids)))
      : [];
    if (current.length !== ids.length) {
      throw new PlanAdminError("not_found", "A house is not in this account.");
    }
    const before: Record<string, string> = {};
    const after: Record<string, string> = {};
    for (const house of current) {
      const plan = wanted.get(house.id)!;
      if (house.plan === plan) continue;
      before[house.id] = house.plan;
      after[house.id] = plan;
      await tx
        .update(property)
        .set({ plan, updatedAt: new Date() })
        .where(eq(property.id, house.id));
    }
    const counted = await tx.execute<{ plan: string; n: number }>(sql`
      SELECT plan, count(*)::int AS n FROM property
       WHERE workspace_id = ${input.workspaceId} AND status = 'active'
       GROUP BY plan`);
    const mix = { free: 0, pro: 0, business: 0 };
    for (const { plan, n } of counted.rows) if (isPlan(plan)) mix[plan] = Number(n);
    if (mix.free > FREE_PROPERTY_LIMIT) {
      throw new PlanAdminError("free_limit_reached", "An account holds at most 2 Free houses.");
    }
    await tx.execute(sql`
      UPDATE workspace
         SET ai_reply_monthly_limit = ${aiReplies}, pro_price_cents = ${proPriceCents},
             business_price_cents = ${businessPriceCents}, extra_property_plan = ${extra},
             plan_note = ${note}, plan_changed_at = now(), updated_at = now()
       WHERE id = ${input.workspaceId}`);
    await record(tx, actor, {
      action: "account.plan_changed",
      targetKind: "workspace",
      targetId: input.workspaceId,
      before: {
        plans: before,
        aiReplies: numberOrNull(row.ai_reply_monthly_limit),
        proPriceCents: numberOrNull(row.pro_price_cents),
        businessPriceCents: numberOrNull(row.business_price_cents),
        extraPropertyPlan: row.extra_property_plan,
      },
      after: {
        plans: after,
        aiReplies,
        proPriceCents,
        businessPriceCents,
        extraPropertyPlan: extra,
        note,
      },
    });
    const metadata = {
      ...mix,
      aiReplies: aiReplies ?? "plan",
      extra: extra ?? "none",
    };
    assertSafeMetadata(metadata, "workspace.plan_changed");
    await tx.insert(securityEvent).values({
      type: "workspace.plan_changed",
      outcome: "success",
      actorUserId: actor.userId,
      workspaceId: input.workspaceId,
      targetType: "workspace",
      targetId: input.workspaceId,
      metadata,
    });
  });
}

export interface AddTopUpInput {
  workspaceId: string;
  replies: number;
  note: string;
}

/** Adds an AI reply top-up (feature 019 FR-005); allowed on a demo account, which the record says. */
export async function addTopUp(
  db: Database,
  actor: StaffActor,
  input: AddTopUpInput,
): Promise<void> {
  if (!Number.isInteger(input.replies) || input.replies < 1 || input.replies > TOP_UP_MAX_REPLIES) {
    throw new PlanAdminError(
      "invalid",
      `Top-ups are whole numbers from 1 to ${TOP_UP_MAX_REPLIES} replies.`,
    );
  }
  const note = cleanNote(input.note);
  await db.transaction(async (tx) => {
    const workspace = await lockWorkspace(tx, input.workspaceId);
    const [row] = await tx
      .insert(aiTopUp)
      .values({ workspaceId: input.workspaceId, repliesGranted: input.replies, note })
      .returning();
    const expiresOn = row!.expiresAt.toISOString().slice(0, 10);
    await record(tx, actor, {
      action: "account.top_up_added",
      targetKind: "top_up",
      targetId: row!.id,
      after: {
        workspaceId: input.workspaceId,
        replies: input.replies,
        expiresOn,
        note,
        demo: workspace.demo,
      },
    });
    const metadata = { replies: input.replies, expiresOn };
    assertSafeMetadata(metadata, "workspace.ai_top_up_added");
    await tx.insert(securityEvent).values({
      type: "workspace.ai_top_up_added",
      outcome: "success",
      actorUserId: actor.userId,
      workspaceId: input.workspaceId,
      targetType: "workspace",
      targetId: input.workspaceId,
      metadata,
    });
  });
}

export interface CorrectTopUpInput {
  workspaceId: string;
  topUpId: string;
  /** The replies left after the correction; lower than now. */
  remaining: number;
  note: string;
}

/**
 * Lowers a top-up's unused replies (feature 019 FR-010), for example after a typo. Never raises it
 * (add a new top-up instead).
 */
export async function correctTopUp(
  db: Database,
  actor: StaffActor,
  input: CorrectTopUpInput,
): Promise<void> {
  if (!Number.isInteger(input.remaining) || input.remaining < 0) {
    throw new PlanAdminError("invalid", "The replies left are a whole number, 0 or more.");
  }
  const note = cleanNote(input.note);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(aiTopUp)
      .where(and(eq(aiTopUp.id, input.topUpId), eq(aiTopUp.workspaceId, input.workspaceId)))
      .for("update");
    if (!row) throw new PlanAdminError("not_found", "No top-up with that ID.");
    const current = row.repliesGranted - row.repliesUsed;
    if (input.remaining >= current) {
      throw new PlanAdminError(
        "not_lower",
        `A correction only lowers the replies left (${current} now); add a top-up to raise it.`,
      );
    }
    await tx
      .update(aiTopUp)
      .set({
        repliesGranted: row.repliesUsed + input.remaining,
        correctedAt: sql`now()`,
        correctionNote: note,
      })
      .where(eq(aiTopUp.id, input.topUpId));
    await record(tx, actor, {
      action: "account.top_up_corrected",
      targetKind: "top_up",
      targetId: row.id,
      before: { workspaceId: row.workspaceId, remaining: current },
      after: { workspaceId: row.workspaceId, remaining: input.remaining, note },
    });
    const metadata = { from: current, to: input.remaining };
    assertSafeMetadata(metadata, "workspace.ai_top_up_corrected");
    await tx.insert(securityEvent).values({
      type: "workspace.ai_top_up_corrected",
      outcome: "success",
      actorUserId: actor.userId,
      workspaceId: row.workspaceId,
      targetType: "workspace",
      targetId: row.workspaceId,
      metadata,
    });
  });
}
