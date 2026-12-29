import "./instrument.js";
import { PgBoss } from "pg-boss";
import { sqlExecutor } from "@guidesk/db";
import { SesEmailAdapter, SmtpEmailAdapter, type EmailAdapter } from "@guidesk/integrations";
import { describeError, shutdownObservability } from "@guidesk/observability";
import {
  CHAT_REPLY_POLL_SECONDS,
  JOB_QUEUES,
  queueOptions,
  type NotificationPushJob,
} from "@guidesk/domain";
import { loadConfig, type WorkerConfig } from "./config.js";
import {
  CALENDAR_SCHEDULE_CRON,
  CALENDAR_SCHEDULE_QUEUE,
  createCalendarRefreshHandler,
  createCalendarScheduler,
} from "./jobs/calendar-refresh.js";
import { createBillingChargeHandler } from "./jobs/billing-charge.js";
import { BILLING_TICK_CRON, createBillingTickHandler } from "./jobs/billing-tick.js";
import { COLLECTIONS_TICK_CRON, createCollectionsTickHandler } from "./jobs/collections-tick.js";
import { createMoneyDeadLetterHandler } from "./jobs/money-dead-letter.js";
import { createEmailHandler, EMAIL_QUEUE } from "./jobs/email.js";

import {
  createStatementCloseHandler,
  createStatementCloseTickHandler,
  STATEMENT_CLOSE_TICK_CRON,
} from "./jobs/statement-close.js";
import { createExtractionHandler } from "./jobs/extraction.js";
import { createCsvImportHandler, createCsvValidateHandler } from "./jobs/csv.js";
import { createPropertiesPurgeHandler, PURGE_PROPERTIES_CRON } from "./jobs/purge-properties.js";
import { createRetentionHandler, RETENTION_CRON } from "./jobs/retention.js";
import {
  createSecurityEventPartitionsHandler,
  SECURITY_EVENT_PARTITIONS_CRON,
} from "./jobs/security-event-partitions.js";
import {
  createExpireInvitationsHandler,
  EXPIRE_INVITATIONS_CRON,
  EXPIRE_INVITATIONS_QUEUE,
} from "./jobs/invitations.js";
import {
  createPurgeAccountsHandler,
  PURGE_ACCOUNTS_CRON,
  PURGE_ACCOUNTS_QUEUE,
} from "./jobs/purge-accounts.js";
import {
  createPurgeWorkspacesHandler,
  PURGE_WORKSPACES_CRON,
  PURGE_WORKSPACES_QUEUE,
} from "./jobs/purge-workspaces.js";
import { createGuideDraftHandler } from "./jobs/guide-draft.js";
import {
  createGuideTranslateHandler,
  findTranslationWork,
  GUIDE_TRANSLATE_SWEEP_CRON,
  GUIDE_TRANSLATE_SWEEP_QUEUE,
} from "./jobs/guide-translate.js";
import { createGuideDocumentHandler } from "./jobs/guide-document.js";
import { createInterviewAnswerHandler } from "./jobs/interview-answer.js";
import { createSharedBlockPublishHandler } from "./jobs/shared-block-publish.js";
import { createMediaProcessHandler } from "./jobs/media-process.js";
import { createInvoicePhotoProcessHandler } from "./jobs/invoice-photo-process.js";
import { createNetworkImageProcessHandler } from "./jobs/network-image-process.js";
import { AGENT_COST_CHECK_CRON, createAgentCostCheckHandler } from "./jobs/agent-cost-check.js";
import { createAssistantTestHandler } from "./jobs/assistant-test.js";
import { createNotificationPushHandler } from "./jobs/notification-push.js";
import { createChatReplyHandler } from "./jobs/chat-reply.js";
import {
  createServiceRequestTickHandler,
  SERVICE_REQUEST_TICK_CRON,
} from "./jobs/service-request-tick.js";
import { BOOKING_TICK_CRON, createBookingTickHandler } from "./jobs/booking-tick.js";
import { createPlanUsageTickHandler, PLAN_USAGE_TICK_CRON } from "./jobs/plan-usage-tick.js";
import { createSupportSweepHandler, SUPPORT_SWEEP_CRON } from "./jobs/support-sweep.js";
import { removeRetiredQueues } from "./jobs/retired-queues.js";
import { createWorkerServices } from "./services.js";

/** About 30 s, 1, 2, 4 and 8 minutes between an email's tries (review NIT 13). */
const EMAIL_RETRY_DELAY_SECONDS = 30;

