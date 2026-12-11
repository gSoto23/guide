import { Inject, Injectable } from "@nestjs/common";
import { eq, sql } from "drizzle-orm";
import type {
  PayoutDetailsInput,
  PayoutDetailsRecord,
  PayoutDetailsSummary,
} from "@guidesk/contracts";
import { payoutDetails, user, type DbHandle } from "@guidesk/db";
import { COSTA_RICA_TIME_ZONE, parsePayoutDetails, payoutHint } from "@guidesk/domain";
import { renderPayoutDetailsChanged } from "@guidesk/emails";
import { createDataKeyStore, type Vault } from "@guidesk/vault";
import { ApiProblem } from "../common/problem.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { DB_HANDLE } from "../database/database.module.js";
import { RequestDb } from "../database/request-db.js";
import { VAULT } from "../integrations/integrations.module.js";
import { SecurityLogService } from "../security-log/security-log.service.js";
import { MemberNotices } from "../tenancy/member-notices.js";

/** Where the envelope lives: the AAD binds the workspace, table, column and row (research D10). */
const LOCATION = { table: "payout_details", column: "details_ciphertext" } as const;

/**
 * «Datos de pago» (spec 031 US4, FR-025 to FR-029, SEC-26). The number, the holder's name and ID
 * are encrypted with the workspace's data key; only the masked hint is stored apart and returned.
 * The API never decrypts them: only the bank export does (US5). Every change writes a security
 * event and emails the workspace's owners after the commit.
 */
@Injectable()
export class PayoutDetailsService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly securityLog: SecurityLogService,
    private readonly notices: MemberNotices,
    @Inject(VAULT) private readonly vault: Vault,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  async read(workspaceId: string): Promise<PayoutDetailsRecord | null> {
    const [row] = await this.tx
      .select({
        method: payoutDetails.method,
        hint: payoutDetails.hint,
        changedAt: payoutDetails.changedAt,
        changedBy: payoutDetails.changedBy,
      })
      .from(payoutDetails)
      .where(eq(payoutDetails.workspaceId, workspaceId))
      .limit(1);
    if (!row) return null;
    return {
      method: row.method,
      hint: row.hint,
      changedAt: row.changedAt.toISOString(),
      changedBy: row.changedBy ? await this.nameOf(row.changedBy) : null,
    };
  }

  async save(
    caller: { userId: string },
    workspaceId: string,
    input: PayoutDetailsInput,
  ): Promise<PayoutDetailsSummary> {
    const parsed = parsePayoutDetails(input);
    if (!parsed.ok) throw new ApiProblem(422, parsed.problem);
    const { method, number, holderName, holderId } = parsed.value;
    const [existing] = await this.tx
      .select({ workspaceId: payoutDetails.workspaceId })
      .from(payoutDetails)
      .where(eq(payoutDetails.workspaceId, workspaceId))
      .limit(1);
    const encrypted = await this.vault.encrypt(
      createDataKeyStore(this.tx),
      { workspaceId, ...LOCATION, rowId: workspaceId },
      JSON.stringify({ number, holderName, holderId }),
    );
    const hint = payoutHint(method, number);
    const changedAt = new Date();
    const values = {
      method,
      detailsCiphertext: encrypted.ciphertext,
      dataKeyId: encrypted.dataKeyId,
      hint,
      changedAt,
      changedBy: caller.userId,
    };
    await this.tx
      .insert(payoutDetails)
      .values({ workspaceId, ...values })
      .onConflictDoUpdate({ target: payoutDetails.workspaceId, set: values });

    const changedBy = await this.nameOf(caller.userId);
    this.requestDb.afterCommit(async () => {
      // SEC-16: the method only; the number, name and ID never leave the vault.
      await this.securityLog.record({
        type: "payout_details.changed",
        outcome: "success",
        actorUserId: caller.userId,
        workspaceId,
        targetType: "workspace",
        targetId: workspaceId,
        metadata: { method, created: !existing },
      });
      await this.notices.toOwners(workspaceId, "payout_details.changed", (locale) =>
        renderPayoutDetailsChanged(locale, {
          hint,
          changedBy,
          changedAt: new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
            dateStyle: "long",
            timeStyle: "short",
            timeZone: COSTA_RICA_TIME_ZONE,
          }).format(changedAt),
          earningsLink: `${this.config.PORTAL_URL}/${locale}/earnings`,
        }),
      );
    });
    return { method, hint, changedAt: changedAt.toISOString() };
  }

  /** A member's name, read with the system handle: the app role sees only its own user row. */
  private async nameOf(userId: string): Promise<string> {
    const [row] = await this.handle.db
      .select({ name: user.name, email: user.email })
      .from(user)
      .where(sql`${user.id} = ${userId}`)
      .limit(1);
    return row?.name.trim() || row?.email || "";
  }
}
