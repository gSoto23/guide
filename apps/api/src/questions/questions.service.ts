import { Injectable, Logger } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";
import type {
  HostQuestion,
  HostQuestionDetail,
  HostQuestionGroupPage,
  HostQuestionPage,
  QuestionGroupAnswerBody,
  QuestionGroupAnswerResult,
  QuestionListQuery,
  QuestionSaveBody,
  QuestionSaveResult,
} from "@guidesk/contracts";
import { documentFromPlainText, documentPlainText } from "@guidesk/contracts";
import { guideItem, guideSection, questionResolution } from "@guidesk/db";
import {
  UNANSWERED_TRACE_REASONS,
  can,
  containsRestrictedValue,
  questionReason,
  textHash,
  type Role,
} from "@guidesk/domain";
import { decodeCursor, encodeCursor } from "../common/cursor.js";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import type { Caller, GuideContext } from "../guides/guide-view.service.js";
import { GuideViewService } from "../guides/guide-view.service.js";
import { GuidesService } from "../guides/guides.service.js";
import { PublishService } from "../guides/publish.service.js";

const PAGE = 50;
/** Pending questions older than this leave the list (spec 032a FR-021). */
const WINDOW_DAYS = 90;
const TRACE_REASONS = Object.keys(UNANSWERED_TRACE_REASONS);
/** A question's characters on Inicio, where a row shows two lines (spec 038). */
const REPEATED_TEXT = 200;

/**
 * The question key in SQL (spec 035 R11, data-model.md), the same as `questionKey` in
 * @guidesk/domain: both letter cases are folded, as `lower` keeps accented capitals under the C
 * locale; `null` when no letter or digit is left.
 */
const QUESTION_KEY = sql`nullif(btrim(regexp_replace(translate(lower(m.body),
  'áàâäéèêëíìîïóòôöúùûüñçÁÀÂÄÉÈÊËÍÌÎÏÓÒÔÖÚÙÛÜÑÇ',
  'aaaaeeeeiiiioooouuuuncaaaaeeeeiiiioooouuuunc'), '[^[:alnum:]]+', ' ', 'g')), '')`;

type Section = GuideContext["sections"][number];
type Answer = Pick<QuestionSaveBody, "text" | "publish" | "confirmCodes">;

type QuestionRow = {
  trace_id: string;
  property_id: string;
  property_name: string;
  created_at: Date | string;
  reason: string | null;
  body: string | null;
  outcome: "saved" | "discarded" | null;
  resolved_at: Date | string | null;
  resolved_by: string | null;
};

type GroupRow = {
  key: string | null;
  text: string | null;
  reason: string | null;
  count: number;
  houses: { id: string; name: string }[];
  latest_at: Date | string;
  latest_id: string;
  trace_ids: string[];
};

type RepeatedRow = {
  pending: number;
  distinct_questions: number;
  top: {
    trace_id: string;
    text: string;
    count: number;
    houses: number;
    property_name: string;
  }[];
};

/**
 * Preguntas (spec 032a US4; contracts/host-api.md): the guests' questions the assistant could not
 * answer, read in the request's transaction so row-level security keeps them to the workspace.
 * A question is resolved once, by the host's save or discard (Q3); a save adds the answer to the
 * house guide through the guide's own services, in the same transaction (research R2).
 */
@Injectable()
export class QuestionsService {
  private readonly logger = new Logger(QuestionsService.name);

