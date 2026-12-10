import { Controller, Get, Header, HttpCode, Post, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import type { ProviderBusiness, ProviderMe } from "@guidesk/contracts";
import { ProviderAction } from "./access.guard.js";
import { providerCaller, providerUserId } from "./caller.js";
import { ProviderService } from "./provider.service.js";

/** The caller and the chosen business (spec 029 US1, contracts/provider-api.md). */
@Controller("v1/provider")
export class ProviderController {
  constructor(private readonly provider: ProviderService) {}

  @Get("me")
  @Header("Cache-Control", "no-store")
  me(@Req() request: FastifyRequest): Promise<ProviderMe> {
    return this.provider.me(providerUserId(request));
  }

  @Get("businesses/:businessId")
  @ProviderAction()
  @Header("Cache-Control", "no-store")
  business(@Req() request: FastifyRequest): Promise<ProviderBusiness> {
    return this.provider.business(providerCaller(request));
  }

  @Post("businesses/:businessId/welcome")
  @ProviderAction()
  @HttpCode(204)
  async welcome(): Promise<void> {
    await this.provider.welcome();
  }
}
