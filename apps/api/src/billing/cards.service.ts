import { randomUUID } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";
import type { CardSaveStart } from "@guidesk/contracts";
import {
  cardSave,
  lockActiveAccount,
  needsCard,
  openCharges,
  putCardOnFile,
  removeCard,
  user,
  type DbHandle,
} from "@guidesk/db";
import { JOB_QUEUES, type BillingChargeJob } from "@guidesk/domain";
import type { PaymentPort, SavedCard } from "@guidesk/integrations";
import { describeError } from "@guidesk/observability";
import { createDataKeyStore, type Vault } from "@guidesk/vault";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { DB_HANDLE } from "../database/database.module.js";
import { PAYMENTS, VAULT } from "../integrations/integrations.module.js";
import { JobQueueService } from "../jobs/job-queue.service.js";
import { SecurityLogService } from "../security-log/security-log.service.js";

/** FR-024: starts a day, per account and per member, against card testing. */
const STARTS_PER_ACCOUNT = 5;
const STARTS_PER_MEMBER = 10;
const DAY_SECONDS = 86_400;
/** How long the gateway's page may take (research R4). */
const SAVE_MINUTES = 30;

type RefusalReason = "limit" | "unconfirmed" | "expired" | "member";

/**
 * The account's card (spec 034b US1). The owner types it on the gateway's page; Guidesk keeps the
 * token, encrypted, with the brand and the last four digits. Writes use the system handle after the
 * route's guards: the application role writes none of these tables (research R12).
 */
@Injectable()
export class CardsService {
  private readonly logger = new Logger("Cards");

