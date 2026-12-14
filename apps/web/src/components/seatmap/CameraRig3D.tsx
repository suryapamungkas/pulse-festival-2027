"use client";

import * as React from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { CameraMode, CameraPose } from "./seat-3d-layout";

interface CameraRig3DProps {
  pose: CameraPose;
  poseVersion: number;
  mode: CameraMode;
  reducedMotion: boolean;
}

export function CameraRig3D({ pose, poseVersion, mode, reducedMotion }: CameraRig3DProps) {
  const { camera } = useThree();
  const controlsRef = React.useRef<React.ComponentRef<typeof OrbitControls> | null>(null);
  const transitioningRef = React.useRef<boolean>(true);

  const desiredPosRef = React.useRef<THREE.Vector3>(new THREE.Vector3(...pose.position));
  const desiredTargetRef = React.useRef<THREE.Vector3>(new THREE.Vector3(...pose.target));

  React.useEffect(() => {
    desiredPosRef.current.set(...pose.position);
    desiredTargetRef.current.set(...pose.target);

    if (reducedMotion) {
      camera.position.copy(desiredPosRef.current);
      if (controlsRef.current) {
        controlsRef.current.target.copy(desiredTargetRef.current);
        controlsRef.current.update();
      }
      transitioningRef.current = false;
    } else {
      transitioningRef.current = true;
    }
  }, [pose, poseVersion, reducedMotion, camera]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (transitioningRef.current) {
      const alpha = 1 - Math.exp(-Math.min(delta, 0.05) * 6.5);
      camera.position.lerp(desiredPosRef.current, alpha);
      controls.target.lerp(desiredTargetRef.current, alpha);
      controls.update();

      if (
        camera.position.distanceToSquared(desiredPosRef.current) < 0.015 &&
        controls.target.distanceToSquared(desiredTargetRef.current) < 0.015
      ) {
        camera.position.copy(desiredPosRef.current);
        controls.target.copy(desiredTargetRef.current);
        controls.update();
        transitioningRef.current = false;
      }
    }
  });

  const isPov = mode === "pov";

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={isPov ? 0.45 : 0.72}
      zoomSpeed={0.85}
      enablePan={!isPov}
      minDistance={isPov ? 1.5 : 8}
      maxDistance={isPov ? 4.2 : 68}
      minPolarAngle={isPov ? Math.PI * 0.28 : 0.14}
      maxPolarAngle={isPov ? Math.PI * 0.66 : Math.PI * 0.475}
      onStart={() => {
        // Yield camera immediately when user grabs controls manually
        transitioningRef.current = false;
      }}
    />
  );
}
