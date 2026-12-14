"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowLeft, Box, Grid2x2, Layers, Radio, WifiOff } from "lucide-react";
import {
  calculateSeatsTotal,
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
import { SeatMapCanvas } from "./SeatMapCanvas";
import { SeatMapZonesSvg } from "./SeatMapZonesSvg";
import { SeatSelectionSidebar } from "./SeatSelectionSidebar";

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
            <SeatMapZonesSvg
              sections={sections}
              onSelectSection={(sectionId) => {
                setActiveSection(sectionId);
                setViewLevel("seats");
              }}
            />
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

        <SeatSelectionSidebar
          selectedSeats={selectedSeats}
          estimatedTotal={estimatedTotal}
          viewLevel={viewLevel}
          submitting={submitting}
          onClearSelection={clearSelection}
          onToggleSeat={handleToggleSeat}
          onOpenSeatPov3D={openSeatPov3D}
          onProceedToCheckout={handleProceedToCheckout}
        />
      </div>
    </div>
  );
}
