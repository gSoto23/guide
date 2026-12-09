import { Body, Controller, Get, HttpCode, Post, Put, Query, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  businessInputSchema,
  businessListQuerySchema,
  businessStatusChangeSchema,
  businessUpdateSchema,
  photoOrderSchema,
  type BusinessDetail,
  type BusinessInput,
  type BusinessList,
} from "@guidesk/contracts";
import type { BusinessStatus } from "@guidesk/domain";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AdminRoute } from "./admin.guard.js";
import { IdParam } from "./params.js";
import { BusinessesService, type StaffCaller } from "./businesses.service.js";
import { Idempotent } from "../common/idempotency.interceptor.js";

/** The signed-in staff member and their session (the guard already checked both). */
export function staffCaller(request: FastifyRequest): StaffCaller {
  return { userId: request.auth!.user.id, sessionId: request.auth!.session.id };
}

/** /api/v1/admin/businesses: «Comercios y ofertas» (spec 027 contracts/api.md). */
@Controller("v1/admin/businesses")
@AdminRoute()
export class BusinessesController {
  constructor(private readonly businesses: BusinessesService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(businessListQuerySchema))
    query: {
      status: "all" | BusinessStatus;
    },
  ): Promise<BusinessList> {
    return this.businesses.list(query.status);
  }

  @Post()
  @Idempotent()
  create(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(businessInputSchema)) body: BusinessInput,
  ): Promise<BusinessDetail> {
    return this.businesses.create(staffCaller(request), body);
  }

  @Get(":businessId")
  detail(@IdParam("businessId") businessId: string): Promise<BusinessDetail> {
    return this.businesses.detail(businessId);
  }

  @Put(":businessId")
  update(
    @Req() request: FastifyRequest,
    @IdParam("businessId") businessId: string,
    @Body(new ZodValidationPipe(businessUpdateSchema)) body: BusinessInput & { revision: number },
  ): Promise<BusinessDetail> {
    return this.businesses.update(staffCaller(request), businessId, body);
  }

  @Post(":businessId/status")
  @HttpCode(200)
  changeStatus(
    @Req() request: FastifyRequest,
    @IdParam("businessId") businessId: string,
    @Body(new ZodValidationPipe(businessStatusChangeSchema))
    body: { to: BusinessStatus; reason?: string | null; revision: number },
  ): Promise<BusinessDetail> {
    return this.businesses.changeStatus(staffCaller(request), businessId, body);
  }

  @Put(":businessId/photos")
  orderPhotos(
    @Req() request: FastifyRequest,
    @IdParam("businessId") businessId: string,
    @Body(new ZodValidationPipe(photoOrderSchema)) body: { order: string[]; revision: number },
  ): Promise<BusinessDetail> {
    return this.businesses.orderPhotos(staffCaller(request), businessId, body);
  }
}
