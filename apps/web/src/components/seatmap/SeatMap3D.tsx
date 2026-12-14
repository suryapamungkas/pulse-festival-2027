"use client";

import * as React from "react";
import { Canvas } from "@react-three/fiber";
import { AlertTriangle, Compass, Eye, Orbit, RotateCcw, Sparkles } from "lucide-react";
import { formatRupiah, SEAT_STATUS, type SeatMapItem, type SectionSummary } from "@pulse/shared";
import { useDeviceCapability } from "@/hooks/useDeviceCapability";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { Button } from "@/components/ui/Button";
import { ArenaStage3D } from "./ArenaStage3D";
import { CameraRig3D } from "./CameraRig3D";
import { InstancedSeats3D } from "./InstancedSeats3D";
import {
  computeSeat3DPositions,
  computeSeatPovPose,
  computeSectionTiers,
  estimateStageDistanceMeters,
  getOverviewCameraPose,
  getSectionCameraPose,
  getStageCameraPose,
  readArenaThemePalette,
  resolveInitialCameraMode,
  type CameraMode,
  type CameraPose,
} from "./seat-3d-layout";

interface SeatMap3DProps {
  seats: SeatMapItem[];
  sections: SectionSummary[];
  selectedSeatIds: string[];
  focusedSeatId: string | null;
  activeSectionId: string | null;
  povSeatId: string | null;
  povRequestNonce: number;
  onToggleSeat: (seatId: string) => void;
  onFocusSeat: (seatId: string | null) => void;
  onFallbackTo2D: () => void;
}

class WebglErrorBoundary extends React.Component<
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
            MODE 3D TIDAK DIDUKUNG PERANGKAT INI
          </h3>
          <p className="mt-2 max-w-md text-sm text-fg-muted">
            Konteks WebGL mengalami kendala pada GPU/browser saat ini. Anda tetap bisa memilih
            seluruh 2.040 kursi dengan mulus pada denah 2D Canvas.
          </p>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={this.props.onFallback}
            className="mt-5"
          >
            Beralih ke Denah 2D
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

