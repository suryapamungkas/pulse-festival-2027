import { Controller, Get, Param, Query, ServiceUnavailableException } from "@nestjs/common";
import { Public } from "@/common/auth.decorators";
import { PrismaService } from "@/infra/prisma.service";
import { RedisService } from "@/infra/redis.service";
import { EventsService } from "./events.service";

@Controller()
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get("health")
  async getHealth() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException("Database connection unavailable");
    }
    return {
      status: "ok",
      database: "up",
      redisDegraded: this.redis.isDegraded(),
      timestamp: new Date().toISOString(),
    };
  }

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
