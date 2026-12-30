"use client";

import * as React from "react";
import { useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import * as THREE from "three";
import type { CinemaQualityConfig } from "./cinema-quality";

interface CinemaPostProcessingProps {
  config: CinemaQualityConfig;
  lightsOn: boolean;
}

/**
 * Post-processing stack matching PRD Section 7 & 10:
 * - Bloom (luminanceThreshold = 1) halos emissive step strips, EXIT signs, selected rings, and bright screen highlights.
 * - Subtle cinema Vignette.
 * - ACES Filmic tone mapping.
 * - Multisampling 4 on High tier, 0 on Medium tier, completely disabled on Low tier (with native renderer ACES fallback).
 */
export function CinemaPostProcessing({ config, lightsOn }: CinemaPostProcessingProps) {
  const { gl, invalidate } = useThree();

  // Keep renderer tone mapping in sync so colors never double-tonemap when EffectComposer handles ACES
  React.useEffect(() => {
    if (config.enablePostProcessing) {
      gl.toneMapping = THREE.NoToneMapping;
    } else {
      gl.toneMapping = THREE.ACESFilmicToneMapping;
      gl.toneMappingExposure = 1.05;
    }
    invalidate();
  }, [gl, config.enablePostProcessing, config.multisampling, lightsOn, invalidate]);

  if (!config.enablePostProcessing) {
    return null;
  }

  return (
    <EffectComposer multisampling={config.multisampling} enableNormalPass={false}>
      <Bloom
        mipmapBlur
        luminanceThreshold={1}
        luminanceSmoothing={0.25}
        intensity={lightsOn ? 0.34 : 0.62}
      />
      <Vignette eskil={false} offset={0.26} darkness={lightsOn ? 0.26 : 0.5} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
