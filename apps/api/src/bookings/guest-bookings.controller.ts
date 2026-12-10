import {
  Body,
  Controller,
  Post,
  Query,
  Req,
  Res,
  UseFilters,
  UseInterceptors,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { z } from "zod";
import { guestBookingSchema, guestLanguageQuerySchema } from "@guidesk/contracts";
import { Public } from "../auth/public.decorator.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { guestIpKey, GuestInterceptor } from "../guest/guest.interceptor.js";
import { GuestStays } from "../guest/stays.service.js";
import { BookingFormFilter } from "./booking-form.filter.js";
import { isBookingFormPost } from "./form-body.js";
import { GuestBookingsService } from "./guest-bookings.service.js";

/**
 * `POST /api/v1/guest/bookings` (spec 030 contracts/bookings-api.md, research D3). The sheet posts
 * JSON and opens the returned link; the page without script posts a form and follows a 303, to
 * `wa.me` on success or back to the page with `?error={code}` (BookingFormFilter). The global
 * origin hook refuses any origin but the guide's.
 */
@Public()
@UseInterceptors(GuestInterceptor)
@UseFilters(BookingFormFilter)
@Controller("v1/guest")
export class GuestBookingsController {
  constructor(
    private readonly stays: GuestStays,
    private readonly bookings: GuestBookingsService,
  ) {}

  @Post("bookings")
  async create(
    @Req() request: FastifyRequest,
    @Query(new ZodValidationPipe(guestLanguageQuerySchema))
    query: z.infer<typeof guestLanguageQuerySchema>,
    @Body() raw: unknown,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    void reply.header("cache-control", "no-store");
    const body = new ZodValidationPipe(guestBookingSchema).transform(raw);
    const { target, stayRow } = await this.stays.stayOf(body.publicId, request.headers.cookie);
    const { created, result } = await this.bookings.create({
      target,
      stayRow,
      ipKey: guestIpKey(request),
      language: query.lang ?? (target.languages[0] === "en" ? "en" : "es"),
      body,
    });
    if (isBookingFormPost(request)) {
      await reply.redirect(result.whatsappUrl, 303);
      return;
    }
    await reply.status(created ? 201 : 200).send(result);
  }
}