  constructor(
    private readonly requestDb: RequestDb,
    private readonly views: GuideViewService,
    private readonly guides: GuidesService,
    private readonly publishing: PublishService,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  async list(workspaceId: string, query: QuestionListQuery): Promise<HostQuestionPage> {
    const after = query.cursor ? decodeCursor(query.cursor) : null;
    const property = query.propertyId ? sql`AND c.property_id = ${query.propertyId}` : sql``;
    const status =
      query.status === "pending"
        ? sql`AND r.trace_id IS NULL AND t.created_at >= now() - make_interval(days => ${WINDOW_DAYS})`
        : sql`AND r.trace_id IS NOT NULL`;
    const { rows } = await this.tx.execute<QuestionRow>(sql`
      ${this.select()}
       WHERE ${this.unanswered(workspaceId)} ${property} ${status}
         ${after ? sql`AND (t.created_at, t.id) < (${after.at}::timestamptz, ${after.id}::uuid)` : sql``}
       ORDER BY t.created_at DESC, t.id DESC
       LIMIT ${PAGE + 1}`);
    const pending = await this.pendingCount(workspaceId, query.propertyId);
    const items = rows.slice(0, PAGE).map(toQuestion);
    const last = items.at(-1);
    return {
      items,
      counts: { pending },
      next: rows.length > PAGE && last ? encodeCursor(last.at, last.traceId) : null,
    };
  }

  /**
   * Pending questions in groups of the same key (spec 035 R11): 50 groups a page, the group with
   * the newest question first. The latest time is kept to the millisecond, as the cursor carries
   * it, so paging never skips a group.
   */
  async groups(workspaceId: string, query: QuestionListQuery): Promise<HostQuestionGroupPage> {
    const after = query.cursor ? decodeCursor(query.cursor) : null;
    const { rows } = await this.tx.execute<GroupRow>(sql`
      WITH pending AS (
        SELECT t.id, t.created_at, t.reason, c.property_id, pr.name AS property_name, m.body,
               ${QUESTION_KEY} AS key
          FROM agent_trace t
          JOIN conversation c ON c.id = t.conversation_id
          JOIN property pr ON pr.id = c.property_id
          LEFT JOIN chat_message m ON m.id = t.guest_message_id
          LEFT JOIN question_resolution r ON r.trace_id = t.id
         WHERE ${this.pending(workspaceId, query.propertyId)}
      ), grouped AS (
        SELECT min(key) AS key,
               (array_agg(body ORDER BY created_at DESC, id DESC))[1] AS text,
               (array_agg(reason ORDER BY created_at DESC, id DESC))[1] AS reason,
               count(*)::int AS count,
               jsonb_agg(DISTINCT jsonb_build_object('id', property_id, 'name', property_name))
                 AS houses,
               date_trunc('milliseconds', max(created_at)) AS latest_at,
               (array_agg(id ORDER BY created_at DESC, id DESC))[1] AS latest_id,
               array_agg(id::text ORDER BY created_at DESC, id DESC) AS trace_ids
          FROM pending
         GROUP BY coalesce(key, id::text)
      )
      SELECT * FROM grouped
       ${after ? sql`WHERE (latest_at, latest_id) < (${after.at}::timestamptz, ${after.id}::uuid)` : sql``}
       ORDER BY latest_at DESC, latest_id DESC
       LIMIT ${PAGE + 1}`);
    const pending = await this.pendingCount(workspaceId, query.propertyId);
    const groups = rows.slice(0, PAGE).map((row) => ({
      key: row.key,
      text: row.text,
      reason: questionReason(row.reason) ?? "no_info",
      count: row.count,
      houses: [...row.houses].sort((a, b) => a.name.localeCompare(b.name, "es")),
      latestAt: new Date(row.latest_at).toISOString(),
      traceIds: row.trace_ids,
    }));
    const last = rows.length > PAGE ? rows[PAGE - 1] : undefined;
    return {
      groups,
      counts: { pending },
      next: last ? encodeCursor(new Date(last.latest_at).toISOString(), last.latest_id) : null,
    };
  }

  /** «Sin respuesta» on Inicio and the Pendientes count (FR-006, FR-021). */
  async pendingCount(workspaceId: string, propertyId?: string): Promise<number> {
    const { rows } = await this.tx.execute<{ pending: number }>(sql`
      SELECT count(*)::int AS pending
        FROM agent_trace t
        JOIN conversation c ON c.id = t.conversation_id
        JOIN property pr ON pr.id = c.property_id
        LEFT JOIN question_resolution r ON r.trace_id = t.id
       WHERE ${this.pending(workspaceId, propertyId)}`);
    return rows[0]?.pending ?? 0;
  }

  /**
   * Inicio's read (spec 038 FR-012, FR-013): how many questions wait, how many different ones, and
   * the most repeated with a text, in one query. Groups follow the same key as {@link groups}.
   */
  async mostRepeated(
    workspaceId: string,
    limit: number,
  ): Promise<{
    pending: number;
    distinct: number;
    top: {
      traceId: string;
      text: string;
      count: number;
      houses: number;
      propertyName: string | null;
    }[];
  }> {
    const { rows } = await this.tx.execute<RepeatedRow>(sql`
      WITH pending AS (
        SELECT t.id, t.created_at, c.property_id, pr.name AS property_name, m.body,
               ${QUESTION_KEY} AS key
          FROM agent_trace t
          JOIN conversation c ON c.id = t.conversation_id
          JOIN property pr ON pr.id = c.property_id
          LEFT JOIN chat_message m ON m.id = t.guest_message_id
          LEFT JOIN question_resolution r ON r.trace_id = t.id
         WHERE ${this.pending(workspaceId)}
      ), grouped AS (
        SELECT min(key) AS key,
               (array_agg(left(body, ${REPEATED_TEXT}) ORDER BY created_at DESC, id DESC))[1] AS text,
               (array_agg(id::text ORDER BY created_at DESC, id DESC))[1] AS trace_id,
               count(*)::int AS count,
               count(DISTINCT property_id)::int AS houses,
               min(property_name) AS property_name,
               max(created_at) AS latest_at
          FROM pending
         GROUP BY coalesce(key, id::text)
      ), top AS (
        SELECT * FROM grouped WHERE key IS NOT NULL
         ORDER BY count DESC, latest_at DESC, trace_id LIMIT ${limit}
      )
      SELECT (SELECT count(*)::int FROM pending) AS pending,
             (SELECT count(*)::int FROM grouped) AS distinct_questions,
             coalesce((SELECT jsonb_agg(to_jsonb(top) ORDER BY count DESC, latest_at DESC, trace_id)
                         FROM top), '[]'::jsonb) AS top`);
    const row = rows[0];
    return {
      pending: row?.pending ?? 0,
      distinct: row?.distinct_questions ?? 0,
      top: (row?.top ?? []).map((group) => ({
        traceId: group.trace_id,
        text: group.text,
        count: group.count,
        houses: group.houses,
        propertyName: group.houses === 1 ? group.property_name : null,
      })),
    };
  }

  async detail(workspaceId: string, role: Role, traceId: string): Promise<HostQuestionDetail> {
    const question = await this.question(workspaceId, traceId);
    const ctx = await this.views.load(workspaceId, question.propertyId);
    return {
      question,
      blocks: [...ctx.sections]
        .sort((a, b) => a.position - b.position)
        .map((section) => ({ id: section.id, kind: section.kind, title: section.title ?? null })),
      hasUnpublishedChanges: ctx.guide.hasUnpublishedChanges,
      canSave: can(role, "properties.manage"),
    };
  }

  async save(
    caller: Caller,
    workspaceId: string,
    traceId: string,
    body: QuestionSaveBody,
  ): Promise<QuestionSaveResult> {
    await this.lock([traceId]);
    const question = await this.question(workspaceId, traceId);
    if (question.resolution) throw new ApiProblem(409, "already_resolved");
    assertNoCode(body);
    const ctx = await this.views.load(workspaceId, question.propertyId);
    const section = await this.sectionIn(ctx, body.sectionId);
    const itemId = await this.answer(caller, workspaceId, ctx, section, [traceId], body);
    return { outcome: "saved", published: body.publish, itemId };
  }

  /**
   * One answer for a group (spec 035 R11): each house's questions take the save path of one
   * question, in the request's transaction, into the block of the kind (or the one house's chosen
   * block). A house without that block is skipped, and its questions stay pending.
   */
  async answerGroup(
    caller: Caller,
    workspaceId: string,
    body: QuestionGroupAnswerBody,
  ): Promise<QuestionGroupAnswerResult> {
    const questions = await this.unresolved(workspaceId, body.traceIds);
    assertNoCode(body);
    const houses = new Map<string, string[]>();
    for (const question of questions) {
      const traceIds = houses.get(question.propertyId) ?? [];
      traceIds.push(question.traceId);
      houses.set(question.propertyId, traceIds);
    }
    if (body.sectionId && houses.size > 1) {
      throw new ApiProblem(422, "validation_failed", "A house's own block takes one house.");
    }
    const result: QuestionGroupAnswerResult = { saved: [], skipped: [] };
    for (const [propertyId, traceIds] of houses) {
      const ctx = await this.views.load(workspaceId, propertyId);
      const section = body.sectionId
        ? await this.sectionIn(ctx, body.sectionId)
        : ctx.sections.find((candidate) => candidate.kind === body.sectionKind);
      if (!section) {
        result.skipped.push({ propertyId, reason: "no_block" });
        continue;
      }
      const itemId = await this.answer(caller, workspaceId, ctx, section, traceIds, body);
      result.saved.push({ propertyId, itemId, published: body.publish });
    }
    return result;
  }

  /** «Descartar» on the ticked questions (spec 035 R11): all of them, or none. */
  async discardMany(
    caller: Caller,
    workspaceId: string,
    traceIds: readonly string[],
  ): Promise<{ discarded: number }> {
    const questions = await this.unresolved(workspaceId, traceIds);
    await this.tx.insert(questionResolution).values(
      questions.map((question) => ({
        traceId: question.traceId,
        workspaceId,
        outcome: "discarded" as const,
        resolvedBy: caller.userId,
      })),
    );
    this.logger.log({ msg: "questions discarded", count: questions.length });
    return { discarded: questions.length };
  }

  async discard(
    caller: Caller,
    workspaceId: string,
    traceId: string,
  ): Promise<{ outcome: "discarded" }> {
    await this.lock([traceId]);
    const question = await this.question(workspaceId, traceId);
    if (question.resolution) throw new ApiProblem(409, "already_resolved");
    await this.tx.insert(questionResolution).values({
      traceId,
      workspaceId,
      outcome: "discarded",
      resolvedBy: caller.userId,
    });
    this.logger.log({ msg: "question discarded", traceId });
    return { outcome: "discarded" };
  }

  /**
   * Adds the answer at the end of a house's block, publishes the guide when asked, and resolves
   * the house's questions with it (FR-024; spec 035 R11).
   */
  private async answer(
    caller: Caller,
    workspaceId: string,
    ctx: GuideContext,
    section: Section,
    traceIds: readonly string[],
    body: Answer,
  ): Promise<string> {
    const propertyId = ctx.property.id;
    const doc = documentFromPlainText(body.text);
    const written = await this.guides.createItem(caller, workspaceId, propertyId, section.id, {
      revision: section.revision,
      kind: "text",
      language: ctx.property.guideLanguages[0]!,
      doc,
    });
    const itemId = written.item!.id;
    if (body.confirmCodes) {
      // The host confirmed the code: the publish check and the builder don't warn about it again.
      await this.tx
        .update(guideItem)
        .set({ codeWarningAck: textHash(documentPlainText(doc)) })
        .where(and(eq(guideItem.id, itemId), eq(guideItem.workspaceId, workspaceId)));
    }
    if (body.publish) {
      const check = await this.publishing.check(workspaceId, propertyId);
      await this.publishing.publish(caller, workspaceId, propertyId, {
        expectedRevisionHash: check.revisionHash,
      });
    }
    await this.tx.insert(questionResolution).values(
      traceIds.map((traceId) => ({
        traceId,
        workspaceId,
        outcome: "saved" as const,
        sectionId: section.id,
        itemId,
        published: body.publish,
        resolvedBy: caller.userId,
      })),
    );
    this.logger.log({ msg: "question saved", traceIds, itemId, published: body.publish });
    return itemId;
  }

  /** The house's own block; another house's is a 404, one that is gone (or never was) a 410. */
  private async sectionIn(ctx: GuideContext, sectionId: string): Promise<Section> {
    const section = ctx.sections.find((candidate) => candidate.id === sectionId);
    if (section) return section;
    const [elsewhere] = await this.tx
      .select({ id: guideSection.id })
      .from(guideSection)
      .where(eq(guideSection.id, sectionId))
      .limit(1);
    throw elsewhere ? new ApiProblem(404, "not_found") : new ApiProblem(410, "section_gone");
  }

  /**
   * Two writes of one question wait for each other; the second sees it resolved. The locks are
   * taken in order, so two writes of many questions never wait on each other in a circle.
   */
  private async lock(traceIds: readonly string[]): Promise<void> {
    const ids = [...new Set(traceIds.map((id) => id.toLowerCase()))].sort();
    await this.tx.execute(sql`
      SELECT pg_advisory_xact_lock(hashtextextended(id, 32))
        FROM unnest(${`{${ids.join(",")}}`}::text[]) AS id`);
  }

  /**
   * The questions a write on many takes (spec 035 R11), locked: one that is not a question of the
   * workspace makes the whole call a 404, one resolved meanwhile a 409.
   */
  private async unresolved(
    workspaceId: string,
    traceIds: readonly string[],
  ): Promise<HostQuestion[]> {
    const ids = [...new Set(traceIds.map((id) => id.toLowerCase()))];
    await this.lock(ids);
    const { rows } = await this.tx.execute<QuestionRow>(sql`
      ${this.select()}
       WHERE ${this.unanswered(workspaceId)} AND t.id = ANY(${`{${ids.join(",")}}`}::uuid[])
       ORDER BY t.created_at DESC, t.id DESC`);
    if (rows.length !== ids.length) throw new ApiProblem(404, "not_found");
    const questions = rows.map(toQuestion);
    if (questions.some((question) => question.resolution)) {
      throw new ApiProblem(409, "already_resolved");
    }
    return questions;
  }

  private async question(workspaceId: string, traceId: string): Promise<HostQuestion> {
    const { rows } = await this.tx.execute<QuestionRow>(sql`
      ${this.select()}
       WHERE ${this.unanswered(workspaceId)} AND t.id = ${traceId}
       LIMIT 1`);
    const row = rows[0];
    if (!row) throw new ApiProblem(404, "not_found");
    return toQuestion(row);
  }

  private select() {
    return sql`
      SELECT t.id AS trace_id, c.property_id, pr.name AS property_name, t.created_at, t.reason,
             m.body, r.outcome, r.resolved_at, u.name AS resolved_by
        FROM agent_trace t
        JOIN conversation c ON c.id = t.conversation_id
        JOIN property pr ON pr.id = c.property_id
        LEFT JOIN chat_message m ON m.id = t.guest_message_id
        LEFT JOIN question_resolution r ON r.trace_id = t.id
        LEFT JOIN "user" u ON u.id = r.resolved_by`;
  }

  /** The pending ones: not resolved, and asked in the last 90 days (FR-021). */
  private pending(workspaceId: string, propertyId?: string) {
    return sql`${this.unanswered(workspaceId)}
         ${propertyId ? sql`AND c.property_id = ${propertyId}` : sql``}
         AND r.trace_id IS NULL
         AND t.created_at >= now() - make_interval(days => ${WINDOW_DAYS})`;
  }

  /** The workspace's guest questions with no answer, in houses that are not removed. */
  private unanswered(workspaceId: string) {
    return sql`t.workspace_id = ${workspaceId}
         AND t.conversation_id IS NOT NULL
         AND t.reason = ANY(${`{${TRACE_REASONS.join(",")}}`}::text[])
         AND pr.status = 'active'`;
  }
}

/** A guide answer with an access code needs the host's confirmation (FR-024). */
function assertNoCode(body: Answer): void {
  if (!body.confirmCodes && containsRestrictedValue(body.text)) {
    throw new ApiProblem(409, "contains_access_code");
  }
}

function toQuestion(row: QuestionRow): HostQuestion {
  return {
    traceId: row.trace_id,
    propertyId: row.property_id,
    propertyName: row.property_name,
    at: new Date(row.created_at).toISOString(),
    text: row.body,
    reason: questionReason(row.reason) ?? "no_info",
    ...(row.outcome && row.resolved_at
      ? {
          resolution: {
            outcome: row.outcome,
            at: new Date(row.resolved_at).toISOString(),
            by: row.resolved_by,
          },
        }
      : {}),
  };
}
