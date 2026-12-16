import {
  accountsToCharge,
  chargesToRun,
  claimBillingNotices,
  createMonthCharge,
  firstBillingMonth,
  type Database,
} from "@guidesk/db";
import {
  CHARGE_HOUR,
  costaRicaDate,
  formatUsd,
  JOB_QUEUES,
  nextMonthOf,
  previousMonthOf,
  type BillingChargeJob,
} from "@guidesk/domain";
import { renderBillingNotice } from "@guidesk/emails";
import type { PaymentPort } from "@guidesk/integrations";
import { reportAlert } from "@guidesk/observability";
import type { VaultDecrypter } from "@guidesk/vault/decrypt";
import { deleteRemovedCards } from "./billing-cards.js";
import { costaRicaHour } from "./billing-charge.js";
import { membersOf } from "./chat-reply.js";
import type { AlertFn } from "./money-dead-letter.js";
import { day, type QueueEmail } from "./money-emails.js";
import { runInJobSpan, type JobSpanDeps } from "./span.js";

/**
 * The plans' hourly run (spec 034b, research R6, R7, R10 and R11): tells owners when charging starts,
 * creates the charges of the month that ended, queues each charge that is due or waits for its
 * answer, and deletes removed cards at the gateway. Every step is safe to repeat.
 */
export const BILLING_TICK_CRON = "25 * * * *";

export interface BillingTickDeps {
  db: Database;
  payments: PaymentPort;
  decrypter: VaultDecrypter;
  enqueue: (job: BillingChargeJob) => Promise<void>;
  queueEmail: QueueEmail;
  portalUrl: string;
  now?: () => Date;
  span?: JobSpanDeps;
  alert?: AlertFn;
}

export interface BillingTickReport {
  noticed: number;
  created: number;
  queued: number;
  cardsDeleted: number;
  cardsFailed: number;
}

export async function runBillingTick(deps: BillingTickDeps): Promise<BillingTickReport> {
  const { db } = deps;
  const now = deps.now?.() ?? new Date();
  const today = costaRicaDate(now);
  const thisMonth = today.slice(0, 7);
  const firstMonth = await firstBillingMonth(db);
  const report: BillingTickReport = {
    noticed: 0,
    created: 0,
    queued: 0,
    cardsDeleted: 0,
    cardsFailed: 0,
  };

  if (firstMonth !== null && thisMonth < firstMonth) {
    report.noticed = await sendNotices(deps, firstMonth);
  }
  const ended = previousMonthOf(thisMonth);
  if (firstMonth !== null && ended >= firstMonth) {
    for (const workspaceId of await accountsToCharge(db, ended)) {
      if (await createMonthCharge(db, workspaceId, ended, today)) report.created += 1;
    }
  }
  const calendar = costaRicaHour(now) >= CHARGE_HOUR;
  for (const chargeId of await chargesToRun(db, { today, firstMonth, calendar })) {
    await deps.enqueue({ chargeId });
    report.queued += 1;
  }
  const cards = await deleteRemovedCards(deps, now);
  report.cardsDeleted = cards.deleted;
  report.cardsFailed = cards.failed;
  return report;
}

/** FR-018: once per owner and first month, for every account with a paid house before it starts. */
async function sendNotices(deps: BillingTickDeps, firstMonth: string): Promise<number> {
  return deps.db.transaction(async (tx) => {
    const accounts = await claimBillingNotices(tx, firstMonth);
    for (const account of accounts) {
      for (const owner of await membersOf(tx, account.id, ["owner"])) {
        const rendered = await renderBillingNotice(owner.locale, {
          accountName: account.name,
          from: day(owner.locale, `${firstMonth}-01`),
          firstChargeOn: day(owner.locale, `${nextMonthOf(firstMonth)}-01`),
          monthly: formatUsd(owner.locale, account.monthlyCents),
          hasCard: account.hasCard,
          planLink: `${deps.portalUrl}/${owner.locale}/settings/plan`,
        });
        await deps.queueEmail({ to: owner.email, ...rendered, template: "billing.notice" }, tx);
      }
    }
    return accounts.length;
  });
}

export function createBillingTickHandler(deps: BillingTickDeps) {
  return async (): Promise<void> => {
    await runInJobSpan(
      { queue: JOB_QUEUES.billingTick },
      async (span) => {
        const report = await runBillingTick(deps);
        span.set({
          "job.outcome": "completed",
          "job.items": report.noticed + report.created + report.queued + report.cardsDeleted,
        });
        // Every run records the failure; one a day alerts operations.
        if (report.cardsFailed > 0) {
          span.recordFailure("card_not_deleted");
          if (costaRicaHour(deps.now?.() ?? new Date()) === CHARGE_HOUR) {
            (deps.alert ?? reportAlert)("billing_card_not_deleted", { cards: report.cardsFailed });
          }
        }
      },
      deps.span,
    );
  };
}
