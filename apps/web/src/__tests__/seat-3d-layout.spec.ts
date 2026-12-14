import { describe, expect, it } from "vitest";
import { SEAT_STATUS, type SeatMapItem, type SectionSummary } from "@pulse/shared";
import {
  computeSeat3DPositions,
  computeSeatPovPose,
  computeSectionTiers,
  estimateStageDistanceMeters,
  resolveInitialCameraMode,
  STAGE_Z,
} from "../components/seatmap/seat-3d-layout";

function buildFixtureSeats(): { seats: SeatMapItem[]; sections: SectionSummary[] } {
  const sections: SectionSummary[] = [
    {
      id: "sec-vip",
      eventId: "evt-1",
      name: "VIP MONOLITH",
      price: 2500000,
      color: "#C6FF3D",
      totalSeats: 2,
      availableSeats: 2,
      heldSeats: 0,
      soldSeats: 0,
    },
    {
      id: "sec-pit",
      eventId: "evt-1",
      name: "FESTIVAL PIT A",
      price: 1450000,
      color: "#7C3AED",
      totalSeats: 2,
      availableSeats: 2,
      heldSeats: 0,
      soldSeats: 0,
    },
    {
      id: "sec-tribun",
      eventId: "evt-1",
      name: "TRIBUN NEON",
      price: 750000,
      color: "#38BDF8",
      totalSeats: 2,
      availableSeats: 2,
      heldSeats: 0,
      soldSeats: 0,
    },
  ];

  const seats: SeatMapItem[] = [
    {
      id: "vip-1",
      sectionId: "sec-vip",
      sectionName: "VIP MONOLITH",
      sectionColor: "#C6FF3D",
      price: 2500000,
      row: "A",
      number: 15,
      x: 600,
      y: 175,
      status: SEAT_STATUS.AVAILABLE,
    },
    {
      id: "vip-2",
      sectionId: "sec-vip",
      sectionName: "VIP MONOLITH",
      sectionColor: "#C6FF3D",
      price: 2500000,
      row: "H",
      number: 15,
      x: 600,
      y: 305,
      status: SEAT_STATUS.AVAILABLE,
    },
    {
      id: "pit-1",
      sectionId: "sec-pit",
      sectionName: "FESTIVAL PIT A",
      sectionColor: "#7C3AED",
      price: 1450000,
      row: "A",
      number: 10,
      x: 320,
      y: 355,
      status: SEAT_STATUS.AVAILABLE,
    },
    {
      id: "pit-2",
      sectionId: "sec-pit",
      sectionName: "FESTIVAL PIT A",
      sectionColor: "#7C3AED",
      price: 1450000,
      row: "O",
      number: 10,
      x: 320,
      y: 625,
      status: SEAT_STATUS.AVAILABLE,
    },
    {
      id: "tribun-1",
      sectionId: "sec-tribun",
      sectionName: "TRIBUN NEON",
      sectionColor: "#38BDF8",
      price: 750000,
      row: "A",
      number: 25,
      x: 600,
      y: 675,
      status: SEAT_STATUS.AVAILABLE,
    },
    {
      id: "tribun-2",
      sectionId: "sec-tribun",
      sectionName: "TRIBUN NEON",
      sectionColor: "#38BDF8",
      price: 750000,
      row: "L",
      number: 25,
      x: 600,
      y: 905,
      status: SEAT_STATUS.AVAILABLE,
    },
  ];

  return { seats, sections };
}

describe("seat-3d-layout", () => {
  it("computes monotonically rising stadium elevations from VIP to Pit to Tribun", () => {
    const { seats, sections } = buildFixtureSeats();
    const transforms = computeSeat3DPositions(seats);
    const tiers = computeSectionTiers(transforms, sections);

    const vipFront = transforms.find((t) => t.seat.id === "vip-1")!;
    const vipBack = transforms.find((t) => t.seat.id === "vip-2")!;
    const pitFront = transforms.find((t) => t.seat.id === "pit-1")!;
    const tribunFront = transforms.find((t) => t.seat.id === "tribun-1")!;
    const tribunBack = transforms.find((t) => t.seat.id === "tribun-2")!;

    expect(vipBack.y).toBeGreaterThan(vipFront.y);
    expect(pitFront.y).toBeGreaterThan(vipBack.y);
    expect(tribunFront.y).toBeGreaterThan(pitFront.y);
    expect(tribunBack.y).toBeGreaterThan(tribunFront.y);
    expect(tiers).toHaveLength(3);
  });

  it("places first-person POV camera at eye level facing forward toward MAIN MONOLITH STAGE", () => {
    const { seats } = buildFixtureSeats();
    const transforms = computeSeat3DPositions(seats);
    const vipSeat = transforms.find((t) => t.seat.id === "vip-1")!;
    const tribunSeat = transforms.find((t) => t.seat.id === "tribun-2")!;

    const pov = computeSeatPovPose(vipSeat);
    // Eye height sits above seat cushion and target lies forward toward STAGE_Z
    expect(pov.position[1]).toBeGreaterThan(vipSeat.y + 1);
    expect(pov.target[2]).toBeLessThan(pov.position[2]);
    expect(STAGE_Z).toBeLessThan(pov.position[2]);

    // Tribun is farther from stage than VIP
    expect(estimateStageDistanceMeters(tribunSeat)).toBeGreaterThan(
      estimateStageDistanceMeters(vipSeat),
    );
  });

  it("prioritizes POV mode on mount when user opens 3D directly from a selected seat", () => {
    expect(resolveInitialCameraMode(1, "vip-1", "sec-vip")).toBe("pov");
    expect(resolveInitialCameraMode(0, null, "sec-vip")).toBe("section");
    expect(resolveInitialCameraMode(0, null, null)).toBe("overview");
  });
});
