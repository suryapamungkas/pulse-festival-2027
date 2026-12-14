import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { createBookingSchema, type CreateBookingInput } from "@pulse/shared";
import { CurrentUser, type AuthenticatedUser } from "@/common/auth.decorators";
import { ZodValidationPipe } from "@/common/zod-validation.pipe";
import { BookingsService } from "./bookings.service";

@Controller("bookings")
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  createBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createBookingSchema)) input: CreateBookingInput,
  ) {
    return this.bookingsService.createBooking(user.id, input);
  }

  @Get(":id")
  getBooking(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.bookingsService.getBooking(id, user.id, user.role);
  }

  @Delete(":id")
  cancelBooking(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.bookingsService.cancelBooking(id, user.id);
  }
}
