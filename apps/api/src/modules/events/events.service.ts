import { HttpStatus, Injectable } from "@nestjs/common";
import { BookingStatus, SeatStatus } from "@prisma/client";
import {
  ERROR_CODES,
  SEAT_STATUS,
  type EventDetail,
  type EventSeatsSnapshot,
  type EventSummary,
  type SeatDisplayStatus,
  type SeatMapItem,
  type SectionSummary,
} from "@pulse/shared";
import { ApiException } from "@/common/api-exception";
import { PrismaService } from "@/infra/prisma.service";
import { RedisService } from "@/infra/redis.service";

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  private async getHeldSeatIds(eventId: string): Promise<Set<string>> {
    const [redisHeld, dbPending] = await Promise.all([
      this.redis.getHeldSeatIdsForEvent(eventId),
      this.prisma.bookingSeat.findMany({
        where: {
          isActive: true,
          booking: {
            eventId,
            status: BookingStatus.PENDING,
            expiresAt: { gt: new Date() },
          },
        },
        select: { eventSeatId: true },
      }),
    ]);

    const held = new Set<string>(redisHeld);
    for (const row of dbPending) {
      held.add(row.eventSeatId);
    }
    return held;
  }

  private async computeSectionsSummary(eventId: string): Promise<SectionSummary[]> {
    const [sections, seats, heldSet] = await Promise.all([
      this.prisma.section.findMany({
        where: { eventId },
        orderBy: { price: "desc" },
      }),
      this.prisma.eventSeat.findMany({
        where: { section: { eventId } },
        select: { id: true, sectionId: true, status: true },
      }),
      this.getHeldSeatIds(eventId),
    ]);

    const stats = new Map<
      string,
      { total: number; available: number; held: number; sold: number }
    >();
    for (const section of sections) {
      stats.set(section.id, { total: 0, available: 0, held: 0, sold: 0 });
    }

    for (const seat of seats) {
      const bucket = stats.get(seat.sectionId);
      if (!bucket) continue;
      bucket.total += 1;
      if (seat.status === SeatStatus.SOLD || seat.status === SeatStatus.BLOCKED) {
        bucket.sold += 1;
      } else if (heldSet.has(seat.id)) {
        bucket.held += 1;
      } else {
        bucket.available += 1;
      }
    }

    return sections.map((section) => {
      const bucket = stats.get(section.id) ?? { total: 0, available: 0, held: 0, sold: 0 };
      return {
        id: section.id,
        eventId: section.eventId,
        name: section.name,
        price: section.price,
        color: section.color,
        totalSeats: bucket.total,
        availableSeats: bucket.available,
        heldSeats: bucket.held,
        soldSeats: bucket.sold,
      };
    });
  }

  async listPublishedEvents(): Promise<EventSummary[]> {
    const events = await this.prisma.event.findMany({
      where: { published: true },
      orderBy: { startAt: "asc" },
    });

    const summaries = await Promise.all(
      events.map(async (event) => {
        const sections = await this.computeSectionsSummary(event.id);
        const prices = sections.map((s) => s.price);
        const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
        const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
        const totalSeats = sections.reduce((acc, s) => acc + s.totalSeats, 0);
        const remainingSeats = sections.reduce((acc, s) => acc + s.availableSeats, 0);

        return {
          id: event.id,
          slug: event.slug,
          title: event.title,
          venue: event.venue,
          startAt: event.startAt.toISOString(),
          endAt: event.endAt.toISOString(),
          description: event.description,
          bannerUrl: event.bannerUrl,
          published: event.published,
          minPrice,
          maxPrice,
          totalSeats,
          remainingSeats,
          sections,
        };
      }),
    );

    return summaries;
  }

  async getEventBySlug(slug: string): Promise<EventDetail> {
    const event = await this.prisma.event.findUnique({
      where: { slug },
      include: {
        artists: { orderBy: { order: "asc" } },
        schedules: { orderBy: [{ day: "asc" }, { startTime: "asc" }] },
        faqs: { orderBy: { order: "asc" } },
      },
    });

    if (!event || !event.published) {
      throw new ApiException(ERROR_CODES.NOT_FOUND, HttpStatus.NOT_FOUND, "Event tidak ditemukan.");
    }

    const sections = await this.computeSectionsSummary(event.id);
    const prices = sections.map((s) => s.price);
    const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
    const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
    const totalSeats = sections.reduce((acc, s) => acc + s.totalSeats, 0);
    const remainingSeats = sections.reduce((acc, s) => acc + s.availableSeats, 0);

    return {
      id: event.id,
      slug: event.slug,
      title: event.title,
      venue: event.venue,
      startAt: event.startAt.toISOString(),
      endAt: event.endAt.toISOString(),
      description: event.description,
      bannerUrl: event.bannerUrl,
      published: event.published,
      minPrice,
      maxPrice,
      totalSeats,
      remainingSeats,
      sections,
      artists: event.artists,
      schedules: event.schedules,
      faqs: event.faqs,
    };
  }

  async getEventSeats(eventId: string, sectionId?: string): Promise<EventSeatsSnapshot> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) {
      throw new ApiException(ERROR_CODES.NOT_FOUND, HttpStatus.NOT_FOUND, "Event tidak ditemukan.");
    }

    const [sections, rawSeats, heldSet] = await Promise.all([
      this.computeSectionsSummary(event.id),
      this.prisma.eventSeat.findMany({
        where: {
          section: { eventId: event.id },
          ...(sectionId ? { sectionId } : {}),
        },
        include: {
          section: { select: { name: true, color: true, price: true } },
        },
        orderBy: [{ sectionId: "asc" }, { row: "asc" }, { number: "asc" }],
      }),
      this.getHeldSeatIds(event.id),
    ]);

    const seats: SeatMapItem[] = rawSeats.map((seat) => {
      let status: SeatDisplayStatus = SEAT_STATUS.AVAILABLE;
      if (seat.status === SeatStatus.SOLD) status = SEAT_STATUS.SOLD;
      else if (seat.status === SeatStatus.BLOCKED) status = SEAT_STATUS.BLOCKED;
      else if (heldSet.has(seat.id)) status = SEAT_STATUS.HELD;

      return {
        id: seat.id,
        sectionId: seat.sectionId,
        sectionName: seat.section.name,
        sectionColor: seat.section.color,
        price: seat.section.price,
        row: seat.row,
        number: seat.number,
        x: seat.x,
        y: seat.y,
        status,
      };
    });

    return {
      eventId: event.id,
      eventSlug: event.slug,
      eventTitle: event.title,
      venue: event.venue,
      sections,
      seats,
      serverTime: new Date().toISOString(),
    };
  }
}
