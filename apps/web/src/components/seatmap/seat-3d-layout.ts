import type { SeatMapItem, SectionSummary } from "@pulse/shared";

export interface Seat3DTransform {
  seat: SeatMapItem;
  index: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export interface SectionTierBox {
  sectionId: string;
  name: string;
  color: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  baseY: number;
  topY: number;
  centerX: number;
  centerY: number;
  centerZ: number;
}

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export const STAGE_CENTER: [number, number, number] = [0, 5.2, -23.5];
export const STAGE_Z = -23.5;

const WORLD_SCALE_X = 0.044;
const WORLD_SCALE_Z = 0.048;

function resolveSectionElevation(
  sectionName: string,
  rowNorm: number,
  globalYNorm: number,
): number {
  const upper = sectionName.toUpperCase();
  if (upper.includes("VIP")) {
    return 0.35 + rowNorm * 0.75;
  }
  if (upper.includes("PIT")) {
    return 1.35 + rowNorm * 3.1;
  }
  if (upper.includes("TRIBUN") || upper.includes("BALCONY") || upper.includes("BOOTH")) {
    return 5.1 + rowNorm * 6.4;
  }
  // Smooth generic tiered stadium rake for any custom admin-created section
  return 0.4 + globalYNorm * 7.5;
}

export function computeSeat3DPositions(seats: SeatMapItem[]): Seat3DTransform[] {
  if (seats.length === 0) return [];

  const sectionYBounds = new Map<string, { min: number; max: number }>();
  let globalMinY = Infinity;
  let globalMaxY = -Infinity;

  for (let i = 0; i < seats.length; i++) {
    const s = seats[i]!;
    if (s.y < globalMinY) globalMinY = s.y;
    if (s.y > globalMaxY) globalMaxY = s.y;
    const b = sectionYBounds.get(s.sectionId);
    if (!b) {
      sectionYBounds.set(s.sectionId, { min: s.y, max: s.y });
    } else {
      if (s.y < b.min) b.min = s.y;
      if (s.y > b.max) b.max = s.y;
    }
  }

  const globalSpan = Math.max(1, globalMaxY - globalMinY);
  const result: Seat3DTransform[] = new Array(seats.length);

  for (let i = 0; i < seats.length; i++) {
    const seat = seats[i]!;
    const bounds = sectionYBounds.get(seat.sectionId)!;
    const secSpan = Math.max(1, bounds.max - bounds.min);
    const rowNorm = (seat.y - bounds.min) / secSpan;
    const globalNorm = (seat.y - globalMinY) / globalSpan;

    const x = (seat.x - 600) * WORLD_SCALE_X;
    const z = (seat.y - 490) * WORLD_SCALE_Z;
    const y = resolveSectionElevation(seat.sectionName, rowNorm, globalNorm);

    // Angle every seat slightly toward the center of MAIN MONOLITH STAGE
    const rotY = Math.atan2(STAGE_CENTER[0] - x, STAGE_CENTER[2] - z);

    result[i] = {
      seat,
      index: i,
      x,
      y,
      z,
      rotY,
    };
  }

  return result;
}

export function computeSectionTiers(
  transforms: Seat3DTransform[],
  sections: SectionSummary[],
): SectionTierBox[] {
  const bySection = new Map<
    string,
    { minX: number; maxX: number; minZ: number; maxZ: number; minY: number; maxY: number }
  >();

  for (let i = 0; i < transforms.length; i++) {
    const t = transforms[i]!;
    const sid = t.seat.sectionId;
    const box = bySection.get(sid);
    if (!box) {
      bySection.set(sid, {
        minX: t.x,
        maxX: t.x,
        minZ: t.z,
        maxZ: t.z,
        minY: t.y,
        maxY: t.y,
      });
    } else {
      if (t.x < box.minX) box.minX = t.x;
      if (t.x > box.maxX) box.maxX = t.x;
      if (t.z < box.minZ) box.minZ = t.z;
      if (t.z > box.maxZ) box.maxZ = t.z;
      if (t.y < box.minY) box.minY = t.y;
      if (t.y > box.maxY) box.maxY = t.y;
    }
  }

  const out: SectionTierBox[] = [];
  for (let i = 0; i < sections.length; i++) {
    const sec = sections[i]!;
    const b = bySection.get(sec.id);
    if (!b) continue;
    out.push({
      sectionId: sec.id,
      name: sec.name,
      color: sec.color,
      minX: b.minX - 0.9,
      maxX: b.maxX + 0.9,
      minZ: b.minZ - 0.8,
      maxZ: b.maxZ + 0.8,
      baseY: b.minY,
      topY: b.maxY,
      centerX: (b.minX + b.maxX) / 2,
      centerY: (b.minY + b.maxY) / 2,
      centerZ: (b.minZ + b.maxZ) / 2,
    });
  }
  return out;
}

export type CameraMode = "overview" | "stage" | "pov" | "section";

export function resolveInitialCameraMode(
  povRequestNonce: number,
  povSeatId: string | null,
  activeSectionId: string | null,
): CameraMode {
  if (povRequestNonce > 0 && povSeatId) return "pov";
  if (activeSectionId) return "section";
  return "overview";
}

export function getOverviewCameraPose(): CameraPose {
  return {
    position: [26, 24, 32],
    target: [0, 3.2, -3.5],
  };
}

export function getStageCameraPose(): CameraPose {
  return {
    position: [0, 7.2, -19.5],
    target: [0, 4.2, 10],
  };
}

export function getSectionCameraPose(tier: SectionTierBox): CameraPose {
  const spanX = tier.maxX - tier.minX;
  const dist = Math.max(15, spanX * 0.65);
  return {
    position: [
      tier.centerX * 1.15,
      tier.topY + Math.max(7.5, dist * 0.42),
      tier.maxZ + dist * 0.62,
    ],
    target: [tier.centerX, tier.centerY + 0.6, Math.min(tier.centerZ - 4, -2)],
  };
}

// First-person "View From My Seat" POV sitting at human eye height facing MAIN MONOLITH STAGE.
// Places OrbitControls target 2.5 units ahead along the stage sightline so the viewer stays anchored
// in their seat and can naturally look around without drifting out of the row.
export function computeSeatPovPose(seatTransform: Seat3DTransform): CameraPose {
  const eyeX = seatTransform.x;
  const eyeY = seatTransform.y + 1.28;
  const eyeZ = seatTransform.z + 0.08;

  const dx = STAGE_CENTER[0] - eyeX;
  const dy = STAGE_CENTER[1] + 0.6 - eyeY;
  const dz = STAGE_CENTER[2] - eyeZ;
  const len = Math.max(0.001, Math.hypot(dx, dy, dz));
  const lookDist = 2.5;

  return {
    position: [eyeX, eyeY, eyeZ],
    target: [
      eyeX + (dx / len) * lookDist,
      eyeY + (dy / len) * lookDist,
      eyeZ + (dz / len) * lookDist,
    ],
  };
}

export interface ArenaThemePalette {
  bg: string;
  elevated: string;
  surface: string;
  border: string;
  fg: string;
  lime: string;
  violet: string;
  pink: string;
  seatAvailable: string;
  seatHeld: string;
  seatSold: string;
}

export function readArenaThemePalette(): ArenaThemePalette {
  if (typeof window === "undefined") {
    return {
      bg: "#0a0a0f",
      elevated: "#14141c",
      surface: "#1c1c27",
      border: "#2a2a3a",
      fg: "#f5f5f7",
      lime: "#c6ff3d",
      violet: "#7c3aed",
      pink: "#ff2e93",
      seatAvailable: "#3b3b52",
      seatHeld: "#fbbf24",
      seatSold: "#15151d",
    };
  }
  const styles = getComputedStyle(document.documentElement);
  const read = (token: string, fallback: string) =>
    styles.getPropertyValue(token).trim() || fallback;
  return {
    bg: read("--bg", "#0a0a0f"),
    elevated: read("--bg-elevated", "#14141c"),
    surface: read("--surface", "#1c1c27"),
    border: read("--border", "#2a2a3a"),
    fg: read("--fg", "#f5f5f7"),
    lime: read("--accent-lime", "#c6ff3d"),
    violet: read("--accent-violet", "#7c3aed"),
    pink: read("--accent-pink", "#ff2e93"),
    seatAvailable: read("--seat-available", "#3b3b52"),
    seatHeld: read("--seat-held", "#fbbf24"),
    seatSold: read("--seat-sold", "#15151d"),
  };
}

export function estimateStageDistanceMeters(seatTransform: Seat3DTransform): number {
  const dx = seatTransform.x - STAGE_CENTER[0];
  const dz = seatTransform.z - (STAGE_Z + 3.5);
  return Math.max(6, Math.round(Math.hypot(dx, dz) * 1.45));
}
