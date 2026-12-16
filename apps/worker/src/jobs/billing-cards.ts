import {
  cardsToDelete,
  forgetCardToken,
  removeDueCards,
  type Database,
  type StoredCard,
} from "@guidesk/db";
import type { PaymentPort } from "@guidesk/integrations";
import { describeError } from "@guidesk/observability";
import { createDataKeyStore } from "@guidesk/vault";
import type { VaultDecrypter } from "@guidesk/vault/decrypt";

/** Only the worker reads a card's token (spec 034b FR-006): to charge it and to delete it. */
export interface CardSecretDeps {
  db: Database;
  decrypter: VaultDecrypter;
}

/** The token and the email it was saved with, or null once the gateway deleted it. */
export async function cardSecret(
  deps: CardSecretDeps,
  card: StoredCard,
): Promise<{ token: string; email: string } | null> {
  if (!card.tokenCiphertext || !card.dataKeyId) return null;
  const text = await deps.decrypter.decryptText(
    createDataKeyStore(deps.db),
    {
      workspaceId: card.workspaceId,
      table: "plan_card",
      column: "token_ciphertext",
      rowId: card.id,
      dataKeyId: card.dataKeyId,
    },
    card.tokenCiphertext,
  );
  return JSON.parse(text) as { token: string; email: string };
}

/**
 * Deletes at the gateway the cards that were replaced, removed or left by an ownership change, and
 * those of accounts about to be purged (FR-004, research R11). One that fails stays for the next
 * hour. Gives how many were deleted and how many failed.
 */
export async function deleteRemovedCards(
  deps: CardSecretDeps & { payments: PaymentPort },
  now: Date,
): Promise<{ deleted: number; failed: number }> {
  await removeDueCards(deps.db, now);
  const report = { deleted: 0, failed: 0 };
  for (const card of await cardsToDelete(deps.db)) {
    try {
      const secret = await cardSecret(deps, card);
      if (secret) await deps.payments.deleteCard(secret);
      await forgetCardToken(deps.db, card.id);
      report.deleted += 1;
    } catch (error) {
      console.error(`card ${card.id} was not deleted at the gateway: ${describeError(error)}`);
      report.failed += 1;
    }
  }
  return report;
}
