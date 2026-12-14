import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../infra/prisma.service";
import { BookingExpiryService } from "../modules/bookings/booking-expiry.service";

describe("BookingExpiryService sweeper resilience", () => {
  it("fails safely without unhandled rejection when database is temporarily unreachable", async () => {
    const failingPrisma = {
      booking: {
        findMany: vi
          .fn()
          .mockRejectedValue(new Error("Can't reach database server at localhost:5432")),
      },
    } as unknown as PrismaService;

    const service = new BookingExpiryService(failingPrisma);
    service.registerExpireHandler(vi.fn().mockResolvedValue(undefined));

    await expect(service.sweepExpiredBookings()).resolves.toBe(0);
  });
});
