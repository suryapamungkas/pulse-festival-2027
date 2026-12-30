"use client";

import * as React from "react";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { Category } from "@pulse/shared";
import type { CinemaSeat3DTransform } from "./cinema-geometry";
import { CINEMA_3D_COLORS, CINEMA_3D_MATERIALS, FILTER_DIM_BRIGHTNESS } from "./cinema-palette";
import { mergeBoxParts } from "./geometry-merge";

interface SeatInstancesProps {
  transforms: CinemaSeat3DTransform[];
  selectedSeatIds: string[];
  hoveredSeatId: string | null;
  focusedSeatId: string | null;
  activeCategory: Category | "all";
  onHoverSeat: (seatId: string | null) => void;
  onClickSeat: (seatId: string) => void;
}

function buildCategoryGeometry(category: Category): THREE.BufferGeometry {
  if (category === "premiere") {
    // Wide recliner chair: deep plush cushion, tall angled backrest, footrest, wide armrests
    return mergeBoxParts([
      { size: [0.64, 0.24, 0.64], pos: [0, 0.28, 0.02] }, // base seat cushion
      { size: [0.64, 0.72, 0.16], pos: [0, 0.72, 0.3], rotX: -0.22 }, // reclined backrest
      { size: [0.6, 0.14, 0.32], pos: [0, 0.18, -0.4], rotX: 0.28 }, // extended footrest
      { size: [0.1, 0.38, 0.66], pos: [-0.36, 0.38, 0.04] }, // left wide armrest
      { size: [0.1, 0.38, 0.66], pos: [0.36, 0.38, 0.04] }, // right wide armrest
      { size: [0.58, 0.14, 0.56], pos: [0, 0.07, 0.05] }, // pedestal base
    ]);
  }

  if (category === "sweetbox") {
    // Plush loveseat module (two adjacent paired seats form a seamless twin sofa)
    return mergeBoxParts([
      { size: [0.56, 0.22, 0.54], pos: [0, 0.26, 0.02] }, // deep sofa cushion
      { size: [0.56, 0.64, 0.14], pos: [0, 0.64, 0.24], rotX: -0.14 }, // plush backrest
      { size: [0.54, 0.14, 0.5], pos: [0, 0.07, 0.04] }, // pedestal
    ]);
  }

  if (category === "wheelchair") {
    // Step-free wheelchair parking bay pad + rear safety curb
    return mergeBoxParts([
      { size: [0.92, 0.05, 1.02], pos: [0, 0.025, 0] }, // accessible floor pad
      { size: [0.92, 0.18, 0.08], pos: [0, 0.1, 0.48] }, // rear wheel stop
    ]);
  }

  // Regular cinema seat: sculpted cushion, ergonomic backrest, left/right armrests with cup-holder top
  return mergeBoxParts([
    { size: [0.46, 0.16, 0.46], pos: [0, 0.32, 0] }, // seat cushion
    { size: [0.46, 0.56, 0.11], pos: [0, 0.62, 0.2], rotX: -0.14 }, // backrest
    { size: [0.06, 0.28, 0.46], pos: [-0.26, 0.42, 0.02] }, // left armrest
    { size: [0.06, 0.28, 0.46], pos: [0.26, 0.42, 0.02] }, // right armrest
    { size: [0.07, 0.05, 0.09], pos: [0.26, 0.56, -0.16] }, // cup-holder collar
    { size: [0.36, 0.24, 0.12], pos: [0, 0.12, 0.06] }, // center stanchion
  ]);
}

interface CategoryMeshProps {
  category: Category;
  items: CinemaSeat3DTransform[];
  selectedSet: ReadonlySet<string>;
  hoveredSeatId: string | null;
  focusedSeatId: string | null;
  dimmed: boolean;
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
  onHoverSeat,
  onClickSeat,
}: CategoryMeshProps) {
  const { invalidate } = useThree();
  const meshRef = React.useRef<THREE.InstancedMesh>(null);
  const pointerDownRef = React.useRef<{ x: number; y: number } | null>(null);

  const geometry = React.useMemo(() => buildCategoryGeometry(category), [category]);

  React.useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  // Populate instance transforms (1 draw call per category)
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
  }, [items, selectedSet, hoveredSeatId, focusedSeatId, invalidate]);

  // Update per-instance colors via setColorAt (PRD Section 8 & 10)
  React.useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || items.length === 0) return;

    const baseColor = new THREE.Color(CINEMA_3D_COLORS.categories[category]);
    const selectedColor = new THREE.Color(CINEMA_3D_COLORS.selectedSeat);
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
  }, [items, category, selectedSet, hoveredSeatId, focusedSeatId, dimmed, invalidate]);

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

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, undefined, items.length]}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      <meshStandardMaterial roughness={mat.roughness} metalness={mat.metalness} />
    </instancedMesh>
  );
}

// InstancedMesh per seat category + distinct non-color status markers (selected lime ring, hover ring, sold silhouettes)
export function SeatInstances({
  transforms,
  selectedSeatIds,
  hoveredSeatId,
  focusedSeatId,
  activeCategory,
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

  // Render viewer head+shoulder silhouettes on sold seats (PRD Section 8) in 1 draw call
  const silhouetteGeom = React.useMemo(
    () =>
      mergeBoxParts([
        { size: [0.22, 0.22, 0.2], pos: [0, 0.92, 0.04] }, // head silhouette
        { size: [0.36, 0.32, 0.18], pos: [0, 0.62, 0.05] }, // torso/shoulders
      ]),
    [],
  );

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
  }, [soldTransforms, invalidate]);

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
          onHoverSeat={onHoverSeat}
          onClickSeat={onClickSeat}
        />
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

      {/* Acid-lime floor ring under every selected seat (PRD Section 8: distinct from all seat colors) */}
      {selectedTransforms.map((t) => (
        <mesh
          key={`sel-${t.seat.id}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[t.x, t.floorY + 0.025, t.z]}
        >
          <ringGeometry args={[0.26, 0.36, 24]} />
          <meshBasicMaterial color={CINEMA_3D_COLORS.selectedRingLime} side={THREE.DoubleSide} />
        </mesh>
      ))}

      {/* Hover floor outline ring (PRD Section 8) */}
      {hoveredTransform && !selectedSet.has(hoveredTransform.seat.id) ? (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[hoveredTransform.x, hoveredTransform.floorY + 0.02, hoveredTransform.z]}
        >
          <ringGeometry args={[0.28, 0.34, 24]} />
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
