import type { SeatDetailLevel } from "./cinema-seat-models";

export type QualityTier = "high" | "medium" | "low";

export interface CinemaQualityConfig {
  tier: QualityTier;
  label: string;
  seatDetail: SeatDetailLevel;
  maxDpr: number;
  multisampling: number;
  enablePostProcessing: boolean;
  enableVideo: boolean;
  enableContactShadows: boolean;
}

const TIER_ORDER: readonly QualityTier[] = ["low", "medium", "high"];

/**
 * Resolves rendering budgets for the 3 PRD Section 10 quality tiers:
 * - High (laptop): DPR <= 2, multisampling 4, sculpted high-LOD seats (1,000–1,500 tris), bloom/vignette/ACES, screen video.
 * - Medium: DPR <= 1.5, multisampling 0, sculpted high-LOD seats, bloom/vignette/ACES, screen video.
 * - Low (mid-range mobile / fallback): DPR <= 1.5, low-LOD seats (300–500 tris), post-processing OFF, video OFF (poster only).
 */
export function resolveQualityConfig(tier: QualityTier, deviceMaxDpr = 2): CinemaQualityConfig {
  if (tier === "high") {
    return {
      tier: "high",
      label: "TINGGI",
      seatDetail: "high",
      maxDpr: Math.min(Math.max(1, deviceMaxDpr), 2),
      multisampling: 4,
      enablePostProcessing: true,
      enableVideo: true,
      enableContactShadows: true,
    };
  }

  if (tier === "medium") {
    return {
      tier: "medium",
      label: "SEDANG",
      seatDetail: "high",
      maxDpr: Math.min(Math.max(1, deviceMaxDpr), 1.5),
      multisampling: 0,
      enablePostProcessing: true,
      enableVideo: true,
      enableContactShadows: true,
    };
  }

  return {
    tier: "low",
    label: "RENDAH",
    seatDetail: "low",
    maxDpr: Math.min(Math.max(1, deviceMaxDpr), 1.5),
    multisampling: 0,
    enablePostProcessing: false,
    enableVideo: false,
    enableContactShadows: false,
  };
}

export function stepQualityDown(current: QualityTier): QualityTier {
  const idx = TIER_ORDER.indexOf(current);
  return TIER_ORDER[Math.max(0, idx - 1)] ?? "low";
}

export function stepQualityUp(current: QualityTier, ceiling: QualityTier): QualityTier {
  const idx = TIER_ORDER.indexOf(current);
  const maxIdx = TIER_ORDER.indexOf(ceiling);
  return TIER_ORDER[Math.min(maxIdx, idx + 1)] ?? ceiling;
}
