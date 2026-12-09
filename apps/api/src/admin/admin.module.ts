import { Module } from "@nestjs/common";
import { AdminController } from "./admin.controller.js";
import { AdminGuard } from "./admin.guard.js";
import { AdminLogService } from "./admin-log.service.js";

/** The Guidesk admin portal's API (spec 027): staff only, under /v1/admin. */
@Module({
  controllers: [AdminController],
  providers: [AdminGuard, AdminLogService],
})
export class AdminModule {}
