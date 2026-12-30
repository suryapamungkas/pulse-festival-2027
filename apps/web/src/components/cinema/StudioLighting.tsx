"use client";

import * as React from "react";
import { ContactShadows } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import type { CinemaRoomDimensions } from "./cinema-geometry";
import { CINEMA_3D_COLORS } from "./cinema-palette";

let rectAreaUniformsInitialized = false;

function ensureRectAreaLightUniforms() {
  if (!rectAreaUniformsInitialized) {
    RectAreaLightUniformsLib.init();
    rectAreaUniformsInitialized = true;
  }
}

interface StudioLightingProps {
  room: CinemaRoomDimensions;
  lightsOn: boolean;
  enableContactShadows: boolean;
}

/**
 * Cinema auditorium lighting strictly enforcing PRD Section 7:
 * - Maximum 4 real-time lights total:
 *   1) 1x hemisphereLight (room ambient fill)
 *   2) 1x RectAreaLight sized to the cinema screen (casts zero shadows, uses RectAreaLightUniformsLib.init())
 *   3) 2x warm wall sconce pointLights (left & right walls)
 * - Step lights and EXIT signs stay purely emissive (0 extra lights).
 * - Static baked ContactShadows (frames={1}) on High & Medium tiers with zero per-frame shadow pass cost.
 */
export function StudioLighting({ room, lightsOn, enableContactShadows }: StudioLightingProps) {
  const { invalidate } = useThree();

  // Initialize Three.js LTC lookup tables before RectAreaLight renders
  ensureRectAreaLightUniforms();

  React.useEffect(() => {
    invalidate();
  }, [lightsOn, enableContactShadows, invalidate]);

  const hemiIntensity = lightsOn ? 1.55 : 0.22;
  const screenBounceIntensity = lightsOn ? 2.8 : 5.4;
  const wallLightIntensity = lightsOn ? 48 : 4.5;

  return (
    <group>
      {/* 1/4: Hemisphere fill */}
      <hemisphereLight
        args={[CINEMA_3D_COLORS.hemisphereSky, CINEMA_3D_COLORS.hemisphereGround, hemiIntensity]}
      />

      {/* 2/4: RectAreaLight sized to the 2.39:1 cinema screen, facing +Z toward seating tiers */}
      <rectAreaLight
        width={room.screenWidth}
        height={room.screenHeight}
        position={[0, room.screenCenterY, 0.3]}
        rotation={[0, Math.PI, 0]}
        color={CINEMA_3D_COLORS.screenBounceLight}
        intensity={screenBounceIntensity}
      />

      {/* 3/4: Left acoustic wall sconce */}
      <pointLight
        position={[-room.width / 2 + 1.15, room.height * 0.68, room.centerZ]}
        intensity={wallLightIntensity}
        distance={room.width * 1.65}
        decay={2}
        color={CINEMA_3D_COLORS.wallSconceWarm}
      />

      {/* 4/4: Right acoustic wall sconce */}
      <pointLight
        position={[room.width / 2 - 1.15, room.height * 0.68, room.centerZ]}
        intensity={wallLightIntensity}
        distance={room.width * 1.65}
        decay={2}
        color={CINEMA_3D_COLORS.wallSconceWarm}
      />

      {/* Static baked ground ContactShadows (frames={1} = baked once, zero per-frame shadow render) */}
      {enableContactShadows ? (
        <ContactShadows
          frames={1}
          resolution={256}
          position={[0, 0.015, 2.8]}
          width={room.width * 0.96}
          height={5.6}
          far={2.6}
          opacity={lightsOn ? 0.42 : 0.6}
          blur={2.1}
          color={CINEMA_3D_COLORS.shadowTint}
        />
      ) : null}
    </group>
  );
}
