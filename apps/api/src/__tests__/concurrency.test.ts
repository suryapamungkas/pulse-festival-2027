import "reflect-metadata";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BookingStatus, Role, SeatStatus } from "@prisma/client";
import { PrismaService } from "../infra/prisma.service";
import { RedisService } from "../infra/redis.service";
import { createMidtransSignature, MidtransService } from "../infra/midtrans.service";
import { getEnv } from "../infra/env";
import { signTicket } from "../infra/ticket-crypto";
import { RealtimeGateway } from "../modules/realtime/realtime.gateway";
import { BookingExpiryService } from "../modules/bookings/booking-expiry.service";
import { BookingsService } from "../modules/bookings/bookings.service";
import { PaymentsService } from "../modules/payments/payments.service";
import { AdminService } from "../modules/admin/admin.service";
import { ApiException } from "../common/api-exception";
import { ERROR_CODES } from "@pulse/shared";

describe("Mandatory Concurrency Suite (AGENTS.md 16.2 A–E)", () => {
  let prisma: PrismaService;
  let redis: RedisService;
  let bookingsService: BookingsService;
  let paymentsService: PaymentsService;
  let adminService: AdminService;

  let testEventId: string;
  let testUserId: string;
  let testStaffId: string;
  let testSeatIds: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    prisma = new PrismaService();
    await prisma.onModuleInit();

    redis = new RedisService();
    await redis.onModuleInit();

    const realtime = new RealtimeGateway(prisma, redis);
    const expiry = new BookingExpiryService(prisma);
    bookingsService = new BookingsService(prisma, redis, realtime, expiry);
    bookingsService.onModuleInit();

    const midtrans = new MidtransService();
    paymentsService = new PaymentsService(prisma, redis, midtrans, realtime);
    adminService = new AdminService(prisma, redis);

    const suffix = Date.now().toString(36);
    const user = await prisma.user.create({
      data: {
        name: "Concurrency Tester",
        email: `conc-${suffix}@pulse2027.test`,
        passwordHash: "not-used",
        role: Role.USER,
      },
    });
    const staff = await prisma.user.create({
      data: {
        name: "Concurrency Staff",
        email: `staff-${suffix}@pulse2027.test`,
        passwordHash: "not-used",
        role: Role.STAFF,
      },
    });
    testUserId = user.id;
    testStaffId = staff.id;

    const event = await prisma.event.create({
      data: {
        slug: `conc-event-${suffix}`,
        title: "Concurrency Test Event",
        venue: "Test Arena",
        startAt: new Date("2027-09-01T10:00:00.000Z"),
        endAt: new Date("2027-09-01T20:00:00.000Z"),
        description: "Event dedicated to concurrency verification.",
        published: true,
      },
    });
    testEventId = event.id;

    const section = await prisma.section.create({
      data: {
        eventId: event.id,
        name: "TEST SECTION",
        price: 500000,
        color: "#C6FF3D",
      },
    });

    const createdSeats = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        prisma.eventSeat.create({
          data: {
            sectionId: section.id,
            row: "Z",
            number: idx + 1,
            x: idx * 20,
            y: 100,
            status: SeatStatus.AVAILABLE,
          },
        }),
      ),
    );
    testSeatIds = createdSeats.map((s) => s.id);
  });

  afterAll(async () => {
    if (testEventId) {
      await prisma.booking.deleteMany({ where: { eventId: testEventId } });
      await prisma.event.delete({ where: { id: testEventId } }).catch(() => undefined);
    }
    if (testUserId) {
      await prisma.user.deleteMany({ where: { id: { in: [testUserId, testStaffId] } } });
    }
    await redis.onModuleDestroy();
    await prisma.onModuleDestroy();
  });

  it("Scenario A: 500 parallel hold requests for 1 seat -> exactly 1 succeeds, 499 fail with 409, 0 5xx", async () => {
    const targetSeatId = testSeatIds[0]!;
    const attempts = await Promise.allSettled(
      Array.from({ length: 500 }, () =>
        bookingsService.createBooking(testUserId, {
          eventId: testEventId,
          seatIds: [targetSeatId],
        }),
      ),
    );

    const fulfilled = attempts.filter((r) => r.status === "fulfilled");
    const rejected = attempts.filter((r) => r.status === "rejected") as PromiseRejectedResult[];

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(499);

    for (const rej of rejected) {
      expect(rej.reason).toBeInstanceOf(ApiException);
      expect((rej.reason as ApiException).getStatus()).toBe(409);
      expect((rej.reason as ApiException).code).toBe(ERROR_CODES.SEAT_UNAVAILABLE);
    }

    const activeCount = await prisma.bookingSeat.count({
      where: { eventSeatId: targetSeatId, isActive: true },
    });
    expect(activeCount).toBe(1);
  }, 30_000);

  it("Scenario B: Overlapping [s1,s2] and [s2,s3] simultaneously -> at most 1 succeeds, zero partial holds", async () => {
    const s1 = testSeatIds[1]!;
    const s2 = testSeatIds[2]!;
    const s3 = testSeatIds[3]!;

    const [r1, r2] = await Promise.allSettled([
      bookingsService.createBooking(testUserId, { eventId: testEventId, seatIds: [s1, s2] }),
      bookingsService.createBooking(testUserId, { eventId: testEventId, seatIds: [s2, s3] }),
    ]);

    const winners = [r1, r2].filter((r) => r.status === "fulfilled");
    expect(winners.length).toBe(1);

    const activeSeats = await prisma.bookingSeat.findMany({
      where: { eventSeatId: { in: [s1, s2, s3] }, isActive: true },
    });
    expect(activeSeats.length).toBe(2);

    // Ensure losing side did NOT leave a partial lock on s1 or s3
    const loserSeat = activeSeats.some((bs) => bs.eventSeatId === s1) ? s3 : s1;
    const followUp = await bookingsService.createBooking(testUserId, {
      eventId: testEventId,
      seatIds: [loserSeat],
    });
    expect(followUp.status).toBe(BookingStatus.PENDING);
  });

  it("Scenario C: 10x parallel duplicate settlement webhooks -> exactly 1 ticket set issued", async () => {
    const seatA = testSeatIds[4]!;
    const seatB = testSeatIds[5]!;
    const booking = await bookingsService.createBooking(testUserId, {
      eventId: testEventId,
      seatIds: [seatA, seatB],
    });
    const pay = await paymentsService.payBooking(booking.id, testUserId, `idem-${booking.id}`);
    const env = getEnv();
    const grossAmount = `${pay.grossAmount}.00`;
    const signature = createMidtransSignature(
      pay.orderId,
      "200",
      grossAmount,
      env.MIDTRANS_SERVER_KEY,
    );

    const webhookPayload = {
      order_id: pay.orderId,
      status_code: "200",
      gross_amount: grossAmount,
      signature_key: signature,
      transaction_status: "settlement",
      fraud_status: "accept",
    };

    const results = await Promise.all(
      Array.from({ length: 10 }, () => paymentsService.handleMidtransWebhook(webhookPayload)),
    );
    expect(results.every((r) => r.acknowledged)).toBe(true);

    const issuedTickets = await prisma.ticket.findMany({
      where: { bookingSeat: { bookingId: booking.id } },
    });
    expect(issuedTickets).toHaveLength(2);
  });

  it("Scenario D: 20x parallel check-ins on the same ticket -> exactly 1 VALID, 19 TICKET_ALREADY_USED", async () => {
    const seat = testSeatIds[6]!;
    const booking = await bookingsService.createBooking(testUserId, {
      eventId: testEventId,
      seatIds: [seat],
    });
    const pay = await paymentsService.payBooking(booking.id, testUserId);
    const env = getEnv();
    const grossAmount = `${pay.grossAmount}.00`;
    await paymentsService.handleMidtransWebhook({
      order_id: pay.orderId,
      status_code: "200",
      gross_amount: grossAmount,
      signature_key: createMidtransSignature(
        pay.orderId,
        "200",
        grossAmount,
        env.MIDTRANS_SERVER_KEY,
      ),
      transaction_status: "settlement",
      fraud_status: "accept",
    });

    const ticket = await prisma.ticket.findFirstOrThrow({
      where: { bookingSeat: { bookingId: booking.id } },
    });
    const qrToken = signTicket(ticket.id, testEventId, env.QR_SIGNING_SECRET);

    const scans = await Promise.allSettled(
      Array.from({ length: 20 }, () =>
        adminService.checkInTicket(testStaffId, {
          token: qrToken,
          eventId: testEventId,
        }),
      ),
    );

    const validScans = scans.filter((s) => s.status === "fulfilled");
    const alreadyUsed = scans.filter((s) => s.status === "rejected") as PromiseRejectedResult[];

    expect(validScans).toHaveLength(1);
    expect(alreadyUsed).toHaveLength(19);
    for (const rej of alreadyUsed) {
      expect(rej.reason).toBeInstanceOf(ApiException);
      expect((rej.reason as ApiException).code).toBe(ERROR_CODES.TICKET_ALREADY_USED);
    }
  });

  it("Scenario E: Redis unavailable mid-hold -> degrades to PostgreSQL row lock + partial unique index with zero double-booking", async () => {
    const targetSeat = testSeatIds[7]!;
    redis.setForceDegradedForTest(true);
    try {
      const attempts = await Promise.allSettled(
        Array.from({ length: 25 }, () =>
          bookingsService.createBooking(testUserId, {
            eventId: testEventId,
            seatIds: [targetSeat],
          }),
        ),
      );
      const fulfilled = attempts.filter((r) => r.status === "fulfilled");
      const rejected = attempts.filter((r) => r.status === "rejected") as PromiseRejectedResult[];

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(24);
      for (const rej of rejected) {
        expect(rej.reason).toBeInstanceOf(ApiException);
        expect((rej.reason as ApiException).getStatus()).toBe(409);
      }

      const sales = await adminService.getEventSales(testEventId);
      expect(sales.redisDegraded).toBe(true);
    } finally {
      redis.setForceDegradedForTest(false);
    }
  });
});
