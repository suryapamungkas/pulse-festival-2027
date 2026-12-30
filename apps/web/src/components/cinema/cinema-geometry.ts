import {
  computeViewingComfort,
  type CinemaShowtimeSeatDto,
  type SeatViewingComfort,
  type StudioLayout,
} from "@pulse/shared";

export type CinemaCameraPreset = "overview" | "screen" | "pov";

export interface CinemaCameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface CinemaSeat3DTransform {
  seat: CinemaShowtimeSeatDto;
  /** World X in meters (0 = studio center) */
  x: number;
  /** Row floor elevation Y in meters (0 = flat front floor) */
  floorY: number;
  /** World Z in meters (screen sits at z = 0; positive Z moves toward back of studio) */
  z: number;
  /** Horizontal distance from seat to screen center in meters */
  distanceToScreen: number;
  comfort: SeatViewingComfort;
}

export interface CinemaRowTierSpec {
  label: string;
  indexFromScreen: number;
  isStepFree: boolean;
  floorY: number;
  z: number;
  depth: number;
}

export interface CinemaRoomDimensions {
  width: number;
  depth: number;
  height: number;
  screenWidth: number;
  screenHeight: number;
  screenBottomY: number;
  screenCenterY: number;
  aisleWidth: number;
  backWallZ: number;
  maxFloorY: number;
  centerZ: number;
}

export const POV_EYE_HEIGHT_METERS = 1.15;
export const POV_VERTICAL_FOV = 60;
export const OVERVIEW_VERTICAL_FOV = 46;
export const CAMERA_TRANSITION_MS = 700;

/**
 * Computes physical room envelope (1 unit = 1 meter) strictly from StudioLayout config (PRD Section 7).
 */
export function computeCinemaRoomDimensions(layout: StudioLayout): CinemaRoomDimensions {
  const screenWidth = layout.screen.width;
  const screenHeight = Number((screenWidth / layout.screen.aspect).toFixed(3));
  const screenBottomY = layout.screen.bottomY;
  const screenCenterY = Number((screenBottomY + screenHeight / 2).toFixed(3));
  const aisleWidth = layout.aisleWidth ?? 1.2;

  let maxAbsX = screenWidth / 2;
  let maxRowIndex = 0;
  let maxSteppedIndex = 0;

  for (const row of layout.rows) {
    if (row.indexFromScreen > maxRowIndex) maxRowIndex = row.indexFromScreen;
    if (!row.isStepFree && row.indexFromScreen > maxSteppedIndex) {
      maxSteppedIndex = row.indexFromScreen;
    }
    for (const s of row.seats) {
      const edge = Math.abs(s.x) + (layout.seatWidth ?? 0.6) / 2;
      if (edge > maxAbsX) maxAbsX = edge;
    }
  }

  const width = Number(Math.max(screenWidth + 3.2, maxAbsX * 2 + 2.4).toFixed(2));
  const lastRowZ = layout.firstRowDistance + maxRowIndex * layout.rowPitch;
  const backWallZ = Number((lastRowZ + layout.rowPitch * 1.35 + 1.2).toFixed(2));
  const maxFloorY = Number((maxSteppedIndex * layout.riser).toFixed(2));
  const height = Number(Math.max(screenBottomY + screenHeight + 1.8, maxFloorY + 3.8).toFixed(2));
  const centerZ = Number((backWallZ * 0.5).toFixed(2));

  return {
    width,
    depth: backWallZ,
    height,
    screenWidth,
    screenHeight,
    screenBottomY,
    screenCenterY,
    aisleWidth,
    backWallZ,
    maxFloorY,
    centerZ,
  };
}

/**
 * Generates stepped floor riser specifications directly from StudioLayout rows.
 */
export function computeCinemaRowTiers(layout: StudioLayout): CinemaRowTierSpec[] {
  return layout.rows.map((row) => {
    const isStepFree = Boolean(row.isStepFree);
    const floorY = isStepFree ? 0 : Number((row.indexFromScreen * layout.riser).toFixed(3));
    const z = Number((layout.firstRowDistance + row.indexFromScreen * layout.rowPitch).toFixed(3));
    return {
      label: row.label,
      indexFromScreen: row.indexFromScreen,
      isStepFree,
      floorY,
      z,
      depth: layout.rowPitch,
    };
  });
}

