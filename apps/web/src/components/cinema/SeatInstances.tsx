"use client";

import * as React from "react";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { Category } from "@pulse/shared";
import type { CinemaSeat3DTransform } from "./cinema-geometry";
import { CINEMA_3D_COLORS, CINEMA_3D_MATERIALS, FILTER_DIM_BRIGHTNESS } from "./cinema-palette";
import {
  buildCinemaSeatGeometry,
  buildViewerSilhouetteGeometry,
  type SeatDetailLevel,
} from "./cinema-seat-models";
import type { CinemaTextureBundle } from "./cinema-textures";

interface SeatInstancesProps {
  transforms: CinemaSeat3DTransform[];
  selectedSeatIds: string[];
  hoveredSeatId: string | null;
  focusedSeatId: string | null;
  activeCategory: Category | "all";
  detail: SeatDetailLevel;
  textures: CinemaTextureBundle;
  onHoverSeat: (seatId: string | null) => void;
  onClickSeat: (seatId: string) => void;
}

interface CategoryMeshProps {
  category: Category;
  items: CinemaSeat3DTransform[];
  selectedSet: ReadonlySet<string>;
  hoveredSeatId: string | null;
  focusedSeatId: string | null;
  dimmed: boolean;
  detail: SeatDetailLevel;
  textures: CinemaTextureBundle;
  onHoverSeat: (seatId: string | null) => void;
  onClickSeat: (seatId: string) => void;
}

function CategoryInstancedSeats({
  category,
  items,
  selectedSet,
  hoveredSeatId,
  focusedSeatId,
  dimmed,
  detail,
  textures,
  onHoverSeat,
  onClickSeat,
}: CategoryMeshProps) {
  const { invalidate } = useThree();
  const meshRef = React.useRef<THREE.InstancedMesh>(null);
  const pointerDownRef = React.useRef<{ x: number; y: number } | null>(null);

  const geometry = React.useMemo(
    () => buildCinemaSeatGeometry(category, detail),
    [category, detail],
  );

  const normalScale = React.useMemo(() => {
    if (category === "premiere") return new THREE.Vector2(0.35, 0.35);
    if (category === "sweetbox") return new THREE.Vector2(0.4, 0.4);
    return new THREE.Vector2(0.45, 0.45);
  }, [category]);

  React.useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  // Populate instance transforms (1 draw call per category; re-runs on LOD geometry swap)
  React.useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || items.length === 0) return;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < items.length; i++) {
      const t = items[i]!;
      const isSelected = selectedSet.has(t.seat.id);
      const isHovered = hoveredSeatId === t.seat.id || focusedSeatId === t.seat.id;
      const isDisabled = t.seat.status === "disabled";
      const liftY = isSelected ? 0.06 : isHovered ? 0.03 : 0;
      const scaleY = isDisabled ? 0.72 : 1;

      dummy.position.set(t.x, t.floorY + liftY, t.z);
      dummy.rotation.set(0, 0, 0); // Seats face -Z toward the cinema screen at z=0
      dummy.scale.set(1, scaleY, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
  }, [items, geometry, selectedSet, hoveredSeatId, focusedSeatId, invalidate]);

  // Update per-instance colors via setColorAt (PRD Section 8 & 10)
  React.useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || items.length === 0) return;

    const baseColor = new THREE.Color(CINEMA_3D_COLORS.categories[category]);
    // Slightly boosted HDR white (>1.0) so selected seats pick up a subtle luminous bloom edge
    const selectedColor = new THREE.Color(1.18, 1.2, 1.22);
    const hoverColor = new THREE.Color(CINEMA_3D_COLORS.hoverHighlight);
    const lockedColor = new THREE.Color(CINEMA_3D_COLORS.lockedSeat);
    const soldColor = new THREE.Color(CINEMA_3D_COLORS.soldSeat);
    const disabledColor = new THREE.Color(CINEMA_3D_COLORS.disabledSeat);
    const temp = new THREE.Color();

    for (let i = 0; i < items.length; i++) {
      const seat = items[i]!.seat;
      const isSelected = selectedSet.has(seat.id);
      const isHovered = hoveredSeatId === seat.id || focusedSeatId === seat.id;

      if (isSelected) {
        temp.copy(selectedColor);
      } else if (seat.status === "locked") {
        temp.copy(lockedColor);
      } else if (seat.status === "sold") {
        temp.copy(soldColor);
      } else if (seat.status === "disabled") {
        temp.copy(disabledColor);
      } else if (isHovered) {
        temp.copy(baseColor).lerp(hoverColor, 0.45);
      } else {
        temp.copy(baseColor);
      }

      // Dim non-filtered categories to ~34% brightness (PRD Section 8: never near-black)
      if (dimmed && !isSelected) {
        temp.multiplyScalar(FILTER_DIM_BRIGHTNESS);
      }

      mesh.setColorAt(i, temp);
    }

    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    invalidate();
  }, [items, geometry, category, selectedSet, hoveredSeatId, focusedSeatId, dimmed, invalidate]);

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const idx = e.instanceId;
    if (idx === undefined) return;
    const seat = items[idx]?.seat;
    if (!seat) return;
    if (hoveredSeatId !== seat.id) {
      onHoverSeat(seat.id);
      document.body.style.cursor =
        seat.status === "available" || selectedSet.has(seat.id) ? "pointer" : "not-allowed";
    }
  };

  const handlePointerOut = () => {
    onHoverSeat(null);
    document.body.style.cursor = "auto";
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (pointerDownRef.current) {
      const dist = Math.hypot(
        e.clientX - pointerDownRef.current.x,
        e.clientY - pointerDownRef.current.y,
      );
      if (dist > 6) return;
    }
    const idx = e.instanceId;
    if (idx === undefined) return;
    const seat = items[idx]?.seat;
    if (seat) {
      onClickSeat(seat.id);
    }
  };

  if (items.length === 0) return null;

  const mat = CINEMA_3D_MATERIALS[category];
  const normalMap =
    category === "premiere"
      ? textures.leatherNormal
      : category === "regular" || category === "sweetbox"
        ? textures.fabricNormal
        : undefined;

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, undefined, items.length]}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      <meshStandardMaterial
        normalMap={normalMap}
        normalScale={normalMap ? normalScale : undefined}
        roughness={mat.roughness}
        metalness={mat.metalness}
      />
    </instancedMesh>
  );
}

