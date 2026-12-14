import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { DbHandle } from "@guidesk/db";
import type { PayoutMethod } from "@guidesk/domain";
import type { KeyManagementPort } from "@guidesk/integrations";
import { preloadedDataKeyStore } from "@guidesk/vault";
import { VaultDecrypter } from "@guidesk/vault/decrypt";
import { DB_HANDLE } from "../database/database.module.js";
import { KEY_MANAGEMENT } from "../integrations/integrations.module.js";

/** How many payout details the bank list decrypts at once (each may need a KMS call). */
const DECRYPT_CONCURRENCY = 8;

type DetailsRow = {
  workspace_id: string;
  method: PayoutMethod;
  details_ciphertext: Buffer;
  data_key_id: string;
};

export interface BankAccount {
  method: PayoutMethod;
  number: string;
  holderName: string;
  holderId: string;
}

/**
 * The bank list's decryption (spec 031 FR-034, SEC-26): the only API code that reads payout
 * details back, enforced by the ESLint vault rule. The payouts service calls it for the bank
 * export only, after the staff passkey check, and writes what it returns into the CSV and nowhere
 * else: never a log, an error, an audit record or a response field. The ciphertext is read with the
 * system handle, because request roles can never select it.
 */
@Injectable()
export class BankList {
  private readonly decrypter: VaultDecrypter;

  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(KEY_MANAGEMENT) kms: KeyManagementPort,
  ) {
    this.decrypter = new VaultDecrypter(kms);
  }

  /**
   * Each workspace's account, by workspace id, when its details are still the ones frozen with
   * its payout (`changed_at`, review S2); a workspace whose details changed or are gone is
   * missing. One query for the details and one for their keys, then a few decryptions at a time
   * (review S5). A demo workspace's synthetic details are never listed (spec 031b FR-018).
   */
  async accounts(
    frozen: readonly { workspaceId: string; changedAt: string }[],
  ): Promise<Map<string, BankAccount>> {
    const accounts = new Map<string, BankAccount>();
    if (frozen.length === 0) return accounts;
    const { rows } = await this.handle.db.execute<DetailsRow>(sql`
      SELECT d.workspace_id, d.method, d.details_ciphertext, d.data_key_id
      FROM payout_details d
      JOIN unnest(${`{${frozen.map((row) => row.workspaceId).join(",")}}`}::uuid[],
        ${`{${frozen.map((row) => `"${row.changedAt}"`).join(",")}}`}::timestamptz[])
        AS f(workspace_id, changed_at)
        ON f.workspace_id = d.workspace_id AND f.changed_at = d.changed_at
      JOIN workspace w ON w.id = d.workspace_id AND NOT w.demo
    `);
    const store = await preloadedDataKeyStore(
      this.handle.db,
      rows.map((row) => row.data_key_id),
    );
    for (let start = 0; start < rows.length; start += DECRYPT_CONCURRENCY) {
      const chunk = rows.slice(start, start + DECRYPT_CONCURRENCY);
      const decrypted = await Promise.all(
        chunk.map((row) =>
          this.decrypter.decryptText(
            store,
            {
              workspaceId: row.workspace_id,
              table: "payout_details",
              column: "details_ciphertext",
              rowId: row.workspace_id,
              dataKeyId: row.data_key_id,
            },
            row.details_ciphertext,
          ),
        ),
      );
      chunk.forEach((row, index) => {
        const value = JSON.parse(decrypted[index]!) as Omit<BankAccount, "method">;
        accounts.set(row.workspace_id, { method: row.method, ...value });
      });
    }
    return accounts;
  }
}
