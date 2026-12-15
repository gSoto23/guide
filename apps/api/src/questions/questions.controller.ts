import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  questionDiscardManySchema,
  questionGroupAnswerSchema,
  questionListQuerySchema,
  questionSaveSchema,
  type HostQuestionDetail,
  type HostQuestionGroupPage,
  type HostQuestionPage,
  type QuestionDiscardManyBody,
  type QuestionGroupAnswerBody,
  type QuestionGroupAnswerResult,
  type QuestionListQuery,
  type QuestionSaveBody,
  type QuestionSaveResult,
} from "@guidesk/contracts";
import { assertUuid } from "../common/ids.js";
import { Idempotent } from "../common/idempotency.interceptor.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { callerOf } from "../properties/properties.controller.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { QuestionsService } from "./questions.service.js";

/** Saving into the guide changes it: owners and admins (FR-025a). */
const MANAGE = { capability: "properties.manage" } as const;
/** Reading and discarding: every member, invitados included. */
const HANDLE = { capability: "conversations.handle" } as const;

/** /api/v1/workspaces/{workspaceId}/questions (spec 032a US4, contracts/host-api.md). */
@Controller("v1/workspaces/:workspaceId/questions")
export class QuestionsController {
  constructor(private readonly questions: QuestionsService) {}

  @Get()
  @WorkspaceAction(HANDLE)
  @Header("Cache-Control", "no-store")
  list(
    @Param("workspaceId") workspaceId: string,
    @Query(new ZodValidationPipe(questionListQuerySchema)) query: QuestionListQuery,
  ): Promise<HostQuestionPage | HostQuestionGroupPage> {
    // Spec 035 R11: `grouped=true` lists the pending questions in groups of the same text.
    return query.grouped === "true"
      ? this.questions.groups(workspaceId, query)
      : this.questions.list(workspaceId, query);
  }

  /** One answer for a group of questions, into each house's guide (spec 035 R11). */
  @Post("groups/answer")
  @WorkspaceAction(MANAGE)
  @Idempotent()
  @HttpCode(200)
  answerGroup(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Body(new ZodValidationPipe(questionGroupAnswerSchema)) body: QuestionGroupAnswerBody,
  ): Promise<QuestionGroupAnswerResult> {
    return this.questions.answerGroup(callerOf(request), workspaceId, body);
  }

  /** «Descartar» on many questions at once, by whoever may discard one (spec 035 R11). */
  @Post("discard")
  @WorkspaceAction(HANDLE)
  @Idempotent()
  @HttpCode(200)
  discardMany(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Body(new ZodValidationPipe(questionDiscardManySchema)) body: QuestionDiscardManyBody,
  ): Promise<{ discarded: number }> {
    return this.questions.discardMany(callerOf(request), workspaceId, body.traceIds);
  }

  @Get(":traceId")
  @WorkspaceAction(HANDLE)
  @Header("Cache-Control", "no-store")
  detail(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("traceId") traceId: string,
  ): Promise<HostQuestionDetail> {
    assertUuid(traceId);
    return this.questions.detail(workspaceId, callerOf(request).role, traceId);
  }

  @Post(":traceId/save")
  @WorkspaceAction(MANAGE)
  @Idempotent()
  @HttpCode(200)
  save(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("traceId") traceId: string,
    @Body(new ZodValidationPipe(questionSaveSchema)) body: QuestionSaveBody,
  ): Promise<QuestionSaveResult> {
    assertUuid(traceId);
    return this.questions.save(callerOf(request), workspaceId, traceId, body);
  }

  @Post(":traceId/discard")
  @WorkspaceAction(HANDLE)
  @Idempotent()
  @HttpCode(200)
  discard(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("traceId") traceId: string,
  ): Promise<{ outcome: "discarded" }> {
    assertUuid(traceId);
    return this.questions.discard(callerOf(request), workspaceId, traceId);
  }
}
