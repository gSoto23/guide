import { Body, Controller, Delete, HttpCode, Patch, Post, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  accessInputSchema,
  accessRoleChangeSchema,
  offerInputSchema,
  type BusinessAccess,
  type BusinessAccessAdded,
  type OfferInput,
  type OfferVersion,
} from "@guidesk/contracts";
import type { BusinessAccessRole } from "@guidesk/domain";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AccessesService } from "./accesses.service.js";
import { AdminRoute, AdminStepUp } from "./admin.guard.js";
import { staffCaller } from "./caller.js";
import { OffersService } from "./offers.service.js";
import { IdParam } from "./params.js";

/**
 * A business's offer versions and panel accesses (spec 027 US3, US4, contracts/api.md):
 * /api/v1/admin/businesses/:businessId/offers and …/accesses. Every write here touches money or
 * access, so each needs a passkey confirmation in the last 10 minutes (`AdminStepUp`, on each
 * method so it runs after the class's `AdminGuard`).
 */
@Controller("v1/admin/businesses/:businessId")
@AdminRoute()
export class BusinessPartsController {
  constructor(
    private readonly offers: OffersService,
    private readonly accesses: AccessesService,
  ) {}

  @Post("offers")
  @AdminStepUp()
  createOffer(
    @Req() request: FastifyRequest,
    @IdParam("businessId") businessId: string,
    @Body(new ZodValidationPipe(offerInputSchema)) body: OfferInput,
  ): Promise<OfferVersion> {
    return this.offers.create(staffCaller(request), businessId, body);
  }

  @Delete("offers/:offerId")
  @AdminStepUp()
  @HttpCode(204)
  async cancelOffer(
    @Req() request: FastifyRequest,
    @IdParam("businessId") businessId: string,
    @IdParam("offerId") offerId: string,
  ): Promise<void> {
    await this.offers.cancel(staffCaller(request), businessId, offerId);
  }

  @Post("accesses")
  @AdminStepUp()
  addAccess(
    @Req() request: FastifyRequest,
    @IdParam("businessId") businessId: string,
    @Body(new ZodValidationPipe(accessInputSchema))
    body: { email: string; role: BusinessAccessRole },
  ): Promise<BusinessAccessAdded> {
    return this.accesses.add(staffCaller(request), businessId, body);
  }

  /** «Reenviar correo» (spec 045 FR-D05): the access email again, while the access is pending. */
  @Post("accesses/:accessId/resend")
  @AdminStepUp()
  @HttpCode(204)
  async resendAccessEmail(
    @Req() request: FastifyRequest,
    @IdParam("businessId") businessId: string,
    @IdParam("accessId") accessId: string,
  ): Promise<void> {
    await this.accesses.resend(staffCaller(request), businessId, accessId);
  }

  @Patch("accesses/:accessId")
  @AdminStepUp()
  changeAccessRole(
    @Req() request: FastifyRequest,
    @IdParam("businessId") businessId: string,
    @IdParam("accessId") accessId: string,
    @Body(new ZodValidationPipe(accessRoleChangeSchema)) body: { role: BusinessAccessRole },
  ): Promise<BusinessAccess> {
    return this.accesses.changeRole(staffCaller(request), businessId, accessId, body.role);
  }

  @Delete("accesses/:accessId")
  @AdminStepUp()
  @HttpCode(204)
  async removeAccess(
    @Req() request: FastifyRequest,
    @IdParam("businessId") businessId: string,
    @IdParam("accessId") accessId: string,
  ): Promise<void> {
    await this.accesses.remove(staffCaller(request), businessId, accessId);
  }
}
