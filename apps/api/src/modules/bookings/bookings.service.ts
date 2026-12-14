import { HttpStatus, Injectable, OnModuleInit } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { BookingStatus, Prisma, Role, SeatStatus } from "@prisma/client";
import {
  calculateSeatsTotal,
  ERROR_CODES,
  type BookingDetail,
  type CreateBookingInput,
} from "@pulse/shared";
import { ApiException } from "@/common/api-exception";
import { getEnv } from "@/infra/env";
import { logger } from "@/infra/logger";
import { PrismaService } from "@/infra/prisma.service";
import { RedisService } from "@/infra/redis.service";
import { RealtimeGateway } from "@/modules/realtime/realtime.gateway";
import { BookingExpiryService } from "./booking-expiry.service";

@Injectable()
export class BookingsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly realtime: RealtimeGateway,
    private readonly expiryService: BookingExpiryService,
  ) {}

  onModuleInit(): void {
    this.expiryService.registerExpireHandler((bookingId) => this.expireBooking(bookingId));
  }

  private mapBookingDetail(
    booking: Prisma.BookingGetPayload<{
      include: {
        event: true;
        seats: { include: { eventSeat: { include: { section: true } } } };
        payment: true;
      };
    }>,
  ): BookingDetail {
    const now = Date.now();
    const remainingSeconds =
      booking.status === BookingStatus.PENDING
        ? Math.max(0, Math.ceil((booking.expiresAt.getTime() - now) / 1000))
        : 0;

    return {
      id: booking.id,
      userId: booking.userId,
      eventId: booking.eventId,
      eventSlug: booking.event.slug,
      eventTitle: booking.event.title,
      eventVenue: booking.event.venue,
      eventStartAt: booking.event.startAt.toISOString(),
      status: booking.status,
      total: booking.total,
      expiresAt: booking.expiresAt.toISOString(),
      serverTime: new Date(now).toISOString(),
      remainingSeconds,
      createdAt: booking.createdAt.toISOString(),
      seats: booking.seats.map((bs) => ({
        id: bs.id,
        eventSeatId: bs.eventSeatId,
        sectionName: bs.eventSeat.section.name,
        sectionColor: bs.eventSeat.section.color,
        row: bs.eventSeat.row,
        number: bs.eventSeat.number,
        priceAtBook: bs.priceAtBook,
      })),
      payment: booking.payment
        ? {
            id: booking.payment.id,
            midtransOrderId: booking.payment.midtransOrderId,
            status: booking.payment.status,
            grossAmount: booking.payment.grossAmount,
            paidAt: booking.payment.paidAt ? booking.payment.paidAt.toISOString() : null,
          }
        : null,
    };
  }

  async createBooking(userId: string, input: CreateBookingInput): Promise<BookingDetail> {
    const env = getEnv();
    const sortedSeatIds = [...input.seatIds].sort();

    if (sortedSeatIds.length > env.MAX_SEATS_PER_BOOKING) {
      throw new ApiException(
        ERROR_CODES.BOOKING_LIMIT_EXCEEDED,
        HttpStatus.UNPROCESSABLE_ENTITY,
        `Maksimal ${env.MAX_SEATS_PER_BOOKING} kursi per pemesanan.`,
      );
    }

    // Step 2: Fetch seats from DB and confirm all exist, belong to event, and are AVAILABLE
    const seats = await this.prisma.eventSeat.findMany({
      where: {
        id: { in: sortedSeatIds },
        section: { eventId: input.eventId },
      },
      include: {
        section: true,
      },
    });

    if (seats.length !== sortedSeatIds.length) {
      throw new ApiException(
        ERROR_CODES.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Satu atau lebih kursi tidak ditemukan untuk event ini.",
      );
    }

    const unavailable = seats.filter((s) => s.status !== SeatStatus.AVAILABLE);
    if (unavailable.length > 0) {
      throw new ApiException(
        ERROR_CODES.SEAT_UNAVAILABLE,
        HttpStatus.CONFLICT,
        "Satu atau lebih kursi sudah terjual atau diblokir.",
        { seatIds: unavailable.map((s) => s.id) },
      );
    }

    // Step 3: Compute total strictly on SERVER
    const total = calculateSeatsTotal(seats.map((s) => s.section.price));
    const bookingId = `bk_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
    const holdTtlSeconds = env.HOLD_TTL_SECONDS;
    const expiresAt = new Date(Date.now() + holdTtlSeconds * 1000);

    // Step 4: Atomic all-or-nothing Redis Lua hold
    const hold = await this.redis.holdSeats(
      input.eventId,
      sortedSeatIds,
      bookingId,
      holdTtlSeconds,
    );
    if (!hold.acquired) {
      throw new ApiException(
        ERROR_CODES.SEAT_UNAVAILABLE,
        HttpStatus.CONFLICT,
        "Satu atau lebih kursi sedang dipegang pengguna lain.",
        { seatIds: hold.conflictSeatId ? [hold.conflictSeatId] : sortedSeatIds },
      );
    }

    let dbCommitted = false;
    try {
      // Step 5: PostgreSQL transaction + partial unique index `booking_seat_one_active`
      const created = await this.prisma.$transaction(async (tx) => {
        // When Redis is degraded, fall back to FOR UPDATE SKIP LOCKED (AGENTS.md 10.7)
        if (hold.degraded) {
          const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
            SELECT id FROM "EventSeat"
            WHERE id = ANY(${sortedSeatIds}::text[])
              AND status = 'AVAILABLE'
            ORDER BY id
            FOR UPDATE SKIP LOCKED
          `;
          if (lockedRows.length !== sortedSeatIds.length) {
            throw new ApiException(
              ERROR_CODES.SEAT_UNAVAILABLE,
              HttpStatus.CONFLICT,
              "Kursi sedang diproses pengguna lain.",
              { seatIds: sortedSeatIds },
            );
          }
        }

        const booking = await tx.booking.create({
          data: {
            id: bookingId,
            userId,
            eventId: input.eventId,
            status: BookingStatus.PENDING,
            total,
            expiresAt,
            seats: {
              create: seats.map((seat) => ({
                eventSeatId: seat.id,
                priceAtBook: seat.section.price,
                isActive: true,
              })),
            },
          },
          include: {
            event: true,
            seats: { include: { eventSeat: { include: { section: true } } } },
            payment: true,
          },
        });

        return booking;
      });

      dbCommitted = true;

      // Step 6: Schedule BullMQ delayed expiry job
      await this.expiryService.scheduleExpiry(created.id, holdTtlSeconds * 1000);

      // Step 7: Broadcast seat:held + updated section quotas
      this.realtime.emitSeatHeld({
        eventId: input.eventId,
        seatIds: sortedSeatIds,
        expiresAt: expiresAt.toISOString(),
        bookingId: created.id,
      });
      await this.realtime.emitSectionQuotas(
        input.eventId,
        seats.map((s) => s.sectionId),
      );

      // Step 8: Return 201 booking detail
      return this.mapBookingDetail(created);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new ApiException(
          ERROR_CODES.SEAT_UNAVAILABLE,
          HttpStatus.CONFLICT,
          "Kursi sudah dipegang oleh pemesanan lain.",
          { seatIds: sortedSeatIds },
        );
      }
      throw err;
    } finally {
      // Mandatory compensation: release Lua hold whenever DB transaction did not commit (AGENTS.md 10.5)
      if (!dbCommitted && !hold.degraded) {
        await this.redis.releaseSeats(input.eventId, sortedSeatIds, bookingId);
      }
    }
  }

  async getBooking(bookingId: string, userId: string, userRole: Role): Promise<BookingDetail> {
    let booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        event: true,
        seats: { include: { eventSeat: { include: { section: true } } } },
        payment: true,
      },
    });

    if (!booking) {
      throw new ApiException(
        ERROR_CODES.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Booking tidak ditemukan.",
      );
    }

    if (booking.userId !== userId && userRole !== Role.ADMIN) {
      throw new ApiException(
        ERROR_CODES.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        "Anda tidak memiliki akses ke booking ini.",
      );
    }

    // Proactively transition expired pending booking so client gets exact state
    if (booking.status === BookingStatus.PENDING && booking.expiresAt <= new Date()) {
      await this.expireBooking(booking.id);
      booking = await this.prisma.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: {
          event: true,
          seats: { include: { eventSeat: { include: { section: true } } } },
          payment: true,
        },
      });
    }

    return this.mapBookingDetail(booking);
  }

  async cancelBooking(bookingId: string, userId: string): Promise<BookingDetail> {
    const existing = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { id: true, userId: true },
    });
    if (!existing) {
      throw new ApiException(
        ERROR_CODES.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Booking tidak ditemukan.",
      );
    }
    if (existing.userId !== userId) {
      throw new ApiException(
        ERROR_CODES.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        "Anda tidak dapat membatalkan booking milik pengguna lain.",
      );
    }

    await this.releasePendingBooking(bookingId, BookingStatus.CANCELLED);
    return this.getBooking(bookingId, userId, Role.USER);
  }

  async expireBooking(bookingId: string): Promise<void> {
    await this.releasePendingBooking(bookingId, BookingStatus.EXPIRED);
  }

  async releasePendingBooking(
    bookingId: string,
    targetStatus:
      typeof BookingStatus.EXPIRED | typeof BookingStatus.CANCELLED | typeof BookingStatus.FAILED,
  ): Promise<boolean> {
    let releasedEventId: string | null = null;
    let releasedSeatIds: string[] = [];
    let affectedSectionIds: string[] = [];

    const transitioned = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{ id: string; status: BookingStatus; eventId: string }>
      >`
        SELECT id, status, "eventId"
        FROM "Booking"
        WHERE id = ${bookingId}
        FOR UPDATE
      `;
      const row = rows[0];
      if (!row || row.status !== BookingStatus.PENDING) {
        return false;
      }

      const seats = await tx.bookingSeat.findMany({
        where: { bookingId, isActive: true },
        include: { eventSeat: { select: { id: true, sectionId: true } } },
      });

      await tx.booking.update({
        where: { id: bookingId },
        data: { status: targetStatus },
      });

      await tx.bookingSeat.updateMany({
        where: { bookingId },
        data: { isActive: false },
      });

      releasedEventId = row.eventId;
      releasedSeatIds = seats.map((s) => s.eventSeat.id);
      affectedSectionIds = seats.map((s) => s.eventSeat.sectionId);
      return true;
    });

    if (transitioned && releasedEventId) {
      await this.redis.releaseSeats(releasedEventId, releasedSeatIds, bookingId);
      if (releasedSeatIds.length > 0) {
        this.realtime.emitSeatReleased({
          eventId: releasedEventId,
          seatIds: releasedSeatIds,
        });
        await this.realtime.emitSectionQuotas(releasedEventId, affectedSectionIds);
      }
      logger.info({ bookingId, targetStatus, count: releasedSeatIds.length }, "Booking released");
    }

    return transitioned;
  }
}
