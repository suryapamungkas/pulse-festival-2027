"use client";

import * as React from "react";
import { Maximize2, Minus, Plus, RotateCcw } from "lucide-react";
import { formatRupiah, SEAT_STATUS, type SeatMapItem, type SectionSummary } from "@pulse/shared";

interface SeatMapCanvasProps {
  seats: SeatMapItem[];
  sections: SectionSummary[];
  selectedSeatIds: string[];
  focusedSeatId: string | null;
  activeSectionId: string | null;
  onToggleSeat: (seatId: string) => void;
  onFocusSeat: (seatId: string | null) => void;
}

const WORLD_WIDTH = 1200;
const WORLD_HEIGHT = 960;
const MIN_ZOOM = 1;
const MAX_ZOOM = 8;

interface ViewTransform {
  scale: number;
  tx: number;
  ty: number;
}

function resolveCssTokens() {
  const styles = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  return {
    bg: read("--bg", "#0a0a0f"),
    elevated: read("--bg-elevated", "#14141c"),
    border: read("--border", "#2a2a3a"),
    fg: read("--fg", "#f5f5f7"),
    fgOnAccent: read("--fg-on-accent", "#0a0a0f"),
    available: read("--seat-available", "#3b3b52"),
    selected: read("--accent-lime", "#c6ff3d"),
    held: read("--seat-held", "#fbbf24"),
    sold: read("--seat-sold", "#15151d"),
  };
}

