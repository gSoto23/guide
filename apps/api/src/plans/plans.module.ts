import { Module } from "@nestjs/common";
import { PhotosModule } from "../photos/photos.module.js";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { PlansController } from "./plans.controller.js";
import { PlansService } from "./plans.service.js";

/** Plan and limits for owners and admins (feature 011). */
@Module({
  imports: [TenancyModule, PhotosModule],
  controllers: [PlansController],
  providers: [PlansService],
  exports: [PlansService],
})
export class PlansModule {}
