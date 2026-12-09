import { Module } from "@nestjs/common";
import { AdminController } from "./admin.controller.js";
import { AdminGuard } from "./admin.guard.js";
import { AdminLogService } from "./admin-log.service.js";
import { BusinessesController } from "./businesses.controller.js";
import { BusinessesService } from "./businesses.service.js";
import { NetworkImagesController } from "./images.controller.js";
import { NetworkImagesService } from "./images.service.js";

/** The Guidesk admin portal's API (spec 027): staff only, under /v1/admin. */
@Module({
  controllers: [AdminController, BusinessesController, NetworkImagesController],
  providers: [AdminGuard, AdminLogService, BusinessesService, NetworkImagesService],
})
export class AdminModule {}
