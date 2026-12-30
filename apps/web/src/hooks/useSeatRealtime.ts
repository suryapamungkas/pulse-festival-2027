"use client";

import { useCallback } from "react";
import {
  SEAT_STATUS,
  type CinemaSeatStatus,
  type CinemaShowtimeSeatsSnapshot,
  type SeatDisplayStatus,
  type SeatsSnapshotPayload,
} from "@pulse/shared";
import { apiFetch } from "@/lib/api-client";
import { useSeatSocket } from "@/hooks/useSeatSocket";
import { useSeatSelection } from "@/stores/useSeatSelection";
import { useToastStore } from "@/stores/toast-store";

export function mapSocketStatusToCinemaStatus(status: SeatDisplayStatus): CinemaSeatStatus {
  if (status === SEAT_STATUS.HELD) return "locked";
  if (status === SEAT_STATUS.SOLD) return "sold";
  if (status === SEAT_STATUS.BLOCKED) return "disabled";
  return "available";
}

/**
 * Exact PRD Section 9 conflict copy when another session locks or purchases selected seat(s).
 */
export function formatConflictEvictionMessage(seatKeys: readonly string[]): string {
  const unique = Array.from(new Set(seatKeys)).filter(Boolean);
  if (unique.length === 0) {
    return "Kursi yang dipilih baru saja diambil. Pilih kursi pengganti.";
  }
  return `Kursi ${unique.join(", ")} baru saja diambil. Pilih kursi pengganti.`;
}

interface UseSeatRealtimeOptions {
  showtimeId: string;
  eventId: string;
  enabled?: boolean;
}

/**
 * Real-time Socket.IO subscription for PULSE Cinema showtimes (PRD FR-07, AC-04, AC-06, AC-07):
 * - Subscribes via single shared tab socket (`useSeatSocket`) with 75ms update batching.
 * - Immediately updates 3D Studio, 2D Kursi, and Summary via `useSeatSelection`.
 * - Evicts conflicted seats (including Sweetbox partner) and notifies user with PRD conflict copy.
 * - Falls back to 5-second REST snapshot polling if WebSocket disconnects.
 */
export function useSeatRealtime({
  showtimeId,
  eventId,
  enabled = true,
}: UseSeatRealtimeOptions): void {
  const pushToast = useToastStore((s) => s.push);

  const notifyEvicted = useCallback(
    (evictedIds: string[]) => {
      if (evictedIds.length === 0) return;
      const seatsById = useSeatSelection.getState().seatsById;
      const keys = evictedIds.map((id) => seatsById[id]?.seatKey ?? id);
      pushToast({
        variant: "error",
        title: formatConflictEvictionMessage(keys),
        description: "Status kursi diperbarui otomatis secara real-time.",
      });
    },
    [pushToast],
  );

  const handleStatusBatch = useCallback(
    (updates: Array<{ seatId: string; status: SeatDisplayStatus }>) => {
      const mapped = updates.map((u) => ({
        seatId: u.seatId,
        status: mapSocketStatusToCinemaStatus(u.status),
      }));
      const evicted = useSeatSelection.getState().applyStatusBatch(mapped);
      notifyEvicted(evicted);
    },
    [notifyEvicted],
  );

  const handleSnapshot = useCallback(
    (snapshot: SeatsSnapshotPayload) => {
      const evicted = useSeatSelection.getState().applySnapshot(snapshot.held, snapshot.sold);
      notifyEvicted(evicted);
    },
    [notifyEvicted],
  );

  const handleConnectionChange = useCallback((status: "connected" | "reconnecting" | "polling") => {
    useSeatSelection.getState().setConnectionStatus(status);
  }, []);

  const handlePollFallback = useCallback(async () => {
    try {
      const snap = await apiFetch<CinemaShowtimeSeatsSnapshot>(
        `/cinema/showtimes/${showtimeId}/seats`,
      );
      const lockedIds = snap.seats.filter((s) => s.status === "locked").map((s) => s.id);
      const soldIds = snap.seats.filter((s) => s.status === "sold").map((s) => s.id);
      const evicted = useSeatSelection.getState().applySnapshot(lockedIds, soldIds);
      notifyEvicted(evicted);
    } catch {
      // Keep polling silently until API/socket recovers
    }
  }, [showtimeId, notifyEvicted]);

  useSeatSocket({
    eventId: enabled ? eventId : null,
    onStatusBatch: handleStatusBatch,
    onSnapshot: handleSnapshot,
    onConnectionChange: handleConnectionChange,
    onPollFallback: handlePollFallback,
  });
}
