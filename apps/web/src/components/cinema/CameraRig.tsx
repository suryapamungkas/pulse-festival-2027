"use client";

import * as React from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import {
  CAMERA_TRANSITION_MS,
  type CinemaCameraPose,
  type CinemaCameraPreset,
} from "./cinema-geometry";

interface CameraRigProps {
  pose: CinemaCameraPose;
  poseVersion: number;
  mode: CinemaCameraPreset;
  reducedMotion: boolean;
  onOrbitStateChange?: (active: boolean) => void;
}

const DEG2RAD = Math.PI / 180;
const OVERVIEW_MIN_POLAR = 20 * DEG2RAD;
const OVERVIEW_MAX_POLAR = 80 * DEG2RAD;
const POV_MAX_YAW = 60 * DEG2RAD;
const POV_MAX_PITCH = 25 * DEG2RAD;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Cinema 3D CameraRig implementing all 4 PRD Section 7 presets:
 * - Studio 360°: polar 20°–80°, distance 6–30 m, never clips floor
 * - Dari layar: centered at screen facing audience with bounded pan & zoom
 * - Pandangan kursi (POV): eye anchored at rowY + 1.15m, vertical FOV 60°, look-around clamped ±60° yaw / ±25° pitch
 * - ~700 ms smooth ease transition (instant when prefers-reduced-motion is active)
 * - Compatible with frameloop="demand" (calls invalidate() only while animating or dragging)
 */
