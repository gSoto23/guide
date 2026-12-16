import {
  type ArgumentsHost,
  Catch,
  Controller,
  type ExceptionFilter,
  Get,
  HttpException,
  Inject,
  Logger,
  Param,
  Query,
  Redirect,
  Req,
  UseFilters,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { describeError } from "@guidesk/observability";
import { assertUuid } from "../common/ids.js";
import { ApiProblem } from "../common/problem.js";
import { API_CONFIG, type ApiConfig } from "../config/config.js";
import { CardsService } from "./cards.service.js";

/** «Plan» with the result only; the portal adds the person's language. */
function planPage(config: ApiConfig, result: "saved" | "failed"): string {
  return `${config.PORTAL_URL}/settings/plan?card=${result}`;
}

/** A person is at this address, so every problem, a lost session included, ends on «Plan» too. */
@Catch()
export class CardReturnFilter implements ExceptionFilter {
  private readonly logger = new Logger("CardReturn");

  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    if (!(exception instanceof HttpException)) this.logger.error(describeError(exception));
    void host
      .switchToHttp()
      .getResponse<FastifyReply>()
      .redirect(planPage(this.config, "failed"), 303);
  }
}

/**
 * `GET /v1/billing/card-return/:saveId` (spec 034b research R4): where the gateway sends the browser
 * back, with the card's token in the query. The API answers it, so the token never reaches the
 * portal's pages, and this address is never traced (`@guidesk/observability`).
 */
@Controller("v1/billing/card-return")
@UseFilters(CardReturnFilter)
export class CardReturnController {
  constructor(
    private readonly cards: CardsService,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  @Get(":saveId")
  @Redirect()
  async finish(
    @Req() request: FastifyRequest,
    @Param("saveId") saveId: string,
    @Query() query: Record<string, string | string[]>,
  ): Promise<{ url: string; statusCode: number }> {
    if (!request.auth) throw new ApiProblem(401, "unauthenticated");
    assertUuid(saveId);
    // A repeated parameter arrives as a list, which no gateway sends: its signature cannot match.
    const answer = Object.fromEntries(
      Object.entries(query).map(([name, value]) => [name, String(value)]),
    );
    const saved = await this.cards.finish(request.auth.user.id, saveId, answer);
    return { url: planPage(this.config, saved ? "saved" : "failed"), statusCode: 303 };
  }
}
