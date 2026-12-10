import { Module } from "@nestjs/common";
import { BenefitsModule } from "../benefits/benefits.module.js";
import { GuestModule } from "../guest/guest.module.js";
import { GuestBookingsController } from "./guest-bookings.controller.js";
import { ProviderAccessGuard } from "../provider/access.guard.js";
import { ProviderModule } from "../provider/provider.module.js";
import { GuestBookingsService } from "./guest-bookings.service.js";
import { BookingLinkService } from "./link.service.js";
import { ProviderBookingsController } from "./provider-bookings.controller.js";
import { ProviderBookingsService } from "./provider-bookings.service.js";

/** WhatsApp bookings (spec 030): the guest's booking routes and the panel's «Reservas». */
@Module({
  imports: [BenefitsModule, GuestModule, ProviderModule],
  controllers: [GuestBookingsController, ProviderBookingsController],
  providers: [
    BookingLinkService,
    GuestBookingsService,
    ProviderAccessGuard,
    ProviderBookingsService,
  ],
})
export class BookingsModule {}
