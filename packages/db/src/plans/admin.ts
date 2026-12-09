import { and, eq, sql } from "drizzle-orm";
import {
  adminSnapshot,
  assertSafeMetadata,
  isPlan,
  type AdminActionType,
  type AdminTargetKind,
  type Plan,
} from "@guidesk/domain";
import type { Database } from "../client.js";
import type { Transaction } from "../rls.js";
import { adminAction } from "../schema/admin.js";
import { aiTopUp, TOP_UP_MAX_REPLIES } from "../schema/plans.js";
import { securityEvent } from "../security-event.js";

/**
 * Plans and AI reply top-ups, changed by Guidesk staff from the admin portal (spec 027 US6,
 * FR-033, FR-034; they replace the founder's terminal tool of features 011 and 019). They run with
 * the owner's privileges (the API's owner handle): staff are not members of the workspaces. Each
 * change is one transaction with the row, an `admin_action` record with the values before and
 * after, and a security event carrying the staff member as its actor, with short values only.
 */
export type PlanAdminErrorCode = "not_found" | "plan_changed" | "invalid" | "not_lower";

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

export interface CustomLimits {
  properties: number | null;
  seats: number | null;
  aiReplies: number | null;
}

export interface SetPlanInput {
  workspaceId: string;
  plan: Plan;
  custom: CustomLimits;
  note: string;
  /**
   * The plan and custom limits the staff member saw; any difference means someone changed the
   * account meanwhile (spec 027 FR-040).
   */
  expected: { plan: Plan; custom: CustomLimits };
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
    plan: string;
    demo: boolean;
    property_limit: number | null;
    seat_limit: number | null;
    ai_reply_monthly_limit: number | null;
  }>(sql`
    SELECT plan, demo, property_limit, seat_limit, ai_reply_monthly_limit
      FROM workspace WHERE id = ${workspaceId} FOR UPDATE`);
  const row = locked.rows[0];
  if (!row) throw new PlanAdminError("not_found", "No workspace with that ID.");
  return row;
}

/** Changes the plan and the custom limits (null uses the plan's value), with a note. */
export async function setPlan(db: Database, actor: StaffActor, input: SetPlanInput): Promise<void> {
  if (!isPlan(input.plan)) throw new PlanAdminError("invalid", "Unknown plan.");
  const note = cleanNote(input.note);
  const custom = {
    properties: checkLimit(input.custom.properties),
    seats: checkLimit(input.custom.seats),
    aiReplies: checkLimit(input.custom.aiReplies),
  };
  await db.transaction(async (tx) => {
    const row = await lockWorkspace(tx, input.workspaceId);
    const from: Plan = isPlan(row.plan) ? row.plan : "free";
    const seen = input.expected;
    if (
      from !== seen.plan ||
      row.property_limit !== seen.custom.properties ||
      row.seat_limit !== seen.custom.seats ||
      row.ai_reply_monthly_limit !== seen.custom.aiReplies
    ) {
      throw new PlanAdminError(
        "plan_changed",
        "The plan or its limits changed since the page was opened.",
      );
    }
    await tx.execute(sql`
      UPDATE workspace
         SET plan = ${input.plan}, plan_changed_at = now(), plan_note = ${note},
             property_limit = ${custom.properties}, seat_limit = ${custom.seats},
             ai_reply_monthly_limit = ${custom.aiReplies}, updated_at = now()
       WHERE id = ${input.workspaceId}`);
    await record(tx, actor, {
      action: "account.plan_changed",
      targetKind: "workspace",
      targetId: input.workspaceId,
      before: {
        plan: from,
        properties: row.property_limit,
        seats: row.seat_limit,
        aiReplies: row.ai_reply_monthly_limit,
      },
      after: { plan: input.plan, ...custom, note },
    });
    const metadata = {
      from,
      to: input.plan,
      properties: custom.properties ?? "plan",
      seats: custom.seats ?? "plan",
      aiReplies: custom.aiReplies ?? "plan",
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
