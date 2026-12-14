"use client";

import { useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";
import {
  REALTIME_NAMESPACE,
  SEAT_STATUS,
  SOCKET_EVENTS,
  type QuotaUpdatedPayload,
  type SeatDisplayStatus,
  type SeatHeldPayload,
  type SeatReleasedPayload,
  type SeatSoldPayload,
  type SeatsSnapshotPayload,
} from "@pulse/shared";

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000";

let sharedSocket: Socket | null = null;

function getSharedSocket(): Socket {
  if (!sharedSocket) {
    sharedSocket = io(`${SOCKET_URL}${REALTIME_NAMESPACE}`, {
      transports: ["websocket", "polling"],
      withCredentials: true,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 6000,
    });
  }
  return sharedSocket;
}

export interface UseSeatSocketOptions {
  eventId: string | null;
  onStatusBatch?: (updates: Array<{ seatId: string; status: SeatDisplayStatus }>) => void;
  onSnapshot?: (snapshot: SeatsSnapshotPayload) => void;
  onQuotaUpdated?: (payload: QuotaUpdatedPayload) => void;
  onConnectionChange?: (status: "connected" | "reconnecting" | "polling") => void;
  onPollFallback?: () => Promise<void>;
}

// One Socket.IO connection per tab + 75ms batching + reconnect resync + 5s polling fallback (AGENTS.md 12.4 & 10.7)
export function useSeatSocket({
  eventId,
  onStatusBatch,
  onSnapshot,
  onQuotaUpdated,
  onConnectionChange,
  onPollFallback,
}: UseSeatSocketOptions): void {
  const callbacksRef = useRef({
    onStatusBatch,
    onSnapshot,
    onQuotaUpdated,
    onConnectionChange,
    onPollFallback,
  });
  callbacksRef.current = {
    onStatusBatch,
    onSnapshot,
    onQuotaUpdated,
    onConnectionChange,
    onPollFallback,
  };

  useEffect(() => {
    if (!eventId) return;

    const socket = getSharedSocket();
    const pendingUpdates = new Map<string, SeatDisplayStatus>();
    let batchTimer: ReturnType<typeof setTimeout> | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const flushBatch = () => {
      batchTimer = null;
      if (pendingUpdates.size === 0) return;
      const batch: Array<{ seatId: string; status: SeatDisplayStatus }> = [];
      pendingUpdates.forEach((status, seatId) => {
        batch.push({ seatId, status });
      });
      pendingUpdates.clear();
      callbacksRef.current.onStatusBatch?.(batch);
    };

    const queueStatus = (seatIds: string[], status: SeatDisplayStatus) => {
      for (let i = 0; i < seatIds.length; i++) {
        const id = seatIds[i];
        if (id) pendingUpdates.set(id, status);
      }
      if (!batchTimer) {
        batchTimer = setTimeout(flushBatch, 75);
      }
    };

    const startFallbackPolling = () => {
      if (pollTimer) return;
      callbacksRef.current.onConnectionChange?.("polling");
      pollTimer = setInterval(() => {
        void callbacksRef.current.onPollFallback?.();
      }, 5000);
    };

    const stopFallbackPolling = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const joinRoom = () => {
      stopFallbackPolling();
      callbacksRef.current.onConnectionChange?.("connected");
      socket.emit(SOCKET_EVENTS.ROOM_JOIN, { eventId });
    };

    const handleDisconnect = () => {
      callbacksRef.current.onConnectionChange?.("reconnecting");
      startFallbackPolling();
    };

    const handleSeatHeld = (payload: SeatHeldPayload) => {
      if (payload.eventId !== eventId) return;
      queueStatus(payload.seatIds, SEAT_STATUS.HELD);
    };

    const handleSeatReleased = (payload: SeatReleasedPayload) => {
      if (payload.eventId !== eventId) return;
      queueStatus(payload.seatIds, SEAT_STATUS.AVAILABLE);
    };

    const handleSeatSold = (payload: SeatSoldPayload) => {
      if (payload.eventId !== eventId) return;
      queueStatus(payload.seatIds, SEAT_STATUS.SOLD);
    };

    const handleSnapshot = (payload: SeatsSnapshotPayload) => {
      if (payload.eventId !== eventId) return;
      pendingUpdates.clear();
      callbacksRef.current.onSnapshot?.(payload);
    };

    const handleQuota = (payload: QuotaUpdatedPayload) => {
      if (payload.eventId !== eventId) return;
      callbacksRef.current.onQuotaUpdated?.(payload);
    };

    socket.on("connect", joinRoom);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleDisconnect);
    socket.on(SOCKET_EVENTS.SEAT_HELD, handleSeatHeld);
    socket.on(SOCKET_EVENTS.SEAT_RELEASED, handleSeatReleased);
    socket.on(SOCKET_EVENTS.SEAT_SOLD, handleSeatSold);
    socket.on(SOCKET_EVENTS.SEATS_SNAPSHOT, handleSnapshot);
    socket.on(SOCKET_EVENTS.QUOTA_UPDATED, handleQuota);

    if (socket.connected) {
      joinRoom();
    } else {
      callbacksRef.current.onConnectionChange?.("reconnecting");
      socket.connect();
    }

    return () => {
      if (batchTimer) clearTimeout(batchTimer);
      stopFallbackPolling();
      socket.emit(SOCKET_EVENTS.ROOM_LEAVE, { eventId });
      socket.off("connect", joinRoom);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleDisconnect);
      socket.off(SOCKET_EVENTS.SEAT_HELD, handleSeatHeld);
      socket.off(SOCKET_EVENTS.SEAT_RELEASED, handleSeatReleased);
      socket.off(SOCKET_EVENTS.SEAT_SOLD, handleSeatSold);
      socket.off(SOCKET_EVENTS.SEATS_SNAPSHOT, handleSnapshot);
      socket.off(SOCKET_EVENTS.QUOTA_UPDATED, handleQuota);
    };
  }, [eventId]);
}
