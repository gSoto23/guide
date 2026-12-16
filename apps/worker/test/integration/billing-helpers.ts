import { randomBytes, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { putCardOnFile, simulatedGatewayStore, type DbHandle } from "@guidesk/db";
import type { BillingChargeJob, Plan } from "@guidesk/domain";
import {
  LocalKeyManagement,
  SIMULATED_CARDS,
  SimulatedPaymentAdapter,
  type EmailMessage,
  type PaymentPort,
  type SimulatedCard,
} from "@guidesk/integrations";
import { createDataKeyStore, Vault } from "@guidesk/vault";
import { VaultDecrypter } from "@guidesk/vault/decrypt";
import { runBillingCharge, type BillingChargeDeps } from "../../src/jobs/billing-charge.js";
import { runBillingTick } from "../../src/jobs/billing-tick.js";

/**
 * Fixtures for the plans' charges (spec 034b): accounts with houses on plans since chosen days, test
 * cards saved as the API saves them, and the jobs at a chosen moment. The days are in 2031, so other
 * tests' houses never fall in them. Fictional data only.
 */
const kms = new LocalKeyManagement(Buffer.alloc(32, 7));
const vault = new Vault(kms);

/** The month charging starts in every billing test. */
export const FIRST_MONTH = "2031-01";

export interface Account {
  id: string;
  ownerId: string;
  ownerEmail: string;
}

export interface DayRow {
  day: string;
  plan: Plan;
  active?: boolean;
}

export function billingWorld(handle: DbHandle) {
  const { db } = handle;
  const store = simulatedGatewayStore(db);
  const emails: EmailMessage[] = [];
  const alerts: string[] = [];
  const gatewayAt = (now: Date): PaymentPort =>
    new SimulatedPaymentAdapter(Buffer.alloc(32, 3), "http://localhost:3000", store, () => now);

  const deps = (at: string, payments?: PaymentPort): BillingChargeDeps => {
    const now = new Date(at);
    return {
      db,
      payments: payments ?? gatewayAt(now),
      decrypter: new VaultDecrypter(kms),
      queueEmail: async (message) => void emails.push(message),
      portalUrl: "http://localhost:3000",
      now: () => now,
      alert: (name) => void alerts.push(name),
    };
  };

  return {
    emails,
    alerts,
    gatewayAt,
    store,
    mail: (account: Account) => emails.filter((email) => email.to === account.ownerEmail),
    charge: (at: string, job: BillingChargeJob, payments?: PaymentPort) =>
      runBillingCharge(deps(at, payments), job),
    tick: async (at: string, payments?: PaymentPort) => {
      const queued: string[] = [];
      const report = await runBillingTick({
        ...deps(at, payments),
        enqueue: async (job) => void queued.push(job.chargeId),
      });
      return { ...report, jobs: queued };
    },

    async start(): Promise<void> {
      await db.execute(
        sql`UPDATE network_setting SET billing_first_month = ${FIRST_MONTH}, billing_set_at = now()`,
      );
    },

    async account(options: { demo?: boolean; language?: string } = {}): Promise<Account> {
      const id = randomUUID();
      const ownerId = `owner-${id}`;
      const ownerEmail = `${ownerId}@example.com`;
      await db.execute(sql`INSERT INTO "user" (id, name, email, preferred_language)
        VALUES (${ownerId}, 'Ana', ${ownerEmail}, ${options.language ?? "es"})`);
      await db.transaction(async (tx) => {
        await tx.execute(sql`INSERT INTO workspace (id, name, created_by, demo)
          VALUES (${id}, 'Hospedajes Ensayo', ${ownerId}, ${options.demo ?? false})`);
        await tx.execute(sql`INSERT INTO membership (workspace_id, user_id, role)
          VALUES (${id}, ${ownerId}, 'owner')`);
      });
      return { id, ownerId, ownerEmail };
    },

    /** A house whose recorded days are exactly `days`; the last one is its plan now. */
    async house(account: Account, name: string, days: DayRow[]): Promise<string> {
      const last = days.at(-1)!;
      const { rows } = await db.execute<{ id: string }>(sql`
        INSERT INTO property (workspace_id, name, guide_languages, setup_status, source, plan)
        VALUES (${account.id}, ${name}, '{es}', 'needs_details', 'manual', ${last.plan})
        RETURNING id`);
      const id = rows[0]!.id;
      await db.execute(sql`DELETE FROM property_plan_change WHERE property_id = ${id}`);
      for (const { day, plan, active } of days) {
        await db.execute(sql`
          INSERT INTO property_plan_change (property_id, workspace_id, day, plan, active_after)
          VALUES (${id}, ${account.id}, ${day}, ${plan}, ${active ?? true})`);
      }
      return id;
    },

    async card(account: Account, card: SimulatedCard): Promise<string> {
      const id = randomUUID();
      const secret = {
        token: `sim_${card}_${randomBytes(12).toString("hex")}`,
        email: account.ownerEmail,
      };
      await db.transaction(async (tx) => {
        const { ciphertext, dataKeyId } = await vault.encrypt(
          createDataKeyStore(tx),
          { workspaceId: account.id, table: "plan_card", column: "token_ciphertext", rowId: id },
          JSON.stringify(secret),
        );
        await putCardOnFile(tx, {
          id,
          workspaceId: account.id,
          provider: "simulated",
          tokenCiphertext: ciphertext,
          dataKeyId,
          ...SIMULATED_CARDS[card],
          expiresMonth: "2035-12",
          addedBy: account.ownerId,
        });
      });
      return id;
    },

    async charges(account: Account) {
      const { rows } = await db.execute<{
        id: string;
        month: string;
        total_cents: number;
        status: string;
        next_attempt_on: string | null;
        failed_on: string | null;
        resolved_on: string | null;
        receipt_reference: string | null;
        card_last4: string | null;
      }>(sql`
        SELECT id, month, total_cents, status, next_attempt_on::text, failed_on::text,
               resolved_on::text, receipt_reference, card_last4
          FROM plan_charge WHERE workspace_id = ${account.id} ORDER BY month`);
      return rows;
    },

    async attempts(chargeId: string) {
      const { rows } = await db.execute<{
        number: number;
        cause: string;
        result: string | null;
        order_number: string | null;
      }>(sql`SELECT number, cause, result, order_number FROM plan_charge_attempt
              WHERE charge_id = ${chargeId} ORDER BY number`);
      return rows;
    },

    async moves(chargeId: string): Promise<string[]> {
      const { rows } = await db.execute<{ to: string; cause: string }>(sql`
        SELECT metadata->>'to' AS to, metadata->>'cause' AS cause FROM security_event
         WHERE type = 'billing.charge_changed' AND target_id = ${chargeId} ORDER BY occurred_at, id`);
      return rows.map((row) => `${row.to}:${row.cause}`);
    },
  };
}
