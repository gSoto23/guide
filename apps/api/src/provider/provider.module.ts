import { Module } from "@nestjs/common";
import { ProviderAccessGuard } from "./access.guard.js";
import { ProviderCodesService } from "./codes.service.js";
import { ProviderLimitsService } from "./limits.service.js";
import { ProviderController } from "./provider.controller.js";
import { ProviderService } from "./provider.service.js";
import { ProviderValidationsController } from "./validations.controller.js";
import { ProviderValidationsService } from "./validations.service.js";

/** The provider panel's API (spec 029): business accesses, under /v1/provider. */
@Module({
  controllers: [ProviderController, ProviderValidationsController],
  providers: [
    ProviderAccessGuard,
    ProviderCodesService,
    ProviderLimitsService,
    ProviderService,
    ProviderValidationsService,
  ],
})
export class ProviderModule {}
