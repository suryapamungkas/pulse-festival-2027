"use client";

import * as React from "react";
import { Lock } from "lucide-react";
import {
  computeViewingComfort,
  formatRupiah,
  type Category,
  type CinemaShowtimeSeatDto,
  type StudioLayout,
} from "@pulse/shared";
import { SeatTooltip } from "./SeatTooltip";

interface SeatGrid2DProps {
  layout: StudioLayout;
  seats: CinemaShowtimeSeatDto[];
  selectedSeatIds: string[];
  hoveredSeatId: string | null;
  focusedSeatId: string | null;
  activeCategory: Category | "all";
  onToggleSeat: (seatId: string) => void;
  onFocusSeat: (seatId: string | null) => void;
  onHoverSeat: (seatId: string | null) => void;
}

const STATUS_TEXT: Record<string, string> = {
  selected: "dipilih",
  available: "tersedia",
  locked: "dikunci orang lain",
  sold: "terjual",
  disabled: "nonaktif",
};

const CATEGORY_TEXT: Record<Category, string> = {
  regular: "Reguler",
  sweetbox: "Sweetbox",
  premiere: "Premiere",
  wheelchair: "Kursi Roda",
};

/**
 * Accessible 2D Studio Seat Grid with roving tabindex and full keyboard navigation (PRD FR-10, AC-14):
 * - Single Tab stop enters the grid; ArrowUp/Down/Left/Right + Home/End move focus across all rows.
 * - Space or Enter selects/deselects seats; next Tab jumps directly to BookingSummary / Checkout.
 * - Every seat button has descriptive aria-label: "Baris C kursi 8, Reguler, tersedia, Rp 30.000".
 */
