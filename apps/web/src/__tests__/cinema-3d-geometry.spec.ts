import { describe, expect, it } from "vitest";
import {
  computeCinemaRoomDimensions,
  computeCinemaRowTiers,
  computeCinemaSeat3DTransforms,
  computeVisibleRoomWalls,
  getFromScreenPose,
  getSeatPovPose,
  getStudioOverviewPose,
  POV_EYE_HEIGHT_METERS,
  POV_VERTICAL_FOV,
} from "../components/cinema/cinema-geometry";
import { getShowcaseCinemaShowtimeSeats } from "../lib/cinema-showcase-fallback";
import { useSeatSelection } from "../stores/useSeatSelection";

describe("Cinema 3D geometry, POV sightlines (AC-09), wall culling, and selection store", () => {
  it("computes metric room & seat positions and clears front backrest sightlines for all 194 Regular & 40 Premiere seats", () => {
    for (const showtimeId of [
      "st_pulse-cinema-surabaya-pusat_thu-reg-1",
      "st_pulse-cinema-surabaya-pusat_thu-prem-1",
    ]) {
      const snap = getShowcaseCinemaShowtimeSeats(showtimeId)!;
      expect(snap).not.toBeNull();

      const room = computeCinemaRoomDimensions(snap.studio.layout);
      const tiers = computeCinemaRowTiers(snap.studio.layout);
      const transforms = computeCinemaSeat3DTransforms(snap.studio.layout, snap.seats);

      expect(transforms).toHaveLength(snap.seats.length);
      expect(room.screenWidth).toBe(snap.studio.layout.screen.width);
      expect(room.screenBottomY).toBe(snap.studio.layout.screen.bottomY);

      // Step-free wheelchair row must sit at floorY = 0
      const stepFreeTiers = tiers.filter((t) => t.isStepFree);
      for (const sf of stepFreeTiers) {
        expect(sf.floorY).toBe(0);
      }

      // Every seat's POV camera must have exact 1.15m eye height, 60° FOV, and unobstructed sightline to screen center
      for (const t of transforms) {
        const pov = getSeatPovPose(t, room);
        expect(pov.fov).toBe(POV_VERTICAL_FOV);
        expect(pov.position[1]).toBeCloseTo(t.floorY + POV_EYE_HEIGHT_METERS, 2);
        expect(pov.target[0]).toBe(0);
        expect(pov.target[1]).toBeCloseTo(room.screenCenterY, 2);

        // Sightline ray from seat eye to screen center at the row directly in front (dz = -rowPitch)
        const frontRowZ = t.z - snap.studio.layout.rowPitch;
        if (frontRowZ > 0.5 && !t.seat.isStepFree && t.seat.indexFromScreen > 0) {
          const frac = (pov.position[2] - frontRowZ) / (pov.position[2] - pov.target[2]);
          const rayYAtFrontRow = pov.position[1] + frac * (pov.target[1] - pov.position[1]);
          const frontRowBackrestTopY = Math.max(0, t.floorY - snap.studio.layout.riser) + 0.95;
          expect(rayYAtFrontRow).toBeGreaterThan(frontRowBackrestTopY);
        }
      }

      // Overview & From-Screen presets stay strictly above floor & inside bounds
      const overview = getStudioOverviewPose(room);
      expect(overview.position[1]).toBeGreaterThan(2);
      const fromScreen = getFromScreenPose(room);
      expect(fromScreen.position[0]).toBe(0);
      expect(fromScreen.position[2]).toBeGreaterThan(0.5);
    }
  });

  it("hides occluding ceiling/walls in Studio 360° orbit and restores full enclosure in POV & Dari layar", () => {
    const snap = getShowcaseCinemaShowtimeSeats("st_pulse-cinema-surabaya-pusat_thu-reg-1")!;
    const room = computeCinemaRoomDimensions(snap.studio.layout);

    const orbitVis = computeVisibleRoomWalls([14, 12, room.backWallZ + 6], room, "overview");
    expect(orbitVis.showCeiling).toBe(false);
    expect(orbitVis.showRightWall).toBe(false);
    expect(orbitVis.showBackWall).toBe(false);
    expect(orbitVis.showLeftWall).toBe(true);

    const povVis = computeVisibleRoomWalls([0, 2.5, 10], room, "pov");
    expect(povVis).toEqual({
      showCeiling: true,
      showLeftWall: true,
      showRightWall: true,
      showBackWall: true,
    });
  });

  it("shares single selection state with sweetbox pair toggling & atomic partner eviction (AC-02, AC-03, AC-07)", () => {
    const snap = getShowcaseCinemaShowtimeSeats("st_pulse-cinema-surabaya-pusat_thu-reg-1")!;
    const store = useSeatSelection.getState();
    store.hydrate(snap.showtimeId, snap.eventId, snap.seats, 6);
    store.clearSelection();

    const sweet1 = snap.seats.find((s) => s.seatKey === "L1")!;
    const sweet2 = snap.seats.find((s) => s.seatKey === "L2")!;
    const reg1 = snap.seats.find((s) => s.seatKey === "C8")!;
    const soldSeat = snap.seats.find((s) => s.status === "sold")!;

    // Selecting one sweetbox selects both paired seats
    expect(useSeatSelection.getState().toggleSeat(sweet1.id).ok).toBe(true);
    expect(useSeatSelection.getState().selectedSeatIds).toEqual([sweet1.id, sweet2.id]);

    // Selecting a sold seat fails
    expect(useSeatSelection.getState().toggleSeat(soldSeat.id)).toEqual({
      ok: false,
      reason: "UNAVAILABLE",
    });

    // Adding a regular seat reaches 3 seats total
    expect(useSeatSelection.getState().toggleSeat(reg1.id).ok).toBe(true);
    expect(useSeatSelection.getState().selectedSeatIds).toHaveLength(3);

    // If partner sweet2 becomes locked via real-time update, BOTH sweet1 and sweet2 are evicted cleanly
    const evicted = useSeatSelection
      .getState()
      .applyStatusBatch([{ seatId: sweet2.id, status: "locked" }]);
    expect(evicted.sort()).toEqual([sweet1.id, sweet2.id].sort());
    expect(useSeatSelection.getState().selectedSeatIds).toEqual([reg1.id]);
  });
});
