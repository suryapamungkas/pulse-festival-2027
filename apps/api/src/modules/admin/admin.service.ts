import { HttpStatus, Injectable } from "@nestjs/common";
import { BookingStatus, SeatStatus } from "@prisma/client";
import {
  ERROR_CODES,
  type AdminOrderRow,
  type CheckInInput,
  type CheckInResult,
  type CreateEventInput,
  type CreateSectionInput,
  type SalesAggregate,
  type UpdateEventInput,
  type UpdateSectionInput,
} from "@pulse/shared";
import { ApiException } from "@/common/api-exception";
import { getEnv } from "@/infra/env";
import { PrismaService } from "@/infra/prisma.service";
import { RedisService } from "@/infra/redis.service";
import { verifyTicket } from "@/infra/ticket-crypto";

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async listAllEvents() {
    const events = await this.prisma.event.findMany({
      orderBy: { startAt: "asc" },
      include: {
        sections: {
          include: {
            _count: { select: { seats: true } },
          },
        },
        _count: { select: { bookings: true } },
      },
    });

    return events.map((event) => ({
      id: event.id,
      slug: event.slug,
      title: event.title,
      venue: event.venue,
      startAt: event.startAt.toISOString(),
      endAt: event.endAt.toISOString(),
      description: event.description,
      bannerUrl: event.bannerUrl,
      published: event.published,
      bookingsCount: event._count.bookings,
      sections: event.sections.map((s) => ({
        id: s.id,
        eventId: s.eventId,
        name: s.name,
        price: s.price,
        color: s.color,
        totalSeats: s._count.seats,
      })),
    }));
  }

  async createEvent(input: CreateEventInput) {
    const existing = await this.prisma.event.findUnique({ where: { slug: input.slug } });
    if (existing) {
      throw new ApiException(
        ERROR_CODES.VALIDATION_FAILED,
        HttpStatus.CONFLICT,
        "Slug event sudah digunakan.",
      );
    }

    const event = await this.prisma.event.create({
      data: {
        slug: input.slug,
        title: input.title,
        venue: input.venue,
        startAt: new Date(input.startAt),
        endAt: new Date(input.endAt),
        description: input.description,
        bannerUrl: input.bannerUrl ?? "/images/event-banner.jpg",
        published: input.published ?? false,
      },
    });

    return {
      ...event,
      startAt: event.startAt.toISOString(),
      endAt: event.endAt.toISOString(),
    };
  }

  async updateEvent(id: string, input: UpdateEventInput) {
    const existing = await this.prisma.event.findUnique({ where: { id } });
    if (!existing) {
      throw new ApiException(ERROR_CODES.NOT_FOUND, HttpStatus.NOT_FOUND, "Event tidak ditemukan.");
    }

    const updated = await this.prisma.event.update({
      where: { id },
      data: {
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.venue !== undefined ? { venue: input.venue } : {}),
        ...(input.startAt !== undefined ? { startAt: new Date(input.startAt) } : {}),
        ...(input.endAt !== undefined ? { endAt: new Date(input.endAt) } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.bannerUrl !== undefined ? { bannerUrl: input.bannerUrl } : {}),
        ...(input.published !== undefined ? { published: input.published } : {}),
      },
    });

    return {
      ...updated,
      startAt: updated.startAt.toISOString(),
      endAt: updated.endAt.toISOString(),
    };
  }

  async deleteEvent(id: string) {
    const paidCount = await this.prisma.booking.count({
      where: { eventId: id, status: BookingStatus.PAID },
    });
    if (paidCount > 0) {
      throw new ApiException(
        ERROR_CODES.VALIDATION_FAILED,
        HttpStatus.CONFLICT,
        "Event yang sudah memiliki transaksi lunas tidak dapat dihapus.",
      );
    }

    await this.prisma.event.delete({ where: { id } });
    return { deleted: true, id };
  }

  async listEventSections(eventId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        sections: {
          orderBy: { price: "desc" },
          include: { _count: { select: { seats: true } } },
        },
      },
    });
    if (!event) {
      throw new ApiException(ERROR_CODES.NOT_FOUND, HttpStatus.NOT_FOUND, "Event tidak ditemukan.");
    }

    return {
      event: {
        id: event.id,
        title: event.title,
        slug: event.slug,
      },
      sections: event.sections.map((s) => ({
        id: s.id,
        eventId: s.eventId,
        name: s.name,
        price: s.price,
        color: s.color,
        totalSeats: s._count.seats,
      })),
    };
  }

  async createSection(eventId: string, input: CreateSectionInput) {
    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) {
      throw new ApiException(ERROR_CODES.NOT_FOUND, HttpStatus.NOT_FOUND, "Event tidak ditemukan.");
    }

    const section = await this.prisma.section.create({
      data: {
        eventId,
        name: input.name,
        price: input.price,
        color: input.color,
      },
    });

    const rows = input.rows ?? 4;
    const seatsPerRow = input.seatsPerRow ?? 15;
    const offsetX = input.offsetX ?? 160;
    const offsetY = input.offsetY ?? 740;
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

    const seatData: Array<{
      sectionId: string;
      row: string;
      number: number;
      x: number;
      y: number;
    }> = [];

    for (let r = 0; r < rows; r++) {
      const rowLabel =
        r < alphabet.length
          ? alphabet[r]!
          : `${alphabet[Math.floor(r / 26) - 1] ?? "A"}${alphabet[r % 26]!}`;
      for (let num = 1; num <= seatsPerRow; num++) {
        seatData.push({
          sectionId: section.id,
          row: rowLabel,
          number: num,
          x: offsetX + (num - 1) * 18,
          y: offsetY + r * 18,
        });
      }
    }

    if (seatData.length > 0) {
      await this.prisma.eventSeat.createMany({ data: seatData });
    }

    return {
      ...section,
      totalSeats: seatData.length,
    };
  }

  async updateSection(eventId: string, sectionId: string, input: UpdateSectionInput) {
    const section = await this.prisma.section.findFirst({
      where: { id: sectionId, eventId },
    });
    if (!section) {
      throw new ApiException(
        ERROR_CODES.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Section tidak ditemukan.",
      );
    }

    return this.prisma.section.update({
      where: { id: sectionId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.price !== undefined ? { price: input.price } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
      },
    });
  }

  async deleteSection(eventId: string, sectionId: string) {
    const section = await this.prisma.section.findFirst({
      where: { id: sectionId, eventId },
    });
    if (!section) {
      throw new ApiException(
        ERROR_CODES.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Section tidak ditemukan.",
      );
    }

    const soldSeats = await this.prisma.eventSeat.count({
      where: { sectionId, status: SeatStatus.SOLD },
    });
    if (soldSeats > 0) {
      throw new ApiException(
        ERROR_CODES.VALIDATION_FAILED,
        HttpStatus.CONFLICT,
        "Section dengan kursi terjual tidak dapat dihapus.",
      );
    }

    await this.prisma.section.delete({ where: { id: sectionId } });
    return { deleted: true, id: sectionId };
  }

  async getEventSales(eventId: string): Promise<SalesAggregate> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        sections: { orderBy: { price: "desc" } },
      },
    });

    if (!event) {
      throw new ApiException(ERROR_CODES.NOT_FOUND, HttpStatus.NOT_FOUND, "Event tidak ditemukan.");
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
      const hourLabel = new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
      }).format(booking.createdAt);
      const bucket = hourlyMap.get(hourLabel) ?? { revenue: 0, tickets: 0 };
      bucket.revenue += booking.total;
      bucket.tickets += booking.seats.length;
      hourlyMap.set(hourLabel, bucket);

      for (const bs of booking.seats) {
        const sec = sectionStats.get(bs.eventSeat.sectionId);
        if (sec) sec.revenue += bs.priceAtBook;
      }
    }

    return {
      eventId: event.id,
      eventTitle: event.title,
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
        "QR tiket ini bukan untuk event yang sedang dipindai.",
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
        include: {
          bookingSeat: {
            include: {
              booking: { include: { user: { select: { name: true } } } },
              eventSeat: { include: { section: { select: { name: true } } } },
            },
          },
        },
      });

      return {
        status: "VALID",
        message: "Tiket valid! Silakan persilakan pengunjung masuk.",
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
      include: {
        bookingSeat: {
          include: {
            booking: { include: { user: { select: { name: true } } } },
            eventSeat: { include: { section: { select: { name: true } } } },
          },
        },
      },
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
