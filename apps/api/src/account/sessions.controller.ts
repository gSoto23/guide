import { Controller, Delete, Get, Header, HttpCode, Param, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { sessionIdSchema, type OpenSessions } from "@guidesk/contracts";
import { RequireStepUp } from "../auth/step-up.guard.js";
import { ApiProblem } from "../common/problem.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { SessionsService } from "./sessions.service.js";

function authOf(request: FastifyRequest) {
  if (!request.auth) throw new ApiProblem(401, "unauthenticated");
  return request.auth;
}

/**
 * /api/v1/me/sessions (spec 038, contracts/api.md §4). Seeing them needs only a session, whatever
 * its age; closing any needs the identity step.
 */
@Controller("v1/me/sessions")
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  @Get()
  @Header("Cache-Control", "no-store")
  list(@Req() request: FastifyRequest): Promise<OpenSessions> {
    return this.sessions.list(authOf(request));
  }

  @Delete(":sessionId")
  @HttpCode(204)
  @RequireStepUp()
  close(
    @Req() request: FastifyRequest,
    @Param("sessionId", new ZodValidationPipe(sessionIdSchema)) sessionId: string,
  ): Promise<void> {
    return this.sessions.close(authOf(request), sessionId);
  }

  @Delete()
  @HttpCode(204)
  @RequireStepUp()
  closeOthers(@Req() request: FastifyRequest): Promise<void> {
    return this.sessions.closeOthers(authOf(request));
  }
}
