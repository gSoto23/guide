import { createRequire } from "node:module";
import { and, eq, gte, sql } from "drizzle-orm";
import { printHouseAddress } from "@guidesk/domain/cr-divisions";
import {
  chatUsageDaily,
  guide,
  guideVersion,
  loadAssistantSettings,
  property,
  replyLimit,
  restrictedValue,
  takeTopUpReply,
  topUpBalance,
  workspace,
  workspaceLimitInputs,
  type Database,
  type Transaction,
} from "@guidesk/db";
import {
  allPassed,
  checkAnswer,
  costaRicaDate,
  decideAfterAnswer,
  decideBeforeAnswer,
  emergencyNumberFor,
  emergencyReply,
  emergencyText,
  EXAMPLE_STAY_CHAT_LIMIT_TEXT,
  greetingReply,
  holdingReply,
  hostDisplayName,
  monthBounds,
  pointerReply,
  pointerSectionKind,
  renderKnowledge,
  resolveAssistantSettings,
  suggestionKeys,
  type AnswerKind,
  type CheckResult,
  type Classification,
  type EffectiveAssistantSettings,
  type GuideSnapshot,
  type HandoffChannel,
  type KnowledgeInput,
  type NeedsHostReason,
} from "@guidesk/domain";
import type { AgentCallResult, AgentLlmPort, AgentUsage, ChatTurn } from "@guidesk/integrations";
import { extrasFor } from "./extras-pointer.js";

/**
 * The assistant's decision pipeline, shared by the guest chat reply (feature 005) and "test the
 * assistant" (feature 007 research R12): budget check, classification without the guide or the
 * host's settings, the policy before the answer, the answer from the published guide with the
 * tone and the host's preferences, output checks per kind, and the policy after the answer: send,
 * or hand the guest off to the booking platform (spec 025). It writes nothing.
 */
export interface PipelineDeps {
  db: Database;
  llm: AgentLlmPort;
  /** The guide origin: links to it always pass the link check. */
  guideUrl: string;
  classifyTimeoutMs?: number;
  answerTimeoutMs?: number;
}

type ReplyLanguage = "es" | "en";

export interface PropertyContext {
  workspaceId: string;
  propertyId: string;
  propertyName: string;
  hostName: string;
  available: boolean;
  publishedVersionId: string | null;
  /** Daily budgets (feature 005 FR-028). */
  propertyLimit: number;
  workspaceLimit: number;
  /** The month's AI replies allowed by the plan or a custom limit (feature 011 FR-002). */
  monthlyLimit: number;
  /**
   * The workspace holds the stage's public example stay (spec 039): `monthlyLimit` is its hard
   * ceiling, top-ups never answer, and each reply is counted before its model call.
   */
  exampleWorkspace: boolean;
  country: string | null;
  timeZone: string | null;
  checkInTime: string | null;
  checkoutTime: string | null;
  maxGuests: number | null;
  address: string | null;
}

/** One message the run writes, in order. */
interface Outgoing {
  kind: "text" | "holding" | "emergency" | "pointer" | "greeting" | "pause";
  body: string;
  payload?: Record<string, unknown>;
}

export interface Outcome {
  decision: "answered" | "held" | "pointer" | "greeting";
  reason: NeedsHostReason | null;
  messages: Outgoing[];
  classification: Classification | null;
  sectionIds: string[];
  checks: CheckResult[];
  model: string | null;
  usage: AgentUsage;
  usedModel: boolean;
  answerKind: AnswerKind | null;
  /** Whether the answer call ran, so the host's preferences reached the model. */
  answerCalled: boolean;
}

const CLASSIFY_TIMEOUT_MS = 5_000;
const ANSWER_TIMEOUT_MS = 10_000;
/** Messages of context for classification (feature 005 research R3) and for the answer. */
const CLASSIFY_HISTORY = 6;
export const ANSWER_HISTORY = 20;

const require = createRequire(import.meta.url);
type GuestCatalog = { sections: Record<string, string> };
const SECTION_TITLES: Record<ReplyLanguage, GuestCatalog["sections"]> = {
  es: (require("@guidesk/i18n/messages/guest.es.json") as GuestCatalog).sections,
  en: (require("@guidesk/i18n/messages/guest.en.json") as GuestCatalog).sections,
};

const NO_USAGE: AgentUsage = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  costUsdMicros: 0,
};

