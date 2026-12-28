import { Body, Controller, HttpCode, Logger, Post, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  mapLinkRequestSchema,
  type MapLinkRequestBody,
  type MapLinkResult,
} from "@guidesk/contracts";
import { isGoogleLinkWithoutPoint, isShortMapLink, readMapLink } from "@guidesk/domain";
import { ApiProblem } from "../common/problem.js";
import { RateLimitService } from "../common/rate-limit.service.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { LinkResolver } from "./link-resolver.js";

/** 30 a minute per member (contracts/api.md). */
const LINKS_PER_MINUTE = 30;

type Outcome =
  "coordinates" | "google" | "waze" | "short_link" | "without_point" | "not_understood";

/**
 * /api/v1/maps/link (spec 026 US2, FR-021, research R9): reads a pin from a pasted Google Maps or
 * Waze link or coordinates, with no billed map call. Outcomes are counted without the link.
 */
@Controller("v1/maps")
export class MapsController {
  private readonly logger = new Logger("MapsLink");

  constructor(
    private readonly resolver: LinkResolver,
    private readonly rateLimit: RateLimitService,
  ) {}

  @Post("link")
  @HttpCode(200)
  async link(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(mapLinkRequestSchema)) body: MapLinkRequestBody,
  ): Promise<MapLinkResult> {
    if (!request.auth) throw new ApiProblem(401, "unauthenticated");
    const limit = await this.rateLimit.consume(
      `maps-link:user:${request.auth.user.id}`,
      LINKS_PER_MINUTE,
      60,
    );
    if (!limit.allowed) {
      throw new ApiProblem(429, "rate_limited", undefined, {
        retryAfterSeconds: limit.retryAfterSeconds,
      });
    }
    let pin = readMapLink(body.text);
    let short = false;
    let target: string | null = null;
    if (!pin && isShortMapLink(body.text)) {
      short = true;
      target = await this.resolver.resolve(body.text.trim());
      pin = target ? readMapLink(target) : null;
    }
    if (pin) {
      this.count(short ? "short_link" : pin.source);
      return pin;
    }
    // Spec 044 FR-B05: a shared link whose redirect names a place but no point. No further
    // redirect and no billed lookup: the host taps the map instead.
    if (isGoogleLinkWithoutPoint(target ?? body.text)) {
      this.count("without_point");
      throw new ApiProblem(422, "link_without_point");
    }
    this.count("not_understood");
    throw new ApiProblem(422, "link_not_understood");
  }

  private count(outcome: Outcome): void {
    this.logger.log(JSON.stringify({ metric: "maps_link", outcome }));
  }
}
