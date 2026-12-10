import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import type { z } from "zod";
import {
  providerBookingProposeSchema,
  providerBookingsQuerySchema,
  type ProviderBookingLink,
  type ProviderBookingList,
  type ProviderBookingProposeBody,
  type ProviderBookingView,
  type ProviderBookingVisit,
} from "@guidesk/contracts";
import { IdParam } from "../admin/params.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { guestIpKey } from "../guest/guest.interceptor.js";
import { ProviderAction } from "../provider/access.guard.js";
import { providerCaller, providerUserId } from "../provider/caller.js";
import { ProviderBookingsService } from "./provider-bookings.service.js";

/**
 * The panel's «Reservas» (spec 030 US2, contracts/bookings-api.md). Business routes go through
 * `ProviderAccessGuard`: another business's booking answers 404, like a missing one.
 */
@Controller("v1/provider")
export class ProviderBookingsController {
  constructor(private readonly bookings: ProviderBookingsService) {}

  @Get("booking-links/:token")
  @Header("Cache-Control", "no-store")
  link(
    @Req() request: FastifyRequest,
    @Param("token") token: string,
  ): Promise<ProviderBookingLink> {
    return this.bookings.openLink(providerUserId(request), guestIpKey(request), token);
  }

  @Get("businesses/:businessId/bookings")
  @ProviderAction()
  @Header("Cache-Control", "no-store")
  list(
    @Req() request: FastifyRequest,
    @Query(new ZodValidationPipe(providerBookingsQuerySchema))
    query: z.infer<typeof providerBookingsQuerySchema>,
  ): Promise<ProviderBookingList> {
    return this.bookings.list(providerCaller(request), query.view);
  }

  @Get("businesses/:businessId/bookings/:bookingId")
  @ProviderAction()
  @Header("Cache-Control", "no-store")
  detail(
    @Req() request: FastifyRequest,
    @IdParam("bookingId") bookingId: string,
  ): Promise<ProviderBookingView> {
    return this.bookings.detail(providerCaller(request), bookingId);
  }

  @Post("businesses/:businessId/bookings/:bookingId/confirm")
  @ProviderAction()
  @HttpCode(200)
  confirm(
    @Req() request: FastifyRequest,
    @IdParam("bookingId") bookingId: string,
  ): Promise<ProviderBookingView> {
    return this.bookings.answer(providerCaller(request), bookingId, "confirmed");
  }

  @Post("businesses/:businessId/bookings/:bookingId/propose")
  @ProviderAction()
  @HttpCode(200)
  propose(
    @Req() request: FastifyRequest,
    @IdParam("bookingId") bookingId: string,
    @Body(new ZodValidationPipe(providerBookingProposeSchema)) body: ProviderBookingProposeBody,
  ): Promise<ProviderBookingView> {
    return this.bookings.propose(providerCaller(request), bookingId, body);
  }

  @Post("businesses/:businessId/bookings/:bookingId/decline")
  @ProviderAction()
  @HttpCode(200)
  decline(
    @Req() request: FastifyRequest,
    @IdParam("bookingId") bookingId: string,
  ): Promise<ProviderBookingView> {
    return this.bookings.answer(providerCaller(request), bookingId, "declined");
  }

  @Post("businesses/:businessId/bookings/:bookingId/no-show")
  @ProviderAction()
  @HttpCode(200)
  noShow(
    @Req() request: FastifyRequest,
    @IdParam("bookingId") bookingId: string,
  ): Promise<ProviderBookingView> {
    return this.bookings.noShow(providerCaller(request), bookingId);
  }

  /** «Vinieron: registrar»: the client then opens `…/validate/{code}/purchase?v={validationId}`. */
  @Post("businesses/:businessId/bookings/:bookingId/visit")
  @ProviderAction()
  @HttpCode(201)
  visit(
    @Req() request: FastifyRequest,
    @IdParam("bookingId") bookingId: string,
  ): Promise<ProviderBookingVisit> {
    return this.bookings.visit(providerCaller(request), bookingId);
  }
}
