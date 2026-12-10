import { Body, Controller, Get, Header, Patch, Post, Query, Req, Res } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  providerCorrectionSchema,
  providerDaySchema,
  providerInvoicePhotoSchema,
  providerPurchaseSchema,
  type ProviderCorrectionBody,
  type ProviderInvoicePhotoBody,
  type ProviderInvoiceUpload,
  type ProviderPurchaseBody,
  type ProviderPurchases,
  type ProviderPurchaseView,
} from "@guidesk/contracts";
import { IdParam } from "../admin/params.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { ProviderAction } from "./access.guard.js";
import { providerCaller } from "./caller.js";
import { ProviderInvoicePhotosService } from "./invoice-photos.service.js";
import { ProviderPurchasesService } from "./purchases.service.js";

/** Invoice photos and purchases (spec 029 US3, contracts/provider-api.md). Nothing is cached. */
@Controller("v1/provider/businesses/:businessId")
export class ProviderPurchasesController {
  constructor(
    private readonly photos: ProviderInvoicePhotosService,
    private readonly purchases: ProviderPurchasesService,
  ) {}

  @Post("invoice-photos")
  @ProviderAction()
  @Header("Cache-Control", "no-store")
  createPhoto(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(providerInvoicePhotoSchema)) body: ProviderInvoicePhotoBody,
  ): Promise<ProviderInvoiceUpload> {
    return this.photos.create(providerCaller(request), body);
  }

  @Post("purchases")
  @ProviderAction()
  @Header("Cache-Control", "no-store")
  async register(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body(new ZodValidationPipe(providerPurchaseSchema)) body: ProviderPurchaseBody,
  ): Promise<ProviderPurchaseView> {
    const { created, view } = await this.purchases.register(providerCaller(request), body);
    void reply.code(created ? 201 : 200);
    return view;
  }

  @Get("purchases")
  @ProviderAction()
  @Header("Cache-Control", "no-store")
  list(
    @Req() request: FastifyRequest,
    @Query(new ZodValidationPipe(providerDaySchema)) query: { day?: string },
  ): Promise<ProviderPurchases> {
    return this.purchases.list(providerCaller(request), query.day);
  }

  @Patch("purchases/:purchaseId")
  @ProviderAction()
  @Header("Cache-Control", "no-store")
  correct(
    @Req() request: FastifyRequest,
    @IdParam("purchaseId") purchaseId: string,
    @Body(new ZodValidationPipe(providerCorrectionSchema)) body: ProviderCorrectionBody,
  ): Promise<ProviderPurchaseView> {
    return this.purchases.correct(providerCaller(request), purchaseId, body);
  }

  @Post("purchases/:purchaseId/cancel")
  @ProviderAction()
  @Header("Cache-Control", "no-store")
  async cancel(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @IdParam("purchaseId") purchaseId: string,
  ): Promise<ProviderPurchaseView> {
    const view = await this.purchases.cancel(providerCaller(request), purchaseId);
    void reply.code(200);
    return view;
  }

  @Get("purchases/:purchaseId/invoice")
  @ProviderAction()
  async invoice(
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
    @IdParam("purchaseId") purchaseId: string,
  ): Promise<void> {
    const url = await this.purchases.invoiceUrl(providerCaller(request), purchaseId);
    await reply.header("cache-control", "no-store").redirect(url, 302);
  }
}
