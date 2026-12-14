import {
  ConnectedSocket,
  MessageBody,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import { createAdapter } from "@socket.io/redis-adapter";
import Redis from "ioredis";
import type { Server, Socket } from "socket.io";
import { BookingStatus, SeatStatus } from "@prisma/client";
import {
  getEventRoom,
  REALTIME_NAMESPACE,
  SOCKET_EVENTS,
  type QuotaUpdatedPayload,
  type RoomJoinPayload,
  type RoomLeavePayload,
  type SeatHeldPayload,
  type SeatReleasedPayload,
  type SeatSoldPayload,
  type SeatsSnapshotPayload,
} from "@pulse/shared";
import { getEnv } from "@/infra/env";
import { logger } from "@/infra/logger";
import { PrismaService } from "@/infra/prisma.service";
import { RedisService } from "@/infra/redis.service";

@WebSocketGateway({
  namespace: REALTIME_NAMESPACE,
  cors: {
    origin: true,
    credentials: true,
  },
})
export class RealtimeGateway implements OnGatewayInit {
  @WebSocketServer()
  private server!: Server;

  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async afterInit(server: Server): Promise<void> {
    const env = getEnv();
    try {
      this.pubClient = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: true });
      this.subClient = this.pubClient.duplicate();
      this.pubClient.on("error", (err) =>
        logger.warn({ component: "socket-redis-pub", err: err.message }, "Redis adapter pub error"),
      );
      this.subClient.on("error", (err) =>
        logger.warn({ component: "socket-redis-sub", err: err.message }, "Redis adapter sub error"),
      );
      await Promise.all([this.pubClient.connect(), this.subClient.connect()]);
      // Namespace Server exposes parent IO server via `.server`
      const io = (server as unknown as { server?: Server }).server ?? server;
      io.adapter(createAdapter(this.pubClient, this.subClient));
      logger.info({ component: "realtime" }, "Socket.IO Redis adapter enabled");
    } catch (err) {
      logger.warn(
        { component: "realtime", err: err instanceof Error ? err.message : String(err) },
        "Socket.IO running with default in-memory adapter (Redis unavailable)",
      );
    }
  }

  @SubscribeMessage(SOCKET_EVENTS.ROOM_JOIN)
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: RoomJoinPayload,
  ): Promise<void> {
    if (!payload?.eventId) return;
    const room = getEventRoom(payload.eventId);
    await client.join(room);

    const snapshot = await this.buildSeatsSnapshot(payload.eventId);
    client.emit(SOCKET_EVENTS.SEATS_SNAPSHOT, snapshot);
  }

  @SubscribeMessage(SOCKET_EVENTS.ROOM_LEAVE)
  async handleLeaveRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: RoomLeavePayload,
  ): Promise<void> {
    if (!payload?.eventId) return;
    await client.leave(getEventRoom(payload.eventId));
  }

  async buildSeatsSnapshot(eventId: string): Promise<SeatsSnapshotPayload> {
    const [soldSeats, redisHeld, dbPending] = await Promise.all([
      this.prisma.eventSeat.findMany({
        where: { section: { eventId }, status: { in: [SeatStatus.SOLD, SeatStatus.BLOCKED] } },
        select: { id: true },
      }),
      this.redis.getHeldSeatIdsForEvent(eventId),
      this.prisma.bookingSeat.findMany({
        where: {
          isActive: true,
          booking: {
            eventId,
            status: BookingStatus.PENDING,
            expiresAt: { gt: new Date() },
          },
        },
        select: { eventSeatId: true },
      }),
    ]);

    const soldIds = soldSeats.map((s) => s.id);
    const soldSet = new Set(soldIds);
    const heldSet = new Set<string>(redisHeld);
    for (const bs of dbPending) {
      if (!soldSet.has(bs.eventSeatId)) {
        heldSet.add(bs.eventSeatId);
      }
    }

    return {
      eventId,
      held: Array.from(heldSet),
      sold: soldIds,
    };
  }

  emitSeatHeld(payload: SeatHeldPayload): void {
    this.server?.to(getEventRoom(payload.eventId)).emit(SOCKET_EVENTS.SEAT_HELD, payload);
  }

  emitSeatReleased(payload: SeatReleasedPayload): void {
    this.server?.to(getEventRoom(payload.eventId)).emit(SOCKET_EVENTS.SEAT_RELEASED, payload);
  }

  emitSeatSold(payload: SeatSoldPayload): void {
    this.server?.to(getEventRoom(payload.eventId)).emit(SOCKET_EVENTS.SEAT_SOLD, payload);
  }

  async emitSectionQuotas(eventId: string, sectionIds: string[]): Promise<void> {
    const uniqueSectionIds = Array.from(new Set(sectionIds));
    if (uniqueSectionIds.length === 0) return;

    const heldSet = await this.redis.getHeldSeatIdsForEvent(eventId);
    const dbPending = await this.prisma.bookingSeat.findMany({
      where: {
        isActive: true,
        booking: { eventId, status: BookingStatus.PENDING, expiresAt: { gt: new Date() } },
        eventSeat: { sectionId: { in: uniqueSectionIds } },
      },
      select: { eventSeatId: true },
    });
    for (const bs of dbPending) heldSet.add(bs.eventSeatId);

    const seats = await this.prisma.eventSeat.findMany({
      where: { sectionId: { in: uniqueSectionIds } },
      select: { id: true, sectionId: true, status: true },
    });

    const remainingBySection = new Map<string, number>();
    for (const sid of uniqueSectionIds) remainingBySection.set(sid, 0);

    for (const seat of seats) {
      if (seat.status === SeatStatus.AVAILABLE && !heldSet.has(seat.id)) {
        remainingBySection.set(seat.sectionId, (remainingBySection.get(seat.sectionId) ?? 0) + 1);
      }
    }

    for (const [sectionId, remaining] of remainingBySection.entries()) {
      const payload: QuotaUpdatedPayload = { eventId, sectionId, remaining };
      this.server?.to(getEventRoom(eventId)).emit(SOCKET_EVENTS.QUOTA_UPDATED, payload);
    }
  }
}
