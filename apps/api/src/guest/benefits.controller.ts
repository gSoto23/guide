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
import { GuestInterceptor } from "./guest.interceptor.js";
import { SESSION_CACHE } from "./session-cache.js";
import { GuestStays } from "./stays.service.js";

const NETWORK_MEDIA_VARIANTS = z.enum(["small", "large"]);
/** The list takes the guide's language and the distance, category and page chips (FR-011a). */
const guestBenefitsListQuerySchema = guestBenefitsQuerySchema.extend(
  guestLanguageQuerySchema.shape,
);

/**
 * Guidesk Benefits for guests (spec 028 contracts/api.md). Every route but the network photos needs
 * a stay session inside the Benefits window, to 30 days after checkout (ADR-0017): the list and a
 * business answer 404 outside it and are never cached; `me` and missing-purchase reports answer 401
 * or 403. The network photos stay public.
 */
@Public()
@UseInterceptors(GuestInterceptor)
@Controller("v1/guest")
export class GuestBenefitsController {
  constructor(
    private readonly stays: GuestStays,
    private readonly reads: BenefitsReadService,
    private readonly reports: MissingReportsService,
  ) {}

  @Get("guides/:publicId/benefits")
  async list(
    @Req() request: FastifyRequest,
    @Param("publicId") publicId: string,
    @Query(new ZodValidationPipe(guestBenefitsListQuerySchema))
    query: z.infer<typeof guestBenefitsListQuerySchema>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<GuestBenefits> {
    void reply.header("cache-control", SESSION_CACHE);
    const { target, stayRow } = await this.stays.benefitsOf(publicId, request.headers.cookie);
    const { lang, ...chips } = query;
    return this.reads.list(
      target.workspaceId,
      target.propertyId,
      stayRow,
      lang ?? target.languages[0] ?? "es",
      chips,
    );
  }

  @Get("guides/:publicId/benefits/businesses/:businessId")
  async business(
    @Req() request: FastifyRequest,
    @Param("publicId") publicId: string,
    @Param("businessId") businessId: string,
    @Query(new ZodValidationPipe(guestLanguageQuerySchema))
    query: z.infer<typeof guestLanguageQuerySchema>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<GuestBenefitsBusiness> {
    void reply.header("cache-control", SESSION_CACHE);
    const { target, stayRow } = await this.stays.benefitsOf(publicId, request.headers.cookie);
    try {
      assertUuid(businessId);
    } catch {
      throw new ApiProblem(404, "not_found");
    }
    return this.reads.business(
      target.workspaceId,
      target.propertyId,
      stayRow,
      businessId,
      query.lang ?? target.languages[0] ?? "es",
    );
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
    const { target, stayRow } = await this.stays.stayOf(query.publicId, request.headers.cookie);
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
    const { target, stayRow } = await this.stays.stayOf(body.publicId, request.headers.cookie);
    const place = await this.reads.placeOf(target.workspaceId, target.propertyId);
    return this.reports.create(place, stayRow, body);
  }
}
