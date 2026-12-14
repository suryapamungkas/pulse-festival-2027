import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import {
  checkInSchema,
  createEventSchema,
  createSectionSchema,
  cursorQuerySchema,
  ROLES,
  updateEventSchema,
  updateSectionSchema,
  type CheckInInput,
  type CreateEventInput,
  type CreateSectionInput,
  type UpdateEventInput,
  type UpdateSectionInput,
} from "@pulse/shared";
import { CurrentUser, Roles, type AuthenticatedUser } from "@/common/auth.decorators";
import { withMeta } from "@/common/response-transform.interceptor";
import { ZodValidationPipe } from "@/common/zod-validation.pipe";
import { AdminService } from "./admin.service";

@Controller("admin")
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Roles(ROLES.ADMIN)
  @Get("events")
  listEvents() {
    return this.adminService.listAllEvents();
  }

  @Roles(ROLES.ADMIN)
  @Post("events")
  @HttpCode(HttpStatus.CREATED)
  createEvent(@Body(new ZodValidationPipe(createEventSchema)) input: CreateEventInput) {
    return this.adminService.createEvent(input);
  }

  @Roles(ROLES.ADMIN)
  @Patch("events/:id")
  updateEvent(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(updateEventSchema)) input: UpdateEventInput,
  ) {
    return this.adminService.updateEvent(id, input);
  }

  @Roles(ROLES.ADMIN)
  @Delete("events/:id")
  deleteEvent(@Param("id") id: string) {
    return this.adminService.deleteEvent(id);
  }

  @Roles(ROLES.ADMIN)
  @Get("events/:id/sections")
  listSections(@Param("id") id: string) {
    return this.adminService.listEventSections(id);
  }

  @Roles(ROLES.ADMIN)
  @Post("events/:id/sections")
  @HttpCode(HttpStatus.CREATED)
  createSection(
    @Param("id") eventId: string,
    @Body(new ZodValidationPipe(createSectionSchema)) input: CreateSectionInput,
  ) {
    return this.adminService.createSection(eventId, input);
  }

  @Roles(ROLES.ADMIN)
  @Patch("events/:id/sections/:sid")
  updateSection(
    @Param("id") eventId: string,
    @Param("sid") sectionId: string,
    @Body(new ZodValidationPipe(updateSectionSchema)) input: UpdateSectionInput,
  ) {
    return this.adminService.updateSection(eventId, sectionId, input);
  }

  @Roles(ROLES.ADMIN)
  @Delete("events/:id/sections/:sid")
  deleteSection(@Param("id") eventId: string, @Param("sid") sectionId: string) {
    return this.adminService.deleteSection(eventId, sectionId);
  }

  @Roles(ROLES.ADMIN)
  @Get("events/:id/sales")
  getSales(@Param("id") eventId: string) {
    return this.adminService.getEventSales(eventId);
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
