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
  guestLanguageQuerySchema,
  guestCancelRequestSchema,
  guestRequestsQuerySchema,
  guestServiceRequestSchema,
  type GuestExtras,
  type GuestOwnServiceRequest,
  type GuestServiceRequest,
  type GuestServiceRequestBody,
  type GuestServiceRequests,
  guestGuideQuerySchema,
  guestOpenSchema,
  guestRevealSchema,
  guestSessionQuerySchema,
  guestShareLinkSchema,
  guestVerifySchema,
  reservationExchangeSchema,
  stayExchangeSchema,
  type GuestGuide,
  type GuestOpenBody,
  type GuestRevealBody,
  type GuestSession,
  type GuestShareLinkBody,
  type GuestShareLinkResponse,
  type GuestVerifyBody,
  type ReservationExchangeBody,
  type ReservationExchangeResponse,
  type RevealResponse,
  type StayExchangeBody,
  type StayExchangeResponse,
} from "@guidesk/contracts";
import { Public } from "../auth/public.decorator.js";
import { assertUuid } from "../common/ids.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { ExampleStayAllowed } from "./example-stay.js";
import { GuestExtrasService } from "./extras.service.js";
import { GUEST_MEDIA_VARIANTS } from "./guest-guide.builder.js";
import { GuestGuideService } from "./guest-guide.service.js";
import { guestIpKey, GuestInterceptor } from "./guest.interceptor.js";
import { unavailable } from "./guest-context.js";
import { GuestOpens } from "./opens.service.js";
import { GuestReservations } from "./reservations.service.js";
import { GuestReveals } from "./reveals.service.js";
import { SESSION_CACHE } from "./session-cache.js";
import { GuestSessions } from "./sessions.service.js";
import { GuestShareLinks } from "./share-link.service.js";
import { GuestVerification } from "./verification.service.js";

const variantSchema = z.enum(GUEST_MEDIA_VARIANTS);

/** /api/v1/guest (feature 004 contracts/http-api.md): no member session; guide origin only. */
@Public()
@UseInterceptors(GuestInterceptor)
@Controller("v1/guest")
export class GuestController {
  constructor(
    private readonly guides: GuestGuideService,
    private readonly sessions: GuestSessions,
    private readonly reveals: GuestReveals,
    private readonly verification: GuestVerification,
    private readonly opens: GuestOpens,
    private readonly extras: GuestExtrasService,
    private readonly reservations: GuestReservations,
    private readonly shareLinks: GuestShareLinks,
  ) {}

