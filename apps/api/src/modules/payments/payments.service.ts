import { HttpStatus, Injectable } from "@nestjs/common";
import { BookingStatus, PaymentStatus, Prisma, SeatStatus } from "@prisma/client";
import { ERROR_CODES, type MidtransWebhookInput, type PayBookingResponse } from "@pulse/shared";
import { ApiException } from "@/common/api-exception";
import { getEnv } from "@/infra/env";
import { logger } from "@/infra/logger";
import {
  createMidtransSignature,
  isValidMidtransSignature,
  MidtransService,
} from "@/infra/midtrans.service";
import { PrismaService } from "@/infra/prisma.service";
import { RedisService } from "@/infra/redis.service";
import { RealtimeGateway } from "@/modules/realtime/realtime.gateway";

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly midtrans: MidtransService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async payBooking(
    bookingId: string,
    userId: string,
    idempotencyKey?: string,
  ): Promise<PayBookingResponse> {
    if (idempotencyKey) {
      const existingByKey = await this.prisma.payment.findUnique({
        where: { idempotencyKey },
        include: { booking: true },
      });
      if (existingByKey && existingByKey.booking.userId === userId) {
        const snap = await this.midtrans.createSnapTransaction({
          orderId: existingByKey.midtransOrderId,
          grossAmount: existingByKey.grossAmount,
          customerName: "PULSE Guest",
          customerEmail: "guest@pulse2027.id",
          items: [
            {
              id: existingByKey.bookingId,
              name: "PULSE Festival Ticket",
              price: existingByKey.grossAmount,
              quantity: 1,
            },
          ],
        });
        return {
          snapToken: snap.token,
          redirectUrl: snap.redirectUrl,
          orderId: existingByKey.midtransOrderId,
          grossAmount: existingByKey.grossAmount,
          sandboxSimulated: snap.sandboxSimulated,
        };
      }
    }

    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        user: true,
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
    if (booking.userId !== userId) {
      throw new ApiException(
        ERROR_CODES.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        "Anda tidak memiliki akses untuk membayar booking ini.",
      );
    }
    if (booking.status !== BookingStatus.PENDING) {
      throw new ApiException(
        ERROR_CODES.BOOKING_EXPIRED,
        HttpStatus.GONE,
        `Booking tidak lagi menunggu pembayaran (status: ${booking.status}).`,
      );
    }
    if (booking.expiresAt <= new Date()) {
      throw new ApiException(
        ERROR_CODES.BOOKING_EXPIRED,
        HttpStatus.GONE,
        "Waktu hold kursi telah habis. Silakan pilih kursi kembali.",
      );
    }

    // Order ID format per AGENTS.md 13.2: PULSE-{bookingId}-{timestamp}
    const orderId = `PULSE-${booking.id}-${Date.now()}`;
    const snap = await this.midtrans.createSnapTransaction({
      orderId,
      grossAmount: booking.total,
      customerName: booking.user.name,
      customerEmail: booking.user.email,
      items: booking.seats.map((bs) => ({
        id: bs.eventSeatId,
        name: `${bs.eventSeat.section.name} ${bs.eventSeat.row}${bs.eventSeat.number}`,
        price: bs.priceAtBook,
        quantity: 1,
      })),
    });

    await this.prisma.payment.upsert({
      where: { bookingId: booking.id },
      update: {
        midtransOrderId: orderId,
        idempotencyKey: idempotencyKey ?? undefined,
        status: PaymentStatus.PENDING,
        grossAmount: booking.total,
      },
      create: {
        bookingId: booking.id,
        midtransOrderId: orderId,
        idempotencyKey: idempotencyKey ?? undefined,
        status: PaymentStatus.PENDING,
        grossAmount: booking.total,
      },
    });

    return {
      snapToken: snap.token,
      redirectUrl: snap.redirectUrl,
      orderId,
      grossAmount: booking.total,
      sandboxSimulated: snap.sandboxSimulated,
    };
  }

  async handleMidtransWebhook(payload: MidtransWebhookInput): Promise<{ acknowledged: boolean }> {
    const env = getEnv();

    // Rule 1: Verify SHA-512 signature with timingSafeEqual (AGENTS.md 13.3 & 13.4)
    const signatureOk = isValidMidtransSignature(payload, env.MIDTRANS_SERVER_KEY);
    if (!signatureOk) {
      logger.warn(
        { component: "midtrans-webhook", orderId: payload.order_id },
        "Invalid Midtrans webhook signature rejected",
      );
      throw new ApiException(
        ERROR_CODES.INVALID_SIGNATURE,
        HttpStatus.UNAUTHORIZED,
        "Signature webhook Midtrans tidak valid.",
      );
    }

    // Rule 2: Look up Payment by order_id; return 200 if unknown so Midtrans doesn't retry infinitely
    const payment = await this.prisma.payment.findUnique({
      where: { midtransOrderId: payload.order_id },
      select: { id: true, bookingId: true, grossAmount: true },
    });

    if (!payment) {
      logger.warn(
        { component: "midtrans-webhook", orderId: payload.order_id },
        "Webhook received for unknown order_id; acknowledging",
      );
      return { acknowledged: true };
    }

    // Rule 3: Match gross_amount with Payment.grossAmount
    const payloadAmount = Math.round(Number(payload.gross_amount));
    if (!Number.isFinite(payloadAmount) || payloadAmount !== payment.grossAmount) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          needsReview: true,
          rawPayload: payload as unknown as Prisma.InputJsonValue,
        },
      });
      logger.error(
        {
          component: "midtrans-webhook",
          orderId: payload.order_id,
          expected: payment.grossAmount,
          received: payload.gross_amount,
        },
        "Midtrans gross_amount mismatch; flagged for investigation",
      );
      throw new ApiException(
        ERROR_CODES.VALIDATION_FAILED,
        HttpStatus.BAD_REQUEST,
        "Nominal pembayaran tidak sesuai.",
      );
    }

    const txStatus = payload.transaction_status.toLowerCase();
    const fraudStatus = payload.fraud_status?.toLowerCase();

    const isSuccess =
      txStatus === "settlement" ||
      (txStatus === "capture" && (!fraudStatus || fraudStatus === "accept"));
    const isFailure = txStatus === "deny" || txStatus === "cancel";
    const isExpired = txStatus === "expire";

    let broadcastType: "sold" | "released" | null = null;
    let broadcastEventId: string | null = null;
    let broadcastSeatIds: string[] = [];
    let broadcastSectionIds: string[] = [];

    // Rule 4: Process atomically with SELECT ... FOR UPDATE on booking
    await this.prisma.$transaction(async (tx) => {
      const lockedBookings = await tx.$queryRaw<
        Array<{ id: string; status: BookingStatus; eventId: string }>
      >`
        SELECT id, status, "eventId"
        FROM "Booking"
        WHERE id = ${payment.bookingId}
        FOR UPDATE
      `;
      const booking = lockedBookings[0];
      if (!booking) return;

      // Always persist audit payload (Rule 7)
      await tx.payment.update({
        where: { id: payment.id },
        data: { rawPayload: payload as unknown as Prisma.InputJsonValue },
      });

      if (txStatus === "pending") {
        return;
      }

      // Rule 5: Idempotent — already PAID ignores duplicate settlement
      if (booking.status === BookingStatus.PAID) {
        logger.warn(
          { component: "midtrans-webhook", bookingId: booking.id, txStatus },
          "Ignoring webhook for already PAID booking (idempotent)",
        );
        return;
      }

      // Rule 8: Edge case PAYMENT_AFTER_EXPIRY — settlement arrived after hold expired
      if (booking.status !== BookingStatus.PENDING) {
        if (isSuccess) {
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: PaymentStatus.SETTLEMENT,
              paidAt: new Date(),
              needsReview: true,
            },
          });
          logger.error(
            {
              incident: "PAYMENT_AFTER_EXPIRY",
              bookingId: booking.id,
              bookingStatus: booking.status,
              orderId: payload.order_id,
            },
            "PAYMENT_AFTER_EXPIRY: settlement received after booking expired; flagged for manual review/refund",
          );
        } else {
          logger.warn(
            { component: "midtrans-webhook", bookingId: booking.id, bookingStatus: booking.status },
            "Ignoring webhook for terminal booking",
          );
        }
        return;
      }

      const bookingSeats = await tx.bookingSeat.findMany({
        where: { bookingId: booking.id },
        include: { eventSeat: { select: { id: true, sectionId: true } } },
      });

      broadcastEventId = booking.eventId;
      broadcastSeatIds = bookingSeats.map((bs) => bs.eventSeat.id);
      broadcastSectionIds = bookingSeats.map((bs) => bs.eventSeat.sectionId);

      if (isSuccess) {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.SETTLEMENT,
            paidAt: new Date(),
          },
        });

        await tx.booking.update({
          where: { id: booking.id },
          data: { status: BookingStatus.PAID },
        });

        await tx.eventSeat.updateMany({
          where: { id: { in: broadcastSeatIds } },
          data: { status: SeatStatus.SOLD },
        });

        // Single-query idempotent batch ticket issuance per BookingSeat
        if (bookingSeats.length > 0) {
          await tx.ticket.createMany({
            data: bookingSeats.map((bs) => ({ bookingSeatId: bs.id })),
            skipDuplicates: true,
          });
        }

        broadcastType = "sold";
      } else if (isFailure || isExpired) {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: isExpired
              ? PaymentStatus.EXPIRED
              : txStatus === "cancel"
                ? PaymentStatus.CANCELLED
                : PaymentStatus.DENIED,
          },
        });

        await tx.booking.update({
          where: { id: booking.id },
          data: {
            status: isExpired ? BookingStatus.EXPIRED : BookingStatus.FAILED,
          },
        });

        await tx.bookingSeat.updateMany({
          where: { bookingId: booking.id },
          data: { isActive: false },
        });

        broadcastType = "released";
      }
    });

    if (broadcastType && broadcastEventId) {
      await this.redis.releaseSeats(broadcastEventId, broadcastSeatIds, payment.bookingId);
      if (broadcastType === "sold") {
        this.realtime.emitSeatSold({
          eventId: broadcastEventId,
          seatIds: broadcastSeatIds,
        });
      } else {
        this.realtime.emitSeatReleased({
          eventId: broadcastEventId,
          seatIds: broadcastSeatIds,
        });
      }
      await this.realtime.emitSectionQuotas(broadcastEventId, broadcastSectionIds);
    }

    return { acknowledged: true };
  }

  async simulateSandboxWebhook(
    bookingId: string,
    userId: string,
    outcome: "settlement" | "deny" | "expire",
  ): Promise<{ acknowledged: boolean }> {
    const env = getEnv();
    if (env.NODE_ENV === "production" || !this.midtrans.isPlaceholderSandboxKey()) {
      throw new ApiException(
        ERROR_CODES.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        "Simulasi sandbox hanya tersedia di mode pengembangan lokal.",
      );
    }

    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { payment: true },
    });
    if (!booking || !booking.payment) {
      throw new ApiException(
        ERROR_CODES.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Transaksi pembayaran belum dibuat untuk booking ini.",
      );
    }
    if (booking.userId !== userId) {
      throw new ApiException(ERROR_CODES.FORBIDDEN, HttpStatus.FORBIDDEN, "Akses ditolak.");
    }

    const statusCode = outcome === "settlement" ? "200" : "202";
    const grossAmount = `${booking.payment.grossAmount}.00`;
    const signatureKey = createMidtransSignature(
      booking.payment.midtransOrderId,
      statusCode,
      grossAmount,
      env.MIDTRANS_SERVER_KEY,
    );

    return this.handleMidtransWebhook({
      order_id: booking.payment.midtransOrderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: signatureKey,
      transaction_status: outcome,
      fraud_status: "accept",
      payment_type: "qris",
      transaction_id: `sim_${Date.now()}`,
    });
  }
}
