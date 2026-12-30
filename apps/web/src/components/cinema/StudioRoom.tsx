"use client";

import * as React from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  computeVisibleRoomWalls,
  type CinemaCameraPreset,
  type CinemaRoomDimensions,
  type CinemaRowTierSpec,
} from "./cinema-geometry";
import { CINEMA_3D_COLORS, CINEMA_3D_MATERIALS } from "./cinema-palette";
import type { CinemaTextureBundle } from "./cinema-textures";
import { mergeBoxParts, type BoxPartSpec } from "./geometry-merge";
import { ScreenVideo, type ScreenMediaMode } from "./ScreenVideo";

interface StudioRoomProps {
  room: CinemaRoomDimensions;
  tiers: CinemaRowTierSpec[];
  cameraMode: CinemaCameraPreset;
  lightsOn: boolean;
  textures: CinemaTextureBundle;
  posterUrl: string;
  movieTitle: string;
  enableVideo: boolean;
  isPaused: boolean;
  reducedMotion: boolean;
  onMediaModeChange?: (mode: ScreenMediaMode) => void;
}

/**
 * Config-driven 3D cinema auditorium built strictly from StudioLayout dimensions (PRD Section 7):
 * - Merges stepped risers, aisle steps, step lights, and wall ribs into single static BufferGeometries.
 * - Applies procedural PBR normal maps for dark non-reflective carpet and acoustic wall panels.
 * - Uses emissive-only step lights and EXIT signs (0 extra real-time lights; Bloom haloed).
 * - Auto-hides occluding walls & ceiling during 360° orbit.
 */
