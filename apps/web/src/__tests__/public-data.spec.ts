import { describe, expect, it } from "vitest";
import {
  getShowcaseEventBySlug,
  getShowcaseEventList,
  getShowcaseSeatsSnapshot,
} from "../lib/showcase-fallback";

describe("Showcase offline fallback catalog", () => {
  it("provides both seeded festival events with full landing metadata", () => {
    const events = getShowcaseEventList();
    expect(events).toHaveLength(2);

    const main = getShowcaseEventBySlug("pulse-festival-2027");
    expect(main).not.toBeNull();
    expect(main?.sections).toHaveLength(4);
    expect(main?.artists).toHaveLength(6);
    expect(main?.schedules).toHaveLength(9);
    expect(main?.faqs).toHaveLength(6);
    expect(getShowcaseEventBySlug("unknown-slug")).toBeNull();
  });

  it("generates exact 2,040 seats for pulse-festival-2027 and 320 seats for afterhours", () => {
    const mainSnap = getShowcaseSeatsSnapshot("pulse-festival-2027");
    expect(mainSnap).not.toBeNull();
    expect(mainSnap?.seats).toHaveLength(2040);
    expect(mainSnap?.sections.map((s) => s.totalSeats)).toEqual([240, 600, 600, 600]);

    const afterSnap = getShowcaseSeatsSnapshot("pulse-afterhours-2027");
    expect(afterSnap).not.toBeNull();
    expect(afterSnap?.seats).toHaveLength(320);
  });
});
