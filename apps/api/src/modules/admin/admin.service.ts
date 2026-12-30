import { HttpStatus, Injectable } from "@nestjs/common";
import { BookingStatus, SeatStatus } from "@prisma/client";
import {
  ERROR_CODES,
  formatWibTime,
  toWibDateKey,
  type AdminOrderRow,
  type AdminShowtimeItem,
  type CheckInInput,
  type CheckInResult,
  type SalesAggregate,
} from "@pulse/shared";
import { ApiException } from "@/common/api-exception";
import { getEnv } from "@/infra/env";
import { PrismaService } from "@/infra/prisma.service";
import { RedisService } from "@/infra/redis.service";
import { verifyTicket } from "@/infra/ticket-crypto";
import {
  mapPrismaAgeRating,
  mapPrismaCity,
  mapPrismaDayType,
  mapPrismaStudioType,
} from "@/modules/cinema/cinema-mappers";

const WIB_HOUR_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
});

const TICKET_CHECKIN_INCLUDE = {
  bookingSeat: {
    include: {
      booking: { include: { user: { select: { name: true } } } },
      eventSeat: { include: { section: { select: { name: true } } } },
    },
  },
} as const;

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async listShowtimes(): Promise<AdminShowtimeItem[]> {
    const showtimes = await this.prisma.showtime.findMany({
      orderBy: [{ startAt: "asc" }, { studio: { cinema: { city: "asc" } } }],
      include: {
        movie: true,
        studio: { include: { cinema: true } },
        event: {
          include: {
            _count: { select: { bookings: true } },
          },
        },
      },
    });

    const eventIds = showtimes.map((st) => st.eventId);
    const [sectionsRaw, groupedSeats] =
      eventIds.length > 0
        ? await Promise.all([
            this.prisma.section.findMany({
              where: { eventId: { in: eventIds } },
              select: { id: true, eventId: true },
            }),
            this.prisma.eventSeat.groupBy({
              by: ["sectionId", "status"],
              where: { section: { eventId: { in: eventIds } } },
              _count: { _all: true },
            }),
          ])
        : [[], []];

    const sectionToEvent = new Map(sectionsRaw.map((sec) => [sec.id, sec.eventId]));
    const seatStats = new Map<string, { total: number; sold: number }>();
    for (const group of groupedSeats) {
      const evId = sectionToEvent.get(group.sectionId);
      if (!evId) continue;
      const bucket = seatStats.get(evId) ?? { total: 0, sold: 0 };
      const count = group._count._all;
      bucket.total += count;
      if (group.status === SeatStatus.SOLD) bucket.sold += count;
      seatStats.set(evId, bucket);
    }

    return showtimes.map((st) => {
      const stats = seatStats.get(st.eventId) ?? { total: 0, sold: 0 };
      return {
        id: st.id,
        eventId: st.eventId,
        movieTitle: st.movie.title,
        ageRating: mapPrismaAgeRating(st.movie.ageRating),
        cinemaName: st.studio.cinema.name,
        city: mapPrismaCity(st.studio.cinema.city),
        studioName: st.studio.name,
        studioType: mapPrismaStudioType(st.studio.studioType),
        startAt: st.startAt.toISOString(),
        dateWib: toWibDateKey(st.startAt),
        timeWib: formatWibTime(st.startAt),
        dayType: mapPrismaDayType(st.dayType),
        totalSeats: stats.total,
        soldSeats: stats.sold,
        bookingsCount: st.event._count.bookings,
      };
    });
  }

  async getShowtimeSales(eventId: string): Promise<SalesAggregate> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        showtime: {
          include: {
            movie: true,
            studio: { include: { cinema: true } },
          },
        },
        sections: { orderBy: { price: "desc" } },
      },
    });

    if (!event) {
      throw new ApiException(
        ERROR_CODES.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Jadwal tayang tidak ditemukan.",
      );
    }

    const [paidBookings, seats, heldSet, checkedInCount] = await Promise.all([
      this.prisma.booking.findMany({
        where: { eventId, status: BookingStatus.PAID },
        include: {
          seats: { include: { eventSeat: { select: { sectionId: true } } } },
        },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.eventSeat.findMany({
        where: { section: { eventId } },
        select: { id: true, sectionId: true, status: true },
      }),
      this.redis.getHeldSeatIdsForEvent(eventId),
      this.prisma.ticket.count({
        where: {
          checkedInAt: { not: null },
          bookingSeat: { booking: { eventId } },
        },
      }),
    ]);

    const sectionStats = new Map<
      string,
      { total: number; sold: number; held: number; revenue: number }
    >();
    for (const section of event.sections) {
      sectionStats.set(section.id, { total: 0, sold: 0, held: 0, revenue: 0 });
    }

    for (const seat of seats) {
      const s = sectionStats.get(seat.sectionId);
      if (!s) continue;
      s.total += 1;
      if (seat.status === SeatStatus.SOLD) s.sold += 1;
      else if (heldSet.has(seat.id)) s.held += 1;
    }

    let totalRevenue = 0;
    let totalTicketsSold = 0;
    const hourlyMap = new Map<string, { revenue: number; tickets: number }>();

    for (const booking of paidBookings) {
      totalRevenue += booking.total;
      totalTicketsSold += booking.seats.length;
      const hourLabel = WIB_HOUR_FORMATTER.format(booking.createdAt);
      const bucket = hourlyMap.get(hourLabel) ?? { revenue: 0, tickets: 0 };
      bucket.revenue += booking.total;
      bucket.tickets += booking.seats.length;
      hourlyMap.set(hourLabel, bucket);

      for (const bs of booking.seats) {
        const sec = sectionStats.get(bs.eventSeat.sectionId);
        if (sec) sec.revenue += bs.priceAtBook;
      }
    }

    const displayTitle = event.showtime
      ? `${event.showtime.movie.title} · ${event.showtime.studio.cinema.name} (${event.showtime.studio.name} · ${formatWibTime(event.showtime.startAt)})`
      : event.title;

    return {
      eventId: event.id,
      eventTitle: displayTitle,
      totalRevenue,
      totalPaidBookings: paidBookings.length,
      totalTicketsSold,
      totalCheckedIn: checkedInCount,
      totalSeats: seats.length,
      redisDegraded: this.redis.isDegraded(),
      sections: event.sections.map((section) => {
        const s = sectionStats.get(section.id) ?? { total: 0, sold: 0, held: 0, revenue: 0 };
        return {
          sectionId: section.id,
          name: section.name,
          color: section.color,
          price: section.price,
          totalSeats: s.total,
          soldSeats: s.sold,
          heldSeats: s.held,
          revenue: s.revenue,
        };
      }),
      hourlyRevenue: Array.from(hourlyMap.entries()).map(([label, v]) => ({
        label,
        revenue: v.revenue,
        tickets: v.tickets,
      })),
    };
  }

  async listOrders(params: {
    cursor?: string;
    limit: number;
    status?: string;
    eventId?: string;
  }): Promise<{ items: AdminOrderRow[]; nextCursor: string | null }> {
    const where: { status?: BookingStatus; eventId?: string } = {};
    if (params.status && Object.values(BookingStatus).includes(params.status as BookingStatus)) {
      where.status = params.status as BookingStatus;
    }
    if (params.eventId) {
      where.eventId = params.eventId;
    }

    const bookings = await this.prisma.booking.findMany({
      where,
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true } },
        event: { select: { id: true, title: true, slug: true } },
        payment: { select: { status: true, midtransOrderId: true } },
        _count: { select: { seats: true } },
      },
    });

    const hasMore = bookings.length > params.limit;
    const sliced = hasMore ? bookings.slice(0, params.limit) : bookings;
    const nextCursor = hasMore ? (sliced[sliced.length - 1]?.id ?? null) : null;

    return {
      items: sliced.map((b) => ({
        id: b.id,
        status: b.status,
        total: b.total,
        createdAt: b.createdAt.toISOString(),
        expiresAt: b.expiresAt.toISOString(),
        user: b.user,
        event: b.event,
        seatCount: b._count.seats,
        paymentStatus: b.payment?.status ?? null,
        midtransOrderId: b.payment?.midtransOrderId ?? null,
      })),
      nextCursor,
    };
  }

  // Atomic check-in per AGENTS.md 14.2 & 14.3
  async checkInTicket(staffId: string, input: CheckInInput): Promise<CheckInResult> {
    const env = getEnv();
    const verified = verifyTicket(
      input.token,
      env.QR_SIGNING_SECRET,
      env.QR_SIGNING_SECRET_PREVIOUS,
    );

    if (!verified) {
      throw new ApiException(
        ERROR_CODES.INVALID_SIGNATURE,
        HttpStatus.UNAUTHORIZED,
        "QR tidak valid atau tanda tangan kriptografi rusak.",
      );
    }

    if (verified.eventId !== input.eventId) {
      throw new ApiException(
        ERROR_CODES.INVALID_SIGNATURE,
        HttpStatus.UNAUTHORIZED,
        "QR tiket ini bukan untuk jadwal tayang yang sedang dipindai.",
      );
    }

    const updated = await this.prisma.$queryRaw<Array<{ id: string; checkedInAt: Date }>>`
      UPDATE "Ticket"
      SET "checkedInAt" = now(), "checkedInBy" = ${staffId}
      WHERE id = ${verified.ticketId} AND "checkedInAt" IS NULL
      RETURNING id, "checkedInAt"
    `;

    if (updated.length === 1) {
      const detail = await this.prisma.ticket.findUnique({
        where: { id: verified.ticketId },
        include: TICKET_CHECKIN_INCLUDE,
      });

      return {
        status: "VALID",
        message: "Tiket valid! Silakan persilakan penonton masuk studio.",
        ticketId: verified.ticketId,
        holderName: detail?.bookingSeat.booking.user.name,
        sectionName: detail?.bookingSeat.eventSeat.section.name,
        seatLabel: detail
          ? `${detail.bookingSeat.eventSeat.row}${detail.bookingSeat.eventSeat.number}`
          : undefined,
        checkedInAt: updated[0]!.checkedInAt.toISOString(),
      };
    }

    // 0 rows updated -> distinguish ALREADY_USED vs NOT_FOUND
    const existing = await this.prisma.ticket.findUnique({
      where: { id: verified.ticketId },
      include: TICKET_CHECKIN_INCLUDE,
    });

    if (existing) {
      throw new ApiException(
        ERROR_CODES.TICKET_ALREADY_USED,
        HttpStatus.CONFLICT,
        "Tiket sudah pernah digunakan untuk check-in.",
        {
          ticketId: existing.id,
          holderName: existing.bookingSeat.booking.user.name,
          sectionName: existing.bookingSeat.eventSeat.section.name,
          seatLabel: `${existing.bookingSeat.eventSeat.row}${existing.bookingSeat.eventSeat.number}`,
          checkedInAt: existing.checkedInAt?.toISOString() ?? null,
        },
      );
    }

    throw new ApiException(
      ERROR_CODES.NOT_FOUND,
      HttpStatus.NOT_FOUND,
      "Data tiket tidak ditemukan di database.",
    );
  }
}
