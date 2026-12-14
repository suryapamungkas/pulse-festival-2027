"use client";

import * as React from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { STAGE_Z, type ArenaThemePalette, type SectionTierBox } from "./seat-3d-layout";

interface ArenaStage3DProps {
  tiers: SectionTierBox[];
  activeSectionId: string | null;
  lowTier: boolean;
  reducedMotion: boolean;
  palette: ArenaThemePalette;
}

const STAGE_LED_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Neon-brutalist equalizer monolith LED backdrop shader
const STAGE_LED_FRAGMENT = /* glsl */ `
  precision mediump float;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;
    float t = uTime * 1.15;

    // Architectural vertical LED bars
    float cols = 36.0;
    float colId = floor(uv.x * cols);
    float colFrac = fract(uv.x * cols);

    float waveA = sin(colId * 0.42 + t * 1.7) * 0.28 + 0.48;
    float waveB = cos(colId * 0.19 - t * 1.1) * 0.22 + 0.36;
    float barHeight = clamp(mix(waveA, waveB, 0.5), 0.12, 0.94);

    float inBar = step(uv.y, barHeight) * step(0.18, colFrac) * step(colFrac, 0.82);
    float scanline = 0.85 + 0.15 * sin(uv.y * 120.0);

    vec3 obsidian = vec3(0.04, 0.04, 0.06);
    vec3 violet   = vec3(0.486, 0.227, 0.929);
    vec3 pink     = vec3(1.0, 0.180, 0.576);
    vec3 lime     = vec3(0.776, 1.0, 0.239);

    vec3 grad = mix(violet, pink, smoothstep(0.15, 0.65, uv.y));
    grad = mix(grad, lime, smoothstep(0.62, 0.95, uv.y));

    // Horizontal pulse rings across the monolith
    float ring = exp(-abs(uv.y - fract(t * 0.22)) * 22.0) * 0.45;
    vec3 col = obsidian + grad * inBar * scanline * 1.15 + lime * ring * 0.45;

    // Sharp border frame
    float edge = step(uv.x, 0.015) + step(0.985, uv.x) + step(uv.y, 0.025) + step(0.975, uv.y);
    col = mix(col, lime, clamp(edge, 0.0, 1.0) * 0.75);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function ArenaStage3D({
  tiers,
  activeSectionId,
  lowTier,
  reducedMotion,
  palette,
}: ArenaStage3DProps) {
  const laserLeftRef = React.useRef<THREE.Mesh>(null);
  const laserRightRef = React.useRef<THREE.Mesh>(null);
  const laserCenterRef = React.useRef<THREE.Mesh>(null);

  const ledMaterial = React.useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: STAGE_LED_VERTEX,
        fragmentShader: STAGE_LED_FRAGMENT,
        uniforms: {
          uTime: { value: 1.4 },
        },
      }),
    [],
  );

  React.useEffect(() => {
    return () => {
      ledMaterial.dispose();
    };
  }, [ledMaterial]);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    const clamped = Math.min(delta, 0.05);
    const nextTime = (ledMaterial.uniforms.uTime!.value as number) + clamped;
    ledMaterial.uniforms.uTime!.value = nextTime;

    if (!lowTier) {
      if (laserLeftRef.current) {
        laserLeftRef.current.rotation.z = -0.32 + Math.sin(nextTime * 0.65) * 0.24;
      }
      if (laserRightRef.current) {
        laserRightRef.current.rotation.z = 0.32 - Math.sin(nextTime * 0.65 + 1.1) * 0.24;
      }
      if (laserCenterRef.current) {
        laserCenterRef.current.rotation.x = 0.95 + Math.cos(nextTime * 0.5) * 0.12;
      }
    }
  });

  return (
    <group>
      {/* Arena Floor Slab & Architectural Grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[120, 110]} />
        <meshStandardMaterial color={palette.bg} roughness={0.92} metalness={0.1} />
      </mesh>
      <gridHelper args={[90, 36, palette.border, palette.elevated]} position={[0, -0.02, 0]} />

      {/* MAIN MONOLITH STAGE */}
      <group position={[0, 0, STAGE_Z]}>
        {/* Main concrete stage deck */}
        <mesh position={[0, 1.1, 1.5]}>
          <boxGeometry args={[30, 2.2, 8.5]} />
          <meshStandardMaterial color={palette.elevated} roughness={0.75} metalness={0.25} />
        </mesh>

        {/* Acid-lime front stage lip light bar */}
        <mesh position={[0, 2.22, 5.78]}>
          <boxGeometry args={[30.08, 0.16, 0.16]} />
          <meshBasicMaterial color={palette.lime} />
        </mesh>

        {/* Stage catwalk thrust into VIP zone */}
        <mesh position={[0, 0.95, 7.2]}>
          <boxGeometry args={[5.2, 1.9, 4.4]} />
          <meshStandardMaterial color={palette.surface} roughness={0.7} metalness={0.3} />
        </mesh>
        <mesh position={[0, 1.92, 9.42]}>
          <boxGeometry args={[5.26, 0.12, 0.12]} />
          <meshBasicMaterial color={palette.pink} />
        </mesh>

        {/* Central Brutalist LED Monolith Screen */}
        <mesh position={[0, 8.2, -1.6]} material={ledMaterial}>
          <planeGeometry args={[24, 11.4]} />
        </mesh>
        {/* Monolith concrete backing slab */}
        <mesh position={[0, 8.2, -2.05]}>
          <boxGeometry args={[25.2, 12.2, 0.8]} />
          <meshStandardMaterial color={palette.elevated} roughness={0.85} metalness={0.2} />
        </mesh>

        {/* Left & Right Flanking Speaker / Truss Monoliths */}
        {([-15.8, 15.8] as const).map((xPos) => (
          <group key={xPos} position={[xPos, 7.5, -0.4]}>
            <mesh>
              <boxGeometry args={[3.4, 15, 3.4]} />
              <meshStandardMaterial color={palette.elevated} roughness={0.8} metalness={0.35} />
            </mesh>
            <mesh position={[0, 0, 1.74]}>
              <boxGeometry args={[0.24, 13.8, 0.12]} />
              <meshBasicMaterial color={xPos < 0 ? palette.violet : palette.pink} />
            </mesh>
          </group>
        ))}

        {/* Overhead Lighting Truss Bar */}
        <mesh position={[0, 15.2, 1.6]}>
          <boxGeometry args={[34, 0.7, 0.9]} />
          <meshStandardMaterial color={palette.surface} roughness={0.5} metalness={0.7} />
        </mesh>

        {/* DJ / Modular Synth Console Desk */}
        <group position={[0, 2.95, 3.4]}>
          <mesh>
            <boxGeometry args={[4.4, 1.4, 1.3]} />
            <meshStandardMaterial color={palette.surface} roughness={0.55} metalness={0.5} />
          </mesh>
          <mesh position={[0, 0.72, 0.66]}>
            <boxGeometry args={[4.2, 0.08, 0.06]} />
            <meshBasicMaterial color={palette.lime} />
          </mesh>
        </group>

        {/* Volumetric Stage Laser Cones (disabled on lowTier devices) */}
        {!lowTier ? (
          <group position={[0, 14.5, 1.8]}>
            <mesh ref={laserLeftRef} position={[-11, -5, 11]} rotation={[0.92, 0, -0.32]}>
              <coneGeometry args={[6.5, 34, 18, 1, true]} />
              <meshBasicMaterial
                color={palette.violet}
                transparent
                opacity={0.075}
                side={THREE.DoubleSide}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
            <mesh ref={laserRightRef} position={[11, -5, 11]} rotation={[0.92, 0, 0.32]}>
              <coneGeometry args={[6.5, 34, 18, 1, true]} />
              <meshBasicMaterial
                color={palette.pink}
                transparent
                opacity={0.075}
                side={THREE.DoubleSide}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
            <mesh ref={laserCenterRef} position={[0, -5, 12]} rotation={[0.95, 0, 0]}>
              <coneGeometry args={[5.5, 32, 18, 1, true]} />
              <meshBasicMaterial
                color={palette.lime}
                transparent
                opacity={0.055}
                side={THREE.DoubleSide}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          </group>
        ) : null}
      </group>

      {/* Terraced Section Risers & Glowing Zone Perimeter Strips */}
      {tiers.map((tier) => {
        const width = tier.maxX - tier.minX;
        const depth = tier.maxZ - tier.minZ;
        const rise = Math.max(0, tier.topY - tier.baseY);
        const slopeLen = Math.hypot(depth, rise);
        const slopeAngle = -Math.atan2(rise, Math.max(0.1, depth));
        const deckMidY = (tier.baseY + tier.topY) / 2;
        const isHighlighted = !activeSectionId || activeSectionId === tier.sectionId;

        return (
          <group key={tier.sectionId}>
            {/* Architectural sloped stadium concrete slab supporting every seat row */}
            <mesh
              position={[tier.centerX, deckMidY - 0.45, tier.centerZ]}
              rotation={[slopeAngle, 0, 0]}
            >
              <boxGeometry args={[width + 0.9, 0.9, slopeLen + 0.9]} />
              <meshStandardMaterial
                color={palette.elevated}
                roughness={0.9}
                metalness={0.15}
                transparent={!isHighlighted}
                opacity={isHighlighted ? 1 : 0.45}
              />
            </mesh>

            {/* Structural rear support wall for elevated Tribun grandstand */}
            {tier.baseY > 2.5 ? (
              <mesh position={[tier.centerX, tier.topY / 2 - 0.4, tier.maxZ + 0.45]}>
                <boxGeometry args={[width + 0.9, tier.topY + 0.8, 0.32]} />
                <meshStandardMaterial color={palette.bg} roughness={0.95} metalness={0.1} />
              </mesh>
            ) : null}

            {/* Front glowing accent edge matching section color */}
            <mesh position={[tier.centerX, tier.baseY - 0.04, tier.minZ - 0.42]}>
              <boxGeometry args={[width + 0.92, 0.11, 0.11]} />
              <meshBasicMaterial
                color={tier.color}
                transparent={!isHighlighted}
                opacity={isHighlighted ? 0.95 : 0.22}
              />
            </mesh>

            {/* Rear safety rail for elevated Tribun section */}
            {tier.topY > 4.5 ? (
              <mesh position={[tier.centerX, tier.topY + 0.65, tier.maxZ + 0.45]}>
                <boxGeometry args={[width + 0.9, 1.1, 0.18]} />
                <meshStandardMaterial color={palette.surface} roughness={0.85} metalness={0.2} />
              </mesh>
            ) : null}
          </group>
        );
      })}
    </group>
  );
}
