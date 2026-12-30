import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { Public } from "@/common/auth.decorators";
import { PrismaService } from "@/infra/prisma.service";
import { RedisService } from "@/infra/redis.service";

@Controller()
export class SystemController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get("health")
  async getHealth() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException("Database connection unavailable");
    }
    return {
      status: "ok",
      database: "up",
      redisDegraded: this.redis.isDegraded(),
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Get("server-time")
  getServerTime() {
    return { serverTime: new Date().toISOString() };
  }
}
