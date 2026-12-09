import { Module } from "@nestjs/common";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { BenefitsHostController } from "./benefits-host.controller.js";
import { BenefitsHostService } from "./benefits-host.service.js";
import { BenefitsReadService } from "./benefits-read.service.js";
import { MissingReportsService } from "./missing-reports.service.js";

/** Guidesk Benefits (spec 028): the guest reads, missing-purchase reports and the host's codes. */
@Module({
  imports: [TenancyModule],
  controllers: [BenefitsHostController],
  providers: [BenefitsReadService, BenefitsHostService, MissingReportsService],
  exports: [BenefitsReadService, BenefitsHostService, MissingReportsService],
})
export class BenefitsModule {}
