import type { Category } from "@pulse/shared";

// Centralized 3D Three.js material & lighting constants (PRD Sections 7 & 8).
// Kept outside React JSX so UI components stay strictly on CSS token classes.
export const CINEMA_3D_COLORS = {
  background: "#0B0B11",
  carpet: "#1E1E2E",
  carpetAisle: "#28283D",
  riserFront: "#151521",
  wallAcoustic: "#262638",
  wallRib: "#32324A",
  ceiling: "#161622",
  screenFrame: "#09090D",
  screenSurface: "#1E2235",
  screenGlowTint: "#A5B4FC",
  screenEmissiveWhite: "#FFFFFF",
  screenBounceLight: "#C7D2FE",
  shadowTint: "#05050A",
  stepLightEmissive: "#FBBF24",
  exitDoor: "#1C1C2B",
  exitSignEmissive: "#22C55E",
  exitSignEmissiveMapTint: "#86EFAC",
  projectorGlass: "#93C5FD",

  // Seat category materials (PRD Section 7)
  categories: {
    regular: "#A82238", // Maroon cinema fabric
    sweetbox: "#DC2646", // Rich red twin sofa
    premiere: "#85532E", // Dark brown faux leather recliner
    wheelchair: "#2563EB", // Accessible blue floor space
  } satisfies Record<Category, string>,

  // Seat status overrides (PRD Section 8)
  selectedSeat: "#F8FAFC", // Bright glowing white — clearly distinct from every category
  selectedRingLime: "#C6FF3D", // Acid-lime floor ring matching PULSE brand
  hoverHighlight: "#E2E8F0",
  lockedSeat: "#F59E0B", // Amber
  soldSeat: "#2C2C38", // Dark grey
  soldSilhouette: "#4B4B5E",
  disabledSeat: "#3F4654",

  // Lights
  hemisphereSky: "#E2E8F0",
  hemisphereGround: "#1E1B2E",
  wallSconceWarm: "#FDE68A",
} as const;

export const CINEMA_3D_MATERIALS = {
  regular: { roughness: 0.9, metalness: 0 },
  sweetbox: { roughness: 0.85, metalness: 0 },
  premiere: { roughness: 0.5, metalness: 0 },
  wheelchair: { roughness: 0.85, metalness: 0 },
  floor: { roughness: 1, metalness: 0 },
  wall: { roughness: 0.95, metalness: 0 },
} as const;

export const FILTER_DIM_BRIGHTNESS = 0.34;
