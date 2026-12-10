import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseFilters,
  UseInterceptors,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { z } from "zod";
import {
  GUEST_BOOKING_ACTIONS,
  guestBookingSchema,
  guestBookingStaySchema,
  guestLanguageQuerySchema,
  type GuestBookingAction,
  type GuestBookingView,
} from "@guidesk/contracts";
import { Public } from "../auth/public.decorator.js";
import { assertUuid } from "../common/ids.js";
import { ApiProblem } from "../common/problem.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { guestIpKey, GuestInterceptor } from "../guest/guest.interceptor.js";
import { GuestStays } from "../guest/stays.service.js";
import { BookingFormFilter } from "./booking-form.filter.js";
import { isBookingFormPost } from "./form-body.js";
import { GuestBookingsService } from "./guest-bookings.service.js";

/**
 * The guest's bookings (spec 030 contracts/bookings-api.md), all with the stay link.
 * `POST /api/v1/guest/bookings` (research D3): the sheet posts JSON and opens the returned link;
 * the page without script posts a form and follows a 303, to `wa.me` on success or back to the page
 * with `?error={code}` (BookingFormFilter). The global origin hook refuses any origin but the
 * guide's. The list and the guest's answers (R1) take JSON only.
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

  /** `GET bookings?publicId=`: the stay's bookings, newest first (FR-016). */
  @Get("bookings")
  async list(
    @Req() request: FastifyRequest,
    @Query(new ZodValidationPipe(guestBookingStaySchema))
    query: z.infer<typeof guestBookingStaySchema>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<GuestBookingView[]> {
    void reply.header("cache-control", "no-store");
    const { stayRow } = await this.stays.stayOf(query.publicId, request.headers.cookie);
    return this.bookings.list(stayRow);
  }

  /** `POST bookings/:bookingId/{accept,decline,cancel}` (R1, FR-018, FR-019). */
  @Post("bookings/:bookingId/:action")
  @HttpCode(200)
  async act(
    @Req() request: FastifyRequest,
    @Param("bookingId") bookingId: string,
    @Param("action") action: string,
    @Body(new ZodValidationPipe(guestBookingStaySchema))
    body: z.infer<typeof guestBookingStaySchema>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<GuestBookingView> {
    void reply.header("cache-control", "no-store");
    assertUuid(bookingId);
    if (!isGuestAction(action)) throw new ApiProblem(404, "not_found");
    const { stayRow } = await this.stays.stayOf(body.publicId, request.headers.cookie);
    return this.bookings.act(stayRow, bookingId, action);
  }
}

const isGuestAction = (value: string): value is GuestBookingAction =>
  (GUEST_BOOKING_ACTIONS as readonly string[]).includes(value);