/**
 * Computes exact metric 3D transforms & viewing comfort for every seat in the showtime snapshot.
 */
export function computeCinemaSeat3DTransforms(
  layout: StudioLayout,
  seats: ReadonlyArray<CinemaShowtimeSeatDto>,
): CinemaSeat3DTransform[] {
  const tierByRow = new Map<string, CinemaRowTierSpec>();
  for (const tier of computeCinemaRowTiers(layout)) {
    tierByRow.set(tier.label, tier);
  }

  return seats.map((seat) => {
    const tier = tierByRow.get(seat.row);
    const floorY = tier
      ? tier.floorY
      : seat.isStepFree
        ? 0
        : Number((seat.indexFromScreen * layout.riser).toFixed(3));
    const z = tier
      ? tier.z
      : Number((layout.firstRowDistance + seat.indexFromScreen * layout.rowPitch).toFixed(3));

    const distanceToScreen = Number(Math.hypot(seat.x, z).toFixed(2));
    const comfort = computeViewingComfort(layout.screen.width, distanceToScreen);

    return {
      seat,
      x: seat.x,
      floorY,
      z,
      distanceToScreen,
      comfort,
    };
  });
}

/**
 * Preset 1: Studio 360° — elevated 3/4 orbit pose centered on the auditorium (polar 20°–80°, distance 6–30 m).
 */
export function getStudioOverviewPose(room: CinemaRoomDimensions): CinemaCameraPose {
  const dist = Math.min(26, Math.max(12, room.depth * 0.95));
  return {
    position: [
      Number((room.width * 0.62).toFixed(2)),
      Number((room.height * 1.05).toFixed(2)),
      Number((room.centerZ + dist * 0.58).toFixed(2)),
    ],
    target: [
      0,
      Number((room.maxFloorY * 0.45 + 1.2).toFixed(2)),
      Number((room.centerZ * 0.88).toFixed(2)),
    ],
    fov: OVERVIEW_VERTICAL_FOV,
  };
}

/**
 * Preset 2: Dari layar — centered at the cinema screen looking back across all tiered rows.
 */
export function getFromScreenPose(room: CinemaRoomDimensions): CinemaCameraPose {
  return {
    position: [0, Number((room.screenCenterY + 0.15).toFixed(2)), 1.05],
    target: [
      0,
      Number((room.maxFloorY * 0.55 + 0.9).toFixed(2)),
      Number((room.backWallZ * 0.62).toFixed(2)),
    ],
    fov: 52,
  };
}

/**
 * Preset 3: Pandangan kursi (POV) — eye height exactly 1.15m above row floor, facing screen center, vertical FOV 60°.
 * Positioned slightly forward of backrest (+0.05m toward screen -> z - 0.05) so camera never clips seat geometry (AC-09).
 */
export function getSeatPovPose(
  seatTransform: CinemaSeat3DTransform,
  room: CinemaRoomDimensions,
): CinemaCameraPose {
  const eyeY = Number((seatTransform.floorY + POV_EYE_HEIGHT_METERS).toFixed(3));
  const eyeZ = Number((seatTransform.z - 0.06).toFixed(3));
  return {
    position: [seatTransform.x, eyeY, eyeZ],
    target: [0, room.screenCenterY, 0.08],
    fov: POV_VERTICAL_FOV,
  };
}

/**
 * Computes which room walls/ceiling should hide during 360° orbit so the user's view is never blocked (PRD Section 7).
 */
export function computeVisibleRoomWalls(
  cameraPos: readonly [number, number, number],
  room: CinemaRoomDimensions,
  mode: CinemaCameraPreset,
): {
  showCeiling: boolean;
  showLeftWall: boolean;
  showRightWall: boolean;
  showBackWall: boolean;
} {
  if (mode === "pov" || mode === "screen") {
    return {
      showCeiling: true,
      showLeftWall: true,
      showRightWall: true,
      showBackWall: true,
    };
  }

  const [cx, cy, cz] = cameraPos;
  const halfW = room.width / 2;

  return {
    // Hide ceiling whenever looking down from above or outside in 360° orbit
    showCeiling: cy < room.height - 0.8 && Math.abs(cx) < halfW && cz > 0 && cz < room.backWallZ,
    showLeftWall: cx > -halfW + 1.5,
    showRightWall: cx < halfW - 1.5,
    showBackWall: cz < room.backWallZ - 1.5,
  };
}
