"use client";

import * as React from "react";
import type { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { SEAT_STATUS } from "@pulse/shared";
import type { ArenaThemePalette, Seat3DTransform } from "./seat-3d-layout";

interface InstancedSeats3DProps {
  transforms: Seat3DTransform[];
  selectedSeatIds: string[];
  focusedSeatId: string | null;
  hoveredSeatId: string | null;
  activeSectionId: string | null;
  palette: ArenaThemePalette;
  onHoverSeat: (seatId: string | null) => void;
  onClickSeat: (seatId: string) => void;
}

// Renders all 2,040 sculpted 3D seats (cushions + angled backrests) in 2 GPU draw calls
export function InstancedSeats3D({
  transforms,
  selectedSeatIds,
  focusedSeatId,
  hoveredSeatId,
  activeSectionId,
  palette,
  onHoverSeat,
  onClickSeat,
}: InstancedSeats3DProps) {
  const cushionRef = React.useRef<THREE.InstancedMesh>(null);
  const backRef = React.useRef<THREE.InstancedMesh>(null);
  const pointerDownRef = React.useRef<{ x: number; y: number } | null>(null);

  const selectedSet = React.useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  const colors = React.useMemo(
    () => ({
      selected: new THREE.Color(palette.lime),
      held: new THREE.Color(palette.seatHeld),
      sold: new THREE.Color(palette.seatSold),
      hover: new THREE.Color(palette.fg),
      dimmed: new THREE.Color(palette.elevated),
      availableBase: new THREE.Color(palette.seatAvailable),
    }),
    [palette],
  );

  const sectionColorCache = React.useMemo(() => {
    const map = new Map<string, THREE.Color>();
    for (let i = 0; i < transforms.length; i++) {
      const s = transforms[i]!.seat;
      if (!map.has(s.sectionId)) {
        // Blend section accent with slate token so available seats look sculptural and vivid
        const c = new THREE.Color(s.sectionColor).lerp(colors.availableBase, 0.42);
        map.set(s.sectionId, c);
      }
    }
    return map;
  }, [transforms, colors.availableBase]);

  // Populate static + selected lift matrices cleanly without allocating inside render loop
  React.useLayoutEffect(() => {
    const cushionMesh = cushionRef.current;
    const backMesh = backRef.current;
    if (!cushionMesh || !backMesh) return;

    const dummy = new THREE.Object3D();
    const count = transforms.length;

    for (let i = 0; i < count; i++) {
      const t = transforms[i]!;
      const isSelected = selectedSet.has(t.seat.id);
      const isHovered = hoveredSeatId === t.seat.id || focusedSeatId === t.seat.id;
      const liftY = isSelected ? 0.24 : isHovered ? 0.1 : 0;
      const scale = isSelected ? 1.18 : isHovered ? 1.12 : 1;

      // Seat cushion
      dummy.position.set(t.x, t.y + 0.16 + liftY, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      cushionMesh.setMatrixAt(i, dummy.matrix);

      // Angled ergonomic backrest placed behind cushion along seat local -Z (away from stage)
      const backOffset = 0.22 * scale;
      const bx = t.x - Math.sin(t.rotY) * backOffset;
      const bz = t.z - Math.cos(t.rotY) * backOffset;
      dummy.position.set(bx, t.y + 0.44 + liftY, bz);
      dummy.rotation.set(-0.14, t.rotY, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      backMesh.setMatrixAt(i, dummy.matrix);
    }

    cushionMesh.instanceMatrix.needsUpdate = true;
    backMesh.instanceMatrix.needsUpdate = true;
    cushionMesh.computeBoundingSphere();
    backMesh.computeBoundingSphere();
  }, [transforms, selectedSet, hoveredSeatId, focusedSeatId]);

  // Update per-instance colors whenever selection, hover, filter, or live Socket.IO status changes
  React.useLayoutEffect(() => {
    const cushionMesh = cushionRef.current;
    const backMesh = backRef.current;
    if (!cushionMesh || !backMesh) return;

    const tempColor = new THREE.Color();
    const backColor = new THREE.Color();

    for (let i = 0; i < transforms.length; i++) {
      const seat = transforms[i]!.seat;
      const isSelected = selectedSet.has(seat.id);
      const isHovered = hoveredSeatId === seat.id || focusedSeatId === seat.id;
      const dimmed = Boolean(activeSectionId && seat.sectionId !== activeSectionId && !isSelected);

      if (isSelected) {
        tempColor.copy(colors.selected);
      } else if (dimmed) {
        tempColor.copy(colors.dimmed);
      } else if (seat.status === SEAT_STATUS.HELD) {
        tempColor.copy(colors.held);
      } else if (seat.status === SEAT_STATUS.SOLD || seat.status === SEAT_STATUS.BLOCKED) {
        tempColor.copy(colors.sold);
      } else if (isHovered) {
        tempColor.copy(colors.hover);
      } else {
        tempColor.copy(sectionColorCache.get(seat.sectionId) ?? colors.hover);
      }

      backColor.copy(tempColor).multiplyScalar(isSelected ? 1.0 : 0.78);
      cushionMesh.setColorAt(i, tempColor);
      backMesh.setColorAt(i, backColor);
    }

    if (cushionMesh.instanceColor) cushionMesh.instanceColor.needsUpdate = true;
    if (backMesh.instanceColor) backMesh.instanceColor.needsUpdate = true;
  }, [
    transforms,
    selectedSet,
    hoveredSeatId,
    focusedSeatId,
    activeSectionId,
    sectionColorCache,
    colors,
  ]);

  const selectedTransforms = React.useMemo(
    () => transforms.filter((t) => selectedSet.has(t.seat.id)),
    [transforms, selectedSet],
  );

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const idx = e.instanceId;
    if (idx === undefined) return;
    const seat = transforms[idx]?.seat;
    if (!seat) return;
    if (hoveredSeatId !== seat.id) {
      onHoverSeat(seat.id);
      document.body.style.cursor =
        seat.status === SEAT_STATUS.AVAILABLE || selectedSet.has(seat.id)
          ? "pointer"
          : "not-allowed";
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
      // Ignore orbit drag releases so rotating the arena never toggles seats accidentally
      if (dist > 6) return;
    }
    const idx = e.instanceId;
    if (idx === undefined) return;
    const seat = transforms[idx]?.seat;
    if (seat) {
      onClickSeat(seat.id);
    }
  };

  React.useEffect(() => {
    return () => {
      document.body.style.cursor = "auto";
    };
  }, []);

  if (transforms.length === 0) return null;

  return (
    <group>
      {/* Seat Cushions InstancedMesh */}
      <instancedMesh
        ref={cushionRef}
        args={[undefined, undefined, transforms.length]}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <boxGeometry args={[0.42, 0.16, 0.42]} />
        <meshStandardMaterial roughness={0.45} metalness={0.22} />
      </instancedMesh>

      {/* Angled Seat Backrests InstancedMesh */}
      <instancedMesh
        ref={backRef}
        args={[undefined, undefined, transforms.length]}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <boxGeometry args={[0.42, 0.44, 0.1]} />
        <meshStandardMaterial roughness={0.4} metalness={0.28} />
      </instancedMesh>

      {/* Luminous acid-lime neon beacon columns for the <= 6 selected seats */}
      {selectedTransforms.map((t) => (
        <group key={t.seat.id} position={[t.x, t.y + 0.9, t.z]}>
          <mesh position={[0, 1.35, 0]}>
            <cylinderGeometry args={[0.04, 0.16, 2.7, 10]} />
            <meshBasicMaterial
              color={palette.lime}
              transparent
              opacity={0.55}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
          <mesh position={[0, 2.75, 0]}>
            <octahedronGeometry args={[0.24, 0]} />
            <meshBasicMaterial color={palette.lime} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
