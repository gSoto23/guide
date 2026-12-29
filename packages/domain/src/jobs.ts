/**
 * Worker queues shared by the API (which sends jobs) and the worker (which runs them)
 * (feature 002 research R13). Payloads carry IDs only, never restricted values.
 */
export const JOB_QUEUES = {
  extractionRun: "extraction.run",
  csvValidate: "csv.validate",
  csvImport: "csv.import",
  calendarRefresh: "calendar.refresh",
  retentionDaily: "retention.daily",
  propertiesPurge: "properties.purge",
  // Feature 003 (research R15).
  guideDraft: "guide.draft",
  guideTranslate: "guide.translate",
  interviewAnswer: "interview.answer",
  guideDocument: "guide.document",
  mediaProcess: "media.process",
  sharedBlockPublish: "shared-block.publish",
  // Feature 005 (research R2, R12).
  chatReply: "chat.reply",
  agentCostCheck: "agent.cost-check",
  // Feature 007 (research R7, R12).
  assistantTest: "assistant.test",
  // Feature 006 (research R7).
  notificationPush: "notification.push",
  // Feature 008 (research R5): alerts for new requests and expiry, every minute.
  serviceRequestTick: "service-request.tick",
  // Feature 011 (research R5): 80% and 100% AI usage emails, every 5 minutes.
  planUsageTick: "plan-usage.tick",
  // Audit finding SCL-B-20: monthly, keeps `security_event` partitioned two to three months ahead.
  securityEventPartitions: "security-event.partitions",
  // Spec 027 (research R11): staff photos of businesses and souvenirs.
  networkImageProcess: "network-image.process",
  // Spec 029 (research R8): invoice photos of purchases.
  invoicePhotoProcess: "invoice-photo.process",
  // Spec 030 (research D7): unanswered bookings become «Sin confirmar», every minute.
  bookingTick: "booking.tick",
  // Spec 031 (research D3, D12): month close per business, and collections every hour.
  statementCloseTick: "statement-close.tick",
  statementClose: "statement.close",
  collectionsTick: "collections.tick",
  // Spec 034b (research R6, R7): the plans' monthly charges, every hour, and one charge at a time.
  billingTick: "billing.tick",
  billingCharge: "billing.charge",
  // Spec 046 (FR-C23): support accesses past their time end, and owners get the changes email.
  supportSweep: "support.sweep",
  // Spec 031 (standards D-07): where the money jobs land after their last retry. Nobody works it;
  // its jobs are the record of what failed, kept for pg-boss's retention.
  moneyDeadLetter: "money.dead-letter",
} as const;

export interface CalendarRefreshJob {
  feedId: string;
  workspaceId: string;
}

/** "Refresh now" runs ahead of scheduled refreshes (SC-006). */
export const REFRESH_NOW_PRIORITY = 10;

/**
 * pg-boss queue policies. `stately` keeps at most one queued and one active job per singleton
 * key, so one feed never refreshes twice at the same time (research R8). The API
 * and the worker both create queues with these policies, whichever starts first.
 */
const QUEUE_POLICIES: Partial<Record<string, "standard" | "stately" | "singleton" | "short">> = {
  [JOB_QUEUES.calendarRefresh]: "stately",
  // One queued and one active translation per section and language (feature 003 research R7).
  [JOB_QUEUES.guideTranslate]: "stately",
  [JOB_QUEUES.guideDraft]: "stately",
  // One queued and one active reply per conversation (feature 005 research R2).
  [JOB_QUEUES.chatReply]: "stately",
  [JOB_QUEUES.serviceRequestTick]: "singleton",
  [JOB_QUEUES.planUsageTick]: "singleton",
  [JOB_QUEUES.securityEventPartitions]: "singleton",
  [JOB_QUEUES.bookingTick]: "singleton",
  // Spec 031 (research D3): one queued and one active close per business and month.
  [JOB_QUEUES.statementCloseTick]: "singleton",
  [JOB_QUEUES.statementClose]: "stately",
  [JOB_QUEUES.collectionsTick]: "singleton",
  // Spec 034b: one queued and one active attempt per charge.
  [JOB_QUEUES.billingTick]: "singleton",
  [JOB_QUEUES.billingCharge]: "stately",
};