function addUsage(a: AgentUsage, b: AgentUsage): AgentUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
    costUsdMicros: a.costUsdMicros + b.costUsdMicros,
  };
}

function hhmm(time: string | null): string | null {
  return time ? time.slice(0, 5) : null;
}

/** The property, its workspace's budgets, and its published guide; null when not in the workspace. */
export async function loadPropertyContext(
  db: Database,
  workspaceId: string,
  propertyId: string,
): Promise<PropertyContext | null> {
  const [row] = await db
    .select({
      propertyName: property.name,
      propertyStatus: property.status,
      country: property.country,
      timeZone: property.timeZone,
      checkInTime: property.checkInTime,
      checkoutTime: property.checkoutTime,
      maxGuests: property.maxGuests,
      addressLine1: property.addressLine1,
      addressUnit: property.addressUnit,
      city: property.city,
      region: property.region,
      postalCode: property.postalCode,
      districtCode: property.districtCode,
      hostName: workspace.name,
      workspaceStatus: workspace.status,
      propertyLimit: workspace.chatPropertyDailyLimit,
      workspaceLimit: workspace.chatDailyLimit,
      guideStatus: guide.status,
      publishedVersionId: guide.publishedVersionId,
    })
    .from(property)
    .innerJoin(workspace, eq(workspace.id, property.workspaceId))
    .leftJoin(guide, eq(guide.propertyId, property.id))
    .where(and(eq(property.id, propertyId), eq(property.workspaceId, workspaceId)))
    .limit(1);
  if (!row) return null;
  const inputs = await workspaceLimitInputs(db, workspaceId);
  const address = printHouseAddress(row)?.copyLine;
  return {
    workspaceId,
    propertyId,
    propertyName: row.propertyName,
    hostName: hostDisplayName(row.hostName) ?? "the host",
    available:
      row.propertyStatus === "active" &&
      row.workspaceStatus === "active" &&
      row.guideStatus === "published" &&
      row.publishedVersionId !== null,
    publishedVersionId: row.publishedVersionId,
    propertyLimit: row.propertyLimit,
    workspaceLimit: row.workspaceLimit,
    monthlyLimit: inputs ? replyLimit(inputs).limit : 0,
    exampleWorkspace: inputs?.publicExample ?? false,
    country: row.country,
    timeZone: row.timeZone,
    checkInTime: hhmm(row.checkInTime),
    checkoutTime: hhmm(row.checkoutTime),
    maxGuests: row.maxGuests,
    address: address || null,
  };
}

/** The workspace's resolved settings (feature 007 research R8, spec 025). */
export async function loadSettings(
  db: Database,
  context: Pick<PropertyContext, "workspaceId">,
): Promise<EffectiveAssistantSettings> {
  return resolveAssistantSettings(await loadAssistantSettings(db, context.workspaceId));
}

/** What the budget check reads before a model call. */
export interface UsageNow {
  property: number;
  workspace: number;
  month: number;
  /** AI replies left in the workspace's unexpired top-ups (feature 019). */
  topUpLeft: number;
}

/**
 * Today's model replies for the property and the whole workspace (feature 005 R8), the workspace's
 * replies this month (feature 011 R3), and its top-up balance (feature 019). Days and months are
 * Costa Rica's (spec 035 FR-037); rows counted before that keep their UTC day (V2a-3).
 */
export async function usageToday(
  db: Database | Transaction,
  workspaceId: string,
  propertyId: string,
  now: Date = new Date(),
): Promise<UsageNow> {
  const today = costaRicaDate(now);
  const [row] = await db
    .select({
      property: sql<number>`coalesce(sum(${chatUsageDaily.replies}) FILTER (WHERE ${chatUsageDaily.propertyId} = ${propertyId} AND ${chatUsageDaily.day} = ${today}::date), 0)::int`,
      workspace: sql<number>`coalesce(sum(${chatUsageDaily.replies}) FILTER (WHERE ${chatUsageDaily.day} = ${today}::date), 0)::int`,
      month: sql<number>`coalesce(sum(${chatUsageDaily.replies}), 0)::int`,
    })
    .from(chatUsageDaily)
    .where(
      and(
        eq(chatUsageDaily.workspaceId, workspaceId),
        gte(chatUsageDaily.day, monthBounds(now).firstDay),
      ),
    );
  return {
    property: row?.property ?? 0,
    workspace: row?.workspace ?? 0,
    month: row?.month ?? 0,
    topUpLeft: await topUpBalance(db, workspaceId),
  };
}