/**
 * InstancedMesh per seat category with sculpted LOD models, PBR normal maps,
 * crisp wheelchair floor emblems, viewer silhouettes on sold seats, and glowing lime rings.
 */
export function SeatInstances({
  transforms,
  selectedSeatIds,
  hoveredSeatId,
  focusedSeatId,
  activeCategory,
  detail,
  textures,
  onHoverSeat,
  onClickSeat,
}: SeatInstancesProps) {
  const { invalidate } = useThree();
  const soldMeshRef = React.useRef<THREE.InstancedMesh>(null);
  const selectedSet = React.useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  const byCategory = React.useMemo(() => {
    const groups: Record<Category, CinemaSeat3DTransform[]> = {
      regular: [],
      sweetbox: [],
      premiere: [],
      wheelchair: [],
    };
    for (const t of transforms) {
      groups[t.seat.category].push(t);
    }
    return groups;
  }, [transforms]);

  const selectedTransforms = React.useMemo(
    () => transforms.filter((t) => selectedSet.has(t.seat.id)),
    [transforms, selectedSet],
  );

  const hoveredTransform = React.useMemo(
    () => (hoveredSeatId ? (transforms.find((t) => t.seat.id === hoveredSeatId) ?? null) : null),
    [transforms, hoveredSeatId],
  );

  const soldTransforms = React.useMemo(
    () => transforms.filter((t) => t.seat.status === "sold"),
    [transforms],
  );

  // Sculpted organic viewer head+shoulder silhouettes on sold seats (PRD Section 8) in 1 draw call
  const silhouetteGeom = React.useMemo(() => buildViewerSilhouetteGeometry(detail), [detail]);

  React.useEffect(() => {
    return () => {
      silhouetteGeom.dispose();
      document.body.style.cursor = "auto";
    };
  }, [silhouetteGeom]);

  React.useLayoutEffect(() => {
    const mesh = soldMeshRef.current;
    if (!mesh || soldTransforms.length === 0) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < soldTransforms.length; i++) {
      const t = soldTransforms[i]!;
      dummy.position.set(t.x, t.floorY, t.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    invalidate();
  }, [soldTransforms, silhouetteGeom, invalidate]);

  const categories: Category[] = ["regular", "sweetbox", "premiere", "wheelchair"];

  return (
    <group>
      {categories.map((cat) => (
        <CategoryInstancedSeats
          key={cat}
          category={cat}
          items={byCategory[cat]}
          selectedSet={selectedSet}
          hoveredSeatId={hoveredSeatId}
          focusedSeatId={focusedSeatId}
          dimmed={activeCategory !== "all" && activeCategory !== cat}
          detail={detail}
          textures={textures}
          onHoverSeat={onHoverSeat}
          onClickSeat={onClickSeat}
        />
      ))}

      {/* Crisp geometric accessibility emblems on step-free wheelchair bays (PRD Section 8) */}
      {byCategory.wheelchair.map((t) => (
        <mesh
          key={`wc-decal-${t.seat.id}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[t.x, t.floorY + 0.052, t.z - 0.04]}
        >
          <planeGeometry args={[0.72, 0.72]} />
          <meshStandardMaterial map={textures.wheelchairDecalMap} roughness={0.75} metalness={0} />
        </mesh>
      ))}

      {/* Viewer silhouettes on sold seats (1 draw call) */}
      {soldTransforms.length > 0 ? (
        <instancedMesh ref={soldMeshRef} args={[silhouetteGeom, undefined, soldTransforms.length]}>
          <meshStandardMaterial
            color={CINEMA_3D_COLORS.soldSilhouette}
            roughness={0.9}
            metalness={0}
          />
        </instancedMesh>
      ) : null}

      {/* Glowing acid-lime floor ring under every selected seat (PRD Section 8: bloom-enabled) */}
      {selectedTransforms.map((t) => (
        <mesh
          key={`sel-${t.seat.id}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[t.x, t.floorY + 0.025, t.z]}
        >
          <ringGeometry args={[0.28, 0.38, 28]} />
          <meshStandardMaterial
            color={CINEMA_3D_COLORS.selectedRingLime}
            emissive={CINEMA_3D_COLORS.selectedRingLime}
            emissiveIntensity={1.55}
            roughness={0.3}
            metalness={0}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* Hover floor outline ring (PRD Section 8) */}
      {hoveredTransform && !selectedSet.has(hoveredTransform.seat.id) ? (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[hoveredTransform.x, hoveredTransform.floorY + 0.02, hoveredTransform.z]}
        >
          <ringGeometry args={[0.29, 0.35, 24]} />
          <meshBasicMaterial
            color={CINEMA_3D_COLORS.hoverHighlight}
            transparent
            opacity={0.85}
            side={THREE.DoubleSide}
          />
        </mesh>
      ) : null}
    </group>
  );
}
