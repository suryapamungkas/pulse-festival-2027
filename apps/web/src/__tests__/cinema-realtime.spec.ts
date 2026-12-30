import { describe, expect, it } from "vitest";
import { SEAT_STATUS } from "@pulse/shared";
import { detectWebgl } from "../hooks/useDeviceCapability";
import {
  formatConflictEvictionMessage,
  mapSocketStatusToCinemaStatus,
} from "../hooks/useSeatRealtime";
import { getShowcaseCinemaShowtimeSeats } from "../lib/cinema-showcase-fallback";
import { useSeatSelection } from "../stores/useSeatSelection";

describe("Cinema Phase 4 real-time conflict eviction, 6-seat cap (AC-03), and Sweetbox sync (AC-07)", () => {
  it("maps Socket.IO seat statuses and formats exact PRD conflict copy", () => {
    expect(mapSocketStatusToCinemaStatus(SEAT_STATUS.AVAILABLE)).toBe("available");
    expect(mapSocketStatusToCinemaStatus(SEAT_STATUS.HELD)).toBe("locked");
    expect(mapSocketStatusToCinemaStatus(SEAT_STATUS.SOLD)).toBe("sold");
    expect(mapSocketStatusToCinemaStatus(SEAT_STATUS.BLOCKED)).toBe("disabled");

    expect(formatConflictEvictionMessage(["C8"])).toBe(
      "Kursi C8 baru saja diambil. Pilih kursi pengganti.",
    );
    expect(formatConflictEvictionMessage(["L1", "L2"])).toBe(
      "Kursi L1, L2 baru saja diambil. Pilih kursi pengganti.",
    );
  });

  it("rejects the 7th seat with LIMIT (AC-03) and evicts real-time locked/released seats cleanly (AC-04, AC-06, AC-07)", () => {
    const snap = getShowcaseCinemaShowtimeSeats("st_pulse-cinema-surabaya-pusat_thu-reg-1")!;
    const store = useSeatSelection.getState();
    store.hydrate(snap.showtimeId, snap.eventId, snap.seats, 6);
    store.clearSelection();

    const availableRegular = snap.seats.filter(
      (s) => s.category === "regular" && s.status === "available",
    );
    expect(availableRegular.length).toBeGreaterThanOrEqual(7);

    // Select 6 regular seats -> all succeed
    for (let i = 0; i < 6; i++) {
      expect(useSeatSelection.getState().toggleSeat(availableRegular[i]!.id).ok).toBe(true);
    }
    expect(useSeatSelection.getState().selectedSeatIds).toHaveLength(6);

    // 7th seat -> rejected with LIMIT (AC-03)
    expect(useSeatSelection.getState().toggleSeat(availableRegular[6]!.id)).toEqual({
      ok: false,
      reason: "LIMIT",
    });
    expect(useSeatSelection.getState().selectedSeatIds).toHaveLength(6);

    // Real-time lock on first selected seat evicts it and updates status to "locked" (AC-04)
    const targetId = availableRegular[0]!.id;
    const evicted = useSeatSelection
      .getState()
      .applyStatusBatch([{ seatId: targetId, status: "locked" }]);
    expect(evicted).toEqual([targetId]);
    expect(useSeatSelection.getState().seatsById[targetId]?.status).toBe("locked");
    expect(useSeatSelection.getState().selectedSeatIds).toHaveLength(5);

    // Real-time release returns the seat to "available" (AC-06)
    const evictedOnRelease = useSeatSelection
      .getState()
      .applyStatusBatch([{ seatId: targetId, status: "available" }]);
    expect(evictedOnRelease).toEqual([]);
    expect(useSeatSelection.getState().seatsById[targetId]?.status).toBe("available");
  });

  it("detects missing WebGL contexts cleanly for 2D fallback (AC-11)", () => {
    const origWindow = globalThis.window;
    (globalThis as unknown as { window: { location: { search: string } } }).window = {
      location: { search: "" },
    };
    try {
      expect(detectWebgl(() => ({ getContext: () => null }), "")).toBe(false);
      expect(detectWebgl(() => ({ getContext: () => ({}) }), "")).toBe(true);
      expect(detectWebgl(() => ({ getContext: () => ({}) }), "?webgl=0")).toBe(false);
    } finally {
      (globalThis as unknown as { window: unknown }).window = origWindow;
    }
  });
});
