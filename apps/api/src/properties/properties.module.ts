import { Module } from "@nestjs/common";
import { GuidesModule } from "../guides/guides.module.js";
import { MoneyModule } from "../money/money.module.js";
import { PhotosModule } from "../photos/photos.module.js";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { TimeZonesController } from "../time-zones/time-zones.controller.js";
import { PropertiesController } from "./properties.controller.js";
import { PropertiesService } from "./properties.service.js";
import { PropertyLimitService } from "./property-limit.service.js";
import { PropertyMonthController } from "./property-month.controller.js";
import { PropertyMonthService } from "./property-month.service.js";

/** Properties (feature 002): creation, confirmation, limits, remove, and restore. */
@Module({
  imports: [TenancyModule, PhotosModule, MoneyModule, GuidesModule],
  controllers: [PropertiesController, TimeZonesController, PropertyMonthController],
  providers: [PropertyLimitService, PropertiesService, PropertyMonthService],
  exports: [PropertyLimitService, PropertiesService],
})
export class PropertiesModule {}
