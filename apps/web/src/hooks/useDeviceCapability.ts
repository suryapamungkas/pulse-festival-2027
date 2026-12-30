"use client";

import { useEffect, useState } from "react";

export interface DeviceCapability {
  lowTier: boolean;
  webglSupported: boolean;
  maxDpr: number;
}

export function detectWebgl(
  getCanvas: () => { getContext: (id: string) => unknown } = () => document.createElement("canvas"),
  search = typeof window !== "undefined" ? window.location.search : "",
): boolean {
  if (typeof window === "undefined") return false;
  if (new URLSearchParams(search).get("webgl") === "0") return false;
  try {
    const canvas = getCanvas();
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    return Boolean(gl);
  } catch {
    return false;
  }
}

// Low-end device detection & 2s FPS probe per AGENTS.md 6.5
export function useDeviceCapability(): DeviceCapability {
  const [capability, setCapability] = useState<DeviceCapability>({
    lowTier: false,
    webglSupported: true,
    maxDpr: 1.5,
  });

  useEffect(() => {
    const webglSupported = detectWebgl();
    const cores = navigator.hardwareConcurrency ?? 8;
    const navWithMem = navigator as Navigator & { deviceMemory?: number };
    const mem = navWithMem.deviceMemory ?? 8;
    const initialLow = cores <= 4 || mem <= 4 || !webglSupported;

    setCapability({
      lowTier: initialLow,
      webglSupported,
      maxDpr: initialLow ? 1 : Math.min(window.devicePixelRatio || 1, 1.75),
    });

    if (initialLow) return;

    // Sample average frame rate for first 2 seconds; downgrade if < 40 fps
    let frames = 0;
    const start = performance.now();
    let rafId = 0;

    const sample = (now: number) => {
      frames += 1;
      const elapsed = now - start;
      if (elapsed >= 2000) {
        const avgFps = (frames / elapsed) * 1000;
        if (avgFps < 40) {
          setCapability({
            lowTier: true,
            webglSupported,
            maxDpr: 1,
          });
        }
        return;
      }
      rafId = requestAnimationFrame(sample);
    };

    rafId = requestAnimationFrame(sample);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return capability;
}