/** Dead-letter queues per queue (standards D-07, audit SCL-B-17). */
const QUEUE_DEAD_LETTERS: Partial<Record<string, string>> = {
  [JOB_QUEUES.statementCloseTick]: JOB_QUEUES.moneyDeadLetter,
  [JOB_QUEUES.statementClose]: JOB_QUEUES.moneyDeadLetter,
  [JOB_QUEUES.collectionsTick]: JOB_QUEUES.moneyDeadLetter,
  [JOB_QUEUES.billingTick]: JOB_QUEUES.moneyDeadLetter,
  [JOB_QUEUES.billingCharge]: JOB_QUEUES.moneyDeadLetter,
};

/**
 * The options a queue is created with: its policy and its dead-letter queue, which must exist
 * first. pg-boss keeps the options of a queue that already exists, so a change to an existing
 * queue needs `updateQueue`.
 */
export function queueOptions(name: string): {
  policy?: "standard" | "stately" | "singleton" | "short";
  deadLetter?: string;
} {
  const policy = QUEUE_POLICIES[name];
  const deadLetter = QUEUE_DEAD_LETTERS[name];
  return { ...(policy ? { policy } : {}), ...(deadLetter ? { deadLetter } : {}) };
}

export interface ExtractionRunJob {
  extractionId: string;
  workspaceId: string;
}

/** Feature 003 job payloads (research R15). IDs only, never content or restricted values. */
export interface GuideDraftJob {
  guideId: string;
  workspaceId: string;
  /** Redraft one section from the listing content (FR-007); the whole draft when absent. */
  sectionId?: string;
  /** The API already took this request from the daily AI limit (redraft). */
  limitTaken?: boolean;
}

export interface GuideTranslateJob {
  workspaceId: string;
  /** A property section, or a shared block. */
  sectionId?: string;
  sharedBlockId?: string;
  language: "es" | "en";
}

/** Translation waits this long after the last save, so autosave does not translate every keystroke. */
export const TRANSLATE_DEBOUNCE_SECONDS = 20;

export interface InterviewAnswerJob {
  workspaceId: string;
  turnId: string;
}

export interface GuideDocumentJob {
  workspaceId: string;
  documentId: string;
}

export interface MediaProcessJob {
  workspaceId: string;
  mediaId: string;
}

/** Spec 027: one staff upload to check and clean. */
export interface NetworkImageProcessJob {
  imageId: string;
}

/** Spec 029: one invoice photo to check and clean. */
export interface InvoicePhotoProcessJob {
  photoId: string;
}

export interface SharedBlockPublishJob {
  workspaceId: string;
  sharedBlockId: string;
  /** `published` after a publish, `deleted` after a delete. */
  change: "published" | "deleted";
}

/** Feature 005: one reply run per conversation (research R2). IDs only, never message text. */
export interface ChatReplyJob {
  workspaceId: string;
  conversationId: string;
  /** The guest message to answer; the job answers the latest unanswered one. */
  messageId: string;
}

/** The worker polls the reply queue this often (research R2). */
export const CHAT_REPLY_POLL_SECONDS = 0.5;

/** Feature 007 research R12: run one "test the assistant" question. */
export interface AssistantTestJob {
  testId: string;
  workspaceId: string;
}

/**
 * Feature 006 research R7: one push to a member's devices. IDs and codes only; the job renders the
 * text in the member's language (SEC-20).
 */
export interface NotificationPushJob {
  userId: string;
  /** Feature 008 adds `service_request`: a new add-on request (`requestId`). */
  kind: "needs_host" | "test" | "service_request";
  requestId?: string;
  workspaceId?: string;
  propertyId?: string;
  conversationId?: string;
  reason?: string;
  count?: number;
}

/** Spec 034b: one plan charge to send or to ask about; `cause` when staff asked for the try. */
export interface BillingChargeJob {
  chargeId: string;
  cause?: "staff";
}
