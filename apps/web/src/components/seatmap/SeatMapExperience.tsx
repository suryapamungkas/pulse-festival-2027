"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Eye,
  Grid2x2,
  Layers,
  Radio,
  Ticket,
  Trash2,
  WifiOff,
} from "lucide-react";
import {
  calculateSeatsTotal,
  formatRupiah,
  MAX_SEATS_PER_BOOKING,
  SEAT_STATUS,
  type BookingDetail,
  type EventSeatsSnapshot,
  type SectionSummary,
} from "@pulse/shared";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { spring } from "@/lib/motion-tokens";
import { useSeatSocket } from "@/hooks/useSeatSocket";
import { useAuthStore } from "@/stores/auth-store";
import { useSeatMapStore } from "@/stores/seatmap-store";
import { useToastStore } from "@/stores/toast-store";
import { Button } from "@/components/ui/Button";
import { SeatMapCanvas } from "./SeatMapCanvas";

// Lazy-load React Three Fiber / Three.js bundle strictly on demand so initial route JS stays < 200 KB (AGENTS.md 6.1)
const SeatMap3D = dynamic(() => import("./SeatMap3D").then((mod) => mod.SeatMap3D), {
  ssr: false,
  loading: () => (
    <div
      role="status"
      className="flex h-[56dvh] min-h-[420px] flex-col items-center justify-center gap-3 border border-border bg-bg-elevated font-mono text-xs uppercase tracking-widest text-fg-muted"
    >
      <div className="h-8 w-8 animate-spin border-2 border-border border-t-accent-lime" />
      <span>Memuat Arena 3D React Three Fiber...</span>
    </div>
  ),
});

interface SeatMapExperienceProps {
  initialSnapshot: EventSeatsSnapshot;
  initialSectionId: string | null;
  showcaseMode?: boolean;
}

