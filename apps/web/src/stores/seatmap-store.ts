"use client";

import { create } from "zustand";
import {
  MAX_SEATS_PER_BOOKING,
  SEAT_STATUS,
  type SeatDisplayStatus,
  type SeatMapItem,
} from "@pulse/shared";

interface SeatMapState {
  eventId: string | null;
  seatsById: Record<string, SeatMapItem>;
  seatOrder: string[];
  selectedSeatIds: string[];
  activeSectionId: string | null;
  focusedSeatId: string | null;
  connectionStatus: "connected" | "reconnecting" | "polling";
  hydrate: (eventId: string, seats: SeatMapItem[]) => void;
  setActiveSection: (sectionId: string | null) => void;
  setFocusedSeat: (seatId: string | null) => void;
  setConnectionStatus: (status: "connected" | "reconnecting" | "polling") => void;
  toggleSeat: (seatId: string) => { ok: boolean; reason?: "LIMIT" | "UNAVAILABLE" };
  clearSelection: () => void;
  applyStatusBatch: (updates: Array<{ seatId: string; status: SeatDisplayStatus }>) => string[];
  applySnapshot: (held: string[], sold: string[]) => string[];
}

export const useSeatMapStore = create<SeatMapState>((set, get) => ({
  eventId: null,
  seatsById: {},
  seatOrder: [],
  selectedSeatIds: [],
  activeSectionId: null,
  focusedSeatId: null,
  connectionStatus: "reconnecting",

  hydrate: (eventId, seats) => {
    const seatsById: Record<string, SeatMapItem> = {};
    const seatOrder: string[] = [];
    for (let i = 0; i < seats.length; i++) {
      const seat = seats[i];
      if (!seat) continue;
      seatsById[seat.id] = seat;
      seatOrder.push(seat.id);
    }
    const prevSelected = get().eventId === eventId ? get().selectedSeatIds : [];
    const stillAvailable = prevSelected.filter(
      (id) => seatsById[id]?.status === SEAT_STATUS.AVAILABLE,
    );
    set({
      eventId,
      seatsById,
      seatOrder,
      selectedSeatIds: stillAvailable,
    });
  },

  setActiveSection: (sectionId) => set({ activeSectionId: sectionId }),
  setFocusedSeat: (seatId) => set({ focusedSeatId: seatId }),
  setConnectionStatus: (status) => set({ connectionStatus: status }),

  toggleSeat: (seatId) => {
    const state = get();
    const seat = state.seatsById[seatId];
    if (!seat) return { ok: false, reason: "UNAVAILABLE" };

    const already = state.selectedSeatIds.includes(seatId);
    if (already) {
      set({
        selectedSeatIds: state.selectedSeatIds.filter((id) => id !== seatId),
      });
      return { ok: true };
    }

    if (seat.status !== SEAT_STATUS.AVAILABLE) {
      return { ok: false, reason: "UNAVAILABLE" };
    }

    if (state.selectedSeatIds.length >= MAX_SEATS_PER_BOOKING) {
      return { ok: false, reason: "LIMIT" };
    }

    set({
      selectedSeatIds: [...state.selectedSeatIds, seatId],
    });
    return { ok: true };
  },

  clearSelection: () => set({ selectedSeatIds: [] }),

  applyStatusBatch: (updates) => {
    if (updates.length === 0) return [];
    const state = get();
    const nextMap = { ...state.seatsById };
    const evicted: string[] = [];

    for (let i = 0; i < updates.length; i++) {
      const item = updates[i];
      if (!item) continue;
      const existing = nextMap[item.seatId];
      if (!existing) continue;
      nextMap[item.seatId] = { ...existing, status: item.status };
      if (item.status !== SEAT_STATUS.AVAILABLE && state.selectedSeatIds.includes(item.seatId)) {
        evicted.push(item.seatId);
      }
    }

    set({
      seatsById: nextMap,
      selectedSeatIds:
        evicted.length > 0
          ? state.selectedSeatIds.filter((id) => !evicted.includes(id))
          : state.selectedSeatIds,
    });

    return evicted;
  },

  applySnapshot: (held, sold) => {
    const state = get();
    const heldSet = new Set(held);
    const soldSet = new Set(sold);
    const nextMap: Record<string, SeatMapItem> = {};
    const evicted: string[] = [];

    for (let i = 0; i < state.seatOrder.length; i++) {
      const id = state.seatOrder[i];
      if (!id) continue;
      const seat = state.seatsById[id];
      if (!seat) continue;

      let status: SeatDisplayStatus = SEAT_STATUS.AVAILABLE;
      if (soldSet.has(id)) status = SEAT_STATUS.SOLD;
      else if (heldSet.has(id)) status = SEAT_STATUS.HELD;

      nextMap[id] = seat.status === status ? seat : { ...seat, status };
      if (status !== SEAT_STATUS.AVAILABLE && state.selectedSeatIds.includes(id)) {
        evicted.push(id);
      }
    }

    set({
      seatsById: nextMap,
      selectedSeatIds:
        evicted.length > 0
          ? state.selectedSeatIds.filter((id) => !evicted.includes(id))
          : state.selectedSeatIds,
    });

    return evicted;
  },
}));
