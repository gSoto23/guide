import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  addressCheckQuerySchema,
  confirmPropertiesSchema,
  createPropertySchema,
  listPropertiesQuerySchema,
  removePropertyQuerySchema,
  removePropertySchema,
  setCoverSchema,
  updatePropertySchema,
  type AddressCheck,
  type AddressCheckQuery,
  type ConfirmPropertiesBody,
  type ConfirmPropertiesResult,
  type CreatePropertyBody,
  type ListPropertiesQuery,
  type PropertyCover,
  type PropertyDetail,
  type PropertyLimits,
  type PropertyList,
  type PropertyRemoval,
  type RemovePropertyBody,
  type SetCoverBody,
  type StartOptions,
  type UpdatePropertyBody,
} from "@guidesk/contracts";
import type { Role, WorkspaceActor } from "@guidesk/domain";
import { StepUpUnlessDryRunGuard } from "../auth/step-up.guard.js";
import { Idempotent } from "../common/idempotency.interceptor.js";
import { ApiProblem } from "../common/problem.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { PropertiesService } from "./properties.service.js";

/**
 * The signed-in member and their role in the route's workspace (set by WorkspaceAccessGuard).
 * Support never reaches a route that uses this: the guard answers it 404 unless the route is open
 * to support, and those routes use `workspaceCallerOf`. Refused here again (spec 046 FR-C11).
 */
export function callerOf(request: FastifyRequest): { userId: string; role: Role } {
  if (!request.auth || !request.workspaceRole) throw new ApiProblem(401, "unauthenticated");
  if (request.workspaceRole === "support") throw new ApiProblem(404, "not_found");
  return { userId: request.auth.user.id, role: request.workspaceRole };
}

/**
 * The caller on a route open to Guidesk support (spec 046): a member, or support, which services
 * treat as its own actor (FR-C14).
 */
export function workspaceCallerOf(request: FastifyRequest): {
  userId: string;
  role: WorkspaceActor;
} {
  if (!request.auth || !request.workspaceRole) throw new ApiProblem(401, "unauthenticated");
  return { userId: request.auth.user.id, role: request.workspaceRole };
}

/** /api/v1/workspaces/{workspaceId}/properties (feature 002 contracts/http-api.md, T042). */
@Controller("v1/workspaces/:workspaceId/properties")
export class PropertiesController {
  constructor(private readonly properties: PropertiesService) {}

  @Get()
  @WorkspaceAction({ support: true })
  list(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Query(new ZodValidationPipe(listPropertiesQuerySchema)) query: ListPropertiesQuery,
  ): Promise<PropertyList> {
    return this.properties.list(workspaceCallerOf(request), workspaceId, query);
  }

  @Get("limits")
  @WorkspaceAction({ support: true })
  limits(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
  ): Promise<PropertyLimits> {
    return this.properties.limitsOf(workspaceCallerOf(request), workspaceId);
  }

  @Get("start-options")
  @WorkspaceAction({ capability: "properties.manage" })
  startOptions(@Req() request: FastifyRequest): Promise<StartOptions> {
    return this.properties.startOptions(callerOf(request));
  }

  @Get("address-check")
  @WorkspaceAction({ capability: "properties.manage", support: true })
  addressCheck(
    @Param("workspaceId") workspaceId: string,
    @Query(new ZodValidationPipe(addressCheckQuerySchema)) query: AddressCheckQuery,
  ): Promise<AddressCheck> {
    return this.properties.addressCheck(workspaceId, query);
  }

  @Post()
  @HttpCode(201)
  @Idempotent()
  @WorkspaceAction({ capability: "properties.manage", mfa: true, support: true })
  create(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Body(new ZodValidationPipe(createPropertySchema)) body: CreatePropertyBody,
  ): Promise<PropertyDetail> {
    return this.properties.create(workspaceCallerOf(request), workspaceId, body);
  }

  /** "Confirm all" for imported properties in `to_confirm` (FR-004, T094). */
  @Post("confirm")
  @HttpCode(200)
  @WorkspaceAction({ capability: "properties.manage" })
  confirm(
    @Param("workspaceId") workspaceId: string,
    @Body(new ZodValidationPipe(confirmPropertiesSchema)) body: ConfirmPropertiesBody,
  ): Promise<ConfirmPropertiesResult> {
    return this.properties.confirm(workspaceId, body.propertyIds);
  }

  /**
   * Removes a property for 30 days (FR-044, T117): the typed name and a recent sign-in. The
   * step-up guard runs after the role check, and `?dryRun=true` needs no step-up.
   */
  @Delete(":propertyId")
  @HttpCode(200)
  @UseGuards(StepUpUnlessDryRunGuard)
  @WorkspaceAction({ capability: "properties.manage" })
  remove(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Query(new ZodValidationPipe(removePropertyQuerySchema)) query: { dryRun: "true" | "false" },
    @Body(new ZodValidationPipe(removePropertySchema)) body: RemovePropertyBody,
  ): Promise<PropertyRemoval> {
    return this.properties.remove(callerOf(request), workspaceId, propertyId, {
      typedName: body?.typedName,
      dryRun: query.dryRun === "true",
    });
  }

  /** Restores a removed property within 30 days, with a free slot (FR-045, T117). */
  @Post(":propertyId/restore")
  @HttpCode(200)
  @WorkspaceAction({ capability: "properties.manage" })
  restore(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<PropertyDetail> {
    return this.properties.restore(callerOf(request), workspaceId, propertyId);
  }

  @Get(":propertyId")
  @WorkspaceAction({ support: true })
  get(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<PropertyDetail> {
    return this.properties.get(workspaceCallerOf(request), workspaceId, propertyId);
  }

  /** Feature 016: set or remove the cover photo (contract api.md). */
  @Put(":propertyId/cover")
  @WorkspaceAction({ capability: "properties.manage", support: true })
  setCover(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(setCoverSchema)) body: SetCoverBody,
  ): Promise<{ cover: PropertyCover | null }> {
    return this.properties.setCover(workspaceCallerOf(request), workspaceId, propertyId, body);
  }

  @Patch(":propertyId")
  @WorkspaceAction({ capability: "properties.manage", support: true })
  update(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(updatePropertySchema)) body: UpdatePropertyBody,
  ): Promise<PropertyDetail> {
    return this.properties.update(workspaceCallerOf(request), workspaceId, propertyId, body);
  }
}
