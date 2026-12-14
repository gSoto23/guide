import { Injectable, Logger } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";
import type {
  HostQuestion,
  HostQuestionDetail,
  HostQuestionPage,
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
import type { Caller } from "../guides/guide-view.service.js";
import { GuideViewService } from "../guides/guide-view.service.js";
import { GuidesService } from "../guides/guides.service.js";
import { PublishService } from "../guides/publish.service.js";

const PAGE = 50;
/** Pending questions older than this leave the list (spec 032a FR-021). */
const WINDOW_DAYS = 90;
const TRACE_REASONS = Object.keys(UNANSWERED_TRACE_REASONS);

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

  /** «Sin respuesta» on Inicio and the Pendientes count (FR-006, FR-021). */
  async pendingCount(workspaceId: string, propertyId?: string): Promise<number> {
    const { rows } = await this.tx.execute<{ pending: number }>(sql`
      SELECT count(*)::int AS pending
        FROM agent_trace t
        JOIN conversation c ON c.id = t.conversation_id
        JOIN property pr ON pr.id = c.property_id
        LEFT JOIN question_resolution r ON r.trace_id = t.id
       WHERE ${this.unanswered(workspaceId)}
         ${propertyId ? sql`AND c.property_id = ${propertyId}` : sql``}
         AND r.trace_id IS NULL
         AND t.created_at >= now() - make_interval(days => ${WINDOW_DAYS})`);
    return rows[0]?.pending ?? 0;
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
    await this.lock(traceId);
    const question = await this.question(workspaceId, traceId);
    if (question.resolution) throw new ApiProblem(409, "already_resolved");
    if (!body.confirmCodes && containsRestrictedValue(body.text)) {
      throw new ApiProblem(409, "contains_access_code");
    }
    const ctx = await this.views.load(workspaceId, question.propertyId);
    const section = ctx.sections.find((candidate) => candidate.id === body.sectionId);
    if (!section) {
      // Another house's section is a 404; a section that is gone (or never was one) is a 410.
      const [elsewhere] = await this.tx
        .select({ id: guideSection.id })
        .from(guideSection)
        .where(eq(guideSection.id, body.sectionId))
        .limit(1);
      throw elsewhere ? new ApiProblem(404, "not_found") : new ApiProblem(410, "section_gone");
    }
    const doc = documentFromPlainText(body.text);
    const written = await this.guides.createItem(
      caller,
      workspaceId,
      question.propertyId,
      section.id,
      {
        revision: section.revision,
        kind: "text",
        language: ctx.property.guideLanguages[0]!,
        doc,
      },
    );
    const itemId = written.item!.id;
    if (body.confirmCodes) {
      // The host confirmed the code: the publish check and the builder don't warn about it again.
      await this.tx
        .update(guideItem)
        .set({ codeWarningAck: textHash(documentPlainText(doc)) })
        .where(and(eq(guideItem.id, itemId), eq(guideItem.workspaceId, workspaceId)));
    }
    if (body.publish) {
      const check = await this.publishing.check(workspaceId, question.propertyId);
      await this.publishing.publish(caller, workspaceId, question.propertyId, {
        expectedRevisionHash: check.revisionHash,
      });
    }
    await this.tx.insert(questionResolution).values({
      traceId,
      workspaceId,
      outcome: "saved",
      sectionId: section.id,
      itemId,
      published: body.publish,
      resolvedBy: caller.userId,
    });
    this.logger.log({ msg: "question saved", traceId, itemId, published: body.publish });
    return { outcome: "saved", published: body.publish, itemId };
  }

  async discard(
    caller: Caller,
    workspaceId: string,
    traceId: string,
  ): Promise<{ outcome: "discarded" }> {
    await this.lock(traceId);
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

  /** Two saves of one question wait for each other; the second sees it resolved. */
  private async lock(traceId: string): Promise<void> {
    await this.tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${traceId}, 32))`);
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

  /** The workspace's guest questions with no answer, in houses that are not removed. */
  private unanswered(workspaceId: string) {
    return sql`t.workspace_id = ${workspaceId}
         AND t.conversation_id IS NOT NULL
         AND t.reason = ANY(${`{${TRACE_REASONS.join(",")}}`}::text[])
         AND pr.status = 'active'`;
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
