import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from "@nestjs/common";
import { checkInSchema, cursorQuerySchema, ROLES, type CheckInInput } from "@pulse/shared";
import { CurrentUser, Roles, type AuthenticatedUser } from "@/common/auth.decorators";
import { withMeta } from "@/common/response-transform.interceptor";
import { ZodValidationPipe } from "@/common/zod-validation.pipe";
import { AdminService } from "./admin.service";

@Controller("admin")
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Roles(ROLES.STAFF, ROLES.ADMIN)
  @Get("showtimes")
  listShowtimes() {
    return this.adminService.listShowtimes();
  }

  @Roles(ROLES.ADMIN)
  @Get("showtimes/:eventId/sales")
  getShowtimeSales(@Param("eventId") eventId: string) {
    return this.adminService.getShowtimeSales(eventId);
  }

  @Roles(ROLES.ADMIN)
  @Get("orders")
  async listOrders(
    @Query(new ZodValidationPipe(cursorQuerySchema))
    query: {
      cursor?: string;
      limit: number;
      status?: string;
      eventId?: string;
    },
  ) {
    const result = await this.adminService.listOrders(query);
    return withMeta(result.items, { nextCursor: result.nextCursor });
  }

  @Roles(ROLES.STAFF, ROLES.ADMIN)
  @Post("checkin")
  @HttpCode(HttpStatus.OK)
  checkIn(
    @CurrentUser() staff: AuthenticatedUser,
    @Body(new ZodValidationPipe(checkInSchema)) input: CheckInInput,
  ) {
    return this.adminService.checkInTicket(staff.id, input);
  }
}