export function StudioRoom({
  room,
  tiers,
  cameraMode,
  lightsOn,
  textures,
  posterUrl,
  movieTitle,
  enableVideo,
  isPaused,
  reducedMotion,
  onMediaModeChange,
}: StudioRoomProps) {
  const { camera } = useThree();
  const ceilingRef = React.useRef<THREE.Group>(null);
  const leftWallRef = React.useRef<THREE.Group>(null);
  const rightWallRef = React.useRef<THREE.Group>(null);
  const backWallRef = React.useRef<THREE.Group>(null);

  const halfW = room.width / 2;

  const carpetNormalScale = React.useMemo(() => new THREE.Vector2(0.32, 0.32), []);
  const acousticNormalScale = React.useMemo(() => new THREE.Vector2(0.45, 0.45), []);

  // Batch all repeated static architectural geometry into 5 merged meshes (cuts ~65 draw calls)
  const mergedGeoms = React.useMemo(() => {
    const riserDeckParts: BoxPartSpec[] = [];
    const aisleStepParts: BoxPartSpec[] = [];
    const stepLightParts: BoxPartSpec[] = [];

    const aisleHalf = room.aisleWidth / 2;
    const sideWingWidth = Math.max(1, (room.width - room.aisleWidth) / 2);
    const wingCenterX = aisleHalf + sideWingWidth / 2;

    for (const tier of tiers) {
      if (tier.floorY <= 0.001) continue;
      riserDeckParts.push(
        {
          size: [sideWingWidth, tier.floorY, tier.depth + 0.02],
          pos: [-wingCenterX, tier.floorY / 2, tier.z],
        },
        {
          size: [sideWingWidth, tier.floorY, tier.depth + 0.02],
          pos: [wingCenterX, tier.floorY / 2, tier.z],
        },
      );
      aisleStepParts.push({
        size: [room.aisleWidth, tier.floorY, tier.depth + 0.02],
        pos: [0, tier.floorY / 2, tier.z],
      });
      stepLightParts.push(
        {
          size: [0.05, 0.02, 0.24],
          pos: [-aisleHalf + 0.06, tier.floorY + 0.012, tier.z - tier.depth / 2 + 0.03],
        },
        {
          size: [0.05, 0.02, 0.24],
          pos: [aisleHalf - 0.06, tier.floorY + 0.012, tier.z - tier.depth / 2 + 0.03],
        },
      );
    }

    if (tiers.length > 0) {
      const lastTier = tiers[tiers.length - 1]!;
      const lastEdgeZ = lastTier.z + lastTier.depth / 2;
      const backDepth = Math.max(0.4, room.backWallZ - lastEdgeZ);
      riserDeckParts.push({
        size: [room.width, Math.max(0.05, room.maxFloorY), backDepth],
        pos: [0, Math.max(0.05, room.maxFloorY) / 2, (lastEdgeZ + room.backWallZ) / 2],
      });
    }

    const panelCount = Math.max(4, Math.floor(room.depth / 2.2));
    const span = room.depth - 2.4;
    const leftRibParts: BoxPartSpec[] = [];
    const rightRibParts: BoxPartSpec[] = [];
    for (let i = 0; i < panelCount; i++) {
      const pz = 1.4 + (i + 0.5) * (span / panelCount);
      leftRibParts.push({
        size: [0.08, room.height * 0.72, 1.35],
        pos: [-halfW + 0.04, room.height * 0.54, pz],
      });
      rightRibParts.push({
        size: [0.08, room.height * 0.72, 1.35],
        pos: [halfW - 0.04, room.height * 0.54, pz],
      });
    }

    return {
      riserDecks: mergeBoxParts(riserDeckParts),
      aisleSteps: mergeBoxParts(aisleStepParts),
      stepLights: mergeBoxParts(stepLightParts),
      leftRibs: mergeBoxParts(leftRibParts),
      rightRibs: mergeBoxParts(rightRibParts),
      hasRisers: riserDeckParts.length > 0,
      hasSteps: aisleStepParts.length > 0,
      hasStepLights: stepLightParts.length > 0,
    };
  }, [room, tiers, halfW]);

  React.useEffect(() => {
    return () => {
      mergedGeoms.riserDecks.dispose();
      mergedGeoms.aisleSteps.dispose();
      mergedGeoms.stepLights.dispose();
      mergedGeoms.leftRibs.dispose();
      mergedGeoms.rightRibs.dispose();
    };
  }, [mergedGeoms]);

  // Dynamically hide walls/ceiling that block the 360° orbit camera without React re-renders
  useFrame(() => {
    const vis = computeVisibleRoomWalls(
      [camera.position.x, camera.position.y, camera.position.z],
      room,
      cameraMode,
    );
    if (ceilingRef.current) ceilingRef.current.visible = vis.showCeiling;
    if (leftWallRef.current) leftWallRef.current.visible = vis.showLeftWall;
    if (rightWallRef.current) rightWallRef.current.visible = vis.showRightWall;
    if (backWallRef.current) backWallRef.current.visible = vis.showBackWall;
  });

  const exitEmissiveIntensity = lightsOn ? 1.35 : 1.95;

  return (
    <group>
      {/* Flat base floor slab under entire studio (dark non-reflective carpet + subtle pile normal map) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, room.centerZ]}>
        <planeGeometry args={[room.width, room.depth]} />
        <meshStandardMaterial
          color={CINEMA_3D_COLORS.carpet}
          normalMap={textures.carpetNormal}
          normalScale={carpetNormalScale}
          roughness={CINEMA_3D_MATERIALS.floor.roughness}
          metalness={CINEMA_3D_MATERIALS.floor.metalness}
        />
      </mesh>

      {/* Center aisle carpet runner */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, room.centerZ]}>
        <planeGeometry args={[room.aisleWidth, room.depth - 0.8]} />
        <meshStandardMaterial
          color={CINEMA_3D_COLORS.carpetAisle}
          normalMap={textures.carpetNormal}
          normalScale={carpetNormalScale}
          roughness={CINEMA_3D_MATERIALS.floor.roughness}
          metalness={CINEMA_3D_MATERIALS.floor.metalness}
        />
      </mesh>

      {/* Merged stepped seating risers + back walkway (1 draw call) */}
      {mergedGeoms.hasRisers ? (
        <mesh geometry={mergedGeoms.riserDecks}>
          <meshStandardMaterial
            color={CINEMA_3D_COLORS.carpet}
            normalMap={textures.carpetNormal}
            normalScale={carpetNormalScale}
            roughness={CINEMA_3D_MATERIALS.floor.roughness}
            metalness={CINEMA_3D_MATERIALS.floor.metalness}
          />
        </mesh>
      ) : null}

      {/* Merged center aisle steps (1 draw call) */}
      {mergedGeoms.hasSteps ? (
        <mesh geometry={mergedGeoms.aisleSteps}>
          <meshStandardMaterial
            color={CINEMA_3D_COLORS.carpetAisle}
            normalMap={textures.carpetNormal}
            normalScale={carpetNormalScale}
            roughness={CINEMA_3D_MATERIALS.floor.roughness}
            metalness={CINEMA_3D_MATERIALS.floor.metalness}
          />
        </mesh>
      ) : null}

      {/* Merged warm emissive aisle step strips (1 draw call, bloom haloed, zero extra real-time lights) */}
      {mergedGeoms.hasStepLights ? (
        <mesh geometry={mergedGeoms.stepLights}>
          <meshStandardMaterial
            color={CINEMA_3D_COLORS.stepLightEmissive}
            emissive={CINEMA_3D_COLORS.stepLightEmissive}
            emissiveIntensity={lightsOn ? 1.25 : 1.95}
            roughness={0.35}
            metalness={0}
            toneMapped={false}
          />
        </mesh>
      ) : null}

      {/* Front Screen Wall (always visible) */}
      <group position={[0, 0, 0]}>
        <mesh position={[0, room.height / 2, -0.18]}>
          <boxGeometry args={[room.width + 0.36, room.height, 0.36]} />
          <meshStandardMaterial
            color={CINEMA_3D_COLORS.screenFrame}
            normalMap={textures.acousticNormal}
            normalScale={acousticNormalScale}
            roughness={CINEMA_3D_MATERIALS.wall.roughness}
            metalness={CINEMA_3D_MATERIALS.wall.metalness}
          />
        </mesh>

        {/* Cinema screen outer matte velvet frame */}
        <mesh position={[0, room.screenCenterY, 0.03]}>
          <boxGeometry args={[room.screenWidth + 0.44, room.screenHeight + 0.44, 0.08]} />
          <meshStandardMaterial
            color={CINEMA_3D_COLORS.screenFrame}
            roughness={0.95}
            metalness={0}
          />
        </mesh>

        {/* Cinema 2.39:1 Projection Screen with looped video + movie poster fallback */}
        <ScreenVideo
          room={room}
          posterUrl={posterUrl}
          movieTitle={movieTitle}
          enableVideo={enableVideo}
          isPaused={isPaused}
          reducedMotion={reducedMotion}
          lightsOn={lightsOn}
          onMediaModeChange={onMediaModeChange}
        />

        {/* Subtle cinema screen perimeter lime accent strip */}
        <mesh position={[0, room.screenBottomY - 0.18, 0.085]}>
          <boxGeometry args={[room.screenWidth, 0.04, 0.02]} />
          <meshStandardMaterial
            color={CINEMA_3D_COLORS.selectedRingLime}
            emissive={CINEMA_3D_COLORS.selectedRingLime}
            emissiveIntensity={lightsOn ? 0.75 : 1.15}
            roughness={0.4}
            metalness={0}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Left Acoustic Wall + Merged Ribs + EXIT Door (auto-hidden when blocking 360° camera) */}
      <group ref={leftWallRef}>
        <mesh position={[-halfW - 0.14, room.height / 2, room.centerZ]}>
          <boxGeometry args={[0.28, room.height, room.depth]} />
          <meshStandardMaterial
            color={CINEMA_3D_COLORS.wallAcoustic}
            normalMap={textures.acousticNormal}
            normalScale={acousticNormalScale}
            roughness={CINEMA_3D_MATERIALS.wall.roughness}
            metalness={CINEMA_3D_MATERIALS.wall.metalness}
          />
        </mesh>
        <mesh geometry={mergedGeoms.leftRibs}>
          <meshStandardMaterial
            color={CINEMA_3D_COLORS.wallRib}
            normalMap={textures.acousticNormal}
            normalScale={acousticNormalScale}
            roughness={CINEMA_3D_MATERIALS.wall.roughness}
            metalness={CINEMA_3D_MATERIALS.wall.metalness}
          />
        </mesh>
        <group position={[-halfW + 0.04, 0, 2.2]}>
          <mesh position={[0, 1.1, 0]}>
            <boxGeometry args={[0.08, 2.2, 1.05]} />
            <meshStandardMaterial
              color={CINEMA_3D_COLORS.exitDoor}
              roughness={0.85}
              metalness={0}
            />
          </mesh>
          {/* EXIT sign housing + emissive readable EXIT face */}
          <mesh position={[0.03, 2.42, 0]}>
            <boxGeometry args={[0.06, 0.24, 0.58]} />
            <meshStandardMaterial
              color={CINEMA_3D_COLORS.screenFrame}
              roughness={0.6}
              metalness={0.1}
            />
          </mesh>
          <mesh position={[0.065, 2.42, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[0.54, 0.21]} />
            <meshStandardMaterial
              map={textures.exitSignMap}
              emissiveMap={textures.exitSignMap}
              emissive={CINEMA_3D_COLORS.exitSignEmissiveMapTint}
              emissiveIntensity={exitEmissiveIntensity}
              roughness={0.3}
              metalness={0}
              toneMapped={false}
            />
          </mesh>
        </group>
      </group>

      {/* Right Acoustic Wall + Merged Ribs + EXIT Door (auto-hidden when blocking 360° camera) */}
      <group ref={rightWallRef}>
        <mesh position={[halfW + 0.14, room.height / 2, room.centerZ]}>
          <boxGeometry args={[0.28, room.height, room.depth]} />
          <meshStandardMaterial
            color={CINEMA_3D_COLORS.wallAcoustic}
            normalMap={textures.acousticNormal}
            normalScale={acousticNormalScale}
            roughness={CINEMA_3D_MATERIALS.wall.roughness}
            metalness={CINEMA_3D_MATERIALS.wall.metalness}
          />
        </mesh>
        <mesh geometry={mergedGeoms.rightRibs}>
          <meshStandardMaterial
            color={CINEMA_3D_COLORS.wallRib}
            normalMap={textures.acousticNormal}
            normalScale={acousticNormalScale}
            roughness={CINEMA_3D_MATERIALS.wall.roughness}
            metalness={CINEMA_3D_MATERIALS.wall.metalness}
          />
        </mesh>
        <group position={[halfW - 0.04, 0, 2.2]}>
          <mesh position={[0, 1.1, 0]}>
            <boxGeometry args={[0.08, 2.2, 1.05]} />
            <meshStandardMaterial
              color={CINEMA_3D_COLORS.exitDoor}
              roughness={0.85}
              metalness={0}
            />
          </mesh>
          <mesh position={[-0.03, 2.42, 0]}>
            <boxGeometry args={[0.06, 0.24, 0.58]} />
            <meshStandardMaterial
              color={CINEMA_3D_COLORS.screenFrame}
              roughness={0.6}
              metalness={0.1}
            />
          </mesh>
          <mesh position={[-0.065, 2.42, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[0.54, 0.21]} />
            <meshStandardMaterial
              map={textures.exitSignMap}
              emissiveMap={textures.exitSignMap}
              emissive={CINEMA_3D_COLORS.exitSignEmissiveMapTint}
              emissiveIntensity={exitEmissiveIntensity}
              roughness={0.3}
              metalness={0}
              toneMapped={false}
            />
          </mesh>
        </group>
      </group>

      {/* Rear Wall + Projection Booth Window (auto-hidden when blocking 360° camera) */}
      <group ref={backWallRef}>
        <mesh position={[0, room.height / 2, room.backWallZ + 0.14]}>
          <boxGeometry args={[room.width + 0.56, room.height, 0.28]} />
          <meshStandardMaterial
            color={CINEMA_3D_COLORS.wallAcoustic}
            normalMap={textures.acousticNormal}
            normalScale={acousticNormalScale}
            roughness={CINEMA_3D_MATERIALS.wall.roughness}
            metalness={CINEMA_3D_MATERIALS.wall.metalness}
          />
        </mesh>

        <group position={[0, room.height - 1.15, room.backWallZ - 0.02]}>
          <mesh>
            <boxGeometry args={[2.6, 0.92, 0.12]} />
            <meshStandardMaterial
              color={CINEMA_3D_COLORS.screenFrame}
              roughness={0.7}
              metalness={0.1}
            />
          </mesh>
          <mesh position={[0, 0, -0.07]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[2.25, 0.62]} />
            <meshStandardMaterial
              color={CINEMA_3D_COLORS.projectorGlass}
              emissive={CINEMA_3D_COLORS.projectorGlass}
              emissiveIntensity={lightsOn ? 0.65 : 1.45}
              roughness={0.15}
              metalness={0.2}
              toneMapped={false}
            />
          </mesh>
        </group>
      </group>

      {/* Ceiling Baffle (hidden during 360° orbit so user sees freely inside) */}
      <group ref={ceilingRef}>
        <mesh position={[0, room.height + 0.1, room.centerZ]}>
          <boxGeometry args={[room.width + 0.56, 0.2, room.depth + 0.56]} />
          <meshStandardMaterial
            color={CINEMA_3D_COLORS.ceiling}
            roughness={CINEMA_3D_MATERIALS.wall.roughness}
            metalness={CINEMA_3D_MATERIALS.wall.metalness}
          />
        </mesh>
      </group>
    </group>
  );
}
