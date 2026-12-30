import { describe, expect, it } from "vitest";
import {
  getShowcaseCinemaCatalog,
  getShowcaseCinemaShowtimeSeats,
} from "../lib/cinema-showcase-fallback";

describe("PULSE Cinema offline showcase fallback catalog", () => {
  it("provides Surabaya and Jakarta cinema catalogs with exact PRD tariffs", () => {
    const sby = getShowcaseCinemaCatalog("surabaya");
    expect(sby.selectedCity).toBe("surabaya");
    expect(sby.cinemas).toHaveLength(2);
    expect(sby.movies).toHaveLength(4);
    expect(sby.showtimes.length).toBeGreaterThanOrEqual(8);

    const sbyReg = sby.pricingRules.find(
      (r) => r.city === "surabaya" && r.category === "regular" && r.dayType === "mon_thu",
    );
    expect(sbyReg?.price).toBe(30_000);

    const jkt = getShowcaseCinemaCatalog("jakarta");
    expect(jkt.selectedCity).toBe("jakarta");
    expect(jkt.cinemas).toHaveLength(2);
    const jktReg = jkt.pricingRules.find(
      (r) => r.city === "jakarta" && r.category === "regular" && r.dayType === "mon_thu",
    );
    expect(jktReg?.price).toBe(45_000);
  });

  it("generates full 194-seat Regular and 40-seat Premiere studio snapshots", () => {
    const regSnap = getShowcaseCinemaShowtimeSeats("st_pulse-cinema-surabaya-pusat_thu-reg-1");
    expect(regSnap).not.toBeNull();
    expect(regSnap?.seats).toHaveLength(194);
    expect(regSnap?.categoryPrices.regular).toBe(30_000);
    expect(regSnap?.categoryPrices.sweetbox).toBe(80_000);

    const premSnap = getShowcaseCinemaShowtimeSeats("st_pulse-cinema-surabaya-pusat_thu-prem-1");
    expect(premSnap).not.toBeNull();
    expect(premSnap?.seats).toHaveLength(40);
    expect(premSnap?.categoryPrices.premiere).toBe(100_000);
    expect(premSnap?.movie.ageRating).toBe("21+");

    expect(getShowcaseCinemaShowtimeSeats("st_unknown")).toBeNull();
  });
});
