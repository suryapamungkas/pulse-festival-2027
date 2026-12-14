"use client";

import { useEffect, useRef, useState } from "react";
import { Mesh, Program, Renderer, Triangle } from "ogl";
import { useDeviceCapability } from "@/hooks/useDeviceCapability";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const VERTEX_SHADER = /* glsl */ `
  attribute vec2 uv;
  attribute vec2 position;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

// Domain-warped nocturnal neon-brutalist fluid frequency shader (A01)
const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uPointer;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.04 + vec2(1.3, 0.9);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
    vec2 p = (uv - 0.5) * aspect * 2.2;
    vec2 pointer = (uPointer - 0.5) * aspect * 2.2;

    float t = uTime * 0.18;
    float distToPointer = length(p - pointer);
    float ripple = exp(-distToPointer * 2.1) * 0.45;

    vec2 q = vec2(
      fbm(p + vec2(t, t * 0.6)),
      fbm(p + vec2(-t * 0.7, t * 0.4) + 3.4)
    );
    vec2 r = vec2(
      fbm(p + 2.4 * q + vec2(1.7, 9.2) + 0.35 * t + ripple),
      fbm(p + 2.4 * q + vec2(8.3, 2.8) - 0.28 * t)
    );

    float f = fbm(p + 2.2 * r);

    // Design system tokens mapped into GLSL
    vec3 obsidian = vec3(0.039, 0.039, 0.059); // #0A0A0F
    vec3 violet   = vec3(0.486, 0.227, 0.929); // #7C3AED
    vec3 pink     = vec3(1.0, 0.180, 0.576);   // #FF2E93
    vec3 lime     = vec3(0.776, 1.0, 0.239);   // #C6FF3D

    vec3 col = obsidian;
    col = mix(col, violet * 0.65, smoothstep(0.24, 0.72, f));
    col = mix(col, pink * 0.62, smoothstep(0.48, 0.88, length(q)));
    col = mix(col, lime * 0.72, smoothstep(0.66, 0.96, f * 0.75 + ripple));

    // Subtle brutalist scanline modulation
    float scan = sin(uv.y * uResolution.y * 0.35) * 0.015;
    col += scan;

    // Vignette towards obsidian edges for guaranteed text legibility
    float vig = smoothstep(1.35, 0.25, length((uv - 0.5) * vec2(1.2, 1.0)));
    col = mix(obsidian, col, vig * 0.85);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function HeroShader() {
  const containerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const { lowTier, webglSupported, maxDpr } = useDeviceCapability();
  const [failed, setFailed] = useState(false);

  const shouldFallback = reducedMotion || lowTier || !webglSupported || failed;

  useEffect(() => {
    if (shouldFallback) return;
    const container = containerRef.current;
    if (!container) return;

    let renderer: Renderer | null = null;
    let rafId = 0;
    let isVisible = true;
    let isTabVisible = !document.hidden;

    try {
      renderer = new Renderer({
        dpr: Math.min(maxDpr, 1.5),
        alpha: false,
        antialias: false,
        powerPreference: "high-performance",
      });
    } catch {
      setFailed(true);
      return;
    }

    const gl = renderer.gl;
    gl.canvas.style.width = "100%";
    gl.canvas.style.height = "100%";
    gl.canvas.style.display = "block";
    container.appendChild(gl.canvas);

    const geometry = new Triangle(gl);
    const pointerTarget = { x: 0.5, y: 0.5 };
    const pointerCurrent = { x: 0.5, y: 0.5 };

    const program = new Program(gl, {
      vertex: VERTEX_SHADER,
      fragment: FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: [container.clientWidth || 1280, container.clientHeight || 720] },
        uPointer: { value: [0.5, 0.5] },
      },
    });

    const mesh = new Mesh(gl, { geometry, program });

    const resize = () => {
      if (!renderer || !container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      renderer.setSize(w, h);
      program.uniforms.uResolution.value = [w, h];
    };

    resize();

    const onPointerMove = (e: PointerEvent) => {
      pointerTarget.x = e.clientX / Math.max(window.innerWidth, 1);
      pointerTarget.y = 1 - e.clientY / Math.max(window.innerHeight, 1);
    };

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma !== null && e.beta !== null) {
        pointerTarget.x = Math.min(1, Math.max(0, (e.gamma + 45) / 90));
        pointerTarget.y = Math.min(1, Math.max(0, (e.beta + 45) / 90));
      }
    };

    const onVisibility = () => {
      isTabVisible = !document.hidden;
    };

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    observer.observe(container);

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("deviceorientation", onOrientation, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    let lastTime = performance.now();
    let elapsed = 0;

    const renderFrame = (now: number) => {
      rafId = requestAnimationFrame(renderFrame);
      if (!isVisible || !isTabVisible || !renderer) {
        lastTime = now;
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      // Smooth pointer lerp without allocating new arrays
      pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * 0.06;
      pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * 0.06;

      program.uniforms.uTime.value = elapsed;
      const uPtr = program.uniforms.uPointer.value as [number, number];
      uPtr[0] = pointerCurrent.x;
      uPtr[1] = pointerCurrent.y;

      renderer.render({ scene: mesh });
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("deviceorientation", onOrientation);
      document.removeEventListener("visibilitychange", onVisibility);
      if (gl.canvas.parentNode === container) {
        container.removeChild(gl.canvas);
      }
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [shouldFallback, maxDpr]);

  if (shouldFallback) {
    return <div aria-hidden="true" className="pulse-hero-fallback absolute inset-0" />;
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pulse-hero-fallback absolute inset-0 overflow-hidden"
    />
  );
}