// High-performance 60fps Canvas Seat Map for 2,000+ seats (AGENTS.md 7.3)
// - Single event delegation on canvas container (zero per-seat DOM nodes)
// - Transform matrix zoom (1x-8x) & drag/pinch pan rendered strictly inside rAF (A07)
// - Color-blind-safe icons drawn per seat state (dot / checkmark / bar / cross)
// - Spatial keyboard arrow navigation + Enter/Space toggle + rich screen reader aria-live announcements
export function SeatMapCanvas({
  seats,
  sections,
  selectedSeatIds,
  focusedSeatId,
  activeSectionId,
  onToggleSeat,
  onFocusSeat,
}: SeatMapCanvasProps) {
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const transformRef = React.useRef<ViewTransform>({ scale: 1, tx: 0, ty: 0 });
  const targetTransformRef = React.useRef<ViewTransform>({ scale: 1, tx: 0, ty: 0 });
  const hoveredSeatIdRef = React.useRef<string | null>(null);
  const needsDrawRef = React.useRef<boolean>(true);
  const dragRef = React.useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origTx: number;
    origTy: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, origTx: 0, origTy: 0 });
  const pointersRef = React.useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = React.useRef<{ dist: number; scale: number } | null>(null);

  const [zoomReadout, setZoomReadout] = React.useState(1);
  const [hoveredSeat, setHoveredSeat] = React.useState<SeatMapItem | null>(null);

  const selectedSet = React.useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  const seatBounds = React.useMemo(() => {
    if (seats.length === 0) {
      return { minX: 0, maxX: WORLD_WIDTH, minY: 0, maxY: WORLD_HEIGHT };
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < seats.length; i++) {
      const s = seats[i]!;
      if (s.x < minX) minX = s.x;
      if (s.x > maxX) maxX = s.x;
      if (s.y < minY) minY = s.y;
      if (s.y > maxY) maxY = s.y;
    }
    return {
      minX: Math.max(0, minX - 40),
      maxX: Math.min(WORLD_WIDTH, maxX + 40),
      minY: Math.max(0, minY - 60),
      maxY: Math.min(WORLD_HEIGHT, maxY + 40),
    };
  }, [seats]);

  const fitViewToSeats = React.useCallback(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const width = wrapper.clientWidth || 800;
    const height = wrapper.clientHeight || 520;

    const spanW = Math.max(200, seatBounds.maxX - seatBounds.minX);
    const spanH = Math.max(200, seatBounds.maxY - seatBounds.minY);
    const baseFit = Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT);

    if (!activeSectionId) {
      targetTransformRef.current = { scale: 1, tx: 0, ty: 0 };
      setZoomReadout(1);
      needsDrawRef.current = true;
      return;
    }

    const desiredScale = Math.min(
      MAX_ZOOM,
      Math.max(
        MIN_ZOOM,
        Math.min((width * 0.88) / (spanW * baseFit), (height * 0.82) / (spanH * baseFit)),
      ),
    );
    const centerX = (seatBounds.minX + seatBounds.maxX) / 2;
    const centerY = (seatBounds.minY + seatBounds.maxY) / 2;

    const worldOriginX = (width - WORLD_WIDTH * baseFit) / 2;
    const worldOriginY = (height - WORLD_HEIGHT * baseFit) / 2;

    const screenCenterX = worldOriginX + centerX * baseFit;
    const screenCenterY = worldOriginY + centerY * baseFit;

    targetTransformRef.current = {
      scale: desiredScale,
      tx: width / 2 - screenCenterX * desiredScale,
      ty: height / 2 - screenCenterY * desiredScale,
    };
    setZoomReadout(Number(desiredScale.toFixed(1)));
    needsDrawRef.current = true;
  }, [seatBounds, activeSectionId]);

  React.useEffect(() => {
    fitViewToSeats();
  }, [fitViewToSeats]);

  React.useEffect(() => {
    needsDrawRef.current = true;
  }, [seats, selectedSet, focusedSeatId]);

  const screenToWorld = React.useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { wx: 0, wy: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;

    const baseFit = Math.min(rect.width / WORLD_WIDTH, rect.height / WORLD_HEIGHT);
    const offsetX = (rect.width - WORLD_WIDTH * baseFit) / 2;
    const offsetY = (rect.height - WORLD_HEIGHT * baseFit) / 2;

    const t = transformRef.current;
    const unzoomedX = (sx - t.tx) / t.scale;
    const unzoomedY = (sy - t.ty) / t.scale;

    return {
      wx: (unzoomedX - offsetX) / baseFit,
      wy: (unzoomedY - offsetY) / baseFit,
    };
  }, []);

  const findNearestSeat = React.useCallback(
    (wx: number, wy: number): SeatMapItem | null => {
      const hitRadius = activeSectionId ? 10.5 : 8.5;
      const maxDistSq = hitRadius * hitRadius;
      let best: SeatMapItem | null = null;
      let bestDistSq = maxDistSq;

      for (let i = 0; i < seats.length; i++) {
        const s = seats[i]!;
        const dx = s.x - wx;
        const dy = s.y - wy;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = s;
        }
      }
      return best;
    },
    [seats, activeSectionId],
  );

  // Main rAF render loop with idle skip so zero CPU is wasted when static
  React.useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const tokens = resolveCssTokens();
    let rafId = 0;

    const syncCanvasSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = wrapper.clientWidth || 800;
      const h = wrapper.clientHeight || 520;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      needsDrawRef.current = true;
    };

    syncCanvasSize();
    const resizeObserver = new ResizeObserver(syncCanvasSize);
    resizeObserver.observe(wrapper);

    const draw = () => {
      rafId = requestAnimationFrame(draw);

      const curr = transformRef.current;
      const target = targetTransformRef.current;
      const dScale = target.scale - curr.scale;
      const dTx = target.tx - curr.tx;
      const dTy = target.ty - curr.ty;

      const animating = Math.abs(dScale) > 0.002 || Math.abs(dTx) > 0.25 || Math.abs(dTy) > 0.25;

      if (animating) {
        curr.scale += dScale * 0.22;
        curr.tx += dTx * 0.22;
        curr.ty += dTy * 0.22;
        needsDrawRef.current = true;
      } else if (dScale !== 0 || dTx !== 0 || dTy !== 0) {
        curr.scale = target.scale;
        curr.tx = target.tx;
        curr.ty = target.ty;
        needsDrawRef.current = true;
      }

      if (!needsDrawRef.current) return;
      needsDrawRef.current = false;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = tokens.bg;
      ctx.fillRect(0, 0, w, h);

      const baseFit = Math.min(w / WORLD_WIDTH, h / WORLD_HEIGHT);
      const offsetX = (w - WORLD_WIDTH * baseFit) / 2;
      const offsetY = (h - WORLD_HEIGHT * baseFit) / 2;

      ctx.translate(curr.tx, curr.ty);
      ctx.scale(curr.scale, curr.scale);
      ctx.translate(offsetX, offsetY);
      ctx.scale(baseFit, baseFit);

      // Draw Stage Monolith header
      ctx.fillStyle = tokens.elevated;
      ctx.strokeStyle = tokens.selected;
      ctx.lineWidth = 2;
      ctx.fillRect(280, 32, 640, 86);
      ctx.strokeRect(280, 32, 640, 86);

      ctx.fillStyle = tokens.selected;
      ctx.font = "bold 24px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("MAIN MONOLITH STAGE", 600, 75);

      // Section labels
      ctx.font = "bold 13px monospace";
      ctx.fillStyle = tokens.fg;
      const sectionLabelPositions: Record<string, { x: number; y: number }> = {
        "VIP MONOLITH": { x: 600, y: 152 },
        "FESTIVAL PIT A": { x: 320, y: 334 },
        "FESTIVAL PIT B": { x: 880, y: 334 },
        "TRIBUN NEON": { x: 600, y: 652 },
      };
      for (let i = 0; i < sections.length; i++) {
        const sec = sections[i]!;
        if (activeSectionId && sec.id !== activeSectionId) continue;
        const pos = sectionLabelPositions[sec.name];
        if (pos) {
          ctx.fillStyle = sec.color;
          ctx.fillText(sec.name, pos.x, pos.y);
        }
      }

      const seatRadius = 5.4;
      const showSymbols = curr.scale * baseFit >= 1.15;

      for (let i = 0; i < seats.length; i++) {
        const seat = seats[i]!;
        const isSelected = selectedSet.has(seat.id);
        const isFocused = focusedSeatId === seat.id;
        const isHovered = hoveredSeatIdRef.current === seat.id;

        if (isSelected) {
          ctx.fillStyle = tokens.selected;
        } else if (seat.status === SEAT_STATUS.HELD) {
          ctx.fillStyle = tokens.held;
        } else if (seat.status === SEAT_STATUS.SOLD || seat.status === SEAT_STATUS.BLOCKED) {
          ctx.fillStyle = tokens.sold;
        } else {
          ctx.fillStyle = tokens.available;
        }

        const r = isSelected || isHovered || isFocused ? seatRadius * 1.18 : seatRadius;
        ctx.beginPath();
        ctx.roundRect(seat.x - r, seat.y - r, r * 2, r * 2, 2);
        ctx.fill();

        // Section accent border for available seats & clear stroke for sold/focused
        if (isFocused) {
          ctx.strokeStyle = tokens.fg;
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (seat.status === SEAT_STATUS.AVAILABLE && !isSelected) {
          ctx.strokeStyle = seat.sectionColor;
          ctx.lineWidth = isHovered ? 1.8 : 0.9;
          ctx.stroke();
        } else if (seat.status === SEAT_STATUS.SOLD) {
          ctx.strokeStyle = tokens.border;
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }

        // Non-color status glyphs for color-blind accessibility (AGENTS.md 5.2)
        if (showSymbols || isSelected) {
          ctx.lineWidth = 1.4;
          if (isSelected) {
            // Checkmark
            ctx.strokeStyle = tokens.fgOnAccent;
            ctx.beginPath();
            ctx.moveTo(seat.x - 2.6, seat.y);
            ctx.lineTo(seat.x - 0.6, seat.y + 2.2);
            ctx.lineTo(seat.x + 2.8, seat.y - 2.2);
            ctx.stroke();
          } else if (seat.status === SEAT_STATUS.HELD) {
            // Horizontal hold bar
            ctx.strokeStyle = tokens.fgOnAccent;
            ctx.beginPath();
            ctx.moveTo(seat.x - 2.6, seat.y);
            ctx.lineTo(seat.x + 2.6, seat.y);
            ctx.stroke();
          } else if (seat.status === SEAT_STATUS.SOLD || seat.status === SEAT_STATUS.BLOCKED) {
            // X cross
            ctx.strokeStyle = tokens.border;
            ctx.beginPath();
            ctx.moveTo(seat.x - 2.2, seat.y - 2.2);
            ctx.lineTo(seat.x + 2.2, seat.y + 2.2);
            ctx.moveTo(seat.x + 2.2, seat.y - 2.2);
            ctx.lineTo(seat.x - 2.2, seat.y + 2.2);
            ctx.stroke();
          }
        }
      }

      ctx.restore();
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
  }, [seats, sections, selectedSet, focusedSeatId, activeSectionId]);

  const zoomAtPoint = (factor: number, clientX?: number, clientY?: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = clientX !== undefined ? clientX - rect.left : rect.width / 2;
    const py = clientY !== undefined ? clientY - rect.top : rect.height / 2;

    const target = targetTransformRef.current;
    const nextScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, target.scale * factor));
    const ratio = nextScale / target.scale;

    targetTransformRef.current = {
      scale: nextScale,
      tx: px - (px - target.tx) * ratio,
      ty: py - (py - target.ty) * ratio,
    };
    setZoomReadout(Number(nextScale.toFixed(1)));
    needsDrawRef.current = true;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.22 : 0.82;
    zoomAtPoint(factor, e.clientX, e.clientY);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      pinchStartRef.current = { dist, scale: targetTransformRef.current.scale };
      dragRef.current.active = false;
      return;
    }

    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origTx: targetTransformRef.current.tx,
      origTy: targetTransformRef.current.ty,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      const midX = (pts[0]!.x + pts[1]!.x) / 2;
      const midY = (pts[0]!.y + pts[1]!.y) / 2;
      const desired =
        pinchStartRef.current.scale * (dist / Math.max(pinchStartRef.current.dist, 1));
      const factor = desired / targetTransformRef.current.scale;
      zoomAtPoint(factor, midX, midY);
      return;
    }

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 4) {
        dragRef.current.moved = true;
      }
      targetTransformRef.current = {
        ...targetTransformRef.current,
        tx: dragRef.current.origTx + dx,
        ty: dragRef.current.origTy + dy,
      };
      needsDrawRef.current = true;
      return;
    }

    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    const hit = findNearestSeat(wx, wy);
    const nextHoverId = hit?.id ?? null;
    if (nextHoverId !== hoveredSeatIdRef.current) {
      hoveredSeatIdRef.current = nextHoverId;
      setHoveredSeat(hit);
      needsDrawRef.current = true;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }

    if (dragRef.current.active && !dragRef.current.moved) {
      const { wx, wy } = screenToWorld(e.clientX, e.clientY);
      const hit = findNearestSeat(wx, wy);
      if (hit) {
        onFocusSeat(hit.id);
        onToggleSeat(hit.id);
      }
    }
    dragRef.current.active = false;
  };

  // Spatial arrow-key navigation + Enter/Space toggle (AGENTS.md 7.3)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (seats.length === 0) return;

    if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      zoomAtPoint(1.3);
      return;
    }
    if (e.key === "-") {
      e.preventDefault();
      zoomAtPoint(0.75);
      return;
    }

    const currentSeat =
      seats.find((s) => s.id === focusedSeatId) ??
      seats.find((s) => s.status === SEAT_STATUS.AVAILABLE) ??
      seats[0]!;

    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onFocusSeat(currentSeat.id);
      onToggleSeat(currentSeat.id);
      return;
    }

    const dirMap: Record<string, { dx: number; dy: number }> = {
      ArrowRight: { dx: 1, dy: 0 },
      ArrowLeft: { dx: -1, dy: 0 },
      ArrowDown: { dx: 0, dy: 1 },
      ArrowUp: { dx: 0, dy: -1 },
    };

    const dir = dirMap[e.key];
    if (!dir) return;

    e.preventDefault();
    let best: SeatMapItem | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < seats.length; i++) {
      const cand = seats[i]!;
      if (cand.id === currentSeat.id) continue;
      const vx = cand.x - currentSeat.x;
      const vy = cand.y - currentSeat.y;
      const primary = dir.dx !== 0 ? vx * dir.dx : vy * dir.dy;
      if (primary <= 1) continue;
      const ortho = dir.dx !== 0 ? Math.abs(vy) : Math.abs(vx);
      const score = primary + ortho * 3.5;
      if (score < bestScore) {
        bestScore = score;
        best = cand;
      }
    }

    if (best) {
      onFocusSeat(best.id);
    }
  };

  const focusedSeat = React.useMemo(
    () => seats.find((s) => s.id === focusedSeatId) ?? null,
    [seats, focusedSeatId],
  );

  const inspectSeat = hoveredSeat ?? focusedSeat;
  const statusLabelId = (seat: SeatMapItem) => {
    if (selectedSet.has(seat.id)) return "terpilih";
    if (seat.status === SEAT_STATUS.AVAILABLE) return "tersedia";
    if (seat.status === SEAT_STATUS.HELD) return "sedang dipegang pengguna lain";
    return "terjual";
  };

  const srAnnouncement = focusedSeat
    ? `Section ${focusedSeat.sectionName}, baris ${focusedSeat.row}, kursi ${focusedSeat.number}, ${statusLabelId(focusedSeat)}, ${formatRupiah(focusedSeat.price)}`
    : "Gunakan tombol panah untuk berpindah kursi, Enter atau Spasi untuk memilih.";

  return (
    <div className="flex flex-col border border-border bg-bg-elevated">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="font-mono text-xs uppercase tracking-wider text-fg-muted">
          MENAMPILKAN <strong className="text-fg">{seats.length.toLocaleString("id-ID")}</strong>{" "}
          KURSI · ZOOM <strong className="text-accent-lime">{zoomReadout}×</strong>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => zoomAtPoint(0.75)}
            aria-label="Perkecil denah"
            className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center border border-border bg-bg text-fg hover:border-accent-lime hover:text-accent-lime"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => zoomAtPoint(1.33)}
            aria-label="Perbesar denah"
            className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center border border-border bg-bg text-fg hover:border-accent-lime hover:text-accent-lime"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={fitViewToSeats}
            aria-label="Reset zoom denah"
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 border border-border bg-bg px-3 font-mono text-[11px] uppercase tracking-wider text-fg hover:border-accent-lime hover:text-accent-lime"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* Interactive Canvas Viewport */}
      <div
        ref={wrapperRef}
        tabIndex={0}
        role="application"
        aria-label="Denah kursi interaktif. Gunakan tombol panah untuk berpindah kursi dan Enter atau Spasi untuk memilih."
        onKeyDown={handleKeyDown}
        className="relative h-[54dvh] min-h-[380px] w-full overflow-hidden bg-bg focus-visible:outline-2 focus-visible:outline-accent-lime"
        style={{ contain: "layout style paint" }}
      >
        <canvas
          ref={canvasRef}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="block h-full w-full cursor-grab touch-none active:cursor-grabbing"
        />

        {/* Screen-reader live seat announcement (AGENTS.md 7.3 AC) */}
        <div aria-live="polite" className="visually-hidden">
          {srAnnouncement}
        </div>

        {/* Floating inspector pill */}
        {inspectSeat ? (
          <div className="pointer-events-none absolute left-3 top-3 border border-border bg-bg/92 px-3.5 py-2 font-mono text-xs backdrop-blur-sm">
            <p className="font-bold uppercase text-accent-lime">{inspectSeat.sectionName}</p>
            <p className="mt-0.5 text-fg">
              Baris {inspectSeat.row} · Kursi {inspectSeat.number} ·{" "}
              <span className="uppercase">{statusLabelId(inspectSeat)}</span>
            </p>
            <p className="mt-0.5 text-fg-muted">{formatRupiah(inspectSeat.price)}</p>
          </div>
        ) : (
          <div className="pointer-events-none absolute left-3 top-3 hidden items-center gap-2 border border-border bg-bg/85 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-fg-muted sm:inline-flex">
            <Maximize2 className="h-3.5 w-3.5 text-accent-lime" aria-hidden="true" />
            Drag untuk geser · Scroll/Pinch untuk zoom · Panah + Enter untuk keyboard
          </div>
        )}
      </div>

      {/* Color-blind-safe Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-fg-muted">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-3.5 w-3.5 border border-accent-lime bg-seat-available" />
          Tersedia
        </span>
        <span className="inline-flex items-center gap-2 text-accent-lime">
          <span className="inline-flex h-3.5 w-3.5 items-center justify-center bg-accent-lime text-[9px] font-bold text-fg-on-accent">
            ✓
          </span>
          Pilihan Anda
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
    </div>
  );
}
