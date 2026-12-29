import { Module } from "@nestjs/common";
import { BenefitsModule } from "../benefits/benefits.module.js";
import { GuidesModule } from "../guides/guides.module.js";
import { LockedFieldsModule } from "../locked-fields/locked-fields.module.js";
import { TenancyModule } from "../tenancy/tenancy.module.js";
import { GuestExtrasService } from "./extras.service.js";
import { GuestContext } from "./guest-context.js";
import { GuestGuideService } from "./guest-guide.service.js";
import { GuidePreviewController } from "./guide-preview.controller.js";
import { GuidePreviewService } from "./guide-preview.service.js";
import { GuestBenefitsController } from "./benefits.controller.js";
import { GuestController } from "./guest.controller.js";
import { GuestInterceptor } from "./guest.interceptor.js";
import { GuestOpens } from "./opens.service.js";
import { GuestReservations } from "./reservations.service.js";
import { GuestReveals } from "./reveals.service.js";
import { GuestShareLinks } from "./share-link.service.js";
import { GuestSessions } from "./sessions.service.js";
import { GuestStays } from "./stays.service.js";
import { StayLinkSecrets } from "./stay-link-secrets.js";
import { GuestTvController } from "./tv.controller.js";
import { GuestTv } from "./tv.service.js";
import { GuestVerification } from "./verification.service.js";

/** The guest guide's public routes (feature 004 research R1, R12). */
@Module({
  imports: [TenancyModule, GuidesModule, LockedFieldsModule, BenefitsModule],
  controllers: [
    GuestController,
    GuestBenefitsController,
    GuidePreviewController,
    GuestTvController,
  ],
  providers: [
    GuestContext,
    GuestGuideService,
    GuidePreviewService,
    GuestInterceptor,
    GuestReservations,
    GuestReveals,
    GuestShareLinks,
    GuestSessions,
    GuestStays,
    StayLinkSecrets,
    GuestTv,
    GuestVerification,
    GuestOpens,
    GuestExtrasService,
  ],
  exports: [
    GuestContext,
    GuestInterceptor,
    GuestSessions,
    GuestStays,
    StayLinkSecrets,
    // Spec 047: the staff guide view in Admin builds the guest page as the preview does.
    GuidePreviewService,
  ],
})
export class GuestModule {}
