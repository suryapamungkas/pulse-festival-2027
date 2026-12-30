"use client";

import * as React from "react";
import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { AlertTriangle, Compass, Eye, Monitor, Orbit, RotateCcw } from "lucide-react";
import type { Category, CinemaShowtimeSeatsSnapshot } from "@pulse/shared";
import { useDeviceCapability } from "@/hooks/useDeviceCapability";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { Button } from "@/components/ui/Button";
import { CameraRig } from "./CameraRig";
import {
  computeCinemaRoomDimensions,
  computeCinemaRowTiers,
  computeCinemaSeat3DTransforms,
  getFromScreenPose,
  getSeatPovPose,
  getStudioOverviewPose,
  type CinemaCameraPose,
  type CinemaCameraPreset,
  type CinemaSeat3DTransform,
} from "./cinema-geometry";
import { CINEMA_3D_COLORS } from "./cinema-palette";
import {
  resolveQualityConfig,
  stepQualityDown,
  stepQualityUp,
  type QualityTier,
} from "./cinema-quality";
import { createCinemaTextureBundle } from "./cinema-textures";
import { CinemaPostProcessing } from "./CinemaPostProcessing";
import type { ScreenMediaMode } from "./ScreenVideo";
import { SeatInstances } from "./SeatInstances";
import { SeatTooltip } from "./SeatTooltip";
import { StudioLighting } from "./StudioLighting";
import { StudioRoom } from "./StudioRoom";

interface CinemaSceneProps {
  snapshot: CinemaShowtimeSeatsSnapshot;
  selectedSeatIds: string[];
  hoveredSeatId: string | null;
  focusedSeatId: string | null;
  activeCategory: Category | "all";
  povSeatId: string | null;
  povRequestNonce: number;
  lightsOn: boolean;
  showPerfHud?: boolean;
  onHoverSeat: (seatId: string | null) => void;
  onClickSeat: (seatId: string) => void;
  onCameraModeChange?: (mode: CinemaCameraPreset) => void;
  onFallbackTo2D: () => void;
}