  /** The guide for a stay session of this house, else the house alone (spec 040 FR-H05). */
  @Get("guides/:publicId")
  async guide(
    @Req() request: FastifyRequest,
    @Param("publicId") publicId: string,
    @Query(new ZodValidationPipe(guestGuideQuerySchema))
    query: z.infer<typeof guestGuideQuerySchema>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<GuestGuide> {
    void reply.header("cache-control", SESSION_CACHE);
    return this.guides.guide(publicId, query.lang, request.headers.cookie);
  }

  /** Feature 008: the property's visible extras, for a stay session only (spec 040 FR-H05). */
  @Get("guides/:publicId/extras")
  async extrasList(
    @Req() request: FastifyRequest,
    @Param("publicId") publicId: string,
    @Query(new ZodValidationPipe(guestLanguageQuerySchema))
    query: z.infer<typeof guestLanguageQuerySchema>,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<GuestExtras> {
    void reply.header("cache-control", SESSION_CACHE);
    return this.extras.list(publicId, query.lang, request.headers.cookie);
  }

  /** Feature 008: this stay's requests and whether this device may request (stay session). */
  @Get("extras/requests")
  async extrasRequests(
    @Req() request: FastifyRequest,
    @Query(new ZodValidationPipe(guestRequestsQuerySchema.extend(guestLanguageQuerySchema.shape)))
    query: { publicId: string; lang?: "es" | "en" },
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<GuestServiceRequests> {
    void reply.header("cache-control", "no-store");
    return this.extras.requests(query.publicId, request.headers.cookie, query.lang);
  }

  @Post("extras/requests")
  @HttpCode(201)
  async extrasRequest(
    @Req() request: FastifyRequest,
    @Query(new ZodValidationPipe(guestLanguageQuerySchema))
    query: z.infer<typeof guestLanguageQuerySchema>,
    @Body(new ZodValidationPipe(guestServiceRequestSchema)) body: GuestServiceRequestBody,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<GuestOwnServiceRequest> {
    void reply.header("cache-control", "no-store");
    return this.extras.create(body, request.headers.cookie, query.lang);
  }

  @Post("extras/requests/:requestId/cancel")
  @HttpCode(200)
  async extrasCancel(
    @Req() request: FastifyRequest,
    @Param("requestId") requestId: string,
    @Query(new ZodValidationPipe(guestLanguageQuerySchema))
    query: z.infer<typeof guestLanguageQuerySchema>,
    @Body(new ZodValidationPipe(guestCancelRequestSchema)) body: { publicId: string },
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<GuestServiceRequest> {
    try {
      assertUuid(requestId);
    } catch {
      throw unavailable();
    }
    void reply.header("cache-control", "no-store");
    return this.extras.cancel(requestId, body.publicId, request.headers.cookie, query.lang);
  }

  @Get("media/:publicId/:mediaId/:variant")
  async media(
    @Req() request: FastifyRequest,
    @Param("publicId") publicId: string,
    @Param("mediaId") mediaId: string,
    @Param("variant") variant: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const parsed = variantSchema.safeParse(variant);
    if (!parsed.success) throw unavailable();
    try {
      assertUuid(mediaId);
    } catch {
      throw unavailable();
    }
    const { url, open } = await this.guides.mediaUrl(
      publicId,
      mediaId,
      parsed.data,
      request.headers.cookie,
    );
    // Media behind a stay session must never sit in a shared cache (spec 039).
    const cache = open ? "public, max-age=60" : "private, no-store";
    await reply.header("cache-control", cache).redirect(url, 302);
  }

  /** Exchanges a stay token for a device session (research R5). JSON only: no form posts. */
  @Post("stay-sessions")
  @HttpCode(200)
  @ExampleStayAllowed()
  async exchange(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body(new ZodValidationPipe(stayExchangeSchema)) body: StayExchangeBody,
  ): Promise<StayExchangeResponse> {
    const result = await this.sessions.exchange(
      body.token,
      guestIpKey(request),
      request.headers.cookie,
    );
    if (result.setCookie) void reply.header("set-cookie", result.setCookie);
    return result.body;
  }

  /**
   * Spec 040 FR-H01: the house link with Airbnb's confirmation code. The code travels in the body
   * only, never in a path. JSON only: no form posts.
   */
  @Post("stay-sessions/reservation")
  @HttpCode(200)
  @ExampleStayAllowed()
  async reservation(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body(new ZodValidationPipe(reservationExchangeSchema)) body: ReservationExchangeBody,
  ): Promise<ReservationExchangeResponse> {
    void reply.header("cache-control", "no-store");
    const result = await this.reservations.exchange(
      body.publicId,
      body.reference,
      guestIpKey(request),
      request.headers.cookie,
    );
    if (result.setCookie) void reply.header("set-cookie", result.setCookie);
    return result.body;
  }

  @Get("session")
  session(
    @Req() request: FastifyRequest,
    @Query(new ZodValidationPipe(guestSessionQuerySchema)) query: { publicId: string },
  ): Promise<GuestSession> {
    return this.sessions.session(query.publicId, request.headers.cookie);
  }

  @Post("reveals")
  @HttpCode(200)
  @ExampleStayAllowed()
  async reveal(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body(new ZodValidationPipe(guestRevealSchema)) body: GuestRevealBody,
  ): Promise<RevealResponse> {
    const value = await this.reveals.reveal(body.publicId, body.fieldId, request.headers.cookie);
    void reply.header("cache-control", "no-store").header("pragma", "no-cache");
    return { value };
  }

  /**
   * Spec 044 FR-C04: the session's own stay link, to share with the group. POST, so the guide
   * origin check applies and nothing caches it; the response holds the URL only and is never logged.
   * The public example stay may use it: its link is already public on the home page.
   */
  @Post("share-link")
  @HttpCode(200)
  @ExampleStayAllowed()
  async shareLink(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body(new ZodValidationPipe(guestShareLinkSchema)) body: GuestShareLinkBody,
  ): Promise<GuestShareLinkResponse> {
    void reply.header("cache-control", "no-store").header("pragma", "no-cache");
    return this.shareLinks.link(body.publicId, request.headers.cookie, guestIpKey(request));
  }

  @Post("verify")
  @HttpCode(204)
  @ExampleStayAllowed()
  async verify(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(guestVerifySchema)) body: GuestVerifyBody,
  ): Promise<void> {
    await this.verification.verify(
      body.publicId,
      body.code,
      request.headers.cookie,
      guestIpKey(request),
    );
  }

  @Post("opens")
  @HttpCode(204)
  @ExampleStayAllowed()
  async open(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(guestOpenSchema)) body: GuestOpenBody,
  ): Promise<void> {
    await this.opens.record(
      body.publicId,
      body.kind,
      request.headers["user-agent"],
      guestIpKey(request),
    );
  }
}