export function CameraRig({
  pose,
  poseVersion,
  mode,
  reducedMotion,
  onOrbitStateChange,
}: CameraRigProps) {
  const { camera, gl, invalidate } = useThree();
  const controlsRef = React.useRef<React.ComponentRef<typeof OrbitControls> | null>(null);

  const animRef = React.useRef<{
    active: boolean;
    elapsed: number;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    startFov: number;
    endFov: number;
  }>({
    active: false,
    elapsed: 0,
    startPos: new THREE.Vector3(...pose.position),
    endPos: new THREE.Vector3(...pose.position),
    startTarget: new THREE.Vector3(...pose.target),
    endTarget: new THREE.Vector3(...pose.target),
    startFov: pose.fov,
    endFov: pose.fov,
  });

  // Anchored first-person POV look-around state (±60° left/right, ±25° up/down)
  const povLookRef = React.useRef<{
    baseYaw: number;
    basePitch: number;
    offsetYaw: number;
    offsetPitch: number;
    dragging: boolean;
    lastX: number;
    lastY: number;
  }>({
    baseYaw: 0,
    basePitch: 0,
    offsetYaw: 0,
    offsetPitch: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  const applyPovOrientation = React.useCallback(() => {
    const p = povLookRef.current;
    const euler = new THREE.Euler(p.basePitch + p.offsetPitch, p.baseYaw + p.offsetYaw, 0, "YXZ");
    camera.quaternion.setFromEuler(euler);
    invalidate();
  }, [camera, invalidate]);

  React.useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    const endPos = new THREE.Vector3(...pose.position);
    const endTarget = new THREE.Vector3(...pose.target);

    // Compute exact base yaw & pitch facing the screen center for POV clamping
    const lookMat = new THREE.Matrix4().lookAt(endPos, endTarget, camera.up);
    const baseEuler = new THREE.Euler().setFromRotationMatrix(lookMat, "YXZ");
    povLookRef.current.baseYaw = baseEuler.y;
    povLookRef.current.basePitch = baseEuler.x;
    povLookRef.current.offsetYaw = 0;
    povLookRef.current.offsetPitch = 0;

    if (reducedMotion) {
      camera.position.copy(endPos);
      persp.fov = pose.fov;
      persp.updateProjectionMatrix();
      if (mode === "pov") {
        camera.lookAt(endTarget);
      } else if (controlsRef.current) {
        controlsRef.current.target.copy(endTarget);
        controlsRef.current.update();
      }
      animRef.current.active = false;
      invalidate();
      return;
    }

    const currentTarget = controlsRef.current
      ? controlsRef.current.target.clone()
      : endTarget.clone();

    animRef.current = {
      active: true,
      elapsed: 0,
      startPos: camera.position.clone(),
      endPos,
      startTarget: currentTarget,
      endTarget,
      startFov: persp.fov,
      endFov: pose.fov,
    };
    invalidate();
  }, [pose, poseVersion, mode, reducedMotion, camera, invalidate]);

  // First-person drag look-around strictly clamped to ±60° yaw & ±25° pitch during POV mode
  React.useEffect(() => {
    if (mode !== "pov") return;
    const dom = gl.domElement;

    const onDown = (e: PointerEvent) => {
      if (animRef.current.active) return;
      povLookRef.current.dragging = true;
      povLookRef.current.lastX = e.clientX;
      povLookRef.current.lastY = e.clientY;
    };

    const onMove = (e: PointerEvent) => {
      if (!povLookRef.current.dragging) return;
      const dx = e.clientX - povLookRef.current.lastX;
      const dy = e.clientY - povLookRef.current.lastY;
      povLookRef.current.lastX = e.clientX;
      povLookRef.current.lastY = e.clientY;

      const sensitivity = 0.0038;
      povLookRef.current.offsetYaw = THREE.MathUtils.clamp(
        povLookRef.current.offsetYaw + dx * sensitivity,
        -POV_MAX_YAW,
        POV_MAX_YAW,
      );
      povLookRef.current.offsetPitch = THREE.MathUtils.clamp(
        povLookRef.current.offsetPitch + dy * sensitivity,
        -POV_MAX_PITCH,
        POV_MAX_PITCH,
      );
      applyPovOrientation();
    };

    const onUp = () => {
      povLookRef.current.dragging = false;
    };

    dom.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      dom.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [mode, gl.domElement, applyPovOrientation]);

  useFrame((_, delta) => {
    const anim = animRef.current;
    if (!anim.active) return;

    anim.elapsed += Math.min(delta, 0.05) * 1000;
    const progress = Math.min(1, anim.elapsed / CAMERA_TRANSITION_MS);
    const eased = easeOutCubic(progress);

    camera.position.lerpVectors(anim.startPos, anim.endPos, eased);
    const persp = camera as THREE.PerspectiveCamera;
    persp.fov = THREE.MathUtils.lerp(anim.startFov, anim.endFov, eased);
    persp.updateProjectionMatrix();

    const currentLook = new THREE.Vector3().lerpVectors(anim.startTarget, anim.endTarget, eased);

    if (mode === "pov") {
      camera.lookAt(currentLook);
    } else if (controlsRef.current) {
      controlsRef.current.target.copy(currentLook);
      controlsRef.current.update();
    }

    if (progress >= 1) {
      anim.active = false;
    } else {
      invalidate();
    }
  });

  const isPov = mode === "pov";
  const isScreen = mode === "screen";

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={!isPov}
      enableDamping
      dampingFactor={0.1}
      rotateSpeed={isScreen ? 0.45 : 0.72}
      zoomSpeed={0.85}
      enablePan={!isPov}
      minDistance={isScreen ? 2 : 6}
      maxDistance={isScreen ? 15 : 30}
      minPolarAngle={isScreen ? 0.35 : OVERVIEW_MIN_POLAR}
      maxPolarAngle={isScreen ? 1.48 : OVERVIEW_MAX_POLAR}
      onChange={() => {
        // Keep orbit camera strictly above the auditorium floor
        if (camera.position.y < 0.45) {
          camera.position.y = 0.45;
        }
        invalidate();
      }}
      onStart={() => {
        animRef.current.active = false;
        onOrbitStateChange?.(true);
      }}
      onEnd={() => {
        onOrbitStateChange?.(false);
      }}
    />
  );
}
