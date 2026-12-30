import { describe, expect, it } from "vitest";
import {
  resolveQualityConfig,
  stepQualityDown,
  stepQualityUp,
} from "../components/cinema/cinema-quality";
import {
  buildCinemaSeatGeometry,
  buildViewerSilhouetteGeometry,
} from "../components/cinema/cinema-seat-models";
import { countGeometryTriangles } from "../components/cinema/geometry-merge";

describe("Cinema 3D Phase 3 visual LOD triangle budgets & quality tiers (PRD Sections 7 & 10)", () => {
  it("keeps sculpted seating models strictly inside PRD triangle budgets (1,000–1,500 high / 300–500 low)", () => {
    const seatedCategories = ["regular", "sweetbox", "premiere"] as const;

    for (const cat of seatedCategories) {
      const highGeom = buildCinemaSeatGeometry(cat, "high");
      const lowGeom = buildCinemaSeatGeometry(cat, "low");
      const highTris = countGeometryTriangles(highGeom);
      const lowTris = countGeometryTriangles(lowGeom);
      highGeom.dispose();
      lowGeom.dispose();

      expect(highTris, `${cat} high LOD triangles`).toBeGreaterThanOrEqual(1000);
      expect(highTris, `${cat} high LOD triangles`).toBeLessThanOrEqual(1500);

      expect(lowTris, `${cat} low LOD triangles`).toBeGreaterThanOrEqual(300);
      expect(lowTris, `${cat} low LOD triangles`).toBeLessThanOrEqual(500);
    }

    // Wheelchair bay + rear safety rail stays lean & well under seat ceilings
    const wcHigh = buildCinemaSeatGeometry("wheelchair", "high");
    const wcLow = buildCinemaSeatGeometry("wheelchair", "low");
    expect(countGeometryTriangles(wcHigh)).toBeLessThanOrEqual(1500);
    expect(countGeometryTriangles(wcLow)).toBeLessThanOrEqual(500);
    wcHigh.dispose();
    wcLow.dispose();

    // Viewer silhouettes remain lightweight so 194 seats + silhouettes never approach 600k / 250k caps
    const silHigh = buildViewerSilhouetteGeometry("high");
    const silLow = buildViewerSilhouetteGeometry("low");
    expect(countGeometryTriangles(silHigh)).toBeLessThanOrEqual(500);
    expect(countGeometryTriangles(silLow)).toBeLessThanOrEqual(200);
    silHigh.dispose();
    silLow.dispose();
  });

  it("enforces PRD 3-tier quality rules (High MSAA4 / Medium MSAA0 / Low disables post-processing & video)", () => {
    const high = resolveQualityConfig("high", 3);
    expect(high.seatDetail).toBe("high");
    expect(high.maxDpr).toBe(2);
    expect(high.multisampling).toBe(4);
    expect(high.enablePostProcessing).toBe(true);
    expect(high.enableVideo).toBe(true);
    expect(high.enableContactShadows).toBe(true);

    const medium = resolveQualityConfig("medium", 3);
    expect(medium.seatDetail).toBe("high");
    expect(medium.maxDpr).toBe(1.5);
    expect(medium.multisampling).toBe(0);
    expect(medium.enablePostProcessing).toBe(true);
    expect(medium.enableVideo).toBe(true);

    const low = resolveQualityConfig("low", 3);
    expect(low.seatDetail).toBe("low");
    expect(low.maxDpr).toBe(1.5);
    expect(low.multisampling).toBe(0);
    expect(low.enablePostProcessing).toBe(false);
    expect(low.enableVideo).toBe(false);
    expect(low.enableContactShadows).toBe(false);

    expect(stepQualityDown("high")).toBe("medium");
    expect(stepQualityDown("medium")).toBe("low");
    expect(stepQualityDown("low")).toBe("low");

    expect(stepQualityUp("low", "high")).toBe("medium");
    expect(stepQualityUp("medium", "high")).toBe("high");
    expect(stepQualityUp("low", "low")).toBe("low");
  });
});
