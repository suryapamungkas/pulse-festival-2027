"use client";

import * as React from "react";
import {
  formatRupiah,
  type Category,
  type CinemaShowtimeSeatDto,
  type SeatViewingComfort,
} from "@pulse/shared";

const CATEGORY_LABELS: Record<Category, string> = {
  regular: "Reguler",
  sweetbox: "Sweetbox",
  premiere: "Premiere",
  wheelchair: "Kursi Roda",
};

function resolveStatusLabel(seat: CinemaShowtimeSeatDto, isSelected: boolean): string {
  if (isSelected) return "Dipilih";
  if (seat.status === "available") return "Tersedia";
  if (seat.status === "locked") return "Dikunci orang lain";
  if (seat.status === "sold") return "Terjual";
  return "Nonaktif";
}

function comfortBadgeClass(label: SeatViewingComfort["label"]): string {
  if (label === "Nyaman") return "border-accent-lime/60 bg-accent-lime/15 text-accent-lime";
  if (label === "Dekat layar") return "border-warning/60 bg-warning/15 text-warning";
  return "border-border bg-surface text-fg-muted";
}

interface SeatTooltipProps {
  seat: CinemaShowtimeSeatDto;
  isSelected: boolean;
  distanceToScreen: number;
  comfort: SeatViewingComfort;
  variant?: "overlay" | "bar";
}

/**
 * Unified seat inspection tooltip used in BOTH 3D Studio and 2D Kursi (PRD FR-06):
 * Shows category, row, number, status, tariff, distance to screen (m), and viewing comfort.
 */
export function SeatTooltip({
  seat,
  isSelected,
  distanceToScreen,
  comfort,
  variant = "overlay",
}: SeatTooltipProps) {
  const statusLabel = resolveStatusLabel(seat, isSelected);
  const priceSuffix = seat.category === "sweetbox" ? " / pasang" : "";

  if (variant === "bar") {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="cinema-seat-tooltip"
        className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border border-border bg-bg px-3.5 py-2 font-mono text-xs"
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-bold uppercase text-accent-lime">
            {CATEGORY_LABELS[seat.category]}
            {seat.pairId ? ` (${seat.pairId})` : ""}
          </span>
          <span className="text-fg">
            Baris {seat.row} · Kursi {seat.number}
          </span>
          <span className="border border-border bg-bg-elevated px-1.5 py-0.5 text-[10px] uppercase text-fg">
            {statusLabel}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          <span className="font-bold text-fg">
            {formatRupiah(seat.displayPrice)}
            {priceSuffix}
          </span>
          <span className="text-fg-muted">
            Jarak {distanceToScreen} m · {comfort.viewingAngleDeg}°
          </span>
          <span
            className={`border px-1.5 py-0.5 text-[10px] uppercase ${comfortBadgeClass(comfort.label)}`}
          >
            {comfort.label}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="cinema-seat-tooltip"
      className="pointer-events-none absolute left-3 top-3 border border-border bg-bg/92 px-3.5 py-2.5 font-mono text-xs backdrop-blur-md"
    >
      <div className="flex items-center gap-2">
        <p className="font-bold uppercase text-accent-lime">
          {CATEGORY_LABELS[seat.category]}
          {seat.pairId ? ` (${seat.pairId})` : ""}
        </p>
        <span
          className={`border px-1.5 py-0.5 text-[10px] uppercase ${comfortBadgeClass(comfort.label)}`}
        >
          {comfort.label}
        </span>
      </div>
      <p className="mt-1 text-fg">
        Baris {seat.row} · Kursi {seat.number} · <span className="uppercase">{statusLabel}</span>
      </p>
      <p className="mt-0.5 text-fg-muted">
        {formatRupiah(seat.displayPrice)}
        {priceSuffix} · Jarak {distanceToScreen} m · Sudut {comfort.viewingAngleDeg}°
      </p>
    </div>
  );
}
