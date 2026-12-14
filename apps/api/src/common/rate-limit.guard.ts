import { CanActivate, ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { ERROR_CODES } from "@pulse/shared";
import { getEnv } from "@/infra/env";
import { RedisService } from "@/infra/redis.service";
import { ApiException } from "./api-exception";
import type { AuthenticatedUser } from "./auth.decorators";

interface MemoryBucket {
  count: number;
  resetAt: number;
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly fallbackBuckets = new Map<string, MemoryBucket>();

  constructor(private readonly redis: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const env = getEnv();
    if (env.NODE_ENV === "test" && env.DISABLE_RATE_LIMIT) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const path = request.path;
    const method = request.method.toUpperCase();
    const ip = request.ip || request.socket.remoteAddress || "unknown";
    const userId = request.user?.id;

    // Rate limit thresholds from AGENTS.md 11.4
    let limit = 100;
    let bucketKey = `rl:default:${ip}`;

    if (path.includes("/auth/")) {
      limit = 10;
      bucketKey = `rl:auth:${ip}`;
    } else if (method === "POST" && /\/bookings\/?$/.test(path)) {
      limit = 20;
      bucketKey = `rl:bookings:${userId ?? ip}`;
    } else if (path.includes("/admin/checkin")) {
      limit = 120;
      bucketKey = `rl:checkin:${userId ?? ip}`;
    } else if (path.includes("/payments/midtrans/webhook")) {
      return true;
    }

    const windowSec = 60;
    const redisCount = await this.redis.incrementRateLimit(bucketKey, windowSec);
    let current = redisCount;

    if (current === null) {
      const now = Date.now();
      const existing = this.fallbackBuckets.get(bucketKey);
      if (!existing || existing.resetAt <= now) {
        this.fallbackBuckets.set(bucketKey, { count: 1, resetAt: now + windowSec * 1000 });
        current = 1;
      } else {
        existing.count += 1;
        current = existing.count;
      }
    }

    if (current > limit) {
      throw new ApiException(
        ERROR_CODES.RATE_LIMITED,
        HttpStatus.TOO_MANY_REQUESTS,
        "Terlalu banyak permintaan. Silakan coba beberapa saat lagi.",
      );
    }

    return true;
  }
}
