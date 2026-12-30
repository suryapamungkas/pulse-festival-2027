import { describe, expect, it, vi } from "vitest";
import {
  AgeRating as PrismaAgeRating,
  CinemaSeatCategory as PrismaCinemaSeatCategory,
  City as PrismaCity,
  DayType as PrismaDayType,
  SeatStatus,
} from "@prisma/client";
import { BookingsService } from "../modules/bookings/bookings.service";
import {
  mapCinemaSeatDisplayStatus,
  mapPrismaAgeRating,
  mapPrismaCategory,
  mapPrismaCity,
} from "../modules/cinema/cinema-mappers";

// Ensure minimal env vars exist for getEnv() inside unit tests
process.env.APP_URL ??= "http://localhost:3000";
process.env.API_URL ??= "http://localhost:4000";
process.env.DATABASE_URL ??= "postgresql://pulse:pulse@localhost:5432/pulse";
process.env.REDIS_URL ??= "redis://localhost:6379";
process.env.JWT_ACCESS_SECRET ??= "unit-test-access-secret-at-least-32-chars";
process.env.JWT_REFRESH_SECRET ??= "unit-test-refresh-secret-at-least-32-chars";
process.env.MIDTRANS_SERVER_KEY ??= "SB-Mid-server-test";
process.env.MIDTRANS_CLIENT_KEY ??= "SB-Mid-client-test";
process.env.QR_SIGNING_SECRET ??= "unit-test-qr-secret-at-least-32-chars";

function createBookingsHarness(opts: {
  seats: Array<{
    id: string;
    sectionId: string;
    row: string;
    number: number;
    status: SeatStatus;
    category: PrismaCinemaSeatCategory | null;
    pairId: string | null;
    section: { id: string; name: string; color: string; price: number };
  }>;
  pairGroupSeats?: Array<{
    id: string;
    category: PrismaCinemaSeatCategory | null;
    pairId: string | null;
  }>;
  showtime: {
    id: string;
    eventId: string;
    startAt: Date;
    serviceFee: number;
    movie: { ageRating: PrismaAgeRating };
    studio: { cinema: { city: PrismaCity } };
  } | null;
  pricingRules?: Array<{
    city: PrismaCity;
    category: PrismaCinemaSeatCategory;
    dayType: PrismaDayType;
    price: number;
  }>;
  holidays?: Array<{ date: string }>;
}) {
  const createdPayloads: unknown[] = [];

  const prismaMock = {
    eventSeat: {
      findMany: vi.fn().mockImplementation((args?: { where?: { pairId?: unknown } }) => {
        if (args?.where?.pairId) {
          return Promise.resolve(opts.pairGroupSeats ?? []);
        }
        return Promise.resolve(opts.seats);
      }),
    },
    showtime: {
      findUnique: vi.fn().mockResolvedValue(opts.showtime),
    },
    cinemaPricingRule: {
      findMany: vi.fn().mockResolvedValue(opts.pricingRules ?? []),
    },
    holiday: {
      findMany: vi.fn().mockResolvedValue(opts.holidays ?? []),
    },
    $transaction: vi.fn().mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        booking: {
          create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => {
            createdPayloads.push(data);
            return Promise.resolve({
              id: data.id,
              userId: data.userId,
              eventId: data.eventId,
              status: data.status,
              total: data.total,
              expiresAt: data.expiresAt,
              createdAt: new Date(),
              event: {
                slug: "cinema-test",
                title: "Test Film",
                venue: "PULSE Cinema",
                startAt: opts.showtime?.startAt ?? new Date(),
                showtime: opts.showtime ? { id: opts.showtime.id } : null,
              },
              seats: opts.seats.map((s, idx) => ({
                id: `bs_${idx}`,
                eventSeatId: s.id,
                priceAtBook:
                  (
                    data.seats as { create: Array<{ eventSeatId: string; priceAtBook: number }> }
                  ).create.find((c) => c.eventSeatId === s.id)?.priceAtBook ?? 0,
                eventSeat: s,
              })),
              payment: null,
            });
          }),
        },
      };
      return fn(tx);
    }),
  };

  const redisMock = {
    holdSeats: vi.fn().mockResolvedValue({ acquired: true, degraded: false }),
    releaseSeats: vi.fn().mockResolvedValue(undefined),
  };
  const realtimeMock = {
    emitSeatHeld: vi.fn(),
    emitSectionQuotas: vi.fn().mockResolvedValue(undefined),
  };
  const expiryMock = {
    registerExpireHandler: vi.fn(),
    scheduleExpiry: vi.fn().mockResolvedValue(undefined),
  };

  const service = new BookingsService(
    prismaMock as never,
    redisMock as never,
    realtimeMock as never,
    expiryMock as never,
  );

  return { service, createdPayloads, redisMock };
}

