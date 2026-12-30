"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowRight,
  ChevronUp,
  Eye,
  ShieldAlert,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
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
 * Responsive Cinema Booking Summary (PRD Sections 9, 10 & AC-13):
 * - Desktop (lg+): sticky right-hand summary panel.
 * - Mobile (360px+): compact fixed bottom dock + native <dialog> bottom sheet (modern-web-guidance)
 *   with >=44px touch targets, scroll containment, Esc/backdrop light-dismiss, and full seat breakdown.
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
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const dialogRef = React.useRef<HTMLDialogElement>(null);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (sheetOpen && !dialog.open) {
      dialog.showModal();
    } else if (!sheetOpen && dialog.open) {
      dialog.close();
    }
  }, [sheetOpen]);

  // Light-dismiss outside-click fallback for browsers without native dialog `closedby="any"` (Safari)
  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => setSheetOpen(false);
    dialog.addEventListener("close", handleClose);

    if ("closedBy" in HTMLDialogElement.prototype) {
      return () => {
        dialog.removeEventListener("close", handleClose);
      };
    }

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  const handleMobileCheckoutClick = () => {
    if (selectedCount > 0 && needsAgeCheck && !ageConfirmed && !sheetOpen) {
      setSheetOpen(true);
    }
    onCheckout();
  };

  const renderSummaryBody = (isMobileSheet: boolean) => (
    <>
      <div className="mt-4 min-h-28">
        {entries.length === 0 ? (
          <div className="flex h-28 flex-col items-center justify-center border border-dashed border-border p-4 text-center">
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
                className="flex items-center justify-between gap-2 border border-border bg-bg px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-bold uppercase text-fg">
                    {entry.label}
                  </p>
                  <p className="font-mono text-[11px] text-accent-lime">
                    {formatRupiah(entry.price)} ·{" "}
                    <span className="text-fg-muted">{entry.subLabel}</span>
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (isMobileSheet) setSheetOpen(false);
                      onOpenPov(entry.seatId);
                    }}
                    title={`Cek pandangan kursi ${entry.label}`}
                    aria-label={`Lihat pandangan kursi dari ${entry.label}`}
                    className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center border border-border text-fg-muted hover:border-accent-pink hover:text-accent-pink"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveSeat(entry.seatId)}
                    aria-label={`Batalkan ${entry.label}`}
                    className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center font-mono text-sm text-fg-muted hover:text-danger"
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
        <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-2.5 border border-accent-pink/50 bg-accent-pink/10 p-3 text-xs text-fg">
          <input
            type="checkbox"
            checked={ageConfirmed}
            onChange={(e) => onAgeConfirmedChange(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-accent-pink"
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
          className="mt-4 min-h-12 w-full"
        >
          Lanjut ke checkout
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </>
  );

  const closedByAttrs = { closedby: "any" } as Record<string, string>;

  return (
    <>
      {/* Desktop Sticky Sidebar (lg+) */}
      <aside className="hidden min-w-0 lg:col-span-4 lg:block">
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
                className="inline-flex min-h-11 cursor-pointer items-center gap-1 border border-border px-3 font-mono text-[11px] uppercase text-fg-muted hover:border-danger hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Hapus
              </button>
            ) : null}
          </div>

          {renderSummaryBody(false)}
        </div>
      </aside>

      {/* Mobile Fixed Bottom Dock (< lg, starting at 360px, all touch targets >= 44px) */}
      <div
        data-testid="mobile-bottom-sheet-dock"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg-elevated/95 px-3 py-2.5 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2.5">
          <button
            type="button"
            data-testid="mobile-bottom-sheet-trigger"
            aria-haspopup="dialog"
            aria-expanded={sheetOpen}
            onClick={() => setSheetOpen(true)}
            className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 border border-border bg-bg px-3 py-1.5 text-left"
          >
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                {selectedCount} / {maxSeats} KURSI
              </p>
              <p className="truncate font-mono text-sm font-bold text-accent-lime">
                {selectedCount === 0 ? "Pilih kursi" : formatRupiah(estimatedTotal)}
              </p>
            </div>
            <ChevronUp className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
          </button>

          <Button
            type="button"
            variant="primary"
            size="md"
            loading={submitting}
            disabled={selectedCount === 0 || submitting}
            onClick={handleMobileCheckoutClick}
            className="min-h-11 shrink-0 px-4"
          >
            Checkout
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Mobile Native Modal Bottom Sheet (<dialog>) */}
      <dialog
        ref={dialogRef}
        aria-labelledby="mobile-summary-title"
        data-testid="mobile-bottom-sheet-dialog"
        className="pulse-bottom-sheet"
        {...closedByAttrs}
      >
        <div className="p-4 pb-6">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-accent-lime">
                RINGKASAN KURSI
              </p>
              <h1 id="mobile-summary-title" className="font-display text-2xl uppercase text-fg">
                {selectedCount} / {maxSeats} KURSI
              </h1>
            </div>
            <div className="flex items-center gap-1.5">
              {selectedCount > 0 ? (
                <button
                  type="button"
                  onClick={onClear}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1 border border-border px-3 font-mono text-[11px] uppercase text-fg-muted hover:border-danger hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Hapus
                </button>
              ) : null}
              <button
                type="button"
                aria-label="Tutup ringkasan kursi"
                onClick={() => setSheetOpen(false)}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center border border-border text-fg hover:border-accent-lime hover:text-accent-lime"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {renderSummaryBody(true)}
        </div>
      </dialog>
    </>
  );
}
