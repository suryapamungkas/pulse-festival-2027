import { Module } from "@nestjs/common";
import { BookingExpiryService } from "./booking-expiry.service";
import { BookingsController } from "./bookings.controller";
import { BookingsService } from "./bookings.service";

@Module({
  controllers: [BookingsController],
  providers: [BookingExpiryService, BookingsService],
  exports: [BookingsService, BookingExpiryService],
})
export class BookingsModule {}
