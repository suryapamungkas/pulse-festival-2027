"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  ShieldCheck,
  Ticket,
  XCircle,
} from "lucide-react";
import {
  BOOKING_STATUS,
  DEFAULT_HOLD_TTL_SECONDS,
  formatRupiah,
  formatWibDateTime,
  type BookingDetail,
  type PayBookingResponse,
} from "@pulse/shared";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { duration, ease } from "@/lib/motion-tokens";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";

declare global {
  interface Window {
    snap?: {
      pay: (
        token: string,
        callbacks: {
          onSuccess?: () => void;
          onPending?: () => void;
          onError?: () => void;
          onClose?: () => void;
        },
      ) => void;
    };
  }
}

function loadMidtransSnapScript(): Promise<void> {
  if (typeof window === "undefined" || window.snap) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.getElementById("midtrans-snap-js");
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.id = "midtrans-snap-js";
    script.src = "https://app.sandbox.midtrans.com/snap/snap.js";
    script.setAttribute(
      "data-client-key",
      process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ?? "SB-Mid-client-xxxx",
    );
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Gagal memuat Midtrans Snap."));
    document.body.appendChild(script);
  });
}

// Animated SVG stroke-dashoffset hold countdown ring synced strictly to server expiresAt (A10)
function HoldTimerRing({
  remainingSeconds,
  totalSeconds,
}: {
  remainingSeconds: number;
  totalSeconds: number;
}) {
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0, Math.min(1, remainingSeconds / Math.max(1, totalSeconds)));
  const dashOffset = circumference * (1 - progress);
  const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
  const secs = String(remainingSeconds % 60).padStart(2, "0");
  const urgent = remainingSeconds <= 90;

  return (
    <div className="flex items-center gap-4 border border-border bg-bg p-4">
      <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
        <svg className="h-20 w-20 -rotate-90" viewBox="0 0 76 76" aria-hidden="true">
          <circle cx="38" cy="38" r={radius} fill="none" stroke="var(--border)" strokeWidth="5" />
          <circle
            cx="38"
            cy="38"
            r={radius}
            fill="none"
            stroke={urgent ? "var(--danger)" : "var(--accent-lime)"}
            strokeWidth="5"
            strokeLinecap="square"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: "stroke-dashoffset 0.9s linear" }}
          />
        </svg>
        <span
          className={`absolute font-mono text-sm font-bold ${
            urgent ? "text-danger" : "text-accent-lime"
          }`}
        >
          {mins}:{secs}
        </span>
      </div>

      <div>
        <p className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-fg-muted">
          <Clock className="h-3.5 w-3.5 text-accent-lime" aria-hidden="true" />
          SISA WAKTU HOLD KURSI
        </p>
        <p className="mt-1 text-sm text-fg">
          {urgent
            ? "Segera selesaikan pembayaran sebelum kursi otomatis dilepas!"
            : "Kursi terkunci eksklusif untuk Anda selama timer berjalan."}
        </p>
      </div>
    </div>
  );
}

const STEPS = ["Ringkasan", "Data Pemesan", "Pembayaran", "Konfirmasi"];