class CinemaWebglBoundary extends React.Component<
  { onFallback: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { onFallback: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[420px] flex-col items-center justify-center border border-border bg-bg-elevated p-8 text-center">
          <AlertTriangle className="h-10 w-10 text-warning" aria-hidden="true" />
          <h3 className="mt-3 font-display text-3xl uppercase text-fg">
            TAMPILAN 3D TIDAK TERSEDIA
          </h3>
          <p className="mt-2 max-w-md text-sm text-fg-muted">
            Perangkat atau browser Anda tidak mendukung WebGL penuh. Gunakan denah 2D Kursi untuk
            tetap memilih tempat duduk dengan lancar.
          </p>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={this.props.onFallback}
            className="mt-5"
          >
            Beralih ke 2D Kursi
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface PerfMetricsSnapshot {
  calls: number;
  triangles: number;
  dpr: number;
  fps: number;
  readyMs: number;
}

function PerfReporter({
  enablePostProcessing,
  mountTimeMs,
  onMetrics,
}: {
  enablePostProcessing: boolean;
  mountTimeMs: number;
  onMetrics: (m: PerfMetricsSnapshot) => void;
}) {
  const { gl, scene } = useThree();
  const lastPush = React.useRef(0);
  const readyMsRef = React.useRef<number | null>(null);
  const frameDeltasRef = React.useRef<number[]>([]);
  const lastFrameRef = React.useRef(0);

  useFrame(() => {
    const now = performance.now();
    if (readyMsRef.current === null) {
      readyMsRef.current = Math.max(1, Math.round(now - mountTimeMs));
    }

    if (lastFrameRef.current > 0) {
      const dt = now - lastFrameRef.current;
      // Only include active rendering deltas (<120ms) so idle demand gaps don't distort FPS
      if (dt > 1 && dt < 120) {
        const arr = frameDeltasRef.current;
        arr.push(dt);
        if (arr.length > 30) arr.shift();
      }
    }
    lastFrameRef.current = now;

    if (lastPush.current !== 0 && now - lastPush.current < 400) return;
    lastPush.current = now;

    // EffectComposer's final full-screen pass resets gl.info.render to 1 call / 1 tri;
    // when post-processing is active, compute exact visible scene draw calls & instanced triangles.
    let calls = gl.info.render.calls;
    let triangles = gl.info.render.triangles;
    if (enablePostProcessing || calls <= 2) {
      let sceneCalls = 0;
      let sceneTris = 0;
      scene.traverseVisible((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry) return;
        const geom = mesh.geometry;
        const pos = geom.attributes.position;
        if (!pos) return;
        const baseTris = geom.index ? Math.floor(geom.index.count / 3) : Math.floor(pos.count / 3);
        const instCount = (mesh as THREE.InstancedMesh).isInstancedMesh
          ? (mesh as THREE.InstancedMesh).count
          : 1;
        sceneCalls += 1;
        sceneTris += baseTris * instCount;
      });
      // Add 4 composer full-screen passes (Render + Bloom + Vignette/ACES) when active
      calls = sceneCalls + (enablePostProcessing ? 4 : 0);
      triangles = sceneTris;
    }

    const deltas = frameDeltasRef.current;
    const avgDt = deltas.length > 0 ? deltas.reduce((sum, v) => sum + v, 0) / deltas.length : 16.67;
    const fps = Math.min(120, Math.max(1, Math.round(1000 / avgDt)));

    onMetrics({
      calls,
      triangles,
      dpr: Number(gl.getPixelRatio().toFixed(2)),
      fps,
      readyMs: readyMsRef.current ?? 0,
    });
  });

  return null;
}

const CATEGORY_LABELS: Record<Category, string> = {
  regular: "Reguler",
  sweetbox: "Sweetbox",
  premiere: "Premiere",
  wheelchair: "Kursi Roda",
};

// Lazy-loaded PULSE Cinema 3D Studio Scene (PRD Sections 7, 8, 9, 10)
export function CinemaScene({
  snapshot,
  selectedSeatIds,
  hoveredSeatId,
  focusedSeatId,
  activeCategory,
  povSeatId,
  povRequestNonce,
  lightsOn,
  showPerfHud = false,
  onHoverSeat,
  onClickSeat,
  onCameraModeChange,
  onFallbackTo2D,
}: CinemaSceneProps) {
  const { webglSupported, lowTier, maxDpr } = useDeviceCapability();
  const reducedMotion = useReducedMotion();

  const containerRef = React.useRef<HTMLDivElement>(null);
  const toolbarRef = React.useRef<HTMLDivElement>(null);

  const [isMobileViewport, setIsMobileViewport] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia("(max-width: 768px)");
    setIsMobileViewport(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setIsMobileViewport(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Only cap desktop ceiling to "low" if hardware is genuinely constrained (<=2 cores / <=2GB RAM)
  // or on a mobile viewport with lowTier; avoids penalizing laptops during cold-start shader compile.
  const hardLowTier = React.useMemo(() => {
    if (!webglSupported) return true;
    if (typeof navigator === "undefined") return false;
    const cores = navigator.hardwareConcurrency ?? 8;
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    return cores <= 2 || mem <= 2 || (isMobileViewport && lowTier);
  }, [webglSupported, isMobileViewport, lowTier]);

  const tierCeiling: QualityTier = hardLowTier ? "low" : "high";
  const [qualityTier, setQualityTier] = React.useState<QualityTier>(tierCeiling);
  const [isOrbiting, setIsOrbiting] = React.useState(false);
  const [screenMediaMode, setScreenMediaMode] = React.useState<ScreenMediaMode>("poster");
  const [cameraMode, setCameraMode] = React.useState<CinemaCameraPreset>("overview");
  const [poseVersion, setPoseVersion] = React.useState(0);
  const [isPaused, setIsPaused] = React.useState(false);
  const [toolbarStatus, setToolbarStatus] = React.useState("");
  const mountTimeRef = React.useRef<number>(
    typeof performance !== "undefined" ? performance.now() : 0,
  );
  const [perfMetrics, setPerfMetrics] = React.useState<PerfMetricsSnapshot | null>(null);

  React.useEffect(() => {
    setQualityTier(tierCeiling);
  }, [tierCeiling]);

  const qualityConfig = React.useMemo(
    () => resolveQualityConfig(qualityTier, maxDpr),
    [qualityTier, maxDpr],
  );

  // Zero-download procedural PBR normal maps + EXIT & accessibility signage
  const textures = React.useMemo(() => createCinemaTextureBundle(), []);
  React.useEffect(() => {
    return () => {
      textures.dispose();
    };
  }, [textures]);

  const room = React.useMemo(
    () => computeCinemaRoomDimensions(snapshot.studio.layout),
    [snapshot.studio.layout],
  );
  const tiers = React.useMemo(
    () => computeCinemaRowTiers(snapshot.studio.layout),
    [snapshot.studio.layout],
  );
  const transforms = React.useMemo(
    () => computeCinemaSeat3DTransforms(snapshot.studio.layout, snapshot.seats),
    [snapshot.studio.layout, snapshot.seats],
  );

  const transformById = React.useMemo(() => {
    const map = new Map<string, CinemaSeat3DTransform>();
    for (const t of transforms) {
      map.set(t.seat.id, t);
    }
    return map;
  }, [transforms]);

  const activePovSeatId =
    povSeatId ?? selectedSeatIds[selectedSeatIds.length - 1] ?? focusedSeatId ?? null;
  const activePovTransform = activePovSeatId ? (transformById.get(activePovSeatId) ?? null) : null;

  const switchMode = React.useCallback(
    (nextMode: CinemaCameraPreset, announcement: string) => {
      setCameraMode(nextMode);
      setPoseVersion((v) => v + 1);
      setToolbarStatus(announcement);
      onCameraModeChange?.(nextMode);
    },
    [onCameraModeChange],
  );

  React.useEffect(() => {
    if (povRequestNonce > 0 && activePovTransform) {
      switchMode(
        "pov",
        `Pandangan kursi aktif di baris ${activePovTransform.seat.row} kursi ${activePovTransform.seat.number}.`,
      );
    }
  }, [povRequestNonce, activePovTransform, switchMode]);

  // Pause WebGL rendering & screen video when tab is hidden or canvas scrolled off-screen (PRD Section 10)
  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let offscreen = false;
    let hidden = document.hidden;
    const sync = () => setIsPaused(offscreen || hidden);

    const onVisibility = () => {
      hidden = document.hidden;
      sync();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const observer = new IntersectionObserver(
      (entries) => {
        offscreen = !(entries[0]?.isIntersecting ?? true);
        sync();
      },
      { rootMargin: "120px" },
    );
    observer.observe(el);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      observer.disconnect();
    };
  }, []);

  // Roving tabindex fallback ONLY when native focusgroup is unsupported (Modern Web Guidance)
  React.useEffect(() => {
    const bar = toolbarRef.current;
    if (!bar || "focusGroup" in HTMLElement.prototype) return;

    const getItems = () => Array.from(bar.querySelectorAll<HTMLButtonElement>("button"));
    const items = getItems();
    items.forEach((b, i) => {
      b.tabIndex = i === 0 ? 0 : -1;
    });

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      const list = getItems();
      if (target && list.includes(target as HTMLButtonElement)) {
        list.forEach((b) => {
          b.tabIndex = b === target ? 0 : -1;
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const list = getItems();
      const idx = list.indexOf(document.activeElement as HTMLButtonElement);
      if (idx === -1) return;

      const rtl = getComputedStyle(bar).direction === "rtl";
      let nextIdx = -1;
      if (e.key === "ArrowRight") nextIdx = (idx + (rtl ? -1 : 1) + list.length) % list.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx + (rtl ? 1 : -1) + list.length) % list.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = list.length - 1;

      if (nextIdx !== -1) {
        e.preventDefault();
        list[nextIdx]?.focus();
      }
    };

    bar.addEventListener("focusin", onFocusIn);
    bar.addEventListener("keydown", onKeyDown);
    return () => {
      bar.removeEventListener("focusin", onFocusIn);
      bar.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const cameraPose: CinemaCameraPose = React.useMemo(() => {
    if (cameraMode === "pov" && activePovTransform) {
      return getSeatPovPose(activePovTransform, room);
    }
    if (cameraMode === "screen") {
      return getFromScreenPose(room);
    }
    return getStudioOverviewPose(room);
  }, [cameraMode, activePovTransform, room]);

  const selectedSet = React.useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);
  const inspectSeat = React.useMemo(() => {
    const id = hoveredSeatId ?? (cameraMode === "pov" ? activePovSeatId : focusedSeatId);
    return id ? (transformById.get(id) ?? null) : null;
  }, [hoveredSeatId, cameraMode, activePovSeatId, focusedSeatId, transformById]);

  const handleDecline = React.useCallback(() => {
    setQualityTier((current) => stepQualityDown(current));
  }, []);

  const handleIncline = React.useCallback(() => {
    setQualityTier((current) => stepQualityUp(current, tierCeiling));
  }, [tierCeiling]);

  const handleFallbackTier = React.useCallback(() => {
    setQualityTier("low");
  }, []);

  if (!webglSupported) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center border border-border bg-bg-elevated p-8 text-center">
        <AlertTriangle className="h-10 w-10 text-warning" aria-hidden="true" />
        <h3 className="mt-3 font-display text-3xl uppercase text-fg">
          WEBGL TIDAK TERSEDIA DI BROWSER INI
        </h3>
        <p className="mt-2 max-w-md text-sm text-fg-muted">
          Tampilan 3D membutuhkan WebGL. Gunakan mode 2D Kursi untuk memilih tempat duduk dengan
          penuh.
        </p>
        <Button type="button" variant="primary" size="md" onClick={onFallbackTo2D} className="mt-5">
          Buka 2D Kursi
        </Button>
      </div>
    );
  }

  const povDisabled = !activePovTransform;
  const focusgroupAttrs = { focusgroup: "toolbar wrap" } as Record<string, string>;

  return (
    <div
      ref={containerRef}
      className="flex w-full min-w-0 max-w-full flex-col overflow-hidden border border-border bg-bg-elevated"
    >
      {/* Accessible 3D Studio Camera Toolbar — ZERO "R3F WEBGL" technical label (PRD Section 9) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div
          ref={toolbarRef}
          role="toolbar"
          aria-label="Preset kamera 3D studio bioskop"
          aria-controls="pulse-cinema-3d-canvas"
          className="flex flex-wrap items-center gap-1.5"
          {...focusgroupAttrs}
        >
          <div
            role="group"
            aria-label="Sudut kamera"
            className="flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              aria-pressed={cameraMode === "overview"}
              onClick={() =>
                switchMode("overview", "Kamera beralih ke tampilan Studio 360 derajat.")
              }
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 border border-border bg-bg px-3 font-mono text-[11px] uppercase tracking-wider text-fg-muted transition-colors hover:border-fg/50 hover:text-fg aria-pressed:border-accent-lime aria-pressed:bg-accent-lime aria-pressed:font-bold aria-pressed:text-fg-on-accent"
            >
              <Orbit className="h-3.5 w-3.5" aria-hidden="true" />
              Studio 360°
            </button>

            <button
              type="button"
              aria-pressed={cameraMode === "screen"}
              onClick={() => switchMode("screen", "Kamera beralih ke sudut pandang dari layar.")}
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 border border-border bg-bg px-3 font-mono text-[11px] uppercase tracking-wider text-fg-muted transition-colors hover:border-fg/50 hover:text-fg aria-pressed:border-accent-violet aria-pressed:bg-accent-violet aria-pressed:font-bold aria-pressed:text-fg"
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              Dari layar
            </button>

            <button
              type="button"
              aria-pressed={cameraMode === "pov"}
              aria-disabled={povDisabled ? "true" : undefined}
              title={
                povDisabled
                  ? "Pilih minimal 1 kursi untuk melihat pandangan dari kursi"
                  : "Lihat pandangan langsung dari kursi terpilih menuju layar"
              }
              onClick={() => {
                if (povDisabled) {
                  setToolbarStatus(
                    "Pilih minimal satu kursi terlebih dahulu untuk Pandangan kursi.",
                  );
                  return;
                }
                switchMode(
                  "pov",
                  `Pandangan kursi aktif di baris ${activePovTransform.seat.row} kursi ${activePovTransform.seat.number}.`,
                );
              }}
              className={`inline-flex min-h-11 min-w-11 items-center gap-1.5 border px-3 font-mono text-[11px] uppercase tracking-wider transition-colors aria-pressed:border-accent-pink aria-pressed:bg-accent-pink aria-pressed:font-bold aria-pressed:text-fg ${
                povDisabled
                  ? "cursor-not-allowed border-border bg-bg/50 text-fg-muted/50"
                  : "cursor-pointer border-border bg-bg text-fg-muted hover:border-accent-pink hover:text-fg"
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Pandangan kursi
            </button>
          </div>

          <span
            role="separator"
            aria-orientation="vertical"
            className="mx-1 hidden h-6 border-l border-border sm:inline-block"
          />

          <button
            type="button"
            title="Reset kamera ke posisi awal Studio 360°"
            onClick={() => switchMode("overview", "Posisi kamera direset ke Studio 360 derajat.")}
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 border border-border bg-bg px-3 font-mono text-[11px] uppercase tracking-wider text-fg hover:border-accent-lime hover:text-accent-lime"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>

        <span className="font-mono text-[11px] uppercase tracking-wider text-fg-muted">
          {snapshot.studio.name} · {snapshot.seats.length} Kursi
        </span>
      </div>

      {/* Live region outside toolbar for screen-reader confirmation */}
      <p role="status" className="visually-hidden">
        {toolbarStatus}
      </p>

      {/* 3D Studio Viewport — exact PRD Section 9 height clamp(420px, 70vh, 720px) */}
      <div
        id="pulse-cinema-3d-canvas"
        role="img"
        aria-label={`Tampilan 3D ${snapshot.studio.name} di ${snapshot.cinema.name} dengan ${snapshot.seats.length} kursi dan layar bioskop`}
        className="relative h-[clamp(420px,70vh,720px)] w-full overflow-hidden bg-bg"
        style={{ contain: "layout style paint" }}
      >
        <CinemaWebglBoundary onFallback={onFallbackTo2D}>
          <Canvas
            frameloop={isPaused ? "never" : "demand"}
            dpr={[1, qualityConfig.maxDpr]}
            camera={{
              fov: 46,
              near: 0.15,
              far: 120,
              position: getStudioOverviewPose(room).position,
            }}
            gl={{
              antialias: true,
              powerPreference: "high-performance",
              alpha: false,
            }}
          >
            <color attach="background" args={[CINEMA_3D_COLORS.background]} />

            {/* Automatic High / Medium / Low quality adaptation during active orbit (avoids false downgrades on idle demand frames) */}
            {isOrbiting ? (
              <PerformanceMonitor
                ms={300}
                iterations={6}
                flipflops={3}
                bounds={() => [26, 50]}
                onDecline={handleDecline}
                onIncline={handleIncline}
                onFallback={handleFallbackTier}
              />
            ) : null}

            {/* Strictly max 4 real-time lights + static baked ContactShadows (PRD Section 7) */}
            <StudioLighting
              room={room}
              lightsOn={lightsOn}
              enableContactShadows={qualityConfig.enableContactShadows}
            />

            <StudioRoom
              room={room}
              tiers={tiers}
              cameraMode={cameraMode}
              lightsOn={lightsOn}
              textures={textures}
              posterUrl={snapshot.movie.posterUrl}
              movieTitle={snapshot.movie.title}
              enableVideo={qualityConfig.enableVideo}
              isPaused={isPaused}
              reducedMotion={reducedMotion}
              onMediaModeChange={setScreenMediaMode}
            />

            <SeatInstances
              transforms={transforms}
              selectedSeatIds={selectedSeatIds}
              hoveredSeatId={hoveredSeatId}
              focusedSeatId={focusedSeatId}
              activeCategory={activeCategory}
              detail={qualityConfig.seatDetail}
              textures={textures}
              onHoverSeat={onHoverSeat}
              onClickSeat={onClickSeat}
            />

            <CameraRig
              pose={cameraPose}
              poseVersion={poseVersion}
              mode={cameraMode}
              reducedMotion={reducedMotion}
              onOrbitStateChange={setIsOrbiting}
            />

            <CinemaPostProcessing config={qualityConfig} lightsOn={lightsOn} />

            {showPerfHud ? (
              <PerfReporter
                enablePostProcessing={qualityConfig.enablePostProcessing}
                mountTimeMs={mountTimeRef.current}
                onMetrics={setPerfMetrics}
              />
            ) : null}
          </Canvas>
        </CinemaWebglBoundary>

        {/* Top-left floating seat tooltip / POV sightline readout */}
        {cameraMode === "pov" && activePovTransform ? (
          <div className="pointer-events-none absolute left-3 top-3 border border-accent-pink/70 bg-bg/92 px-4 py-2.5 font-mono text-xs backdrop-blur-md">
            <p className="flex items-center gap-1.5 font-bold uppercase tracking-widest text-accent-pink">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              PANDANGAN KURSI (FOV 60°)
            </p>
            <p className="mt-1 font-bold text-fg">
              {CATEGORY_LABELS[activePovTransform.seat.category]} · Baris{" "}
              {activePovTransform.seat.row} Kursi {activePovTransform.seat.number}
            </p>
            <p className="mt-0.5 text-[11px] text-accent-lime">
              Jarak layar {activePovTransform.distanceToScreen} m · Sudut{" "}
              {activePovTransform.comfort.viewingAngleDeg}° ({activePovTransform.comfort.label})
            </p>
          </div>
        ) : inspectSeat ? (
          <SeatTooltip
            variant="overlay"
            seat={inspectSeat.seat}
            isSelected={selectedSet.has(inspectSeat.seat.id)}
            distanceToScreen={inspectSeat.distanceToScreen}
            comfort={inspectSeat.comfort}
          />
        ) : (
          <div className="pointer-events-none absolute left-3 top-3 hidden items-center gap-2 border border-border bg-bg/85 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-fg-muted backdrop-blur-sm sm:inline-flex">
            <Compass className="h-3.5 w-3.5 text-accent-lime" aria-hidden="true" />
            Geser untuk putar 360° · Scroll zoom · Klik kursi untuk memilih
          </div>
        )}

        {/* Optional telemetry readout enabled via ?perf=1 (AC-10) */}
        {showPerfHud && perfMetrics ? (
          <div
            data-testid="cinema-perf-hud"
            className="pointer-events-none absolute right-3 top-3 border border-accent-lime/50 bg-bg/90 px-3 py-1.5 font-mono text-[11px] text-accent-lime backdrop-blur-sm"
          >
            TIER: {qualityConfig.label} · LAYAR: {screenMediaMode.toUpperCase()} · FPS:{" "}
            {perfMetrics.fps} · CALLS: {perfMetrics.calls} · TRIS:{" "}
            {perfMetrics.triangles.toLocaleString("id-ID")} · DPR: {perfMetrics.dpr} · SIAP:{" "}
            {(perfMetrics.readyMs / 1000).toFixed(2)}s
          </div>
        ) : null}

        {cameraMode === "pov" ? (
          <div className="absolute bottom-3 right-3">
            <button
              type="button"
              onClick={() => switchMode("overview", "Kembali ke tampilan Studio 360 derajat.")}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 border border-accent-lime bg-bg/92 px-4 font-mono text-xs font-bold uppercase tracking-wider text-accent-lime backdrop-blur-md hover:bg-accent-lime hover:text-fg-on-accent"
            >
              <Orbit className="h-3.5 w-3.5" aria-hidden="true" />
              Kembali ke Studio 360°
            </button>
          </div>
        ) : null}
      </div>

      {/* Non-color-only Status Legend (PRD Section 8) */}
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-border px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-fg-muted">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3.5 w-3.5 border border-fg/50 bg-surface" />
            Tersedia
          </span>
          <span className="inline-flex items-center gap-1.5 text-fg">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center border-2 border-accent-lime bg-fg text-[9px] font-bold text-fg-on-accent">
              ✓
            </span>
            Dipilih (Cincin Lime)
          </span>
          <span className="inline-flex items-center gap-1.5 text-warning">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center bg-seat-held text-[9px] font-bold text-fg-on-accent">
              🔒
            </span>
            Dikunci
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-border bg-seat-sold text-[9px] text-fg-muted">
              ×
            </span>
            Terjual
          </span>
          <span className="inline-flex items-center gap-1.5 text-accent-cyan">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-accent-cyan bg-accent-cyan/20 text-[9px]">
              ♿
            </span>
            Kursi Roda
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-dashed border-border bg-bg text-[9px] text-fg-muted">
              –
            </span>
            Nonaktif
          </span>
        </div>
      </div>
    </div>
  );
}
