import { describe, expect, it } from "vitest";
import {
  buildCategoryPriceMap,
  buildStudioLayoutFromConfig,
  calculateCinemaBookingTotal,
  computeViewingComfort,
  createPremiereStudioTemplate,
  createRegularStudioTemplate,
  DEFAULT_CINEMA_PRICING_RULES,
  detectStrandedSingleSeat,
  recommendBestCinemaSeats,
  requiresAgeConfirmation,
  resolveCinemaCategoryPrice,
  resolveCinemaSeatUnitPrice,
  resolveDayType,
  toggleCinemaSeatSelection,
  validateSweetboxPairSelection,
  type CinemaShowtimeSeatDto,
  type PairAwareSeat,
} from "../cinema";
import { createBookingSchema } from "../schemas";

describe("@pulse/shared cinema pricing, layouts, sweetbox & viewing angle", () => {
  it("classifies WIB weekday, Friday, weekend, and configurable holidays accurately", () => {
    const holidays = new Set(["2027-08-17"]); // Tuesday holiday

    // Monday 2027-08-16 19:00 WIB (12:00 UTC) -> mon_thu
    expect(resolveDayType("2027-08-16T12:00:00.000Z", holidays)).toBe("mon_thu");
    // Tuesday holiday 2027-08-17 19:00 WIB -> weekend_holiday
    expect(resolveDayType("2027-08-17T12:00:00.000Z", holidays)).toBe("weekend_holiday");
    // Friday 2027-08-20 19:00 WIB -> fri
    expect(resolveDayType("2027-08-20T12:00:00.000Z", holidays)).toBe("fri");
    // Saturday 2027-08-21 19:00 WIB -> weekend_holiday
    expect(resolveDayType("2027-08-21T12:00:00.000Z", holidays)).toBe("weekend_holiday");
    // Friday 2027-08-20 23:30 UTC == Saturday 2027-08-21 06:30 WIB -> weekend_holiday!
    expect(resolveDayType("2027-08-20T23:30:00.000Z", holidays)).toBe("weekend_holiday");
  });

  it("matches every PRD Section 4 Surabaya & Jakarta price and applies wheelchair = regular", () => {
    // Surabaya
    expect(buildCategoryPriceMap("surabaya", "mon_thu")).toEqual({
      regular: 30_000,
      sweetbox: 80_000,
      premiere: 100_000,
      wheelchair: 30_000,
    });
    expect(buildCategoryPriceMap("surabaya", "fri")).toEqual({
      regular: 35_000,
      sweetbox: 90_000,
      premiere: 125_000,
      wheelchair: 35_000,
    });
    expect(buildCategoryPriceMap("surabaya", "weekend_holiday")).toEqual({
      regular: 40_000,
      sweetbox: 110_000,
      premiere: 150_000,
      wheelchair: 40_000,
    });

    // Jakarta
    expect(buildCategoryPriceMap("jakarta", "mon_thu")).toEqual({
      regular: 45_000,
      sweetbox: 110_000,
      premiere: 125_000,
      wheelchair: 45_000,
    });
    expect(buildCategoryPriceMap("jakarta", "fri")).toEqual({
      regular: 55_000,
      sweetbox: 130_000,
      premiere: 175_000,
      wheelchair: 55_000,
    });
    expect(buildCategoryPriceMap("jakarta", "weekend_holiday")).toEqual({
      regular: 65_000,
      sweetbox: 160_000,
      premiere: 200_000,
      wheelchair: 65_000,
    });

    // Wheelchair falls back cleanly to regular even if rules omit explicit wheelchair entry
    const rulesWithoutWheelchair = DEFAULT_CINEMA_PRICING_RULES.filter(
      (r) => r.category !== "wheelchair",
    );
    expect(resolveCinemaCategoryPrice("jakarta", "wheelchair", "fri", rulesWithoutWheelchair)).toBe(
      55_000,
    );

    // Sweetbox unit price per paired seat sums cleanly to exact pair price
    const unitSweetbox = resolveCinemaSeatUnitPrice("surabaya", "sweetbox", "weekend_holiday");
    expect(unitSweetbox).toBe(55_000);
    expect(calculateCinemaBookingTotal([unitSweetbox, unitSweetbox])).toBe(110_000);
    expect(calculateCinemaBookingTotal([unitSweetbox, unitSweetbox], 2500)).toBe(112_500);
  });

  it("builds Regular (192 rows + 8 sweetbox pairs + 2 wheelchair) and Premiere (40 recliners) layouts from config", () => {
    const regLayout = buildStudioLayoutFromConfig(
      createRegularStudioTemplate("std_sby_reg", "cin_sby_pusat"),
    );

    expect(regLayout.screen).toEqual({ width: 12, aspect: 2.39, bottomY: 1.5 });
    expect(regLayout.firstRowDistance).toBe(5);
    expect(regLayout.rowPitch).toBe(1.1);
    expect(regLayout.riser).toBe(0.25);

    const allRegSeats = regLayout.rows.flatMap((r) => r.seats);
    const regularOnly = allRegSeats.filter((s) => s.category === "regular");
    const sweetboxOnly = allRegSeats.filter((s) => s.category === "sweetbox");
    const wheelchairOnly = allRegSeats.filter((s) => s.category === "wheelchair");

    expect(regularOnly).toHaveLength(176); // 11 rows (A–K) × 16
    expect(sweetboxOnly).toHaveLength(16); // back row L = 8 pairs × 2
    expect(new Set(sweetboxOnly.map((s) => s.pairId)).size).toBe(8);
    expect(wheelchairOnly).toHaveLength(2); // W1 & W2 in step-free front row
    expect(regLayout.rows[0]?.isStepFree).toBe(true);
    expect(allRegSeats).toHaveLength(194);

    // Center aisle gap between seat 8 (left) and seat 9 (right) >= 1.2m
    const rowA = regLayout.rows.find((r) => r.label === "A")!;
    const leftEdge = rowA.seats.find((s) => s.number === 8)!;
    const rightEdge = rowA.seats.find((s) => s.number === 9)!;
    const clearGap = rightEdge.x - leftEdge.x - (regLayout.seatWidth ?? 0.58);
    expect(clearGap).toBeCloseTo(1.2, 2);

    // Premiere studio: 5 rows × 8 recliners = 40 seats
    const premLayout = buildStudioLayoutFromConfig(
      createPremiereStudioTemplate("std_jkt_prem", "cin_jkt_selatan"),
    );
    expect(premLayout.screen).toEqual({ width: 9, aspect: 2.39, bottomY: 1.2 });
    expect(premLayout.rowPitch).toBe(1.8);
    expect(premLayout.riser).toBe(0.3);
    const allPremSeats = premLayout.rows.flatMap((r) => r.seats);
    expect(allPremSeats).toHaveLength(40);
    expect(allPremSeats.every((s) => s.category === "premiere")).toBe(true);
  });

  it("enforces sweetbox paired toggle, 6-seat cap (AC-03 & AC-07), and LSF age confirmation (AC-08)", () => {
    const seats: PairAwareSeat[] = [
      { id: "r1", category: "regular", status: "available" },
      { id: "r2", category: "regular", status: "available" },
      { id: "r3", category: "regular", status: "available" },
      { id: "r4", category: "regular", status: "available" },
      { id: "r5", category: "regular", status: "available" },
      { id: "sb1", category: "sweetbox", status: "available", pairId: "L1-L2" },
      { id: "sb2", category: "sweetbox", status: "available", pairId: "L1-L2" },
      { id: "sb3", category: "sweetbox", status: "available", pairId: "L3-L4" },
      { id: "sb4", category: "sweetbox", status: "locked", pairId: "L3-L4" },
    ];

    // Clicking one sweetbox seat selects both seats in the pair
    const pickPair = toggleCinemaSeatSelection([], "sb1", seats, 6);
    expect(pickPair.ok).toBe(true);
    expect(pickPair.nextSelectedIds).toEqual(["sb1", "sb2"]);

    // Clicking partner deselects both seats in the pair
    const unpickPair = toggleCinemaSeatSelection(["sb1", "sb2"], "sb2", seats, 6);
    expect(unpickPair.ok).toBe(true);
    expect(unpickPair.nextSelectedIds).toEqual([]);

    // Cannot select a pair if partner is locked
    const blockedPair = toggleCinemaSeatSelection([], "sb3", seats, 6);
    expect(blockedPair.ok).toBe(false);
    expect(blockedPair.reason).toBe("UNAVAILABLE");

    // Cannot add sweetbox pair (2 seats) when 5 seats already selected (5 + 2 > 6)
    const overCap = toggleCinemaSeatSelection(["r1", "r2", "r3", "r4", "r5"], "sb1", seats, 6);
    expect(overCap.ok).toBe(false);
    expect(overCap.reason).toBe("LIMIT");

    // Server-side validation catches incomplete sweetbox pair
    const badPair = validateSweetboxPairSelection(["sb1"], seats, 6);
    expect(badPair.valid).toBe(false);
    expect(badPair.reason).toBe("INCOMPLETE_PAIR");
    expect(badPair.missingSeatIds).toEqual(["sb2"]);

    const goodPair = validateSweetboxPairSelection(["sb1", "sb2"], seats, 6);
    expect(goodPair.valid).toBe(true);

    // LSF age ratings
    expect(requiresAgeConfirmation("SU")).toBe(false);
    expect(requiresAgeConfirmation("13+")).toBe(false);
    expect(requiresAgeConfirmation("17+")).toBe(true);
    expect(requiresAgeConfirmation("21+")).toBe(true);
  });

  it("computes viewing angle & comfort labels per PRD Section 7 formula", () => {
    // Screen 12m:
    // Front row ~5m -> 2 * atan(6/5) = 100.4° -> Dekat layar (>65°)
    const front = computeViewingComfort(12, 5);
    expect(front.viewingAngleDeg).toBeGreaterThan(65);
    expect(front.label).toBe("Dekat layar");

    // Mid row ~11.6m -> 2 * atan(6/11.6) = 54.7° -> Nyaman (40°–65°)
    const mid = computeViewingComfort(12, 11.6);
    expect(mid.viewingAngleDeg).toBeGreaterThanOrEqual(40);
    expect(mid.viewingAngleDeg).toBeLessThanOrEqual(65);
    expect(mid.label).toBe("Nyaman");

    // Far back ~19m -> 2 * atan(6/19) = 35.1° -> Jauh (<40°)
    const back = computeViewingComfort(12, 19);
    expect(back.viewingAngleDeg).toBeLessThan(40);
    expect(back.label).toBe("Jauh");
  });

  it("recommends contiguous seats in the Nyaman center zone without crossing the aisle (FR-13) and detects stranded single seats (FR-14)", () => {
    const layout = buildStudioLayoutFromConfig(
      createRegularStudioTemplate("std_sby_reg", "cin_sby_pusat"),
    );

    const seats: CinemaShowtimeSeatDto[] = layout.rows.flatMap((row) =>
      row.seats.map((ls) => ({
        id: `seat_${ls.id}`,
        seatKey: ls.id,
        sectionId: `sec_${ls.category}`,
        row: row.label,
        number: ls.number,
        indexFromScreen: row.indexFromScreen,
        isStepFree: Boolean(row.isStepFree),
        x: ls.x,
        category: ls.category,
        pairId: ls.pairId,
        status: "available",
        unitPrice: 30_000,
        displayPrice: ls.category === "sweetbox" ? 80_000 : 30_000,
      })),
    );

    // Recommend 3 adjacent seats: must land in Nyaman zone, contiguous, same side of aisle
    const rec3 = recommendBestCinemaSeats(layout, seats, 3);
    expect(rec3).not.toBeNull();
    expect(rec3!.seatIds).toHaveLength(3);
    expect(rec3!.comfortLabel).toBe("Nyaman");
    const recSeats = rec3!.seatIds.map((id) => seats.find((s) => s.id === id)!);
    const sameSide = recSeats.every((s) => Math.sign(s.x) === Math.sign(recSeats[0]!.x));
    expect(sameSide).toBe(true);

    // Sweetbox recommendation requires even count (complete pair)
    expect(recommendBestCinemaSeats(layout, seats, 3, "sweetbox")).toBeNull();
    const recSb = recommendBestCinemaSeats(layout, seats, 2, "sweetbox");
    expect(recSb).not.toBeNull();
    expect(recSb!.seatIds).toHaveLength(2);
    const sbPairIds = new Set(recSb!.seatIds.map((id) => seats.find((s) => s.id === id)!.pairId));
    expect(sbPairIds.size).toBe(1);

    // FR-14: Selecting F2 leaves F1 stranded against wall edge -> detected!
    expect(detectStrandedSingleSeat(layout, seats, ["seat_F2"])).toEqual(["F1"]);
    // Selecting F1 + F2 cleanly from wall edge -> zero stranded seats!
    expect(detectStrandedSingleSeat(layout, seats, ["seat_F1", "seat_F2"])).toEqual([]);
    // Sweetbox row never triggers stranded-seat warning
    expect(detectStrandedSingleSeat(layout, seats, ["seat_L3", "seat_L4"])).toEqual([]);
  });

  it("strictly rejects client-tampered price fields in createBookingSchema (AC-12)", () => {
    const tamperedTotal = createBookingSchema.safeParse({
      eventId: "evt_cin_1",
      seatIds: ["seat_1"],
      total: 1,
    });
    expect(tamperedTotal.success).toBe(false);

    const tamperedPrice = createBookingSchema.safeParse({
      eventId: "evt_cin_1",
      seatIds: ["seat_1"],
      price: 500,
    });
    expect(tamperedPrice.success).toBe(false);

    const clean = createBookingSchema.safeParse({
      eventId: "evt_cin_1",
      seatIds: ["seat_1"],
      ageConfirmed: true,
      expectedTotal: 30_000,
    });
    expect(clean.success).toBe(true);
  });
});
