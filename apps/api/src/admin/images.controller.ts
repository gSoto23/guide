import { Body, Controller, Delete, Get, HttpCode, Post, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  imageCreateSchema,
  type NetworkImageUpload,
  type NetworkImageView,
} from "@guidesk/contracts";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { AdminRoute } from "./admin.guard.js";
import { staffCaller } from "./caller.js";
import { IdParam } from "./params.js";
import { NetworkImagesService } from "./images.service.js";

/** /api/v1/admin/images: staff photos of businesses and souvenirs (spec 027 contracts/api.md). */
@Controller("v1/admin/images")
@AdminRoute()
export class NetworkImagesController {
  constructor(private readonly images: NetworkImagesService) {}

  @Post()
  create(
    @Req() request: FastifyRequest,
    @Body(new ZodValidationPipe(imageCreateSchema))
    body: { businessId?: string; contentType: string; size: number },
  ): Promise<NetworkImageUpload> {
    return this.images.create(staffCaller(request).userId, body);
  }

  @Post(":imageId/complete")
  @HttpCode(200)
  complete(@IdParam("imageId") imageId: string): Promise<NetworkImageView> {
    return this.images.complete(imageId);
  }

  @Get(":imageId")
  view(@IdParam("imageId") imageId: string): Promise<NetworkImageView> {
    return this.images.view(imageId);
  }

  @Delete(":imageId")
  @HttpCode(204)
  async remove(@Req() request: FastifyRequest, @IdParam("imageId") imageId: string): Promise<void> {
    await this.images.remove(staffCaller(request).userId, imageId);
  }
}
