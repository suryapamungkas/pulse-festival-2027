"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Eye, Ticket, Trash2 } from "lucide-react";
import { formatRupiah, MAX_SEATS_PER_BOOKING, type SeatMapItem } from "@pulse/shared";
import { spring } from "@/lib/motion-tokens";
import { Button } from "@/components/ui/Button";

interface SeatSelectionSidebarProps {
  selectedSeats: SeatMapItem[];
  estimatedTotal: number;
  viewLevel: "sections" | "seats" | "3d";
  submitting: boolean;
  onClearSelection: () => void;
  onToggleSeat: (seatId: string) => void;
  onOpenSeatPov3D: (seatId: string) => void;
  onProceedToCheckout: () => void;
}

// Sticky selected seats summary with spring seat chips (A08) & quick POV 3D trigger
export function SeatSelectionSidebar({
  selectedSeats,
  estimatedTotal,
  viewLevel,
  submitting,
  onClearSelection,
  onToggleSeat,
  onOpenSeatPov3D,
  onProceedToCheckout,
}: SeatSelectionSidebarProps) {
  const latestSeat = selectedSeats[selectedSeats.length - 1];

  return (
    <aside className="min-w-0 lg:col-span-4">
      <div className="sticky top-24 border border-border bg-bg-elevated p-5">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-accent-lime">
              KURSI TERPILIH
            </p>
            <h2 className="font-display text-3xl uppercase tracking-wide text-fg">
              {selectedSeats.length} / {MAX_SEATS_PER_BOOKING} KURSI
            </h2>
          </div>
          {selectedSeats.length > 0 ? (
            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 border border-border px-2.5 font-mono text-[11px] uppercase text-fg-muted hover:border-danger hover:text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hapus
            </button>
          ) : null}
        </div>

        <div className="mt-4 min-h-36">
          {selectedSeats.length === 0 ? (
            <div className="flex h-36 flex-col items-center justify-center border border-dashed border-border p-4 text-center">
              <Ticket className="h-6 w-6 text-fg-muted" aria-hidden="true" />
              <p className="mt-2 font-mono text-xs text-fg-muted">
                Klik kursi pada denah untuk mulai memilih (maks {MAX_SEATS_PER_BOOKING} kursi).
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              <AnimatePresence mode="popLayout">
                {selectedSeats.map((seat) => (
                  <motion.li
                    key={seat.id}
                    layout
                    initial={{ opacity: 0, scale: 0.85, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.85, x: 20 }}
                    transition={spring.snappy}
                    className="flex items-center justify-between border border-border bg-bg px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 shrink-0"
                        style={{ backgroundColor: seat.sectionColor }}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-mono text-xs font-bold uppercase text-fg">
                          {seat.sectionName} · {seat.row}
                          {seat.number}
                        </p>
                        <p className="font-mono text-[11px] text-accent-lime">
                          {formatRupiah(seat.price)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenSeatPov3D(seat.id)}
                        title={`Lihat POV 3D dari kursi ${seat.row}${seat.number}`}
                        aria-label={`Lihat sudut pandang 3D dari kursi ${seat.sectionName} baris ${seat.row} nomor ${seat.number}`}
                        className="inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center border border-border text-fg-muted transition-colors hover:border-accent-pink hover:text-accent-pink"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSeat(seat.id)}
                        aria-label={`Lepas kursi ${seat.sectionName} baris ${seat.row} nomor ${seat.number}`}
                        className="min-h-8 min-w-8 cursor-pointer font-mono text-xs text-fg-muted hover:text-danger"
                      >
                        ×
                      </button>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </div>

        <div className="mt-5 border-t border-border pt-4">
          <div className="flex items-baseline justify-between">
            <span className="font-mono text-xs uppercase tracking-widest text-fg-muted">
              ESTIMASI TOTAL
            </span>
            <span className="font-mono text-2xl font-bold text-accent-lime">
              {formatRupiah(estimatedTotal)}
            </span>
          </div>
          <p className="mt-1 font-mono text-[11px] text-fg-muted">
            Total final divalidasi ulang di server saat kursi dikunci.
          </p>

          {latestSeat && viewLevel !== "3d" ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenSeatPov3D(latestSeat.id)}
              className="mt-4 w-full border-accent-pink/60 text-accent-pink hover:border-accent-pink hover:bg-accent-pink/10 hover:text-accent-pink"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Lihat POV 3D dari Kursi ({latestSeat.row}
              {latestSeat.number})
            </Button>
          ) : null}

          <Button
            type="button"
            variant="primary"
            size="lg"
            loading={submitting}
            disabled={selectedSeats.length === 0 || submitting}
            onClick={onProceedToCheckout}
            className="mt-3 w-full"
          >
            Lanjut ke Checkout
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </aside>
  );
}
