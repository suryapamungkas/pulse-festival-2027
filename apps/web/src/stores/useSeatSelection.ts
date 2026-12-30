"use client";

import { create } from "zustand";
import {
  MAX_SEATS_PER_BOOKING,
  toggleCinemaSeatSelection,
  type Category,
  type CinemaSeatStatus,
  type CinemaShowtimeSeatDto,
} from "@pulse/shared";

interface CinemaSelectionState {
  showtimeId: string | null;
  eventId: string | null;
  maxSeats: number;
  seatsById: Record<string, CinemaShowtimeSeatDto>;
  seatOrder: string[];
  selectedSeatIds: string[];
  activeCategory: Category | "all";
  focusedSeatId: string | null;
  hoveredSeatId: string | null;
  connectionStatus: "connected" | "reconnecting" | "polling";
  hydrate: (
    showtimeId: string,
    eventId: string,
    seats: CinemaShowtimeSeatDto[],
    maxSeats?: number,
  ) => void;
  setActiveCategory: (category: Category | "all") => void;
  setFocusedSeat: (seatId: string | null) => void;
  setHoveredSeat: (seatId: string | null) => void;
  setConnectionStatus: (status: "connected" | "reconnecting" | "polling") => void;
  toggleSeat: (seatId: string) => {
    ok: boolean;
    reason?: "LIMIT" | "UNAVAILABLE" | "INCOMPLETE_PAIR";
  };
  setSelectedSeats: (seatIds: string[]) => void;
  clearSelection: () => void;
  applyStatusBatch: (updates: Array<{ seatId: string; status: CinemaSeatStatus }>) => string[];
  applySnapshot: (lockedIds: string[], soldIds: string[]) => string[];
}

// Single source of truth for Kategori, 2D Kursi, 3D Studio, and Summary (PRD FR-04 & AC-02)
export const useSeatSelection = create<CinemaSelectionState>((set, get) => ({
  showtimeId: null,
  eventId: null,
  maxSeats: MAX_SEATS_PER_BOOKING,
  seatsById: {},
  seatOrder: [],
  selectedSeatIds: [],
  activeCategory: "all",
  focusedSeatId: null,
  hoveredSeatId: null,
  connectionStatus: "reconnecting",

  hydrate: (showtimeId, eventId, seats, maxSeats = MAX_SEATS_PER_BOOKING) => {
    const seatsById: Record<string, CinemaShowtimeSeatDto> = {};
    const seatOrder: string[] = [];
    for (let i = 0; i < seats.length; i++) {
      const seat = seats[i];
      if (!seat) continue;
      seatsById[seat.id] = seat;
      seatOrder.push(seat.id);
    }

    const prevSelected = get().showtimeId === showtimeId ? get().selectedSeatIds : [];
    const stillValid = prevSelected.filter((id) => seatsById[id]?.status === "available");

    set({
      showtimeId,
      eventId,
      maxSeats,
      seatsById,
      seatOrder,
      selectedSeatIds: stillValid,
      activeCategory: get().showtimeId === showtimeId ? get().activeCategory : "all",
    });
  },

  setActiveCategory: (activeCategory) => set({ activeCategory }),
  setFocusedSeat: (focusedSeatId) => set({ focusedSeatId }),
  setHoveredSeat: (hoveredSeatId) => set({ hoveredSeatId }),
  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),

  toggleSeat: (seatId) => {
    const state = get();
    const allSeats = state.seatOrder
      .map((id) => state.seatsById[id])
      .filter((s): s is CinemaShowtimeSeatDto => Boolean(s));

    const res = toggleCinemaSeatSelection(state.selectedSeatIds, seatId, allSeats, state.maxSeats);
    if (res.ok) {
      set({ selectedSeatIds: res.nextSelectedIds });
    }
    return { ok: res.ok, reason: res.reason };
  },

  setSelectedSeats: (seatIds) => {
    const state = get();
    const valid = seatIds
      .filter((id) => state.seatsById[id]?.status === "available")
      .slice(0, state.maxSeats);
    set({ selectedSeatIds: valid });
  },

  clearSelection: () => set({ selectedSeatIds: [] }),

  applyStatusBatch: (updates) => {
    if (updates.length === 0) return [];
    const state = get();
    const nextMap = { ...state.seatsById };
    const evictedSet = new Set<string>();

    for (const item of updates) {
      const existing = nextMap[item.seatId];
      if (!existing) continue;
      nextMap[item.seatId] = { ...existing, status: item.status };
      if (item.status !== "available" && state.selectedSeatIds.includes(item.seatId)) {
        evictedSet.add(item.seatId);
        // If one sweetbox seat becomes unavailable, release its partner too (AC-07)
        if (existing.pairId) {
          for (const id of state.seatOrder) {
            const partner = nextMap[id];
            if (partner?.pairId === existing.pairId && state.selectedSeatIds.includes(id)) {
              evictedSet.add(id);
            }
          }
        }
      }
    }

    const evicted = Array.from(evictedSet);
    set({
      seatsById: nextMap,
      selectedSeatIds:
        evicted.length > 0
          ? state.selectedSeatIds.filter((id) => !evictedSet.has(id))
          : state.selectedSeatIds,
    });
    return evicted;
  },

  applySnapshot: (lockedIds, soldIds) => {
    const state = get();
    const lockedSet = new Set(lockedIds);
    const soldSet = new Set(soldIds);
    const nextMap: Record<string, CinemaShowtimeSeatDto> = {};
    const evictedSet = new Set<string>();

    for (const id of state.seatOrder) {
      const seat = state.seatsById[id];
      if (!seat) continue;

      let status: CinemaSeatStatus = "available";
      if (seat.status === "disabled") status = "disabled";
      else if (soldSet.has(id)) status = "sold";
      else if (lockedSet.has(id)) status = "locked";

      nextMap[id] = seat.status === status ? seat : { ...seat, status };
      if (status !== "available" && state.selectedSeatIds.includes(id)) {
        evictedSet.add(id);
      }
    }

    // Evict dangling half of any sweetbox pair
    for (const id of state.selectedSeatIds) {
      const seat = nextMap[id];
      if (seat?.pairId && evictedSet.has(id)) {
        for (const otherId of state.selectedSeatIds) {
          if (nextMap[otherId]?.pairId === seat.pairId) {
            evictedSet.add(otherId);
          }
        }
      }
    }

    const evicted = Array.from(evictedSet);
    set({
      seatsById: nextMap,
      selectedSeatIds:
        evicted.length > 0
          ? state.selectedSeatIds.filter((id) => !evictedSet.has(id))
          : state.selectedSeatIds,
    });
    return evicted;
  },
}));