function emailAdapter(config: WorkerConfig): EmailAdapter {
  return config.email.transport === "ses"
    ? new SesEmailAdapter({
        from: config.email.from,
        configurationSetName: config.email.sesConfigurationSet,
      })
    : new SmtpEmailAdapter({
        host: config.email.smtpHost,
        port: config.email.smtpPort,
        from: config.email.from,
      });
}

/**
 * Background worker (spec 001 plan): transactional emails, daily invitation expiry (T076), and
 * the workspace and account purges (T094, T095).
 */
async function main(): Promise<void> {
  const config = loadConfig();
  const boss = new PgBoss(config.databaseUrl);

  boss.on("error", (error: unknown) => {
    console.error("pg-boss error", describeError(error));
  });

  await boss.start();
  // Spec 025 (research R5): the queues and schedules of removed features go before any is set up.
  const retired = await removeRetiredQueues(boss);
  if (retired.length > 0) console.warn(`Removed retired queues: ${retired.join(", ")}`);
  await boss.createQueue(EMAIL_QUEUE);
  await boss.work(EMAIL_QUEUE, createEmailHandler(emailAdapter(config)));
  await boss.createQueue(EXPIRE_INVITATIONS_QUEUE);
  await boss.work(EXPIRE_INVITATIONS_QUEUE, createExpireInvitationsHandler(boss.getDb()));
  await boss.schedule(EXPIRE_INVITATIONS_QUEUE, EXPIRE_INVITATIONS_CRON, null, { tz: "UTC" });
  await boss.createQueue(PURGE_WORKSPACES_QUEUE);
  await boss.work(PURGE_WORKSPACES_QUEUE, createPurgeWorkspacesHandler(boss.getDb()));
  await boss.schedule(PURGE_WORKSPACES_QUEUE, PURGE_WORKSPACES_CRON, null, { tz: "UTC" });
  await boss.createQueue(PURGE_ACCOUNTS_QUEUE);
  await boss.work(
    PURGE_ACCOUNTS_QUEUE,
    createPurgeAccountsHandler(boss.getDb(), emailAdapter(config)),
  );
  await boss.schedule(PURGE_ACCOUNTS_QUEUE, PURGE_ACCOUNTS_CRON, null, { tz: "UTC" });

  // Feature 002 jobs (research R13).
  const services = createWorkerServices(config, async (message, tx) => {
    await boss.send(
      EMAIL_QUEUE,
      { ...message },
      {
        retryLimit: 5,
        retryDelay: EMAIL_RETRY_DELAY_SECONDS,
        retryBackoff: true,
        // In the caller's transaction when it passes one (review S3 of PR #97).
        ...(tx ? { db: sqlExecutor(tx) } : {}),
      },
    );
  });
  const createQueue = async (name: string) => {
    const options = queueOptions(name);
    if (options.deadLetter) await boss.createQueue(options.deadLetter);
    await boss.createQueue(name, options);
  };
  await createQueue(JOB_QUEUES.calendarRefresh);
  await boss.work(
    JOB_QUEUES.calendarRefresh,
    createCalendarRefreshHandler({
      db: services.db.db,
      decrypter: services.decrypter,
      sandbox: services.sandbox,
      queueEmail: services.queueEmail,
      portalUrl: services.portalUrl,
    }),
  );
  await createQueue(JOB_QUEUES.extractionRun);
  await boss.work(
    JOB_QUEUES.extractionRun,
    { localConcurrency: 4 },
    createExtractionHandler({
      db: services.db.db,
      sandbox: services.sandbox,
      llm: services.llm,
    }),
  );
  // Feature 003 (research R15).
  await createQueue(JOB_QUEUES.guideDraft);
  await boss.work(
    JOB_QUEUES.guideDraft,
    { localConcurrency: 4 },
    createGuideDraftHandler({ db: services.db.db, llm: services.llm }),
  );
  await createQueue(JOB_QUEUES.mediaProcess);
  await boss.work(
    JOB_QUEUES.mediaProcess,
    { localConcurrency: 2 },
    createMediaProcessHandler({
      db: services.db.db,
      sandbox: services.sandbox,
      storage: services.storage,
      media: services.media,
      requireScan: services.mediaRequireScan,
    }),
  );
  // Spec 027 (research R11): staff photos of businesses and souvenirs.
  await createQueue(JOB_QUEUES.networkImageProcess);
  await boss.work(
    JOB_QUEUES.networkImageProcess,
    { localConcurrency: 2, includeMetadata: true },
    createNetworkImageProcessHandler({
      db: services.db.db,
      sandbox: services.sandbox,
      storage: services.storage,
      media: services.media,
      requireScan: services.mediaRequireScan,
    }),
  );
  // Spec 029 (research R8): invoice photos of purchases.
  await createQueue(JOB_QUEUES.invoicePhotoProcess);
  await boss.work(
    JOB_QUEUES.invoicePhotoProcess,
    { localConcurrency: 2, includeMetadata: true },
    createInvoicePhotoProcessHandler({
      db: services.db.db,
      sandbox: services.sandbox,
      storage: services.storage,
      media: services.media,
      requireScan: services.mediaRequireScan,
    }),
  );
  await createQueue(JOB_QUEUES.interviewAnswer);
  await boss.work(
    JOB_QUEUES.interviewAnswer,
    { localConcurrency: 4 },
    createInterviewAnswerHandler({
      db: services.db.db,
      llm: services.llm,
      speech: services.speech,
      sandbox: services.sandbox,
      storage: services.storage,
    }),
  );
  await createQueue(JOB_QUEUES.guideDocument);
  await boss.work(
    JOB_QUEUES.guideDocument,
    { localConcurrency: 2 },
    createGuideDocumentHandler({
      db: services.db.db,
      sandbox: services.sandbox,
      storage: services.storage,
      llm: services.llm,
      requireScan: services.mediaRequireScan,
    }),
  );
  // Feature 005: the assistant's replies, polled often so guests wait little (research R2).
  // Feature 006: push jobs carry IDs only; the job renders the text (research R7).
  const queuePush = async (job: NotificationPushJob): Promise<void> => {
    await boss.send(JOB_QUEUES.notificationPush, job, { retryLimit: 2, expireInSeconds: 300 });
  };
  await createQueue(JOB_QUEUES.chatReply);
  await boss.work(
    JOB_QUEUES.chatReply,
    { localConcurrency: 8, pollingIntervalSeconds: CHAT_REPLY_POLL_SECONDS },
    createChatReplyHandler({
      db: services.db.db,
      llm: services.llm,
      queueEmail: services.queueEmail,
      queuePush,
      portalUrl: services.portalUrl,
      guideUrl: config.guideUrl,
    }),
  );
  await createQueue(JOB_QUEUES.agentCostCheck);
  await boss.work(JOB_QUEUES.agentCostCheck, createAgentCostCheckHandler({ db: services.db.db }));
  await boss.schedule(JOB_QUEUES.agentCostCheck, AGENT_COST_CHECK_CRON, null, { tz: "UTC" });
  // Feature 007: "test the assistant" (research R12).
  await createQueue(JOB_QUEUES.assistantTest);
  await boss.work(
    JOB_QUEUES.assistantTest,
    { localConcurrency: 4, pollingIntervalSeconds: CHAT_REPLY_POLL_SECONDS },
    createAssistantTestHandler({
      db: services.db.db,
      llm: services.llm,
      guideUrl: config.guideUrl,
    }),
  );
  // Feature 006: push alerts (research R7).
  await createQueue(JOB_QUEUES.notificationPush);
  await boss.work(
    JOB_QUEUES.notificationPush,
    { localConcurrency: 4 },
    createNotificationPushHandler({
      db: services.db.db,
      push: services.push,
      portalUrl: services.portalUrl,
    }),
  );
  // Feature 008 (research R5): add-on request alerts, expiry, and stays that ended, every minute.
  await createQueue(JOB_QUEUES.serviceRequestTick);
  await boss.work(
    JOB_QUEUES.serviceRequestTick,
    createServiceRequestTickHandler({
      db: services.db.db,
      queueEmail: services.queueEmail,
      queuePush,
      portalUrl: services.portalUrl,
    }),
  );
  await boss.schedule(JOB_QUEUES.serviceRequestTick, SERVICE_REQUEST_TICK_CRON, null, {
    tz: "UTC",
  });
  // Spec 030 (research D7): bookings nobody answered in time become unconfirmed, every minute.
  await createQueue(JOB_QUEUES.bookingTick);
  await boss.work(JOB_QUEUES.bookingTick, createBookingTickHandler({ db: services.db.db }));
  // A hung run must not hold the singleton slot for pg-boss's 15-minute default (D-07): it
  // expires before the next minute, whose run is the retry (the tick is idempotent).
  await boss.schedule(JOB_QUEUES.bookingTick, BOOKING_TICK_CRON, null, {
    tz: "UTC",
    retryLimit: 0,
    expireInSeconds: 55,
  });
  // Spec 031 (research D3): every hour, queue one close per business whose past month ended.
  await createQueue(JOB_QUEUES.statementCloseTick);
  await createQueue(JOB_QUEUES.statementClose);
  await boss.work(
    JOB_QUEUES.statementCloseTick,
    createStatementCloseTickHandler({
      db: services.db.db,
      enqueue: async (job) => {
        await boss.send(JOB_QUEUES.statementClose, job, {
          singletonKey: `statement-close:${job.businessId}:${job.month}`,
          retryLimit: 3,
          // About 1, 2 and 4 minutes: time for a database blip to pass (review NIT 13).
          retryDelay: 60,
          retryBackoff: true,
          // One transaction per close; a hung one gives the slot back to its retry (D-07).
          expireInSeconds: 300,
        });
      },
    }),
  );
  await boss.work(
    JOB_QUEUES.statementClose,
    createStatementCloseHandler({
      db: services.db.db,
      queueEmail: services.queueEmail,
      portalUrl: services.portalUrl,
      instructions: config.money.instructions,
    }),
  );
  // The next hour's run is the tick's retry (the ticks are idempotent), so a failed run goes to
  // the dead-letter queue at once and a hung one gives its singleton slot back (D-07).
  await boss.schedule(JOB_QUEUES.statementCloseTick, STATEMENT_CLOSE_TICK_CRON, null, {
    tz: "UTC",
    retryLimit: 0,
    expireInSeconds: 900,
  });
  // Spec 031 (research D12): overdue statements and their two reminders, every hour.
  await createQueue(JOB_QUEUES.collectionsTick);
  await boss.work(
    JOB_QUEUES.collectionsTick,
    createCollectionsTickHandler({
      db: services.db.db,
      queueEmail: services.queueEmail,
      portalUrl: services.portalUrl,
      instructions: config.money.instructions,
    }),
  );
  await boss.schedule(JOB_QUEUES.collectionsTick, COLLECTIONS_TICK_CRON, null, {
    tz: "UTC",
    retryLimit: 0,
    expireInSeconds: 900,
  });
  // Spec 034b (research R6, R7): the plans' monthly charges, every hour, one job per charge.
  const billing = {
    db: services.db.db,
    payments: services.payments,
    decrypter: services.decrypter,
    queueEmail: services.queueEmail,
    portalUrl: services.portalUrl,
  };
  await createQueue(JOB_QUEUES.billingTick);
  await createQueue(JOB_QUEUES.billingCharge);
  await boss.work(
    JOB_QUEUES.billingTick,
    createBillingTickHandler({
      ...billing,
      enqueue: async (job) => {
        await boss.send(JOB_QUEUES.billingCharge, job, {
          singletonKey: job.chargeId,
          // The next hour's run queues it again: no retry here, and a hung one gives its slot back.
          retryLimit: 0,
          expireInSeconds: 300,
        });
      },
    }),
  );
  await boss.work(JOB_QUEUES.billingCharge, createBillingChargeHandler(billing));
  await boss.schedule(JOB_QUEUES.billingTick, BILLING_TICK_CRON, null, {
    tz: "UTC",
    retryLimit: 0,
    expireInSeconds: 900,
  });
  // A money job that failed its last retry is an operations alert (FR-010, review S4). The
  // queues above created the dead-letter queue first.
  await boss.work(JOB_QUEUES.moneyDeadLetter, createMoneyDeadLetterHandler());
  // Feature 011 (research R5): AI usage emails at 80% and 100% of the month, every 5 minutes.
  await createQueue(JOB_QUEUES.planUsageTick);
  await boss.work(
    JOB_QUEUES.planUsageTick,
    createPlanUsageTickHandler({
      db: services.db.db,
      queueEmail: services.queueEmail,
      portalUrl: services.portalUrl,
    }),
  );
  await boss.schedule(JOB_QUEUES.planUsageTick, PLAN_USAGE_TICK_CRON, null, { tz: "UTC" });
  // Spec 046 (FR-C23): support accesses past their time end, and owners get one email per access
  // with changes, every minute.
  await createQueue(JOB_QUEUES.supportSweep);
  await boss.work(
    JOB_QUEUES.supportSweep,
    createSupportSweepHandler({
      db: services.db.db,
      queueEmail: services.queueEmail,
      portalUrl: services.portalUrl,
    }),
  );
  await boss.schedule(JOB_QUEUES.supportSweep, SUPPORT_SWEEP_CRON, null, { tz: "UTC" });
  // Shared-block fan-out (research R14): one job per publish or delete.
  await createQueue(JOB_QUEUES.sharedBlockPublish);
  await boss.work(
    JOB_QUEUES.sharedBlockPublish,
    { localConcurrency: 2 },
    createSharedBlockPublishHandler({ db: services.db.db }),
  );
  // Translation per section and language (research R7): saves schedule their own debounced job;
  // the sweep picks up texts nothing scheduled, such as drafts from the worker and restores.
  await createQueue(JOB_QUEUES.guideTranslate);
  await boss.work(
    JOB_QUEUES.guideTranslate,
    { localConcurrency: 4 },
    createGuideTranslateHandler({ db: services.db.db, llm: services.llm }),
  );
  await createQueue(GUIDE_TRANSLATE_SWEEP_QUEUE);
  await boss.work(GUIDE_TRANSLATE_SWEEP_QUEUE, async () => {
    for (const work of await findTranslationWork(services.db.db)) {
      await boss.send(JOB_QUEUES.guideTranslate, work, {
        singletonKey: `${work.sectionId}:${work.language}`,
        retryLimit: 3,
        retryBackoff: true,
      });
    }
  });
  await boss.schedule(GUIDE_TRANSLATE_SWEEP_QUEUE, GUIDE_TRANSLATE_SWEEP_CRON, null, { tz: "UTC" });
  const scheduleCalendars = createCalendarScheduler({
    db: services.db.db,
    send: (queue, data, options) => boss.send(queue, data, options),
  });
  await createQueue(CALENDAR_SCHEDULE_QUEUE);
  await boss.work(CALENDAR_SCHEDULE_QUEUE, async () => {
    await scheduleCalendars();
  });
  await boss.schedule(CALENDAR_SCHEDULE_QUEUE, CALENDAR_SCHEDULE_CRON, null, { tz: "UTC" });

  // CSV validation and import (US5, research R10).
  const csvDeps = {
    db: services.db.db,
    sandbox: services.sandbox,
    vault: services.vault,
    decrypter: services.decrypter,
    fingerprint: services.feedFingerprint,
    queueEmail: services.queueEmail,
    portalUrl: services.portalUrl,
  };
  await createQueue(JOB_QUEUES.csvValidate);
  await boss.work(JOB_QUEUES.csvValidate, createCsvValidateHandler(csvDeps));
  await createQueue(JOB_QUEUES.csvImport);
  await boss.work(JOB_QUEUES.csvImport, createCsvImportHandler(csvDeps));

  // Removed properties are deleted 30 days after removal (US6, FR-045).
  await createQueue(JOB_QUEUES.propertiesPurge);
  await boss.work(JOB_QUEUES.propertiesPurge, createPropertiesPurgeHandler({ db: services.db.db }));
  await boss.schedule(JOB_QUEUES.propertiesPurge, PURGE_PROPERTIES_CRON, null, { tz: "UTC" });

  // Retention of extraction input, guest names, uploads, and CSV rows (data model §6).
  await createQueue(JOB_QUEUES.retentionDaily);
  await boss.work(
    JOB_QUEUES.retentionDaily,
    createRetentionHandler({
      db: services.db.db,
      storage: services.storage,
      media: services.media,
    }),
  );
  await boss.schedule(JOB_QUEUES.retentionDaily, RETENTION_CRON, null, { tz: "UTC" });

  // Audit finding SCL-B-20: security_event partitions two to three months ahead.
  await createQueue(JOB_QUEUES.securityEventPartitions);
  await boss.work(
    JOB_QUEUES.securityEventPartitions,
    createSecurityEventPartitionsHandler({ db: services.db.db }),
  );
  await boss.schedule(JOB_QUEUES.securityEventPartitions, SECURITY_EVENT_PARTITIONS_CRON, null, {
    tz: "UTC",
  });
  console.warn("Guidesk worker started");

  const shutdown = async (signal: string): Promise<void> => {
    console.warn(`Received ${signal}, stopping worker`);
    await boss.stop({ graceful: true });
    await services.close();
    await shutdownObservability();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((error: unknown) => {
  console.error(describeError(error));
  process.exit(1);
});