// React Three Fiber 3D Stadium & First-Person Seat POV Experience
// Follows modern-web-guidance:
// - `toolbar`: role="toolbar", focusgroup="toolbar wrap" + roving tabindex fallback, aria-pressed on presets, aria-disabled when POV unavailable
// - `efficient-background-processing`: content-visibility: auto + contentvisibilityautostatechange + document.hidden pausing R3F frameloop
export function SeatMap3D({
  seats,
  sections,
  selectedSeatIds,
  focusedSeatId,
  activeSectionId,
  povSeatId,
  povRequestNonce,
  onToggleSeat,
  onFocusSeat,
  onFallbackTo2D,
}: SeatMap3DProps) {
  const { webglSupported, lowTier, maxDpr } = useDeviceCapability();
  const reducedMotion = useReducedMotion();

  const containerRef = React.useRef<HTMLDivElement>(null);
  const toolbarRef = React.useRef<HTMLDivElement>(null);

  const [hoveredSeatId, setHoveredSeatId] = React.useState<string | null>(null);
  const [cameraMode, setCameraMode] = React.useState<CameraMode>(() =>
    resolveInitialCameraMode(povRequestNonce, povSeatId, activeSectionId),
  );
  const [poseVersion, setPoseVersion] = React.useState(0);
  const [isPaused, setIsPaused] = React.useState(false);
  const [toolbarStatus, setToolbarStatus] = React.useState("");
  const palette = React.useMemo(() => readArenaThemePalette(), []);
  const prevSectionIdRef = React.useRef<string | null>(activeSectionId);

  const transforms = React.useMemo(() => computeSeat3DPositions(seats), [seats]);
  const tiers = React.useMemo(
    () => computeSectionTiers(transforms, sections),
    [transforms, sections],
  );

  const transformById = React.useMemo(() => {
    const map = new Map<string, (typeof transforms)[number]>();
    for (let i = 0; i < transforms.length; i++) {
      const t = transforms[i]!;
      map.set(t.seat.id, t);
    }
    return map;
  }, [transforms]);

  const activePovSeatId =
    povSeatId ?? selectedSeatIds[selectedSeatIds.length - 1] ?? focusedSeatId ?? null;

  const activePovTransform = activePovSeatId ? (transformById.get(activePovSeatId) ?? null) : null;

  // Respond to external POV button clicks from the selected seat chip dock
  React.useEffect(() => {
    if (povRequestNonce > 0 && activePovTransform) {
      setCameraMode("pov");
      setPoseVersion((v) => v + 1);
      setToolbarStatus(
        `Kamera berpindah ke POV kursi ${activePovTransform.seat.sectionName} ${activePovTransform.seat.row}${activePovTransform.seat.number}.`,
      );
    }
  }, [povRequestNonce, activePovTransform]);

  // Only adjust camera when the user explicitly changes the section filter pill
  React.useEffect(() => {
    if (prevSectionIdRef.current === activeSectionId) return;
    prevSectionIdRef.current = activeSectionId;
    if (activeSectionId) {
      setCameraMode("section");
      setPoseVersion((v) => v + 1);
    } else {
      setCameraMode("overview");
      setPoseVersion((v) => v + 1);
    }
  }, [activeSectionId]);

  // Pause WebGL frameloop when off-screen (contentvisibilityautostatechange / IO fallback) or tab hidden
  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let offscreen = false;
    let hidden = document.hidden;

    const syncPause = () => setIsPaused(offscreen || hidden);

    const onVisibility = () => {
      hidden = document.hidden;
      syncPause();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const supportsContentVis = "contentVisibility" in document.documentElement.style;
    let observer: IntersectionObserver | null = null;

    const onContentVisChange = (event: Event) => {
      const e = event as Event & { skipped?: boolean };
      offscreen = Boolean(e.skipped);
      syncPause();
    };

    if (supportsContentVis) {
      el.addEventListener("contentvisibilityautostatechange", onContentVisChange);
    } else {
      observer = new IntersectionObserver(
        (entries) => {
          offscreen = !(entries[0]?.isIntersecting ?? true);
          syncPause();
        },
        { rootMargin: "160px" },
      );
      observer.observe(el);
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (supportsContentVis) {
        el.removeEventListener("contentvisibilityautostatechange", onContentVisChange);
      }
      observer?.disconnect();
    };
  }, []);

  // Roving tabindex fallback ONLY when native focusgroup is unsupported (modern-web-guidance `toolbar`)
  React.useEffect(() => {
    const bar = toolbarRef.current;
    if (!bar || "focusGroup" in HTMLElement.prototype) return;

    const getButtons = () => Array.from(bar.querySelectorAll<HTMLButtonElement>("button"));

    const items = getButtons();
    items.forEach((b, i) => {
      b.tabIndex = i === 0 ? 0 : -1;
    });

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      const list = getButtons();
      if (target && list.includes(target as HTMLButtonElement)) {
        list.forEach((b) => {
          b.tabIndex = b === target ? 0 : -1;
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const list = getButtons();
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

  const cameraPose: CameraPose = React.useMemo(() => {
    if (cameraMode === "pov" && activePovTransform) {
      return computeSeatPovPose(activePovTransform);
    }
    if (cameraMode === "stage") {
      return getStageCameraPose();
    }
    if (cameraMode === "section" && activeSectionId) {
      const tier = tiers.find((t) => t.sectionId === activeSectionId);
      if (tier) return getSectionCameraPose(tier);
    }
    return getOverviewCameraPose();
  }, [cameraMode, activePovTransform, activeSectionId, tiers]);

  const selectedSet = React.useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  const inspectSeat = React.useMemo(() => {
    const id = hoveredSeatId ?? (cameraMode === "pov" ? activePovSeatId : focusedSeatId);
    return id ? (transformById.get(id) ?? null) : null;
  }, [hoveredSeatId, cameraMode, activePovSeatId, focusedSeatId, transformById]);

  const statusLabel = (seat: SeatMapItem) => {
    if (selectedSet.has(seat.id)) return "TERPILIH";
    if (seat.status === SEAT_STATUS.AVAILABLE) return "TERSEDIA";
    if (seat.status === SEAT_STATUS.HELD) return "DIPEGANG LAINNYA";
    return "TERJUAL";
  };

  if (!webglSupported) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center border border-border bg-bg-elevated p-8 text-center">
        <AlertTriangle className="h-10 w-10 text-warning" aria-hidden="true" />
        <h3 className="mt-3 font-display text-3xl uppercase text-fg">
          WEBGL TIDAK TERSEDIA DI BROWSER INI
        </h3>
        <p className="mt-2 max-w-md text-sm text-fg-muted">
          Tampilan 3D membutuhkan akselerasi WebGL. Gunakan denah 2D Canvas untuk pengalaman 60fps
          penuh.
        </p>
        <Button type="button" variant="primary" size="md" onClick={onFallbackTo2D} className="mt-5">
          Buka Denah 2D
        </Button>
      </div>
    );
  }

  const povDisabled = !activePovTransform;
  const focusgroupAttrs = { focusgroup: "toolbar wrap" } as Record<string, string>;

  return (
    <div
      ref={containerRef}
      className="arena-3d-container flex w-full min-w-0 max-w-full flex-col overflow-hidden border border-border bg-bg-elevated"
    >
      {/* Accessible 3D Camera Controls Toolbar (modern-web-guidance `toolbar`) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-2.5">
        <div
          ref={toolbarRef}
          role="toolbar"
          aria-label="Kontrol kamera arena 3D"
          aria-controls="pulse-arena-3d-canvas"
          className="flex flex-wrap items-center gap-1.5"
          {...focusgroupAttrs}
        >
          <div
            role="group"
            aria-label="Preset sudut kamera"
            className="flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              aria-pressed={cameraMode === "overview" || cameraMode === "section"}
              onClick={() => {
                setCameraMode(activeSectionId ? "section" : "overview");
                setPoseVersion((v) => v + 1);
                setToolbarStatus("Kamera beralih ke tampilan Arena 360 derajat.");
              }}
              className="pulse-toolbar-btn inline-flex min-h-9 min-w-9 cursor-pointer items-center gap-1.5 border border-border bg-bg px-3 font-mono text-[11px] uppercase tracking-wider text-fg-muted transition-colors hover:border-fg/50 hover:text-fg aria-pressed:border-accent-lime aria-pressed:bg-accent-lime aria-pressed:font-bold aria-pressed:text-fg-on-accent"
            >
              <Orbit className="h-3.5 w-3.5" aria-hidden="true" />
              Arena 360°
            </button>

            <button
              type="button"
              aria-pressed={cameraMode === "stage"}
              onClick={() => {
                setCameraMode("stage");
                setPoseVersion((v) => v + 1);
                setToolbarStatus("Kamera beralih ke sudut pandang dari panggung.");
              }}
              className="pulse-toolbar-btn inline-flex min-h-9 min-w-9 cursor-pointer items-center gap-1.5 border border-border bg-bg px-3 font-mono text-[11px] uppercase tracking-wider text-fg-muted transition-colors hover:border-fg/50 hover:text-fg aria-pressed:border-accent-violet aria-pressed:bg-accent-violet aria-pressed:font-bold aria-pressed:text-fg"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Dari Panggung
            </button>

            <button
              type="button"
              aria-pressed={cameraMode === "pov"}
              aria-disabled={povDisabled ? "true" : undefined}
              title={
                povDisabled
                  ? "Pilih minimal 1 kursi untuk melihat sudut pandang dari kursi Anda"
                  : "Lihat pandangan langsung dari kursi terpilih menuju panggung"
              }
              onClick={() => {
                if (povDisabled) {
                  setToolbarStatus("Pilih minimal satu kursi terlebih dahulu untuk mode POV.");
                  return;
                }
                setCameraMode("pov");
                setPoseVersion((v) => v + 1);
                setToolbarStatus(
                  `Mode POV aktif di kursi ${activePovTransform.seat.sectionName} ${activePovTransform.seat.row}${activePovTransform.seat.number}.`,
                );
              }}
              className={`pulse-toolbar-btn inline-flex min-h-9 min-w-9 items-center gap-1.5 border px-3 font-mono text-[11px] uppercase tracking-wider transition-colors aria-pressed:border-accent-pink aria-pressed:bg-accent-pink aria-pressed:font-bold aria-pressed:text-fg ${
                povDisabled
                  ? "cursor-not-allowed border-border bg-bg/50 text-fg-muted/50"
                  : "cursor-pointer border-border bg-bg text-fg-muted hover:border-accent-pink hover:text-fg"
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              POV Kursi
            </button>
          </div>

          <span
            role="separator"
            aria-orientation="vertical"
            className="mx-1 hidden h-6 border-l border-border sm:inline-block"
          />

          <button
            type="button"
            title="Reset posisi kamera"
            onClick={() => {
              setCameraMode("overview");
              setPoseVersion((v) => v + 1);
              setToolbarStatus("Posisi kamera 3D direset ke tampilan awal.");
            }}
            className="inline-flex min-h-9 min-w-9 cursor-pointer items-center gap-1.5 border border-border bg-bg px-3 font-mono text-[11px] uppercase tracking-wider text-fg hover:border-accent-lime hover:text-accent-lime"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>

        <span className="font-mono text-[11px] uppercase tracking-wider text-fg-muted">
          {transforms.length.toLocaleString("id-ID")} KURSI 3D ·{" "}
          <strong className="text-accent-lime">R3F WEBGL</strong>
        </span>
      </div>

      {/* Live region outside toolbar for screen-reader confirmation */}
      <p role="status" className="visually-hidden">
        {toolbarStatus}
      </p>

      {/* 3D Canvas Viewport */}
      <div
        id="pulse-arena-3d-canvas"
        className="relative h-[56dvh] min-h-[420px] w-full overflow-hidden bg-bg"
        style={{ contain: "layout style paint" }}
      >
        <WebglErrorBoundary onFallback={onFallbackTo2D}>
          <Canvas
            frameloop={isPaused ? "never" : "always"}
            dpr={lowTier ? [1, 1] : [1, Math.min(maxDpr, 1.75)]}
            camera={{ fov: 46, near: 0.2, far: 180, position: [26, 24, 32] }}
            gl={{
              antialias: !lowTier,
              powerPreference: "high-performance",
              alpha: false,
            }}
          >
            <color attach="background" args={[palette.bg]} />
            <fog attach="fog" args={[palette.bg, 42, 118]} />

            <ambientLight intensity={0.75} color={palette.fg} />
            <directionalLight position={[18, 32, 22]} intensity={1.15} color={palette.fg} />
            <pointLight position={[0, 12, -16]} intensity={55} distance={56} color={palette.lime} />
            <pointLight
              position={[-15, 10, -14]}
              intensity={42}
              distance={48}
              color={palette.violet}
            />
            <pointLight
              position={[15, 10, -14]}
              intensity={42}
              distance={48}
              color={palette.pink}
            />

            <ArenaStage3D
              tiers={tiers}
              activeSectionId={activeSectionId}
              lowTier={lowTier}
              reducedMotion={reducedMotion}
              palette={palette}
            />

            <InstancedSeats3D
              transforms={transforms}
              selectedSeatIds={selectedSeatIds}
              focusedSeatId={focusedSeatId}
              hoveredSeatId={hoveredSeatId}
              activeSectionId={activeSectionId}
              palette={palette}
              onHoverSeat={setHoveredSeatId}
              onClickSeat={(seatId) => {
                onFocusSeat(seatId);
                onToggleSeat(seatId);
              }}
            />

            <CameraRig3D
              pose={cameraPose}
              poseVersion={poseVersion}
              mode={cameraMode}
              reducedMotion={reducedMotion}
            />
          </Canvas>
        </WebglErrorBoundary>

        {/* Top-left floating seat inspector / POV sightline telemetry HUD */}
        {cameraMode === "pov" && activePovTransform ? (
          <div className="pointer-events-none absolute left-3 top-3 border border-accent-pink/70 bg-bg/90 px-4 py-2.5 font-mono text-xs backdrop-blur-md">
            <p className="flex items-center gap-1.5 font-bold uppercase tracking-widest text-accent-pink">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              POV DARI KURSI ANDA
            </p>
            <p className="mt-1 font-bold text-fg">
              {activePovTransform.seat.sectionName} · Baris {activePovTransform.seat.row} Kursi{" "}
              {activePovTransform.seat.number}
            </p>
            <p className="mt-0.5 text-[11px] text-accent-lime">
              Jarak ke panggung ≈ {estimateStageDistanceMeters(activePovTransform)} m · Elevasi +
              {activePovTransform.y.toFixed(1)} m
            </p>
          </div>
        ) : inspectSeat ? (
          <div className="pointer-events-none absolute left-3 top-3 border border-border bg-bg/92 px-3.5 py-2 font-mono text-xs backdrop-blur-md">
            <p className="font-bold uppercase text-accent-lime">{inspectSeat.seat.sectionName}</p>
            <p className="mt-0.5 text-fg">
              Baris {inspectSeat.seat.row} · Kursi {inspectSeat.seat.number} ·{" "}
              <span>{statusLabel(inspectSeat.seat)}</span>
            </p>
            <p className="mt-0.5 text-fg-muted">
              {formatRupiah(inspectSeat.seat.price)} · ≈ {estimateStageDistanceMeters(inspectSeat)}{" "}
              m dari stage
            </p>
          </div>
        ) : (
          <div className="pointer-events-none absolute left-3 top-3 hidden items-center gap-2 border border-border bg-bg/85 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-fg-muted backdrop-blur-sm sm:inline-flex">
            <Compass className="h-3.5 w-3.5 text-accent-lime" aria-hidden="true" />
            Drag untuk putar 360° · Scroll untuk zoom · Klik kursi langsung di 3D
          </div>
        )}

        {/* Quick exit POV button overlay */}
        {cameraMode === "pov" ? (
          <div className="absolute bottom-3 right-3">
            <button
              type="button"
              onClick={() => {
                setCameraMode("overview");
                setPoseVersion((v) => v + 1);
              }}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-accent-lime bg-bg/92 px-4 font-mono text-xs font-bold uppercase tracking-wider text-accent-lime backdrop-blur-md hover:bg-accent-lime hover:text-fg-on-accent"
            >
              <Orbit className="h-3.5 w-3.5" aria-hidden="true" />
              Keluar POV
            </button>
          </div>
        ) : null}
      </div>

      {/* Color-blind-safe Legend */}
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-border px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-fg-muted">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-3.5 w-3.5 border border-accent-lime bg-seat-available" />
            Tersedia
          </span>
          <span className="inline-flex items-center gap-2 text-accent-lime">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center bg-accent-lime text-[9px] font-bold text-fg-on-accent">
              ✓
            </span>
            Pilihan Anda (+ Suar Neon)
          </span>
          <span className="inline-flex items-center gap-2 text-warning">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center bg-seat-held text-[10px] font-bold text-fg-on-accent">
              –
            </span>
            Dipegang Lainnya
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center border border-border bg-seat-sold text-[9px] text-fg-muted">
              ×
            </span>
            Terjual
          </span>
        </div>
        <span className="text-[10px] text-fg-muted">
          Klik ikon mata pada kartu kursi terpilih untuk POV langsung
        </span>
      </div>
    </div>
  );
}
