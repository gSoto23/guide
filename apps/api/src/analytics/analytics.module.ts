import { Module } from "@nestjs/common";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { AnalyticsController } from "./analytics.controller.js";
import { AnalyticsService } from "./analytics.service.js";
import { NetworkAnalyticsReader } from "./network-analytics.reader.js";

/** Analytics for members (feature 010, H13 in spec 032c). */
@Module({
  imports: [TenancyModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsService, NetworkAnalyticsReader],
})
export class AnalyticsModule {}