export function SeatGrid2D({
  layout,
  seats,
  selectedSeatIds,
  hoveredSeatId,
  focusedSeatId,
  activeCategory,
  onToggleSeat,
  onFocusSeat,
  onHoverSeat,
}: SeatGrid2DProps) {
  const seatByKey = React.useMemo(() => {
    const map = new Map<string, CinemaShowtimeSeatDto>();
    for (const s of seats) {
      map.set(s.seatKey, s);
    }
    return map;
  }, [seats]);

  const seatById = React.useMemo(() => {
    const map = new Map<string, CinemaShowtimeSeatDto>();
    for (const s of seats) {
      map.set(s.id, s);
    }
    return map;
  }, [seats]);

  const selectedSet = React.useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);
  const btnRefs = React.useRef<Map<string, HTMLButtonElement>>(new Map());
  const [srAnnouncement, setSrAnnouncement] = React.useState("");

  const rowsWithSeats = React.useMemo(() => {
    return layout.rows.map((row) => ({
      ...row,
      resolvedSeats: row.seats
        .map((ls) => seatByKey.get(ls.id))
        .filter((s): s is CinemaShowtimeSeatDto => Boolean(s)),
    }));
  }, [layout.rows, seatByKey]);

  // Roving tabindex anchor: single Tab stop for the entire 2D seat grid (AC-14)
  const rovingActiveId = React.useMemo(() => {
    if (focusedSeatId && seatById.has(focusedSeatId)) return focusedSeatId;
    const firstAvailable = seats.find((s) => s.status === "available");
    return firstAvailable?.id ?? seats[0]?.id ?? null;
  }, [focusedSeatId, seatById, seats]);

  const inspectedSeat = React.useMemo(() => {
    const targetId = hoveredSeatId ?? focusedSeatId;
    if (!targetId) return null;
    const seat = seatById.get(targetId);
    if (!seat) return null;
    const z = layout.firstRowDistance + seat.indexFromScreen * layout.rowPitch;
    const distanceToScreen = Number(Math.hypot(seat.x, z).toFixed(2));
    const comfort = computeViewingComfort(layout.screen.width, distanceToScreen);
    return { seat, distanceToScreen, comfort };
  }, [hoveredSeatId, focusedSeatId, seatById, layout]);

  const focusSeatButton = (seat: CinemaShowtimeSeatDto | undefined) => {
    if (!seat) return;
    onFocusSeat(seat.id);
    btnRefs.current.get(seat.id)?.focus();
  };

  const handleKeyNavigation = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    rowIdx: number,
    colIdx: number,
  ) => {
    const currentRow = rowsWithSeats[rowIdx];
    if (!currentRow) return;

    if (e.key === "Home") {
      e.preventDefault();
      focusSeatButton(currentRow.resolvedSeats[0]);
      return;
    }
    if (e.key === "End") {
      e.preventDefault();
      focusSeatButton(currentRow.resolvedSeats[currentRow.resolvedSeats.length - 1]);
      return;
    }

    let nextRow = rowIdx;
    let nextCol = colIdx;

    if (e.key === "ArrowRight") nextCol += 1;
    else if (e.key === "ArrowLeft") nextCol -= 1;
    else if (e.key === "ArrowDown") nextRow += 1;
    else if (e.key === "ArrowUp") nextRow -= 1;
    else return;

    e.preventDefault();
    const targetRow = rowsWithSeats[nextRow];
    if (!targetRow || targetRow.resolvedSeats.length === 0) return;

    const clampedCol = Math.max(0, Math.min(nextCol, targetRow.resolvedSeats.length - 1));
    focusSeatButton(targetRow.resolvedSeats[clampedCol]);
  };

  const handleSeatClick = (seat: CinemaShowtimeSeatDto, wasSelected: boolean) => {
    onFocusSeat(seat.id);
    onToggleSeat(seat.id);
    if (seat.status === "available" || wasSelected) {
      setSrAnnouncement(
        wasSelected
          ? `Baris ${seat.row} kursi ${seat.number} dibatalkan.`
          : `Baris ${seat.row} kursi ${seat.number} dipilih.`,
      );
    }
  };

  return (
    <div className="border border-border bg-bg-elevated p-3 sm:p-5">
      {/* Live FR-06 seat tooltip bar on hover or keyboard focus */}
      {inspectedSeat ? (
        <SeatTooltip
          variant="bar"
          seat={inspectedSeat.seat}
          isSelected={selectedSet.has(inspectedSeat.seat.id)}
          distanceToScreen={inspectedSeat.distanceToScreen}
          comfort={inspectedSeat.comfort}
        />
      ) : (
        <div className="mb-4 flex items-center justify-between border border-dashed border-border bg-bg/60 px-3.5 py-2 font-mono text-[11px] text-fg-muted">
          <span>
            Arahkan kursor atau fokus keyboard ke kursi untuk melihat harga, jarak layar, dan
            kenyamanan pandang.
          </span>
        </div>
      )}

      <p role="status" aria-live="polite" className="visually-hidden">
        {srAnnouncement}
      </p>

      {/* Screen bar */}
      <div className="mx-auto mb-5 max-w-2xl text-center">
        <div className="mx-auto h-2 w-4/5 bg-accent-lime/70 shadow-[0_6px_24px_var(--glow-lime)]" />
        <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.25em] text-fg-muted">
          LAYAR BIOSKOP ({layout.screen.width} m · 2,39:1)
        </p>
      </div>

      {/* Bounded horizontally scrollable seat grid (zero page-level horizontal scroll at 360px) */}
      <div
        role="grid"
        aria-label="Denah kursi 2D studio bioskop"
        className="max-w-full overflow-x-auto pb-2"
      >
        <div className="mx-auto flex min-w-max flex-col gap-2">
          {rowsWithSeats.map((row, rowIdx) => {
            const half = Math.ceil(row.resolvedSeats.length / 2);
            return (
              <div
                key={row.label}
                role="row"
                aria-label={`Baris ${row.label}`}
                className="flex items-center justify-center gap-2"
              >
                <span className="w-5 shrink-0 text-right font-mono text-xs font-bold text-fg-muted">
                  {row.label}
                </span>

                <div className="flex items-center gap-1.5">
                  {row.resolvedSeats.map((seat, colIdx) => {
                    const isSelected = selectedSet.has(seat.id);
                    const isDimmed =
                      activeCategory !== "all" && seat.category !== activeCategory && !isSelected;
                    const statusKey = isSelected ? "selected" : seat.status;
                    const priceText =
                      seat.category === "sweetbox"
                        ? `${formatRupiah(seat.displayPrice)} per pasang`
                        : formatRupiah(seat.displayPrice);

                    const ariaLabel = `Baris ${seat.row} kursi ${seat.number}, ${CATEGORY_TEXT[seat.category]}, ${STATUS_TEXT[statusKey]}, ${priceText}`;
                    const showAisleGap = row.resolvedSeats.length > 2 && colIdx === half;

                    let visualClass =
                      "border-fg/40 bg-surface text-fg hover:border-accent-lime hover:text-accent-lime";
                    if (isSelected) {
                      visualClass = "border-accent-lime bg-accent-lime font-bold text-fg-on-accent";
                    } else if (seat.status === "locked") {
                      visualClass =
                        "border-warning/60 bg-seat-held/20 text-warning cursor-not-allowed";
                    } else if (seat.status === "sold") {
                      visualClass =
                        "border-border bg-seat-sold text-fg-muted/60 cursor-not-allowed";
                    } else if (seat.status === "disabled") {
                      visualClass =
                        "border-dashed border-border bg-bg/50 text-fg-muted/40 opacity-50 cursor-not-allowed";
                    } else if (seat.category === "wheelchair") {
                      visualClass =
                        "border-accent-cyan bg-accent-cyan/15 text-accent-cyan hover:bg-accent-cyan/25";
                    } else if (seat.category === "sweetbox") {
                      visualClass =
                        "border-accent-pink/70 bg-accent-pink/15 text-fg hover:border-accent-pink";
                    } else if (seat.category === "premiere") {
                      visualClass = "border-warning/60 bg-surface text-fg hover:border-accent-lime";
                    }

                    return (
                      <React.Fragment key={seat.id}>
                        {showAisleGap ? (
                          <span aria-hidden="true" className="inline-block w-5 shrink-0 sm:w-6" />
                        ) : null}
                        <span role="gridcell">
                          <button
                            ref={(node) => {
                              if (node) btnRefs.current.set(seat.id, node);
                              else btnRefs.current.delete(seat.id);
                            }}
                            type="button"
                            tabIndex={seat.id === rovingActiveId ? 0 : -1}
                            aria-label={ariaLabel}
                            aria-pressed={isSelected}
                            aria-disabled={seat.status !== "available" && !isSelected}
                            onFocus={() => onFocusSeat(seat.id)}
                            onMouseEnter={() => onHoverSeat(seat.id)}
                            onMouseLeave={() => onHoverSeat(null)}
                            onKeyDown={(e) => handleKeyNavigation(e, rowIdx, colIdx)}
                            onClick={() => handleSeatClick(seat, isSelected)}
                            className={`inline-flex h-9 min-w-9 cursor-pointer items-center justify-center border font-mono text-[10px] transition-colors sm:h-8 sm:min-w-8 ${visualClass} ${
                              isDimmed ? "opacity-35" : ""
                            }`}
                          >
                            {isSelected ? (
                              "✓"
                            ) : seat.status === "locked" ? (
                              <Lock className="h-3 w-3" aria-hidden="true" />
                            ) : seat.status === "sold" ? (
                              "×"
                            ) : seat.status === "disabled" ? (
                              "–"
                            ) : seat.category === "wheelchair" ? (
                              "♿"
                            ) : (
                              seat.number
                            )}
                          </button>
                        </span>
                      </React.Fragment>
                    );
                  })}
                </div>

                <span className="w-5 shrink-0 text-left font-mono text-xs font-bold text-fg-muted">
                  {row.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <p className="mt-4 border-t border-border pt-3 font-mono text-[11px] text-fg-muted">
        Navigasi keyboard: gunakan Panah / Home / End untuk berpindah kursi, Spasi atau Enter untuk
        memilih, lalu Tab untuk langsung menuju ringkasan & checkout.
      </p>
    </div>
  );
}
