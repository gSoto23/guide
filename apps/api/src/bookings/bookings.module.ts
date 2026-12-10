import { Module } from "@nestjs/common";
import { BookingLinkService } from "./link.service.js";

/** WhatsApp bookings (spec 030): the guest's booking routes and the panel's «Reservas». */
@Module({
  providers: [BookingLinkService],
})
export class BookingsModule {}
