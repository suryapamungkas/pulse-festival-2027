import { HttpStatus, Injectable } from "@nestjs/common";
import { BookingStatus, EventType, SeatStatus } from "@prisma/client";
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

  private aggregateSections(
    sections: Array<{ id: string; eventId: string; name: string; price: number; color: string }>,
    seats: Array<{ id: string; sectionId: string; status: SeatStatus }>,
    heldSet: Set<string>,
  ): SectionSummary[] {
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

  private buildEventSummary(
    event: {
      id: string;
      slug: string;
      title: string;
      venue: string;
      startAt: Date;
      endAt: Date;
      description: string;
      bannerUrl: string | null;
      published: boolean;
    },
    sections: SectionSummary[],
  ): EventSummary {
    let minPrice = sections.length > 0 ? Infinity : 0;
    let maxPrice = 0;
    let totalSeats = 0;
    let remainingSeats = 0;

    for (const sec of sections) {
      if (sec.price < minPrice) minPrice = sec.price;
      if (sec.price > maxPrice) maxPrice = sec.price;
      totalSeats += sec.totalSeats;
      remainingSeats += sec.availableSeats;
    }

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

    return this.aggregateSections(sections, seats, heldSet);
  }

  async listPublishedEvents(): Promise<EventSummary[]> {
    const events = await this.prisma.event.findMany({
      where: { published: true, type: EventType.CONCERT },
      orderBy: { startAt: "asc" },
    });

    return Promise.all(
      events.map(async (event) => {
        const sections = await this.computeSectionsSummary(event.id);
        return this.buildEventSummary(event, sections);
      }),
    );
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

    return {
      ...this.buildEventSummary(event, sections),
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

    // Single DB/Redis pass for section summaries and seats (avoids duplicate 2,040-seat query + Redis SCAN)
    const [sectionRows, rawSeats, heldSet] = await Promise.all([
      this.prisma.section.findMany({
        where: { eventId: event.id },
        orderBy: { price: "desc" },
      }),
      this.prisma.eventSeat.findMany({
        where: { section: { eventId: event.id } },
        orderBy: [{ sectionId: "asc" }, { row: "asc" }, { number: "asc" }],
      }),
      this.getHeldSeatIds(event.id),
    ]);

    const sectionById = new Map(sectionRows.map((s) => [s.id, s]));
    const sections = this.aggregateSections(sectionRows, rawSeats, heldSet);

    const filteredSeats = sectionId
      ? rawSeats.filter((seat) => seat.sectionId === sectionId)
      : rawSeats;

    const seats: SeatMapItem[] = filteredSeats.map((seat) => {
      const sec = sectionById.get(seat.sectionId);
      let status: SeatDisplayStatus = SEAT_STATUS.AVAILABLE;
      if (seat.status === SeatStatus.SOLD) status = SEAT_STATUS.SOLD;
      else if (seat.status === SeatStatus.BLOCKED) status = SEAT_STATUS.BLOCKED;
      else if (heldSet.has(seat.id)) status = SEAT_STATUS.HELD;

      return {
        id: seat.id,
        sectionId: seat.sectionId,
        sectionName: sec?.name ?? "",
        sectionColor: sec?.color ?? "",
        price: sec?.price ?? 0,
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