// Two-tier interactive Seat Map (AGENTS.md 7.3):
// Level 1: Section polygon arena map -> click to zoom into Level 2
// Level 2: 2,040-seat 60fps Canvas + Spring selection chips (A08) + real-time Socket.IO sync
export function SeatMapExperience({
  initialSnapshot,
  initialSectionId,
  showcaseMode = false,
}: SeatMapExperienceProps) {
  const router = useRouter();
  const initialSectionParam = initialSectionId;

  const user = useAuthStore((s) => s.user);
  const pushToast = useToastStore((s) => s.push);

  const hydrate = useSeatMapStore((s) => s.hydrate);
  const seatsById = useSeatMapStore((s) => s.seatsById);
  const seatOrder = useSeatMapStore((s) => s.seatOrder);
  const selectedSeatIds = useSeatMapStore((s) => s.selectedSeatIds);
  const activeSectionId = useSeatMapStore((s) => s.activeSectionId);
  const focusedSeatId = useSeatMapStore((s) => s.focusedSeatId);
  const connectionStatus = useSeatMapStore((s) => s.connectionStatus);
  const setActiveSection = useSeatMapStore((s) => s.setActiveSection);
  const setFocusedSeat = useSeatMapStore((s) => s.setFocusedSeat);
  const setConnectionStatus = useSeatMapStore((s) => s.setConnectionStatus);
  const toggleSeat = useSeatMapStore((s) => s.toggleSeat);
  const clearSelection = useSeatMapStore((s) => s.clearSelection);
  const applyStatusBatch = useSeatMapStore((s) => s.applyStatusBatch);
  const applySnapshot = useSeatMapStore((s) => s.applySnapshot);

  const [viewLevel, setViewLevel] = React.useState<"sections" | "seats" | "3d">(
    initialSectionParam ? "seats" : "sections",
  );
  const [sections, setSections] = React.useState<SectionSummary[]>(initialSnapshot.sections);
  const [submitting, setSubmitting] = React.useState(false);
  const [povSeatId, setPovSeatId] = React.useState<string | null>(null);
  const [povRequestNonce, setPovRequestNonce] = React.useState(0);
  const viewSwitchId = React.useId();

  React.useEffect(() => {
    hydrate(initialSnapshot.eventId, initialSnapshot.seats);
    if (initialSectionParam) {
      setActiveSection(initialSectionParam);
      setViewLevel("seats");
    } else {
      setActiveSection(null);
    }
  }, [initialSnapshot, initialSectionParam, hydrate, setActiveSection]);

  const notifyEvicted = React.useCallback(
    (evictedIds: string[]) => {
      if (evictedIds.length === 0) return;
      const labels = evictedIds
        .map((id) => {
          const s = useSeatMapStore.getState().seatsById[id];
          return s ? `${s.sectionName} ${s.row}${s.number}` : id;
        })
        .join(", ");
      pushToast({
        variant: "warning",
        title: "Kursi diambil pengguna lain",
        description: `${labels} dilepas otomatis dari pilihan Anda.`,
      });
    },
    [pushToast],
  );

  // Real-time Socket.IO sync + 5s polling fallback (AGENTS.md 12.4 & 10.7); disabled in offline Showcase mode
  useSeatSocket({
    eventId: showcaseMode ? null : initialSnapshot.eventId,
    onConnectionChange: setConnectionStatus,
    onStatusBatch: (updates) => {
      const evicted = applyStatusBatch(updates);
      notifyEvicted(evicted);
    },
    onSnapshot: (snap) => {
      const evicted = applySnapshot(snap.held, snap.sold);
      notifyEvicted(evicted);
    },
    onQuotaUpdated: (payload) => {
      setSections((prev) =>
        prev.map((sec) =>
          sec.id === payload.sectionId ? { ...sec, availableSeats: payload.remaining } : sec,
        ),
      );
    },
    onPollFallback: async () => {
      try {
        const fresh = await apiFetch<EventSeatsSnapshot>(
          `/events/${initialSnapshot.eventId}/seats`,
        );
        setSections(fresh.sections);
        const held = fresh.seats.filter((s) => s.status === SEAT_STATUS.HELD).map((s) => s.id);
        const sold = fresh.seats
          .filter((s) => s.status === SEAT_STATUS.SOLD || s.status === SEAT_STATUS.BLOCKED)
          .map((s) => s.id);
        const evicted = applySnapshot(held, sold);
        notifyEvicted(evicted);
      } catch {
        // Silent retry next interval
      }
    },
  });

  const totalSeatsCount = seatOrder.length > 0 ? seatOrder.length : initialSnapshot.seats.length;

  const allSeats = React.useMemo(
    () =>
      seatOrder.length > 0
        ? seatOrder.map((id) => seatsById[id]).filter((s): s is NonNullable<typeof s> => Boolean(s))
        : initialSnapshot.seats,
    [seatOrder, seatsById, initialSnapshot.seats],
  );

  const visibleSeats = React.useMemo(() => {
    if (!activeSectionId) return allSeats;
    return allSeats.filter((seat) => seat.sectionId === activeSectionId);
  }, [allSeats, activeSectionId]);

  const openSeatPov3D = React.useCallback(
    (seatId: string) => {
      setPovSeatId(seatId);
      setFocusedSeat(seatId);
      setViewLevel("3d");
      setPovRequestNonce((n) => n + 1);
    },
    [setFocusedSeat],
  );

  const selectedSeats = React.useMemo(
    () =>
      selectedSeatIds
        .map((id) => seatsById[id])
        .filter((s): s is NonNullable<typeof s> => Boolean(s)),
    [selectedSeatIds, seatsById],
  );

  const estimatedTotal = calculateSeatsTotal(selectedSeats.map((s) => s.price));

  const handleToggleSeat = React.useCallback(
    (seatId: string) => {
      const res = toggleSeat(seatId);
      if (!res.ok) {
        if (res.reason === "LIMIT") {
          pushToast({
            variant: "warning",
            title: `Maksimal ${MAX_SEATS_PER_BOOKING} kursi`,
            description: `Satu pemesanan dibatasi hingga ${MAX_SEATS_PER_BOOKING} kursi.`,
          });
        } else if (res.reason === "UNAVAILABLE") {
          pushToast({
            variant: "error",
            title: "Kursi tidak tersedia",
            description: "Kursi tersebut sedang dipegang atau sudah terjual.",
          });
        }
      }
    },
    [toggleSeat, pushToast],
  );

  const handleProceedToCheckout = async () => {
    if (selectedSeatIds.length === 0) return;

    if (showcaseMode) {
      pushToast({
        variant: "info",
        title: "Mode Showcase Aktif",
        description:
          "Pilihan kursi 2D, Arena 3D, dan POV kursi bebas dicoba. Hubungkan backend API (Railway/Render) untuk mengunci kursi & checkout Midtrans.",
      });
      return;
    }

    if (!user) {
      pushToast({
        variant: "info",
        title: "Masuk untuk melanjutkan booking",
        description: "Akun diperlukan untuk mengunci kursi selama 10 menit.",
      });
      router.push(
        `/login?redirect=${encodeURIComponent(`/events/${initialSnapshot.eventSlug}/seats`)}`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const booking = await apiFetch<BookingDetail>("/bookings", {
        method: "POST",
        body: {
          eventId: initialSnapshot.eventId,
          seatIds: selectedSeatIds,
        },
      });
      clearSelection();
      pushToast({
        variant: "success",
        title: "Kursi berhasil dikunci 10 menit",
        description: "Selesaikan pembayaran sebelum timer habis.",
      });
      router.push(`/checkout/${booking.id}`);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "SEAT_UNAVAILABLE") {
        const conflictIds = (err.details?.seatIds as string[] | undefined) ?? [];
        if (conflictIds.length > 0) {
          applyStatusBatch(conflictIds.map((seatId) => ({ seatId, status: SEAT_STATUS.HELD })));
        }
        pushToast({
          variant: "error",
          title: "Kursi baru saja diambil",
          description: err.message,
        });
      } else if (err instanceof ApiClientError && err.code === "UNAUTHENTICATED") {
        router.push(
          `/login?redirect=${encodeURIComponent(`/events/${initialSnapshot.eventSlug}/seats`)}`,
        );
      } else {
        pushToast({
          variant: "error",
          title: "Gagal mengunci kursi",
          description: err instanceof Error ? err.message : "Terjadi kesalahan.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-bg pb-28">
      {/* Header Bar */}
      <div className="border-b border-border bg-bg-elevated px-4 py-5 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href={`/events/${initialSnapshot.eventSlug}`}
              className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-fg-muted hover:text-accent-lime"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Kembali ke Detail Event
            </Link>
            <h1 className="mt-1 font-display text-3xl uppercase tracking-wide text-fg sm:text-4xl">
              DENAH KURSI · {initialSnapshot.eventTitle}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Connection status indicator (AGENTS.md 10.7) */}
            <div
              role="status"
              className={`inline-flex items-center gap-2 border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider ${
                showcaseMode
                  ? "border-accent-violet/50 bg-accent-violet/10 text-accent-violet"
                  : connectionStatus === "connected"
                    ? "border-success/40 bg-success/10 text-success"
                    : connectionStatus === "polling"
                      ? "border-warning/40 bg-warning/10 text-warning"
                      : "border-border bg-surface text-fg-muted"
              }`}
            >
              {!showcaseMode && connectionStatus === "polling" ? (
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Radio
                  className={`h-3.5 w-3.5 ${!showcaseMode && connectionStatus === "connected" ? "animate-pulse" : ""}`}
                  aria-hidden="true"
                />
              )}
              <span>
                {showcaseMode
                  ? "MODE SHOWCASE"
                  : connectionStatus === "connected"
                    ? "LIVE REAL-TIME"
                    : connectionStatus === "polling"
                      ? "MODE POLLING 5 DTK"
                      : "MENYAMBUNG..."}
              </span>
            </div>

            {/* View Mode Switcher: Zona (2D L1) | 2D Kursi (L2) | 3D Arena (R3F WebGL) */}
            <div
              role="group"
              aria-label="Mode tampilan denah kursi"
              className="flex max-w-full flex-wrap border border-border bg-bg p-0.5"
            >
              {(
                [
                  { id: "sections", label: "Zona", icon: Layers },
                  { id: "seats", label: `2D Kursi (${totalSeatsCount})`, icon: Grid2x2 },
                  { id: "3d", label: "3D Arena", icon: Box },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = viewLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      if (opt.id === "sections") setActiveSection(null);
                      setViewLevel(opt.id);
                    }}
                    className={`relative inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap px-3 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                      active ? "font-bold text-fg-on-accent" : "text-fg-muted hover:text-fg"
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId={`${viewSwitchId}-pill`}
                        transition={spring.snappy}
                        className="absolute inset-0 bg-accent-lime"
                      />
                    ) : null}
                    <Icon className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="mx-auto mt-6 grid max-w-7xl grid-cols-1 gap-6 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="min-w-0 lg:col-span-8">
          {/* Quick Section Filter Bar */}
          <div className="mb-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveSection(null);
                if (viewLevel === "sections") setViewLevel("seats");
              }}
              className={`min-h-9 cursor-pointer border px-3 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                viewLevel !== "sections" && activeSectionId === null
                  ? "border-accent-lime bg-accent-lime/15 text-accent-lime"
                  : "border-border bg-bg-elevated text-fg-muted hover:text-fg"
              }`}
            >
              Semua ({totalSeatsCount})
            </button>
            {sections.map((sec) => {
              const active = viewLevel !== "sections" && activeSectionId === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(sec.id);
                    if (viewLevel === "sections") setViewLevel("seats");
                  }}
                  className={`inline-flex min-h-9 cursor-pointer items-center gap-2 border px-3 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                    active
                      ? "border-accent-lime bg-surface text-fg"
                      : "border-border bg-bg-elevated text-fg-muted hover:border-fg/40 hover:text-fg"
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0"
                    style={{ backgroundColor: sec.color }}
                    aria-hidden="true"
                  />
                  <span>{sec.name}</span>
                  <span className="text-accent-lime">({sec.availableSeats})</span>
                </button>
              );
            })}
          </div>

          {viewLevel === "sections" ? (
            /* LEVEL 1: Interactive Section Arena Polygons (AGENTS.md 7.3) */
            <div className="border border-border bg-bg-elevated p-5">
              <p className="font-mono text-xs uppercase tracking-widest text-fg-muted">
                TINGKAT 1 · PILIH ZONA UNTUK ZOOM KE KURSI INDIVIDUAL
              </p>

              <div className="mt-4 overflow-hidden border border-border bg-bg p-4">
                <svg
                  viewBox="0 0 1000 680"
                  role="img"
                  aria-label="Denah zona arena PULSE Festival 2027"
                  className="mx-auto h-auto w-full max-w-3xl"
                >
                  {/* Stage */}
                  <rect
                    x="220"
                    y="24"
                    width="560"
                    height="72"
                    fill="var(--bg-elevated)"
                    stroke="var(--accent-lime)"
                    strokeWidth="2.5"
                  />
                  <text
                    x="500"
                    y="66"
                    textAnchor="middle"
                    fill="var(--accent-lime)"
                    fontSize="20"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    MAIN MONOLITH STAGE
                  </text>

                  {sections.map((sec, idx) => {
                    const rects = [
                      { x: 240, y: 126, w: 520, h: 120 },
                      { x: 70, y: 274, w: 410, h: 190 },
                      { x: 520, y: 274, w: 410, h: 190 },
                      { x: 110, y: 494, w: 780, h: 150 },
                    ];
                    const box = rects[idx] ?? { x: 110, y: 494, w: 780, h: 150 };
                    return (
                      <g
                        key={sec.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Buka zona ${sec.name}, harga ${formatRupiah(sec.price)}, tersisa ${sec.availableSeats} kursi`}
                        onClick={() => {
                          setActiveSection(sec.id);
                          setViewLevel("seats");
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setActiveSection(sec.id);
                            setViewLevel("seats");
                          }
                        }}
                        className="cursor-pointer transition-opacity hover:opacity-90 focus-visible:outline-none"
                      >
                        <rect
                          x={box.x}
                          y={box.y}
                          width={box.w}
                          height={box.h}
                          fill="var(--surface)"
                          stroke={sec.color}
                          strokeWidth="2.5"
                        />
                        <text
                          x={box.x + box.w / 2}
                          y={box.y + box.h / 2 - 14}
                          textAnchor="middle"
                          fill="var(--fg)"
                          fontSize="22"
                          fontWeight="700"
                          fontFamily="monospace"
                        >
                          {sec.name}
                        </text>
                        <text
                          x={box.x + box.w / 2}
                          y={box.y + box.h / 2 + 12}
                          textAnchor="middle"
                          fill={sec.color}
                          fontSize="16"
                          fontWeight="700"
                          fontFamily="monospace"
                        >
                          {formatRupiah(sec.price)}
                        </text>
                        <text
                          x={box.x + box.w / 2}
                          y={box.y + box.h / 2 + 36}
                          textAnchor="middle"
                          fill="var(--fg-muted)"
                          fontSize="13"
                          fontFamily="monospace"
                        >
                          {sec.availableSeats} / {sec.totalSeats} KURSI TERSEDIA →
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          ) : viewLevel === "3d" ? (
            /* 3D ARENA: React Three Fiber Instanced 2,040-seat Stadium + First-Person POV */
            <SeatMap3D
              seats={allSeats}
              sections={sections}
              selectedSeatIds={selectedSeatIds}
              focusedSeatId={focusedSeatId}
              activeSectionId={activeSectionId}
              povSeatId={povSeatId}
              povRequestNonce={povRequestNonce}
              onToggleSeat={handleToggleSeat}
              onFocusSeat={setFocusedSeat}
              onFallbackTo2D={() => setViewLevel("seats")}
            />
          ) : (
            /* LEVEL 2: High-Performance 2,040-seat 2D Canvas Map */
            <SeatMapCanvas
              seats={visibleSeats}
              sections={sections}
              selectedSeatIds={selectedSeatIds}
              focusedSeatId={focusedSeatId}
              activeSectionId={activeSectionId}
              onToggleSeat={handleToggleSeat}
              onFocusSeat={setFocusedSeat}
            />
          )}
        </div>

        {/* Sticky Selection Summary Panel with Spring Seat Chips (A08) */}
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
                  onClick={clearSelection}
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
                            onClick={() => openSeatPov3D(seat.id)}
                            title={`Lihat POV 3D dari kursi ${seat.row}${seat.number}`}
                            aria-label={`Lihat sudut pandang 3D dari kursi ${seat.sectionName} baris ${seat.row} nomor ${seat.number}`}
                            className="inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center border border-border text-fg-muted transition-colors hover:border-accent-pink hover:text-accent-pink"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleSeat(seat.id)}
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

              {selectedSeats.length > 0 && viewLevel !== "3d" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openSeatPov3D(selectedSeats[selectedSeats.length - 1]!.id)}
                  className="mt-4 w-full border-accent-pink/60 text-accent-pink hover:border-accent-pink hover:bg-accent-pink/10 hover:text-accent-pink"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Lihat POV 3D dari Kursi ({selectedSeats[selectedSeats.length - 1]!.row}
                  {selectedSeats[selectedSeats.length - 1]!.number})
                </Button>
              ) : null}

              <Button
                type="button"
                variant="primary"
                size="lg"
                loading={submitting}
                disabled={selectedSeatIds.length === 0 || submitting}
                onClick={handleProceedToCheckout}
                className="mt-3 w-full"
              >
                Lanjut ke Checkout
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
