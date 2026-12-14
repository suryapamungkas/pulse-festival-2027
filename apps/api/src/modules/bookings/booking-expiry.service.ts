import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Queue, Worker } from "bullmq";
import { BookingStatus } from "@prisma/client";
import { getEnv } from "@/infra/env";
import { logger } from "@/infra/logger";
import { PrismaService } from "@/infra/prisma.service";

const QUEUE_NAME = "booking-expiry";

function parseRedisConnection(redisUrl: string) {
  const url = new URL(redisUrl);
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    password: url.password || undefined,
    db: url.pathname && url.pathname.length > 1 ? Number(url.pathname.slice(1)) : 0,
    maxRetriesPerRequest: null,
  };
}

@Injectable()
export class BookingExpiryService implements OnModuleInit, OnModuleDestroy {
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private sweeperTimer: NodeJS.Timeout | null = null;
  private expireHandler: ((bookingId: string) => Promise<void>) | null = null;

  constructor(private readonly prisma: PrismaService) {}

  registerExpireHandler(handler: (bookingId: string) => Promise<void>): void {
    this.expireHandler = handler;
  }

  async onModuleInit(): Promise<void> {
    const env = getEnv();

    if (env.NODE_ENV !== "test") {
      try {
        const connection = parseRedisConnection(env.REDIS_URL);
        this.queue = new Queue(QUEUE_NAME, { connection });
        this.worker = new Worker(
          QUEUE_NAME,
          async (job) => {
            const bookingId = (job.data as { bookingId?: string })?.bookingId;
            if (bookingId && this.expireHandler) {
              await this.expireHandler(bookingId);
            }
          },
          { connection, concurrency: 5 },
        );

        this.worker.on("error", (err) => {
          logger.warn({ component: "bullmq", err: err.message }, "BullMQ worker error");
        });
        this.queue.on("error", (err) => {
          logger.warn({ component: "bullmq", err: err.message }, "BullMQ queue error");
        });
      } catch (err) {
        logger.warn(
          { component: "bullmq", err: err instanceof Error ? err.message : String(err) },
          "BullMQ initialization failed; relying on sweeper fallback",
        );
      }

      // Safety-net sweeper every 60s (AGENTS.md 10.6): cleans expired PENDING bookings > 30s past expiresAt
      this.sweeperTimer = setInterval(() => {
        void this.sweepExpiredBookings();
      }, 60_000);
      this.sweeperTimer.unref();
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.sweeperTimer) {
      clearInterval(this.sweeperTimer);
      this.sweeperTimer = null;
    }
    if (this.worker) {
      await this.worker.close().catch(() => undefined);
    }
    if (this.queue) {
      await this.queue.close().catch(() => undefined);
    }
  }

  async scheduleExpiry(bookingId: string, delayMs: number): Promise<void> {
    if (!this.queue) return;
    try {
      await this.queue.add(
        "expire-booking",
        { bookingId },
        {
          jobId: `expire-${bookingId}`,
          delay: Math.max(1000, delayMs),
          removeOnComplete: true,
          removeOnFail: 100,
        },
      );
    } catch (err) {
      logger.warn(
        { component: "bullmq", bookingId, err: err instanceof Error ? err.message : String(err) },
        "Failed to schedule expiry job; sweeper will handle it",
      );
    }
  }

  async sweepExpiredBookings(): Promise<number> {
    if (!this.expireHandler) return 0;
    const cutoff = new Date(Date.now() - 30_000);
    let stale: Array<{ id: string }>;
    try {
      stale = await this.prisma.booking.findMany({
        where: {
          status: BookingStatus.PENDING,
          expiresAt: { lt: cutoff },
        },
        select: { id: true },
        take: 100,
      });
    } catch (err) {
      logger.error(
        {
          component: "sweeper",
          err: err instanceof Error ? err.message : String(err),
        },
        "Sweeper query failed (database temporarily unreachable); retrying next cycle",
      );
      return 0;
    }

    for (const row of stale) {
      try {
        await this.expireHandler(row.id);
      } catch (err) {
        logger.error(
          {
            component: "sweeper",
            bookingId: row.id,
            err: err instanceof Error ? err.message : String(err),
          },
          "Sweeper failed to expire booking",
        );
      }
    }
    return stale.length;
  }
}
