import { Controller, Get, Param } from "@nestjs/common";
import { CurrentUser, type AuthenticatedUser } from "@/common/auth.decorators";
import { TicketsService } from "./tickets.service";

@Controller("tickets")
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get("me")
  listMyTickets(@CurrentUser() user: AuthenticatedUser) {
    return this.ticketsService.listMyTickets(user.id);
  }

  @Get(":id/qr")
  getTicketQr(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.ticketsService.getTicketQr(id, user.id);
  }
}
