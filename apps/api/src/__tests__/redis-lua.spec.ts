import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RedisService } from "../infra/redis.service";

describe("Redis Lua Seat Lock Scripts (AGENTS.md 10.3 & 10.4)", () => {
  let redis: RedisService;
  const eventId = `evt-lua-${Date.now()}`;

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    redis = new RedisService();
    await redis.onModuleInit();
  });

  afterAll(async () => {
    await redis.releaseSeats(eventId, ["s1", "s2", "s3"], "bk-owner-1");
    await redis.releaseSeats(eventId, ["s1", "s2", "s3"], "bk-owner-2");
    await redis.onModuleDestroy();
  });

  it("acquires all seats atomically and rejects overlapping holds with zero partial locks", async () => {
    const first = await redis.holdSeats(eventId, ["s1", "s2"], "bk-owner-1", 60);
    expect(first).toEqual({ acquired: true, degraded: false });

    // Overlapping request for [s2, s3] must fail cleanly without locking s3
    const overlap = await redis.holdSeats(eventId, ["s2", "s3"], "bk-owner-2", 60);
    expect(overlap.acquired).toBe(false);
    expect(overlap.conflictSeatId).toBe("s2");

    // Verify s3 was NOT partially locked
    const heldAfterOverlap = await redis.getHeldSeatIdsForEvent(eventId);
    expect(heldAfterOverlap.has("s1")).toBe(true);
    expect(heldAfterOverlap.has("s2")).toBe(true);
    expect(heldAfterOverlap.has("s3")).toBe(false);
  });

  it("only allows the lock owner to release held seats (compare-and-delete)", async () => {
    // Wrong bookingId attempting release must NOT delete owner-1's locks
    await redis.releaseSeats(eventId, ["s1", "s2"], "bk-impostor");
    const stillHeld = await redis.getHeldSeatIdsForEvent(eventId);
    expect(stillHeld.has("s1")).toBe(true);
    expect(stillHeld.has("s2")).toBe(true);

    // Legitimate owner releases locks cleanly
    await redis.releaseSeats(eventId, ["s1", "s2"], "bk-owner-1");
    const afterRelease = await redis.getHeldSeatIdsForEvent(eventId);
    expect(afterRelease.has("s1")).toBe(false);
    expect(afterRelease.has("s2")).toBe(false);
  });
});
