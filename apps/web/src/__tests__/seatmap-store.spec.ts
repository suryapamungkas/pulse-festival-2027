import { beforeEach, describe, expect, it } from "vitest";
import { MAX_SEATS_PER_BOOKING, SEAT_STATUS, type SeatMapItem } from "@pulse/shared";
import { useSeatMapStore } from "../stores/seatmap-store";

function makeSeats(count: number): SeatMapItem[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `seat-${idx + 1}`,
    sectionId: "sec-1",
    sectionName: "VIP MONOLITH",
    sectionColor: "#C6FF3D",
    price: 2500000,
    row: "A",
    number: idx + 1,
    x: idx * 20,
    y: 100,
    status: SEAT_STATUS.AVAILABLE,
  }));
}

describe("useSeatMapStore", () => {
  beforeEach(() => {
    useSeatMapStore.getState().clearSelection();
    useSeatMapStore.getState().hydrate("evt-1", makeSeats(10));
  });

  it("enforces max 6 seats per booking and allows deselecting", () => {
    const store = useSeatMapStore.getState();
    for (let i = 1; i <= MAX_SEATS_PER_BOOKING; i++) {
      expect(store.toggleSeat(`seat-${i}`).ok).toBe(true);
    }

    const seventh = useSeatMapStore.getState().toggleSeat("seat-7");
    expect(seventh).toEqual({ ok: false, reason: "LIMIT" });
    expect(useSeatMapStore.getState().selectedSeatIds).toHaveLength(MAX_SEATS_PER_BOOKING);

    // Deselecting works
    expect(useSeatMapStore.getState().toggleSeat("seat-1").ok).toBe(true);
    expect(useSeatMapStore.getState().selectedSeatIds).toHaveLength(MAX_SEATS_PER_BOOKING - 1);
  });

  it("evicts locally selected seat when another user holds it via real-time batch", () => {
    useSeatMapStore.getState().toggleSeat("seat-2");
    useSeatMapStore.getState().toggleSeat("seat-3");

    const evicted = useSeatMapStore
      .getState()
      .applyStatusBatch([{ seatId: "seat-2", status: SEAT_STATUS.HELD }]);

    expect(evicted).toEqual(["seat-2"]);
    expect(useSeatMapStore.getState().selectedSeatIds).toEqual(["seat-3"]);
    expect(useSeatMapStore.getState().seatsById["seat-2"]?.status).toBe(SEAT_STATUS.HELD);
  });

  it("preserves exact total count across hydration transitions without mismatch", () => {
    const seats = makeSeats(10);
    useSeatMapStore.getState().hydrate("evt-2", seats);
    expect(useSeatMapStore.getState().seatOrder).toHaveLength(10);
  });
});
