import { Module } from "@nestjs/common";
import { AdminController } from "./admin.controller.js";
import { AdminGuard } from "./admin.guard.js";
import { AccessesService } from "./accesses.service.js";
import { AdminLogService } from "./admin-log.service.js";
import { BusinessPartsController } from "./business-parts.controller.js";
import { BusinessesController } from "./businesses.controller.js";
import { BusinessesService } from "./businesses.service.js";
import { NetworkImagesController } from "./images.controller.js";
import { NetworkImagesService } from "./images.service.js";
import { OffersService } from "./offers.service.js";

/** The Guidesk admin portal's API (spec 027): staff only, under /v1/admin. */
@Module({
  controllers: [
    AdminController,
    BusinessesController,
    BusinessPartsController,
    NetworkImagesController,
  ],
  providers: [
    AdminGuard,
    AdminLogService,
    BusinessesService,
    NetworkImagesService,
    OffersService,
    AccessesService,
  ],
})
export class AdminModule {}
