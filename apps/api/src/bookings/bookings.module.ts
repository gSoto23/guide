import { Module } from "@nestjs/common";
import { BenefitsModule } from "../benefits/benefits.module.js";
import { GuestModule } from "../guest/guest.module.js";
import { GuestBookingsController } from "./guest-bookings.controller.js";
import { GuestBookingsService } from "./guest-bookings.service.js";
import { BookingLinkService } from "./link.service.js";

/** WhatsApp bookings (spec 030): the guest's booking routes and the panel's «Reservas». */
@Module({
  imports: [BenefitsModule, GuestModule],
  controllers: [GuestBookingsController],
  providers: [BookingLinkService, GuestBookingsService],
})
export class BookingsModule {}
