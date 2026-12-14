import { Controller, Get, Param, Query } from "@nestjs/common";
import { Public } from "@/common/auth.decorators";
import { EventsService } from "./events.service";

@Controller()
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Public()
  @Get("server-time")
  getServerTime() {
    return { serverTime: new Date().toISOString() };
  }

  @Public()
  @Get("events")
  listEvents() {
    return this.eventsService.listPublishedEvents();
  }

  @Public()
  @Get("events/:slug")
  getEvent(@Param("slug") slug: string) {
    return this.eventsService.getEventBySlug(slug);
  }

  @Public()
  @Get("events/:id/seats")
  getEventSeats(@Param("id") id: string, @Query("sectionId") sectionId?: string) {
    return this.eventsService.getEventSeats(id, sectionId);
  }
}