/**
 * The budget that stops a model call now, if any (feature 011 R4): the month's AI replies first,
 * unless a top-up still has replies (feature 019 FR-006), then the daily budgets of feature 005
 * (FR-028). In the public example's workspace no top-up answers (spec 039).
 */
function budgetStop(
  usage: Pick<UsageNow, "property" | "workspace" | "month"> & { topUpLeft?: number },
  context: Pick<
    PropertyContext,
    "propertyLimit" | "workspaceLimit" | "monthlyLimit" | "exampleWorkspace"
  >,
): "monthly" | "daily" | null {
  const topUpLeft = context.exampleWorkspace ? 0 : (usage.topUpLeft ?? 0);
  if (usage.month >= context.monthlyLimit && topUpLeft <= 0) return "monthly";
  if (usage.property >= context.propertyLimit || usage.workspace >= context.workspaceLimit) {
    return "daily";
  }
  return null;
}

/**
 * Spec 039 (the founder's hard ceiling, 2026-12-21): in the public example's workspace a reply is
 * counted before its model call, under a lock per workspace, so replies running at the same time
 * can't pass the month's ceiling together. Returns the budget that stops the call, if any; a call
 * that then fails keeps its count.
 */
async function reserveExampleReply(
  db: Database,
  context: PropertyContext,
  now: Date = new Date(),
): Promise<"monthly" | "daily" | null> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`example-replies:${context.workspaceId}`}::text, 0))`,
    );
    const stop = budgetStop(
      await usageToday(tx, context.workspaceId, context.propertyId, now),
      context,
    );
    if (stop) return stop;
    await tx
      .insert(chatUsageDaily)
      .values({
        workspaceId: context.workspaceId,
        propertyId: context.propertyId,
        day: costaRicaDate(now),
        replies: 1,
      })
      .onConflictDoUpdate({
        target: [chatUsageDaily.propertyId, chatUsageDaily.day],
        set: { replies: sql`${chatUsageDaily.replies} + 1` },
      });
    return null;
  });
}

/**
 * Adds one model reply to today's usage, on its Costa Rica day (spec 035 FR-037); `db` may be a
 * transaction. When the month's replies, this one included, are above the workspace's allowance,
 * the reply is paid from the oldest open top-up and counted in `top_up_replies` (feature 019
 * FR-006, research R4). With no top-up reply left it is counted in the month only (a reply already
 * in flight). In the public example's workspace the reply was counted before its model call, so
 * only its cost is added, and no top-up is ever spent (spec 039).
 */
export async function recordUsage(
  db: Database | Transaction,
  workspaceId: string,
  propertyId: string,
  usage: AgentUsage,
  now: Date = new Date(),
): Promise<void> {
  const today = costaRicaDate(now);
  const inputs = await workspaceLimitInputs(db, workspaceId);
  const counted = inputs?.publicExample ? 0 : 1;
  await db
    .insert(chatUsageDaily)
    .values({
      workspaceId,
      propertyId,
      day: today,
      replies: counted,
      costUsdMicros: usage.costUsdMicros,
    })
    .onConflictDoUpdate({
      target: [chatUsageDaily.propertyId, chatUsageDaily.day],
      set: {
        replies: sql`${chatUsageDaily.replies} + ${counted}`,
        costUsdMicros: sql`${chatUsageDaily.costUsdMicros} + ${usage.costUsdMicros}`,
      },
    });
  if (!inputs || inputs.publicExample) return;
  const [month] = await db
    .select({ replies: sql<number>`coalesce(sum(${chatUsageDaily.replies}), 0)::int` })
    .from(chatUsageDaily)
    .where(
      and(
        eq(chatUsageDaily.workspaceId, workspaceId),
        gte(chatUsageDaily.day, monthBounds(now).firstDay),
      ),
    );
  if (Number(month?.replies ?? 0) <= replyLimit(inputs).limit) return;
  if (!(await takeTopUpReply(db, workspaceId))) return;
  await db
    .update(chatUsageDaily)
    .set({ topUpReplies: sql`${chatUsageDaily.topUpReplies} + 1` })
    .where(and(eq(chatUsageDaily.propertyId, propertyId), eq(chatUsageDaily.day, today)));
}

async function knowledgeInput(
  db: Database,
  context: PropertyContext,
  language: ReplyLanguage,
  snapshot: GuideSnapshot,
): Promise<KnowledgeInput> {
  // Labels and public values only: the ciphertext column is never selected (SEC-06).
  const fields = await db
    .select({
      id: restrictedValue.id,
      label: restrictedValue.label,
      publicValue: restrictedValue.publicValue,
    })
    .from(restrictedValue)
    .where(
      and(
        eq(restrictedValue.workspaceId, context.workspaceId),
        eq(restrictedValue.propertyId, context.propertyId),
      ),
    );
  const titles = SECTION_TITLES[language];
  return {
    snapshot,
    language,
    propertyName: context.propertyName,
    facts: {
      checkInTime: context.checkInTime,
      checkoutTime: context.checkoutTime,
      maxGuests: context.maxGuests,
      address: context.address,
    },
    lockedLabels: new Map(
      fields.filter((field) => field.publicValue === null).map((field) => [field.id, field.label]),
    ),
    publicValues: new Map(
      fields
        .filter((field) => field.publicValue !== null)
        .map((field) => [field.id, field.publicValue!]),
    ),
    sectionTitle: (kind, customTitle) => customTitle ?? titles[kind] ?? titles.custom ?? kind,
    emergencyNumber: emergencyNumberFor(context.country),
  };
}

/** The settings columns of a trace (feature 007 FR-020). */
export function traceSettings(outcome: Outcome, effective: EffectiveAssistantSettings) {
  return {
    answerKind: outcome.answerKind,
    tone: effective.tone,
    workspaceInstructionVersionId: outcome.answerCalled
      ? (effective.instruction?.versionId ?? null)
      : null,
  };
}

export interface DecideInput {
  context: PropertyContext;
  language: ReplyLanguage;
  settings: EffectiveAssistantSettings;
  history: ChatTurn[];
  message: string;
  /** The previous assistant reply was a clarifying question (never two in a row, FR-004). */
  previousWasClarify: boolean;
  /** Spec 026 (R3): where the conversation's stay was booked; none without a stay. */
  channel?: HandoffChannel | null;
  /** Spec 032b R6 (Q10): a host's test question, capped on its own and outside the budgets. */
  test?: boolean;
}

/** Runs the model calls and the policy; writes nothing (feature 005 R5, feature 007 R2). */
export async function decideReply(deps: PipelineDeps, input: DecideInput): Promise<Outcome> {
  const { db, llm } = deps;
  const { context, language, settings: effective, message } = input;
  const tone = effective.tone;
  // The hand-off names the channel; the guide draws its button from the same payload (R3).
  const channel = input.channel ?? null;
  const holding = (reason: NeedsHostReason): Outgoing => ({
    kind: "holding",
    body: holdingReply(language, reason, tone, channel),
    payload: { handoff: { channel } },
  });

  const held = (reason: NeedsHostReason, extra: Partial<Outcome> = {}): Outcome => ({
    decision: "held",
    reason,
    messages: [holding(reason)],
    classification: null,
    sectionIds: [],
    checks: [],
    model: null,
    usage: NO_USAGE,
    usedModel: false,
    answerKind: null,
    answerCalled: false,
    ...extra,
  });

  const stop = input.test
    ? null
    : context.exampleWorkspace
      ? await reserveExampleReply(db, context)
      : budgetStop(await usageToday(db, context.workspaceId, context.propertyId), context);
  if (stop === "monthly" && context.exampleWorkspace) {
    // Spec 039: the example's month ceiling answers with its fixed text, without a model call.
    return {
      ...held("monthly_limit"),
      messages: [{ kind: "pause", body: EXAMPLE_STAY_CHAT_LIMIT_TEXT.month[language] }],
    };
  }
  if (stop) {
    // Over a budget: a holding reply without any model call (feature 005 FR-028, feature 011).
    return held(stop === "monthly" ? "monthly_limit" : "limit");
  }

  let classified: AgentCallResult<Classification>;
  try {
    // Classification never sees the guide, the tone, or the host's preferences (FR-013).
    classified = await llm.classifyGuestMessage(
      { history: input.history.slice(-CLASSIFY_HISTORY), message },
      { signal: AbortSignal.timeout(deps.classifyTimeoutMs ?? CLASSIFY_TIMEOUT_MS) },
    );
  } catch {
    return held("unavailable");
  }
  let spent = classified.usage;
  const modelOf = { model: classified.model, usedModel: true };
  if (classified.outcome !== "ok" || !classified.result) {
    // A refusal or invalid output counts as "not confident" (edge cases).
    return held("not_confident", { ...modelOf, usage: spent });
  }
  const classification = classified.result;
  const base = { classification, ...modelOf };

  const before = decideBeforeAnswer(classification, false);
  const [version] = await db
    .select({ snapshot: guideVersion.snapshot })
    .from(guideVersion)
    .where(
      and(
        eq(guideVersion.id, context.publishedVersionId!),
        eq(guideVersion.workspaceId, context.workspaceId),
      ),
    )
    .limit(1);
  if (!version) return held("unavailable", { ...base, usage: spent });
  const snapshot = version.snapshot as GuideSnapshot;
  const knowledgeIn = await knowledgeInput(db, context, language, snapshot);
  // Feature 008 (research R8): the host's extras and the Extras page.
  const extras = await extrasFor(db, context, language, deps.guideUrl);
  knowledgeIn.extras = extras?.extras ?? null;
  knowledgeIn.extrasUrl = extras?.extrasUrl ?? null;

  if (before.kind === "hold") {
    const messages: Outgoing[] = [];
    if (before.emergency) {
      // The emergency card comes before any other text (FR-018), quoting only the guide.
      messages.push({
        kind: "emergency",
        body: emergencyReply(language, knowledgeIn.emergencyNumber, tone),
        payload: {
          emergency: { number: knowledgeIn.emergencyNumber, text: emergencyText(knowledgeIn) },
        },
      });
    }
    messages.push(holding(before.reason));
    return { ...held(before.reason, { ...base, usage: spent }), messages };
  }

  if (before.kind === "pointer") {
    const kind = pointerSectionKind(classification.topic);
    const section = snapshot.sections.find((candidate) => candidate.kind === kind);
    const title = section ? knowledgeIn.sectionTitle(section.kind, null) : null;
    return {
      ...held("not_confident", { ...base, usage: spent }),
      decision: "pointer",
      reason: null,
      messages: [
        {
          kind: "pointer",
          body: pointerReply(language, title),
          payload: section ? { sections: [{ id: section.id, title }] } : {},
        },
      ],
      sectionIds: section ? [section.id] : [],
    };
  }

  if (before.kind === "greeting") {
    return {
      ...held("not_confident", { ...base, usage: spent }),
      decision: "greeting",
      reason: null,
      messages: [
        {
          kind: "greeting",
          body: greetingReply(language, context.propertyName, tone),
          payload: { suggestions: suggestionKeys(snapshot) },
        },
      ],
    };
  }

  const knowledge = renderKnowledge(knowledgeIn);
  let answered;
  try {
    answered = await llm.answerGuest(
      {
        propertyName: context.propertyName,
        hostName: context.hostName,
        knowledge: knowledge.text,
        history: input.history.slice(-ANSWER_HISTORY),
        message,
        language: classification.language,
        tone,
        preferences: effective.instruction?.text ?? null,
      },
      { signal: AbortSignal.timeout(deps.answerTimeoutMs ?? ANSWER_TIMEOUT_MS) },
    );
  } catch {
    return held("unavailable", { ...base, usage: spent, answerCalled: true });
  }
  spent = addUsage(spent, answered.usage);
  const withAnswer = { ...base, usage: spent, model: answered.model, answerCalled: true };
  if (answered.outcome !== "ok" || !answered.result) {
    return held("not_confident", withAnswer);
  }
  const answer = answered.result;
  const known = new Set(knowledge.sections.map((section) => section.id));
  const sectionIds = answer.sectionIds.filter((id) => known.has(id));
  const checks = checkAnswer(
    { text: answer.answer, sectionIds: answer.sectionIds, kind: answer.kind },
    { knowledgeText: knowledge.text, sectionIds: known, guideOrigin: deps.guideUrl },
  );
  const after = decideAfterAnswer(answer, allPassed(checks), input.previousWasClarify);
  const kindOf = { answerKind: answer.kind };
  if (after.kind === "send") {
    const sections = knowledge.sections
      .filter((section) => sectionIds.includes(section.id))
      .map((section) => ({ id: section.id, title: section.title }));
    return {
      ...withAnswer,
      ...kindOf,
      decision: "answered",
      reason: null,
      messages: [{ kind: "text", body: answer.answer, payload: { sections } }],
      sectionIds,
      checks,
    };
  }
  return { ...held(after.reason, withAnswer), ...kindOf, sectionIds, checks };
}
