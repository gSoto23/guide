import { Inject, Injectable } from "@nestjs/common";
import { inArray } from "drizzle-orm";
import { payoutDetails, type DbHandle } from "@guidesk/db";
import type { PayoutMethod } from "@guidesk/domain";
import type { KeyManagementPort } from "@guidesk/integrations";
import { createDataKeyStore } from "@guidesk/vault";
import { VaultDecrypter } from "@guidesk/vault/decrypt";
import { DB_HANDLE } from "../database/database.module.js";
import { KEY_MANAGEMENT } from "../integrations/integrations.module.js";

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

  /** Each workspace's account, by workspace id; a workspace without details is missing. */
  async accounts(workspaceIds: readonly string[]): Promise<Map<string, BankAccount>> {
    const accounts = new Map<string, BankAccount>();
    if (workspaceIds.length === 0) return accounts;
    const rows = await this.handle.db
      .select({
        workspaceId: payoutDetails.workspaceId,
        method: payoutDetails.method,
        ciphertext: payoutDetails.detailsCiphertext,
        dataKeyId: payoutDetails.dataKeyId,
      })
      .from(payoutDetails)
      .where(inArray(payoutDetails.workspaceId, [...workspaceIds]));
    const store = createDataKeyStore(this.handle.db);
    for (const row of rows) {
      const json = await this.decrypter.decryptText(
        store,
        {
          workspaceId: row.workspaceId,
          table: "payout_details",
          column: "details_ciphertext",
          rowId: row.workspaceId,
          dataKeyId: row.dataKeyId,
        },
        row.ciphertext,
      );
      const value = JSON.parse(json) as Omit<BankAccount, "method">;
      accounts.set(row.workspaceId, { method: row.method, ...value });
    }
    return accounts;
  }
}
