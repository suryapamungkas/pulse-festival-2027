"use client";

import * as React from "react";
import { CheckCircle2, Maximize2, QrCode, RotateCw, ShieldCheck } from "lucide-react";
import {
  formatRupiah,
  formatWibDate,
  formatWibDateTime,
  formatWibTime,
  type TicketItem,
  type TicketQrResponse,
} from "@pulse/shared";
import { apiFetch } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";

interface TicketCardProps {
  ticket: TicketItem;
}

// 3D flip ticket card with holographic shimmer on front face + clean high-contrast QR on back face (A11)
// Fullscreen high-brightness scan dialog + hides active QR for checked-in tickets (AGENTS.md 7.5 AC)
export function TicketCard({ ticket }: TicketCardProps) {
  const [flipped, setFlipped] = React.useState(false);
  const [qrDataUrl, setQrDataUrl] = React.useState<string | null>(null);
  const [qrToken, setQrToken] = React.useState<string | null>(null);
  const [loadingQr, setLoadingQr] = React.useState(false);
  const [fullscreenOpen, setFullscreenOpen] = React.useState(false);

  const isUsed = Boolean(ticket.checkedInAt);

  const loadQr = React.useCallback(async () => {
    if (isUsed || qrDataUrl) return;
    setLoadingQr(true);
    try {
      const [res, { default: QRCode }] = await Promise.all([
        apiFetch<TicketQrResponse>(`/tickets/${ticket.id}/qr`),
        import("qrcode"),
      ]);
      if (res.token) {
        setQrToken(res.token);
        const url = await QRCode.toDataURL(res.token, {
          width: 320,
          margin: 2,
          errorCorrectionLevel: "H",
          color: {
            dark: "#000000",
            light: "#FFFFFF",
          },
        });
        setQrDataUrl(url);
      }
    } finally {
      setLoadingQr(false);
    }
  }, [isUsed, qrDataUrl, ticket.id]);

  const handleFlip = async () => {
    if (isUsed) return;
    const next = !flipped;
    setFlipped(next);
    if (next && !qrDataUrl) {
      await loadQr();
    }
  };

  const handleOpenFullscreen = async () => {
    if (isUsed) return;
    if (!qrDataUrl) {
      await loadQr();
    }
    setFullscreenOpen(true);
  };

  return (
    <>
      <div className="ticket-scene">
        <div
          className="ticket-flipper relative min-h-[25rem] w-full"
          data-flipped={flipped && !isUsed ? "true" : "false"}
        >
          {/* FRONT FACE */}
          <article className="ticket-face absolute inset-0 flex flex-col justify-between overflow-hidden border border-border bg-bg-elevated p-6">
            {!isUsed ? (
              <div
                aria-hidden="true"
                className="holo-shimmer pointer-events-none absolute inset-0"
              />
            ) : null}

            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1.5"
              style={{ backgroundColor: isUsed ? "var(--fg-muted)" : ticket.sectionColor }}
            />

            <div className="relative z-10">
              <div className="flex items-start justify-between gap-2">
                <span className="border border-border bg-bg px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-widest text-accent-lime">
                  {ticket.sectionName}
                </span>
                {isUsed ? (
                  <span className="inline-flex items-center gap-1 border border-warning/60 bg-warning/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-warning">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    SUDAH DIGUNAKAN
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 border border-success/50 bg-success/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-success">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    AKTIF
                  </span>
                )}
              </div>

              <h3 className="mt-4 font-display text-3xl uppercase leading-none tracking-wide text-fg">
                {ticket.eventTitle}
              </h3>
              <p className="mt-1.5 font-mono text-xs text-fg-muted">{ticket.eventVenue}</p>

              <div className="mt-6 grid grid-cols-3 gap-2 border-y border-dashed border-border py-4 font-mono">
                <div>
                  <span className="block text-[10px] text-fg-muted">BARIS</span>
                  <strong className="text-2xl text-fg">{ticket.row}</strong>
                </div>
                <div>
                  <span className="block text-[10px] text-fg-muted">KURSI</span>
                  <strong className="text-2xl text-accent-lime">{ticket.number}</strong>
                </div>
                <div>
                  <span className="block text-[10px] text-fg-muted">HARGA</span>
                  <strong className="text-xs text-fg">{formatRupiah(ticket.priceAtBook)}</strong>
                </div>
              </div>

              <dl className="mt-4 space-y-1 font-mono text-xs">
                <div className="flex justify-between">
                  <dt className="text-fg-muted">PEMEGANG</dt>
                  <dd className="font-semibold text-fg">{ticket.holderName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-fg-muted">TANGGAL</dt>
                  <dd className="text-fg">{formatWibDate(ticket.eventStartAt)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-fg-muted">WAKTU</dt>
                  <dd className="text-fg">{formatWibTime(ticket.eventStartAt)}</dd>
                </div>
              </dl>
            </div>

            <div className="relative z-10 mt-5">
              {isUsed ? (
                <div className="border border-border bg-bg px-3.5 py-2.5 text-center font-mono text-[11px] text-fg-muted">
                  Check-in tercatat pada{" "}
                  <strong className="text-fg">{formatWibDateTime(ticket.checkedInAt!)}</strong>. QR
                  dinonaktifkan.
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleFlip}
                    className="flex-1"
                  >
                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                    Tampilkan QR
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleOpenFullscreen}
                    aria-label="Mode layar penuh untuk scan"
                  >
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
          </article>

          {/* BACK FACE — pure high-contrast QR without any shimmer/overlay (AGENTS.md 7.5 AC) */}
          {!isUsed ? (
            <div className="ticket-face ticket-face-back absolute inset-0 flex flex-col justify-between border border-accent-lime bg-bg-elevated p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold uppercase tracking-widest text-accent-lime">
                  QR CHECK-IN · {ticket.row}
                  {ticket.number}
                </span>
                <button
                  type="button"
                  onClick={handleFlip}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1 border border-border px-2.5 font-mono text-[11px] uppercase text-fg-muted hover:text-fg"
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Balik
                </button>
              </div>

              <div className="my-auto flex flex-col items-center justify-center">
                <div className="bg-fg p-3">
                  {loadingQr ? (
                    <div className="flex h-44 w-44 items-center justify-center font-mono text-xs text-fg-on-accent">
                      Memuat QR...
                    </div>
                  ) : qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`Kode QR tiket ${ticket.eventTitle} section ${ticket.sectionName} baris ${ticket.row} kursi ${ticket.number}`}
                      width={176}
                      height={176}
                      className="block h-44 w-44"
                    />
                  ) : null}
                </div>
                <p className="mt-2.5 font-mono text-[10px] uppercase tracking-widest text-fg-muted">
                  ID: {ticket.id.slice(-10).toUpperCase()} · HMAC-SHA256
                </p>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleOpenFullscreen}
                className="w-full"
              >
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                Mode Layar Penuh (Terang)
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Fullscreen High-Brightness QR Scan Mode */}
      <Dialog
        open={fullscreenOpen}
        onClose={() => setFullscreenOpen(false)}
        title={`QR Layar Penuh ${ticket.eventTitle}`}
        fullscreen
      >
        <div className="flex flex-col items-center text-center text-fg-on-accent">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.25em]">
            PULSE CINEMA · STUDIO CHECK-IN
          </p>
          <h2 className="mt-1 font-display text-4xl uppercase">{ticket.eventTitle}</h2>
          <p className="mt-1 font-mono text-sm font-bold">
            {ticket.sectionName} · BARIS {ticket.row} KURSI {ticket.number}
          </p>

          <div className="mt-6 border-4 border-fg-on-accent bg-fg p-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Kode QR layar penuh untuk ${ticket.row}${ticket.number}`}
                width={280}
                height={280}
                className="block h-64 w-64 sm:h-72 sm:w-72"
              />
            ) : null}
          </div>

          <p className="mt-4 font-mono text-xs">PEMEGANG: {ticket.holderName}</p>
          {qrToken ? (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(qrToken);
              }}
              className="mt-3 cursor-pointer border border-fg-on-accent/40 px-3 py-1.5 font-mono text-[11px] uppercase hover:bg-fg-on-accent hover:text-fg"
            >
              Salin Token QR (Untuk Tes Scanner)
            </button>
          ) : null}
        </div>
      </Dialog>
    </>
  );
}
