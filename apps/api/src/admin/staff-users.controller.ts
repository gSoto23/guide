import { Body, Controller, Delete, Get, HttpCode, Param, Post, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  staffInviteSchema,
  type StaffInvitationView,
  type StaffInviteInput,
  type StaffUsers,
} from "@guidesk/contracts";
import { ApiProblem } from "../common/problem.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AdminRoute, MasterStepUp } from "./admin.guard.js";
import { staffCaller } from "./caller.js";
import { IdParam } from "./params.js";
import { StaffUsersService } from "./staff-users.service.js";

/** An account id as the auth library makes them; anything else reads as not found. */
function userIdParam(value: string): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) throw new ApiProblem(404, "not_found");
  return value;
}

/**
 * /api/v1/admin/users, «Usuarios» (spec 039, design D1): every administrator reads it; the master
 * alone invites and removes, each time with its own passkey confirmation.
 */
@Controller("v1/admin/users")
@AdminRoute()
export class StaffUsersController {
  constructor(private readonly staffUsers: StaffUsersService) {}

  @Get()
  list(@Req() request: FastifyRequest): Promise<StaffUsers> {
    return this.staffUsers.list(staffCaller(request).userId);
  }

  @Post()
  @MasterStepUp()
  @HttpCode(201)
  invite(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(staffInviteSchema)) body: StaffInviteInput,
  ): Promise<StaffInvitationView> {
    return this.staffUsers.invite(staffCaller(request), body.email);
  }

  @Delete("invitations/:invitationId")
  @MasterStepUp()
  @HttpCode(204)
  async removeInvitation(
    @Req() request: FastifyRequest,
    @IdParam("invitationId") invitationId: string,
  ): Promise<void> {
    await this.staffUsers.removeInvitation(staffCaller(request), invitationId);
  }

  @Delete(":userId")
  @MasterStepUp()
  @HttpCode(204)
  async remove(@Req() request: FastifyRequest, @Param("userId") userId: string): Promise<void> {
    await this.staffUsers.remove(staffCaller(request), userIdParam(userId));
  }
}
