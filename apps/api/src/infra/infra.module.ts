import { Global, Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";
import { RedisService } from "./redis.service";
import { MidtransService } from "./midtrans.service";

@Global()
@Module({
  providers: [PrismaService, RedisService, MidtransService],
  exports: [PrismaService, RedisService, MidtransService],
})
export class InfraModule {}
