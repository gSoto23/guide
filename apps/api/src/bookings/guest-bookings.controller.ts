import { Body, Controller, Post, Query, Req, Res, UseInterceptors } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { z } from "zod";
import { guestBookingSchema, guestLanguageQuerySchema } from "@guidesk/contracts";
import { Public } from "../auth/public.decorator.js";
import { ApiProblem } from "../common/problem.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { guestIpKey, GuestInterceptor } from "../guest/guest.interceptor.js";
import { GuestStays } from "../guest/stays.service.js";
import { isBookingFormPost } from "./form-body.js";
import { GuestBookingsService } from "./guest-bookings.service.js";

const PUBLIC_ID = /^[a-z2-7]{26}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Refusals the booking page shows as text after a form post; anything else answers as JSON. */
const PAGE_ERRORS = new Set([401, 403, 404, 409, 422, 429]);

/**
 * `POST /api/v1/guest/bookings` (spec 030 contracts/bookings-api.md, research D3). The sheet posts
 * JSON and opens the returned link; the page without script posts a form and follows a 303, to
 * `wa.me` on success or back to the page with `?error={code}`. The global origin hook refuses any
 * origin but the guide's.
 */
@Public()
@UseInterceptors(GuestInterceptor)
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
    const form = isBookingFormPost(request);
    try {
      const body = new ZodValidationPipe(guestBookingSchema).transform(raw);
      const { target, stayRow } = await this.stays.stayOf(body.publicId, request.headers.cookie);
      const { created, result } = await this.bookings.create({
        target,
        stayRow,
        ipKey: guestIpKey(request),
        language: query.lang ?? (target.languages[0] === "en" ? "en" : "es"),
        body,
      });
      if (form) {
        await reply.redirect(result.whatsappUrl, 303);
        return;
      }
      await reply.status(created ? 201 : 200).send(result);
    } catch (error) {
      const page = form ? bookingPagePath(raw, query.lang) : null;
      if (!page || !(error instanceof ApiProblem) || !PAGE_ERRORS.has(error.getStatus())) {
        throw error;
      }
      // «Hasta el {fecha}» on the page: the last day, a date the API computed.
      const lastDay = error.extra.details?.lastDay;
      const until = typeof lastDay === "string" ? `&until=${lastDay}` : "";
      await reply.redirect(`${page}?error=${error.code}${until}`, 303);
    }
  }
}

/**
 * The guide's booking page the form came from, from the posted ids once they check out, so the
 * redirect never carries anything the page didn't send; null when they don't.
 */
function bookingPagePath(raw: unknown, lang: "es" | "en" | undefined): string | null {
  const fields = (raw ?? {}) as Record<string, unknown>;
  const { publicId, businessId } = fields;
  if (typeof publicId !== "string" || !PUBLIC_ID.test(publicId)) return null;
  if (typeof businessId !== "string" || !UUID.test(businessId)) return null;
  return `/g/${publicId}/${lang ?? "es"}/benefits/${businessId}/book`;
}
