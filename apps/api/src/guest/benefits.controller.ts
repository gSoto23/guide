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
  UseInterceptors,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  guestBenefitsQuerySchema,
  guestLanguageQuerySchema,
  guestSessionQuerySchema,
  missingPurchaseInputSchema,
  type GuestBenefits,
  type GuestBenefitsBusiness,
  type GuestBenefitsMe,
  type MissingPurchaseInput,
} from "@guidesk/contracts";
import { Public } from "../auth/public.decorator.js";
import { BenefitsReadService } from "../benefits/benefits-read.service.js";
import { MissingReportsService } from "../benefits/missing-reports.service.js";
import { assertUuid } from "../common/ids.js";
import { ApiProblem } from "../common/problem.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { GuestContext, type GuestTarget } from "./guest-context.js";
import { GuestInterceptor } from "./guest.interceptor.js";
import { GuestSessions } from "./sessions.service.js";

/** The same cache as the public guide: the property link's code follows the stay within a minute. */
const PUBLIC_BENEFITS_CACHE = "public, max-age=0, s-maxage=60, stale-if-error=86400";
const NETWORK_MEDIA_VARIANTS = z.enum(["small", "large"]);
/** The list takes the guide's language and the distance, category and page chips (FR-011a). */
const guestBenefitsListQuerySchema = guestBenefitsQuerySchema.extend(
  guestLanguageQuerySchema.shape,
);

/**
 * Guidesk Benefits for guests (spec 028 contracts/api.md). The list, a business and the network
 * photos are public and cached; `me` and missing-purchase reports need the stay link's session.
 */
@Public()
@UseInterceptors(GuestInterceptor)
@Controller("v1/guest")
export class GuestBenefitsController {
  constructor(
    private readonly context: GuestContext,
    private readonly sessions: GuestSessions,
    private readonly reads: BenefitsReadService,
    private readonly reports: MissingReportsService,
  ) {}

  @Get("guides/:publicId/benefits")
  async list(
    @Param("publicId") publicId: string,
    @Query(new ZodValidationPipe(guestBenefitsListQuerySchema))
    query: z.infer<typeof guestBenefitsListQuerySchema>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<GuestBenefits> {
    const target = await this.context.byPublicId(publicId);
    const { lang, ...chips } = query;
    const result = await this.reads.list(
      target.workspaceId,
      target.propertyId,
      lang ?? target.languages[0] ?? "es",
      chips,
    );
    void reply.header("cache-control", PUBLIC_BENEFITS_CACHE);
    return result;
  }

  @Get("guides/:publicId/benefits/businesses/:businessId")
  async business(
    @Param("publicId") publicId: string,
    @Param("businessId") businessId: string,
    @Query(new ZodValidationPipe(guestLanguageQuerySchema))
    query: z.infer<typeof guestLanguageQuerySchema>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<GuestBenefitsBusiness> {
    const target = await this.context.byPublicId(publicId);
    try {
      assertUuid(businessId);
    } catch {
      throw new ApiProblem(404, "not_found");
    }
    const result = await this.reads.business(
      target.workspaceId,
      target.propertyId,
      businessId,
      query.lang ?? target.languages[0] ?? "es",
    );
    void reply.header("cache-control", PUBLIC_BENEFITS_CACHE);
    return result;
  }

  @Get("media/network/:imageId/:variant")
  async media(
    @Param("imageId") imageId: string,
    @Param("variant") variant: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const parsed = NETWORK_MEDIA_VARIANTS.safeParse(variant);
    try {
      if (!parsed.success) throw new Error("variant");
      assertUuid(imageId);
    } catch {
      throw new ApiProblem(404, "not_found");
    }
    const url = await this.reads.networkMediaUrl(imageId, parsed.data);
    await reply.header("cache-control", "public, max-age=60").redirect(url, 302);
  }

  @Get("benefits/me")
  async me(
    @Req() request: FastifyRequest,
    @Query(new ZodValidationPipe(guestSessionQuerySchema)) query: { publicId: string },
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<GuestBenefitsMe> {
    void reply.header("cache-control", "no-store");
    const { target, stayRow } = await this.stayOf(query.publicId, request.headers.cookie);
    const place = await this.reads.placeOf(target.workspaceId, target.propertyId);
    return this.reads.me(place, stayRow);
  }

  @Post("benefits/missing-purchases")
  @HttpCode(201)
  async report(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(missingPurchaseInputSchema)) body: MissingPurchaseInput,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ id: string }> {
    void reply.header("cache-control", "no-store");
    const { target, stayRow } = await this.stayOf(body.publicId, request.headers.cookie);
    const place = await this.reads.placeOf(target.workspaceId, target.propertyId);
    return this.reports.create(place, stayRow, body);
  }

  /**
   * The stay of this device's stay-link session for the guide (AC-SEC-003): 401 without a guest
   * cookie, 403 when the cookie is not a working stay link of this guide.
   */
  private async stayOf(
    publicId: string,
    cookieHeader: string | undefined,
  ): Promise<{
    target: GuestTarget;
    stayRow: { id: string; checkInDate: string; checkoutDate: string };
  }> {
    const target = await this.context.byPublicId(publicId);
    if (!this.sessions.cookieValue(cookieHeader)) throw new ApiProblem(401, "no_session");
    const device = await this.sessions.device(target, cookieHeader);
    if (!device || device.context.link.status !== "active") {
      throw new ApiProblem(403, "not_stay_link");
    }
    const { stay } = device.context;
    return {
      target,
      stayRow: {
        id: device.stayId,
        checkInDate: stay.checkInDate,
        checkoutDate: stay.checkoutDate,
      },
    };
  }
}
