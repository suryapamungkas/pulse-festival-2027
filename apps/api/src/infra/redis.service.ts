import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import Redis from "ioredis";
import { getEnv } from "./env";
import { logger } from "./logger";

// Atomic all-or-nothing hold script (AGENTS.md 10.3)
export const HOLD_SEATS_LUA = `
for i = 1, #KEYS do
  if redis.call("EXISTS", KEYS[i]) == 1 then
    return {0, KEYS[i]}
  end
end
for i = 1, #KEYS do
  redis.call("SET", KEYS[i], ARGV[1], "EX", ARGV[2])
end
return {1}
`;

// Compare-and-delete release script so only lock owner releases (AGENTS.md 10.4)
export const RELEASE_SEATS_LUA = `
for i = 1, #KEYS do
  if redis.call("GET", KEYS[i]) == ARGV[1] then
    redis.call("DEL", KEYS[i])
  end
end
return 1
`;

export function seatLockKey(eventId: string, eventSeatId: string): string {
  return `seat:${eventId}:${eventSeatId}`;
}

export function bookingSeatsSetKey(bookingId: string): string {
  return `booking:${bookingId}:seats`;
}

export interface HoldResult {
  acquired: boolean;
  conflictSeatId?: string;
  degraded?: boolean;
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: Redis | null = null;
  private degraded = false;

  async onModuleInit(): Promise<void> {
    const env = getEnv();
    this.client = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: true,
      retryStrategy: (times) => Math.min(times * 500, 5000),
    });

    this.client.on("ready", () => {
      if (this.degraded) {
        logger.info({ component: "redis" }, "Redis connection recovered");
      }
      this.degraded = false;
    });

    this.client.on("error", (err) => {
      this.degraded = true;
      logger.error({ component: "redis", err: err.message }, "Redis error; entering degraded mode");
    });

    this.client.on("close", () => {
      this.degraded = true;
    });

    try {
      await this.client.connect();
      await this.client.ping();
      this.degraded = false;
    } catch (err) {
      this.degraded = true;
      logger.error(
        { component: "redis", err: err instanceof Error ? err.message : String(err) },
        "Redis unavailable at startup; using PostgreSQL fallback",
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      try {
        await this.client.quit();
      } catch {
        this.client.disconnect();
      }
    }
  }

  isDegraded(): boolean {
    return this.degraded || !this.client || this.client.status !== "ready";
  }

  getClient(): Redis | null {
    return this.isDegraded() ? null : this.client;
  }

  setForceDegradedForTest(flag: boolean): void {
    this.degraded = flag;
  }

  async holdSeats(
    eventId: string,
    seatIds: string[],
    bookingId: string,
    ttlSeconds: number,
  ): Promise<HoldResult> {
    if (this.isDegraded() || !this.client) {
      return { acquired: true, degraded: true };
    }

    const keys = seatIds.map((id) => seatLockKey(eventId, id));
    try {
      const result = (await this.client.eval(
        HOLD_SEATS_LUA,
        keys.length,
        ...keys,
        bookingId,
        String(ttlSeconds),
      )) as [number, string?];

      if (result[0] === 0) {
        const conflictKey = result[1] ?? "";
        const conflictSeatId = conflictKey.split(":").pop();
        return { acquired: false, conflictSeatId };
      }

      const setKey = bookingSeatsSetKey(bookingId);
      const pipeline = this.client.pipeline();
      pipeline.sadd(setKey, ...seatIds);
      pipeline.expire(setKey, ttlSeconds + 60);
      await pipeline.exec();

      return { acquired: true, degraded: false };
    } catch (err) {
      this.degraded = true;
      logger.error(
        { component: "redis", err: err instanceof Error ? err.message : String(err) },
        "Redis hold failed; falling back to PostgreSQL row locks",
      );
      return { acquired: true, degraded: true };
    }
  }

  async releaseSeats(eventId: string, seatIds: string[], bookingId: string): Promise<void> {
    if (this.isDegraded() || !this.client || seatIds.length === 0) {
      return;
    }

    const keys = seatIds.map((id) => seatLockKey(eventId, id));
    try {
      await this.client.eval(RELEASE_SEATS_LUA, keys.length, ...keys, bookingId);
      await this.client.del(bookingSeatsSetKey(bookingId));
    } catch (err) {
      logger.warn(
        { component: "redis", bookingId, err: err instanceof Error ? err.message : String(err) },
        "Redis releaseSeats failed",
      );
    }
  }

  async getHeldSeatIdsForEvent(eventId: string): Promise<Set<string>> {
    const held = new Set<string>();
    if (this.isDegraded() || !this.client) {
      return held;
    }

    const prefix = `seat:${eventId}:`;
    let cursor = "0";
    try {
      do {
        const [nextCursor, keys] = await this.client.scan(
          cursor,
          "MATCH",
          `${prefix}*`,
          "COUNT",
          500,
        );
        cursor = nextCursor;
        for (let i = 0; i < keys.length; i++) {
          const key = keys[i];
          if (key) {
            held.add(key.slice(prefix.length));
          }
        }
      } while (cursor !== "0");
    } catch (err) {
      logger.warn(
        { component: "redis", eventId, err: err instanceof Error ? err.message : String(err) },
        "Failed scanning held seat keys from Redis",
      );
    }

    return held;
  }

  async incrementRateLimit(key: string, windowSeconds: number): Promise<number | null> {
    if (this.isDegraded() || !this.client) {
      return null;
    }
    try {
      const count = await this.client.incr(key);
      if (count === 1) {
        await this.client.expire(key, windowSeconds);
      }
      return count;
    } catch {
      return null;
    }
  }
}
