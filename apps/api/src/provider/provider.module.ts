import { Module } from "@nestjs/common";
import { ProviderAccessGuard } from "./access.guard.js";
import { ProviderCodesService } from "./codes.service.js";
import { ProviderInvoicePhotosService } from "./invoice-photos.service.js";
import { ProviderLimitsService } from "./limits.service.js";
import { ProviderController } from "./provider.controller.js";
import { ProviderService } from "./provider.service.js";
import { ProviderPurchasesController } from "./purchases.controller.js";
import { ProviderPurchasesService } from "./purchases.service.js";
import { ProviderRedemptionsController } from "./redemptions.controller.js";
import { ProviderRedemptionsService } from "./redemptions.service.js";
import { ProviderStatementController } from "./statement.controller.js";
import { ProviderStatementService } from "./statement.service.js";
import { ProviderValidationsController } from "./validations.controller.js";
import { ProviderValidationsService } from "./validations.service.js";

/** The provider panel's API (spec 029): business accesses, under /v1/provider. */
@Module({
  controllers: [
    ProviderController,
    ProviderValidationsController,
    ProviderPurchasesController,
    ProviderRedemptionsController,
    ProviderStatementController,
  ],
  providers: [
    ProviderAccessGuard,
    ProviderCodesService,
    ProviderInvoicePhotosService,
    ProviderLimitsService,
    ProviderPurchasesService,
    ProviderRedemptionsService,
    ProviderService,
    ProviderStatementService,
    ProviderValidationsService,
  ],
  // Spec 030: «Vinieron: registrar» records its validation here (BookingsModule).
  exports: [ProviderValidationsService],
})
export class ProviderModule {}
