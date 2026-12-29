import { Module } from "@nestjs/common";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { AccountsController } from "./accounts.controller.js";
import { AccountsService } from "./accounts.service.js";
import { AdminController } from "./admin.controller.js";
import { SupportAccessController } from "./support-access.controller.js";
import { SupportAccessService } from "./support-access.service.js";
import { AdminGuard, AdminStepUpGuard, MasterGuard } from "./admin.guard.js";
import { AccessesService } from "./accesses.service.js";
import { AdminLogService } from "./admin-log.service.js";
import { AuditController } from "./audit.controller.js";
import { AuditService } from "./audit.service.js";
import { BankList } from "./bank-list.js";
import { BusinessPartsController } from "./business-parts.controller.js";
import { BusinessesController } from "./businesses.controller.js";
import { BusinessesService } from "./businesses.service.js";
import { CollectionsController } from "./collections.controller.js";
import { ChargesService } from "./charges.service.js";
import { CollectionsService } from "./collections.service.js";
import { NetworkImagesController } from "./images.controller.js";
import { NetworkImagesService } from "./images.service.js";
import { OffersService } from "./offers.service.js";
import { PayoutsController } from "./payouts.controller.js";
import { PayoutsService } from "./payouts.service.js";
import { PurchasesAuditController } from "./purchases-audit.controller.js";
import { PurchasesAuditService } from "./purchases-audit.service.js";
import { RedemptionsAuditController } from "./redemptions-audit.controller.js";
import { RedemptionsAuditService } from "./redemptions-audit.service.js";
import { SettingsService } from "./settings.service.js";
import { StaffChangesService } from "./staff-changes.service.js";
import { StaffUsersController } from "./staff-users.controller.js";
import { StaffUsersService } from "./staff-users.service.js";
import { GuestModule } from "../guest/guest.module.js";
import { PhotosModule } from "../photos/photos.module.js";
import { SouvenirsController } from "./souvenirs.controller.js";
import { SouvenirsService } from "./souvenirs.service.js";
import { SummaryController } from "./summary.controller.js";
import { SummaryService } from "./summary.service.js";

/** The Guidesk admin portal's API (specs 027, 031, 033, 033b and 039): staff only, under /v1/admin. */
@Module({
  imports: [TenancyModule, PhotosModule, GuestModule],
  controllers: [
    AdminController,
    SupportAccessController,
    BusinessesController,
    BusinessPartsController,
    NetworkImagesController,
    SouvenirsController,
    AccountsController,
    CollectionsController,
    PayoutsController,
    SummaryController,
    AuditController,
    PurchasesAuditController,
    RedemptionsAuditController,
    StaffUsersController,
  ],
  providers: [
    AdminGuard,
    SupportAccessService,
    AdminStepUpGuard,
    MasterGuard,
    AdminLogService,
    BusinessesService,
    NetworkImagesService,
    OffersService,
    AccessesService,
    SouvenirsService,
    AccountsService,
    ChargesService,
    SettingsService,
    CollectionsService,
    PayoutsService,
    BankList,
    SummaryService,
    AuditService,
    PurchasesAuditService,
    RedemptionsAuditService,
    StaffChangesService,
    StaffUsersService,
  ],
})
export class AdminModule {}
