import { Module } from "@nestjs/common";
import { AccountsController } from "./accounts.controller.js";
import { AccountsService } from "./accounts.service.js";
import { AdminController } from "./admin.controller.js";
import { AdminGuard, AdminStepUpGuard } from "./admin.guard.js";
import { AccessesService } from "./accesses.service.js";
import { AdminLogService } from "./admin-log.service.js";
import { BusinessPartsController } from "./business-parts.controller.js";
import { BusinessesController } from "./businesses.controller.js";
import { BusinessesService } from "./businesses.service.js";
import { CollectionsController } from "./collections.controller.js";
import { CollectionsService } from "./collections.service.js";
import { NetworkImagesController } from "./images.controller.js";
import { NetworkImagesService } from "./images.service.js";
import { OffersService } from "./offers.service.js";
import { SettingsService } from "./settings.service.js";
import { SouvenirsController } from "./souvenirs.controller.js";
import { SouvenirsService } from "./souvenirs.service.js";

/** The Guidesk admin portal's API (specs 027 and 031): staff only, under /v1/admin. */
@Module({
  controllers: [
    AdminController,
    BusinessesController,
    BusinessPartsController,
    NetworkImagesController,
    SouvenirsController,
    AccountsController,
    CollectionsController,
  ],
  providers: [
    AdminGuard,
    AdminStepUpGuard,
    AdminLogService,
    BusinessesService,
    NetworkImagesService,
    OffersService,
    AccessesService,
    SouvenirsService,
    AccountsService,
    SettingsService,
    CollectionsService,
  ],
})
export class AdminModule {}
