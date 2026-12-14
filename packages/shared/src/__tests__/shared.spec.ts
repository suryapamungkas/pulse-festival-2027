import { describe, expect, it } from "vitest";
import {
  BOOKING_STATUS,
  MAX_SEATS_PER_BOOKING,
  calculateSeatsTotal,
  canTransitionBooking,
  createBookingSchema,
  formatRupiah,
  formatWibDateTime,
  isTerminalBookingStatus,
  registerSchema,
} from "../index";

describe("@pulse/shared", () => {
  it("enforces booking seat limits and rejects duplicates", () => {
    const valid = createBookingSchema.safeParse({
      eventId: "evt_1",
      seatIds: ["s1", "s2"],
    });
    expect(valid.success).toBe(true);

    const tooMany = createBookingSchema.safeParse({
      eventId: "evt_1",
      seatIds: Array.from({ length: MAX_SEATS_PER_BOOKING + 1 }, (_, i) => `s${i}`),
    });
    expect(tooMany.success).toBe(false);

    const dup = createBookingSchema.safeParse({
      eventId: "evt_1",
      seatIds: ["s1", "s1"],
    });
    expect(dup.success).toBe(false);
  });

  it("rejects common passwords during registration", () => {
    const weak = registerSchema.safeParse({
      name: "Budi",
      email: "budi@example.com",
      password: "password123",
    });
    expect(weak.success).toBe(false);

    const strong = registerSchema.safeParse({
      name: "Budi",
      email: "budi@example.com",
      password: "NeonPulse#2027!",
    });
    expect(strong.success).toBe(true);
  });

  it("enforces booking state machine terminal rules", () => {
    expect(canTransitionBooking(BOOKING_STATUS.PENDING, BOOKING_STATUS.PAID)).toBe(true);
    expect(canTransitionBooking(BOOKING_STATUS.PENDING, BOOKING_STATUS.EXPIRED)).toBe(true);
    expect(canTransitionBooking(BOOKING_STATUS.PAID, BOOKING_STATUS.CANCELLED)).toBe(false);
    expect(canTransitionBooking(BOOKING_STATUS.EXPIRED, BOOKING_STATUS.PAID)).toBe(false);
    expect(isTerminalBookingStatus(BOOKING_STATUS.PAID)).toBe(true);
    expect(isTerminalBookingStatus(BOOKING_STATUS.PENDING)).toBe(false);
  });

  it("formats Rupiah integers and WIB timestamps deterministically", () => {
    expect(formatRupiah(750000)).toContain("750.000");
    expect(calculateSeatsTotal([750000, 1450000, 2500000])).toBe(4700000);
    expect(formatWibDateTime("2027-08-14T10:00:00.000Z")).toContain("WIB");
  });
});
