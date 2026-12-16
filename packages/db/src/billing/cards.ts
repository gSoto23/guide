import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { assertSafeMetadata, type CardRemovalReason } from "@guidesk/domain";
import type { Database } from "../client.js";
import type { Transaction } from "../rls.js";
import { planCard } from "../schema/billing.js";
import { securityEvent } from "../security-event.js";

/**
 * The card on file (spec 034b US1, research R4 and R11). Reads work for owners and admins under
 * their RLS context; writes run with system privileges, after the API's guards, and under the
 * account's lock. Nothing here returns the token: only the worker reads its ciphertext, to charge it
 * and to delete it at the gateway.
 */
export interface CardOnFile {
  id: string;
  brand: string;
  last4: string;
  expiresMonth: string | null;
}

export async function cardOnFile(
  db: Database | Transaction,
  workspaceId: string,
): Promise<CardOnFile | null> {
  const [card] = await db
    .select({
      id: planCard.id,
      brand: planCard.brand,
      last4: planCard.last4,
      expiresMonth: planCard.expiresMonth,
    })
    .from(planCard)
    .where(and(eq(planCard.workspaceId, workspaceId), isNull(planCard.removedAt)))
    .limit(1);
  return card ?? null;
}

/** Locks the account for a change of its card; false when it is gone or waits for deletion. */
export async function lockActiveAccount(tx: Transaction, workspaceId: string): Promise<boolean> {
  const { rows } = await tx.execute(
    sql`SELECT 1 FROM workspace WHERE id = ${workspaceId} AND status = 'active' FOR UPDATE`,
  );
  return rows.length === 1;
}

/**
 * Marks the card on file as removed. Its token stays, encrypted, until the gateway confirms that it
 * deleted it (the hourly job). False when there was no card.
 */
export async function removeCard(
  tx: Transaction,
  workspaceId: string,
  reason: CardRemovalReason,
  actorUserId: string | null,
): Promise<boolean> {
  const removed = await tx
    .update(planCard)
    .set({ removedAt: new Date(), removedReason: reason })
    .where(and(eq(planCard.workspaceId, workspaceId), isNull(planCard.removedAt)))
    .returning({ id: planCard.id });
  if (removed.length === 0) return false;
  await recordCardEvent(tx, workspaceId, actorUserId, "billing.card_removed", { reason });
  return true;
}

export interface NewCard {
  id: string;
  workspaceId: string;
  provider: "simulated" | "tilopay";
  tokenCiphertext: Buffer;
  dataKeyId: string;
  brand: string;
  last4: string;
  expiresMonth: string | null;
  addedBy: string;
}

/** Puts a confirmed card on file in place of the earlier one (FR-004). */
export async function putCardOnFile(tx: Transaction, card: NewCard): Promise<void> {
  const replaced = await removeCard(tx, card.workspaceId, "replaced", card.addedBy);
  await tx.insert(planCard).values(card);
  await recordCardEvent(tx, card.workspaceId, card.addedBy, "billing.card_added", {
    brand: card.brand,
    replaced,
  });
}

async function recordCardEvent(
  tx: Transaction,
  workspaceId: string,
  actorUserId: string | null,
  type: "billing.card_added" | "billing.card_removed",
  metadata: Record<string, string | boolean>,
): Promise<void> {
  assertSafeMetadata(metadata, type);
  await tx.insert(securityEvent).values({
    type,
    outcome: "success",
    actorUserId,
    workspaceId,
    targetType: "workspace",
    targetId: workspaceId,
    metadata,
  });
}

/** A card with its encrypted token, for the worker. The token is null once the gateway deleted it. */
export interface StoredCard {
  id: string;
  workspaceId: string;
  brand: string;
  last4: string;
  tokenCiphertext: Buffer | null;
  dataKeyId: string | null;
}

const storedColumns = {
  id: planCard.id,
  workspaceId: planCard.workspaceId,
  brand: planCard.brand,
  last4: planCard.last4,
  tokenCiphertext: planCard.tokenCiphertext,
  dataKeyId: planCard.dataKeyId,
};

export async function storedCard(
  db: Database | Transaction,
  cardId: string,
): Promise<StoredCard | null> {
  const [card] = await db.select(storedColumns).from(planCard).where(eq(planCard.id, cardId));
  return card ?? null;
}

/**
 * Removes the cards of accounts about to be purged: deleted 30 days ago, or whose only member's
 * Guidesk account is due (research R11). The purges wait until the gateway forgets them.
 */
export async function removeDueCards(db: Database, now: Date): Promise<void> {
  await db.execute(sql`
    UPDATE plan_card SET removed_at = ${now}, removed_reason = 'deleted'
     WHERE removed_at IS NULL AND workspace_id IN (
       SELECT w.id FROM workspace w WHERE w.status = 'pending_deletion' AND w.purge_after <= ${now}
       UNION
       SELECT m.workspace_id FROM membership m
         JOIN account_deletion_request r ON r.user_id = m.user_id
        WHERE m.role = 'owner' AND r.status = 'scheduled' AND r.purge_after <= ${now}
          AND NOT EXISTS (SELECT 1 FROM membership o
                           WHERE o.workspace_id = m.workspace_id AND o.user_id <> m.user_id))`);
}

/** Removed cards whose token the gateway must still delete, oldest first. */
export async function cardsToDelete(db: Database, limit = 100): Promise<StoredCard[]> {
  return db
    .select(storedColumns)
    .from(planCard)
    .where(and(isNotNull(planCard.removedAt), isNotNull(planCard.tokenCiphertext)))
    .orderBy(planCard.removedAt)
    .limit(limit);
}

/** The gateway deleted the token: Guidesk forgets it too. */
export async function forgetCardToken(db: Database, cardId: string): Promise<void> {
  await db
    .update(planCard)
    .set({ tokenCiphertext: null, dataKeyId: null })
    .where(and(eq(planCard.id, cardId), isNotNull(planCard.removedAt)));
}