describe("Cinema mappers & server-side cinema booking rules (Fase 1)", () => {
  it("maps Prisma statuses and enums cleanly to PRD cinema states", () => {
    expect(mapCinemaSeatDisplayStatus(SeatStatus.AVAILABLE, false)).toBe("available");
    expect(mapCinemaSeatDisplayStatus(SeatStatus.AVAILABLE, true)).toBe("locked");
    expect(mapCinemaSeatDisplayStatus(SeatStatus.SOLD, false)).toBe("sold");
    expect(mapCinemaSeatDisplayStatus(SeatStatus.BLOCKED, false)).toBe("disabled");
    expect(mapPrismaAgeRating(PrismaAgeRating.SU)).toBe("SU");
    expect(mapPrismaAgeRating(PrismaAgeRating.R13)).toBe("13+");
    expect(mapPrismaAgeRating(PrismaAgeRating.D17)).toBe("17+");
    expect(mapPrismaAgeRating(PrismaAgeRating.D21)).toBe("21+");
    expect(mapPrismaCity(PrismaCity.SURABAYA)).toBe("surabaya");
    expect(mapPrismaCity(PrismaCity.JAKARTA)).toBe("jakarta");
    expect(mapPrismaCategory(PrismaCinemaSeatCategory.WHEELCHAIR)).toBe("wheelchair");
  });

  it("rejects 17+ / 21+ cinema bookings without ageConfirmed=true (AC-08)", async () => {
    const { service, redisMock } = createBookingsHarness({
      seats: [
        {
          id: "seat_1",
          sectionId: "sec_1",
          row: "C",
          number: 8,
          status: SeatStatus.AVAILABLE,
          category: PrismaCinemaSeatCategory.REGULAR,
          pairId: null,
          section: { id: "sec_1", name: "Reguler", color: "#9B1C2E", price: 30_000 },
        },
      ],
      showtime: {
        id: "st_1",
        eventId: "evt_cin_1",
        startAt: new Date("2027-01-14T12:15:00.000Z"), // Thu WIB
        serviceFee: 0,
        movie: { ageRating: PrismaAgeRating.D17 },
        studio: { cinema: { city: PrismaCity.SURABAYA } },
      },
    });

    await expect(
      service.createBooking("user_1", { eventId: "evt_cin_1", seatIds: ["seat_1"] }),
    ).rejects.toMatchObject({
      status: 422,
    });
    expect(redisMock.holdSeats).not.toHaveBeenCalled();
  });

  it("rejects incomplete sweetbox pair booking on server (AC-07)", async () => {
    const { service, redisMock } = createBookingsHarness({
      seats: [
        {
          id: "seat_l1",
          sectionId: "sec_sb",
          row: "L",
          number: 1,
          status: SeatStatus.AVAILABLE,
          category: PrismaCinemaSeatCategory.SWEETBOX,
          pairId: "evt_cin_1:L1-L2",
          section: { id: "sec_sb", name: "Sweetbox", color: "#E11D48", price: 40_000 },
        },
      ],
      pairGroupSeats: [
        { id: "seat_l1", category: PrismaCinemaSeatCategory.SWEETBOX, pairId: "evt_cin_1:L1-L2" },
        { id: "seat_l2", category: PrismaCinemaSeatCategory.SWEETBOX, pairId: "evt_cin_1:L1-L2" },
      ],
      showtime: {
        id: "st_1",
        eventId: "evt_cin_1",
        startAt: new Date("2027-01-14T07:30:00.000Z"),
        serviceFee: 0,
        movie: { ageRating: PrismaAgeRating.R13 },
        studio: { cinema: { city: PrismaCity.SURABAYA } },
      },
    });

    await expect(
      service.createBooking("user_1", { eventId: "evt_cin_1", seatIds: ["seat_l1"] }),
    ).rejects.toMatchObject({
      status: 422,
    });
    expect(redisMock.holdSeats).not.toHaveBeenCalled();
  });

  it("computes authoritative server price by city, holiday/dayType, and sweetbox pair (AC-12)", async () => {
    // Tuesday 2027-08-17 is Indonesian Independence Day holiday -> weekend_holiday Jakarta tariff!
    // Sweetbox Jakarta weekend_holiday = Rp 160.000/pair (80.000 each) + Wheelchair (= Regular) = Rp 65.000 -> total Rp 225.000
    const { service } = createBookingsHarness({
      seats: [
        {
          id: "seat_l1",
          sectionId: "sec_sb",
          row: "L",
          number: 1,
          status: SeatStatus.AVAILABLE,
          category: PrismaCinemaSeatCategory.SWEETBOX,
          pairId: "evt_jkt:L1-L2",
          section: { id: "sec_sb", name: "Sweetbox", color: "#E11D48", price: 1 }, // stale section price ignored!
        },
        {
          id: "seat_l2",
          sectionId: "sec_sb",
          row: "L",
          number: 2,
          status: SeatStatus.AVAILABLE,
          category: PrismaCinemaSeatCategory.SWEETBOX,
          pairId: "evt_jkt:L1-L2",
          section: { id: "sec_sb", name: "Sweetbox", color: "#E11D48", price: 1 },
        },
        {
          id: "seat_w1",
          sectionId: "sec_w",
          row: "W",
          number: 1,
          status: SeatStatus.AVAILABLE,
          category: PrismaCinemaSeatCategory.WHEELCHAIR,
          pairId: null,
          section: { id: "sec_w", name: "Kursi Roda", color: "#38BDF8", price: 1 },
        },
      ],
      pairGroupSeats: [
        { id: "seat_l1", category: PrismaCinemaSeatCategory.SWEETBOX, pairId: "evt_jkt:L1-L2" },
        { id: "seat_l2", category: PrismaCinemaSeatCategory.SWEETBOX, pairId: "evt_jkt:L1-L2" },
      ],
      showtime: {
        id: "st_jkt",
        eventId: "evt_jkt",
        startAt: new Date("2027-08-17T12:00:00.000Z"), // Tue 19:00 WIB (National Holiday!)
        serviceFee: 0,
        movie: { ageRating: PrismaAgeRating.D21 },
        studio: { cinema: { city: PrismaCity.JAKARTA } },
      },
      pricingRules: [
        {
          city: PrismaCity.JAKARTA,
          category: PrismaCinemaSeatCategory.REGULAR,
          dayType: PrismaDayType.WEEKEND_HOLIDAY,
          price: 65_000,
        },
        {
          city: PrismaCity.JAKARTA,
          category: PrismaCinemaSeatCategory.SWEETBOX,
          dayType: PrismaDayType.WEEKEND_HOLIDAY,
          price: 160_000,
        },
      ],
      holidays: [{ date: "2027-08-17" }],
    });

    const booking = await service.createBooking("user_1", {
      eventId: "evt_jkt",
      seatIds: ["seat_l1", "seat_l2", "seat_w1"],
      ageConfirmed: true,
    });

    expect(booking.total).toBe(225_000);
    expect(booking.showtimeId).toBe("st_jkt");
    expect(booking.seats.map((s) => s.priceAtBook).sort((a, b) => a - b)).toEqual([
      65_000, 80_000, 80_000,
    ]);
  });

  it("rejects mismatched client expectedTotal before locking seats (AC-12)", async () => {
    const { service, redisMock } = createBookingsHarness({
      seats: [
        {
          id: "seat_c8",
          sectionId: "sec_reg",
          row: "C",
          number: 8,
          status: SeatStatus.AVAILABLE,
          category: PrismaCinemaSeatCategory.REGULAR,
          pairId: null,
          section: { id: "sec_reg", name: "Reguler", color: "#9B1C2E", price: 30_000 },
        },
      ],
      showtime: {
        id: "st_sby",
        eventId: "evt_sby",
        startAt: new Date("2027-01-14T07:30:00.000Z"), // Thu WIB -> Rp 30.000
        serviceFee: 0,
        movie: { ageRating: PrismaAgeRating.R13 },
        studio: { cinema: { city: PrismaCity.SURABAYA } },
      },
      pricingRules: [
        {
          city: PrismaCity.SURABAYA,
          category: PrismaCinemaSeatCategory.REGULAR,
          dayType: PrismaDayType.MON_THU,
          price: 30_000,
        },
      ],
    });

    await expect(
      service.createBooking("user_1", {
        eventId: "evt_sby",
        seatIds: ["seat_c8"],
        expectedTotal: 1_000, // tampered low price from client!
      }),
    ).rejects.toMatchObject({
      status: 422,
    });
    expect(redisMock.holdSeats).not.toHaveBeenCalled();
  });

  it("rejects bookings for non-showtime legacy events cleanly with 404", async () => {
    const { service, redisMock } = createBookingsHarness({
      seats: [
        {
          id: "seat_legacy",
          sectionId: "sec_1",
          row: "A",
          number: 1,
          status: SeatStatus.AVAILABLE,
          category: null,
          pairId: null,
          section: { id: "sec_1", name: "Legacy", color: "#FFFFFF", price: 100_000 },
        },
      ],
      showtime: null,
    });

    await expect(
      service.createBooking("user_1", {
        eventId: "evt_legacy_concert",
        seatIds: ["seat_legacy"],
      }),
    ).rejects.toMatchObject({
      status: 404,
    });
    expect(redisMock.holdSeats).not.toHaveBeenCalled();
  });
});
