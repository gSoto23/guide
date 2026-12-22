import { assertSafeMetadata } from "@guidesk/domain";
import type { Database } from "../client.js";
import { aiTopUp } from "../schema/plans.js";
import { securityEvent } from "../security-event.js";
import { cardOnFile, lockActiveAccount } from "./cards.js";

/**
 * Packs of AI replies the owner buys (spec 039). There is no purchase table yet: a purchase is the
 * top-up it gives (12 months, used after the month's replies, like the ones staff add), with the
 * purchase in its note, and a security event. Only the simulated gateway sells packs, so nothing is
 * charged; the API checks that. Runs with system privileges after the route's guards, under the
 * account's lock, and needs the card on file that a real charge would use: a card removed meanwhile
 * (an ownership transfer, B5) refuses it.
 */
export interface ReplyPackPurchase {
  workspaceId: string;
  /** The owner who buys. */
  userId: string;
  packs: number;
  replies: number;
  amountCents: number;
  gateway: "simulated";
  /** For staff, on the top-up: what was bought and for how much. */
  note: string;
}

export type ReplyPackRefusal = "not_found" | "card_required";

/** Adds the bought replies; the refusal when the account is gone or has no card. */
export async function addBoughtReplies(
  db: Database,
  purchase: ReplyPackPurchase,
): Promise<{ expiresAt: Date } | ReplyPackRefusal> {
  const { workspaceId, userId, packs, replies, amountCents, gateway, note } = purchase;
  return db.transaction(async (tx) => {
    if (!(await lockActiveAccount(tx, workspaceId))) return "not_found";
    if (!(await cardOnFile(tx, workspaceId))) return "card_required";
    const [row] = await tx
      .insert(aiTopUp)
      .values({ workspaceId, repliesGranted: replies, note })
      .returning({ expiresAt: aiTopUp.expiresAt });
    const expiresAt = row!.expiresAt;
    const metadata = {
      packs,
      replies,
      amountCents,
      expiresOn: expiresAt.toISOString().slice(0, 10),
      gateway,
    };
    assertSafeMetadata(metadata, "billing.reply_pack_bought");
    await tx.insert(securityEvent).values({
      type: "billing.reply_pack_bought",
      outcome: "success",
      actorUserId: userId,
      workspaceId,
      targetType: "workspace",
      targetId: workspaceId,
      metadata,
    });
    return { expiresAt };
  });
}
