"use client";

import * as React from "react";
import { AlertTriangle, ArrowRight, Eye, ShieldAlert, Ticket, Trash2 } from "lucide-react";
import { formatRupiah, type AgeRating, type Category } from "@pulse/shared";
import { Button } from "@/components/ui/Button";

export interface CinemaSummaryEntry {
  key: string;
  seatId: string;
  label: string;
  subLabel: string;
  price: number;
  category: Category;
}

interface BookingSummaryProps {
  selectedCount: number;
  maxSeats: number;
  entries: CinemaSummaryEntry[];
  estimatedTotal: number;
  serviceFee: number;
  needsAgeCheck: boolean;
  ageRating: AgeRating;
  ageConfirmed: boolean;
  strandedSeatKeys: string[];
  submitting: boolean;
  onAgeConfirmedChange: (checked: boolean) => void;
  onClear: () => void;
  onOpenPov: (seatId: string) => void;
  onRemoveSeat: (seatId: string) => void;
  onCheckout: () => void;
}

/**
 * Sticky Booking Summary panel (PRD Sections 9 & 10):
 * - Displays grouped seats (including Sweetbox pairs), empty copy, optional stranded-seat warning (FR-14),
 *   age confirmation gate for 17+/21+ films (FR-02 / AC-08), and authoritative total.
 */
export function BookingSummary({
  selectedCount,
  maxSeats,
  entries,
  estimatedTotal,
  serviceFee,
  needsAgeCheck,
  ageRating,
  ageConfirmed,
  strandedSeatKeys,
  submitting,
  onAgeConfirmedChange,
  onClear,
  onOpenPov,
  onRemoveSeat,
  onCheckout,
}: BookingSummaryProps) {
  return (
    <aside className="min-w-0 lg:col-span-4">
      <div className="sticky top-24 border border-border bg-bg-elevated p-5">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-accent-lime">
              RINGKASAN KURSI
            </p>
            <h2 className="font-display text-3xl uppercase tracking-wide text-fg">
              {selectedCount} / {maxSeats} KURSI
            </h2>
          </div>
          {selectedCount > 0 ? (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-border px-2.5 font-mono text-[11px] uppercase text-fg-muted hover:border-danger hover:text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hapus
            </button>
          ) : null}
        </div>

        <div className="mt-4 min-h-32">
          {entries.length === 0 ? (
            <div className="flex h-32 flex-col items-center justify-center border border-dashed border-border p-4 text-center">
              <Ticket className="h-6 w-6 text-fg-muted" aria-hidden="true" />
              <p className="mt-2 font-mono text-xs text-fg-muted">
                Pilih kursi di denah untuk melihat harga.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {entries.map((entry) => (
                <li
                  key={entry.key}
                  className="flex items-center justify-between border border-border bg-bg px-3 py-2.5"
                >
                  <div>
                    <p className="font-mono text-xs font-bold uppercase text-fg">{entry.label}</p>
                    <p className="font-mono text-[11px] text-accent-lime">
                      {formatRupiah(entry.price)} ·{" "}
                      <span className="text-fg-muted">{entry.subLabel}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onOpenPov(entry.seatId)}
                      title={`Cek pandangan kursi ${entry.label}`}
                      aria-label={`Lihat pandangan kursi dari ${entry.label}`}
                      className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center border border-border text-fg-muted hover:border-accent-pink hover:text-accent-pink"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveSeat(entry.seatId)}
                      aria-label={`Batalkan ${entry.label}`}
                      className="min-h-9 min-w-9 cursor-pointer font-mono text-xs text-fg-muted hover:text-danger"
                    >
                      ×
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Optional FR-14 stranded single-seat advisory (default OFF, non-blocking) */}
        {strandedSeatKeys.length > 0 ? (
          <div
            role="status"
            data-testid="stranded-seat-warning"
            className="mt-4 flex items-start gap-2.5 border border-warning/60 bg-warning/10 p-3 text-xs text-fg"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <span>
              <strong className="font-mono uppercase text-warning">Kursi Terjepit: </strong>
              Pilihan Anda menyisakan 1 kursi kosong terjepit ({strandedSeatKeys.join(", ")}).
              Pertimbangkan menggeser 1 kursi bila memungkinkan.
            </span>
          </div>
        ) : null}

        {needsAgeCheck ? (
          <label className="mt-4 flex cursor-pointer items-start gap-2.5 border border-accent-pink/50 bg-accent-pink/10 p-3 text-xs text-fg">
            <input
              type="checkbox"
              checked={ageConfirmed}
              onChange={(e) => onAgeConfirmedChange(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-accent-pink"
            />
            <span>
              <span className="inline-flex items-center gap-1 font-mono font-bold uppercase text-accent-pink">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                Konfirmasi Usia {ageRating}
              </span>
              <span className="mt-0.5 block text-fg-muted">
                Saya memastikan seluruh penonton memenuhi batas usia LSF {ageRating}.
              </span>
            </span>
          </label>
        ) : null}

        <div className="mt-5 border-t border-border pt-4">
          <div className="flex items-baseline justify-between">
            <span className="font-mono text-xs uppercase tracking-widest text-fg-muted">TOTAL</span>
            <span className="font-mono text-2xl font-bold text-accent-lime">
              {formatRupiah(estimatedTotal)}
            </span>
          </div>
          <p className="mt-1 font-mono text-[11px] text-fg-muted">
            Biaya layanan {formatRupiah(serviceFee)} · Harga dihitung ulang di server saat kursi
            dikunci.
          </p>

          <Button
            type="button"
            variant="primary"
            size="lg"
            loading={submitting}
            disabled={selectedCount === 0 || submitting}
            onClick={onCheckout}
            className="mt-4 w-full"
          >
            Lanjut ke checkout
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </aside>
  );
}
