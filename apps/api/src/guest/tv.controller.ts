import { Body, Controller, HttpCode, Post, Req, Res, UseInterceptors } from "@nestjs/common";
import { formatTvLink, normalizeTvLink } from "@guidesk/domain";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  tvLinkSchema,
  tvTicketExchangeSchema,
  type StayExchangeResponse,
  type TvLinkBody,
  type TvTicketExchangeBody,
  type TvView,
} from "@guidesk/contracts";
import { Public } from "../auth/public.decorator.js";
import { ApiProblem } from "../common/problem.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { ExampleStayAllowed } from "./example-stay.js";
import { guestIpKey, GuestInterceptor } from "./guest.interceptor.js";
import { GuestTv } from "./tv.service.js";

/**
 * The house's TV (spec 040 Part I). The guide server posts the link in a body, never in a path
 * (FR-I07), with the TV's cookie alone; `/t/` posts the QR's ticket like `/s/` posts its token.
 */
@Public()
@UseInterceptors(GuestInterceptor)
@Controller("v1/guest")
export class GuestTvController {
  constructor(private readonly tv: GuestTv) {}

  @Post("tv/view")
  @HttpCode(200)
  async view(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body(new ZodValidationPipe(tvLinkSchema)) body: TvLinkBody,
  ): Promise<TvView> {
    void reply.header("cache-control", "no-store");
    return this.tv.view(body.link, guestIpKey(request), request.headers.cookie);
  }

  /**
   * «Usar este televisor» (FR-I02): the TV page's form, answered with a 303 back to the page, which
   * then shows what happened (paired, the window closed, or five screens); an unknown link or the
   * limit shows there too. The only pairing of a page; a GET never pairs.
   */
  @Post("tv/pair")
  async pair(
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
    @Body() raw: unknown,
  ): Promise<void> {
    const parsed = tvLinkSchema.safeParse(raw);
    const normal = parsed.success ? normalizeTvLink(parsed.data.link) : null;
    void reply.header("cache-control", "no-store");
    if (normal) {
      try {
        const result = await this.tv.pair(normal, guestIpKey(request), request.headers.cookie);
        if (result.setCookie) void reply.header("set-cookie", result.setCookie);
      } catch (error) {
        if (!(error instanceof ApiProblem)) throw error;
      }
    }
    await reply.redirect(normal ? `/tv/${formatTvLink(normal)}` : "/tv/", 303);
  }

  @Post("tv/image")
  @HttpCode(200)
  async image(
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
    @Body(new ZodValidationPipe(tvLinkSchema)) body: TvLinkBody,
  ): Promise<void> {
    const result = await this.tv.image(body.link, guestIpKey(request), request.headers.cookie);
    if (result.setCookie) void reply.header("set-cookie", result.setCookie);
    await reply
      .header("cache-control", "no-store")
      .header("content-type", "image/png")
      .send(result.png);
  }

  /** The TV's QR (FR-I05): JSON only, like the stay link's exchange. */
  @Post("tv-tickets")
  @HttpCode(200)
  @ExampleStayAllowed()
  async exchange(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body(new ZodValidationPipe(tvTicketExchangeSchema)) body: TvTicketExchangeBody,
  ): Promise<StayExchangeResponse> {
    void reply.header("cache-control", "no-store");
    const result = await this.tv.exchange(body.ticket, guestIpKey(request), request.headers.cookie);
    if (result.setCookie) void reply.header("set-cookie", result.setCookie);
    return result.body;
  }
}
