import { Body, Controller, Get, Post, Put, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  souvenirInputSchema,
  souvenirUpdateSchema,
  type SouvenirShop,
  type SouvenirList,
  type SouvenirView,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AdminRoute } from "./admin.guard.js";
import { staffCaller } from "./businesses.controller.js";
import { IdParam } from "./params.js";
import { SouvenirsService, type SouvenirInput } from "./souvenirs.service.js";
import { Idempotent } from "../common/idempotency.interceptor.js";

/** The souvenir catalog (spec 027 US5, contracts/api.md «Souvenirs»): /api/v1/admin/souvenirs. */
@Controller("v1/admin/souvenirs")
@AdminRoute()
export class SouvenirsController {
  constructor(private readonly souvenirs: SouvenirsService) {}

  @Get()
  list(): Promise<SouvenirList> {
    return this.souvenirs.list();
  }

  @Get("shops")
  shops(): Promise<SouvenirShop[]> {
    return this.souvenirs.shops();
  }

  @Post()
  @Idempotent()
  create(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(souvenirInputSchema)) body: SouvenirInput,
  ): Promise<SouvenirView> {
    return this.souvenirs.create(staffCaller(request), body);
  }

  @Put(":souvenirId")
  update(
    @Req() request: FastifyRequest,
    @IdParam("souvenirId") souvenirId: string,
    @Body(new ZodValidationPipe(souvenirUpdateSchema)) body: SouvenirInput & { revision: number },
  ): Promise<SouvenirView> {
    return this.souvenirs.update(staffCaller(request), souvenirId, body);
  }
}