  constructor(
    private readonly rateLimit: RateLimitService,
    private readonly securityLog: SecurityLogService,
    private readonly jobs: JobQueueService,
    @Inject(PAYMENTS) private readonly payments: PaymentPort,
    @Inject(VAULT) private readonly vault: Vault,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  /** Opens a single-use try and gives the gateway page's address. */
  async start(userId: string, workspaceId: string, locale: "es" | "en"): Promise<CardSaveStart> {
    for (const [key, limit] of [
      [`card-save:workspace:${workspaceId}`, STARTS_PER_ACCOUNT],
      [`card-save:user:${userId}`, STARTS_PER_MEMBER],
    ] as const) {
      const result = await this.rateLimit.consume(key, limit, DAY_SECONDS);
      if (!result.allowed) {
        await this.refused("limit", userId, workspaceId);
        throw new ApiProblem(429, "rate_limited", undefined, {
          retryAfterSeconds: result.retryAfterSeconds,
        });
      }
    }
    const [owner] = await this.handle.db
      .select({ email: user.email, name: user.name })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    if (!owner) throw new ApiProblem(404, "not_found");
    const [save] = await this.handle.db
      .insert(cardSave)
      .values({
        workspaceId,
        userId,
        provider: this.payments.provider,
        expiresAt: new Date(Date.now() + SAVE_MINUTES * 60_000),
      })
      .returning({ id: cardSave.id });
    try {
      return await this.payments.startCardSave({
        saveId: save!.id,
        returnUrl: `${this.config.PORTAL_URL}/api/v1/billing/card-return/${save!.id}`,
        email: owner.email,
        name: owner.name.trim() || owner.email,
        locale,
      });
    } catch (error) {
      this.logger.error(describeError(error));
      throw new ApiProblem(503, "payments_unavailable");
    }
  }

  /**
   * The browser is back from the gateway (research R4). The try is used up first, whatever comes
   * next, so a replay finds nothing; only an answer the gateway's adapter verified saves a card.
   */
  async finish(userId: string, saveId: string, query: Record<string, string>): Promise<boolean> {
    const [save] = await this.handle.db
      .select({ userId: cardSave.userId, workspaceId: cardSave.workspaceId })
      .from(cardSave)
      .where(eq(cardSave.id, saveId))
      .limit(1);
    if (!save) return false;
    if (save.userId !== userId) {
      await this.refused("member", userId, save.workspaceId);
      return false;
    }
    const [taken] = await this.handle.db
      .update(cardSave)
      .set({ status: "failed", finishedAt: new Date() })
      .where(and(eq(cardSave.id, saveId), eq(cardSave.status, "open")))
      .returning({ expiresAt: cardSave.expiresAt });
    if (!taken) return false;
    if (taken.expiresAt <= new Date()) {
      await this.refused("expired", userId, save.workspaceId);
      return false;
    }
    const answer = await this.payments.confirmCardSave(saveId, query);
    if (answer.status !== "saved") {
      if (answer.status === "unconfirmed") {
        await this.refused("unconfirmed", userId, save.workspaceId);
      }
      return false;
    }
    if (!(await this.store(userId, save.workspaceId, saveId, answer.card))) {
      await this.refused("member", userId, save.workspaceId);
      return false;
    }
    await this.retryUnpaid(save.workspaceId);
    return true;
  }

  /** Removes the card (B4); the hourly job deletes its token at the gateway. */
  async remove(userId: string, workspaceId: string): Promise<void> {
    await this.handle.db.transaction(async (tx) => {
      if (!(await lockActiveAccount(tx, workspaceId))) throw new ApiProblem(404, "not_found");
      if (await needsCard(tx, workspaceId, new Date())) throw new ApiProblem(409, "card_in_use");
      if (!(await removeCard(tx, workspaceId, "removed", userId))) {
        throw new ApiProblem(404, "not_found");
      }
    });
  }

  /** Stores the confirmed card, unless the member stopped being the owner meanwhile. */
  private async store(
    userId: string,
    workspaceId: string,
    saveId: string,
    card: SavedCard,
  ): Promise<boolean> {
    const [owner] = await this.handle.db
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    const secret = { token: card.token, email: owner?.email ?? "" };
    const id = randomUUID();
    const stored = await this.handle.db.transaction(async (tx) => {
      if (!(await lockActiveAccount(tx, workspaceId))) return false;
      // Shared lock: a transfer under way ends first, and a later one finds this card to remove (B5).
      const { rows } = await tx.execute(
        sql`SELECT 1 FROM membership
             WHERE workspace_id = ${workspaceId} AND user_id = ${userId} AND role = 'owner'
               FOR SHARE`,
      );
      if (rows.length === 0) return false;
      const encrypted = await this.vault.encrypt(
        createDataKeyStore(tx),
        { workspaceId, table: "plan_card", column: "token_ciphertext", rowId: id },
        JSON.stringify(secret),
      );
      await putCardOnFile(tx, {
        id,
        workspaceId,
        provider: this.payments.provider,
        tokenCiphertext: encrypted.ciphertext,
        dataKeyId: encrypted.dataKeyId,
        brand: card.brand,
        last4: card.last4,
        expiresMonth: card.expiresMonth,
        addedBy: userId,
      });
      await tx.update(cardSave).set({ status: "saved" }).where(eq(cardSave.id, saveId));
      return true;
    });
    if (!stored) {
      // Nobody will ever charge this token: the gateway should not keep it.
      await this.payments
        .deleteCard(secret)
        .catch((error: unknown) => this.logger.error(describeError(error)));
    }
    return stored;
  }

  /** A new card tries an unpaid month at once (FR-021); the hourly job covers a job that is lost. */
  private async retryUnpaid(workspaceId: string): Promise<void> {
    for (const charge of await openCharges(this.handle.db, workspaceId)) {
      if (charge.state !== "declined" && charge.state !== "failed") continue;
      const job: BillingChargeJob = { chargeId: charge.id };
      await this.jobs.send(JOB_QUEUES.billingCharge, job, { singletonKey: charge.id });
    }
  }

  private async refused(reason: RefusalReason, userId: string, workspaceId: string) {
    await this.securityLog.record({
      type: "billing.card_save_refused",
      outcome: "denied",
      actorUserId: userId,
      workspaceId,
      targetType: "workspace",
      targetId: workspaceId,
      metadata: { reason },
    });
  }
}