export default function CheckoutPage() {
  const params = useParams<{ bookingId: string }>();
  const bookingId = params.bookingId;
  const router = useRouter();

  const user = useAuthStore((s) => s.user);
  const authInitialized = useAuthStore((s) => s.initialized);
  const pushToast = useToastStore((s) => s.push);

  const [booking, setBooking] = React.useState<BookingDetail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = React.useState<number>(DEFAULT_HOLD_TTL_SECONDS);
  const [paying, setPaying] = React.useState(false);
  const [cancelling, setCancelling] = React.useState(false);
  const [pollingPaid, setPollingPaid] = React.useState(false);
  const [sandboxModal, setSandboxModal] = React.useState<PayBookingResponse | null>(null);
  const [simulating, setSimulating] = React.useState(false);

  const serverOffsetRef = React.useRef<number>(0);
  const idempotencyKeyRef = React.useRef<string>(
    `idem-${bookingId}-${Math.random().toString(36).slice(2, 10)}`,
  );

  const fetchBooking = React.useCallback(async () => {
    try {
      const data = await apiFetch<BookingDetail>(`/bookings/${bookingId}`);
      serverOffsetRef.current = Date.parse(data.serverTime) - Date.now();
      const rem = Math.max(
        0,
        Math.ceil((Date.parse(data.expiresAt) - (Date.now() + serverOffsetRef.current)) / 1000),
      );
      setBooking(data);
      setRemainingSeconds(data.status === BOOKING_STATUS.PENDING ? rem : 0);
      setErrorMsg(null);
      return data;
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "UNAUTHENTICATED") {
        router.push(`/login?redirect=${encodeURIComponent(`/checkout/${bookingId}`)}`);
        return null;
      }
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat data checkout.");
      return null;
    } finally {
      setLoading(false);
    }
  }, [bookingId, router]);

  React.useEffect(() => {
    if (!authInitialized) return;
    if (!user) {
      router.push(`/login?redirect=${encodeURIComponent(`/checkout/${bookingId}`)}`);
      return;
    }
    void fetchBooking();
  }, [authInitialized, user, bookingId, fetchBooking, router]);

  // Server-synchronized countdown tick; redirect on expiry (AGENTS.md 7.4 AC)
  React.useEffect(() => {
    if (!booking || booking.status !== BOOKING_STATUS.PENDING) return;

    const expiresMs = Date.parse(booking.expiresAt);
    const tick = () => {
      const serverNow = Date.now() + serverOffsetRef.current;
      const rem = Math.max(0, Math.ceil((expiresMs - serverNow) / 1000));
      setRemainingSeconds(rem);
      if (rem <= 0) {
        pushToast({
          variant: "warning",
          title: "Waktu hold kursi telah habis",
          description: "Kursi dikembalikan ke denah. Silakan pilih kursi kembali.",
        });
        router.push(`/events/${booking.eventSlug}/seats`);
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [booking, pushToast, router]);

  // Poll booking status until PAID after payment initiated (AGENTS.md 7.4 AC)
  React.useEffect(() => {
    if (!pollingPaid || !booking || booking.status !== BOOKING_STATUS.PENDING) return;
    const poll = setInterval(async () => {
      const latest = await fetchBooking();
      if (latest && latest.status === BOOKING_STATUS.PAID) {
        setPollingPaid(false);
        pushToast({
          variant: "success",
          title: "Pembayaran terverifikasi!",
          description: "Tiket QR Anda telah terbit.",
        });
      }
    }, 2000);
    return () => clearInterval(poll);
  }, [pollingPaid, booking, fetchBooking, pushToast]);

  const handlePay = async () => {
    if (!booking || paying) return;
    setPaying(true);
    try {
      const payRes = await apiFetch<PayBookingResponse>(`/bookings/${booking.id}/pay`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKeyRef.current },
      });

      if (payRes.sandboxSimulated) {
        setSandboxModal(payRes);
        setPollingPaid(true);
        return;
      }

      await loadMidtransSnapScript();
      setPollingPaid(true);
      window.snap?.pay(payRes.snapToken, {
        onSuccess: () => {
          void fetchBooking();
        },
        onPending: () => {
          pushToast({
            variant: "info",
            title: "Menunggu konfirmasi pembayaran",
            description: "Status tiket akan diperbarui otomatis begitu Midtrans mengonfirmasi.",
          });
        },
        onError: () => {
          pushToast({
            variant: "error",
            title: "Pembayaran gagal",
            description: "Anda dapat mencoba membayar ulang selama timer hold masih berjalan.",
          });
        },
        onClose: () => {
          // Closing popup NEVER releases hold while timer is still valid (AGENTS.md 7.4 AC)
          pushToast({
            variant: "info",
            title: "Popup pembayaran ditutup",
            description: "Kursi Anda tetap terkunci selama timer hold masih aktif.",
          });
        },
      });
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Gagal memulai pembayaran",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
      });
    } finally {
      setPaying(false);
    }
  };

  const handleSandboxOutcome = async (outcome: "settlement" | "deny") => {
    if (!booking) return;
    setSimulating(true);
    try {
      await apiFetch(`/bookings/${booking.id}/pay/sandbox-simulate`, {
        method: "POST",
        body: { outcome },
      });
      setSandboxModal(null);
      const updated = await fetchBooking();
      if (updated?.status === BOOKING_STATUS.PAID) {
        setPollingPaid(false);
        pushToast({
          variant: "success",
          title: "Pembayaran Sandbox Lunas!",
          description: "Webhook SHA-512 terverifikasi dan tiket QR telah diterbitkan.",
        });
      } else if (outcome === "deny") {
        setPollingPaid(false);
        pushToast({
          variant: "error",
          title: "Pembayaran ditolak",
          description: "Kursi dilepas kembali ke denah.",
        });
      }
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Simulasi gagal",
        description: err instanceof Error ? err.message : "Kesalahan webhook sandbox.",
      });
    } finally {
      setSimulating(false);
    }
  };

  const handleCancelBooking = async () => {
    if (!booking || cancelling) return;
    setCancelling(true);
    try {
      await apiFetch(`/bookings/${booking.id}`, { method: "DELETE" });
      pushToast({
        variant: "info",
        title: "Booking dibatalkan",
        description: "Kursi telah dilepas kembali.",
      });
      router.push(`/events/${booking.eventSlug}/seats`);
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Gagal membatalkan booking",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
      });
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center font-mono text-xs uppercase tracking-widest text-fg-muted">
        Memuat detail checkout...
      </div>
    );
  }

  if (errorMsg || !booking) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <XCircle className="mx-auto h-10 w-10 text-danger" aria-hidden="true" />
        <h1 className="mt-4 font-display text-4xl uppercase text-fg">CHECKOUT TIDAK TERSEDIA</h1>
        <p className="mt-2 text-sm text-fg-muted">{errorMsg ?? "Booking tidak ditemukan."}</p>
        <Link
          href="/events/pulse-festival-2027/seats"
          className="mt-6 inline-flex min-h-11 items-center border border-accent-lime bg-accent-lime px-6 font-mono text-xs font-bold uppercase tracking-widest text-fg-on-accent"
        >
          Kembali ke Denah Kursi
        </Link>
      </div>
    );
  }

  const currentStep =
    booking.status === BOOKING_STATUS.PAID ? 3 : pollingPaid || booking.payment ? 2 : 1;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Stepper */}
      <ol aria-label="Tahapan checkout" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STEPS.map((label, idx) => {
          const done = idx < currentStep;
          const active = idx === currentStep;
          return (
            <li
              key={label}
              className={`border px-3.5 py-2.5 font-mono text-xs uppercase tracking-wider ${
                active
                  ? "border-accent-lime bg-accent-lime/15 text-accent-lime font-bold"
                  : done
                    ? "border-success/50 bg-success/10 text-success"
                    : "border-border bg-bg-elevated text-fg-muted"
              }`}
            >
              0{idx + 1}. {label}
            </li>
          );
        })}
      </ol>

      {booking.status === BOOKING_STATUS.PAID ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: duration.base, ease: ease.outExpo }}
          className="mt-8 border border-success bg-bg-elevated p-8 text-center"
        >
          <CheckCircle2 className="mx-auto h-14 w-14 text-success" aria-hidden="true" />
          <h1 className="mt-4 font-display text-5xl uppercase tracking-wide text-fg">
            TIKET ANDA SUDAH TERBIT!
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm text-fg-muted">
            Pembayaran sebesar <strong className="text-fg">{formatRupiah(booking.total)}</strong>{" "}
            untuk <strong>{booking.eventTitle}</strong> telah terverifikasi. Tiket QR bertanda
            tangan kriptografi siap digunakan di gerbang venue.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/account/tickets"
              className="inline-flex min-h-12 items-center gap-2 border border-accent-lime bg-accent-lime px-7 font-mono text-xs font-bold uppercase tracking-widest text-fg-on-accent"
            >
              <Ticket className="h-4 w-4" aria-hidden="true" />
              Buka Tiket Saya (QR)
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-12 items-center border border-border px-6 font-mono text-xs uppercase tracking-widest text-fg hover:border-fg"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </motion.div>
      ) : booking.status !== BOOKING_STATUS.PENDING ? (
        <div className="mt-8 border border-danger/50 bg-bg-elevated p-8 text-center">
          <AlertTriangle className="mx-auto h-12 w-12 text-warning" aria-hidden="true" />
          <h1 className="mt-4 font-display text-4xl uppercase text-fg">BOOKING {booking.status}</h1>
          <p className="mt-2 text-sm text-fg-muted">
            Sesi hold kursi sudah berakhir atau dibatalkan. Silakan pilih kursi kembali di denah.
          </p>
          <Link
            href={`/events/${booking.eventSlug}/seats`}
            className="mt-6 inline-flex min-h-11 items-center border border-accent-lime bg-accent-lime px-6 font-mono text-xs font-bold uppercase tracking-widest text-fg-on-accent"
          >
            Pilih Kursi Lagi
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          {/* Left column: Hold timer + Buyer info + Seat breakdown */}
          <div className="space-y-6 lg:col-span-7">
            <HoldTimerRing
              remainingSeconds={remainingSeconds}
              totalSeconds={DEFAULT_HOLD_TTL_SECONDS}
            />

            <section className="border border-border bg-bg-elevated p-6">
              <h1 className="font-display text-3xl uppercase tracking-wide text-fg">
                RINGKASAN PESANAN
              </h1>
              <p className="mt-1 font-mono text-xs uppercase tracking-wider text-fg-muted">
                {booking.eventTitle} · {booking.eventVenue} ·{" "}
                {formatWibDateTime(booking.eventStartAt)}
              </p>

              <ul className="mt-5 divide-y divide-border border-y border-border">
                {booking.seats.map((seat) => (
                  <li key={seat.id} className="flex items-center justify-between py-3.5">
                    <div className="flex items-center gap-3">
                      <span
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ backgroundColor: seat.sectionColor }}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-mono text-sm font-bold uppercase text-fg">
                          {seat.sectionName} · Baris {seat.row} Kursi {seat.number}
                        </p>
                        <p className="font-mono text-[11px] text-fg-muted">
                          Harga dibekukan saat booking
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-bold text-accent-lime">
                      {formatRupiah(seat.priceAtBook)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="border border-border bg-bg-elevated p-6">
              <h2 className="font-display text-2xl uppercase tracking-wide text-fg">
                DATA PEMESAN
              </h2>
              <dl className="mt-4 grid gap-3 sm:grid-cols-2 font-mono text-xs">
                <div className="border border-border bg-bg p-3.5">
                  <dt className="text-fg-muted">NAMA PEMEGANG</dt>
                  <dd className="mt-1 text-sm font-semibold text-fg">{user?.name}</dd>
                </div>
                <div className="border border-border bg-bg p-3.5">
                  <dt className="text-fg-muted">EMAIL TIKET</dt>
                  <dd className="mt-1 text-sm font-semibold text-fg">{user?.email}</dd>
                </div>
              </dl>
            </section>
          </div>

          {/* Right column: Payment box */}
          <aside className="lg:col-span-5">
            <div className="sticky top-24 border border-border bg-bg-elevated p-6">
              <p className="font-mono text-xs uppercase tracking-widest text-accent-lime">
                PEMBAYARAN MIDTRANS SANDBOX
              </p>
              <div className="mt-4 flex items-baseline justify-between border-b border-border pb-4">
                <span className="font-mono text-xs uppercase text-fg-muted">TOTAL BAYAR</span>
                <span className="font-mono text-3xl font-bold text-accent-lime">
                  {formatRupiah(booking.total)}
                </span>
              </div>

              <div className="mt-4 flex items-start gap-2.5 border border-border bg-bg p-3.5 text-xs text-fg-muted">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                <span>
                  Dilindungi Idempotency-Key & verifikasi webhook SHA-512. Menutup jendela
                  pembayaran tidak melepas hold kursi Anda.
                </span>
              </div>

              <Button
                type="button"
                variant="primary"
                size="lg"
                loading={paying}
                disabled={paying || remainingSeconds <= 0}
                onClick={handlePay}
                className="mt-5 w-full"
              >
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                Bayar Sekarang
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                loading={cancelling}
                disabled={cancelling}
                onClick={handleCancelBooking}
                className="mt-3 w-full text-danger hover:text-danger"
              >
                Batalkan & Lepas Kursi
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Midtrans Sandbox Interactive Payment Dialog (when using placeholder sandbox keys locally) */}
      <Dialog
        open={Boolean(sandboxModal)}
        onClose={() => {
          setSandboxModal(null);
          pushToast({
            variant: "info",
            title: "Popup pembayaran ditutup",
            description: "Kursi tetap terkunci selama timer hold masih berlaku.",
          });
        }}
        title="Midtrans Snap Sandbox"
        description="Kunci sandbox lokal terdeteksi. Simulasikan notifikasi webhook bertanda tangan SHA-512 langsung ke backend."
      >
        {sandboxModal ? (
          <div className="space-y-4">
            <div className="border border-border bg-bg p-4 font-mono text-xs">
              <div className="flex justify-between">
                <span className="text-fg-muted">ORDER ID</span>
                <span className="text-fg">{sandboxModal.orderId}</span>
              </div>
              <div className="mt-2 flex justify-between">
                <span className="text-fg-muted">NOMINAL</span>
                <span className="font-bold text-accent-lime">
                  {formatRupiah(sandboxModal.grossAmount)}
                </span>
              </div>
              <div className="mt-2 flex justify-between">
                <span className="text-fg-muted">SNAP TOKEN</span>
                <span className="truncate max-w-44 text-fg-muted">{sandboxModal.snapToken}</span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <Button
                type="button"
                variant="primary"
                size="lg"
                loading={simulating}
                onClick={() => handleSandboxOutcome("settlement")}
                className="w-full"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Selesaikan Pembayaran (Settlement)
              </Button>
              <Button
                type="button"
                variant="danger"
                size="md"
                disabled={simulating}
                onClick={() => handleSandboxOutcome("deny")}
                className="w-full"
              >
                Simulasikan Pembayaran Ditolak (Deny)
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
